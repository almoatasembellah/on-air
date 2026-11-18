import { useEffect, useRef } from 'react';
import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useT } from '@/i18n';
import { prefersReducedMotion } from '@/lib/ui';
import { StatusLight } from '@/Components/ui';

export default function Login() {
    const { locale } = usePage().props;
    const { t } = useT();
    const scope = useRef(null);
    const form = useForm({ email: '', password: '', remember: true });

    useEffect(() => {
        document.documentElement.lang = locale;
        document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
        const link = document.getElementById('bs-css');
        if (link) link.setAttribute('href', locale === 'ar' ? link.dataset.rtl : link.dataset.ltr);
    }, [locale]);

    // Door-sign board flips through statuses once on load.
    useGSAP(() => {
        if (prefersReducedMotion()) return;
        const end = { opacity: 1, y: 0, clearProps: 'opacity,transform' };
        gsap.fromTo('.od-board-row', { opacity: 0, y: 14 }, { ...end, stagger: 0.12, duration: 0.6, ease: 'power3.out', delay: 0.15 });
        gsap.fromTo('.od-auth-form form > *', { opacity: 0, y: 10 }, { ...end, stagger: 0.05, duration: 0.45, ease: 'power2.out' });
    }, { scope });

    const submit = (e) => {
        e.preventDefault();
        form.post('/login', { onFinish: () => form.reset('password') });
    };

    const board = [
        { name: locale === 'ar' ? 'منى عادل' : 'Mona Adel', note: locale === 'ar' ? 'في المكتب' : 'At the front desk', status: 'available' },
        { name: locale === 'ar' ? 'عمر حسن' : 'Omar Hassan', note: locale === 'ar' ? 'اجتماع مجلس الإدارة حتى 11:00' : 'Board sync until 11:00', status: 'busy' },
        { name: locale === 'ar' ? 'يوسف علي' : 'Youssef Ali', note: locale === 'ar' ? 'إقفال الميزانية' : 'Closing the budget', status: 'dnd' },
    ];

    return (
        <div ref={scope} className="od-auth">
            <Head title={t('auth.submit')} />
            <section className="od-auth-side">
                <div className="od-brand p-0">
                    <span className="od-brand-mark"><i className="bi bi-calendar2-check" /></span>
                    {t('app.name')}
                </div>
                <div>
                    <h2 className="mb-4">{t('auth.side')}</h2>
                    <div className="od-board">
                        {board.map((b) => (
                            <div className="od-board-row" key={b.name}>
                                <StatusLight status={b.status} />
                                <div>
                                    <strong>{b.name}</strong>
                                    <small>{t(`status.${b.status}`)} — {b.note}</small>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
                <small style={{ color: '#6F7B88' }}>{t('app.tagline')}</small>
            </section>

            <section className="od-auth-form">
                <form onSubmit={submit} noValidate>
                    <div className="d-flex justify-content-between align-items-center mb-4">
                        <h1 className="h3 fw-semibold m-0">{t('auth.title')}</h1>
                    </div>
                    <div className="mb-3">
                        <label className="form-label" htmlFor="email">{t('auth.email')}</label>
                        <input id="email" type="email" dir="ltr" autoComplete="username" autoFocus
                            className={`form-control form-control-lg ${form.errors.email ? 'is-invalid' : ''}`}
                            value={form.data.email} onChange={(e) => form.setData('email', e.target.value)} />
                        {form.errors.email && <div className="invalid-feedback">{form.errors.email}</div>}
                    </div>
                    <div className="mb-3">
                        <label className="form-label" htmlFor="password">{t('auth.password')}</label>
                        <input id="password" type="password" dir="ltr" autoComplete="current-password"
                            className={`form-control form-control-lg ${form.errors.password ? 'is-invalid' : ''}`}
                            value={form.data.password} onChange={(e) => form.setData('password', e.target.value)} />
                        {form.errors.password && <div className="invalid-feedback">{form.errors.password}</div>}
                    </div>
                    <div className="form-check mb-4">
                        <input className="form-check-input" type="checkbox" id="remember" checked={form.data.remember}
                            onChange={(e) => form.setData('remember', e.target.checked)} />
                        <label className="form-check-label" htmlFor="remember">{t('auth.remember')}</label>
                    </div>
                    <button type="submit" className="btn btn-primary btn-lg w-100" disabled={form.processing}>{t('auth.submit')}</button>
                    <div className="text-center mt-4">
                        <Link href={`/locale/${locale === 'ar' ? 'en' : 'ar'}`} className="btn btn-ghost btn-sm">
                            <i className="bi bi-translate me-1" /> {locale === 'ar' ? 'English' : 'العربية'}
                        </Link>
                    </div>
                </form>
            </section>
        </div>
    );
}
