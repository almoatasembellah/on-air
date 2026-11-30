import { useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { useCan } from '@/lib/can';
import { rd } from '@/lib/reveal';
import { PageHead, useTeam, withLayout } from '@/Layouts/AppLayout';
import { Avatar, Empty, LevelChip, StatusDot } from '@/Components/ui';
import MeetingModal from '@/Components/MeetingModal';
import MeetingCard from '@/Components/MeetingCard';
import TaskItem from '@/Components/TaskItem';

/**
 * "Today" tab: the office at a glance. Today's numbers, today's agenda, who is available,
 * what I finished today and the latest announcements. My own to-dos are on Home.
 */
function Today({ meetings, calls, tasks, tasksOpen, tasksOverdue, announcements }) {
    const { auth } = usePage().props;
    const { t, date, relative } = useT();
    const can = useCan();
    const { team, online } = useTeam();
    const [meetingModal, setMeetingModal] = useState({ show: false, meeting: null });

    const statusOrder = { available: 0, busy: 1, dnd: 2 };
    const people = [...team].filter((u) => u.id !== auth.user.id).sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);
    const availableNow = people.filter((u) => u.status === 'available').length;

    const glance = [
        { key: 'meetings', value: meetings.length, icon: 'bi-people', tone: 'c-sky', href: '/meetings', show: can('meetings.view') },
        { key: 'calls', value: calls?.pending ?? 0, icon: 'bi-telephone-inbound', tone: 'c-mint', href: '/calls?status=pending', show: !!calls },
        { key: 'tasks', value: tasksOpen, icon: 'bi-check2-square', tone: 'c-amber', href: '/', show: can('tasks.view'), note: tasksOverdue ? t('dashboard.overdueTasks', { n: tasksOverdue }) : null },
        { key: 'done', value: tasks.length, icon: 'bi-check2-all', tone: 'c-violet', href: '/reports', show: can('tasks.view') },
        { key: 'online', value: availableNow, icon: 'bi-broadcast', tone: 'c-rose', href: null, show: true },
    ].filter((g) => g.show);

    return (
        <>
            <PageHead eyebrow={t('eyebrow.today')} title={t('nav.today')}
                subtitle={date(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} />

            <div className="od-glance" style={{ '--n': glance.length }}>
                {glance.map((g, i) => {
                    const inner = (
                        <>
                            <span className={`ico ${g.tone}`}><i className={`bi ${g.icon}`} /></span>
                            <span>
                                <b>{g.value}</b>
                                <span>{t(`glance.${g.key}`)}</span>
                                {g.note && <small className="text-danger fw-semibold">{g.note}</small>}
                            </span>
                        </>
                    );
                    return g.href
                        ? <Link key={g.key} href={g.href} className={`od-card lift od-glance-item ${g.tone}`} data-reveal style={rd(i + 2)}>{inner}</Link>
                        : <div key={g.key} className={`od-card od-glance-item ${g.tone}`} data-reveal style={rd(i + 2)}>{inner}</div>;
                })}
            </div>

            <div className="od-dash">
                <div className="od-stack">
                    {can('meetings.view') && (
                        <section className="od-card" data-reveal style={rd(5)}>
                            <div className="od-card-head">
                                <h2><i className="bi bi-people" /> {t('dashboard.agenda')}</h2>
                                <Link href="/meetings" className="btn btn-ghost btn-sm">{t('dashboard.viewAll')}</Link>
                            </div>
                            <div className="od-card-body pt-2 od-meeting-list">
                                {meetings.length === 0
                                    ? <Empty icon="bi-calendar-check">{t('dashboard.noMeetings')}</Empty>
                                    : meetings.map((m) => (
                                        <MeetingCard key={m.id} meeting={m} onOpen={m.can_edit ? (x) => setMeetingModal({ show: true, meeting: x }) : undefined} />
                                    ))}
                            </div>
                        </section>
                    )}

                    {can('tasks.view') && (
                        <section className="od-card" data-reveal style={rd(6)}>
                            <div className="od-card-head">
                                <h2><i className="bi bi-check2-all" /> {t('dashboard.finishedToday')}</h2>
                                {can('reports.view') && <Link href="/reports" className="btn btn-ghost btn-sm">{t('nav.reports')}</Link>}
                            </div>
                            <div className="od-card-body pt-2">
                                {tasks.length === 0 && <Empty icon="bi-hourglass-split">{t('dashboard.noFinished')}</Empty>}
                                {tasks.map((task) => <TaskItem key={task.id} task={task} />)}
                            </div>
                        </section>
                    )}
                </div>

                <div className="od-stack">
                    <section className="od-card" data-reveal style={rd(6)}>
                        <div className="od-card-head"><h2><i className="bi bi-broadcast" /> {t('status.team')}</h2></div>
                        <div className="od-card-body pt-2">
                            {people.map((u) => (
                                <div className="od-team-row" key={u.id}>
                                    <Avatar user={u} showStatus />
                                    <div className="meta">
                                        <strong className="text-truncate">{u.name}</strong>
                                        <small>{u.status_message || u.job_title}</small>
                                    </div>
                                    <span className={`od-chip st-${u.status}`}><StatusDot status={u.status} /> {t(`status.${u.status}`)}</span>
                                    {online.has(u.id) && <i className="bi bi-wifi od-muted small" title={t('status.online')} />}
                                </div>
                            ))}
                        </div>
                    </section>

                    {can('announcements.view') && (
                        <section className="od-card" data-reveal style={rd(7)}>
                            <div className="od-card-head">
                                <h2><i className="bi bi-megaphone" /> {t('dashboard.latest')}</h2>
                                <Link href="/announcements" className="btn btn-ghost btn-sm">{t('dashboard.viewAll')}</Link>
                            </div>
                            <div className="od-card-body pt-2">
                                {announcements.length === 0 && <Empty icon="bi-megaphone">{t('dashboard.noAnnouncements')}</Empty>}
                                {announcements.map((a) => (
                                    <div className="od-ann" key={a.id}>
                                        <div className="d-flex align-items-center gap-2">
                                            <strong className="flex-grow-1" dir="auto">{a.title}</strong>
                                            {a.level !== 'info' && <LevelChip value={a.level} />}
                                        </div>
                                        <p dir="auto">{a.body}</p>
                                        <small className="od-muted">{a.sender}, {relative(a.created_at)}</small>
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}
                </div>
            </div>

            <MeetingModal show={meetingModal.show} meeting={meetingModal.meeting} onClose={() => setMeetingModal((m) => ({ ...m, show: false }))} />
        </>
    );
}

Today.layout = withLayout('nav.today');
export default Today;
