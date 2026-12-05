/**
 * Swing alerts: a phone notification when a play moves a followed team's chances a lot, when the
 * favourite changes, and when the matchup is over. Server only; run by the swing cron each minute
 * while NFL games are on (api/swing/cron), inside the league's request.
 *
 *   A big swing    one play that moved the team's chance by BIG_SWING or more since the last
 *                  look ("Ja'Marr Chase, 42-yd TD. Your chances: 38% to 61%")
 *   The flip       the team became the favourite, or stopped being it, and it held for a play
 *   The end        the week's over: won or lost, and how ("a comeback from 14%")
 *
 * At most one a team every MIN_GAP (the biggest wins when several land together), never the same
 * play twice. What's been sent is kept per team and week (Redis, a few days).
 */

import 'server-only';
import { getRedis } from '@/lib/redisClient';
import { baseline, decide, type Sent } from './swingAlertRules';

export async function runAlerts(season: number, week: number): Promise<{ teams: number; sent: number }> {
  const [{ followers, send, pushConfigured }, { weekStories }] = await Promise.all([import('@/lib/push/push'), import('./swingServer')]);
  if (!pushConfigured()) return { teams: 0, sent: 0 };
  const subs = await followers();
  if (!subs.size) return { teams: 0, sent: 0 };
  const stories = await weekStories(season, week);
  if (!stories?.length) return { teams: 0, sent: 0 };
  const redis = getRedis().client;
  let sent = 0;
  for (const [userId, list] of subs) {
    const story = stories.find(s => s.host.userId === userId || s.guest.userId === userId);
    if (!story) continue;
    const key = `lp_swing_sent:${season}:${week}:${userId}`;
    let was: Sent | null = null;
    try { const raw = await redis?.get(key); was = raw ? JSON.parse(raw) : null; } catch { /* a fresh start */ }
    const note = decide(story, userId, was, Date.now());
    if (!note) { if (!was) await redis?.set(key, JSON.stringify(baseline(story, userId)), 4 * 86_400); continue; }
    const r = await send(list, note.note);
    sent += r.sent;
    await redis?.set(key, JSON.stringify(note.state), 4 * 86_400);
  }
  return { teams: subs.size, sent };
}

