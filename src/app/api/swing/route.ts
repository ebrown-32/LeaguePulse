/**
 * Swings (lib/live/swingServer): a week's matchups told as their win probability, play by play.
 *
 *   GET ?season=&week=           every matchup that week (no season: this one)
 *   GET ?season=&week=&a=&b=     one matchup, by its two teams' user ids (Game Day)
 *
 * A finished week is kept and the same for everyone, so the CDN may keep it; a live one moves
 * with every play, so only for a few seconds.
 */

import { NextRequest, NextResponse } from 'next/server';
import { leagueConfigured } from '@/config/league';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!(await leagueConfigured())) return NextResponse.json({ error: 'No league configured' }, { status: 400 });
  const q = req.nextUrl.searchParams;
  const week = Number(q.get('week'));
  const season = q.get('season') ? Number(q.get('season')) : Number((await (await import('@/lib/api')).getNFLState().catch(() => null as any))?.season);
  if (!Number.isInteger(season) || season < 2015 || !Number.isInteger(week) || week < 1 || week > 18) return NextResponse.json({ error: 'Which season and week?' }, { status: 400 });
  try {
    const s = await import('@/lib/live/swingServer');
    const a = q.get('a'), b = q.get('b');
    const [out, status] = await Promise.all([
      a && b ? s.matchupStory(season, week, a, b).catch(() => null) : s.weekStories(season, week),
      // Where one matchup stands, with or without the play by play (before kickoff, or the feed down).
      a && b ? s.matchupStatus(season, week, a, b).catch(() => null) : Promise.resolve(null),
    ]);
    const final = Array.isArray(out) ? out.length > 0 && out.every(x => x.verdict.final) : Boolean(out?.verdict.final);
    return NextResponse.json({ stories: Array.isArray(out) ? out : null, story: Array.isArray(out) ? null : out, status }, {
      headers: { 'cache-control': final ? 'public, max-age=300, s-maxage=86400' : 'public, max-age=10, s-maxage=15' },
    });
  } catch (err) {
    console.error('[api/swing]', err instanceof Error ? err.message : err);
    return NextResponse.json({ error: 'The swings could not be worked out right now.' }, { status: 502 });
  }
}
