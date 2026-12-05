import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSwings, gameLeft, storyLabel, swingSize, type SwingGame, type SwingPlay, type SwingStarter } from '../src/lib/live/swing.ts';
import { DEFAULT_CALIBRATION } from '../src/lib/sim/calibrationDefaults.ts';
import { forecastMatchup, type StarterLine } from '../src/lib/sim/matchupOdds.ts';

const MIN = 60_000, K = Date.UTC(2026, 10, 15, 18);

test('the clock: a quarter is a quarter, overtime is nearly over, before kickoff is everything', () => {
  assert.equal(gameLeft(1, '15:00'), 1);
  assert.equal(gameLeft(2, '0:00'), 0.5);
  assert.equal(gameLeft(4, '7:30'), 0.125);
  assert.equal(gameLeft(5, '8:00'), 0.02);
  assert.equal(gameLeft(0, ''), 1);
});

test('a lead late in the game is worth more than the same lead early (the clock-aware model)', () => {
  const line = (actual: number, left: number): StarterLine => ({ playerId: 'x', name: 'x', position: 'WR', nflTeam: 'KC', projected: 15, actual, phase: 'playing', left });
  const early = forecastMatchup([line(10, 0.9)], [line(0, 0.9)]).aWinProb;
  const late = forecastMatchup([line(10, 0.05)], [line(0, 0.05)]).aWinProb;
  assert.ok(late > early, `late ${late} should beat early ${early}`);
  // Without a clock, the old rule still stands.
  const old = forecastMatchup([{ ...line(10, 0), left: undefined }], [{ ...line(0, 0), left: undefined }]).aWinProb;
  assert.ok(old > 0.5 && old < 1);
});

/** Two teams, one starter each, playing in the same game: the host's man scores late. */
function game(o: { hostLate: number; guestEarly: number; state?: SwingGame['state'] }) {
  const ticks = Array.from({ length: 61 }, (_, m) => ({ at: K + m * MIN * 3, period: Math.min(4, Math.floor(m / 15) + 1), clock: `${15 - (m % 15)}:00` }));
  ticks[60] = { at: K + 180 * MIN, period: 4, clock: '0:00' };
  const g: SwingGame = { home: 'KC', away: 'BUF', kickoff: K, state: o.state ?? 'post', ticks };
  const starters: SwingStarter[] = [
    { playerId: 'h', side: 'host', name: 'Host Guy', position: 'WR', team: 'KC', projected: 14, official: o.hostLate },
    { playerId: 'g', side: 'guest', name: 'Guest Guy', position: 'WR', team: 'BUF', projected: 14, official: o.guestEarly },
  ];
  const plays: SwingPlay[] = [
    { id: 'p1', at: K + 10 * MIN, credits: [{ playerId: 'g', points: o.guestEarly }], text: 'Guest Guy 60 yd TD', scoring: true, team: 'BUF', period: 1, clock: '5:00' },
    { id: 'p2', at: K + 175 * MIN, credits: [{ playerId: 'h', points: o.hostLate }], text: 'Host Guy 70 yd TD', scoring: true, team: 'KC', period: 4, clock: '1:00' },
  ];
  return { starters, games: [g], plays };
}

test('a late winning score is a comeback, and the biggest swing', () => {
  const s = buildSwings({ ...game({ hostLate: 20, guestEarly: 12 }), calibration: DEFAULT_CALIBRATION, now: K + 181 * MIN });
  assert.equal(s.verdict.final, true);
  assert.equal(s.verdict.winner, 'host');
  assert.ok(s.verdict.comeback!.p < 0.2, `the host was down to ${s.verdict.comeback!.p}`);
  assert.equal(s.swings[0].id, 'p2');
  assert.ok(swingSize(s.swings[0]) > 40, 'a late touchdown moves it a lot');
  assert.ok(Math.abs(s.points.at(-1)!.p - 1) < 1e-9, 'it ends on the result');
  assert.equal(s.points.at(-1)!.h, 20, 'and on the official score');
  assert.ok(s.verdict.leadChanges >= 1);
  assert.equal(storyLabel(s.verdict).key, 'comeback');
});

test('points the plays miss are spread over the game, so the line still ends on the official score', () => {
  const g = game({ hostLate: 20, guestEarly: 12 });
  g.starters[0].official = 26; // a bonus the play-by-play never showed
  const s = buildSwings({ ...g, calibration: DEFAULT_CALIBRATION, now: K + 181 * MIN });
  assert.equal(s.points.at(-1)!.h, 26);
});

test('a week under way has no winner yet, and ends now', () => {
  const g = game({ hostLate: 0, guestEarly: 12, state: 'in' });
  g.plays.pop();
  g.games[0].ticks = g.games[0].ticks.slice(0, 31);
  const now = K + 92 * MIN;
  const s = buildSwings({ ...g, calibration: DEFAULT_CALIBRATION, now });
  assert.equal(s.verdict.final, false);
  assert.equal(s.verdict.winner, null);
  assert.equal(s.points.at(-1)!.t, now);
  assert.ok(s.points.at(-1)!.p < 0.5, 'the guest is ahead at the half');
  assert.equal(storyLabel(s.verdict).key, 'live');
});

test('alerts: nothing from before you followed, one big swing, the flip, the final, never twice', async () => {
  const { baseline, decide, MIN_GAP } = await import('../src/lib/live/swingAlertRules.ts');
  const full = game({ hostLate: 20, guestEarly: 12 });
  const story = (now: number, plays = full.plays, state: SwingGame['state'] = 'in') => {
    const g = { ...full, plays, games: [{ ...full.games[0], state, ticks: full.games[0].ticks.filter(k => k.at <= now) }] };
    return { ...buildSwings({ ...g, calibration: DEFAULT_CALIBRATION, now }), season: 2026, week: 12, host: { userId: 'H', name: 'Host', score: 0 }, guest: { userId: 'G', name: 'Guest', score: 0 } };
  };
  // Followed after the guest's early touchdown: that's old news.
  const early = story(K + 20 * MIN, [full.plays[0]]);
  let sent = baseline(early, 'H');
  assert.equal(decide(early, 'H', null, K + 20 * MIN), null, 'no state yet: nothing');
  assert.equal(decide(early, 'H', sent, K + 21 * MIN), null);
  // The host's late touchdown: a big swing their way.
  const late = story(K + 176 * MIN);
  const a = decide(late, 'H', sent, K + 176 * MIN)!;
  assert.match(a.note.title, /Big swing your way/);
  sent = a.state;
  assert.equal(decide(late, 'H', sent, K + 176 * MIN + MIN_GAP + 1), null, 'never the same play twice');
  // From the other side it's a swing against.
  assert.match(decide(late, 'G', baseline(story(K + 20 * MIN, [full.plays[0]]), 'G'), K + 176 * MIN)!.note.title, /Swing against you/);
  // The end.
  const end = story(K + 181 * MIN, full.plays, 'post');
  const f = decide(end, 'H', sent, K + 181 * MIN)!;
  assert.match(f.note.title, /^You won/);
  assert.match(f.note.body, /comeback/);
  assert.equal(decide(end, 'H', f.state, K + 190 * MIN), null, 'the final once');
});
