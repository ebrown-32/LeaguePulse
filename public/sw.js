/*
 * LeaguePulse's service worker: phone notifications for swing alerts (lib/live/swingAlerts), and
 * nothing else. No caching and no fetch handling: the site works exactly as it does without it.
 */

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let note = {};
  try { note = event.data ? event.data.json() : {}; } catch { note = { title: 'LeaguePulse', body: event.data ? event.data.text() : '' }; }
  const title = note.title || 'LeaguePulse';
  event.waitUntil(self.registration.showNotification(title, {
    body: note.body || '',
    tag: note.tag || undefined,
    renotify: Boolean(note.tag),
    icon: note.icon || '/brand/leaguepulse-192.png',
    badge: '/brand/leaguepulse-192.png',
    data: { url: note.url || '/live' },
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || '/live', self.location.origin).href;
  event.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const c of open) if (c.url.startsWith(self.location.origin)) { await c.focus(); return c.navigate(url); }
    return self.clients.openWindow(url);
  })());
});
