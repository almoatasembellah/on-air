import { useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { useCan } from '@/lib/can';
import { rd } from '@/lib/reveal';
import { PageHead, withLayout } from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import { Avatar, ConfirmDialog, Empty, Field, LevelChip } from '@/Components/ui';

function Announcements({ items }) {
    const { auth, team } = usePage().props;
    const { t, relative } = useT();
    const can = useCan();
    const canBroadcast = can('announcements.create', 'all');
    const [open, setOpen] = useState(false);
    const [toDelete, setToDelete] = useState(null);
    const form = useForm({ title: '', body: '', level: 'info', audience: canBroadcast ? 'all' : 'user', recipient_id: '' });

    const openForm = () => { form.reset(); form.clearErrors(); setOpen(true); };
    const submit = () => form.post('/announcements', { preserveScroll: true, onSuccess: () => setOpen(false) });
    const destroy = () => router.delete(`/announcements/${toDelete.id}`, { preserveScroll: true, onSuccess: () => setToDelete(null) });

    const sender = (a) => team.find((u) => u.id === a.sender_id) ?? { id: a.sender_id, name: a.sender ?? '?' };
    const audienceLabel = (a) => {
        if (a.is_broadcast) return t('ann.broadcast');
        if (a.recipient_id === auth.user.id) return t('ann.toYou');
        return a.recipient;
    };
    const { data, setData, errors, processing } = form;

    return (
        <>
            <PageHead eyebrow={t('eyebrow.ann')} title={t('ann.title')}>
                {can('announcements.create') && (
                    <button type="button" className="btn btn-primary" onClick={openForm}>
                        <i className="bi bi-megaphone" /> {t('ann.new')}
                    </button>
                )}
            </PageHead>

            <div className="d-flex flex-column gap-3" style={{ maxWidth: 900 }}>
                {items.data.length === 0 && <div className="od-card"><Empty icon="bi-megaphone">{t('ann.empty')}</Empty></div>}
                {items.data.map((a, i) => (
                    <article key={a.id} className={`od-card lift d-flex gap-3 p-4 ${a.level === 'urgent' ? 'od-feature' : ''}`} data-reveal style={rd(i + 2, 60)}>
                        <Avatar user={sender(a)} size="lg" />
                        <div className="flex-grow-1 min-w-0">
                            <div className="d-flex align-items-center gap-2 flex-wrap mb-2">
                                <strong className="fs-5" dir="auto">{a.title}</strong>
                                {a.level !== 'info' && <LevelChip value={a.level} />}
                                <span className="od-chip"><i className={`bi ${a.is_broadcast ? 'bi-people' : 'bi-person'}`} /> {audienceLabel(a)}</span>
                            </div>
                            <p className="mb-2" dir="auto" style={{ whiteSpace: 'pre-line', maxWidth: '68ch', fontSize: 16, color: 'var(--ink-2)' }}>{a.body}</p>
                            <small className="od-muted">{a.sender}, {relative(a.created_at)}</small>
                        </div>
                        {a.can_delete && (
                            <button type="button" className="btn btn-ghost btn-icon btn-sm text-danger align-self-start" onClick={() => setToDelete(a)} aria-label={t('common.delete')}>
                                <i className="bi bi-trash" />
                            </button>
                        )}
                    </article>
                ))}
            </div>

            {items.last_page > 1 && (
                <div className="od-pager">
                    {items.links.map((l, i) => (
                        <Link key={i} href={l.url ?? '#'} className={`btn btn-sm ${l.active ? 'btn-primary' : 'btn-outline'} ${!l.url ? 'disabled' : ''}`}
                            dangerouslySetInnerHTML={{ __html: l.label }} />
                    ))}
                </div>
            )}

            <Modal
                show={open}
                onClose={() => setOpen(false)}
                size="lg"
                icon="bi-megaphone"
                title={t('ann.new')}
                onSubmit={submit}
                footer={(
                    <>
                        <button type="button" className="btn btn-outline" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
                        <button type="submit" className="btn btn-primary px-4" disabled={processing}>
                            <i className="bi bi-send" /> {t('ann.send')}
                        </button>
                    </>
                )}
            >
                <Field label={t('ann.audience')}>
                    <div className="od-seg">
                        <button type="button" disabled={!canBroadcast} className={data.audience === 'all' ? 'active' : ''} onClick={() => setData('audience', 'all')}>
                            <i className="bi bi-people me-1" /> {t('ann.toAll')}
                        </button>
                        <button type="button" className={data.audience === 'user' ? 'active' : ''} onClick={() => setData('audience', 'user')}>
                            <i className="bi bi-person me-1" /> {t('ann.toUser')}
                        </button>
                    </div>
                    {!canBroadcast && <div className="form-text">{t('ann.onlyManagers')}</div>}
                </Field>
                {data.audience === 'user' && (
                    <Field label={t('ann.recipient')} error={errors.recipient_id}>
                        <select className={`form-select ${errors.recipient_id ? 'is-invalid' : ''}`} value={data.recipient_id} onChange={(e) => setData('recipient_id', e.target.value)}>
                            <option value="">{t('help.choose')}</option>
                            {team.filter((u) => u.id !== auth.user.id).map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                        </select>
                    </Field>
                )}
                <Field label={t('ann.fTitle')} error={errors.title}>
                    <input className={`form-control ${errors.title ? 'is-invalid' : ''}`} value={data.title} onChange={(e) => setData('title', e.target.value)} />
                </Field>
                <Field label={t('ann.fBody')} error={errors.body}>
                    <textarea className={`form-control ${errors.body ? 'is-invalid' : ''}`} rows={4} value={data.body} onChange={(e) => setData('body', e.target.value)} />
                </Field>
                <Field label={t('level.label')} className="mb-1">
                    <div className="od-seg">
                        {['info', 'important', 'urgent'].map((l) => (
                            <button type="button" key={l} className={data.level === l ? 'active' : ''} onClick={() => setData('level', l)}>{t(`level.${l}`)}</button>
                        ))}
                    </div>
                </Field>
            </Modal>
            <ConfirmDialog show={!!toDelete} onClose={() => setToDelete(null)} onConfirm={destroy} />
        </>
    );
}

Announcements.layout = withLayout('nav.announcements');
export default Announcements;
