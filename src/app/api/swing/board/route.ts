/**
 * The all-time swing board (lib/live/swingServer): the league's biggest comebacks, collapses,
 * wildest games and biggest single plays, from every week told so far. Needs the league archive.
 */

import { NextResponse } from 'next/server';
import { leagueConfigured } from '@/config/league';

export const dynamic = 'force-dynamic';

export async function GET() {
  if (!(await leagueConfigured())) return NextResponse.json({ error: 'No league configured' }, { status: 400 });
  try {
    const { board } = await import('@/lib/live/swingServer');
    const b = await board();
    return NextResponse.json(b ?? { unavailable: true }, { headers: { 'cache-control': 'public, max-age=120, s-maxage=600, stale-while-revalidate=3600' } });
  } catch (err) {
    console.error('[api/swing/board]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'The board could not be read right now.' }, { status: 502 });
  }
}
