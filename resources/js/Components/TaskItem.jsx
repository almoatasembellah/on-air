import { router } from '@inertiajs/react';
import { useT } from '@/i18n';
import { PriorityChip } from './ui';

/** "Today 5:00 pm", "Tomorrow 9:30 am" or "Thu 27 Nov, 3:00 pm". */
export function useWhen() {
    const { t, time, date } = useT();
    return (value) => {
        if (!value) return '';
        const d = new Date(value);
        const day = new Date(d.toDateString());
        const today = new Date(new Date().toDateString());
        const diff = Math.round((day - today) / 86400000);
        const label = diff === 0 ? t('common.today') : diff === 1 ? t('common.tomorrow') : date(d, { weekday: 'short', day: 'numeric', month: 'short' });
        return `${label} · ${time(d)}`;
    };
}

/**
 * One task: tick box, title, purpose, deadline, importance.
 * Ticking it off puts it in today's report (the server stamps the finish time).
 */
export default function TaskItem({ task, onEdit, showUser = false }) {
    const { t } = useT();
    const when = useWhen();
    const toggle = () => router.put(`/tasks/${task.id}`, { done: !task.done }, { preserveScroll: true, preserveState: true });

    return (
        <div className={`od-task-card ${task.done ? 'done' : ''} ${task.overdue ? 'overdue' : ''} imp-${task.priority}`}>
            <input type="checkbox" className="form-check-input" id={`task-${task.id}`} checked={task.done}
                onChange={toggle} disabled={!task.can_edit} aria-label={task.done ? t('tasks.reopen') : t('tasks.markDone')} />
            <div className="body">
                <label htmlFor={`task-${task.id}`} className="title" dir="auto">{task.title}</label>
                {task.purpose && <p className="purpose" dir="auto">{task.purpose}</p>}
                <div className="meta">
                    {task.done
                        ? <span className={`od-chip ${task.late ? 'pr-high' : 'st-available'}`}><i className="bi bi-check2-all" /> {t('tasks.finishedAt', { when: when(task.completed_at) })}</span>
                        : <span className={`od-chip ${task.overdue ? 'pr-urgent' : ''}`}><i className="bi bi-flag" /> {task.overdue ? `${t('tasks.overdue')} · ` : ''}{when(task.due_at)}</span>}
                    {!task.done && <PriorityChip value={task.priority} />}
                    {task.done && task.late && <span className="od-chip pr-high">{t('tasks.late')}</span>}
                    {showUser && task.user && <span className="od-muted small"><i className="bi bi-person" /> {task.user}</span>}
                    {task.creator && task.created_by !== task.user_id && <span className="od-muted small">{t('tasks.from', { name: task.creator })}</span>}
                </div>
            </div>
            {onEdit && task.can_edit && !task.done && (
                <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => onEdit(task)} aria-label={t('common.edit')}>
                    <i className="bi bi-pencil" />
                </button>
            )}
        </div>
    );
}
