/**
 * Manager DNA for this site's league (lib/dna/compute): every season in the archive, read once and
 * counted, kept an hour a server (the archive changes at most hourly). Null without an archive.
 * Server only; call inside the league's request.
 */

import 'server-only';
import { computeDna, type Dna } from './compute';

const TTL_MS = 60 * 60_000;
const memo = new Map<string, { at: number; value: Promise<Dna[] | null> }>();

export async function leagueDna(): Promise<Dna[] | null> {
  const { currentSite } = await import('@/lib/archive/ingest');
  const site = await currentSite();
  const hit = memo.get(site);
  if (hit && Date.now() - hit.at < TTL_MS) return hit.value;
  const value = build(site).catch(err => { memo.delete(site); throw err; });
  memo.set(site, { at: Date.now(), value });
  return value;
}

async function build(site: string): Promise<Dna[] | null> {
  const { ensureArchive, T } = await import('@/lib/archive/db');
  const db = await ensureArchive().catch(() => null);
  if (!db) return null;
  const [seasons, teams, matchups, txs, picks, managers, { getPlayersDirectory }] = await Promise.all([
    db.query(`SELECT season_id, season, settings, roster_positions, final FROM ${T('seasons')} WHERE site = $1`, [site]),
    db.query(`SELECT season_id, roster_id, owner_id, team_name, final_rank FROM ${T('teams')} WHERE site = $1 AND owner_id IS NOT NULL`, [site]),
    db.query(`SELECT season_id, week, roster_id, matchup_id, points::float AS points, starters, starters_points, players, players_points FROM ${T('matchups')} WHERE site = $1`, [site]),
    db.query(`SELECT season_id, week, type, extract(epoch FROM created_at) * 1000 AS created, adds, drops, faab_bid, draft_picks FROM ${T('transactions')} WHERE site = $1 AND coalesce(status, 'complete') = 'complete'`, [site]),
    db.query(`SELECT p.season_id, p.round, p.roster_id, p.player_id, p.position, p.is_keeper FROM ${T('draft_picks')} p WHERE p.site = $1 AND p.player_id IS NOT NULL AND p.roster_id IS NOT NULL`, [site]),
    db.query(`SELECT user_id, display_name, avatar FROM ${T('managers')} WHERE site = $1`, [site]),
    import('@/lib/playerStats'),
  ]);
  if (!teams.rows.length) return null;
  const dir = await getPlayersDirectory().catch(() => ({} as Record<string, any>));
  // The archive's own names for drafted players, for anyone the directory has lost.
  const pickName = new Map<string, string>();
  const { rows: names } = await db.query(`SELECT DISTINCT ON (player_id) player_id, player_name, position FROM ${T('draft_picks')} WHERE site = $1 AND player_name IS NOT NULL`, [site]);
  for (const r of names) pickName.set(r.player_id, r.player_name);
  const posOf = new Map<string, string>(names.map(r => [r.player_id, r.position]));

  // The team name a manager went by most recently, for their report.
  const latest = new Map<string, { season: number; name: string }>();
  const seasonOf = new Map(seasons.rows.map(r => [r.season_id, Number(r.season)]));
  for (const t of teams.rows) {
    const s = seasonOf.get(t.season_id) ?? 0, was = latest.get(t.owner_id);
    if (t.team_name && (!was || s > was.season)) latest.set(t.owner_id, { season: s, name: t.team_name });
  }
  const mgr: Record<string, { name: string; avatar: string | null }> = {};
  for (const m of managers.rows) mgr[m.user_id] = { name: latest.get(m.user_id)?.name || m.display_name || 'A manager', avatar: m.avatar ? (/^(https?:)?\//.test(String(m.avatar)) ? m.avatar : `https://sleepercdn.com/avatars/thumbs/${m.avatar}`) : null };
  for (const [u, l] of latest) mgr[u] ??= { name: l.name, avatar: null };

  return computeDna({
    seasons: seasons.rows.map(r => ({
      seasonId: r.season_id, season: Number(r.season),
      playoffStart: Number(r.settings?.playoff_week_start) || 15,
      slots: Array.isArray(r.roster_positions) ? r.roster_positions : [],
      kind: Number(r.settings?.type) === 2 ? 'dynasty' as const : Number(r.settings?.type) === 1 ? 'keeper' as const : 'redraft' as const,
      final: Boolean(r.final),
      faabBudget: Number(r.settings?.waiver_budget) > 0 && Number(r.settings?.waiver_type ?? 2) === 2 ? Number(r.settings.waiver_budget) : null,
    })),
    teams: teams.rows.map(r => ({ seasonId: r.season_id, rosterId: Number(r.roster_id), ownerId: String(r.owner_id), teamName: r.team_name ?? '', finalRank: r.final_rank ?? null })),
    matchups: matchups.rows.map(r => ({
      seasonId: r.season_id, week: Number(r.week), rosterId: Number(r.roster_id), matchupId: r.matchup_id ?? null, points: Number(r.points ?? 0),
      starters: Array.isArray(r.starters) ? r.starters.map(String) : [], startersPoints: Array.isArray(r.starters_points) ? r.starters_points.map(Number) : [],
      players: Array.isArray(r.players) ? r.players.map(String) : [], playersPoints: r.players_points ?? {},
    })),
    transactions: txs.rows.map(r => ({ seasonId: r.season_id, week: Number(r.week ?? 0), type: String(r.type ?? ''), createdAt: r.created ? Number(r.created) : null, adds: r.adds ?? null, drops: r.drops ?? null, faabBid: r.faab_bid ?? null,
      // Sleeper's traded picks: roster_id is the pick's original team, owner_id who has it now, previous_owner_id who gave it.
      picks: Array.isArray(r.draft_picks) ? r.draft_picks.filter((p: any) => p && p.round).map((p: any) => ({ season: String(p.season), round: Number(p.round), from: Number(p.previous_owner_id ?? p.roster_id), to: Number(p.owner_id) })) : null })),
    picks: picks.rows.map(r => ({ seasonId: r.season_id, round: Number(r.round ?? 0), rosterId: Number(r.roster_id), playerId: String(r.player_id), position: r.position ?? null, isKeeper: Boolean(r.is_keeper) })),
    managers: mgr,
    positionOf: id => { const p = dir[id]?.position ?? posOf.get(id) ?? (/^[A-Z]{2,3}$/.test(id) ? 'DEF' : null); return p === 'PK' ? 'K' : p; },
    nameOf: id => { const p = dir[id]; return p?.full_name || [p?.first_name, p?.last_name].filter(Boolean).join(' ') || pickName.get(id) || (/^[A-Z]{2,3}$/.test(id) ? `${id} Defense` : 'A player'); },
  });
}
