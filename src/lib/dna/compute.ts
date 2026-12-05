/**
 * Manager DNA: a scouting report on every manager, from everything they've done in the league's
 * archive. Pure: the server reads the rows (lib/dna/server), this counts, the tests check it.
 *
 *   Lineup IQ     every week's lineup against the best one the roster could have started (its
 *                 real points): the share of the best they got, the points left on the bench, the
 *                 games lost with the winning lineup sitting there, and the costliest call.
 *   Moves         adds, drops and trades a season, waiver budget spent and the biggest bid, and
 *                 when they make their moves (hour of the week, for the browser's own time zone).
 *   Trades        each trade judged by what came of it: the starter points each side got from what
 *                 it received, for as long as it kept it. In a redraft league that's the rest of the
 *                 season; in a dynasty or keeper league it runs on through every later season the
 *                 player starts for that manager. A traded draft pick is judged by the player taken
 *                 with it, from his rookie year on, when the archive shows which player that was (a
 *                 team with two picks in the round, one its own and one traded for, can't be told
 *                 apart, so that pick is left out and counted as unjudged). A trade still playing
 *                 out (this season's, or one with picks not yet drafted) is listed but kept out of
 *                 the record and the archetypes. Waiver budget traded isn't judged.
 *   Pickups       the adds that paid off most (starter points for them afterwards), and the drops
 *                 that got away (starter points for someone else in the league afterwards).
 *   The draft     where their early picks go (positions, rounds one to three), their best pick, and
 *                 how many of their picks are still on the roster at the end of the regular season.
 *   Luck          their record against what their scores would have won against the whole league
 *                 every week (all-play): above it is luck, below it is the schedule.
 *   Clutch        their record in regular-season games decided by under five points.
 *   Rivals        the managers they beat most and lose to most (three meetings or more).
 *   The traits    each measure ranked against the league's other managers; the most extreme is the
 *                 archetype. Every line quotes a real number.
 */

import { bestLineup, type Pos } from '../edge/metrics.ts';

export interface DnaSeason {
  seasonId: string; season: number; playoffStart: number; slots: string[]; faabBudget: number | null;
  /** Dynasty and keeper players carry over: a trade's players are followed across seasons. */
  kind: 'redraft' | 'keeper' | 'dynasty';
  /** The season is over. */
  final: boolean;
}
/** A draft pick that changed hands in a trade: its round and season, who it came from and went to (roster ids). */
export interface TradedPick { season: string; round: number; from: number; to: number }
export interface DnaTeam { seasonId: string; rosterId: number; ownerId: string; teamName: string; finalRank: number | null }
export interface DnaMatchup { seasonId: string; week: number; rosterId: number; matchupId: number | null; points: number; starters: string[]; startersPoints: number[]; players: string[]; playersPoints: Record<string, number> }
export interface DnaTx { seasonId: string; week: number; type: string; createdAt: number | null; adds: Record<string, number> | null; drops: Record<string, number> | null; faabBid: number | null; picks?: TradedPick[] | null }
export interface DnaPick { seasonId: string; round: number; rosterId: number; playerId: string; position: string | null; isKeeper: boolean }

export interface DnaInput {
  seasons: DnaSeason[]; teams: DnaTeam[]; matchups: DnaMatchup[]; transactions: DnaTx[]; picks: DnaPick[];
  managers: Record<string, { name: string; avatar: string | null }>;
  positionOf: (playerId: string) => string | null;
  nameOf: (playerId: string) => string;
}

export interface JudgedTrade { season: number; week: number; got: string[]; gave: string[]; net: number; with: string }
export interface PlayerMoment { playerId: string; name: string; season: number; week: number; points: number }
export interface Trait { id: string; name: string; stat: string; roast: string; pct: number; strength: number }
export interface Dna {
  userId: string; name: string; avatar: string | null;
  seasons: number[]; games: number;
  record: { w: number; l: number; t: number }; titles: number; finals: number;
  lineup: { weeks: number; efficiency: number; benchLost: number; lostOnBench: number; perSeason: { season: number; efficiency: number; benchLost: number }[];
    worst: { season: number; week: number; lost: number; sat: { name: string; points: number } | null } | null };
  moves: { adds: number; drops: number; trades: number; perSeason: number; faabSpent: number; faabShare: number | null; biggestBid: { amount: number; name: string; season: number } | null; hours: number[] };
  trades: {
    /** Trades judged (settled); those still playing out; picks that couldn't be traced. */
    count: number; pending: number; unjudgedPicks: number;
    won: number; lost: number; net: number;
    best: JudgedTrade | null; worst: JudgedTrade | null;
    /** Trades still playing out, newest first, with how they stand so far. */
    open: JudgedTrade[];
    partners: { userId: string; name: string; count: number; net: number }[];
    /** Whether players were followed across seasons (dynasty and keeper leagues). */
    longTerm: boolean;
  };
  pickups: PlayerMoment[]; gotAway: (PlayerMoment & { by: string })[];
  draft: { picks: number; early: Record<string, number>; best: (PlayerMoment & { round: number }) | null; kept: number | null };
  luck: { actual: number; allPlay: number; wins: number; expected: number };
  clutch: { w: number; l: number };
  consistency: { sd: number; leagueSd: number };
  rivals: { best: { userId: string; name: string; w: number; l: number } | null; worst: { userId: string; name: string; w: number; l: number } | null };
  radar: { axis: string; pct: number }[];
  traits: Trait[];
  archetype: Trait;
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const sd = (xs: number[]) => { if (xs.length < 2) return 0; const m = sum(xs) / xs.length; return Math.sqrt(sum(xs.map(x => (x - m) ** 2)) / xs.length); };

export function computeDna(input: DnaInput): Dna[] {
  const season = new Map(input.seasons.map(s => [s.seasonId, s]));
  const ownerOf = new Map(input.teams.map(t => [`${t.seasonId}|${t.rosterId}`, t.ownerId]));
  const owner = (sid: string, rid: number) => ownerOf.get(`${sid}|${rid}`) ?? null;
  const nameOfUser = (u: string) => input.managers[u]?.name ?? 'A former manager';
  const regular = (m: { seasonId: string; week: number }) => m.week < (season.get(m.seasonId)?.playoffStart ?? 15);

  const bySeason = new Map<string, DnaMatchup[]>();
  for (const m of input.matchups) bySeason.set(m.seasonId, [...(bySeason.get(m.seasonId) ?? []), m]);
  const weekOf = new Map<string, DnaMatchup[]>();
  for (const m of input.matchups) if (m.matchupId != null) weekOf.set(`${m.seasonId}|${m.week}`, [...(weekOf.get(`${m.seasonId}|${m.week}`) ?? []), m]);

  // Points each player scored as a starter, by season, roster and week.
  const started = new Map<string, Map<string, number>>(); // `${sid}|${rid}|${week}` -> pid -> pts
  for (const m of input.matchups) {
    const by = new Map<string, number>();
    m.starters.forEach((pid, i) => { if (pid && pid !== '0') by.set(pid, Number(m.startersPoints[i] ?? m.playersPoints[pid] ?? 0)); });
    started.set(`${m.seasonId}|${m.rosterId}|${m.week}`, by);
  }
  // The same, by manager across every season: a dynasty player followed wherever the manager is.
  const seasonNum = (sid: string) => season.get(sid)?.season ?? 0;
  const byOwner = new Map<string, { s: number; w: number; pts: Map<string, number> }[]>();
  for (const m of input.matchups) {
    const o = owner(m.seasonId, m.rosterId); if (!o) continue;
    byOwner.set(o, [...(byOwner.get(o) ?? []), { s: seasonNum(m.seasonId), w: m.week, pts: started.get(`${m.seasonId}|${m.rosterId}|${m.week}`)! }]);
  }
  /** A player's starter points for a manager from a season and week on: that season only, or every one after it too. */
  const startedFor = (o: string | null, pid: string, fromSeason: number, fromWeek: number, carry: boolean) =>
    !o ? 0 : sum((byOwner.get(o) ?? []).filter(x => (x.s === fromSeason && x.w >= fromWeek) || (carry && x.s > fromSeason)).map(x => x.pts.get(pid) ?? 0));
  const seasonIdOf = new Map(input.seasons.map(s => [String(s.season), s.seasonId]));

  const weeksOf = new Map<string, number[]>();
  for (const m of input.matchups) weeksOf.set(m.seasonId, [...new Set([...(weeksOf.get(m.seasonId) ?? []), m.week])].sort((a, b) => a - b));
  /** A player's starter points for a roster from a week on, that season. */
  const startedFrom = (sid: string, rid: number, pid: string, from: number) =>
    sum((weeksOf.get(sid) ?? []).filter(w => w >= from).map(w => started.get(`${sid}|${rid}|${w}`)?.get(pid) ?? 0));
  /** A player's starter points for any roster but one, from a week on, and who got the most of them. */
  const startedElsewhere = (sid: string, rid: number, pid: string, from: number) => {
    const by = new Map<number, number>();
    for (const m of bySeason.get(sid) ?? []) if (m.rosterId !== rid && m.week >= from) {
      const p = started.get(`${sid}|${m.rosterId}|${m.week}`)?.get(pid);
      if (p) by.set(m.rosterId, (by.get(m.rosterId) ?? 0) + p);
    }
    const top = [...by].sort((a, b) => b[1] - a[1])[0];
    return { points: sum([...by.values()]), rosterId: top?.[0] ?? null };
  };

  // Head to head: the two sides of each game.
  const games = new Map<string, DnaMatchup[]>();
  for (const m of input.matchups) if (m.matchupId != null) games.set(`${m.seasonId}|${m.week}|${m.matchupId}`, [...(games.get(`${m.seasonId}|${m.week}|${m.matchupId}`) ?? []), m]);

  const users = [...new Set(input.teams.map(t => t.ownerId).filter(Boolean))];
  const raw = users.map((userId): Dna => {
    const mine = input.teams.filter(t => t.ownerId === userId);
    const rosterIn = new Map(mine.map(t => [t.seasonId, t.rosterId]));
    const isMine = (sid: string, rid: number) => rosterIn.get(sid) === rid;
    const seasons = [...new Set(mine.map(t => season.get(t.seasonId)?.season).filter((s): s is number => Boolean(s)))].sort();

    // ── Lineup IQ ──
    let got = 0, best = 0, lostOnBench = 0, weeks = 0;
    const per = new Map<number, { got: number; best: number }>();
    let worst: Dna['lineup']['worst'] = null;
    const myWeeks = input.matchups.filter(m => isMine(m.seasonId, m.rosterId));
    for (const m of myWeeks) {
      const s = season.get(m.seasonId); if (!s || !m.players.length) continue;
      const roster = m.players.map(id => ({ id, pos: input.positionOf(id) as Pos })).filter(p => p.pos);
      const lineup = bestLineup(roster, s.slots, p => Number(m.playersPoints[p.id] ?? 0));
      const opt = sum(lineup.map(x => (x.player ? Number(m.playersPoints[x.player.id] ?? 0) : 0)));
      const actual = Number(m.points);
      if (opt <= 0) continue;
      weeks++; got += Math.min(actual, opt); best += opt;
      const ps = per.get(s.season) ?? { got: 0, best: 0 }; ps.got += Math.min(actual, opt); ps.best += opt; per.set(s.season, ps);
      const lost = opt - actual;
      // The game lost with the winning lineup on the bench.
      const opp = m.matchupId != null ? games.get(`${m.seasonId}|${m.week}|${m.matchupId}`)?.find(x => x.rosterId !== m.rosterId) : null;
      if (opp && actual < Number(opp.points) && opt > Number(opp.points)) lostOnBench++;
      if (!worst || lost > worst.lost) {
        const bench = m.players.filter(id => !m.starters.includes(id)).map(id => ({ id, pts: Number(m.playersPoints[id] ?? 0) })).sort((a, b) => b.pts - a.pts)[0];
        worst = { season: s.season, week: m.week, lost: r1(lost), sat: bench && bench.pts > 0 ? { name: input.nameOf(bench.id), points: r1(bench.pts) } : null };
      }
    }

    // ── Moves ──
    const txs = input.transactions.filter(t => {
      const rids = [...Object.values(t.adds ?? {}), ...Object.values(t.drops ?? {})].map(Number);
      return rids.some(rid => isMine(t.seasonId, rid));
    });
    let adds = 0, drops = 0, trades = 0, faab = 0;
    let biggest: Dna['moves']['biggestBid'] = null;
    const hours = new Array(168).fill(0);
    const faabBySeason = new Map<string, number>();
    const pickups: PlayerMoment[] = [], gotAway: (PlayerMoment & { by: string })[] = [];
    for (const t of txs) {
      const rid = rosterIn.get(t.seasonId)!, s = season.get(t.seasonId);
      // When they move: a waiver claim's time is when the league ran it, not when they made it.
      if (t.createdAt && t.type !== 'waiver') { const d = new Date(t.createdAt); hours[d.getUTCDay() * 24 + d.getUTCHours()]++; }
      if (t.type === 'trade') { trades++; continue; }
      for (const [pid, r] of Object.entries(t.adds ?? {})) if (Number(r) === rid) {
        adds++;
        const pts = startedFrom(t.seasonId, rid, pid, t.week);
        if (s && pts >= 20) pickups.push({ playerId: pid, name: input.nameOf(pid), season: s.season, week: t.week, points: r1(pts) });
        if (t.type === 'waiver' && t.faabBid) {
          faab += t.faabBid; faabBySeason.set(t.seasonId, (faabBySeason.get(t.seasonId) ?? 0) + t.faabBid);
          if (s && (!biggest || t.faabBid > biggest.amount)) biggest = { amount: t.faabBid, name: input.nameOf(pid), season: s.season };
        }
      }
      for (const [pid, r] of Object.entries(t.drops ?? {})) if (Number(r) === rid) {
        drops++;
        const away = startedElsewhere(t.seasonId, rid, pid, t.week);
        const by = away.rosterId !== null ? owner(t.seasonId, away.rosterId) : null;
        if (s && away.points >= 20 && by) gotAway.push({ playerId: pid, name: input.nameOf(pid), season: s.season, week: t.week, points: r1(away.points), by });
      }
    }
    const budgets = [...faabBySeason].map(([sid, spent]) => { const b = season.get(sid)?.faabBudget; return b ? spent / b : null; }).filter((x): x is number => x !== null);

    // ── Trades, judged by what came of them ──
    const judged: JudgedTrade[] = [], open: JudgedTrade[] = [];
    const partners = new Map<string, { count: number; net: number }>();
    let unjudgedPicks = 0;
    const latestSeason = Math.max(0, ...input.seasons.map(x => x.season));
    /** The player drafted with a traded pick, when the archive can tell: the receiver's only pick in that round. */
    const draftedWith = (p: TradedPick): { playerId: string; season: number } | 'later' | null => {
      const sid = seasonIdOf.get(String(p.season));
      if (!sid || !input.picks.some(x => x.seasonId === sid)) return Number(p.season) > latestSeason || !sid ? 'later' : null;
      const theirs = input.picks.filter(x => x.seasonId === sid && x.rosterId === p.to && x.round === p.round && !x.isKeeper);
      return theirs.length === 1 ? { playerId: theirs[0].playerId, season: Number(p.season) } : null;
    };
    for (const t of txs.filter(x => x.type === 'trade')) {
      const rid = rosterIn.get(t.seasonId)!, s = season.get(t.seasonId); if (!s) continue;
      const carry = s.kind !== 'redraft';
      const gotIds = Object.entries(t.adds ?? {}).filter(([, r]) => Number(r) === rid).map(([p]) => p);
      const gaveIds = Object.entries(t.drops ?? {}).filter(([, r]) => Number(r) === rid).map(([p]) => p);
      const picksIn = (t.picks ?? []).filter(p => p.to === rid), picksOut = (t.picks ?? []).filter(p => p.from === rid);
      if (!gotIds.length && !gaveIds.length && !picksIn.length && !picksOut.length) continue;
      const otherR = gaveIds.map(p => Number(t.adds?.[p])).find(Number.isFinite) ?? picksOut.map(p => p.to)[0]
        ?? Object.values(t.drops ?? {}).map(Number).find(r => r !== rid) ?? picksIn.map(p => p.from)[0];
      const other = otherR !== undefined ? owner(t.seasonId, otherR) : null;
      const me = userId;
      let gain = sum(gotIds.map(p => startedFor(me, p, s.season, t.week + 1, carry)));
      let loss = sum(gaveIds.map(p => startedFor(other, p, s.season, t.week + 1, carry)));
      // A trade from a season still being played is still playing out.
      let pending = !s.final;
      const gotNames = gotIds.map(input.nameOf), gaveNames = gaveIds.map(input.nameOf);
      for (const [list, side] of [[picksIn, 'in'], [picksOut, 'out']] as const) {
        for (const p of list) {
          const label = `${p.season} round ${p.round} pick`;
          const d = draftedWith(p);
          if (d === 'later') { pending = true; (side === 'in' ? gotNames : gaveNames).push(label); continue; }
          if (!d) { unjudgedPicks++; (side === 'in' ? gotNames : gaveNames).push(`${label} (untraced)`); continue; }
          // The pick's player, for the manager who held it, from his rookie year on.
          const holder = side === 'in' ? me : other;
          const pts = startedFor(holder, d.playerId, d.season, 1, true);
          (side === 'in' ? gotNames : gaveNames).push(`${label} (${input.nameOf(d.playerId)})`);
          if (side === 'in') gain += pts; else loss += pts;
        }
      }
      const row: JudgedTrade = { season: s.season, week: t.week, got: gotNames, gave: gaveNames, net: r1(gain - loss), with: other ?? '' };
      if (pending) { open.push(row); continue; }
      judged.push(row);
      if (other) { const p = partners.get(other) ?? { count: 0, net: 0 }; p.count++; p.net += row.net; partners.set(other, p); }
    }

    // ── The draft ──
    const myPicks = input.picks.filter(p => isMine(p.seasonId, p.rosterId) && !p.isKeeper);
    const early: Record<string, number> = {};
    for (const p of myPicks.filter(p => p.round <= 3)) { const pos = p.position ?? input.positionOf(p.playerId) ?? '?'; early[pos] = (early[pos] ?? 0) + 1; }
    let bestPick: Dna['draft']['best'] = null, keptN = 0, keptOf = 0;
    for (const p of myPicks) {
      const s = season.get(p.seasonId); if (!s) continue;
      const pts = startedFrom(p.seasonId, p.rosterId, p.playerId, 1);
      if (p.round >= 3 && pts > 0 && (!bestPick || pts > bestPick.points)) bestPick = { playerId: p.playerId, name: input.nameOf(p.playerId), season: s.season, week: 0, points: r1(pts), round: p.round };
      const lastWeek = Math.max(0, ...myWeeks.filter(m => m.seasonId === p.seasonId && regular(m)).map(m => m.week));
      const end = myWeeks.find(m => m.seasonId === p.seasonId && m.week === lastWeek);
      if (end) { keptOf++; if (end.players.includes(p.playerId)) keptN++; }
    }

    // ── Record, luck, clutch, rivals ──
    let w = 0, l = 0, t = 0, cw = 0, cl = 0, allW = 0, allN = 0;
    const scores: number[] = [];
    const h2h = new Map<string, { w: number; l: number }>();
    for (const m of myWeeks) {
      if (m.matchupId == null) continue;
      const opp = games.get(`${m.seasonId}|${m.week}|${m.matchupId}`)?.find(x => x.rosterId !== m.rosterId);
      if (!opp) continue;
      const a = Number(m.points), b = Number(opp.points);
      const rival = owner(m.seasonId, opp.rosterId);
      if (rival) { const r = h2h.get(rival) ?? { w: 0, l: 0 }; if (a > b) r.w++; else if (a < b) r.l++; h2h.set(rival, r); }
      if (!regular(m)) continue;
      scores.push(a);
      if (a > b) w++; else if (a < b) l++; else t++;
      if (Math.abs(a - b) < 5) { if (a > b) cw++; else if (a < b) cl++; }
      const field = (weekOf.get(`${m.seasonId}|${m.week}`) ?? []).filter(x => x.rosterId !== m.rosterId);
      allW += field.filter(x => a > Number(x.points)).length + field.filter(x => a === Number(x.points)).length / 2;
      allN += field.length;
    }
    const played = w + l + t;
    const rivals = [...h2h].filter(([, r]) => r.w + r.l >= 3).map(([u, r]) => ({ userId: u, name: nameOfUser(u), ...r }));
    const bestR = [...rivals].sort((a, b) => (b.w - b.l) - (a.w - a.l) || b.w - a.w)[0] ?? null;
    const worstR = [...rivals].sort((a, b) => (a.w - a.l) - (b.w - b.l) || b.l - a.l)[0] ?? null;

    const n = Math.max(1, seasons.length);
    return {
      userId, name: nameOfUser(userId), avatar: input.managers[userId]?.avatar ?? null,
      seasons, games: played,
      record: { w, l, t }, titles: mine.filter(x => x.finalRank === 1).length, finals: mine.filter(x => x.finalRank === 1 || x.finalRank === 2).length,
      lineup: { weeks, efficiency: best ? got / best : 0, benchLost: r1(best - got), lostOnBench, worst,
        perSeason: [...per].sort((a, b) => a[0] - b[0]).map(([s, v]) => ({ season: s, efficiency: v.best ? v.got / v.best : 0, benchLost: r1(v.best - v.got) })) },
      moves: { adds, drops, trades, perSeason: r1((adds + trades) / n), faabSpent: faab, faabShare: budgets.length ? sum(budgets) / budgets.length : null, biggestBid: biggest, hours },
      trades: {
        count: judged.length, pending: open.length, unjudgedPicks, open: open.sort((a, b) => b.season - a.season || b.week - a.week).slice(0, 5),
        longTerm: input.seasons.some(x => x.kind !== 'redraft'),
        won: judged.filter(x => x.net > 0).length, lost: judged.filter(x => x.net < 0).length, net: r1(sum(judged.map(x => x.net))),
        best: [...judged].sort((a, b) => b.net - a.net)[0] ?? null, worst: [...judged].sort((a, b) => a.net - b.net)[0] ?? null,
        partners: [...partners].map(([u, p]) => ({ userId: u, name: nameOfUser(u), count: p.count, net: r1(p.net) })).sort((a, b) => b.count - a.count),
      },
      pickups: pickups.sort((a, b) => b.points - a.points).slice(0, 5),
      gotAway: gotAway.sort((a, b) => b.points - a.points).slice(0, 5),
      draft: { picks: myPicks.length, early, best: bestPick, kept: keptOf ? keptN / keptOf : null },
      luck: { actual: played ? (w + t / 2) / played : 0, allPlay: allN ? allW / allN : 0, wins: w, expected: r1(allN ? (allW / allN) * played : 0) },
      clutch: { w: cw, l: cl },
      consistency: { sd: r1(sd(scores)), leagueSd: 0 },
      rivals: { best: bestR && bestR.w > bestR.l ? bestR : null, worst: worstR && worstR.l > worstR.w ? worstR : null },
      radar: [], traits: [], archetype: null as unknown as Trait,
    };
  }).filter(d => d.games > 0 || d.lineup.weeks > 0);

  // ── Traits, ranked against the league ──
  const leagueSd = sd(input.matchups.filter(m => regular(m) && m.matchupId != null).map(m => Number(m.points)));
  const pctOf = (vals: number[], v: number) => (vals.length > 1 ? Math.round((vals.filter(x => x < v).length + vals.filter(x => x === v).length / 2 - 0.5) / (vals.length - 1) * 100) : 50);
  const col = (f: (d: Dna) => number | null) => raw.map(f).filter((x): x is number => x !== null && Number.isFinite(x));
  const metric = {
    lineup: (d: Dna) => (d.lineup.weeks >= 8 ? d.lineup.efficiency : null),
    activity: (d: Dna) => d.moves.perSeason,
    dealing: (d: Dna) => d.moves.trades / Math.max(1, d.seasons.length),
    tradeSkill: (d: Dna) => (d.trades.count >= 3 ? d.trades.net / d.trades.count : null),
    luck: (d: Dna) => (d.games >= 10 ? d.luck.actual - d.luck.allPlay : null),
    clutch: (d: Dna) => (d.clutch.w + d.clutch.l >= 4 ? d.clutch.w / (d.clutch.w + d.clutch.l) : null),
    spend: (d: Dna) => d.moves.faabShare,
    loyalty: (d: Dna) => (d.draft.picks >= 10 ? d.draft.kept : null),
  };
  const cols = Object.fromEntries(Object.entries(metric).map(([k, f]) => [k, col(f)])) as Record<keyof typeof metric, number[]>;
  const p = (k: keyof typeof metric, d: Dna) => { const v = metric[k](d); return v === null ? null : pctOf(cols[k], v); };
  const pctTxt = (x: number) => `${Math.round(x * 100)}%`;

  const mostTitles = Math.max(0, ...raw.map(d => d.titles));
  for (const d of raw) {
    d.consistency.leagueSd = r1(leagueSd);
    const traits: Trait[] = [];
    const add = (id: string, name: string, pct: number | null, stat: string, roast: string, high: boolean) => {
      if (pct === null) return;
      const strength = high ? (pct - 50) / 50 : (50 - pct) / 50;
      if (strength > 0) traits.push({ id, name, stat, roast, pct, strength });
    };
    const L = d.lineup, M = d.moves, T = d.trades, n = Math.max(1, d.seasons.length);
    const lp = p('lineup', d);
    add('savant', 'The Lineup Savant', lp, `${pctTxt(L.efficiency)} of the best possible lineup, week in, week out`, `Starts the right guys ${pctTxt(L.efficiency)} of the time. Insufferable about it.`, true);
    add('bench', 'The Bench Disaster', lp, `${L.benchLost.toFixed(0)} points left on the bench, ${L.lostOnBench} game${L.lostOnBench === 1 ? '' : 's'} lost with the winning lineup sitting there`,
      `${L.benchLost.toFixed(0)} points left on the bench. ${L.lostOnBench ? `Lost ${L.lostOnBench} game${L.lostOnBench === 1 ? '' : 's'} they had already won, on paper.` : 'The bench is where the points go to die.'}`, false);
    const ap = p('activity', d);
    add('tinkerer', 'The Tinkerer', ap, `${M.perSeason} moves a season, ${M.adds} adds in all`, `${M.adds} adds in ${n} season${n === 1 ? '' : 's'}. The waiver wire has them on speed dial.`, true);
    add('statue', 'The Statue', ap, `${M.perSeason} moves a season`, `${M.adds} adds in ${n} season${n === 1 ? '' : 's'}. Drafts, sets, forgets. Checks back in January.`, false);
    const tp = p('tradeSkill', d), dp = p('dealing', d);
    const shark = T.partners.filter(x => x.net < 0).sort((a, b) => a.net - b.net)[0], mark = T.partners.filter(x => x.net > 0).sort((a, b) => b.net - a.net)[0];
    // A shark wins the trades and the points; a mark loses both. Mixed records are neither.
    const sharp = T.net > 0 && T.won >= T.lost, soft = T.net < 0 && T.lost >= T.won;
    add('shark', 'The Shark', sharp ? tp : null, `${T.won}-${T.lost} in trades, ${T.net > 0 ? '+' : ''}${T.net.toFixed(0)} starter points`, `${T.won}-${T.lost} in trades and up ${T.net.toFixed(0)} points.${mark ? ` Favourite customer: ${mark.name}.` : ''}`, true);
    add('mark', 'The Mark', soft ? tp : null, `${T.won}-${T.lost} in trades, ${T.net.toFixed(0)} starter points`, `${T.won}-${T.lost} in trades, ${Math.abs(T.net).toFixed(0)} points given away.${shark ? ` ${shark.name} sends their regards.` : ''}`, false);
    if (tp === null) add('dealer', 'The Dealmaker', dp, `${M.trades} trade${M.trades === 1 ? '' : 's'}`, `${M.trades} trades. Will send you an offer before you finish reading this.`, true);
    const lu = p('luck', d);
    add('lucky', 'The Lucky Charm', lu, `${d.luck.wins} wins on scores that would have earned ${d.luck.expected.toFixed(1)}`, `${d.luck.wins} wins from scores worth ${d.luck.expected.toFixed(1)}. The schedule makers owe someone an apology.`, true);
    add('snakebit', 'The Snakebitten', lu, `${d.luck.wins} wins on scores that would have earned ${d.luck.expected.toFixed(1)}`, `Scored like a ${d.luck.expected.toFixed(1)}-win team and got ${d.luck.wins}. Always facing the week's highest score.`, false);
    const cp = p('clutch', d);
    add('ice', 'Ice in the Veins', cp, `${d.clutch.w}-${d.clutch.l} in games decided by under five`, `${d.clutch.w}-${d.clutch.l} in games decided by under five. Lives for the Monday night sweat.`, true);
    add('choker', 'The Choker', cp, `${d.clutch.w}-${d.clutch.l} in games decided by under five`, `${d.clutch.w}-${d.clutch.l} in one-score games. Close is where their seasons go to die.`, false);
    const sp = p('spend', d);
    if (M.faabShare !== null) add('spender', 'The Big Spender', sp, `${pctTxt(M.faabShare)} of the waiver budget a season${M.biggestBid ? `, top bid $${M.biggestBid.amount} on ${M.biggestBid.name}` : ''}`,
      `Spends ${pctTxt(M.faabShare)} of the budget a season.${M.biggestBid ? ` Dropped $${M.biggestBid.amount} on ${M.biggestBid.name} and never looked back.` : ''}`, true);
    const lo = p('loyalty', d);
    if (d.draft.kept !== null) {
      add('loyal', 'The Loyalist', lo, `${pctTxt(d.draft.kept)} of their draft picks still on the roster at season's end`, `Keeps ${pctTxt(d.draft.kept)} of their picks. Marries their draft class.`, true);
      add('churner', 'The Churner', lo, `${pctTxt(d.draft.kept)} of their draft picks still on the roster at season's end`, `Only ${pctTxt(d.draft.kept)} of their picks survive the season. Draft day is a suggestion.`, false);
    }
    // The dynasty: the most titles in the league, and at least two.
    if (d.titles >= 2 && d.titles === mostTitles) traits.push({ id: 'dynasty', name: 'The Dynasty', stat: `${d.titles} titles, the most in the league`, roast: `${d.titles} titles. Everyone else is playing for second.`, pct: 100, strength: 1.1 });
    traits.sort((a, b) => b.strength - a.strength);
    d.traits = traits.filter(x => x.strength >= 0.3).slice(0, 4);
    d.radar = [
      { axis: 'Lineup IQ', pct: lp ?? 50 }, { axis: 'Activity', pct: ap ?? 50 }, { axis: 'Trading', pct: tp ?? dp ?? 50 },
      { axis: 'Luck', pct: lu ?? 50 }, { axis: 'Clutch', pct: cp ?? 50 }, { axis: 'Loyalty', pct: lo ?? 50 },
    ];
  }
  // Archetypes, shared out: the most distinctive managers choose first, and each takes the
  // strongest of its traits nobody has taken, so a league isn't three Snakebittens.
  const STEADY: Trait = { id: 'steady', name: 'The Steady Hand', stat: 'Nothing about them is extreme', roast: 'Middle of the league in everything. That is its own kind of statement.', pct: 50, strength: 0 };
  const taken = new Set<string>();
  for (const d of [...raw].sort((a, b) => (b.traits[0]?.strength ?? 0) - (a.traits[0]?.strength ?? 0))) {
    const pick = d.traits.find(t => !taken.has(t.id)) ?? d.traits[0] ?? STEADY;
    taken.add(pick.id);
    d.archetype = pick;
  }
  return raw.sort((a, b) => b.seasons.length - a.seasons.length || a.name.localeCompare(b.name));
}
