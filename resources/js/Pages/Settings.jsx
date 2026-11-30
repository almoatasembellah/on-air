import { useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { PageHead, withLayout } from '@/Layouts/AppLayout';
import { Field } from '@/Components/ui';
import { toast } from '@/lib/toast';
import { usePush, useInstall } from '@/lib/pwa';
import { alarm, reminderBell } from '@/lib/sound';
import BoardCategories from '@/Components/BoardCategories';

/** Install On Air on this device + turn phone/desktop notifications on or off. */
function DeviceCard() {
    const { t } = useT();
    const { installed, canPrompt, ios, install } = useInstall();
    const push = usePush();

    const turnOn = async () => {
        try {
            const ok = await push.enable();
            toast(ok ? { title: t('pwa.pushOn'), level: 'info', icon: 'bi-bell-fill' }
                : { title: t('pwa.pushBlocked'), level: 'important' });
        } catch {
            toast({ title: t('pwa.pushFailed'), body: 'PUSH-01', level: 'urgent' });
        }
    };

    const pushNote = {
        insecure: t('pwa.needHttps'),
        'ios-install': t('pwa.iosInstallFirst'),
        unsupported: t('pwa.unsupported'),
        nokey: t('pwa.unsupported'),
    }[push.support];

    return (
        <section id="device" className="od-card od-card-body p-4 od-device" data-reveal style={{ '--rd': '260ms' }}>
            <h2 className="h4 fw-bold mb-1">{t('pwa.title')}</h2>
            <p className="od-muted mb-4">{t('pwa.subtitle')}</p>

            <div className="od-device-row">
                <span className="ico"><i className="bi bi-phone" /></span>
                <div className="txt">
                    <strong>{t('pwa.installTitle')}</strong>
                    <span>{installed ? t('pwa.installed') : ios ? t('pwa.iosSteps') : t('pwa.installHint')}</span>
                </div>
                {!installed && canPrompt && (
                    <button type="button" className="btn btn-primary" onClick={install}>{t('pwa.install')}</button>
                )}
                {installed && <span className="od-chip tone c-mint"><i className="bi bi-check2" /> {t('pwa.done')}</span>}
            </div>

            <div className="od-device-row">
                <span className="ico"><i className="bi bi-bell" /></span>
                <div className="txt">
                    <strong>{t('pwa.pushTitle')}</strong>
                    <span>{pushNote ?? (push.permission === 'denied' ? t('pwa.pushDenied') : push.subscribed ? t('pwa.pushOnHint') : t('pwa.pushHint'))}</span>
                </div>
                {!pushNote && push.permission !== 'denied' && (push.subscribed
                    ? <button type="button" className="btn btn-outline" onClick={push.disable} disabled={push.busy}>{t('pwa.pushOff')}</button>
                    : <button type="button" className="btn btn-primary" onClick={turnOn} disabled={push.busy}>{t('pwa.pushEnable')}</button>)}
            </div>

            <div className="od-device-row">
                <span className="ico"><i className="bi bi-volume-up" /></span>
                <div className="txt">
                    <strong>{t('pwa.soundTitle')}</strong>
                    <span>{t('pwa.soundHint')}</span>
                </div>
                <div className="d-flex gap-2 flex-wrap od-device-actions">
                    <button type="button" className="btn btn-outline" onClick={() => reminderBell()}>
                        <i className="bi bi-alarm" /> {t('pwa.testReminder')}
                    </button>
                    <button type="button" className="btn btn-outline" onClick={() => { const stop = alarm(); setTimeout(stop, 2800); }}>
                        <i className="bi bi-life-preserver" /> {t('pwa.testAlarm')}
                    </button>
                </div>
            </div>
        </section>
    );
}

function Settings({ boardCategories, categoryColors, subtypeGroups }) {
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
            <PageHead eyebrow={t('eyebrow.settings')} title={t('settings.title')} />
            <div className="row g-4" style={{ maxWidth: 1100 }}>
                <div className="col-lg-7">
                    <form className="od-card od-card-body p-4" onSubmit={saveProfile} noValidate data-reveal style={{ '--rd': '120ms' }}>
                        <h2 className="h4 fw-bold mb-4">{t('settings.profile')}</h2>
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
                    <form className="od-card od-card-body p-4" onSubmit={savePass} noValidate data-reveal style={{ '--rd': '200ms' }}>
                        <h2 className="h4 fw-bold mb-4">{t('settings.password')}</h2>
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
                {boardCategories && (
                    <div className="col-12" id="board-categories">
                        <BoardCategories categories={boardCategories} colors={categoryColors} subtypeGroups={subtypeGroups ?? []} />
                    </div>
                )}
                <div className="col-12">
                    <DeviceCard />
                </div>
            </div>
        </>
    );
}

Settings.layout = withLayout('nav.settings');
export default Settings;
