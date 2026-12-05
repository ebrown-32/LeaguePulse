/**
 * Where this site's league is in its season: its current league id, the season, the NFL's week,
 * the last week of the regular season, and whether the regular season is over. Server only; call
 * inside the league's request.
 */

import 'server-only';
import { getLeagueInfo, getNFLState } from '@/lib/api';
import { getCurrentLeagueId } from '@/config/league';
import { weekPhase } from '@/lib/nflSchedule';

export interface LeagueSeason {
  leagueId: string;
  season: string;
  /** The NFL's current week. */
  nflWeek: number;
  /** The last week of the regular season. */
  lastWeek: number;
  /** Whether the regular season is over. */
  over: boolean;
}

export async function leagueSeason(): Promise<LeagueSeason> {
  const [leagueId, state] = await Promise.all([getCurrentLeagueId(), getNFLState().catch(() => null as any)]);
  const info = await getLeagueInfo(leagueId).catch(() => null as any);
  const season = String(info?.season ?? state?.season ?? new Date().getFullYear());
  const lastWeek = Math.max(1, Number(info?.settings?.playoff_week_start ?? 15) - 1);
  const stateSeason = String(state?.season ?? season);
  // Sleeper's week in the offseason is 0 or 1 of the next season: before the season, week 1.
  let nflWeek = Number(state?.display_week ?? state?.week ?? 1) || 1;
  if (stateSeason !== season) nflWeek = Number(stateSeason) > Number(season) ? lastWeek + 1 : 1;
  if (state?.season_type === 'post' || state?.season_type === 'off') nflWeek = Math.max(nflWeek, lastWeek + 1);
  const over = nflWeek > lastWeek && (await weekPhase(season, lastWeek, stateSeason === season).catch(() => 'upcoming')) === 'final';
  return { leagueId, season, nflWeek, lastWeek, over };
}
