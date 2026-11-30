// Alert sounds that also work on phones.
//
// Why not plain Web Audio: phones block sound until the user touches the page, and the iPhone
// silent switch mutes Web Audio completely. So each sound is rendered once into a small WAV file
// and played through an <audio> element (which plays as "media"), with Web Audio only as a fallback.
// The players are unlocked by actually playing a silent clip during the first touches.

const RATE = 22050;
let ctx;
const audioCtx = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());

/** Render notes [{ f, at, dur, gain, wave }] into a 16-bit mono WAV blob URL. */
function renderWav(notes, length) {
    const n = Math.ceil(length * RATE);
    const pcm = new Float32Array(n);
    for (const { f, at, dur, gain = 0.2, wave = 'sine' } of notes) {
        const start = Math.floor(at * RATE);
        const total = Math.floor((dur + 0.05) * RATE);
        for (let i = 0; i < total && start + i < n; i++) {
            const t = i / RATE;
            const phase = 2 * Math.PI * f * t;
            const s = wave === 'square' ? Math.sign(Math.sin(phase)) * 0.6 : Math.sin(phase);
            // 20 ms attack, exponential decay to the end of the note (same shape as before).
            const env = t < 0.02 ? t / 0.02 : Math.exp(-5 * ((t - 0.02) / Math.max(dur, 0.05)));
            pcm[start + i] += s * env * gain;
        }
    }
    const buf = new ArrayBuffer(44 + n * 2);
    const v = new DataView(buf);
    const str = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    str(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); str(8, 'WAVE'); str(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, RATE, true); v.setUint32(28, RATE * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    str(36, 'data'); v.setUint32(40, n * 2, true);
    for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, pcm[i])) * 0x7fff, true);
    return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}

const SOUNDS = {
    silent: () => renderWav([], 0.05),
    chime: () => renderWav([{ f: 880, at: 0, dur: 0.25, gain: 0.25 }, { f: 1320, at: 0.12, dur: 0.35, gain: 0.2 }], 0.6),
    bell: () => renderWav([0, 0.9].flatMap((at) => [
        { f: 660, at, dur: 0.3, gain: 0.3 }, { f: 880, at: at + 0.15, dur: 0.3, gain: 0.3 }, { f: 1175, at: at + 0.3, dur: 0.45, gain: 0.26 },
    ]), 1.9),
    alarm: () => renderWav([
        { f: 988, at: 0, dur: 0.18, gain: 0.35, wave: 'square' }, { f: 740, at: 0.22, dur: 0.18, gain: 0.35, wave: 'square' },
        { f: 988, at: 0.44, dur: 0.18, gain: 0.35, wave: 'square' },
    ], 1.4),
};
const urls = {};
const url = (name) => (urls[name] ??= SOUNDS[name]());

// Two reusable players: once a player has played inside a touch, the phone lets it play later too.
let player;
let alarmPlayer;
let unlocked = false;

function makePlayer() {
    const a = new Audio();
    a.preload = 'auto';
    a.setAttribute('playsinline', '');
    return a;
}

function unlock() {
    if (unlocked || typeof window === 'undefined') return;
    try {
        // Ask iOS (17+) to treat our sound as playback, not "ambient" that the silent switch mutes.
        if (navigator.audioSession) navigator.audioSession.type = 'playback';
        player ??= makePlayer();
        alarmPlayer ??= makePlayer();
        const tries = [player, alarmPlayer].map((p) => {
            if (!p.paused) return Promise.resolve();   // already playing an alert: unlocked, don't cut it off
            p.src = url('silent');
            // AbortError = an alert replaced the silent clip during this same tap, which unlocks it just as well.
            return p.play().catch((e) => { if (e?.name !== 'AbortError') throw e; });
        });
        Promise.all(tries).then(() => {
            unlocked = true;
            ['pointerdown', 'touchend', 'click', 'keydown'].forEach((e) => window.removeEventListener(e, unlock, true));
        }).catch(() => { /* blocked: try again on the next touch */ });

        // Also wake Web Audio (fallback path) with a 1-sample buffer.
        const a = audioCtx();
        const b = a.createBuffer(1, 1, a.sampleRate);
        const src = a.createBufferSource();
        src.buffer = b;
        src.connect(a.destination);
        src.start(0);
        a.resume?.();
    } catch { /* audio unavailable */ }
}

if (typeof window !== 'undefined') {
    ['pointerdown', 'touchend', 'click', 'keydown'].forEach((e) => window.addEventListener(e, unlock, true));
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') { try { ctx?.resume?.(); } catch { /* ignore */ } }
    });
}

/** Web Audio fallback (desktop browsers that refuse the <audio> route). */
function webAudio(name) {
    try {
        const a = audioCtx();
        fetch(url(name)).then((r) => r.arrayBuffer()).then((ab) => a.decodeAudioData(ab)).then((buf) => {
            const src = a.createBufferSource();
            src.buffer = buf;
            src.connect(a.destination);
            src.start(0);
        }).catch(() => {});
    } catch { /* audio unavailable */ }
}

function play(name) {
    try {
        player ??= makePlayer();
        player.loop = false;
        player.src = url(name);
        player.currentTime = 0;
        player.play().catch(() => webAudio(name));
    } catch {
        webAudio(name);
    }
}

const buzz = (pattern) => { try { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(pattern); } catch { /* no vibration */ } };

/** Soft two-note chime for normal notifications. */
export function chime() { play('chime'); }

/** Rising bell, played twice: a meeting is about to start. */
export function reminderBell() { play('bell'); buzz([200, 100, 200]); }

/** Urgent repeating alarm for the Help button. Returns a stop() function. */
export function alarm() {
    let stopped = false;
    let fallback;
    try {
        alarmPlayer ??= makePlayer();
        alarmPlayer.src = url('alarm');
        alarmPlayer.loop = true;
        alarmPlayer.currentTime = 0;
        alarmPlayer.play().catch(() => {
            webAudio('alarm');
            fallback = setInterval(() => !stopped && webAudio('alarm'), 1400);
        });
    } catch { /* audio unavailable */ }
    buzz([400, 150, 400, 150, 400]);
    const vib = setInterval(() => !stopped && buzz([400, 150, 400]), 2500);
    return () => {
        stopped = true;
        clearInterval(fallback);
        clearInterval(vib);
        try { alarmPlayer.pause(); alarmPlayer.loop = false; } catch { /* ignore */ }
        try { navigator.vibrate?.(0); } catch { /* ignore */ }
    };
}

/** True once a touch has unlocked sound on this device. */
export const soundReady = () => unlocked;
