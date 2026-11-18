import { useEffect, useLayoutEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { router } from '@inertiajs/react';
import gsap from 'gsap';
import { useT } from '@/i18n';
import { alarm } from '@/lib/sound';
import { prefersReducedMotion } from '@/lib/ui';

/** Full-screen urgent alert shown to the person asked for help. Plays an alarm until acknowledged. */
export default function HelpAlert({ alert, onDone }) {
    const { t } = useT();
    const card = useRef(null);

    useEffect(() => {
        const stop = alarm();
        if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.([300, 150, 300]);
        return stop;
    }, []);

    useLayoutEffect(() => {
        if (prefersReducedMotion()) return;
        gsap.fromTo(card.current, { scale: 0.85, opacity: 0 }, { scale: 1, opacity: 1, duration: 0.45, ease: 'back.out(1.6)' });
    }, []);

    const acknowledge = () => {
        router.post(`/help/${alert.help_id}/ack`, {}, { preserveScroll: true, preserveState: true });
        if (alert.notificationId) window.axios.post(`/notifications/${alert.notificationId}/read`).catch(() => {});
        onDone();
    };

    return createPortal(
        <div className="od-help-alert" role="alertdialog" aria-modal="true" aria-labelledby="help-title">
            <div ref={card} className="od-help-card">
                <div className="od-help-ring"><i className="bi bi-life-preserver" /></div>
                <h3 id="help-title">{t('help.incomingTitle', { name: alert.actor })}</h3>
                <p className="od-muted mb-0">{t('help.incomingBody')}</p>

                {(alert.location || alert.meeting || alert.body) && (
                    <div className="od-help-where">
                        {(alert.location || alert.meeting) && (
                            <div className="d-flex gap-2">
                                <i className="bi bi-geo-alt-fill text-danger" />
                                <span><strong>{t('help.at')}:</strong> {[alert.meeting, alert.location].filter(Boolean).join(', ')}</span>
                            </div>
                        )}
                        {alert.body && <div className="d-flex gap-2 mt-1"><i className="bi bi-chat-left-text" /><span>{alert.body}</span></div>}
                    </div>
                )}
                {!(alert.location || alert.meeting || alert.body) && <div className="mb-4" />}

                <button type="button" className="btn btn-help btn-lg w-100 justify-content-center" onClick={acknowledge} autoFocus>
                    <i className="bi bi-person-walking" /> {t('help.ack')}
                </button>
            </div>
        </div>,
        document.body,
    );
}
