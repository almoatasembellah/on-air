import { useEffect } from 'react';
import { useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { useCan } from '@/lib/can';
import { PRIORITIES, toLocalInput } from '@/lib/ui';
import Modal from './Modal';
import { Field } from './ui';

/** Default deadline: today at 5 pm, or tomorrow 5 pm if that has already passed. */
const defaultDeadline = (date) => {
    const d = date ? new Date(`${date}T17:00`) : new Date();
    if (!date) {
        d.setHours(17, 0, 0, 0);
        if (d < new Date()) d.setDate(d.getDate() + 1);
    }
    return toLocalInput(d);
};

/** Add or edit a task: what, purpose, deadline (date + time), level of importance, and who it's for. */
export default function TaskModal({ show, onClose, task, defaultDate, defaultUser }) {
    const { auth, team } = usePage().props;
    const { t } = useT();
    const can = useCan();
    const form = useForm({ title: '', purpose: '', due_at: defaultDeadline(), priority: 'normal', user_id: auth.user.id });

    useEffect(() => {
        if (!show) return;
        form.clearErrors();
        form.setData(task ? {
            title: task.title, purpose: task.purpose ?? '', due_at: task.due_at, priority: task.priority, user_id: task.user_id,
        } : {
            title: '', purpose: '', priority: 'normal',
            due_at: defaultDeadline(defaultDate),
            user_id: defaultUser ?? auth.user.id,
        });
    }, [show, task]);

    const submit = () => {
        const opts = { preserveScroll: true, onSuccess: onClose };
        if (task) form.put(`/tasks/${task.id}`, opts);
        else form.post('/tasks', opts);
    };
    const { data, setData, errors, processing } = form;

    return (
        <Modal
            show={show}
            onClose={onClose}
            size="lg"
            icon={task ? 'bi-pencil' : 'bi-check2-square'}
            title={task ? t('tasks.edit') : t('tasks.add')}
            subtitle={t('tasks.toReport')}
            onSubmit={submit}
            footer={(
                <>
                    <button type="button" className="btn btn-light" onClick={onClose}>{t('common.cancel')}</button>
                    <button type="submit" className="btn btn-primary px-4" disabled={processing}>
                        {processing ? t('common.saving') : task ? t('common.save') : t('common.add')}
                    </button>
                </>
            )}
        >
            <Field label={t('tasks.fTitle')} error={errors.title}>
                <input className={`form-control form-control-lg ${errors.title ? 'is-invalid' : ''}`} value={data.title}
                    placeholder={t('tasks.fTitlePh')} onChange={(e) => setData('title', e.target.value)} />
            </Field>
            <Field label={t('tasks.purpose')} error={errors.purpose} optional>
                <textarea className={`form-control ${errors.purpose ? 'is-invalid' : ''}`} rows={2} value={data.purpose} dir="auto"
                    placeholder={t('tasks.purposePh')} onChange={(e) => setData('purpose', e.target.value)} />
            </Field>
            <div className="row g-3">
                <div className="col-md-5">
                    <Field label={t('tasks.deadline')} error={errors.due_at} className="">
                        <input type="datetime-local" className={`form-control ${errors.due_at ? 'is-invalid' : ''}`} value={data.due_at}
                            onChange={(e) => setData('due_at', e.target.value)} />
                    </Field>
                </div>
                <div className="col-md-7">
                    <Field label={t('tasks.importance')} error={errors.priority} className="">
                        <div className="od-seg w-100" role="radiogroup" aria-label={t('tasks.importance')}>
                            {PRIORITIES.map((p) => (
                                <button type="button" key={p} role="radio" aria-checked={data.priority === p}
                                    className={`flex-fill imp-${p} ${data.priority === p ? 'active' : ''}`} onClick={() => setData('priority', p)}>
                                    {t(`priority.${p}`)}
                                </button>
                            ))}
                        </div>
                    </Field>
                </div>
                {can('tasks.create', 'all') && !task && (
                    <div className="col-12">
                        <Field label={t('tasks.assignTo')} className="">
                            <select className="form-select" value={data.user_id} onChange={(e) => setData('user_id', Number(e.target.value))}>
                                {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                            </select>
                        </Field>
                    </div>
                )}
            </div>
        </Modal>
    );
}
