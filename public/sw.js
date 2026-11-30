/*
 * On Air service worker.
 * - Makes the app installable and opens an offline page when there is no connection.
 * - Caches only the built static files (/build, /icons). Pages and data are never cached,
 *   because they are private and must always be fresh.
 * - Shows push notifications (meeting reminders, help alerts, calls…) even when the app is closed.
 */
const VERSION = 'onair-v1';
const STATIC = `${VERSION}-static`;
const PRECACHE = ['/offline.html', '/icons/icon-192.png', '/icons/badge-96.png', '/favicon.svg'];

self.addEventListener('install', (event) => {
    event.waitUntil(caches.open(STATIC).then((c) => c.addAll(PRECACHE)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches.keys()
            .then((keys) => Promise.all(keys.filter((k) => !k.startsWith(VERSION)).map((k) => caches.delete(k))))
            .then(() => self.clients.claim()),
    );
});

self.addEventListener('fetch', (event) => {
    const { request } = event;
    if (request.method !== 'GET') return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;

    // Full page loads: always from the network; offline page when that fails.
    if (request.mode === 'navigate') {
        event.respondWith(fetch(request).catch(() => caches.match('/offline.html')));
        return;
    }

    // Built files have a hash in their name, so a cached copy never goes stale.
    if (url.pathname.startsWith('/build/') || url.pathname.startsWith('/icons/')) {
        event.respondWith(
            caches.match(request).then((hit) => hit || fetch(request).then((res) => {
                if (res.ok) {
                    const copy = res.clone();
                    caches.open(STATIC).then((c) => c.put(request, copy));
                }
                return res;
            })),
        );
    }
    // Everything else (Inertia pages, JSON, uploads) goes straight to the network.
});

self.addEventListener('push', (event) => {
    let data = {};
    try { data = event.data ? event.data.json() : {}; } catch { data = { title: event.data?.text() }; }

    const urgent = data.type === 'help';
    event.waitUntil((async () => {
        // iPhone rule: every push MUST show a notification. If we skip it (even because the app is open),
        // iOS silently cancels the subscription after a few pushes, and then nothing arrives while the app
        // is closed. So we always show it; when the app is open on screen (it already shows its own pop-up
        // and plays its own sound), we show it silently and remove it a moment later.
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const appOnScreen = windows.some((w) => w.visibilityState === 'visible' && w.focused);
        const tag = data.tag || data.type || 'onair';

        await self.registration.showNotification(data.title || 'On Air', {
            body: data.body || '',
            icon: '/icons/icon-192.png',
            badge: '/icons/badge-96.png',
            tag,
            renotify: !appOnScreen,
            silent: appOnScreen,
            requireInteraction: !appOnScreen && (urgent || data.type === 'reminder'),
            vibrate: appOnScreen ? undefined : (urgent ? [400, 150, 400, 150, 400] : [200, 100, 200]),
            dir: data.dir || 'auto',
            lang: data.lang || 'ar',
            data: { url: data.url || '/' },
        });

        if (appOnScreen) {
            await new Promise((r) => setTimeout(r, 1500));
            (await self.registration.getNotifications({ tag })).forEach((n) => n.close());
        }
    })());
});

self.addEventListener('notificationclick', (event) => {
    event.notification.close();
    const target = new URL(event.notification.data?.url || '/', self.location.origin).href;

    event.waitUntil((async () => {
        const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
        const open = windows.find((w) => w.url.startsWith(self.location.origin));
        if (open) {
            await open.focus();
            return open.navigate(target).catch(() => undefined);
        }
        return self.clients.openWindow(target);
    })());
});
