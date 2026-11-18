// Small shared helpers.

const AVATAR_COLORS = ['#1F5E8C', '#6B54C6', '#148A8E', '#C9406A', '#2F6FB0', '#9A5D05', '#3A4552', '#1E9E6A'];

export const avatarColor = (id = 0) => AVATAR_COLORS[id % AVATAR_COLORS.length];

export const initials = (name = '') =>
    name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

export const STATUS_ICONS = { available: 'bi-check-lg', busy: 'bi-hourglass-split', dnd: 'bi-dash-lg' };

export const MEETING_COLORS = ['blue', 'violet', 'green', 'amber', 'rose', 'teal'];

export const PRIORITIES = ['low', 'normal', 'high', 'urgent'];

/** "2026-11-18T09:30" in local time, for <input type="datetime-local">. */
export const toLocalInput = (d) => {
    const x = new Date(d);
    const pad = (n) => String(n).padStart(2, '0');
    return `${x.getFullYear()}-${pad(x.getMonth() + 1)}-${pad(x.getDate())}T${pad(x.getHours())}:${pad(x.getMinutes())}`;
};

export const toDateInput = (d) => toLocalInput(d).slice(0, 10);

export const prefersReducedMotion = () =>
    typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
