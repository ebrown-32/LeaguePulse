/**
 * This week's playoff games, each with its live state.
 *
 * In the playoffs the bracket decides which games matter, so every
 * winners-bracket game on the slate is featured, not one Game of the Week.
 * Empty outside the playoffs.
 */

import { NextRequest, NextResponse } from 'next/server';
import { getCurrentLeagueId, leagueConfigured } from '@/config/league';
import { getNFLState } from '@/lib/api';
import { playoffGames } from '@/lib/gameOfWeek';
import { weekForecasts } from '@/lib/sim/weekForecasts';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function GET(req: NextRequest) {
  if (!(await leagueConfigured())) {
    return NextResponse.json({ error: 'No league configured' }, { status: 400 });
  }
  try {
    const [leagueId, nflState] = await Promise.all([
      getCurrentLeagueId(),
      getNFLState().catch(() => null as any),
    ]);
    const season = String(nflState?.season ?? new Date().getFullYear());
    const week = Number(req.nextUrl.searchParams.get('week') ?? 0) || Number(nflState?.week ?? 1);

    const picks = await playoffGames(leagueId, season, week);
    if (!picks.length) return NextResponse.json({ games: [] });

    const live = await weekForecasts(leagueId, season, week, false).catch(() => null);
    const games = picks.map(pick => {
      const fixture = live?.fixtures.find(f => f.matchupId === pick.matchupId) ?? null;
      return { pick, live: fixture && live ? { phase: live.phase, forecast: fixture.forecast } : null };
    });
    return NextResponse.json({ games }, {
      headers: { 'Cache-Control': 'public, max-age=60, stale-while-revalidate=300' },
    });
  } catch (err) {
    console.error('[api/playoff-games]', err);
    return NextResponse.json({ error: 'Could not load the playoff games' }, { status: 500 });
  }
}
