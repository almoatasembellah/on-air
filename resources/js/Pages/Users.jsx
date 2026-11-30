import { useState } from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { roleLabel } from '@/lib/can';
import { rd } from '@/lib/reveal';
import { PageHead, withLayout } from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import { Avatar, ConfirmDialog, Field, StatusDot } from '@/Components/ui';

const MODULE_ICONS = {
    meetings: 'bi-people', calls: 'bi-telephone', contacts: 'bi-person-lines-fill', board: 'bi-journal-text', tasks: 'bi-check2-square',
    announcements: 'bi-megaphone', reports: 'bi-file-earmark-text', users: 'bi-person-gear', roles: 'bi-shield-lock',
};

/** Flat overrides {"calls.view": "all"} → nested form data { calls: { view: "all" } } ('' = same as role). */
const nestExtra = (matrix, flat = {}) => Object.fromEntries(Object.entries(matrix).map(([mod, actions]) => [
    mod, Object.fromEntries(Object.keys(actions).map((a) => [a, flat[`${mod}.${a}`] ?? ''])),
]));

/**
 * Personal permissions: for every action, "Role" (keep what the role gives) or a level just for this person.
 * Shown collapsed; the summary says how many personal changes there are.
 */
function ExtraPermissions({ matrix, role, value, onChange }) {
    const { t } = useT();
    const changes = Object.values(value).flatMap((a) => Object.values(a)).filter((v) => v !== '').length;
    if (!role) return null;
    if (role.is_system) return <p className="od-muted mt-3 mb-0"><i className="bi bi-shield-fill-check" /> {t('users.superAll')}</p>;

    return (
        <details className="od-extra" open={changes > 0}>
            <summary>
                <i className="bi bi-sliders" /> {t('users.extra')}
                {changes > 0 && <span className="od-chip tone c-mint">{t('users.extraCount', { n: changes })}</span>}
                <i className="bi bi-chevron-down chev" />
            </summary>
            <p className="od-muted small">{t('users.extraHint')}</p>
            <div className="od-matrix mb-3">
                {Object.entries(matrix).map(([mod, actions]) => (
                    <div className="od-matrix-row" key={mod}>
                        <div className="mod"><i className={`bi ${MODULE_ICONS[mod]}`} /> {t(`roles.module.${mod}`)}</div>
                        <div className="od-matrix-actions">
                            {Object.entries(actions).map(([action, levels]) => {
                                const current = value[mod]?.[action] ?? '';
                                const roleLevel = role.permissions[`${mod}.${action}`] ?? 'none';
                                const set = (lvl) => onChange({ ...value, [mod]: { ...value[mod], [action]: lvl } });
                                return (
                                    <div key={action}>
                                        <label>{t(`roles.action.${action}`)}</label>
                                        <div className="od-seg" role="radiogroup" aria-label={`${t(`roles.module.${mod}`)} ${t(`roles.action.${action}`)}`}>
                                            <button type="button" role="radio" aria-checked={current === ''} className={`lvl-role ${current === '' ? 'active' : ''}`}
                                                title={t('users.roleGives', { level: t(`roles.level.${roleLevel}`) })} onClick={() => set('')}>
                                                {t('users.sameAsRole')} · {t(`roles.level.${roleLevel}`)}
                                            </button>
                                            {levels.filter((l) => l !== roleLevel).map((level) => (
                                                <button type="button" key={level} role="radio" aria-checked={current === level}
                                                    className={`lvl-${level} ${current === level ? 'active is-extra' : ''}`} onClick={() => set(level)}>
                                                    {t(`roles.level.${level}`)}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                ))}
            </div>
            {changes > 0 && (
                <button type="button" className="btn btn-ghost btn-sm mb-3" onClick={() => onChange(nestExtra(matrix))}>
                    <i className="bi bi-arrow-counterclockwise" /> {t('users.resetExtra')}
                </button>
            )}
        </details>
    );
}

function Users({ users, roles, matrix, can }) {
    const { auth } = usePage().props;
    const { t, locale } = useT();
    const defaultRole = roles.find((r) => r.slug === 'employee')?.id ?? roles[0]?.id;
    const empty = { name: '', email: '', password: '', role_id: defaultRole, job_title: '', phone: '', default_helper_id: '', is_active: true, permissions: nestExtra(matrix) };
    const [editing, setEditing] = useState(null);
    const [open, setOpen] = useState(false);
    const [toDeactivate, setToDeactivate] = useState(null);
    const form = useForm(empty);

    const openForm = (u = null) => {
        setEditing(u);
        form.clearErrors();
        form.setData(u ? {
            ...empty, ...u, password: '', job_title: u.job_title ?? '', phone: u.phone ?? '', default_helper_id: u.default_helper_id ?? '',
            permissions: nestExtra(matrix, u.permissions),
        } : empty);
        setOpen(true);
    };

    const submit = () => {
        form.transform((d) => {
            const out = { ...d, default_helper_id: d.default_helper_id || null };
            // Only people who manage roles may set personal permissions; '' means "same as role".
            if (can.permissions) {
                out.permissions = Object.fromEntries(Object.entries(d.permissions).map(([mod, a]) => [
                    mod, Object.fromEntries(Object.entries(a).map(([k, v]) => [k, v || null])),
                ]));
            } else delete out.permissions;
            return out;
        });
        const opts = { preserveScroll: true, onSuccess: () => setOpen(false) };
        if (editing) form.put(`/users/${editing.id}`, opts);
        else form.post('/users', opts);
    };

    const deactivate = () => router.delete(`/users/${toDeactivate.id}`, { preserveScroll: true, onSuccess: () => setToDeactivate(null) });
    const { data, setData, errors, processing } = form;

    return (
        <>
            <PageHead eyebrow={t('eyebrow.users')} title={t('users.title')}>
                {can.create && (
                    <button type="button" className="btn btn-primary" onClick={() => openForm()}>
                        <i className="bi bi-person-plus" /> {t('users.new')}
                    </button>
                )}
            </PageHead>

            <div className="od-grid-3">
                {users.map((u, i) => {
                    const role = roles.find((r) => r.id === u.role_id);
                    return (
                        <article key={u.id} className={`od-card lift od-person-card ${u.is_active ? '' : 'inactive'}`} data-reveal style={rd(i + 2, 50)}>
                            <div className="top">
                                <Avatar user={u} size="lg" showStatus={u.is_active} />
                                <div className="min-w-0">
                                    <strong className="text-truncate">{u.name}</strong>
                                    <small>{u.job_title}</small>
                                </div>
                            </div>
                            <div className="d-flex flex-wrap gap-2">
                                <span className={`od-chip tone c-${role?.color ?? 'mint'}`}><i className="bi bi-shield-check" /> {roleLabel(locale, u.role, u.role_name)}</span>
                                {u.extra_count > 0 && <span className="od-chip"><i className="bi bi-sliders" /> {t('users.extraCount', { n: u.extra_count })}</span>}
                                {u.is_active
                                    ? <span className={`od-chip st-${u.status}`}><StatusDot status={u.status} /> {t(`status.${u.status}`)}</span>
                                    : <span className="od-chip">{t('users.inactive')}</span>}
                            </div>
                            <dl>
                                <dt>{t('users.email')}</dt><dd dir="ltr" className="text-start">{u.email}</dd>
                                {u.phone && <><dt>{t('users.phone')}</dt><dd><span className="od-phone">{u.phone}</span></dd></>}
                                <dt>{t('users.helper')}</dt><dd>{u.helper ?? '—'}</dd>
                            </dl>
                            {(can.edit || (can.delete && u.id !== auth.user.id && u.is_active)) && (
                                <div className="foot">
                                    {can.edit && (
                                        <button type="button" className="btn btn-outline btn-sm" onClick={() => openForm(u)}>
                                            <i className="bi bi-pencil" /> {t('common.edit')}
                                        </button>
                                    )}
                                    {can.delete && u.id !== auth.user.id && u.is_active && (
                                        <button type="button" className="btn btn-ghost btn-sm text-danger ms-auto" onClick={() => setToDeactivate(u)}>
                                            <i className="bi bi-person-slash" /> {t('users.deactivate')}
                                        </button>
                                    )}
                                </div>
                            )}
                        </article>
                    );
                })}
            </div>

            <Modal
                show={open}
                onClose={() => setOpen(false)}
                size="xl"
                icon={editing ? 'bi-person-gear' : 'bi-person-plus'}
                title={editing ? t('users.edit') : t('users.new')}
                onSubmit={submit}
                footer={(
                    <>
                        <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
                        <button type="submit" className="btn btn-primary px-4" disabled={processing}>{t('common.save')}</button>
                    </>
                )}
            >
                <div className="row g-3">
                    <div className="col-md-6">
                        <Field label={t('users.name')} error={errors.name} className="">
                            <input className={`form-control ${errors.name ? 'is-invalid' : ''}`} value={data.name} onChange={(e) => setData('name', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-md-6">
                        <Field label={t('users.email')} error={errors.email} className="">
                            <input type="email" dir="ltr" className={`form-control ${errors.email ? 'is-invalid' : ''}`} value={data.email} onChange={(e) => setData('email', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-md-6">
                        <Field label={t('users.password')} error={errors.password} hint={editing ? t('users.passwordHint') : null} className="">
                            <input type="password" dir="ltr" autoComplete="new-password" className={`form-control ${errors.password ? 'is-invalid' : ''}`} value={data.password} onChange={(e) => setData('password', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-md-6">
                        <Field label={t('users.role')} error={errors.role_id} className="">
                            <select className="form-select" value={data.role_id ?? ''} onChange={(e) => setData('role_id', Number(e.target.value))} disabled={editing?.id === auth.user.id}>
                                {roles.map((r) => <option key={r.id} value={r.id}>{roleLabel(locale, r.slug, r.name)}</option>)}
                            </select>
                        </Field>
                    </div>
                    <div className="col-md-6">
                        <Field label={t('users.jobTitle')} error={errors.job_title} className="" optional>
                            <input className="form-control" value={data.job_title} onChange={(e) => setData('job_title', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-md-6">
                        <Field label={t('users.phone')} error={errors.phone} className="" optional>
                            <input type="tel" dir="ltr" className="form-control" value={data.phone} onChange={(e) => setData('phone', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-md-6">
                        <Field label={t('users.helper')} error={errors.default_helper_id} className="" optional>
                            <select className="form-select" value={data.default_helper_id ?? ''} onChange={(e) => setData('default_helper_id', e.target.value)}>
                                <option value="">{t('common.none')}</option>
                                {users.filter((u) => u.is_active && u.id !== editing?.id).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                            </select>
                        </Field>
                    </div>
                    {editing && editing.id !== auth.user.id && (
                        <div className="col-md-6 d-flex align-items-end">
                            <div className="form-check form-switch mb-2">
                                <input className="form-check-input" type="checkbox" id="active" checked={data.is_active} onChange={(e) => setData('is_active', e.target.checked)} />
                                <label className="form-check-label" htmlFor="active">{t('users.active')}</label>
                            </div>
                        </div>
                    )}
                </div>
                {can.permissions && editing?.id !== auth.user.id && (
                    <ExtraPermissions matrix={matrix} role={roles.find((r) => r.id === data.role_id)} value={data.permissions}
                        onChange={(v) => setData('permissions', v)} />
                )}
            </Modal>
            <ConfirmDialog show={!!toDeactivate} onClose={() => setToDeactivate(null)} onConfirm={deactivate}
                message={t('users.confirmDeactivate')} confirmLabel={t('users.deactivate')} />
        </>
    );
}

Users.layout = withLayout('nav.users');
export default Users;
