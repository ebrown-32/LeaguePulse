/**
 * Manager DNA (lib/dna): every manager's scouting report, from the league archive. Public, like
 * the rest of a league's site, and the same for everyone, so the CDN may keep it a while.
 *
 *   GET            every manager's report
 *   GET ?user=     one manager's
 */

import { NextRequest, NextResponse } from 'next/server';
import { leagueConfigured } from '@/config/league';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!(await leagueConfigured())) return NextResponse.json({ error: 'No league configured' }, { status: 400 });
  try {
    const { leagueDna } = await import('@/lib/dna/server');
    const all = await leagueDna();
    if (!all) return NextResponse.json({ unavailable: true });
    const user = req.nextUrl.searchParams.get('user');
    const body = user ? { manager: all.find(d => d.userId === user) ?? null, league: all.map(d => ({ userId: d.userId, name: d.name, avatar: d.avatar, archetype: d.archetype.name })) } : { managers: all };
    return NextResponse.json(body, { headers: { 'cache-control': 'public, max-age=300, s-maxage=1800, stale-while-revalidate=86400' } });
  } catch (err) {
    console.error('[api/dna]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'The scouting reports could not be read right now.' }, { status: 502 });
  }
}
