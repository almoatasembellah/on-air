import { useEffect } from 'react';
import { useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { PRIORITIES, toDateInput } from '@/lib/ui';
import Modal from './Modal';
import { Field } from './ui';

export default function TaskModal({ show, onClose, defaultDate, defaultUser }) {
    const { auth, team } = usePage().props;
    const { t } = useT();
    const form = useForm({ title: '', due_date: toDateInput(new Date()), priority: 'normal', user_id: auth.user.id });

    useEffect(() => {
        if (show) {
            form.clearErrors();
            form.setData({
                title: '', priority: 'normal',
                due_date: defaultDate ?? toDateInput(new Date()),
                user_id: defaultUser ?? auth.user.id,
            });
        }
    }, [show]);

    const submit = () => form.post('/tasks', { preserveScroll: true, onSuccess: onClose });
    const { data, setData, errors, processing } = form;

    return (
        <Modal
            show={show}
            onClose={onClose}
            icon="bi-check2-square"
            title={t('report.addTask')}
            onSubmit={submit}
            footer={(
                <>
                    <button type="button" className="btn btn-light" onClick={onClose}>{t('common.cancel')}</button>
                    <button type="submit" className="btn btn-primary px-4" disabled={processing}>{t('common.add')}</button>
                </>
            )}
        >
            <Field label={t('report.taskTitle')} error={errors.title}>
                <input className={`form-control ${errors.title ? 'is-invalid' : ''}`} value={data.title} placeholder={t('report.taskPh')}
                    onChange={(e) => setData('title', e.target.value)} />
            </Field>
            <div className="row g-3">
                <div className="col-6">
                    <Field label={t('report.dueDate')} error={errors.due_date} className="">
                        <input type="date" className="form-control" value={data.due_date} onChange={(e) => setData('due_date', e.target.value)} />
                    </Field>
                </div>
                <div className="col-6">
                    <Field label={t('priority.label')} className="">
                        <select className="form-select" value={data.priority} onChange={(e) => setData('priority', e.target.value)}>
                            {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
                        </select>
                    </Field>
                </div>
                {auth.user.can_manage && (
                    <div className="col-12">
                        <Field label={t('report.assignTo')} className="">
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
