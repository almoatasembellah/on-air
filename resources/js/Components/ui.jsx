import { avatarColor, initials, STATUS_ICONS } from '@/lib/ui';
import { useT } from '@/i18n';
import Modal from './Modal';

export function Avatar({ user, size = '', showStatus = false }) {
    if (!user) return null;
    return (
        <span className={`od-avatar ${size}`} style={{ background: avatarColor(user.id) }} aria-hidden="true">
            {initials(user.name)}
            {showStatus && <span className={`od-dot st-${user.status}`} />}
        </span>
    );
}

export function StatusDot({ status }) {
    return <span className={`od-dot st-${status}`} />;
}

export function StatusLight({ status }) {
    return (
        <span className={`od-sign-light st-${status}`}>
            <i className={`bi ${STATUS_ICONS[status]}`} />
        </span>
    );
}

export function PriorityChip({ value }) {
    const { t } = useT();
    return (
        <span className={`od-chip pr-${value}`}>
            {value === 'urgent' && <i className="bi bi-exclamation-circle-fill" />}
            {t(`priority.${value}`)}
        </span>
    );
}

export function LevelChip({ value }) {
    const { t } = useT();
    return <span className={`od-chip lv-${value}`}>{t(`level.${value}`)}</span>;
}

export function Empty({ icon = 'bi-inbox', children }) {
    return (
        <div className="od-empty">
            <i className={`bi ${icon}`} />
            {children}
        </div>
    );
}

/** Label + control + error message. */
export function Field({ label, error, hint, children, className = 'mb-3', optional }) {
    const { t } = useT();
    return (
        <div className={className}>
            {label && (
                <label className="form-label">
                    {label} {optional && <span className="od-muted fw-normal">({t('common.optional')})</span>}
                </label>
            )}
            {children}
            {hint && !error && <div className="form-text">{hint}</div>}
            {error && <div className="invalid-feedback">{error}</div>}
        </div>
    );
}

export function ConfirmDialog({ show, onClose, onConfirm, message, confirmLabel, processing }) {
    const { t } = useT();
    return (
        <Modal
            show={show}
            onClose={onClose}
            size="sm"
            tone="danger"
            icon="bi-exclamation-triangle"
            title={t('common.confirmTitle')}
            subtitle={message ?? t('common.confirmDelete')}
            footer={(
                <>
                    <button type="button" className="btn btn-light" onClick={onClose}>{t('common.cancel')}</button>
                    <button type="button" className="btn btn-danger" disabled={processing} onClick={onConfirm}>
                        {confirmLabel ?? t('common.delete')}
                    </button>
                </>
            )}
        />
    );
}

/** Pick people from the team (multi-select chips). */
export function PeoplePicker({ team, value = [], onChange, exclude = [] }) {
    const toggle = (id) => onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
    return (
        <div className="od-pick">
            {team.filter((u) => !exclude.includes(u.id)).map((u) => (
                <button
                    type="button"
                    key={u.id}
                    className={value.includes(u.id) ? 'selected' : ''}
                    onClick={() => toggle(u.id)}
                    aria-pressed={value.includes(u.id)}
                >
                    <Avatar user={u} size="sm" />
                    {u.name}
                </button>
            ))}
        </div>
    );
}
