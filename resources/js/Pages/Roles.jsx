import { useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { useT } from '@/i18n';
import { roleLabel } from '@/lib/can';
import { rd } from '@/lib/reveal';
import { PageHead, withLayout } from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import { ConfirmDialog, Field } from '@/Components/ui';

const MODULE_ICONS = {
    meetings: 'bi-people', calls: 'bi-telephone', contacts: 'bi-person-lines-fill', board: 'bi-journal-text', tasks: 'bi-check2-square', announcements: 'bi-megaphone',
    reports: 'bi-file-earmark-text', users: 'bi-people', roles: 'bi-shield-lock',
};
const COLORS = ['mint', 'sky', 'violet', 'amber', 'rose', 'teal'];

/** "meetings.view" flat map ⇄ { meetings: { view } } nested form data. */
const nest = (flat) => Object.entries(flat).reduce((acc, [key, level]) => {
    const [mod, action] = key.split('.');
    (acc[mod] ??= {})[action] = level;
    return acc;
}, {});

const blankPermissions = (matrix) => Object.fromEntries(
    Object.entries(matrix).map(([mod, actions]) => [mod, Object.fromEntries(Object.keys(actions).map((a) => [a, 'none']))]),
);

/** Short summary chips for a role card: which sections it can open, and how widely. */
function AccessSummary({ role, matrix }) {
    const { t } = useT();
    return (
        <div className="od-role-access">
            {Object.keys(matrix).map((mod) => {
                const levels = Object.keys(matrix[mod]).map((a) => role.permissions[`${mod}.${a}`]);
                if (levels.every((l) => l === 'none')) return null;
                const wide = levels.includes('all');
                return (
                    <span key={mod} className={`od-chip ${wide ? 'tone c-mint' : ''}`} title={wide ? t('roles.summaryAll') : t('roles.summaryOwn')}>
                        <i className={`bi ${MODULE_ICONS[mod]}`} /> {t(`roles.module.${mod}`)}
                    </span>
                );
            })}
        </div>
    );
}

function Roles({ roles, matrix }) {
    const { t, locale } = useT();
    const [editing, setEditing] = useState(null);
    const [open, setOpen] = useState(false);
    const [toDelete, setToDelete] = useState(null);
    const form = useForm({ name: '', description: '', color: 'mint', permissions: blankPermissions(matrix) });

    const openForm = (role = null) => {
        setEditing(role);
        form.clearErrors();
        form.setData(role
            ? { name: role.name, description: role.description ?? '', color: role.color, permissions: nest(role.permissions) }
            : { name: '', description: '', color: 'mint', permissions: blankPermissions(matrix) });
        setOpen(true);
    };

    // Functional update so quick successive clicks never overwrite each other.
    const setLevel = (mod, action, level) => form.setData((d) => ({
        ...d,
        permissions: { ...d.permissions, [mod]: { ...d.permissions[mod], [action]: level } },
    }));

    const submit = () => {
        const opts = { preserveScroll: true, onSuccess: () => setOpen(false) };
        if (editing) form.put(`/roles/${editing.id}`, opts);
        else form.post('/roles', opts);
    };

    const destroy = () => router.delete(`/roles/${toDelete.id}`, { preserveScroll: true, onFinish: () => setToDelete(null) });
    const locked = editing?.is_system;
    const { data, setData, errors, processing } = form;

    return (
        <>
            <PageHead eyebrow={t('eyebrow.roles')} title={t('roles.title')} subtitle={t('roles.subtitle')}>
                <button type="button" className="btn btn-primary" onClick={() => openForm()}>
                    <i className="bi bi-plus-lg" /> {t('roles.new')}
                </button>
            </PageHead>

            <div className="od-grid-3">
                {roles.map((r, i) => (
                    <article key={r.id} className={`od-card lift od-role c-${r.color}`} data-reveal style={rd(i + 2, 70)}>
                        <div className="od-role-top">
                            <span className="ico"><i className={`bi ${r.is_system ? 'bi-shield-fill-check' : 'bi-shield-check'}`} /></span>
                            <div>
                                <strong>{roleLabel(locale, r.slug, r.name)}</strong>
                                <small>{t('roles.members', { n: r.users_count })}</small>
                            </div>
                        </div>
                        {r.description && <p dir="auto">{r.description}</p>}
                        {r.is_system
                            ? <span className="od-chip tone c-mint align-self-start"><i className="bi bi-stars" /> {t('roles.system')}</span>
                            : <AccessSummary role={r} matrix={matrix} />}
                        <div className="d-flex gap-2 mt-auto">
                            <button type="button" className="btn btn-outline btn-sm" onClick={() => openForm(r)}>
                                <i className="bi bi-sliders" /> {t('common.edit')}
                            </button>
                            {!r.is_system && (
                                <button type="button" className="btn btn-ghost btn-sm text-danger ms-auto" onClick={() => setToDelete(r)}>
                                    <i className="bi bi-trash" /> {t('common.delete')}
                                </button>
                            )}
                        </div>
                    </article>
                ))}
            </div>

            <Modal
                show={open}
                onClose={() => setOpen(false)}
                size="xl"
                icon="bi-shield-lock"
                title={editing ? t('roles.edit') : t('roles.new')}
                subtitle={t('roles.levelHint')}
                onSubmit={submit}
                footer={(
                    <>
                        <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
                        <button type="submit" className="btn btn-primary px-4" disabled={processing}>{t('common.save')}</button>
                    </>
                )}
            >
                <div className="row g-3 mb-4">
                    <div className="col-md-5">
                        <Field label={t('roles.name')} error={errors.name} className="">
                            <input className={`form-control ${errors.name ? 'is-invalid' : ''}`} value={data.name} placeholder={t('roles.namePh')}
                                onChange={(e) => setData('name', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-md-7">
                        <Field label={t('roles.description')} error={errors.description} className="" optional>
                            <input className="form-control" value={data.description} placeholder={t('roles.descriptionPh')}
                                onChange={(e) => setData('description', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-12">
                        <Field label={t('roles.color')} className="">
                            <div className="d-flex gap-2">
                                {COLORS.map((c) => (
                                    <button type="button" key={c} className={`od-color c-${c} ${data.color === c ? 'selected' : ''}`}
                                        onClick={() => setData('color', c)} aria-label={c} aria-pressed={data.color === c} />
                                ))}
                            </div>
                        </Field>
                    </div>
                </div>

                <h4 className="h6 fw-bold mb-3">{t('roles.permissions')}</h4>
                {locked ? (
                    <div className="od-card od-feature p-4 d-flex gap-3 align-items-center">
                        <i className="bi bi-shield-fill-check fs-3" style={{ color: 'var(--accent)' }} />
                        <div><strong>{t('roles.system')}</strong><div className="od-muted">{t('roles.systemHint')}</div></div>
                    </div>
                ) : (
                    <div className="od-matrix">
                        {Object.entries(matrix).map(([mod, actions]) => (
                            <div className="od-matrix-row" key={mod}>
                                <div className="mod"><i className={`bi ${MODULE_ICONS[mod]}`} /> {t(`roles.module.${mod}`)}</div>
                                <div className="od-matrix-actions">
                                    {Object.entries(actions).map(([action, levels]) => (
                                        <div key={action}>
                                            <label>{t(`roles.action.${action}`)}</label>
                                            <div className="od-seg" role="radiogroup" aria-label={`${t(`roles.module.${mod}`)} ${t(`roles.action.${action}`)}`}>
                                                {levels.map((level) => (
                                                    <button type="button" key={level} role="radio"
                                                        aria-checked={data.permissions[mod]?.[action] === level}
                                                        className={`lvl-${level} ${data.permissions[mod]?.[action] === level ? 'active' : ''}`}
                                                        onClick={() => setLevel(mod, action, level)}>
                                                        {t(`roles.level.${level}`)}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </Modal>

            <ConfirmDialog show={!!toDelete} onClose={() => setToDelete(null)} onConfirm={destroy} message={t('roles.confirmDelete')} />
        </>
    );
}

Roles.layout = withLayout('nav.roles');
export default Roles;
