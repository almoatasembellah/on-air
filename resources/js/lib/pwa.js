// Installable app (PWA): service worker, "install" prompt and push notifications.
import { useEffect, useState, useSyncExternalStore } from 'react';

const canUseSW = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && window.isSecureContext;

export function registerServiceWorker() {
    if (!canUseSW()) return;
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js')
            .then((reg) => reg.update().catch(() => {}))
            .catch((e) => console.warn('Service worker failed', e));
    });
}

// ---------- Install ----------

let deferredPrompt = null;
const installListeners = new Set();
const emitInstall = () => installListeners.forEach((fn) => fn());

if (typeof window !== 'undefined') {
    window.addEventListener('beforeinstallprompt', (e) => {
        e.preventDefault();          // show our own button instead of the browser's mini-bar
        deferredPrompt = e;
        emitInstall();
    });
    window.addEventListener('appinstalled', () => { deferredPrompt = null; emitInstall(); });
}

export const isStandalone = () => typeof window !== 'undefined'
    && (window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true);

export const isIOS = () => typeof navigator !== 'undefined'
    && (/iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1));

/** { installed, canPrompt, ios, install() } */
export function useInstall() {
    const canPrompt = useSyncExternalStore(
        (fn) => { installListeners.add(fn); return () => installListeners.delete(fn); },
        () => !!deferredPrompt,
        () => false,
    );
    const install = async () => {
        if (!deferredPrompt) return false;
        deferredPrompt.prompt();
        const { outcome } = await deferredPrompt.userChoice;
        deferredPrompt = null;
        emitInstall();
        return outcome === 'accepted';
    };
    return { installed: isStandalone(), canPrompt, ios: isIOS(), install };
}

// ---------- Push notifications ----------

const b64ToBytes = (b64) => {
    const pad = '='.repeat((4 - (b64.length % 4)) % 4);
    const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
    return Uint8Array.from(raw, (c) => c.charCodeAt(0));
};

/**
 * Why push can or can't work on this device:
 * ok | insecure (plain http address) | ios-install (iPhone: add to Home Screen first) | unsupported | nokey
 */
export function pushSupport() {
    if (typeof window === 'undefined') return 'unsupported';
    if (!window.isSecureContext) return 'insecure';
    if (isIOS() && !isStandalone()) return 'ios-install';
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) return 'unsupported';
    if (!document.querySelector('meta[name="vapid-key"]')?.content) return 'nokey';
    return 'ok';
}

const sendSubscription = (sub) => window.axios.post('/push/subscribe', {
    ...sub.toJSON(),
    contentEncoding: (PushManager.supportedContentEncodings || ['aes128gcm'])[0],
});

/**
 * Notifications already allowed on this device: make sure the subscription still exists and the server
 * has it. iOS can drop a subscription without telling us; this quietly renews it every time the app opens.
 * Some browsers only allow subscribe() during a tap, so if it fails now we try again on the next tap.
 */
export function keepPushAlive() {
    if (pushSupport() !== 'ok' || Notification.permission !== 'granted') return;
    const attempt = async () => {
        const reg = await navigator.serviceWorker.ready;
        const key = document.querySelector('meta[name="vapid-key"]').content;
        const sub = (await reg.pushManager.getSubscription())
            || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
        await sendSubscription(sub);
    };
    attempt().catch(() => {
        const onTap = () => { window.removeEventListener('pointerdown', onTap, true); attempt().catch(() => {}); };
        window.addEventListener('pointerdown', onTap, true);
    });
}

async function currentSubscription() {
    const reg = await navigator.serviceWorker.ready;
    return reg.pushManager.getSubscription();
}

/** { support, permission, subscribed, busy, enable(), disable() } */
export function usePush() {
    const support = pushSupport();
    const [permission, setPermission] = useState(support === 'ok' ? Notification.permission : 'default');
    const [subscribed, setSubscribed] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (support !== 'ok') return;
        currentSubscription().then((s) => setSubscribed(!!s)).catch(() => {});
    }, [support]);

    const enable = async () => {
        setBusy(true);
        try {
            const result = await Notification.requestPermission();   // must run inside the tap
            setPermission(result);
            if (result !== 'granted') return false;

            const reg = await navigator.serviceWorker.ready;
            const key = document.querySelector('meta[name="vapid-key"]').content;
            const sub = (await reg.pushManager.getSubscription())
                || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToBytes(key) }));
            await sendSubscription(sub);
            setSubscribed(true);
            return true;
        } finally {
            setBusy(false);
        }
    };

    const disable = async () => {
        setBusy(true);
        try {
            await turnOffPush();
            setSubscribed(false);
        } finally {
            setBusy(false);
        }
    };

    return { support, permission, subscribed, busy, enable, disable };
}

/** Removes this device's subscription (also used on sign-out so the next person doesn't get your alerts). */
export async function turnOffPush() {
    if (pushSupport() !== 'ok') return;
    try {
        const sub = await currentSubscription();
        if (!sub) return;
        await window.axios.post('/push/unsubscribe', { endpoint: sub.endpoint }).catch(() => {});
        await sub.unsubscribe();
    } catch { /* nothing to remove */ }
}
