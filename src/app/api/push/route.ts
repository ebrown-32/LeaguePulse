/**
 * Phone notifications for swing alerts (lib/push/push).
 *
 *   GET                      whether push is set up here, and the public key to subscribe with
 *   GET ?endpoint=           the team this browser's subscription follows, if any
 *   POST { subscription, userId }   follow a team (the browser's push subscription)
 *   DELETE { endpoint }      stop
 */

import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
const NO_STORE = { 'cache-control': 'no-store' };

export async function GET(req: NextRequest) {
  const p = await import('@/lib/push/push');
  const endpoint = req.nextUrl.searchParams.get('endpoint');
  const sub = endpoint ? await p.subscriptionFor(endpoint).catch(() => null) : null;
  return NextResponse.json({ enabled: p.pushConfigured(), key: p.publicKey(), following: sub?.userId ?? null }, { headers: NO_STORE });
}

export async function POST(req: NextRequest) {
  const p = await import('@/lib/push/push');
  if (!p.pushConfigured()) return NextResponse.json({ error: 'Notifications are not set up on this site.' }, { status: 503 });
  const body = await req.json().catch(() => null) as { subscription?: unknown; userId?: unknown } | null;
  const sub = p.cleanSub(body?.subscription);
  const userId = typeof body?.userId === 'string' && /^[\w-]{1,64}$/.test(body.userId) ? body.userId : null;
  if (!sub || !userId) return NextResponse.json({ error: 'Send a subscription and the team to follow.' }, { status: 400 });
  // Only a team in this league.
  const [{ getCurrentLeagueId }, api] = await Promise.all([import('@/config/league'), import('@/lib/api')]);
  const rosters = await api.getLeagueRosters(await getCurrentLeagueId()).catch(() => [] as any[]);
  if (!(rosters as any[]).some(r => String(r.owner_id) === userId)) return NextResponse.json({ error: 'That team is not in this league.' }, { status: 404 });
  await p.subscribe({ ...sub, userId });
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}

export async function DELETE(req: NextRequest) {
  const p = await import('@/lib/push/push');
  const body = await req.json().catch(() => null) as { endpoint?: unknown } | null;
  if (typeof body?.endpoint !== 'string') return NextResponse.json({ error: 'Which subscription?' }, { status: 400 });
  await p.unsubscribe(body.endpoint);
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
