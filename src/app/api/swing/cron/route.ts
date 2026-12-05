/**
 * Swings, every minute (vercel.json):
 *
 *   While NFL games are on   each league with anyone following a team: the week's swings worked
 *                            out, and the alerts due sent (lib/live/swingAlerts).
 *   Otherwise                each league with an archive: one past week told and kept, newest
 *                            first, until its history is done (lib/live/swingServer backfill).
 *
 * ESPN is read through the same shared caches as Game Day (lib/live/espn), so a league's run
 * costs a few requests at most, and a minute where nothing is due costs nothing.
 */

import { NextResponse } from 'next/server';
import { withCron } from '@/lib/ops/monitor';
import { bearerMatches } from '@/lib/platform/operator';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const BUDGET_MS = 45_000;

async function run(req: Request) {
  const secret = process.env.CRON_SECRET?.trim();
  const hosted = process.env.LP_HOSTED === '1';
  if (secret ? !bearerMatches(req, secret) : hosted) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const started = Date.now();

  const [{ espnScoreboard }, api] = await Promise.all([import('@/lib/live/espn'), import('@/lib/api')]);
  const [games, nfl] = await Promise.all([espnScoreboard().catch(() => []), api.getNFLState().catch(() => null as any)]);
  const live = games.some(g => g.state === 'in');
  const season = Number(nfl?.season), week = Number(nfl?.week);

  const forLeague = async () => {
    if (live && season && week) {
      const { runAlerts } = await import('@/lib/live/swingAlerts');
      return { alerts: await runAlerts(season, week) };
    }
    if (!process.env.DATABASE_URL?.trim()) return { skipped: 'no archive' };
    const { backfill } = await import('@/lib/live/swingServer');
    return { told: await backfill() };
  };

  if (!hosted) {
    try { return NextResponse.json({ live, league: 'self', ...(await forLeague()) }); }
    catch (err) { return NextResponse.json({ league: 'self', error: err instanceof Error ? err.message : String(err) }, { status: 502 }); }
  }

  const [{ listTenants, isLive }, { runAsTenant }] = await Promise.all([import('@/lib/platform/tenants'), import('@/lib/tenant/context')]);
  const leagues = (await listTenants()).filter(isLive);
  const results: unknown[] = [];
  for (const t of leagues) {
    if (Date.now() - started > BUDGET_MS) { results.push({ league: t.slug, skipped: 'out of time' }); continue; }
    try { results.push({ league: t.slug, ...(await runAsTenant(t, forLeague)) }); }
    catch (err) { results.push({ league: t.slug, error: err instanceof Error ? err.message : String(err) }); }
  }
  return NextResponse.json({ live, ms: Date.now() - started, results });
}

export const GET = withCron('swing', run);
