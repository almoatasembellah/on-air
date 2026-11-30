import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { onToast } from '@/lib/toast';
import { prefersReducedMotion } from '@/lib/ui';

const ICONS = { info: 'bi-check-circle-fill', important: 'bi-bell-fill', urgent: 'bi-exclamation-octagon-fill' };

function ToastItem({ item, onDone }) {
    const ref = useRef(null);
    const rtl = document.documentElement.dir === 'rtl';

    const leave = () => gsap.to(ref.current, {
        opacity: 0, x: rtl ? -40 : 40, duration: prefersReducedMotion() ? 0 : 0.25, ease: 'power2.in', onComplete: onDone,
    });

    useLayoutEffect(() => {
        gsap.fromTo(ref.current, { opacity: 0, x: rtl ? -40 : 40 },
            { opacity: 1, x: 0, duration: prefersReducedMotion() ? 0 : 0.4, ease: 'power3.out' });
        const id = setTimeout(leave, item.duration ?? (item.level === 'urgent' ? 9000 : 4500));
        return () => clearTimeout(id);
    }, []);

    return (
        <div
            ref={ref}
            className={`od-toast ${item.level}`}
            role="status"
            onClick={() => { item.onClick?.(); leave(); }}
        >
            <i className={`bi ${item.icon ?? ICONS[item.level] ?? ICONS.info}`} />
            <div>
                <strong>{item.title}</strong>
                {item.body && <span>{item.body}</span>}
            </div>
        </div>
    );
}

export default function Toasts() {
    const [items, setItems] = useState([]);

    useEffect(() => onToast((t) => setItems((list) => [...list.slice(-3), t])), []);

    return (
        <div className="od-toasts" aria-live="polite">
            {items.map((t) => (
                <ToastItem key={t.id} item={t} onDone={() => setItems((list) => list.filter((x) => x.id !== t.id))} />
            ))}
        </div>
    );
}
