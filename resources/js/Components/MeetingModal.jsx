import { useEffect, useState } from 'react';
import { useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { MEETING_COLORS, toLocalInput } from '@/lib/ui';
import Modal from './Modal';
import { ConfirmDialog, Field, PeoplePicker } from './ui';

const blank = (ownerId, start) => {
    const s = start ? new Date(start) : (() => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); return d; })();
    const e = new Date(s.getTime() + 60 * 60 * 1000);
    return {
        title: '', description: '', location: '', starts_at: toLocalInput(s), ends_at: toLocalInput(e),
        all_day: false, color: 'blue', owner_id: ownerId, attendees: [],
    };
};

/**
 * Create / edit a meeting.
 * `meeting` = FullCalendar-style event object (edit) or null (create).
 * `preset` = { start, end, allDay } from a calendar selection.
 */
export default function MeetingModal({ show, onClose, meeting, preset, ownerId, onSaved }) {
    const { auth, team } = usePage().props;
    const { t } = useT();
    const [confirm, setConfirm] = useState(false);
    const form = useForm(blank(ownerId ?? auth.user.id));

    useEffect(() => {
        if (!show) return;
        form.clearErrors();
        if (meeting) {
            const p = meeting.extendedProps;
            form.setData({
                title: meeting.title,
                description: p.description ?? '',
                location: p.location ?? '',
                starts_at: toLocalInput(meeting.start),
                ends_at: toLocalInput(meeting.end ?? meeting.start),
                all_day: !!meeting.allDay,
                color: p.color,
                owner_id: p.owner?.id ?? auth.user.id,
                attendees: p.attendees.map((a) => a.id),
            });
        } else {
            const d = blank(ownerId || auth.user.id, preset?.start);
            if (preset?.end) d.ends_at = toLocalInput(preset.end);
            if (preset?.allDay) d.all_day = true;
            form.setData(d);
        }
    }, [show, meeting]);

    const done = () => { onClose(); onSaved?.(); };

    const submit = () => {
        const opts = { preserveScroll: true, onSuccess: done };
        if (meeting) form.put(`/meetings/${meeting.id}`, opts);
        else form.post('/meetings', opts);
    };

    const destroy = () => form.delete(`/meetings/${meeting.id}`, {
        preserveScroll: true,
        onSuccess: () => { setConfirm(false); done(); },
    });

    const canPickOwner = auth.user.can_manage;
    const { data, setData, errors, processing } = form;

    return (
        <>
            <Modal
                show={show && !confirm}
                onClose={onClose}
                size="lg"
                icon={meeting ? 'bi-pencil' : 'bi-calendar-plus'}
                title={meeting ? t('calendar.editMeeting') : t('calendar.newMeeting')}
                onSubmit={submit}
                footer={(
                    <>
                        {meeting && (
                            <button type="button" className="btn btn-ghost text-danger start" onClick={() => setConfirm(true)}>
                                <i className="bi bi-trash me-1" /> {t('common.delete')}
                            </button>
                        )}
                        <button type="button" className="btn btn-light" onClick={onClose}>{t('common.cancel')}</button>
                        <button type="submit" className="btn btn-primary px-4" disabled={processing}>
                            {processing ? t('common.saving') : t('common.save')}
                        </button>
                    </>
                )}
            >
                <Field label={t('calendar.fTitle')} error={errors.title}>
                    <input className={`form-control form-control-lg ${errors.title ? 'is-invalid' : ''}`} value={data.title}
                        placeholder={t('calendar.fTitlePh')} onChange={(e) => setData('title', e.target.value)} required />
                </Field>

                <div className="row g-3 mb-3">
                    <div className="col-md-5">
                        <Field label={t('calendar.fStart')} error={errors.starts_at} className="">
                            <input type="datetime-local" className={`form-control ${errors.starts_at ? 'is-invalid' : ''}`} value={data.starts_at}
                                onChange={(e) => {
                                    const s = new Date(e.target.value);
                                    const dur = new Date(data.ends_at) - new Date(data.starts_at);
                                    setData((d) => ({ ...d, starts_at: e.target.value, ends_at: toLocalInput(s.getTime() + (dur > 0 ? dur : 3600000)) }));
                                }} />
                        </Field>
                    </div>
                    <div className="col-md-5">
                        <Field label={t('calendar.fEnd')} error={errors.ends_at} className="">
                            <input type="datetime-local" className={`form-control ${errors.ends_at ? 'is-invalid' : ''}`} value={data.ends_at}
                                onChange={(e) => setData('ends_at', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-md-2 d-flex align-items-end">
                        <div className="form-check form-switch mb-2">
                            <input className="form-check-input" type="checkbox" id="allDay" checked={data.all_day}
                                onChange={(e) => setData('all_day', e.target.checked)} />
                            <label className="form-check-label small" htmlFor="allDay">{t('calendar.fAllDay')}</label>
                        </div>
                    </div>
                </div>

                <div className="row g-3 mb-3">
                    {canPickOwner && (
                        <div className="col-md-6">
                            <Field label={t('calendar.fOwner')} error={errors.owner_id} className="">
                                <select className="form-select" value={data.owner_id ?? ''} onChange={(e) => setData('owner_id', Number(e.target.value))}>
                                    {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                                </select>
                            </Field>
                        </div>
                    )}
                    <div className={canPickOwner ? 'col-md-6' : 'col-12'}>
                        <Field label={t('calendar.fLocation')} error={errors.location} className="" optional>
                            <input className="form-control" value={data.location} placeholder={t('calendar.fLocationPh')}
                                onChange={(e) => setData('location', e.target.value)} />
                        </Field>
                    </div>
                </div>

                <Field label={t('calendar.fAttendees')} error={errors.attendees} optional>
                    <PeoplePicker team={team} value={data.attendees} exclude={[data.owner_id]} onChange={(v) => setData('attendees', v)} />
                </Field>

                <Field label={t('calendar.fNotes')} error={errors.description} optional>
                    <textarea className="form-control" rows={3} value={data.description}
                        onChange={(e) => setData('description', e.target.value)} />
                </Field>

                <Field label={t('calendar.fColor')} className="mb-1">
                    <div className="d-flex gap-2">
                        {MEETING_COLORS.map((c) => (
                            <button type="button" key={c} className={`od-color ev-${c} ${data.color === c ? 'selected' : ''}`}
                                onClick={() => setData('color', c)} aria-label={t(`colors.${c}`)} aria-pressed={data.color === c} />
                        ))}
                    </div>
                </Field>
            </Modal>
            <ConfirmDialog show={confirm} onClose={() => setConfirm(false)} onConfirm={destroy} processing={processing} />
        </>
    );
}
