import { test } from 'node:test';
import assert from 'node:assert/strict';
import { computeDna, type DnaInput, type DnaMatchup } from '../src/lib/dna/compute.ts';

// A two-team league, one season, three regular-season weeks. Slots: one QB, one RB.
const POS: Record<string, string> = { qa: 'QB', ra: 'RB', rb2: 'RB', qb: 'QB', rb: 'RB', fa: 'RB' };
const m = (week: number, rosterId: number, starters: string[], players: Record<string, number>): DnaMatchup => ({
  seasonId: 's1', week, rosterId, matchupId: 1,
  points: starters.reduce((s, id) => s + (players[id] ?? 0), 0), starters, startersPoints: starters.map(id => players[id] ?? 0),
  players: Object.keys(players), playersPoints: players,
});

function league(): DnaInput {
  return {
    seasons: [{ seasonId: 's1', season: 2025, playoffStart: 15, slots: ['QB', 'RB', 'BN', 'BN'], faabBudget: 100, kind: 'redraft', final: true }],
    teams: [
      { seasonId: 's1', rosterId: 1, ownerId: 'A', teamName: 'Alpha', finalRank: 1 },
      { seasonId: 's1', rosterId: 2, ownerId: 'B', teamName: 'Bravo', finalRank: 2 },
    ],
    matchups: [
      // Week 1: Alpha starts ra (5) over rb2 (20) and loses 25 to 28; the bench had the win.
      m(1, 1, ['qa', 'ra'], { qa: 20, ra: 5, rb2: 20 }), m(1, 2, ['qb', 'rb'], { qb: 18, rb: 10 }),
      // Week 2: after the trade (Alpha gets rb, Bravo gets rb2), and Bravo has picked up fa.
      m(2, 1, ['qa', 'rb'], { qa: 20, rb: 15, ra: 2 }), m(2, 2, ['qb', 'rb2'], { qb: 18, rb2: 4, fa: 0 }),
      m(3, 1, ['qa', 'rb'], { qa: 20, rb: 15, ra: 2 }), m(3, 2, ['qb', 'fa'], { qb: 18, fa: 30, rb2: 4 }),
    ],
    transactions: [
      { seasonId: 's1', week: 1, type: 'trade', createdAt: Date.UTC(2025, 8, 10, 3), adds: { rb: 1, rb2: 2 }, drops: { rb: 2, rb2: 1 }, faabBid: null },
      { seasonId: 's1', week: 2, type: 'free_agent', createdAt: Date.UTC(2025, 8, 16, 2), adds: { fa: 2 }, drops: null, faabBid: null },
      { seasonId: 's1', week: 2, type: 'waiver', createdAt: Date.UTC(2025, 8, 17, 9), adds: { x: 1 }, drops: { fa2: 1 }, faabBid: 40 },
    ],
    picks: [
      { seasonId: 's1', round: 1, rosterId: 1, playerId: 'ra', position: 'RB', isKeeper: false },
      { seasonId: 's1', round: 3, rosterId: 1, playerId: 'qa', position: 'QB', isKeeper: false },
    ],
    managers: { A: { name: 'Alpha', avatar: null }, B: { name: 'Bravo', avatar: null } },
    positionOf: id => POS[id] ?? null,
    nameOf: id => id.toUpperCase(),
  };
}

test('lineup IQ: the best lineup, the points left on the bench, the game lost with the win sitting there', () => {
  const a = computeDna(league()).find(d => d.userId === 'A')!;
  assert.equal(a.lineup.weeks, 3);
  assert.equal(a.lineup.benchLost, 15, 'rb2 (20) sat for ra (5) in week 1');
  assert.equal(a.lineup.lostOnBench, 1);
  assert.equal(a.lineup.worst?.week, 1);
  assert.equal(a.lineup.worst?.sat?.name, 'RB2');
  assert.ok(Math.abs(a.lineup.efficiency - (25 + 35 + 35) / (40 + 35 + 35)) < 1e-9);
});

test('trades are judged by the starter points each side got afterwards', () => {
  const [a, b] = ['A', 'B'].map(u => computeDna(league()).find(d => d.userId === u)!);
  // Alpha got rb (15 + 15 as a starter); Bravo got rb2 (4 in week 2, benched in week 3).
  assert.equal(a.trades.net, 30 - 4);
  assert.equal(a.trades.won, 1);
  assert.equal(b.trades.lost, 1);
  assert.equal(a.trades.partners[0].name, 'Bravo');
});

test('pickups, record, the draft and when they move', () => {
  const [a, b] = ['A', 'B'].map(u => computeDna(league()).find(d => d.userId === u)!);
  assert.deepEqual(b.pickups.map(p => [p.name, p.points]), [['FA', 30]], 'fa scored 30 as a starter after the add');
  assert.deepEqual(a.record, { w: 1, l: 2, t: 0 }, 'lost week 1 (25-28) and week 3 (35-48), won week 2');
  assert.equal(a.titles, 1);
  assert.equal(a.draft.picks, 2);
  assert.deepEqual(a.draft.early, { RB: 1, QB: 1 }, 'rounds one to three');
  assert.equal(a.moves.biggestBid?.amount, 40);
  assert.equal(a.moves.faabShare, 0.4);
  // The trade and the free-agent add are on the clock; the waiver claim (run by the league) isn't.
  assert.equal(a.moves.hours.reduce((x, y) => x + y, 0), 1);
  assert.equal(b.moves.hours.reduce((x, y) => x + y, 0), 2);
});

test('every manager gets an archetype, and no two share one when they have another', () => {
  const all = computeDna(league());
  assert.equal(all.length, 2);
  for (const d of all) assert.ok(d.archetype?.name, `${d.name} has an archetype`);
  const ids = all.map(d => d.archetype.id).filter(id => id !== 'steady');
  assert.equal(new Set(ids).size, ids.length);
  for (const d of all) assert.equal(d.radar.length, 6);
});

test('dynasty: a traded player counts in later seasons, a traded pick counts as the player drafted with it', () => {
  const base = league();
  const s2 = { seasonId: 's2', season: 2026, playoffStart: 15, slots: ['QB', 'RB', 'BN', 'BN'], faabBudget: 100, kind: 'dynasty' as const, final: true };
  const input: DnaInput = {
    ...base,
    seasons: [{ ...base.seasons[0], kind: 'dynasty' }, s2],
    teams: [...base.teams, { seasonId: 's2', rosterId: 1, ownerId: 'A', teamName: 'Alpha', finalRank: null }, { seasonId: 's2', rosterId: 2, ownerId: 'B', teamName: 'Bravo', finalRank: null }],
    matchups: [
      ...base.matchups,
      // The next season: Alpha still starts rb (40), and starts rk, the rookie taken with Bravo's pick (25).
      { ...m(1, 1, ['qa', 'rb', 'rk'], { qa: 10, rb: 40, rk: 25 }), seasonId: 's2' },
      { ...m(1, 2, ['qb', 'rb2'], { qb: 10, rb2: 1 }), seasonId: 's2' },
    ],
    // The trade also sent Bravo's 2026 first to Alpha.
    transactions: base.transactions.map(t => t.type === 'trade' ? { ...t, picks: [{ season: '2026', round: 1, from: 2, to: 1 }] } : t),
    picks: [...base.picks, { seasonId: 's2', round: 1, rosterId: 1, playerId: 'rk', position: 'RB', isKeeper: false }],
    positionOf: id => POS[id] ?? (id === 'rk' ? 'RB' : null),
  };
  const a = computeDna(input).find(d => d.userId === 'A')!;
  // Season one: rb 30 against rb2 4. Season two: rb 40 more, the pick's rookie 25, rb2 1 more.
  assert.equal(a.trades.net, (30 + 40 + 25) - (4 + 1));
  assert.equal(a.trades.longTerm, true);
  assert.ok(a.trades.best!.got.some(g => g.includes('round 1') && g.includes('RK')), 'the pick is named with its player');
  // The same trade with the pick's draft not yet held is still playing out.
  const later = computeDna({ ...input, picks: base.picks, transactions: base.transactions.map(t => t.type === 'trade' ? { ...t, picks: [{ season: '2030', round: 1, from: 2, to: 1 }] } : t) }).find(d => d.userId === 'A')!;
  assert.equal(later.trades.count, 0);
  assert.equal(later.trades.pending, 1);
});

test('a trade in a season still being played is listed, not judged', () => {
  const input = league();
  input.seasons = [{ ...input.seasons[0], final: false }];
  const a = computeDna(input).find(d => d.userId === 'A')!;
  assert.equal(a.trades.count, 0);
  assert.equal(a.trades.pending, 1);
  assert.equal(a.trades.open[0].net, 26, 'with how it stands so far');
});
