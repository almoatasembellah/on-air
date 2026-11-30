// Day / Night theme. The choice is saved on this device; the first visit follows the phone/computer setting.
import { useEffect, useState } from 'react';

const KEY = 'onair-theme';
const COLORS = { light: '#f3f6fb', dark: '#16181d' };

export const currentTheme = () => document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';

export function applyTheme(theme) {
    const html = document.documentElement;
    html.setAttribute('data-theme', theme);
    html.setAttribute('data-bs-theme', theme);
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', COLORS[theme]);
    try { localStorage.setItem(KEY, theme); } catch { /* private mode: only for this visit */ }
    window.dispatchEvent(new CustomEvent('onair-theme', { detail: theme }));
}

/** const [theme, toggle] = useTheme(); */
export function useTheme() {
    const [theme, setTheme] = useState(() => (typeof document === 'undefined' ? 'dark' : currentTheme()));
    useEffect(() => {
        const on = (e) => setTheme(e.detail);
        window.addEventListener('onair-theme', on);
        return () => window.removeEventListener('onair-theme', on);
    }, []);
    return [theme, () => applyTheme(theme === 'light' ? 'dark' : 'light')];
}
