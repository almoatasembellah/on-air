import { useEffect } from 'react';
import { useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { PRIORITIES, toLocalInput } from '@/lib/ui';
import Modal from './Modal';
import { Field } from './ui';

/** Log or edit a phone call: name, number, notes, priority. */
export default function CallModal({ show, onClose, call }) {
    const { auth, team } = usePage().props;
    const { t } = useT();
    const form = useForm({
        caller_name: '', phone: '', company: '', notes: '', priority: 'normal',
        for_user_id: auth.user.id, called_at: toLocalInput(new Date()),
    });

    useEffect(() => {
        if (!show) return;
        form.clearErrors();
        form.setData(call ? {
            caller_name: call.caller_name, phone: call.phone, company: call.company ?? '', notes: call.notes ?? '',
            priority: call.priority, for_user_id: call.for_user_id, called_at: call.called_at,
        } : {
            caller_name: '', phone: '', company: '', notes: '', priority: 'normal',
            for_user_id: auth.user.can_manage ? (team.find((u) => u.role === 'admin')?.id ?? auth.user.id) : auth.user.id,
            called_at: toLocalInput(new Date()),
        });
    }, [show, call]);

    const submit = () => {
        const opts = { preserveScroll: true, onSuccess: onClose };
        if (call) form.put(`/calls/${call.id}`, opts);
        else form.post('/calls', opts);
    };

    const { data, setData, errors, processing } = form;

    return (
        <Modal
            show={show}
            onClose={onClose}
            size="lg"
            icon="bi-telephone-plus"
            title={call ? t('calls.edit') : t('calls.log')}
            onSubmit={submit}
            footer={(
                <>
                    <button type="button" className="btn btn-light" onClick={onClose}>{t('common.cancel')}</button>
                    <button type="submit" className="btn btn-primary px-4" disabled={processing}>
                        {processing ? t('common.saving') : t('common.save')}
                    </button>
                </>
            )}
        >
            <div className="row g-3">
                <div className="col-md-6">
                    <Field label={t('calls.caller')} error={errors.caller_name} className="">
                        <input className={`form-control ${errors.caller_name ? 'is-invalid' : ''}`} value={data.caller_name}
                            onChange={(e) => setData('caller_name', e.target.value)} />
                    </Field>
                </div>
                <div className="col-md-6">
                    <Field label={t('calls.phone')} error={errors.phone} className="">
                        <input type="tel" dir="ltr" className={`form-control ${errors.phone ? 'is-invalid' : ''}`} value={data.phone}
                            onChange={(e) => setData('phone', e.target.value)} />
                    </Field>
                </div>
                <div className="col-md-6">
                    <Field label={t('calls.company')} error={errors.company} className="" optional>
                        <input className="form-control" value={data.company} onChange={(e) => setData('company', e.target.value)} />
                    </Field>
                </div>
                <div className="col-md-6">
                    <Field label={t('calls.time')} error={errors.called_at} className="">
                        <input type="datetime-local" className="form-control" value={data.called_at}
                            onChange={(e) => setData('called_at', e.target.value)} />
                    </Field>
                </div>
                {auth.user.can_manage && (
                    <div className="col-md-6">
                        <Field label={t('calls.forUser')} error={errors.for_user_id} className="">
                            <select className="form-select" value={data.for_user_id} onChange={(e) => setData('for_user_id', Number(e.target.value))}>
                                {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                            </select>
                        </Field>
                    </div>
                )}
                <div className={auth.user.can_manage ? 'col-md-6' : 'col-12'}>
                    <Field label={t('priority.label')} error={errors.priority} className="">
                        <div className="od-seg w-100" role="radiogroup">
                            {PRIORITIES.map((p) => (
                                <button type="button" key={p} role="radio" aria-checked={data.priority === p}
                                    className={`flex-fill ${data.priority === p ? 'active' : ''}`} onClick={() => setData('priority', p)}>
                                    {t(`priority.${p}`)}
                                </button>
                            ))}
                        </div>
                    </Field>
                </div>
                <div className="col-12">
                    <Field label={t('calls.notes')} error={errors.notes} className="" optional>
                        <textarea className="form-control" rows={3} value={data.notes} placeholder={t('calls.notesPh')}
                            onChange={(e) => setData('notes', e.target.value)} />
                    </Field>
                </div>
            </div>
        </Modal>
    );
}
