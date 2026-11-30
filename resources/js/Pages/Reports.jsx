import { useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useT } from '@/i18n';
import { useCan } from '@/lib/can';
import { prefersReducedMotion } from '@/lib/ui';
import { PageHead, withLayout } from '@/Layouts/AppLayout';
import { PriorityChip } from '@/Components/ui';
import TaskModal from '@/Components/TaskModal';
import TaskItem from '@/Components/TaskItem';

function Section({ title, icon, children, empty }) {
    const { t } = useT();
    return (
        <div className="mb-4">
            <h3 className="od-section-title"><i className={`bi ${icon}`} /> {title}</h3>
            {empty ? <div className="od-muted py-2">{t('report.nothing')}</div> : children}
        </div>
    );
}

function Reports({ report }) {
    const { auth, team } = usePage().props;
    const { t, date, locale } = useT();
    const can = useCan();
    const sheet = useRef(null);
    const [taskModal, setTaskModal] = useState(false);
    const [busy, setBusy] = useState(false);

    const go = (changes) => router.get('/reports', { date: report.date, user: report.user.id, ...changes }, { preserveScroll: true });

    // Stat counters roll up once when the report opens.
    useGSAP(() => {
        if (prefersReducedMotion()) return;
        gsap.utils.toArray('.od-stat b[data-value]').forEach((el) => {
            const end = Number(el.dataset.value);
            const o = { v: 0 };
            gsap.to(o, { v: end, duration: 0.9, ease: 'power2.out', onUpdate: () => { el.textContent = Math.round(o.v); } });
        });
    }, { scope: sheet, dependencies: [report.date, report.user.id] });

    const downloadPdf = async () => {
        setBusy(true);
        const { default: html2pdf } = await import('html2pdf.js');
        document.body.classList.add('od-pdf-mode');
        sheet.current.classList.add('od-pdf-light');
        try {
            await html2pdf().set({
                margin: [10, 10, 12, 10],
                filename: `daily-report-${report.user.name.replace(/\s+/g, '-')}-${report.date}.pdf`,
                image: { type: 'jpeg', quality: 0.96 },
                html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
                jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
                pagebreak: { mode: ['css', 'legacy'], avoid: ['.od-card', '.od-list-item'] },
            }).from(sheet.current).save();
        } finally {
            document.body.classList.remove('od-pdf-mode');
            sheet.current?.classList.remove('od-pdf-light');
            setBusy(false);
        }
    };

    const s = report.stats;
    const longDate = (d) => date(d, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

    const stats = [
        ['meetings', s.meetings], ['calls', s.calls], ['pending', s.calls_pending],
        ['tasks', s.tasks_done], ['open', s.tasks_open], ['help', s.help],
    ];

    return (
        <>
            <PageHead eyebrow={t('eyebrow.report')} title={t('report.title')} subtitle={t('report.subtitle', { date: longDate(report.date) })}>
                    {can('reports.view', 'all') && (
                        <div>
                            <label className="form-label small mb-1" htmlFor="rp-user">{t('report.person')}</label>
                            <select id="rp-user" className="form-select" value={report.user.id} onChange={(e) => go({ user: e.target.value })}>
                                {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                            </select>
                        </div>
                    )}
                    <div>
                        <label className="form-label small mb-1" htmlFor="rp-date">{t('report.date')}</label>
                        <input id="rp-date" type="date" className="form-control" value={report.date} onChange={(e) => e.target.value && go({ date: e.target.value })} />
                    </div>
                    {can('tasks.create') && (
                        <button type="button" className="btn btn-outline" onClick={() => setTaskModal(true)}>
                            <i className="bi bi-plus-lg" /> {t('report.addTask')}
                        </button>
                    )}
                    <button type="button" className="btn btn-primary" onClick={downloadPdf} disabled={busy}>
                        <i className="bi bi-file-earmark-arrow-down" /> {busy ? t('common.loading') : t('report.download')}
                    </button>
            </PageHead>

            <div ref={sheet} className="od-pdf-sheet" dir={locale === 'ar' ? 'rtl' : 'ltr'}>
                <div className="d-none d-print-block mb-3" />
                <div className="d-flex align-items-center justify-content-between mb-3">
                    <div>
                        <div className="fw-bold fs-4">{report.user.name}</div>
                        <small className="od-muted">{report.user.job_title} — {longDate(report.date)}</small>
                    </div>
                    <small className="od-muted">{t('app.name')}</small>
                </div>

                <div className="od-stats mb-4">
                    {stats.map(([key, value, suffix]) => (
                        <div className="od-stat" key={key}>
                            <div><b data-value={value}>{value}</b>{suffix && <b className="ms-1">{suffix}</b>}</div>
                            <span>{t(`report.${key}`)}</span>
                        </div>
                    ))}
                </div>

                <div className="od-report-cols">
                    <section className="od-card od-card-body" data-reveal>
                        <h2 className="h4 fw-bold mb-3">{longDate(report.date)}</h2>
                        <Section title={t('report.todayMeetings')} icon="bi-calendar3" empty={!report.today.meetings.length}>
                            {report.today.meetings.map((m) => (
                                <div className="od-list-item" key={m.id}>
                                    <span className="when">{m.start}</span>
                                    <div>
                                        <div className="fw-medium">{m.title}</div>
                                        <small className="od-muted">{[m.location, m.attendees.join(', ')].filter(Boolean).join(' — ')}</small>
                                    </div>
                                </div>
                            ))}
                        </Section>
                        <Section title={t('report.todayCalls')} icon="bi-telephone" empty={!report.today.calls.length}>
                            {report.today.calls.map((c) => (
                                <div className="od-list-item" key={c.id}>
                                    <span className="when">{c.time}</span>
                                    <div className="flex-grow-1">
                                        <div className="d-flex gap-2 align-items-center flex-wrap">
                                            <span className="fw-medium">{c.caller_name}</span>
                                            <span className="od-phone">{c.phone}</span>
                                            <PriorityChip value={c.priority} />
                                            {c.status === 'done' && <span className="od-chip"><i className="bi bi-check2" /> {t('calls.done')}</span>}
                                        </div>
                                        {c.notes && <small className="od-muted">{c.notes}</small>}
                                    </div>
                                </div>
                            ))}
                        </Section>
                        <Section title={t('report.tasksDone')} icon="bi-check2-all" empty={!report.today.tasks_done.length}>
                            <div className="d-flex flex-column gap-2">
                                {report.today.tasks_done.map((task) => <TaskItem key={task.id} task={task} />)}
                            </div>
                        </Section>
                        <Section title={t('report.tasksOpen')} icon="bi-hourglass-split" empty={!report.today.tasks_open.length}>
                            <div className="d-flex flex-column gap-2">
                                {report.today.tasks_open.map((task) => <TaskItem key={task.id} task={task} />)}
                            </div>
                        </Section>
                    </section>

                    <section className="od-card od-card-body od-feature" data-reveal style={{ '--rd': '120ms' }}>
                        <h2 className="h4 fw-bold mb-1">{t('report.tomorrowTitle')}</h2>
                        <p className="od-muted small mb-3">{longDate(report.tomorrow)}</p>
                        <Section title={t('report.tomorrowMeetings')} icon="bi-calendar-event" empty={!report.next.meetings.length}>
                            {report.next.meetings.map((m) => (
                                <div className="od-list-item" key={m.id}>
                                    <span className="when">{m.start}</span>
                                    <div>
                                        <div className="fw-medium">{m.title}</div>
                                        <small className="od-muted">{m.location}</small>
                                    </div>
                                </div>
                            ))}
                        </Section>
                        <Section title={t('report.tomorrowTasks')} icon="bi-list-check" empty={!report.next.tasks.length}>
                            <div className="d-flex flex-column gap-2">
                                {report.next.tasks.map((task) => <TaskItem key={task.id} task={task} />)}
                            </div>
                        </Section>
                        <Section title={t('report.carryCalls')} icon="bi-telephone-forward" empty={!report.next.calls.length}>
                            {report.next.calls.map((c) => (
                                <div className="od-list-item" key={c.id}>
                                    <span className="when">{c.date.slice(5)} {c.time}</span>
                                    <div className="d-flex gap-2 align-items-center flex-wrap">
                                        <span className="fw-medium">{c.caller_name}</span>
                                        <span className="od-phone">{c.phone}</span>
                                        <PriorityChip value={c.priority} />
                                    </div>
                                </div>
                            ))}
                        </Section>
                    </section>
                </div>
            </div>

            <TaskModal show={taskModal} onClose={() => setTaskModal(false)} defaultDate={report.tomorrow} defaultUser={report.user.id} />
        </>
    );
}

Reports.layout = withLayout('nav.reports');
export default Reports;
