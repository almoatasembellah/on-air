import { Head, Link, useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { useReveal, rd } from '@/lib/reveal';
import { Sky, ThemeButton, useDirection } from '@/Layouts/AppLayout';
import { StatusLight } from '@/Components/ui';
import Logo from '@/Components/Logo';
import Credit from '@/Components/Credit';

export default function Login() {
    const { locale } = usePage().props;
    const { t } = useT();
    useDirection(locale);
    useReveal();
    const form = useForm({ email: '', password: '', remember: true });

    const submit = (e) => {
        e.preventDefault();
        form.post('/login', { onFinish: () => form.reset('password') });
    };

    const ar = locale === 'ar';
    const board = [
        { name: ar ? 'منى عادل' : 'Mona Adel', note: ar ? 'في المكتب' : 'At the front desk', status: 'available' },
        { name: ar ? 'عمر حسن' : 'Omar Hassan', note: ar ? 'اجتماع مجلس الإدارة حتى 11:00' : 'Board sync until 11:00', status: 'busy' },
        { name: ar ? 'يوسف علي' : 'Youssef Ali', note: ar ? 'إقفال الميزانية' : 'Closing the budget', status: 'dnd' },
    ];

    return (
        <>
            <Head title={t('auth.submit')} />
            <Sky />
            <div className="od-auth">
                <section className="od-auth-copy">
                    <div className="od-brand" data-reveal>
                        <Logo /> {t('app.name')}
                    </div>
                    <h1 data-reveal style={rd(1)}>
                        {ar ? <>مكتبك كله،<br />في <em>مكان واحد</em></> : <>Your whole office,<br />in <em>one place</em></>}
                    </h1>
                    <p data-reveal style={rd(2)}>{t('auth.side')}</p>
                    <div className="od-board">
                        {board.map((b, i) => (
                            <div className="od-board-row" key={b.name} data-reveal style={rd(3 + i)}>
                                <StatusLight status={b.status} />
                                <div>
                                    <strong>{b.name}</strong>
                                    <small>{t(`status.${b.status}`)}, {b.note}</small>
                                </div>
                            </div>
                        ))}
                    </div>
                </section>

                <section className="od-card od-feature od-auth-form" data-reveal style={rd(2)}>
                    <form onSubmit={submit} noValidate>
                        <span className="od-eyebrow">{t('app.name')}</span>
                        <h2 className="h3 fw-bold mb-4">{t('auth.title')}</h2>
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
                        <button type="submit" className="btn btn-primary btn-lg w-100" disabled={form.processing}>
                            {t('auth.submit')} <i className={`bi ${ar ? 'bi-arrow-left' : 'bi-arrow-right'}`} />
                        </button>
                        <div className="text-center mt-4">
                            <Link href={`/locale/${ar ? 'en' : 'ar'}`} className="btn btn-ghost btn-sm">
                                <i className="bi bi-translate" /> {ar ? 'English' : 'العربية'}
                            </Link>
                            <ThemeButton className="btn btn-ghost btn-sm" withLabel />
                        </div>
                    </form>
                    <Credit />
                </section>
            </div>
        </>
    );
}
