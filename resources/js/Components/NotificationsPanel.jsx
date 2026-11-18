import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { router } from '@inertiajs/react';
import gsap from 'gsap';
import { useT } from '@/i18n';
import { NOTIF_ICONS, notifText } from '@/lib/notifText';
import { prefersReducedMotion } from '@/lib/ui';
import { Empty } from './ui';

/** Slide-in notifications drawer. */
export default function NotificationsPanel({ show, onClose, onUnreadChange }) {
    const { t, relative, dir } = useT();
    const [items, setItems] = useState(null);
    const [mounted, setMounted] = useState(false);
    const panel = useRef(null);
    const backdrop = useRef(null);

    useEffect(() => {
        if (!show) return;
        setMounted(true);
        window.axios.get('/notifications').then(({ data }) => {
            setItems(data.items);
            onUnreadChange(data.unread);
        });
    }, [show]);

    useEffect(() => {
        if (!mounted || !panel.current) return;
        const off = dir === 'rtl' ? '-100%' : '100%';
        const d = prefersReducedMotion() ? 0 : 0.32;
        if (show) {
            gsap.fromTo(panel.current, { x: off }, { x: 0, duration: d, ease: 'power3.out' });
            gsap.fromTo(backdrop.current, { opacity: 0 }, { opacity: 1, duration: d });
        } else {
            gsap.to(backdrop.current, { opacity: 0, duration: d * 0.7 });
            gsap.to(panel.current, { x: off, duration: d * 0.7, ease: 'power2.in', onComplete: () => setMounted(false) });
        }
    }, [show, mounted]);

    useEffect(() => {
        if (!show) return;
        const onKey = (e) => e.key === 'Escape' && onClose();
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [show]);

    const open = (n) => {
        if (!n.read) {
            window.axios.post(`/notifications/${n.id}/read`);
            setItems((list) => list.map((x) => (x.id === n.id ? { ...x, read: true } : x)));
            onUnreadChange((c) => Math.max(0, c - 1));
        }
        if (n.data.url) {
            onClose();
            router.visit(n.data.url);
        }
    };

    const readAll = () => {
        window.axios.post('/notifications/read-all');
        setItems((list) => list?.map((x) => ({ ...x, read: true })));
        onUnreadChange(0);
    };

    if (!mounted) return null;

    return createPortal(
        <>
            <div ref={backdrop} className="od-modal-backdrop" style={{ zIndex: 1064 }} onClick={onClose} />
            <aside ref={panel} className="od-panel" role="dialog" aria-modal="true" aria-label={t('notif.title')}>
                <div className="od-panel-head">
                    <h3 className="h5 m-0 fw-semibold">{t('notif.title')}</h3>
                    <div className="d-flex gap-1">
                        <button type="button" className="btn btn-ghost btn-sm" onClick={readAll}>{t('notif.markAll')}</button>
                        <button type="button" className="btn btn-ghost btn-icon" onClick={onClose} aria-label={t('common.close')}>
                            <i className="bi bi-x-lg" />
                        </button>
                    </div>
                </div>
                <div className="od-panel-list">
                    {items === null && <div className="p-4 od-muted">{t('common.loading')}</div>}
                    {items?.length === 0 && <Empty icon="bi-bell-slash">{t('notif.empty')}</Empty>}
                    {items?.map((n) => {
                        const { heading, detail } = notifText(t, n.data);
                        return (
                            <div key={n.id} className={`od-notif ${n.read ? '' : 'unread'}`} onClick={() => open(n)}>
                                <div className={`od-notif-icon ${n.data.type}`}><i className={`bi ${NOTIF_ICONS[n.data.type] ?? 'bi-bell'}`} /></div>
                                <div className="flex-grow-1 min-w-0">
                                    <div className="od-notif-title">{heading}</div>
                                    {detail && <div className="od-notif-body">{detail}</div>}
                                    <small className="od-muted">{relative(n.created_at)}</small>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </aside>
        </>,
        document.body,
    );
}
