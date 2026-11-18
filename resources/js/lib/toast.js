// Tiny global toast bus: toast({ title, body, level, icon, onClick })
const listeners = new Set();

export function toast(payload) {
    const item = { id: Math.random().toString(36).slice(2), level: 'info', ...payload };
    listeners.forEach((fn) => fn(item));
}

export function onToast(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
}
