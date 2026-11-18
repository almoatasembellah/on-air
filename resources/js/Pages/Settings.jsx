import { useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { withLayout } from '@/Layouts/AppLayout';
import { Field } from '@/Components/ui';

function Settings() {
    const { auth, team } = usePage().props;
    const { t } = useT();
    const profile = useForm({
        name: auth.user.name, phone: auth.user.phone ?? '', job_title: auth.user.job_title ?? '',
        locale: auth.user.locale, default_helper_id: auth.user.default_helper_id ?? '',
    });
    const pass = useForm({ current_password: '', password: '', password_confirmation: '' });

    const saveProfile = (e) => {
        e.preventDefault();
        profile.transform((d) => ({ ...d, default_helper_id: d.default_helper_id || null }));
        profile.put('/settings', { preserveScroll: true });
    };
    const savePass = (e) => {
        e.preventDefault();
        pass.put('/settings/password', { preserveScroll: true, onSuccess: () => pass.reset() });
    };

    return (
        <>
            <div className="od-page-head"><h1>{t('settings.title')}</h1></div>
            <div className="row g-4" style={{ maxWidth: 1100 }}>
                <div className="col-lg-7">
                    <form className="od-card od-card-body" onSubmit={saveProfile} noValidate>
                        <h2 className="h5 fw-semibold mb-3">{t('settings.profile')}</h2>
                        <div className="row g-3">
                            <div className="col-md-6">
                                <Field label={t('users.name')} error={profile.errors.name} className="">
                                    <input className="form-control" value={profile.data.name} onChange={(e) => profile.setData('name', e.target.value)} />
                                </Field>
                            </div>
                            <div className="col-md-6">
                                <Field label={t('users.phone')} error={profile.errors.phone} className="" optional>
                                    <input type="tel" dir="ltr" className="form-control" value={profile.data.phone} onChange={(e) => profile.setData('phone', e.target.value)} />
                                </Field>
                            </div>
                            <div className="col-md-6">
                                <Field label={t('users.jobTitle')} className="" optional>
                                    <input className="form-control" value={profile.data.job_title} onChange={(e) => profile.setData('job_title', e.target.value)} />
                                </Field>
                            </div>
                            <div className="col-md-6">
                                <Field label={t('settings.language')} className="">
                                    <select className="form-select" value={profile.data.locale} onChange={(e) => profile.setData('locale', e.target.value)}>
                                        <option value="ar">العربية</option>
                                        <option value="en">English</option>
                                    </select>
                                </Field>
                            </div>
                            <div className="col-12">
                                <Field label={t('settings.helper')} hint={t('settings.helperHint')} error={profile.errors.default_helper_id} className="">
                                    <select className="form-select" value={profile.data.default_helper_id} onChange={(e) => profile.setData('default_helper_id', e.target.value)}>
                                        <option value="">{t('common.none')}</option>
                                        {team.filter((u) => u.id !== auth.user.id).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                                    </select>
                                </Field>
                            </div>
                        </div>
                        <div className="d-flex justify-content-end mt-4">
                            <button className="btn btn-primary px-4" disabled={profile.processing}>{t('common.save')}</button>
                        </div>
                    </form>
                </div>
                <div className="col-lg-5">
                    <form className="od-card od-card-body" onSubmit={savePass} noValidate>
                        <h2 className="h5 fw-semibold mb-3">{t('settings.password')}</h2>
                        <Field label={t('settings.current')} error={pass.errors.current_password}>
                            <input type="password" dir="ltr" autoComplete="current-password" className={`form-control ${pass.errors.current_password ? 'is-invalid' : ''}`}
                                value={pass.data.current_password} onChange={(e) => pass.setData('current_password', e.target.value)} />
                        </Field>
                        <Field label={t('settings.newPass')} error={pass.errors.password}>
                            <input type="password" dir="ltr" autoComplete="new-password" className={`form-control ${pass.errors.password ? 'is-invalid' : ''}`}
                                value={pass.data.password} onChange={(e) => pass.setData('password', e.target.value)} />
                        </Field>
                        <Field label={t('settings.confirm')}>
                            <input type="password" dir="ltr" autoComplete="new-password" className="form-control"
                                value={pass.data.password_confirmation} onChange={(e) => pass.setData('password_confirmation', e.target.value)} />
                        </Field>
                        <div className="d-flex justify-content-end">
                            <button className="btn btn-primary" disabled={pass.processing}>{t('settings.savePassword')}</button>
                        </div>
                    </form>
                </div>
            </div>
        </>
    );
}

Settings.layout = withLayout('nav.settings');
export default Settings;
