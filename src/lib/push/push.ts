/**
 * Phone notifications (Web Push), for swing alerts (lib/live/swingAlerts). Server only.
 *
 *   The keys       VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY (and VAPID_SUBJECT, a mailto: or the
 *                  site's address). Without them push is off, and the alert buttons don't show.
 *   Subscriptions  one per browser (its push endpoint), each following one team in the league,
 *                  kept with the league (Redis, `lp_push_subs`). A subscription the push service
 *                  says is gone (404, 410) is removed when a send finds it.
 *
 * Nothing about the person is kept: the browser's endpoint and keys, the team it follows, when.
 */

import 'server-only';
import { createHash } from 'node:crypto';
import { getRedis } from '@/lib/redisClient';

const KEY = 'lp_push_subs';
const MAX_SUBS = 2_000;

export interface PushSub {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  /** The team followed (its Sleeper user id). */
  userId: string;
  at: string;
}

export function pushConfigured(): boolean {
  return Boolean(process.env.VAPID_PUBLIC_KEY?.trim() && process.env.VAPID_PRIVATE_KEY?.trim());
}
export const publicKey = () => process.env.VAPID_PUBLIC_KEY?.trim() || null;

const idOf = (endpoint: string) => createHash('sha256').update(endpoint).digest('hex').slice(0, 24);

async function readAll(): Promise<Record<string, PushSub>> {
  const raw = await getRedis().client?.get(KEY).catch(() => null);
  try { return raw ? JSON.parse(raw) : {}; } catch { return {}; }
}
async function writeAll(all: Record<string, PushSub>) {
  await getRedis().client?.set(KEY, JSON.stringify(all));
}

/** A push subscription as the browser gives it, checked. */
export function cleanSub(raw: unknown): Omit<PushSub, 'userId' | 'at'> | null {
  const s = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof s?.endpoint !== 'string' || !/^https:\/\//.test(s.endpoint) || s.endpoint.length > 1000) return null;
  if (typeof s.keys?.p256dh !== 'string' || typeof s.keys?.auth !== 'string' || s.keys.p256dh.length > 200 || s.keys.auth.length > 100) return null;
  return { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } };
}

export async function subscribe(sub: Omit<PushSub, 'at'>): Promise<void> {
  const all = await readAll();
  all[idOf(sub.endpoint)] = { ...sub, at: new Date().toISOString() };
  const ids = Object.keys(all);
  // A league's worth of browsers, and then some; the oldest go first past that.
  if (ids.length > MAX_SUBS) for (const id of ids.sort((a, b) => all[a].at.localeCompare(all[b].at)).slice(0, ids.length - MAX_SUBS)) delete all[id];
  await writeAll(all);
}

export async function unsubscribe(endpoint: string): Promise<void> {
  const all = await readAll();
  delete all[idOf(endpoint)];
  await writeAll(all);
}

export async function subscriptionFor(endpoint: string): Promise<PushSub | null> {
  return (await readAll())[idOf(endpoint)] ?? null;
}

/** Everyone following any team, grouped by team. */
export async function followers(): Promise<Map<string, PushSub[]>> {
  const out = new Map<string, PushSub[]>();
  for (const s of Object.values(await readAll())) out.set(s.userId, [...(out.get(s.userId) ?? []), s]);
  return out;
}

export interface Note { title: string; body: string; url: string; tag: string; icon?: string }

/** Send one notification to each; subscriptions the push service has dropped are forgotten. */
export async function send(subs: PushSub[], note: Note): Promise<{ sent: number; gone: number }> {
  if (!pushConfigured() || !subs.length) return { sent: 0, gone: 0 };
  const webpush = (await import('web-push')).default;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT?.trim() || 'mailto:alerts@leaguepulse.io', process.env.VAPID_PUBLIC_KEY!.trim(), process.env.VAPID_PRIVATE_KEY!.trim());
  const payload = JSON.stringify(note);
  const gone: string[] = [];
  let sent = 0;
  await Promise.all(subs.map(async s => {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: s.keys }, payload, { TTL: 600, urgency: 'high', topic: note.tag.slice(0, 32).replace(/[^A-Za-z0-9_-]/g, '') || undefined });
      sent++;
    } catch (err) {
      const code = (err as { statusCode?: number }).statusCode;
      if (code === 404 || code === 410) gone.push(s.endpoint);
      else console.warn('[push] send failed', code ?? '', err instanceof Error ? err.message.slice(0, 120) : '');
    }
  }));
  if (gone.length) {
    const all = await readAll();
    for (const e of gone) delete all[idOf(e)];
    await writeAll(all);
  }
  return { sent, gone: gone.length };
}
