import { useState } from 'react';
import { router } from '@inertiajs/react';
import { useT } from '@/i18n';

/** "in 25 min" before a meeting starts. */
function useStartLabel() {
    const { t } = useT();
    return (start) => {
        const mins = Math.round((new Date(start) - new Date()) / 60000);
        return mins > 0 && mins <= 60 ? t('meetings.inMinutes', { n: mins }) : null;
    };
}

/**
 * One meeting: big start time, title, place and people. Click to open / edit.
 * While it is running, people in it see "Meeting done": that ends it and sets everyone back to Available.
 */
export default function MeetingCard({ meeting, onOpen, compact = false, showOwner = false }) {
    const { t, time, locale } = useT();
    const startLabel = useStartLabel();
    const [busy, setBusy] = useState(false);
    const p = meeting.extendedProps;
    const soon = startLabel(meeting.start);
    const people = p.attendees.map((a) => a.name);

    const done = (e) => {
        e.stopPropagation();
        setBusy(true);
        router.post(`/meetings/${meeting.id}/done`, {}, { preserveScroll: true, preserveState: true, onFinish: () => setBusy(false) });
    };
    // Only meetings you may edit open the form; the rest are plain cards.
    const clickable = onOpen ? {
        role: 'button', tabIndex: 0, onClick: () => onOpen(meeting),
        onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(meeting); } },
    } : {};

    return (
        <div {...clickable} className={`od-meeting ev-${meeting.color} ${compact ? 'compact' : ''} ${onOpen ? 'clickable' : ''} ${meeting.ended_at ? 'ended' : ''} ${meeting.live ? 'is-live' : ''}`}>
            <span className="od-meeting-time">
                <b className="tnum">{time(meeting.start)}</b>
                {soon && <span className="od-meeting-badge">{soon}</span>}
                {meeting.live && <span className="od-meeting-badge live"><span className="od-live-dot" /> {t('meetings.started')}</span>}
                {meeting.ended_at && <span className="od-meeting-badge ended"><i className="bi bi-check2" /> {t('meetings.doneAt', { time: time(meeting.ended_at) })}</span>}
            </span>
            <span className="od-meeting-body">
                <strong dir="auto">{meeting.title}</strong>
                {p.location && <span className="od-muted"><i className="bi bi-geo-alt" /> {p.location}</span>}
                {(showOwner || people.length > 0) && (
                    <span className="od-muted od-meeting-people">
                        <i className="bi bi-people" /> {[showOwner ? p.owner?.name : null, ...people].filter(Boolean).join(locale === 'ar' ? '، ' : ', ') || t('calendar.noAttendees')}
                    </span>
                )}
                {meeting.live && meeting.can_finish && (
                    <button type="button" className="btn btn-success-soft btn-sm od-meeting-done" onClick={done} disabled={busy}>
                        <i className="bi bi-check2-circle" /> {t('meetings.done')}
                    </button>
                )}
            </span>
            {p.remind_minutes && !compact && !meeting.ended_at && <i className="bi bi-alarm od-muted" title={t('calendar.fReminder')} />}
        </div>
    );
}

/** "Today", "Tomorrow" or the full date, for grouping meetings by day. */
export function useDayLabel() {
    const { t, date } = useT();
    return (value) => {
        const d = new Date(new Date(value).toDateString());
        const today = new Date(new Date().toDateString());
        const diff = Math.round((d - today) / 86400000);
        if (diff === 0) return t('common.today');
        if (diff === 1) return t('common.tomorrow');
        return date(d, { weekday: 'long', day: 'numeric', month: 'long' });
    };
}

/** Group meetings by calendar day, keeping their order. */
export function groupByDay(meetings) {
    const groups = [];
    meetings.forEach((m) => {
        const key = new Date(m.start).toDateString();
        const last = groups[groups.length - 1];
        if (last?.key === key) last.items.push(m);
        else groups.push({ key, date: m.start, items: [m] });
    });
    return groups;
}
