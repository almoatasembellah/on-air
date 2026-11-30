import { useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { useCan } from '@/lib/can';
import { rd } from '@/lib/reveal';
import { PageHead, withLayout } from '@/Layouts/AppLayout';
import { Empty } from '@/Components/ui';
import MeetingModal from '@/Components/MeetingModal';
import MeetingCard, { groupByDay, useDayLabel } from '@/Components/MeetingCard';

/** Meetings as cards grouped by day (no calendar). Only a start time per meeting. */
function Meetings({ meetings, filters }) {
    const { team, auth } = usePage().props;
    const { t } = useT();
    const can = useCan();
    const dayLabel = useDayLabel();
    const [modal, setModal] = useState({ show: false, meeting: null });

    const apply = (changes) => router.get('/meetings', { ...filters, ...changes }, { preserveState: true, preserveScroll: true, replace: true });
    const groups = groupByDay(meetings.data);
    const open = (m) => setModal({ show: true, meeting: m });

    return (
        <>
            <PageHead eyebrow={t('eyebrow.meetings')} title={t('meetings.title')} subtitle={t('meetings.startOnly')}>
                {can('meetings.create') && (
                    <button type="button" className="btn btn-primary" onClick={() => setModal({ show: true, meeting: null })}>
                        <i className="bi bi-calendar-plus" /> {t('calendar.newMeeting')}
                    </button>
                )}
            </PageHead>

            <div className="od-card od-toolbar" data-reveal style={rd(2)}>
                <div className="od-seg">
                    {['upcoming', 'past'].map((w) => (
                        <button type="button" key={w} className={filters.when === w ? 'active' : ''} onClick={() => apply({ when: w, page: 1 })}>
                            {t(`meetings.${w}`)}
                        </button>
                    ))}
                </div>
                {can('meetings.view', 'all') && (
                    <select className="form-select" value={filters.user} onChange={(e) => apply({ user: e.target.value, page: 1 })} aria-label={t('meetings.viewing')}>
                        <option value={0}>{t('meetings.viewing')} {t('common.everyone')}</option>
                        <option value={auth.user.id}>{t('meetings.viewing')} {t('meetings.mine')}</option>
                        {team.filter((u) => u.id !== auth.user.id).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                )}
            </div>

            {groups.length === 0 ? (
                <div className="od-card"><Empty icon="bi-calendar-check">{filters.when === 'past' ? t('meetings.emptyPast') : t('meetings.empty')}</Empty></div>
            ) : (
                <div className="od-days">
                    {groups.map((g, gi) => (
                        <section key={g.key} className="od-day" data-reveal style={rd(gi + 3, 60)}>
                            <h2 className="od-day-title">{dayLabel(g.date)} <span>{g.items.length}</span></h2>
                            <div className="od-meeting-list">
                                {g.items.map((m) => (
                                    <MeetingCard key={m.id} meeting={m} onOpen={m.can_edit ? open : undefined} showOwner={filters.user !== auth.user.id} />
                                ))}
                            </div>
                        </section>
                    ))}
                </div>
            )}

            {meetings.last_page > 1 && (
                <div className="od-pager">
                    {meetings.links.map((l, i) => (
                        <Link key={i} href={l.url ?? '#'} preserveScroll preserveState
                            className={`btn btn-sm ${l.active ? 'btn-primary' : 'btn-outline'} ${!l.url ? 'disabled' : ''}`}
                            dangerouslySetInnerHTML={{ __html: l.label }} />
                    ))}
                </div>
            )}

            <MeetingModal show={modal.show} meeting={modal.meeting} onClose={() => setModal((m) => ({ ...m, show: false }))} />
        </>
    );
}

Meetings.layout = withLayout('nav.meetings');
export default Meetings;
