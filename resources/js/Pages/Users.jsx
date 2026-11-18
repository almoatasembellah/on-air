import { useState } from 'react';
import { router, useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { withLayout } from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import { Avatar, ConfirmDialog, Field, StatusDot } from '@/Components/ui';

const empty = { name: '', email: '', password: '', role: 'employee', job_title: '', phone: '', default_helper_id: '', is_active: true };

function Users({ users }) {
    const { auth } = usePage().props;
    const { t } = useT();
    const [editing, setEditing] = useState(null);
    const [open, setOpen] = useState(false);
    const [toDeactivate, setToDeactivate] = useState(null);
    const form = useForm(empty);

    const openForm = (u = null) => {
        setEditing(u);
        form.clearErrors();
        form.setData(u ? { ...empty, ...u, password: '', job_title: u.job_title ?? '', phone: u.phone ?? '', default_helper_id: u.default_helper_id ?? '' } : empty);
        setOpen(true);
    };

    const submit = () => {
        form.transform((d) => ({ ...d, default_helper_id: d.default_helper_id || null }));
        const opts = { preserveScroll: true, onSuccess: () => setOpen(false) };
        if (editing) form.put(`/users/${editing.id}`, opts);
        else form.post('/users', opts);
    };

    const deactivate = () => router.delete(`/users/${toDeactivate.id}`, { preserveScroll: true, onSuccess: () => setToDeactivate(null) });
    const { data, setData, errors, processing } = form;

    return (
        <>
            <div className="od-page-head">
                <h1>{t('users.title')}</h1>
                <button type="button" className="btn btn-primary" onClick={() => openForm()}>
                    <i className="bi bi-person-plus me-1" /> {t('users.new')}
                </button>
            </div>

            <div className="od-card">
                <div className="table-responsive">
                    <table className="od-table">
                        <thead>
                            <tr>
                                <th>{t('users.name')}</th>
                                <th>{t('users.role')}</th>
                                <th>{t('users.phone')}</th>
                                <th>{t('users.helper')}</th>
                                <th>{t('status.set')}</th>
                                <th />
                            </tr>
                        </thead>
                        <tbody>
                            {users.map((u) => (
                                <tr key={u.id} className={u.is_active ? '' : 'is-done'}>
                                    <td>
                                        <div className="d-flex align-items-center gap-3">
                                            <Avatar user={u} />
                                            <div>
                                                <div className="fw-semibold">{u.name}</div>
                                                <small className="od-muted" dir="ltr">{u.email}</small>
                                            </div>
                                        </div>
                                    </td>
                                    <td>
                                        <div>{t(`role.${u.role}`)}</div>
                                        <small className="od-muted">{u.job_title}</small>
                                    </td>
                                    <td><span className="od-phone">{u.phone}</span></td>
                                    <td>{u.helper ?? <span className="od-muted">—</span>}</td>
                                    <td>
                                        {u.is_active
                                            ? <span className="d-inline-flex align-items-center gap-2"><StatusDot status={u.status} /> {t(`status.${u.status}`)}</span>
                                            : <span className="od-chip">{t('users.inactive')}</span>}
                                    </td>
                                    <td>
                                        <div className="od-row-actions">
                                            <button type="button" className="btn btn-ghost btn-icon" onClick={() => openForm(u)} aria-label={t('common.edit')}><i className="bi bi-pencil" /></button>
                                            {u.id !== auth.user.id && u.is_active && (
                                                <button type="button" className="btn btn-ghost btn-icon text-danger" onClick={() => setToDeactivate(u)} aria-label={t('users.deactivate')}>
                                                    <i className="bi bi-person-slash" />
                                                </button>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <Modal
                show={open}
                onClose={() => setOpen(false)}
                size="lg"
                icon={editing ? 'bi-person-gear' : 'bi-person-plus'}
                title={editing ? t('users.edit') : t('users.new')}
                onSubmit={submit}
                footer={(
                    <>
                        <button type="button" className="btn btn-light" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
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
                        <Field label={t('users.role')} error={errors.role} className="">
                            <select className="form-select" value={data.role} onChange={(e) => setData('role', e.target.value)} disabled={editing?.id === auth.user.id}>
                                {['admin', 'secretary', 'employee'].map((r) => <option key={r} value={r}>{t(`role.${r}`)}</option>)}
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
            </Modal>
            <ConfirmDialog show={!!toDeactivate} onClose={() => setToDeactivate(null)} onConfirm={deactivate}
                message={t('users.confirmDeactivate')} confirmLabel={t('users.deactivate')} />
        </>
    );
}

Users.layout = withLayout('nav.users');
export default Users;
