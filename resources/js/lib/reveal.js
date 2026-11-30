import { useEffect } from 'react';
import { prefersReducedMotion } from './ui';

/**
 * Staggered fade-up: any element with data-reveal (and optional style --rd: 120ms)
 * gets the "in" class once it scrolls into view.
 * A MutationObserver also picks up elements added later (page changes, new list items
 * after a data refresh), so nothing can stay invisible.
 */
export function useReveal() {
    useEffect(() => {
        const reduce = prefersReducedMotion() || !('IntersectionObserver' in window);

        const io = reduce ? null : new IntersectionObserver((entries) => {
            entries.forEach((e) => {
                if (e.isIntersecting) {
                    e.target.classList.add('in');
                    io.unobserve(e.target);
                }
            });
        }, { threshold: 0.08, rootMargin: '0px 0px -4% 0px' });

        const watch = (root) => {
            const found = root.matches?.('[data-reveal]:not(.in)') ? [root] : [];
            root.querySelectorAll?.('[data-reveal]:not(.in)').forEach((el) => found.push(el));
            found.forEach((el) => (io ? io.observe(el) : el.classList.add('in')));
        };

        watch(document.body);
        const mo = new MutationObserver((muts) => muts.forEach((m) => m.addedNodes.forEach((n) => n.nodeType === 1 && watch(n))));
        mo.observe(document.body, { childList: true, subtree: true });

        return () => { mo.disconnect(); io?.disconnect(); };
    }, []);
}

/** Inline style for a reveal delay: <div data-reveal style={rd(2)}> → 2 × step ms. */
export const rd = (i, step = 80) => ({ '--rd': `${Math.min(i, 10) * step}ms` });
