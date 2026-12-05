import { test } from 'node:test';
import assert from 'node:assert/strict';
import { grudge } from '../src/lib/rivalryGrudge.ts';
import type { GameRecord } from '../src/lib/rivalries.ts';

const g = (season: string, week: number, score: number, opp: number, isPlayoff = false): GameRecord =>
  ({ season, week, score, opponentScore: opp, isPlayoff, stage: isPlayoff ? 'playoff' : 'regular' });

test('a grudge needs three meetings', () => {
  assert.equal(grudge([g('2024', 3, 100, 90), g('2025', 4, 90, 100)], 80, 'A', 'B', '2026'), null);
});

test('a close last meeting, a recent playoff game and a streak all add to the grudge', () => {
  const games = [g('2023', 5, 80, 120), g('2024', 15, 130, 101, true), g('2025', 3, 110, 100), g('2026', 2, 104, 99.5)];
  const out = grudge(games, 50, 'Alpha', 'Bravo', '2026')!;
  assert.equal(out.score, 50 + 10 + 8 + 6);
  assert.equal(out.streak?.side, 'a');
  assert.equal(out.streak?.length, 3);
  assert.ok(out.reasons.some(r => r.includes('Alpha has won the last 3')));
  assert.equal(out.last?.week, 2);
});

// The plane over a stadium: the same winner the rivalries page shows.
import { shameOf } from '../src/lib/rivalryShame.ts';

const side = (userId: string, teamName: string, color: string) => ({ userId, rosterId: Number(userId.slice(1)), teamName, avatar: '', color });
const game = (a: any, b: any, final: { a: number; b: number }) => ({
  matchupId: 1, a, b, series: { aWins: 0, bWins: 0, ties: 0, meetings: 3 }, label: '', score: 0, reasons: [],
  winner: final.a === final.b ? null : final.a > final.b ? a.userId : b.userId, final,
});
const settledAt = '2026-11-24T12:00:00Z';
const lastWeek = (games: any[]) => ({ season: '2026', week: 12, games, chosenAt: settledAt, settled: true, settledAt }) as any;

test('the plane over the loser names the team that beat them', () => {
  const elite = side('u1', 'Elite Band Group', '#ff0000'), feline = side('u2', 'Feline Musk', '#00ff00');
  const pandas = side('u3', 'Trash Pandas', '#0000ff'), other = side('u4', 'Other', '#000000');
  const last = lastWeek([game(pandas, other, { a: 120, b: 90 }), game(elite, feline, { a: 110.5, b: 101 })]);
  const now = Date.parse(settledAt) + 3600_000;
  const s = shameOf(last, 'u2', now)!;
  assert.equal(s.by, 'Elite Band Group');
  assert.equal(s.byColor, '#ff0000');
  assert.deepEqual(s.score, [110.5, 101]);
  assert.equal(shameOf(last, 'u1', now), null, 'no plane over the winner');
  assert.equal(shameOf(last, 'u3', now), null);
  assert.equal(shameOf(last, 'u4', now)?.by, 'Trash Pandas');
});

test('no plane before the week is settled, after a tie, or once the week is up', () => {
  const a = side('u1', 'A', '#111111'), b = side('u2', 'B', '#222222');
  const now = Date.parse(settledAt) + 3600_000;
  assert.equal(shameOf({ ...lastWeek([game(a, b, { a: 100, b: 90 })]), settled: false }, 'u2', now), null);
  assert.equal(shameOf(lastWeek([game(a, b, { a: 95, b: 95 })]), 'u2', now), null);
  assert.equal(shameOf(lastWeek([game(a, b, { a: 100, b: 90 })]), 'u2', Date.parse(settledAt) + 8 * 86_400_000), null);
});
