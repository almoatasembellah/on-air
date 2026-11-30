import { useMemo, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { useCan } from '@/lib/can';
import { rd } from '@/lib/reveal';
import { withLayout } from '@/Layouts/AppLayout';
import { Empty, PriorityChip } from '@/Components/ui';
import TaskModal from '@/Components/TaskModal';
import TaskItem from '@/Components/TaskItem';
import CallModal from '@/Components/CallModal';
import MeetingModal from '@/Components/MeetingModal';
import MeetingCard, { groupByDay, useDayLabel } from '@/Components/MeetingCard';

/** One of the three home cards: coloured header, count, add button, list, footer link. */
function HomeCard({ tone, icon, title, count, addLabel, onAdd, footer, children, delay }) {
    return (
        <section className={`od-card od-home-card ${tone}`} data-reveal style={rd(delay)}>
            <header>
                <span className="ico"><i className={`bi ${icon}`} /></span>
                <h2>{title}</h2>
                {count > 0 && <span className="count tnum">{count}</span>}
                {onAdd && (
                    <button type="button" className="btn btn-primary btn-sm ms-auto" onClick={onAdd} aria-label={addLabel} title={addLabel}>
                        <i className="bi bi-plus-lg" /> <span className="od-add-label">{addLabel}</span>
                    </button>
                )}
            </header>
            <div className="od-home-list">{children}</div>
            {footer && <footer>{footer}</footer>}
        </section>
    );
}

/** First page: my tasks, my calls, my meetings. Details live on the "Today" tab. */
function Home({ tasks, calls, meetings }) {
    const { auth } = usePage().props;
    const { t, date, relative } = useT();
    const can = useCan();
    const dayLabel = useDayLabel();
    const [taskModal, setTaskModal] = useState({ show: false, task: null });
    const [callModal, setCallModal] = useState({ show: false, call: null });
    const [meetingModal, setMeetingModal] = useState({ show: false, meeting: null });

    const firstName = auth.user.name.split(' ')[0];
    const greeting = useMemo(() => {
        const h = new Date().getHours();
        return h < 12 ? 'greetingMorning' : h < 17 ? 'greetingAfternoon' : 'greetingEvening';
    }, []);
    const [before, after] = t(`dashboard.${greeting}`, { name: '\u0000' }).split('\u0000');

    const markCall = (c) => router.put(`/calls/${c.id}`, { status: 'done' }, { preserveScroll: true, preserveState: true });
    const openTasks = tasks?.filter((x) => !x.done) ?? [];
    const doneTasks = tasks?.filter((x) => x.done) ?? [];
    const cards = [tasks, calls, meetings].filter(Boolean).length;

    return (
        <>
            <div className="od-hero od-hero-home">
                <div>
                    <span className="od-eyebrow" data-reveal>{date(new Date(), { weekday: 'long', day: 'numeric', month: 'long' })}</span>
                    <h1 data-reveal style={rd(1)}>{before}<em>{firstName}</em>{after}</h1>
                    <p className="od-muted mb-0" data-reveal style={rd(2)}>{t('home.subtitle')}</p>
                </div>
                <Link href="/today" className="btn btn-outline" data-reveal style={rd(3)}>
                    <i className="bi bi-sun" /> {t('home.seeToday')}
                </Link>
            </div>

            <div className="od-home" style={{ '--cards': cards }}>
                {tasks && (
                    <HomeCard tone="c-amber" icon="bi-check2-square" title={t('home.myTasks')} count={openTasks.length} delay={3}
                        addLabel={t('tasks.add')} onAdd={can('tasks.create') ? () => setTaskModal({ show: true, task: null }) : null}
                        footer={can('reports.view') && <Link href="/reports" className="btn btn-ghost btn-sm">{t('nav.reports')} <i className="bi bi-arrow-right-short od-dir-arrow" /></Link>}>
                        {openTasks.length === 0 && <Empty icon="bi-check2-all">{t('home.noTasks')}</Empty>}
                        {openTasks.map((task) => <TaskItem key={task.id} task={task} onEdit={(x) => setTaskModal({ show: true, task: x })} />)}
                        {doneTasks.length > 0 && (
                            <>
                                <div className="od-home-sub"><i className="bi bi-check2-all" /> {t('dashboard.finishedToday')}</div>
                                {doneTasks.map((task) => <TaskItem key={task.id} task={task} />)}
                            </>
                        )}
                    </HomeCard>
                )}

                {calls && (
                    <HomeCard tone="c-mint" icon="bi-telephone-inbound" title={t('home.myCalls')} count={calls.length} delay={4}
                        addLabel={t('calls.log')} onAdd={can('calls.create') ? () => setCallModal({ show: true, call: null }) : null}
                        footer={<Link href="/calls" className="btn btn-ghost btn-sm">{t('home.allCalls')} <i className="bi bi-arrow-right-short od-dir-arrow" /></Link>}>
                        {calls.length === 0 && <Empty icon="bi-telephone">{t('home.noCalls')}</Empty>}
                        {calls.map((c) => (
                            <div className="od-home-call" key={c.id}>
                                <div className="who">
                                    <div className="line">
                                        <strong dir="auto">{c.caller_name}</strong>
                                        <PriorityChip value={c.priority} />
                                    </div>
                                    <div className="line">
                                        <a className="od-phone" href={`tel:${c.phone}`}>{c.phone}</a>
                                        {c.company && <span className="od-muted">{c.company}</span>}
                                    </div>
                                    {c.notes && <p dir="auto">{c.notes}</p>}
                                    <small className="od-muted">{relative(c.called_at)}{c.logger ? ` · ${t('calls.loggedBy', { name: c.logger })}` : ''}</small>
                                </div>
                                {c.can_edit && (
                                    <button type="button" className="btn btn-success-soft btn-sm" onClick={() => markCall(c)}>
                                        <i className="bi bi-check2" /> {t('calls.markDone')}
                                    </button>
                                )}
                            </div>
                        ))}
                    </HomeCard>
                )}

                {meetings && (
                    <HomeCard tone="c-sky" icon="bi-people" title={t('home.myMeetings')} count={meetings.length} delay={5}
                        addLabel={t('calendar.newMeeting')} onAdd={can('meetings.create') ? () => setMeetingModal({ show: true, meeting: null }) : null}
                        footer={<Link href="/meetings" className="btn btn-ghost btn-sm">{t('home.allMeetings')} <i className="bi bi-arrow-right-short od-dir-arrow" /></Link>}>
                        {meetings.length === 0 && <Empty icon="bi-calendar-check">{t('home.noMeetings')}</Empty>}
                        {groupByDay(meetings).map((g) => (
                            <div key={g.key} className="od-home-day">
                                <div className="od-home-sub">{dayLabel(g.date)}</div>
                                {g.items.map((m) => (
                                    <MeetingCard key={m.id} meeting={m} compact onOpen={m.can_edit ? (x) => setMeetingModal({ show: true, meeting: x }) : undefined} />
                                ))}
                            </div>
                        ))}
                    </HomeCard>
                )}
            </div>

            <TaskModal show={taskModal.show} task={taskModal.task} onClose={() => setTaskModal((m) => ({ ...m, show: false }))} />
            <CallModal show={callModal.show} call={callModal.call} onClose={() => setCallModal((m) => ({ ...m, show: false }))} />
            <MeetingModal show={meetingModal.show} meeting={meetingModal.meeting} onClose={() => setMeetingModal((m) => ({ ...m, show: false }))} />
        </>
    );
}

Home.layout = withLayout('nav.home');
export default Home;
