import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import gsap from 'gsap';
import { prefersReducedMotion } from '@/lib/ui';

/**
 * Centered modal with a dimmed, blurred backdrop.
 * Always in front of everything, closes with Esc / backdrop click,
 * locks page scroll and focuses the first field.
 */
export default function Modal({ show, onClose, title, subtitle, icon = 'bi-plus-lg', tone, size, children, footer, onSubmit }) {
    const [mounted, setMounted] = useState(show);
    const backdrop = useRef(null);
    const panel = useRef(null);

    useEffect(() => {
        if (show) setMounted(true);
    }, [show]);

    // Enter / leave animation.
    useEffect(() => {
        if (!mounted || !backdrop.current) return;
        const reduce = prefersReducedMotion();
        if (show) {
            gsap.fromTo(backdrop.current, { opacity: 0 }, { opacity: 1, duration: reduce ? 0 : 0.22, ease: 'power1.out' });
            gsap.fromTo(panel.current, { opacity: 0, y: 24, scale: 0.96 },
                { opacity: 1, y: 0, scale: 1, duration: reduce ? 0 : 0.38, ease: 'power3.out' });
            const first = panel.current.querySelector('input:not([type=hidden]):not([type=checkbox]), textarea, select');
            setTimeout(() => first?.focus(), 60);
        } else {
            gsap.to(panel.current, { opacity: 0, y: 12, scale: 0.98, duration: reduce ? 0 : 0.18, ease: 'power1.in' });
            gsap.to(backdrop.current, { opacity: 0, duration: reduce ? 0 : 0.2, onComplete: () => setMounted(false) });
        }
    }, [show, mounted]);

    useEffect(() => {
        if (!show) return;
        const onKey = (e) => e.key === 'Escape' && onClose?.();
        document.addEventListener('keydown', onKey);
        const prev = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = prev;
        };
    }, [show, onClose]);

    if (!mounted) return null;

    const Wrapper = onSubmit ? 'form' : 'div';

    return createPortal(
        <div ref={backdrop} className="od-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
            <Wrapper
                ref={panel}
                className={`od-modal ${size ?? ''}`}
                role="dialog"
                aria-modal="true"
                aria-labelledby="od-modal-title"
                onSubmit={onSubmit ? (e) => { e.preventDefault(); onSubmit(e); } : undefined}
                noValidate
            >
                <div className="od-modal-head">
                    <div className={`od-modal-icon ${tone ?? ''}`}><i className={`bi ${icon}`} /></div>
                    <div className="flex-grow-1">
                        <h3 id="od-modal-title">{title}</h3>
                        {subtitle && <p>{subtitle}</p>}
                    </div>
                    <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label="Close">
                        <i className="bi bi-x-lg" />
                    </button>
                </div>
                <div className="od-modal-body">{children}</div>
                {footer && <div className="od-modal-foot">{footer}</div>}
            </Wrapper>
        </div>,
        document.body,
    );
}
