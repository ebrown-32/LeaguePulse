'use client';

/**
 * Swing alerts, on: a phone notification when a play swings your matchup, when you become the
 * favourite or the underdog, and when it's over (lib/live/swingAlerts). One button: it asks the
 * browser for permission, registers the service worker (public/sw.js), and follows this team.
 *
 * On an iPhone, web notifications only work once LeaguePulse is on the Home Screen, so there the
 * button says so first. Hidden where push isn't set up (no VAPID keys) or the browser can't.
 */

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';

type State = 'checking' | 'unsupported' | 'off' | 'on' | 'blocked' | 'install' | 'busy' | 'error';

const toBytes = (b64: string) => {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};

export default function AlertsButton({ userId, className }: { userId: string; className?: string }) {
  const [state, setState] = useState<State>('checking');
  const [key, setKey] = useState<string | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    (async () => {
      if (typeof window === 'undefined' || !('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) {
        // iPhone and iPad Safari outside the Home Screen: no push at all until it's installed.
        const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) && !(navigator as any).standalone;
        setState(ios ? 'install' : 'unsupported');
        return;
      }
      const cfg = await fetch('/api/push', { cache: 'no-store' }).then(r => r.json()).catch(() => null);
      if (!cfg?.enabled || !cfg.key) { setState('unsupported'); return; }
      setKey(cfg.key);
      if (Notification.permission === 'denied') { setState('blocked'); return; }
      const reg = await navigator.serviceWorker.getRegistration('/').catch(() => undefined);
      const sub = await reg?.pushManager.getSubscription().catch(() => null);
      if (!sub) { setState('off'); return; }
      const mine = await fetch(`/api/push?endpoint=${encodeURIComponent(sub.endpoint)}`, { cache: 'no-store' }).then(r => r.json()).catch(() => null);
      setState(mine?.following === userId ? 'on' : 'off');
    })();
  }, [userId]);

  const turnOn = async () => {
    if (!key) return;
    setState('busy'); setMsg('');
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { setState(perm === 'denied' ? 'blocked' : 'off'); return; }
      const reg = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
      await navigator.serviceWorker.ready;
      const sub = (await reg.pushManager.getSubscription()) ?? await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
      const r = await fetch('/api/push', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subscription: sub.toJSON(), userId }) });
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.error ?? 'Could not turn alerts on');
      setState('on');
    } catch (e) { setState('error'); setMsg(e instanceof Error ? e.message : 'Could not turn alerts on'); }
  };
  const turnOff = async () => {
    setState('busy');
    const reg = await navigator.serviceWorker.getRegistration('/').catch(() => undefined);
    const sub = await reg?.pushManager.getSubscription().catch(() => null);
    if (sub) { await fetch('/api/push', { method: 'DELETE', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ endpoint: sub.endpoint }) }).catch(() => {}); await sub.unsubscribe().catch(() => {}); }
    setState('off');
  };

  if (state === 'checking' || state === 'unsupported') return null;
  if (state === 'install') return <p className={cn('max-w-[220px] text-[11.5px] text-muted-foreground', className)}>For swing alerts on your iPhone, add LeaguePulse to your Home Screen (Share, then Add to Home Screen) and open it from there.</p>;
  if (state === 'blocked') return <p className={cn('max-w-[220px] text-[11.5px] text-muted-foreground', className)}>Notifications are blocked for this site. Allow them in your browser&apos;s settings to get swing alerts.</p>;
  const on = state === 'on';
  return (
    <div className={cn('flex flex-col items-end gap-1', className)}>
      <button type="button" onClick={on ? turnOff : turnOn} disabled={state === 'busy'} aria-pressed={on}
        className={cn('inline-flex items-center gap-2 rounded-xl px-3 py-2 text-[12.5px] font-bold transition-colors disabled:opacity-60',
          on ? 'bg-primary/12 text-primary hover:bg-primary/20' : 'bg-primary text-primary-foreground shadow-[0_8px_20px_-10px_hsl(var(--primary)/0.8)]')}>
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" /></svg>
        {state === 'busy' ? 'One moment' : on ? 'Swing alerts on' : 'Get swing alerts'}
      </button>
      {state === 'error' && <span className="text-[11px] text-red-600 dark:text-red-400">{msg}</span>}
    </div>
  );
}
