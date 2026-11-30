import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { flashMap } from '@/i18n/dictionary';
import { toast } from '@/lib/toast';
import { chime, reminderBell } from '@/lib/sound';
import { notifText } from '@/lib/notifText';
import { canFor, roleLabel } from '@/lib/can';
import { useReveal } from '@/lib/reveal';
import { keepPushAlive, turnOffPush, useInstall } from '@/lib/pwa';
import Toasts from '@/Components/Toasts';
import StatusPicker from '@/Components/StatusPicker';
import SendHelpModal from '@/Components/SendHelpModal';
import HelpAlert from '@/Components/HelpAlert';
import NotificationsPanel from '@/Components/NotificationsPanel';
import { Avatar } from '@/Components/ui';
import Logo from '@/Components/Logo';
import Credit from '@/Components/Credit';
import { useTheme } from '@/lib/theme';

/** Live team list (statuses update in real time over the "office" presence channel). */
const TeamContext = createContext({ team: [], online: new Set() });
export const useTeam = () => useContext(TeamContext);

/** Keeps <html dir/lang> and the Bootstrap LTR/RTL stylesheet in sync with the language. */
export function useDirection(locale) {
    useEffect(() => {
        const rtl = locale === 'ar';
        document.documentElement.lang = locale;
        document.documentElement.dir = rtl ? 'rtl' : 'ltr';
        const link = document.getElementById('bs-css');
        if (link) {
            const href = rtl ? link.dataset.rtl : link.dataset.ltr;
            if (link.getAttribute('href') !== href) link.setAttribute('href', href);
        }
    }, [locale]);
}

/** Slowly drifting light behind every page (CSS only, no WebGL). */
export function Sky() {
    return <div className="od-sky" aria-hidden="true"><span className="b1" /><span className="b2" /><span className="b3" /></div>;
}

// tab: shown in the phone bottom bar (max 5). The rest are in the ☰ "More" sheet on phones.
const NAV = [
    { href: '/', key: 'home', icon: 'bi-house', match: (u) => u === '/', tab: true },
    { href: '/today', key: 'today', icon: 'bi-sun', tab: true },
    { href: '/meetings', key: 'meetings', icon: 'bi-people', perm: 'meetings.view', tab: true },
    { href: '/calls', key: 'calls', icon: 'bi-telephone', perm: 'calls.view', tab: true },
    { href: '/contacts', key: 'contacts', icon: 'bi-person-lines-fill', perm: 'contacts.view' },
    { href: '/board', key: 'board', icon: 'bi-journal-text', perm: 'board.view' },
    { href: '/announcements', key: 'announcements', icon: 'bi-megaphone', perm: 'announcements.view' },
    { href: '/reports', key: 'reports', icon: 'bi-file-earmark-text', perm: 'reports.view', tab: true },
];

/** Sun / moon button: switches between the Day and Night themes. */
export function ThemeButton({ className = 'btn btn-ghost btn-icon', withLabel = false }) {
    const { t } = useT();
    const [theme, toggle] = useTheme();
    const next = theme === 'light' ? t('theme.night') : t('theme.day');
    return (
        <button type="button" className={`${className} od-theme-btn`} onClick={toggle} aria-label={next} title={next}>
            <i className={`bi ${theme === 'light' ? 'bi-moon-stars' : 'bi-sun'}`} />
            {withLabel && <span>{next}</span>}
        </button>
    );
}

/** Desktop side menu: brand, every section, admin pages, then Day/Night + language at the bottom. */
function SideMenu({ nav, isActive, user }) {
    const { t, locale } = useT();
    const admin = [
        canFor(user, 'users.view') && { href: '/users', key: 'users', icon: 'bi-people' },
        canFor(user, 'roles.manage') && { href: '/roles', key: 'roles', icon: 'bi-shield-lock' },
        { href: '/settings', key: 'settings', icon: 'bi-gear' },
    ].filter(Boolean);
    const link = (item) => (
        <Link key={item.href} href={item.href} className={isActive(item) ? 'active' : ''} aria-current={isActive(item) ? 'page' : undefined}>
            <i className={`bi ${item.icon}`} /> <span>{t(`nav.${item.key}`)}</span>
        </Link>
    );
    return (
        <aside className="od-side" aria-label={t('app.name')}>
            <Link href="/" className="od-brand"><Logo size={30} /> {t('app.name')}</Link>
            <nav className="od-side-nav">{nav.map(link)}</nav>
            <div className="od-side-label">{t('nav.account')}</div>
            <nav className="od-side-nav">{admin.map(link)}</nav>
            <div className="od-side-foot">
                <ThemeButton className="btn btn-sm" withLabel />
                <Link href={`/locale/${locale === 'ar' ? 'en' : 'ar'}`} className="btn btn-sm" preserveScroll>
                    <i className="bi bi-translate" /> {locale === 'ar' ? 'EN' : 'ع'}
                </Link>
            </div>
        </aside>
    );
}

function UserMenu({ user, more = [] }) {
    const { t, locale } = useT();
    const { installed, canPrompt, ios, install } = useInstall();
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        if (!open) return undefined;
        const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
        const esc = (e) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', close);
        document.addEventListener('keydown', esc);
        return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
    }, [open]);

    return (
        <div className="od-menu" ref={ref}>
            <button type="button" className="od-menu-btn" onClick={() => setOpen((o) => !o)} aria-expanded={open} aria-label={user.name}>
                <Avatar user={user} showStatus />
            </button>
            {open && (
                <div className="od-menu-pop" role="menu">
                    <div className="who">
                        <strong>{user.name}</strong>
                        <small>{roleLabel(locale, user.role, user.role_name)}</small>
                    </div>
                    {/* Phones: sections that don't fit in the bottom bar. */}
                    {more.map((item) => (
                        <Link key={item.href} href={item.href} className="od-menu-phone" onClick={() => setOpen(false)}>
                            <i className={`bi ${item.icon}`} /> {t(`nav.${item.key}`)}
                        </Link>
                    ))}
                    <ThemeButton className="od-menu-theme" withLabel />
                    <Link href="/settings" onClick={() => setOpen(false)}><i className="bi bi-gear" /> {t('nav.settings')}</Link>
                    <Link href={`/locale/${locale === 'ar' ? 'en' : 'ar'}`} className="od-menu-lang" preserveScroll onClick={() => setOpen(false)}>
                        <i className="bi bi-translate" /> {locale === 'ar' ? 'English' : 'العربية'}
                    </Link>
                    {canFor(user, 'users.view') && (
                        <Link href="/users" onClick={() => setOpen(false)}><i className="bi bi-people" /> {t('nav.users')}</Link>
                    )}
                    {canFor(user, 'roles.manage') && (
                        <Link href="/roles" onClick={() => setOpen(false)}><i className="bi bi-shield-lock" /> {t('nav.roles')}</Link>
                    )}
                    {!installed && (canPrompt || ios) && (
                        <Link href="/settings#device" onClick={async (e) => {
                            setOpen(false);
                            if (canPrompt) { e.preventDefault(); await install(); }
                        }}><i className="bi bi-phone" /> {t('pwa.install')}</Link>
                    )}
                    <button type="button" onClick={async () => { await turnOffPush(); router.post('/logout'); }}>
                        <i className="bi bi-box-arrow-right" /> {t('nav.logout')}
                    </button>
                </div>
            )}
        </div>
    );
}

export default function AppLayout({ title, children }) {
    const page = usePage();
    const { auth, team: initialTeam, unread: initialUnread, flash, locale } = page.props;
    const { t } = useT();
    useDirection(locale);
    useReveal();

    const [team, setTeam] = useState(initialTeam);
    const [online, setOnline] = useState(new Set());
    const [unread, setUnread] = useState(initialUnread);
    const [helpOpen, setHelpOpen] = useState(false);
    const [panelOpen, setPanelOpen] = useState(false);
    const [helpAlerts, setHelpAlerts] = useState(page.props.pendingHelp ?? []);
    const [navOpen, setNavOpen] = useState(false);
    const [scrolled, setScrolled] = useState(false);
    const tRef = useRef(t);
    tRef.current = t;
    const meRef = useRef(auth.user);   // latest own status for the real-time listener (which is set up once)
    meRef.current = auth.user;

    useEffect(() => setTeam(initialTeam), [initialTeam]);
    useEffect(() => setUnread(initialUnread), [initialUnread]);

    // Flash messages from the server → toasts.
    useEffect(() => {
        if (flash?.success) toast({ title: t(flashMap[flash.success] ?? flash.success) });
        if (flash?.error) toast({ title: t(flashMap[flash.error] ?? flash.error), level: 'urgent' });
    }, [flash]);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 8);
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    useEffect(() => setNavOpen(false), [page.url]);

    // Renew this device's push subscription each time the app opens (iOS can drop it silently).
    useEffect(() => { keepPushAlive(); }, [auth.user.id]);

    // Real-time: personal notifications + office presence.
    useEffect(() => {
        if (!window.Echo) return undefined;

        window.Echo.private(`App.Models.User.${auth.user.id}`)
            .notification((n) => {
                setUnread((c) => c + 1);
                if (n.type === 'help') {
                    setHelpAlerts((list) => [...list, { ...n, notificationId: n.id }]);
                    return;
                }
                const { heading, detail } = notifText(tRef.current, n);
                if (n.type === 'reminder') {
                    toast({
                        title: heading, body: detail, level: 'important', icon: 'bi-alarm', duration: 15000,
                        onClick: () => router.visit('/meetings'),
                    });
                    reminderBell();
                    return;
                }
                if (n.type === 'help_ack') {
                    toast({ title: tRef.current('help.ackDone', { name: n.actor }), level: 'important', icon: 'bi-person-walking' });
                } else {
                    toast({
                        title: heading,
                        body: detail,
                        level: n.level === 'urgent' ? 'urgent' : n.level === 'important' ? 'important' : 'info',
                        icon: 'bi-bell-fill',
                        onClick: n.url ? () => router.visit(n.url) : undefined,
                    });
                }
                chime();
                if (['meeting', 'call', 'announcement', 'task', 'task_done', 'reminder'].includes(n.type)) {
                    router.reload({ preserveScroll: true, preserveState: true, except: ['team'] });
                }
            });

        window.Echo.join('office')
            .here((users) => setOnline(new Set(users.map((u) => u.id))))
            .joining((u) => setOnline((s) => new Set(s).add(u.id)))
            .leaving((u) => setOnline((s) => { const next = new Set(s); next.delete(u.id); return next; }))
            .listen('.status.changed', (e) => {
                setTeam((list) => list.map((u) => (u.id === e.user.id ? { ...u, ...e.user } : u)));
                // My own status was changed by a meeting starting / ending: refresh the door sign and say so.
                if (e.user.id === auth.user.id && e.user.status !== meRef.current.status) {
                    router.reload({ except: ['team'], preserveScroll: true, preserveState: true });
                    if (e.user.auto_status) {
                        toast({ title: tRef.current('status.autoBusy'), body: e.user.status_message, level: 'info', icon: 'bi-hourglass-split' });
                    } else if (e.user.status === 'available') {
                        toast({ title: tRef.current('status.autoBack'), level: 'info', icon: 'bi-check-circle' });
                    }
                }
            });

        return () => {
            window.Echo.leave(`App.Models.User.${auth.user.id}`);
            window.Echo.leave('office');
        };
    }, [auth.user.id]);

    const path = page.url.split('?')[0];
    const isActive = (item) => (item.match ? item.match(path) : path.startsWith(item.href));
    const nav = NAV.filter((item) => !item.perm || canFor(auth.user, item.perm));
    const tabs = nav.filter((item) => item.tab).slice(0, 5);
    const more = nav.filter((item) => !tabs.includes(item));

    return (
        <TeamContext.Provider value={{ team, online }}>
            <Head title={title} />
            <Sky />
            <SideMenu nav={nav} isActive={isActive} user={auth.user} />
            <div className="od-app">
                <div className="od-nav-wrap">
                    <header className={`od-nav ${scrolled ? 'scrolled' : ''}`}>
                        <Link href="/" className="od-brand">
                            <Logo /> <span className="od-brand-name">{t('app.name')}</span>
                        </Link>
                        <nav className={`od-links ${navOpen ? 'open' : ''}`}>
                            {nav.map((item) => (
                                <Link key={item.href} href={item.href} className={isActive(item) ? 'active' : ''} title={t(`nav.${item.key}`)} aria-label={t(`nav.${item.key}`)}>
                                    <i className={`bi ${item.icon}`} /> <span className="full">{t(`nav.${item.key}`)}</span><span className="short">{t(`nav.tab.${item.key}`)}</span>
                                </Link>
                            ))}
                        </nav>
                        <div className="od-nav-end">
                            <StatusPicker />
                            <ThemeButton />
                            <Link href={`/locale/${locale === 'ar' ? 'en' : 'ar'}`} className="btn btn-ghost btn-sm fw-semibold od-lang" preserveScroll>
                                {locale === 'ar' ? 'EN' : 'ع'}
                            </Link>
                            <button type="button" className="btn btn-ghost btn-icon od-bell" onClick={() => setPanelOpen(true)} aria-label={t('notif.title')}>
                                <i className="bi bi-bell fs-5" />
                                {unread > 0 && <span className="od-badge">{unread > 99 ? '99+' : unread}</span>}
                            </button>
                            <button type="button" className="btn btn-help btn-sm" onClick={() => setHelpOpen(true)}>
                                <i className="bi bi-life-preserver" /> <span className="label">{t('help.button')}</span>
                            </button>
                            <UserMenu user={auth.user} more={more} />
                        </div>
                    </header>
                </div>

                <main className="od-page">{children}<Credit /></main>

                {/* Phones and tablets: the main sections live in a bottom tab bar. */}
                <nav className="od-tabbar" aria-label={t('app.name')}>
                    {tabs.map((item) => (
                        <Link key={item.href} href={item.href} className={isActive(item) ? 'active' : ''} aria-current={isActive(item) ? 'page' : undefined}>
                            <i className={`bi ${item.icon}`} />
                            <span>{t(`nav.tab.${item.key}`)}</span>
                        </Link>
                    ))}
                </nav>
            </div>

            <SendHelpModal show={helpOpen} onClose={() => setHelpOpen(false)} team={team} />
            <NotificationsPanel show={panelOpen} onClose={() => setPanelOpen(false)} onUnreadChange={setUnread} />
            {helpAlerts[0] && (
                <HelpAlert
                    key={helpAlerts[0].notificationId}
                    alert={helpAlerts[0]}
                    onDone={() => { setHelpAlerts((l) => l.slice(1)); setUnread((c) => Math.max(0, c - 1)); }}
                />
            )}
            <Toasts />
        </TeamContext.Provider>
    );
}

/** Page header: mint eyebrow + big title + optional subtitle and actions. */
export function PageHead({ eyebrow, title, subtitle, children }) {
    return (
        <div className="od-page-head">
            <div>
                {eyebrow && <span className="od-eyebrow" data-reveal>{eyebrow}</span>}
                <h1 data-reveal style={{ '--rd': '60ms' }}>{title}</h1>
                {subtitle && <p data-reveal style={{ '--rd': '120ms' }}>{subtitle}</p>}
            </div>
            {children && <div className="d-flex gap-2 align-items-end flex-wrap" data-reveal style={{ '--rd': '180ms' }}>{children}</div>}
        </div>
    );
}

/** Persistent layout helper: Page.layout = withLayout('nav.meetings') */
export const withLayout = (titleKey) => (page) => <LayoutTitle titleKey={titleKey}>{page}</LayoutTitle>;

function LayoutTitle({ titleKey, children }) {
    const { t } = useT();
    return <AppLayout title={t(titleKey)}>{children}</AppLayout>;
}
