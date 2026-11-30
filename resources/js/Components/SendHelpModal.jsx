import { useEffect, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { roleLabel } from '@/lib/can';
import Modal from './Modal';
import { Avatar, StatusDot } from './ui';

/** Help button: choose a colleague (default preselected) and fire an urgent alert. */
export default function SendHelpModal({ show, onClose, team }) {
    const { auth } = usePage().props;
    const { t, locale } = useT();
    const others = team.filter((u) => u.id !== auth.user.id);
    const available = others.filter((u) => u.status === 'available');
    const unavailable = others.filter((u) => u.status !== 'available');

    const [selected, setSelected] = useState(null);
    const [message, setMessage] = useState('');
    const [sending, setSending] = useState(false);

    useEffect(() => {
        if (show) {
            setSelected(auth.user.default_helper_id ?? available[0]?.id ?? null);
            setMessage('');
        }
    }, [show]);

    const target = others.find((u) => u.id === selected);

    const send = () => {
        if (!selected) return;
        setSending(true);
        router.post('/help', { to_user_id: selected, message: message || null }, {
            preserveScroll: true,
            onSuccess: onClose,
            onFinish: () => setSending(false),
        });
    };

    const Person = ({ u }) => (
        <button
            type="button"
            className={`od-person ${selected === u.id ? 'selected' : ''}`}
            onClick={() => setSelected(u.id)}
            aria-pressed={selected === u.id}
        >
            <Avatar user={u} showStatus />
            <span className="meta">
                <strong>{u.name}</strong>
                <small>
                    {u.id === auth.user.default_helper_id ? t('help.default') : (u.job_title ?? roleLabel(locale, u.role, u.role_name))}
                </small>
            </span>
            {selected === u.id && <i className="bi bi-check-circle-fill" style={{ color: 'var(--od-help)' }} />}
        </button>
    );

    return (
        <Modal
            show={show}
            onClose={onClose}
            size="lg"
            tone="danger"
            icon="bi-life-preserver"
            title={t('help.title')}
            subtitle={t('help.subtitle')}
            onSubmit={send}
            footer={(
                <>
                    {!auth.user.default_helper_id && <small className="start od-muted">{t('help.noSetDefault')}</small>}
                    <button type="button" className="btn btn-light" onClick={onClose}>{t('common.cancel')}</button>
                    <button type="submit" className="btn btn-help" disabled={!selected || sending}>
                        <i className="bi bi-broadcast" />
                        {target ? t('help.send', { name: target.name }) : t('help.choose')}
                    </button>
                </>
            )}
        >
            {available.length === 0 && <div className="alert alert-warning py-2 small">{t('help.noneAvailable')}</div>}

            {available.length > 0 && (
                <>
                    <div className="d-flex align-items-center gap-2 mb-2 small fw-medium">
                        <StatusDot status="available" /> {t('status.available')}
                    </div>
                    <div className="od-person-grid mb-3">{available.map((u) => <Person key={u.id} u={u} />)}</div>
                </>
            )}

            {unavailable.length > 0 && (
                <>
                    <div className="small fw-medium od-muted mb-2">{t('help.others')}</div>
                    <div className="od-person-grid mb-3">{unavailable.map((u) => <Person key={u.id} u={u} />)}</div>
                </>
            )}

            <label className="form-label">{t('help.message')}</label>
            <input
                className="form-control"
                maxLength={255}
                value={message}
                placeholder={t('help.messagePh')}
                onChange={(e) => setMessage(e.target.value)}
            />
        </Modal>
    );
}
