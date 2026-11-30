import { useEffect, useState } from 'react';
import { useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { useCan } from '@/lib/can';
import { MEETING_COLORS, toLocalInput } from '@/lib/ui';
import Modal from './Modal';
import { ConfirmDialog, Field, PeoplePicker } from './ui';

const blank = (ownerId, start) => {
    const s = start ? new Date(start) : (() => { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(d.getHours() + 1); return d; })();
    return {
        title: '', description: '', location: '', starts_at: toLocalInput(s),
        color: 'blue', remind_minutes: 10, owner_id: ownerId, attendees: [],
    };
};

const REMIND_OPTIONS = [5, 10, 15, 30, 60];

/**
 * Create / edit a meeting. Only a start time: nobody knows when a meeting will end.
 * `meeting` = meeting card from the server (edit) or null (create).
 */
export default function MeetingModal({ show, onClose, meeting, preset, ownerId, onSaved }) {
    const { auth, team } = usePage().props;
    const { t } = useT();
    const can = useCan();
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
                color: p.color,
                remind_minutes: p.remind_minutes ?? '',
                owner_id: p.owner?.id ?? auth.user.id,
                attendees: p.attendees.map((a) => a.id),
            });
        } else {
            form.setData(blank(ownerId || auth.user.id, preset?.start));
        }
    }, [show, meeting]);

    const done = () => { onClose(); onSaved?.(); };

    const submit = () => {
        const opts = { preserveScroll: true, onSuccess: done };
        // Empty choice = no reminder.
        form.transform((d) => ({ ...d, remind_minutes: d.remind_minutes === '' ? null : Number(d.remind_minutes) }));
        if (meeting) form.put(`/meetings/${meeting.id}`, opts);
        else form.post('/meetings', opts);
    };

    const destroy = () => form.delete(`/meetings/${meeting.id}`, {
        preserveScroll: true,
        onSuccess: () => { setConfirm(false); done(); },
    });

    const canPickOwner = can('meetings.create', 'all');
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
                    <div className="col-md-6">
                        <Field label={t('meetings.startsAt')} error={errors.starts_at} hint={t('meetings.startOnly')} className="">
                            <input type="datetime-local" className={`form-control form-control-lg ${errors.starts_at ? 'is-invalid' : ''}`} value={data.starts_at}
                                onChange={(e) => setData('starts_at', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-md-6">
                        <Field label={t('calendar.fReminder')} error={errors.remind_minutes} className="">
                            <div className="input-group input-group-lg">
                                <span className="input-group-text"><i className="bi bi-alarm" /></span>
                                <select className="form-select" value={data.remind_minutes ?? ''}
                                    onChange={(e) => setData('remind_minutes', e.target.value)}>
                                    <option value="">{t('calendar.remindNone')}</option>
                                    {REMIND_OPTIONS.map((m) => (
                                        <option key={m} value={m}>{m === 60 ? t('calendar.remindHour') : t(m <= 10 ? 'calendar.remindFew' : 'calendar.remindMin', { n: m })}</option>
                                    ))}
                                </select>
                            </div>
                        </Field>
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
