import { useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { withLayout } from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import { Avatar, ConfirmDialog, Empty, Field, LevelChip } from '@/Components/ui';

function Announcements({ items }) {
    const { auth, team } = usePage().props;
    const { t, relative } = useT();
    const [open, setOpen] = useState(false);
    const [toDelete, setToDelete] = useState(null);
    const form = useForm({ title: '', body: '', level: 'info', audience: auth.user.can_manage ? 'all' : 'user', recipient_id: '' });

    const openForm = () => { form.reset(); form.clearErrors(); setOpen(true); };
    const submit = () => form.post('/announcements', { preserveScroll: true, onSuccess: () => setOpen(false) });
    const destroy = () => router.delete(`/announcements/${toDelete.id}`, { preserveScroll: true, onSuccess: () => setToDelete(null) });

    const sender = (a) => team.find((u) => u.id === a.sender_id) ?? { id: a.sender_id, name: a.sender ?? '?' };
    const { data, setData, errors, processing } = form;

    return (
        <>
            <div className="od-page-head">
                <h1>{t('ann.title')}</h1>
                <button type="button" className="btn btn-primary" onClick={openForm}>
                    <i className="bi bi-megaphone me-1" /> {t('ann.new')}
                </button>
            </div>

            <div className="od-card" style={{ maxWidth: 880 }}>
                {items.data.length === 0 && <Empty icon="bi-megaphone">{t('ann.empty')}</Empty>}
                {items.data.map((a) => (
                    <article key={a.id} className="d-flex gap-3 p-4 border-bottom">
                        <Avatar user={sender(a)} />
                        <div className="flex-grow-1 min-w-0">
                            <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
                                <strong>{a.title}</strong>
                                {a.level !== 'info' && <LevelChip value={a.level} />}
                                <span className="od-chip">
                                    <i className={`bi ${a.is_broadcast ? 'bi-people' : 'bi-person'}`} />
                                    {a.is_broadcast ? t('ann.broadcast') : (a.sender_id === auth.user.id ? a.recipient : t('ann.toYou'))}
                                </span>
                            </div>
                            <p className="mb-2" style={{ whiteSpace: 'pre-line', maxWidth: '70ch' }}>{a.body}</p>
                            <small className="od-muted">{a.sender}, {relative(a.created_at)}</small>
                        </div>
                        {(auth.user.is_admin || a.sender_id === auth.user.id) && (
                            <button type="button" className="btn btn-ghost btn-icon text-danger align-self-start" onClick={() => setToDelete(a)} aria-label={t('common.delete')}>
                                <i className="bi bi-trash" />
                            </button>
                        )}
                    </article>
                ))}
                {items.last_page > 1 && (
                    <div className="d-flex justify-content-center gap-1 p-3">
                        {items.links.map((l, i) => (
                            <Link key={i} href={l.url ?? '#'} className={`btn btn-sm ${l.active ? 'btn-primary' : 'btn-light'} ${!l.url ? 'disabled' : ''}`}
                                dangerouslySetInnerHTML={{ __html: l.label }} />
                        ))}
                    </div>
                )}
            </div>

            <Modal
                show={open}
                onClose={() => setOpen(false)}
                size="lg"
                icon="bi-megaphone"
                title={t('ann.new')}
                onSubmit={submit}
                footer={(
                    <>
                        <button type="button" className="btn btn-light" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
                        <button type="submit" className="btn btn-primary px-4" disabled={processing}>
                            <i className="bi bi-send me-1" /> {t('ann.send')}
                        </button>
                    </>
                )}
            >
                <Field label={t('ann.audience')}>
                    <div className="od-seg">
                        <button type="button" disabled={!auth.user.can_manage} className={data.audience === 'all' ? 'active' : ''} onClick={() => setData('audience', 'all')}>
                            <i className="bi bi-people me-1" /> {t('ann.toAll')}
                        </button>
                        <button type="button" className={data.audience === 'user' ? 'active' : ''} onClick={() => setData('audience', 'user')}>
                            <i className="bi bi-person me-1" /> {t('ann.toUser')}
                        </button>
                    </div>
                    {!auth.user.can_manage && <div className="form-text">{t('ann.onlyManagers')}</div>}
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
