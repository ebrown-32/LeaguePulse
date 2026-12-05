/**
 * What a swing alert says, and when (lib/live/swingAlerts sends them). Pure, for the tests.
 *
 *   A big swing    one play that moved the team's chance by BIG_SWING or more since the last look
 *   The flip       the team became the favourite, or stopped being it (by a clear margin)
 *   The end        the week's over: won or lost, and how
 *
 * At most one a team every MIN_GAP (the biggest wins when several land together), never the same
 * play twice, and nothing from before the team was first followed.
 */

import { sideOf, type StoryLike } from './swingSide.ts';
import type { Point, Swing } from './swing.ts';

export const BIG_SWING = 0.12;
export const MIN_GAP = 2 * 60_000;
const pct = (p: number) => `${Math.round(p * 100)}%`;

export interface Sent { at: number; seenT: number; fav: boolean | null; done: boolean; plays: string[] }
type Story = StoryLike & { season: number; week: number; points: Point[]; swings: Swing[] };

/** Where a team stands when it's first followed: nothing before now is news. */
export function baseline(story: Story, userId: string): Sent {
  const v = sideOf(story, userId), last = story.points[story.points.length - 1];
  return { at: 0, seenT: last.t, fav: v.p(last.p) >= 0.5, done: story.verdict.final, plays: story.swings.slice(0, 40).map(s => s.id) };
}

/** What to send now, if anything, and what's been sent once it is. Pure, for the tests. */
export function decide(story: Story, userId: string, was: Sent | null, now: number): { note: { title: string; body: string; url: string; tag: string }; state: Sent } | null {
  if (!was) return null;
  const v = sideOf(story, userId), last = story.points[story.points.length - 1];
  const url = `/live?swing=1`;
  const tag = `swing-${story.season}-${story.week}-${userId}`;
  const score = `${v.me.score.toFixed(1)} to ${v.them.score.toFixed(1)}`;
  const state: Sent = { ...was, seenT: last.t, plays: [...was.plays] };

  if (story.verdict.final && !was.done) {
    state.done = true; state.at = now;
    const how = v.won && story.verdict.comeback && story.verdict.comeback.p <= 0.3 ? `, a comeback from ${pct(story.verdict.comeback.p)}`
      : v.won === false && story.verdict.heartbreak && story.verdict.heartbreak.p >= 0.7 ? `. You were at ${pct(story.verdict.heartbreak.p)}` : '';
    return { note: { title: v.won ? `You won, ${score}` : v.won === false ? `You lost, ${score}` : `A tie, ${score}`, body: `Against ${v.them.name}${how}.`, url, tag }, state };
  }
  if (story.verdict.final || now - was.at < MIN_GAP) return null;

  // The biggest new play since the last look.
  const fresh = story.swings.filter(s => s.t > was.seenT - 5 * 60_000 && !was.plays.includes(s.id));
  for (const s of fresh) state.plays.push(s.id);
  state.plays = state.plays.slice(-80);
  const big = fresh.filter(s => Math.abs(v.p(s.after) - v.p(s.before)) >= BIG_SWING).sort((a, b) => Math.abs(b.after - b.before) - Math.abs(a.after - a.before))[0];
  const favNow = v.p(last.p) >= 0.5;
  if (big) {
    state.at = now; state.fav = favNow;
    const good = v.p(big.after) > v.p(big.before);
    const who = big.credits.map(c => c.name).join(' and ');
    return { note: { title: `${good ? 'Big swing your way' : 'Swing against you'}: ${pct(v.p(big.before))} to ${pct(v.p(big.after))}`, body: `${who}: ${big.text}`.slice(0, 180), url, tag }, state };
  }
  if (was.fav !== null && favNow !== was.fav && Math.abs(last.p - 0.5) >= 0.04) {
    state.at = now; state.fav = favNow;
    return { note: { title: favNow ? `You're the favourite now (${pct(v.p(last.p))})` : `You're the underdog now (${pct(v.p(last.p))})`, body: `${score} against ${v.them.name}.`, url, tag }, state };
  }
  return null;
}
