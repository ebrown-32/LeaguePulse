/** The plane over a stadium after a rivalry loss (lib/rivalryWeek). Pure, so it can be tested. */

import type { RivalryWeek, Shame } from './rivalryWeek';

/** How long the plane flies after the result. */
export const SHAME_MS = 7 * 24 * 3_600_000;

/**
 * The plane over a stadium: read from the same settled week the rivalries page shows, so the
 * two always name the same winner. Up for a week after the result.
 */
export function shameOf(last: RivalryWeek | null, userId: string, now = Date.now()): Shame | null {
  if (!last?.settled || !last.settledAt) return null;
  const until = Date.parse(last.settledAt) + SHAME_MS;
  if (!(until > now)) return null;
  for (const g of last.games) {
    if (!g.winner || !g.final || (g.a.userId !== userId && g.b.userId !== userId) || g.winner === userId) continue;
    const [w, l] = g.winner === g.a.userId ? [g.a, g.b] : [g.b, g.a];
    return { by: w.teamName, byUserId: w.userId, byColor: w.color, loser: l.teamName, season: last.season, week: last.week,
      score: [Math.max(g.final.a, g.final.b), Math.min(g.final.a, g.final.b)], until: new Date(until).toISOString() };
  }
  return null;
}
