/**
 * Swings for this site's league (lib/live/swing): the inputs gathered from what the live views
 * already read, the stories kept, and the history rebuilt. Server only; call inside the league's
 * request (or runAsTenant).
 *
 *   The inputs   the week's lineups and official points (Sleeper for this season, the archive for
 *                earlier ones), Sleeper's projections in the league's scoring, the league's own
 *                calibration, ESPN's scoreboard and play by play (the same cached reads as Game
 *                Day, lib/live/espn), and the play feed's points per play (lib/live/playFeed).
 *   Live         a week being played is worked out on request, kept a few seconds per server.
 *   Kept         a finished week's stories are kept in the archive (swing_stories) once, with the
 *                numbers the all-time board sorts on. A week that can't be told (no games found)
 *                is marked so it isn't asked again.
 *   History      backfill() tells one past week a call, newest first, back through every archived
 *                season, for the cron (api/swing/cron) to run between game days.
 */

import 'server-only';
import { buildSwings, sleeperTeam, storyLabel, type SwingGame, type SwingPlay, type SwingStarter, type SwingStory } from './swing';

export interface Side { rosterId: number; userId: string; name: string; avatar: string | null; score: number }
export interface Story extends SwingStory { season: number; week: number; matchupId: number; host: Side; guest: Side; label: string }

interface WeekInput {
  scoring: Record<string, number> | null;
  matchups: { matchupId: number; sides: (Side & { starters: string[]; points: Record<string, number> })[] }[];
}

// ── The week's lineups ───────────────────────────────────────────────────────

/** The league this season (Sleeper, or ESPN through its adapter), or the archive for earlier ones. */
async function weekInput(season: number, week: number): Promise<WeekInput | null> {
  const api = await import('@/lib/api');
  const { getCurrentLeagueId } = await import('@/config/league');
  const leagueId = await getCurrentLeagueId();
  const league = await api.getLeagueInfo(leagueId).catch(() => null as any);
  if (league && Number(league.season) === season) {
    const [rows, rosters, users] = await Promise.all([
      api.getLeagueMatchups(leagueId, week).catch(() => [] as any[]), api.getLeagueRosters(leagueId).catch(() => [] as any[]), api.getLeagueUsers(leagueId).catch(() => [] as any[]),
    ]);
    const { teamAvatar } = await import('@/lib/teamAvatar');
    const user = (rid: number) => { const r = (rosters as any[]).find(x => x.roster_id === rid); const u = (users as any[]).find(x => x.user_id === r?.owner_id); return { userId: String(r?.owner_id ?? ''), name: u?.metadata?.team_name || u?.display_name || `Team ${rid}`, avatar: teamAvatar(u) || null }; };
    return { scoring: league.scoring_settings ?? null, matchups: group((rows as any[]).map(m => ({ matchupId: m.matchup_id, rosterId: m.roster_id, starters: m.starters ?? [], points: m.players_points ?? {}, score: Number(m.custom_points ?? m.points ?? 0), ...user(m.roster_id) }))) };
  }
  // An earlier season, from the archive.
  const [{ ensureArchive, T }, { currentSite }] = await Promise.all([import('@/lib/archive/db'), import('@/lib/archive/ingest')]);
  const db = await ensureArchive().catch(() => null);
  if (!db) return null;
  const site = await currentSite();
  const { rows } = await db.query(
    `SELECT m.matchup_id, m.roster_id, m.starters, m.players_points, m.points::float AS score, t.owner_id, t.team_name, t.avatar, s.scoring
     FROM ${T('matchups')} m JOIN ${T('seasons')} s USING (site, season_id)
     LEFT JOIN ${T('teams')} t ON t.site = m.site AND t.season_id = m.season_id AND t.roster_id = m.roster_id
     WHERE m.site = $1 AND s.season = $2 AND m.week = $3 AND m.matchup_id IS NOT NULL`, [site, season, week]);
  if (!rows.length) return null;
  return {
    scoring: rows[0].scoring ?? null,
    matchups: group(rows.map(r => ({ matchupId: r.matchup_id, rosterId: r.roster_id, starters: r.starters ?? [], points: r.players_points ?? {}, score: Number(r.score ?? 0), userId: String(r.owner_id ?? ''), name: r.team_name || 'Team', avatar: r.avatar ?? null }))),
  };
}

function group(rows: (Side & { matchupId: number | null; starters: string[]; points: Record<string, number> })[]): WeekInput['matchups'] {
  const by = new Map<number, WeekInput['matchups'][number]['sides']>();
  for (const { matchupId, ...side } of rows) if (matchupId != null) by.set(matchupId, [...(by.get(matchupId) ?? []), side]);
  return [...by].filter(([, s]) => s.length === 2).map(([matchupId, sides]) => ({ matchupId, sides: sides.sort((a, b) => a.rosterId - b.rosterId) }));
}

// ── Telling a week ───────────────────────────────────────────────────────────

/** Every matchup of a week as its story. Null when the week can't be told (no lineups, no games). */
async function tellWeek(season: number, week: number, only?: number): Promise<Story[] | null> {
  const input = await weekInput(season, week);
  if (!input?.matchups.length) return null;
  const [{ espnScoreboard, espnScoreboardWeek, espnPlays }, { playFeed }, { getPlayersDirectory }, { weeklyProjections }, { leagueCalibration }, { getCurrentLeagueId }, api, research] = await Promise.all([
    import('./espn'), import('./playFeed'), import('@/lib/playerStats'), import('@/lib/sim/weeklyProjections'), import('@/lib/sim/leagueCalibration'),
    import('@/config/league'), import('@/lib/api'), import('@/lib/edge/research'),
  ]);
  const nfl = await api.getNFLState().catch(() => null as any);
  const liveWeek = String(nfl?.season) === String(season) && Number(nfl?.week) === week;
  const [gamesRaw, dir, proj, calibration, rows] = await Promise.all([
    liveWeek ? espnScoreboard().catch(() => []) : espnScoreboardWeek(String(season), week).catch(() => []),
    getPlayersDirectory().catch(() => ({} as Record<string, any>)),
    weeklyProjections(String(season), week, ['QB', 'RB', 'WR', 'TE', 'K', 'DEF'], input.scoring).catch(() => new Map<string, number>()),
    getCurrentLeagueId().then(id => leagueCalibration(id)),
    liveWeek ? Promise.resolve([]) : research.weekRows(String(season), week).catch(() => []),
  ]);
  if (!gamesRaw.length) return null;
  // Each player's NFL team that week: the week's stat lines for a finished week, today's otherwise.
  const teamThatWeek = new Map(rows.map(r => [r.id, r.team]));
  const teamOf = (id: string) => teamThatWeek.get(id) ?? (dir[id]?.team ? String(dir[id].team) : /^[A-Z]{2,3}$/.test(id) ? id : null);

  // Each game's clock, from its play by play (the same cached reads as Game Day).
  const games: (SwingGame & { id: string })[] = await Promise.all(gamesRaw.map(async g => {
    const plays = g.state === 'pre' ? [] : await espnPlays(g.id, g.state === 'in', g.lastPlayId).catch(() => []);
    return {
      id: g.id, home: sleeperTeam(g.home.abbr), away: sleeperTeam(g.away.abbr), kickoff: Date.parse(g.kickoff) || 0, state: g.state,
      ticks: plays.filter(p => p.at && p.period).map(p => ({ at: Date.parse(p.at!), period: p.period, clock: p.clock })).filter(k => Number.isFinite(k.at)).sort((a, b) => a.at - b.at),
    };
  }));
  const lastTick = Math.max(0, ...games.flatMap(g => g.ticks.map(k => k.at)));
  const now = liveWeek ? Date.now() : lastTick + 60_000;

  const stories: Story[] = [];
  for (const m of input.matchups) {
    if (only !== undefined && m.matchupId !== only) continue;
    const [h, g] = m.sides;
    const starters: SwingStarter[] = [];
    for (const [side, s] of [['host', h], ['guest', g]] as const) {
      for (const id of s.starters.filter(x => x && x !== '0')) {
        const p = dir[id] ?? {};
        const position = String(p.position ?? (/^[A-Z]{2,3}$/.test(id) ? 'DEF' : ''));
        starters.push({
          playerId: id, side, position,
          name: p.full_name || [p.first_name, p.last_name].filter(Boolean).join(' ') || (position === 'DEF' ? `${id} Defense` : id),
          team: teamOf(id), projected: proj.has(id) ? proj.get(id)! : null, official: Number(s.points[id] ?? 0),
        });
      }
    }
    // Their plays, priced: the play feed, from the week's games.
    const feed = await playFeed({ mine: h.starters, theirs: g.starters, scoring: input.scoring ?? {}, limit: 4000, games: gamesRaw, ...(liveWeek ? {} : { teamThen: teamThatWeek }) }).catch(() => []);
    const byPlay = new Map<string, SwingPlay>();
    for (const f of feed) {
      if (f.points === null || !f.at) continue;
      const key = f.id.split(':')[0];
      const pl = byPlay.get(key) ?? { id: key, at: Date.parse(f.at), credits: [], text: f.text, scoring: f.scoring, team: '', period: f.period, clock: f.clock };
      pl.credits.push({ playerId: f.playerId, points: f.points });
      byPlay.set(key, pl);
    }
    const story = buildSwings({ starters, games, plays: [...byPlay.values()].filter(p => Number.isFinite(p.at)), calibration, now });
    stories.push({
      ...story, season, week, matchupId: m.matchupId,
      host: { rosterId: h.rosterId, userId: h.userId, name: h.name, avatar: h.avatar, score: Math.round(h.score * 100) / 100 },
      guest: { rosterId: g.rosterId, userId: g.userId, name: g.name, avatar: g.avatar, score: Math.round(g.score * 100) / 100 },
      label: storyLabel(story.verdict).label,
    });
  }
  return stories;
}

/** A story made small enough to keep: the line thinned to a few hundred points, the top swings. */
function slim(s: Story): Story {
  const pts = s.points;
  const step = Math.max(1, Math.ceil(pts.length / 240));
  const keep = pts.filter((_, i) => i % step === 0 || i === pts.length - 1 || Math.abs(pts[i].p - (pts[i - 1]?.p ?? pts[i].p)) >= 0.03);
  const r = (x: number, d = 3) => Math.round(x * 10 ** d) / 10 ** d;
  return { ...s, points: keep.map(p => ({ t: p.t, p: r(p.p), h: r(p.h, 1), g: r(p.g, 1) })), swings: s.swings.slice(0, 20) };
}

// ── Reading ──────────────────────────────────────────────────────────────────

const liveMemo = new Map<string, { at: number; value: Promise<Story[] | null> }>();

/** A week's stories: kept ones from the archive, a live week worked out now. */
export async function weekStories(season: number, week: number): Promise<Story[] | null> {
  const kept = await keptWeek(season, week);
  if (kept) return kept;
  const { currentSite } = await import('@/lib/archive/ingest');
  const key = `${await currentSite().catch(() => 'self')}:${season}:${week}`;
  const hit = liveMemo.get(key);
  if (hit && Date.now() - hit.at < 20_000) return hit.value;
  const value = tellWeek(season, week).then(async stories => {
    // A finished week is kept the first time it's told.
    if (stories?.length && stories.every(s => s.verdict.final)) await keep(season, week, stories).catch(() => {});
    return stories;
  });
  liveMemo.set(key, { at: Date.now(), value });
  value.catch(() => liveMemo.delete(key));
  return value;
}

async function keptWeek(season: number, week: number): Promise<Story[] | null> {
  const [{ ensureArchive, T }, { currentSite }] = await Promise.all([import('@/lib/archive/db'), import('@/lib/archive/ingest')]);
  const db = await ensureArchive().catch(() => null);
  if (!db) return null;
  const { rows } = await db.query(`SELECT story FROM ${T('swing_stories')} WHERE site = $1 AND season = $2 AND week = $3 ORDER BY matchup_id`, [await currentSite(), season, week]);
  return rows.length ? rows.map(r => r.story as Story) : null;
}

async function keep(season: number, week: number, stories: Story[]): Promise<void> {
  const [{ ensureArchive, T }, { currentSite }] = await Promise.all([import('@/lib/archive/db'), import('@/lib/archive/ingest')]);
  const db = await ensureArchive().catch(() => null);
  if (!db) return;
  const site = await currentSite();
  for (const s of stories) {
    const v = s.verdict;
    await db.query(
      `INSERT INTO ${T('swing_stories')} (site, season, week, matchup_id, host, guest, host_pts, guest_pts, winner, label, comeback, heartbreak, lead_changes, excitement, biggest, story)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16)
       ON CONFLICT (site, season, week, matchup_id) DO UPDATE SET story = EXCLUDED.story, label = EXCLUDED.label, comeback = EXCLUDED.comeback, heartbreak = EXCLUDED.heartbreak,
         lead_changes = EXCLUDED.lead_changes, excitement = EXCLUDED.excitement, biggest = EXCLUDED.biggest, winner = EXCLUDED.winner, host_pts = EXCLUDED.host_pts, guest_pts = EXCLUDED.guest_pts, built_at = now()`,
      [site, season, week, s.matchupId, s.host.userId, s.guest.userId, s.host.score, s.guest.score, v.winner, s.label, v.comeback?.p ?? null, v.heartbreak?.p ?? null, v.leadChanges, v.excitement, v.biggest, JSON.stringify(slim(s))]);
  }
  await db.query(`INSERT INTO ${T('swing_weeks')} (site, season, week, stories) VALUES ($1,$2,$3,$4) ON CONFLICT (site, season, week) DO UPDATE SET stories = EXCLUDED.stories, built_at = now()`, [site, season, week, stories.length]);
}

/** One matchup's story, found by its two teams (Game Day knows them by user id). */
export async function matchupStory(season: number, week: number, a: string, b: string): Promise<Story | null> {
  const stories = await weekStories(season, week);
  return stories?.find(s => [s.host.userId, s.guest.userId].includes(a) && [s.host.userId, s.guest.userId].includes(b)) ?? null;
}

// ── Where it stands ──────────────────────────────────────────────────────────

export interface MatchupStatus {
  phase: 'upcoming' | 'live' | 'final';
  /** Team a's chance of winning, from the live odds (the same as Game Day's win bar). */
  p: number;
  a: { score: number; projected: number; left: number };
  b: { score: number; projected: number; left: number };
  /** The week's first kickoff: the moment (ESPN's), or failing that the day (Sleeper's schedule). */
  kickoff: { at: string | null; day: string | null };
}

/**
 * Where a matchup of this season stands, without the play by play: the live odds, the scores and
 * projections, the starters still to play, the first kickoff. Before kickoff it's the pregame
 * picture; if ESPN's feed is down it's what Sleeper alone can say. Null for an earlier season.
 */
export async function matchupStatus(season: number, week: number, a: string, b: string): Promise<MatchupStatus | null> {
  const [{ getCurrentLeagueId }, api, { weekForecasts }, sched, espn] = await Promise.all([
    import('@/config/league'), import('@/lib/api'), import('@/lib/sim/weekForecasts'), import('@/lib/nflSchedule'), import('./espn'),
  ]);
  const leagueId = await getCurrentLeagueId();
  const league = await api.getLeagueInfo(leagueId).catch(() => null as any);
  if (!league || Number(league.season) !== season) return null;
  const slate = await weekForecasts(leagueId, String(season), week, false).catch(() => null);
  const f = slate?.fixtures.find(x => [x.a.userId, x.b.userId].includes(a) && [x.a.userId, x.b.userId].includes(b));
  if (!slate || !f) return null;
  const aIsA = f.a.userId === a;
  const side = (s: typeof f.forecast.a) => ({ score: s.pointsSoFar, projected: s.projectedFinal, left: s.startersLeft });
  const nfl = await api.getNFLState().catch(() => null as any);
  const games = String(nfl?.season) === String(season) && Number(nfl?.week) === week
    ? await espn.espnScoreboard().catch(() => [])
    : await espn.espnScoreboardWeek(String(season), week).catch(() => []);
  const first = games.map(g => Date.parse(g.kickoff)).filter(Number.isFinite).sort((x, y) => x - y)[0];
  const day = first ? null : (await sched.weekGames(String(season), week).catch(() => [])).map(g => g.date).filter(Boolean).sort()[0] ?? null;
  return {
    phase: slate.phase, p: aIsA ? f.forecast.aWinProb : 1 - f.forecast.aWinProb,
    a: side(aIsA ? f.forecast.a : f.forecast.b), b: side(aIsA ? f.forecast.b : f.forecast.a),
    kickoff: { at: first ? new Date(first).toISOString() : null, day },
  };
}

// ── History ──────────────────────────────────────────────────────────────────

/**
 * Tell the newest archived week not yet told (one a call; a week is about ten NFL games of play by
 * play, read once and kept). Returns what it did, for the cron's log.
 */
export async function backfill(): Promise<{ season: number; week: number; stories: number } | null> {
  const [{ ensureArchive, T }, { currentSite }] = await Promise.all([import('@/lib/archive/db'), import('@/lib/archive/ingest')]);
  const db = await ensureArchive().catch(() => null);
  if (!db) return null;
  const site = await currentSite();
  const api = await import('@/lib/api');
  const nfl = await api.getNFLState().catch(() => null as any);
  const { rows } = await db.query<{ season: number; week: number }>(
    `SELECT DISTINCT s.season, m.week FROM ${T('matchups')} m JOIN ${T('seasons')} s USING (site, season_id)
     WHERE m.site = $1 AND m.matchup_id IS NOT NULL AND s.season >= 2017
       AND NOT EXISTS (SELECT 1 FROM ${T('swing_weeks')} w WHERE w.site = m.site AND w.season = s.season AND w.week = m.week)
     ORDER BY s.season DESC, m.week DESC LIMIT 40`, [site]);
  const { weekPhase } = await import('@/lib/nflSchedule');
  for (const r of rows) {
    // Only a week that's over: this season's current week is told live, not kept.
    if (String(r.season) === String(nfl?.season) && (await weekPhase(String(r.season), r.week).catch(() => 'upcoming')) !== 'final') continue;
    const stories = await tellWeek(r.season, r.week).catch(() => null);
    if (stories?.length) await keep(r.season, r.week, stories);
    else await db.query(`INSERT INTO ${T('swing_weeks')} (site, season, week, stories) VALUES ($1,$2,$3,0) ON CONFLICT DO NOTHING`, [site, r.season, r.week]);
    return { season: r.season, week: r.week, stories: stories?.length ?? 0 };
  }
  return null;
}

// ── The board ────────────────────────────────────────────────────────────────

export interface BoardRow { season: number; week: number; matchupId: number; host: Side; guest: Side; label: string; winner: string | null; comeback: number | null; heartbreak: number | null; leadChanges: number; excitement: number; biggest: number; top: Story['swings'][number] | null }

/** The all-time board: comebacks, collapses, the wildest games, the biggest single plays. */
export async function board(): Promise<{ comebacks: BoardRow[]; collapses: BoardRow[]; wildest: BoardRow[]; plays: BoardRow[]; weeks: number; seasons: number[] } | null> {
  const [{ ensureArchive, T }, { currentSite }] = await Promise.all([import('@/lib/archive/db'), import('@/lib/archive/ingest')]);
  const db = await ensureArchive().catch(() => null);
  if (!db) return null;
  const site = await currentSite();
  const pick = (order: string, where = 'TRUE') => db.query(
    `SELECT season, week, matchup_id, winner, label, comeback, heartbreak, lead_changes, excitement, biggest,
       story->'host' AS host, story->'guest' AS guest, story->'swings'->0 AS top
     FROM ${T('swing_stories')} WHERE site = $1 AND winner IS NOT NULL AND ${where} ORDER BY ${order} LIMIT 12`, [site]);
  const [c, h, x, b, w] = await Promise.all([
    pick('comeback ASC', 'comeback IS NOT NULL'), pick('heartbreak DESC', 'heartbreak IS NOT NULL'), pick('excitement DESC'), pick('biggest DESC'),
    db.query(`SELECT count(*)::int AS n, coalesce(array_agg(DISTINCT season ORDER BY season DESC), '{}') AS seasons FROM ${T('swing_weeks')} WHERE site = $1 AND stories > 0`, [site]),
  ]);
  const row = (r: any): BoardRow => ({ season: r.season, week: r.week, matchupId: r.matchup_id, host: r.host, guest: r.guest, label: r.label, winner: r.winner, comeback: r.comeback, heartbreak: r.heartbreak, leadChanges: r.lead_changes, excitement: r.excitement, biggest: r.biggest, top: r.top ?? null });
  return { comebacks: c.rows.map(row), collapses: h.rows.map(row), wildest: x.rows.map(row), plays: b.rows.map(row), weeks: w.rows[0]?.n ?? 0, seasons: w.rows[0]?.seasons ?? [] };
}
