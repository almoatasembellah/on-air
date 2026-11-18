import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Head, Link, router, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { flashMap } from '@/i18n/dictionary';
import { toast } from '@/lib/toast';
import { chime } from '@/lib/sound';
import { notifText } from '@/lib/notifText';
import Toasts from '@/Components/Toasts';
import StatusPicker from '@/Components/StatusPicker';
import SendHelpModal from '@/Components/SendHelpModal';
import HelpAlert from '@/Components/HelpAlert';
import NotificationsPanel from '@/Components/NotificationsPanel';
import { Avatar } from '@/Components/ui';

/** Live team list (statuses update in real time over the "office" presence channel). */
const TeamContext = createContext({ team: [], online: new Set() });
export const useTeam = () => useContext(TeamContext);

/** Keeps <html dir/lang> and the Bootstrap LTR/RTL stylesheet in sync with the language. */
function useDirection(locale) {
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

const NAV = [
    { href: '/', key: 'dashboard', icon: 'bi-sun', match: (u) => u === '/' },
    { href: '/calendar', key: 'calendar', icon: 'bi-calendar3' },
    { href: '/calls', key: 'calls', icon: 'bi-telephone' },
    { href: '/announcements', key: 'announcements', icon: 'bi-megaphone' },
    { href: '/reports', key: 'reports', icon: 'bi-file-earmark-text' },
];

export default function AppLayout({ title, children }) {
    const page = usePage();
    const { auth, team: initialTeam, unread: initialUnread, flash, locale } = page.props;
    const { t } = useT();
    useDirection(locale);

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

    useEffect(() => setTeam(initialTeam), [initialTeam]);
    useEffect(() => setUnread(initialUnread), [initialUnread]);

    // Flash messages from the server → toasts.
    useEffect(() => {
        if (flash?.success) toast({ title: t(flashMap[flash.success] ?? flash.success) });
        if (flash?.error) toast({ title: flash.error, level: 'urgent' });
    }, [flash]);

    useEffect(() => {
        const onScroll = () => setScrolled(window.scrollY > 4);
        window.addEventListener('scroll', onScroll, { passive: true });
        return () => window.removeEventListener('scroll', onScroll);
    }, []);

    useEffect(() => setNavOpen(false), [page.url]);

    // Real-time: personal notifications + office presence.
    useEffect(() => {
        if (!window.Echo) return;

        const personal = window.Echo.private(`App.Models.User.${auth.user.id}`)
            .notification((n) => {
                setUnread((c) => c + 1);
                if (n.type === 'help') {
                    setHelpAlerts((list) => [...list, { ...n, notificationId: n.id }]);
                    return;
                }
                const { heading, detail } = notifText(tRef.current, n);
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
                // Refresh the data on screen if it is affected.
                if (['meeting', 'call', 'announcement', 'task'].includes(n.type)) {
                    router.reload({ preserveScroll: true, preserveState: true, except: ['team'] });
                }
            });

        const office = window.Echo.join('office')
            .here((users) => setOnline(new Set(users.map((u) => u.id))))
            .joining((u) => setOnline((s) => new Set(s).add(u.id)))
            .leaving((u) => setOnline((s) => { const n = new Set(s); n.delete(u.id); return n; }))
            .listen('.status.changed', (e) => {
                setTeam((list) => list.map((u) => (u.id === e.user.id ? { ...u, ...e.user } : u)));
            });

        return () => {
            window.Echo.leave(`App.Models.User.${auth.user.id}`);
            window.Echo.leave('office');
        };
    }, [auth.user.id]);

    const isActive = (item) => (item.match ? item.match(page.url.split('?')[0]) : page.url.startsWith(item.href));

    const nav = [
        ...NAV,
        ...(auth.user.is_admin ? [{ href: '/users', key: 'users', icon: 'bi-people' }] : []),
        { href: '/settings', key: 'settings', icon: 'bi-gear' },
    ];

    return (
        <TeamContext.Provider value={{ team, online }}>
            <Head title={title} />
            <div className="od-shell">
                <aside className={`od-sidebar ${navOpen ? 'open' : ''}`}>
                    <Link href="/" className="od-brand">
                        <span className="od-brand-mark"><i className="bi bi-calendar2-check" /></span>
                        {t('app.name')}
                    </Link>
                    <nav className="od-nav">
                        {nav.map((item) => (
                            <Link key={item.href} href={item.href} className={isActive(item) ? 'active' : ''}>
                                <i className={`bi ${item.icon}`} /> {t(`nav.${item.key}`)}
                            </Link>
                        ))}
                    </nav>
                    <div className="od-sidebar-foot">
                        <div className="od-me">
                            <Avatar user={auth.user} showStatus />
                            <div className="flex-grow-1 min-w-0">
                                <div className="text-truncate">{auth.user.name}</div>
                                <small>{t(`role.${auth.user.role}`)}</small>
                            </div>
                            <Link href="/logout" method="post" as="button" className="btn btn-ghost btn-icon text-white-50" title={t('nav.logout')} aria-label={t('nav.logout')}>
                                <i className="bi bi-box-arrow-right" />
                            </Link>
                        </div>
                    </div>
                </aside>

                <div className="od-main">
                    <header className={`od-topbar ${scrolled ? 'scrolled' : ''}`}>
                        <button type="button" className="btn btn-ghost btn-icon d-lg-none" onClick={() => setNavOpen((o) => !o)} aria-label="Menu">
                            <i className="bi bi-list fs-5" />
                        </button>
                        <StatusPicker />
                        <div className="ms-auto d-flex align-items-center gap-2">
                            <Link
                                href={`/locale/${locale === 'ar' ? 'en' : 'ar'}`}
                                className="btn btn-ghost fw-medium"
                                preserveScroll
                            >
                                {locale === 'ar' ? 'English' : 'العربية'}
                            </Link>
                            <button type="button" className="btn btn-ghost btn-icon od-bell" onClick={() => setPanelOpen(true)} aria-label={t('notif.title')}>
                                <i className="bi bi-bell fs-5" />
                                {unread > 0 && <span className="od-badge">{unread > 99 ? '99+' : unread}</span>}
                            </button>
                            <button type="button" className="btn btn-help" onClick={() => setHelpOpen(true)}>
                                <i className="bi bi-life-preserver" /> <span className="label">{t('help.button')}</span>
                            </button>
                        </div>
                    </header>

                    <main className="od-page">{children}</main>
                </div>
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

/** Persistent layout helper: Page.layout = withLayout('nav.calendar') */
export const withLayout = (titleKey) => (page) => <LayoutTitle titleKey={titleKey}>{page}</LayoutTitle>;

function LayoutTitle({ titleKey, children }) {
    const { t } = useT();
    return <AppLayout title={t(titleKey)}>{children}</AppLayout>;
}
