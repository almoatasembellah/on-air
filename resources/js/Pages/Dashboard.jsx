import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useT } from '@/i18n';
import { prefersReducedMotion } from '@/lib/ui';
import { useTeam, withLayout } from '@/Layouts/AppLayout';
import { Avatar, Empty, LevelChip, PriorityChip, StatusDot } from '@/Components/ui';
import MeetingModal from '@/Components/MeetingModal';
import CallModal from '@/Components/CallModal';
import TaskModal from '@/Components/TaskModal';

const HOUR_PX = 56;

/** Assign overlapping events to side-by-side lanes. */
function layoutEvents(events) {
    const sorted = [...events].filter((e) => !e.allDay).sort((a, b) => new Date(a.start) - new Date(b.start));
    const lanes = [];
    return sorted.map((ev) => {
        const s = new Date(ev.start);
        let lane = lanes.findIndex((end) => end <= s);
        if (lane === -1) { lane = lanes.length; lanes.push(new Date(ev.end)); } else lanes[lane] = new Date(ev.end);
        return { ev, lane };
    }).map((x, _, all) => ({ ...x, lanes: Math.max(1, ...all.filter((o) => new Date(o.ev.start) < new Date(x.ev.end) && new Date(o.ev.end) > new Date(x.ev.start)).map((o) => o.lane + 1)) }));
}

function Timeline({ meetings, onOpen }) {
    const { t, time } = useT();
    const [now, setNow] = useState(new Date());
    useEffect(() => { const id = setInterval(() => setNow(new Date()), 60000); return () => clearInterval(id); }, []);

    const timed = meetings.filter((m) => !m.allDay);
    const first = Math.min(8, ...timed.map((m) => new Date(m.start).getHours()));
    const last = Math.max(18, ...timed.map((m) => new Date(m.end).getHours() + 1));
    const hours = Array.from({ length: last - first }, (_, i) => first + i);
    const offset = (d) => ((d.getHours() + d.getMinutes() / 60) - first) * HOUR_PX;
    const placed = layoutEvents(meetings);
    const nowVisible = now.getHours() >= first && now.getHours() < last;

    return (
        <div className="od-timeline" style={{ height: hours.length * HOUR_PX + 10 }}>
            {hours.map((h) => (
                <div className="od-tl-hour" key={h}>
                    <span className="tnum">{time(new Date(2000, 0, 1, h))}</span>
                </div>
            ))}
            <div className="od-tl-events">
                {placed.map(({ ev, lane, lanes }) => {
                    const s = new Date(ev.start); const e = new Date(ev.end);
                    const h = Math.max(30, offset(e) - offset(s) - 3);
                    return (
                        <div key={ev.id} className={`od-tl-event ${h < 50 ? 'compact' : ''} ${ev.classNames.join(' ')}`}
                            style={{ top: offset(s), height: h, width: `calc(${100 / lanes}% - 4px)`, insetInlineStart: `${(100 / lanes) * lane}%` }}
                            onClick={() => onOpen(ev)} role="button" tabIndex={0} onKeyDown={(k) => k.key === 'Enter' && onOpen(ev)}>
                            <strong>{ev.title}</strong>
                            <small className="tnum">{time(s)} – {time(e)}{ev.extendedProps.location ? `, ${ev.extendedProps.location}` : ''}</small>
                        </div>
                    );
                })}
            </div>
            {nowVisible && (
                <div className="od-tl-now" style={{ top: offset(now) + 6 }}>
                    <span>{t('dashboard.now')} {time(now)}</span>
                </div>
            )}
        </div>
    );
}

function Dashboard({ meetings, calls, tasks, announcements }) {
    const { auth } = usePage().props;
    const { t, date, relative } = useT();
    const { team, online } = useTeam();
    const scope = useRef(null);
    const [meetingModal, setMeetingModal] = useState({ show: false, meeting: null });
    const [callModal, setCallModal] = useState(false);
    const [taskModal, setTaskModal] = useState(false);

    const greeting = useMemo(() => {
        const h = new Date().getHours();
        const key = h < 12 ? 'greetingMorning' : h < 17 ? 'greetingAfternoon' : 'greetingEvening';
        return t(`dashboard.${key}`, { name: auth.user.name.split(' ')[0] });
    }, [auth.user.name, t]);

    // One orchestrated entrance: heading, then the agenda, then the side column.
    useGSAP(() => {
        if (prefersReducedMotion()) return;
        const tl = gsap.timeline({ defaults: { ease: 'power3.out', clearProps: 'opacity,transform' } });
        tl.fromTo('.od-hero > *', { opacity: 0, y: 12 }, { opacity: 1, y: 0, stagger: 0.08, duration: 0.5 })
            .fromTo('.od-dash .od-card', { opacity: 0, y: 18 }, { opacity: 1, y: 0, stagger: 0.07, duration: 0.55 }, '-=0.25')
            .fromTo('.od-tl-event', { opacity: 0, scaleY: 0.6, transformOrigin: 'top' },
                { opacity: 1, scaleY: 1, stagger: 0.05, duration: 0.4 }, '-=0.35');
    }, { scope });

    const toggleTask = (task) => router.put(`/tasks/${task.id}`, { done: !task.done }, { preserveScroll: true, preserveState: true });
    const markCall = (call) => router.put(`/calls/${call.id}`, { status: 'done' }, { preserveScroll: true, preserveState: true });

    const statusOrder = { available: 0, busy: 1, dnd: 2 };
    const people = [...team].filter((u) => u.id !== auth.user.id).sort((a, b) => statusOrder[a.status] - statusOrder[b.status]);

    return (
        <div ref={scope}>
            <div className="od-hero">
                <div>
                    <h1>{greeting}</h1>
                    <div className="date">{date(new Date(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</div>
                </div>
                <div className="d-flex gap-2">
                    <button type="button" className="btn btn-light" onClick={() => setTaskModal(true)}>
                        <i className="bi bi-check2-square me-1" /> {t('dashboard.addTask')}
                    </button>
                    <button type="button" className="btn btn-light" onClick={() => setCallModal(true)}>
                        <i className="bi bi-telephone-plus me-1" /> {t('dashboard.logCall')}
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => setMeetingModal({ show: true, meeting: null })}>
                        <i className="bi bi-calendar-plus me-1" /> {t('dashboard.newMeeting')}
                    </button>
                </div>
            </div>

            <div className="od-dash">
                <div className="od-stack">
                    <section className="od-card">
                        <div className="od-card-head">
                            <h2>{t('dashboard.agenda')}</h2>
                            <Link href="/calendar" className="btn btn-ghost btn-sm">{t('dashboard.viewAll')}</Link>
                        </div>
                        <div className="od-card-body">
                            {meetings.length === 0
                                ? <Empty icon="bi-calendar-check">{t('dashboard.noMeetings')}</Empty>
                                : <Timeline meetings={meetings} onOpen={(ev) => setMeetingModal({ show: true, meeting: ev })} />}
                        </div>
                    </section>

                    <section className="od-card">
                        <div className="od-card-head">
                            <h2>{t('dashboard.pendingCalls')}</h2>
                            <Link href="/calls?status=pending" className="btn btn-ghost btn-sm">{t('dashboard.viewAll')}</Link>
                        </div>
                        <div className="od-card-body pt-2">
                            {calls.length === 0 && <Empty icon="bi-telephone">{t('dashboard.noCalls')}</Empty>}
                            {calls.map((c) => (
                                <div className="od-call-row" key={c.id}>
                                    <div className="od-notif-icon call"><i className="bi bi-telephone-inbound" /></div>
                                    <div className="who">
                                        <div className="d-flex align-items-center gap-2 flex-wrap">
                                            <strong>{c.caller_name}</strong>
                                            {c.company && <span className="od-muted small">{c.company}</span>}
                                            <PriorityChip value={c.priority} />
                                        </div>
                                        <a className="od-phone" href={`tel:${c.phone}`}>{c.phone}</a>
                                        {c.notes && <p>{c.notes}</p>}
                                        <small className="od-muted">{relative(c.called_at)}{c.logger ? `, ${t('calls.loggedBy', { name: c.logger })}` : ''}</small>
                                    </div>
                                    <button type="button" className="btn btn-light btn-sm" onClick={() => markCall(c)}>
                                        <i className="bi bi-check2 me-1" />{t('calls.markDone')}
                                    </button>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>

                <div className="od-stack">
                    <section className="od-card">
                        <div className="od-card-head">
                            <h2>{t('status.team')}</h2>
                        </div>
                        <div className="od-card-body pt-2">
                            {people.map((u) => (
                                <div className="od-team-row" key={u.id}>
                                    <Avatar user={u} showStatus />
                                    <div className="meta">
                                        <strong className="text-truncate">{u.name}</strong>
                                        <small>{u.status_message || u.job_title}</small>
                                    </div>
                                    <span className={`od-chip st-${u.status}`}>
                                        <StatusDot status={u.status} /> {t(`status.${u.status}`)}
                                    </span>
                                    {online.has(u.id) && <i className="bi bi-wifi od-muted small" title={t('status.online')} />}
                                </div>
                            ))}
                        </div>
                    </section>

                    <section className="od-card">
                        <div className="od-card-head">
                            <h2>{t('dashboard.tasks')}</h2>
                            <button type="button" className="btn btn-ghost btn-sm" onClick={() => setTaskModal(true)}>
                                <i className="bi bi-plus-lg" /> {t('common.add')}
                            </button>
                        </div>
                        <div className="od-card-body pt-2">
                            {tasks.length === 0 && <Empty icon="bi-check2-all">{t('dashboard.noTasks')}</Empty>}
                            {tasks.map((task) => {
                                const overdue = !task.done && new Date(task.due_date) < new Date(new Date().toDateString());
                                return (
                                    <div className={`od-task ${task.done ? 'done' : ''}`} key={task.id}>
                                        <input type="checkbox" className="form-check-input" id={`task-${task.id}`} checked={task.done} onChange={() => toggleTask(task)} />
                                        <label htmlFor={`task-${task.id}`}>{task.title}</label>
                                        {overdue && <span className="od-chip pr-urgent">{t('dashboard.overdue')}</span>}
                                        {!overdue && task.priority !== 'normal' && !task.done && <PriorityChip value={task.priority} />}
                                    </div>
                                );
                            })}
                        </div>
                    </section>

                    <section className="od-card">
                        <div className="od-card-head">
                            <h2>{t('dashboard.latest')}</h2>
                            <Link href="/announcements" className="btn btn-ghost btn-sm">{t('dashboard.viewAll')}</Link>
                        </div>
                        <div className="od-card-body pt-2">
                            {announcements.length === 0 && <Empty icon="bi-megaphone">{t('dashboard.noAnnouncements')}</Empty>}
                            {announcements.map((a) => (
                                <div className="od-ann" key={a.id}>
                                    <div className="d-flex align-items-center gap-2">
                                        <strong className="flex-grow-1">{a.title}</strong>
                                        {a.level !== 'info' && <LevelChip value={a.level} />}
                                    </div>
                                    <p>{a.body}</p>
                                    <small className="od-muted">{a.sender}, {relative(a.created_at)}</small>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>
            </div>

            <MeetingModal show={meetingModal.show} meeting={meetingModal.meeting} onClose={() => setMeetingModal({ show: false, meeting: meetingModal.meeting })} />
            <CallModal show={callModal} onClose={() => setCallModal(false)} />
            <TaskModal show={taskModal} onClose={() => setTaskModal(false)} />
        </div>
    );
}

Dashboard.layout = withLayout('nav.dashboard');
export default Dashboard;
