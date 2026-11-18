// Alert sounds generated with Web Audio (no audio files needed).
let ctx;
const audio = () => (ctx ??= new (window.AudioContext || window.webkitAudioContext)());

// Browsers block audio until the user interacts once; unlock on first click/key.
if (typeof window !== 'undefined') {
    const unlock = () => { try { audio().resume(); } catch { /* ignore */ } };
    window.addEventListener('pointerdown', unlock, { once: true });
    window.addEventListener('keydown', unlock, { once: true });
}

function tone(freq, start, duration, gain = 0.18, type = 'sine') {
    const a = audio();
    const osc = a.createOscillator();
    const g = a.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0, a.currentTime + start);
    g.gain.linearRampToValueAtTime(gain, a.currentTime + start + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, a.currentTime + start + duration);
    osc.connect(g).connect(a.destination);
    osc.start(a.currentTime + start);
    osc.stop(a.currentTime + start + duration + 0.05);
}

/** Soft two-note chime for normal notifications. */
export function chime() {
    try { tone(880, 0, 0.25, 0.08); tone(1320, 0.12, 0.35, 0.06); } catch { /* audio unavailable */ }
}

/** Urgent repeating alarm for SEND HELP. Returns a stop() function. */
export function alarm() {
    let stopped = false;
    const burst = () => {
        if (stopped) return;
        try {
            tone(988, 0, 0.18, 0.22, 'square');
            tone(740, 0.22, 0.18, 0.22, 'square');
            tone(988, 0.44, 0.18, 0.22, 'square');
        } catch { /* audio unavailable */ }
    };
    burst();
    const id = setInterval(burst, 1400);
    return () => { stopped = true; clearInterval(id); };
}
