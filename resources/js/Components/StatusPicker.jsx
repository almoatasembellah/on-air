import { useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import Modal from './Modal';
import { StatusLight } from './ui';

const STATUSES = ['available', 'busy', 'dnd'];

/** The "door sign" in the top bar. Opens a modal to change your status. */
export default function StatusPicker() {
    const { auth } = usePage().props;
    const { t } = useT();
    const [open, setOpen] = useState(false);
    const [status, setStatus] = useState(auth.user.status);
    const [message, setMessage] = useState(auth.user.status_message ?? '');
    const [saving, setSaving] = useState(false);

    const openPicker = () => {
        setStatus(auth.user.status);
        setMessage(auth.user.status_message ?? '');
        setOpen(true);
    };

    const save = () => {
        setSaving(true);
        router.post('/status', { status, status_message: message || null }, {
            preserveScroll: true,
            onFinish: () => setSaving(false),
            onSuccess: () => setOpen(false),
        });
    };

    return (
        <>
            <button type="button" className="od-sign" onClick={openPicker} aria-label={t('status.set')}>
                <StatusLight status={auth.user.status} />
                <span className="label-text">
                    {t(`status.${auth.user.status}`)}
                    {auth.user.status_message && <small className="ms-2">{auth.user.status_message}</small>}
                </span>
                <i className="bi bi-chevron-down od-muted small" />
            </button>

            <Modal
                show={open}
                onClose={() => setOpen(false)}
                size="sm"
                icon="bi-signpost-2"
                title={t('status.set')}
                onSubmit={save}
                footer={(
                    <>
                        <button type="button" className="btn btn-light" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
                        <button type="submit" className="btn btn-primary" disabled={saving}>{t('status.save')}</button>
                    </>
                )}
            >
                {auth.user.auto_status && (
                    <div className="od-auto-status mb-3">
                        <p className="od-muted small mb-2"><i className="bi bi-magic" /> {t('status.autoHint')}</p>
                        {auth.user.auto_meeting_id && (
                            <button type="button" className="btn btn-success-soft w-100" disabled={saving}
                                onClick={() => {
                                    setSaving(true);
                                    router.post(`/meetings/${auth.user.auto_meeting_id}/done`, {}, {
                                        preserveScroll: true, onFinish: () => setSaving(false), onSuccess: () => setOpen(false),
                                    });
                                }}>
                                <i className="bi bi-check2-circle" /> {t('meetings.done')}
                            </button>
                        )}
                    </div>
                )}
                <div className="d-flex flex-column gap-2 mb-3" role="radiogroup">
                    {STATUSES.map((s) => (
                        <button
                            type="button"
                            key={s}
                            role="radio"
                            aria-checked={status === s}
                            className={`od-status-option st-${s} ${status === s ? 'selected' : ''}`}
                            onClick={() => setStatus(s)}
                        >
                            <StatusLight status={s} />
                            <span className="fw-medium">{t(`status.${s}`)}</span>
                            {status === s && <i className="bi bi-check2 ms-auto fs-5" style={{ color: 'var(--st)' }} />}
                        </button>
                    ))}
                </div>
                <label className="form-label">{t('status.message')}</label>
                <input
                    className="form-control"
                    maxLength={120}
                    value={message}
                    placeholder={t('status.messagePh')}
                    onChange={(e) => setMessage(e.target.value)}
                />
            </Modal>
        </>
    );
}
