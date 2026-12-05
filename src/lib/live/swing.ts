/**
 * Swings: a fantasy matchup told as its win probability, play by play. Pure: the server gathers
 * the inputs (lib/live/swingServer), the browser draws the result, the tests check it.
 *
 *   The line    the host's chance of winning at every moment of the week: before kickoff, through
 *               every play of every NFL game a starter was in, to the final whistle. Priced by the
 *               same calibrated model as the live odds everywhere else (lib/sim/matchupOdds), with
 *               the game clock: a player's game half over has half its points still to come.
 *   The points  each starter's points as they came, play by play (ESPN's play by play, scored with
 *               the league's settings, lib/live/playFeed). What plays can't account for (bonuses,
 *               a defense's day, stat corrections) is spread over the player's game in step with
 *               the clock, so every line ends on the official score.
 *   A swing     what one play did to the odds: the chance before it, after it. The plays that
 *               moved the matchup most are its story.
 *   The verdict the numbers that make a game memorable, all from the line: how far the winner
 *               came back from (their lowest chance), how close the loser came (their highest),
 *               how often the favourite changed, and how much the line moved in all (excitement).
 */

import { forecastMatchup, type StarterLine } from '../sim/matchupOdds.ts';
import type { Calibration } from '../sim/calibrationDefaults.ts';

/** ESPN's team codes where they differ from Sleeper's. */
const ESPN_TO_SLEEPER: Record<string, string> = { WSH: 'WAS' };
export const sleeperTeam = (espn: string) => ESPN_TO_SLEEPER[espn] ?? espn;

/** "7:42" in the 3rd: the share of a 60-minute game still to play. Overtime is nearly over. */
export function gameLeft(period: number, clock: string): number {
  if (!period) return 1;
  if (period > 4) return 0.02;
  const [m, s] = clock.split(':').map(Number);
  const inQuarter = Number.isFinite(m) ? Math.min(15, m + (Number.isFinite(s) ? s : 0) / 60) : 15;
  return Math.max(0, Math.min(1, ((4 - period) * 15 + inQuarter) / 60));
}

export interface SwingStarter {
  playerId: string; side: 'host' | 'guest';
  name: string; position: string;
  /** His NFL team that week (Sleeper's code); null on a bye. */
  team: string | null;
  /** Sleeper's projection for the week, in the league's scoring. */
  projected: number | null;
  /** His official points now: final, or so far. */
  official: number;
}

export interface SwingGame {
  /** Both teams, Sleeper codes. */
  home: string; away: string;
  kickoff: number;
  state: 'pre' | 'in' | 'post';
  /** Every play of the game, in order: when, and the clock after it. */
  ticks: { at: number; period: number; clock: string }[];
}

export interface SwingPlay {
  id: string; at: number;
  /** The starters it scored for, and what (estimated, the league's scoring). */
  credits: { playerId: string; points: number }[];
  text: string; scoring: boolean;
  team: string;
  period: number; clock: string;
}

export interface Point { t: number; p: number; h: number; g: number }
export interface Swing {
  id: string; t: number; text: string; scoring: boolean;
  /** The host's chance before and after. */
  before: number; after: number;
  /** Who it was for, and what it was worth. */
  credits: { playerId: string; name: string; side: 'host' | 'guest'; points: number }[];
  period: number; clock: string;
}
export interface Verdict {
  final: boolean;
  /** The side that won (null for a tie, or a week not over). */
  winner: 'host' | 'guest' | null;
  pregame: number;
  /** The winner's lowest chance, and when: the comeback. */
  comeback: { p: number; t: number } | null;
  /** The loser's highest chance, and when: the heartbreak. */
  heartbreak: { p: number; t: number } | null;
  /** How many times the favourite changed hands. */
  leadChanges: number;
  /** All the movement in the line, in whole percentage points. */
  excitement: number;
  /** The single biggest swing, as the host's change in points of probability. */
  biggest: number;
}
export interface SwingStory { start: number; points: Point[]; swings: Swing[]; verdict: Verdict; now: number }

interface PlayerState { banked: number; start: number | null; game: SwingGame | null }

/**
 * The line. `now`: where a live week stands (the end of the line); a finished week ends at its
 * last play.
 */
export function buildSwings(o: { starters: SwingStarter[]; games: SwingGame[]; plays: SwingPlay[]; calibration: Calibration; now: number }): SwingStory {
  const byTeam = new Map<string, SwingGame>();
  for (const g of o.games) { byTeam.set(g.home, g); byTeam.set(g.away, g); }
  const st = new Map<string, PlayerState & SwingStarter>(o.starters.map(s => [s.playerId, { ...s, banked: 0, start: null, game: s.team ? byTeam.get(s.team) ?? null : null }]));

  // Each game's clock at a moment: from its last play at or before it.
  const clockAt = (g: SwingGame, t: number): number => {
    if (t < g.kickoff) return 1;
    if (g.state === 'post' && g.ticks.length && t >= g.ticks[g.ticks.length - 1].at) return 0;
    let left = 1;
    for (const k of g.ticks) { if (k.at > t) break; left = gameLeft(k.period, k.clock); }
    return left;
  };
  const leftNow = (g: SwingGame) => (g.state === 'post' ? 0 : g.state === 'pre' ? 1 : clockAt(g, o.now));
  // What the plays don't account for, per player: spread over his game with the clock.
  const playSum = new Map<string, number>();
  for (const pl of o.plays) for (const c of pl.credits) if (c.playerId && st.has(c.playerId)) playSum.set(c.playerId, (playSum.get(c.playerId) ?? 0) + c.points);
  const residual = new Map<string, number>();
  for (const s of st.values()) {
    if (!s.game) continue;
    const doneNow = 1 - leftNow(s.game);
    residual.set(s.playerId, doneNow > 0 ? (s.official - (playSum.get(s.playerId) ?? 0)) / doneNow : 0);
  }

  const lineAt = (t: number, side: 'host' | 'guest'): StarterLine[] => [...st.values()].filter(s => s.side === side).map(s => {
    const base = { playerId: s.playerId, name: s.name, position: s.position, nflTeam: s.team, projected: s.projected };
    if (!s.game) return { ...base, actual: null, phase: 'bye' as const };
    if (t < s.game.kickoff) return { ...base, actual: null, phase: 'upcoming' as const };
    const left = clockAt(s.game, t);
    const actual = Math.max(0, s.banked + (residual.get(s.playerId) ?? 0) * (1 - left));
    if (left <= 0) return { ...base, actual: s.game.state === 'post' ? s.official : actual, phase: 'played' as const };
    return { ...base, actual, phase: 'playing' as const, left };
  });
  const sum = (l: StarterLine[]) => l.reduce((a, s) => a + (s.actual ?? 0), 0);
  const probAt = (t: number) => {
    const h = lineAt(t, 'host'), g = lineAt(t, 'guest');
    return { p: forecastMatchup(h, g, o.calibration).aWinProb, h: sum(h), g: sum(g) };
  };

  // Every moment worth a point on the line: kickoffs, every play of a starter's game, the end.
  const ours = new Set([...st.values()].map(s => s.game).filter((g): g is SwingGame => Boolean(g)));
  const firstKick = Math.min(...[...ours].map(g => g.kickoff), o.now);
  const start = firstKick - 60_000;
  const end = o.now;
  const credited = new Map<number, SwingPlay[]>();
  for (const pl of o.plays) if (pl.at <= end) credited.set(pl.at, [...(credited.get(pl.at) ?? []), pl]);
  const times = new Set<number>([start]);
  for (const g of ours) {
    if (g.kickoff <= end) times.add(g.kickoff);
    for (const k of g.ticks) if (k.at <= end) times.add(k.at);
  }
  for (const t of credited.keys()) times.add(t);
  times.add(end);

  const points: Point[] = [];
  const swings: Swing[] = [];
  let last = probAt(start);
  points.push({ t: start, p: last.p, h: last.h, g: last.g });
  for (const t of [...times].filter(x => x > start).sort((a, b) => a - b)) {
    const plays = credited.get(t) ?? [];
    // The moment just before these plays (the clock moved, nothing scored yet), then the plays.
    const before = probAt(t);
    for (const pl of plays) for (const c of pl.credits) { const s = st.get(c.playerId); if (s) s.banked += c.points; }
    const after = plays.length ? probAt(t) : before;
    for (const pl of plays) {
      const credits = pl.credits.filter(c => st.has(c.playerId) && c.points).map(c => ({ playerId: c.playerId, name: st.get(c.playerId)!.name, side: st.get(c.playerId)!.side, points: c.points }));
      if (credits.length) swings.push({ id: pl.id, t, text: pl.text, scoring: pl.scoring, before: before.p, after: after.p, credits, period: pl.period, clock: pl.clock });
    }
    // Keep the line light: a point when it moved, or every ten minutes regardless.
    const prev = points[points.length - 1];
    if (Math.abs(after.p - prev.p) >= 0.002 || t - prev.t >= 600_000 || t === end) points.push({ t, p: after.p, h: after.h, g: after.g });
    last = after;
  }
  void last;

  // The verdict.
  const allDone = [...ours].every(g => g.state === 'post') && o.starters.length > 0;
  const fh = o.starters.filter(s => s.side === 'host').reduce((a, s) => a + s.official, 0);
  const fg = o.starters.filter(s => s.side === 'guest').reduce((a, s) => a + s.official, 0);
  const winner = !allDone ? null : fh > fg ? 'host' : fg > fh ? 'guest' : null;
  const pWin = (pt: Point) => (winner === 'host' ? pt.p : 1 - pt.p);
  let comeback: Verdict['comeback'] = null, heartbreak: Verdict['heartbreak'] = null, changes = 0, moved = 0;
  for (let i = 0; i < points.length; i++) {
    const pt = points[i];
    if (winner) {
      if (!comeback || pWin(pt) < comeback.p) comeback = { p: pWin(pt), t: pt.t };
      if (!heartbreak || 1 - pWin(pt) > heartbreak.p) heartbreak = { p: 1 - pWin(pt), t: pt.t };
    }
    if (i) {
      moved += Math.abs(pt.p - points[i - 1].p);
      if ((pt.p - 0.5) * (points[i - 1].p - 0.5) < 0) changes++;
    }
  }
  const top = swings.reduce((m, s) => Math.max(m, Math.abs(s.after - s.before)), 0);
  return {
    start, now: end, points,
    swings: swings.sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before)),
    verdict: { final: allDone, winner, pregame: points[0].p, comeback, heartbreak, leadChanges: changes, excitement: Math.round(moved * 100), biggest: Math.round(top * 1000) / 10 },
  };
}

/** A swing's size, in points of probability, from the host's side. */
export const swingSize = (s: Pick<Swing, 'before' | 'after'>) => Math.round((s.after - s.before) * 1000) / 10;

/** A line of a story's headline: what kind of game it was, from its verdict. */
export function storyLabel(v: Verdict): { key: 'comeback' | 'collapse' | 'thriller' | 'wire' | 'blowout' | 'live'; label: string } {
  if (!v.final) return { key: 'live', label: 'Under way' };
  if (v.comeback && v.comeback.p <= 0.2) return { key: 'comeback', label: `Comeback from ${Math.round(v.comeback.p * 100)}%` };
  if (v.heartbreak && v.heartbreak.p >= 0.8) return { key: 'collapse', label: `Collapse from ${Math.round(v.heartbreak.p * 100)}%` };
  if (v.leadChanges >= 3 || v.excitement >= 150) return { key: 'thriller', label: 'Thriller' };
  if (v.comeback && v.comeback.p >= 0.7) return { key: 'wire', label: 'Wire to wire' };
  return { key: 'blowout', label: 'Never close' };
}
