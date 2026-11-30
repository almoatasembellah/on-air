import { useEffect, useRef, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { useCan } from '@/lib/can';
import { PRIORITIES } from '@/lib/ui';
import { rd } from '@/lib/reveal';
import { PageHead, withLayout } from '@/Layouts/AppLayout';
import { ConfirmDialog, Empty, PriorityChip } from '@/Components/ui';
import CallModal from '@/Components/CallModal';
import { PhoneTabs } from '@/Pages/Contacts';

function Calls({ calls, filters, contact }) {
    const { team } = usePage().props;
    const { t, date, time } = useT();
    const can = useCan();
    const [modal, setModal] = useState({ show: false, call: null });
    const [toDelete, setToDelete] = useState(null);
    const [q, setQ] = useState(filters.q);
    const first = useRef(true);

    const apply = (changes) => router.get('/calls', { ...filters, ...changes }, { preserveState: true, preserveScroll: true, replace: true });

    // Debounced search.
    useEffect(() => {
        if (first.current) { first.current = false; return undefined; }
        const id = setTimeout(() => apply({ q, page: 1 }), 350);
        return () => clearTimeout(id);
    }, [q]);

    const toggle = (c) => router.put(`/calls/${c.id}`, { status: c.status === 'done' ? 'pending' : 'done' }, { preserveScroll: true, preserveState: true });
    const destroy = () => router.delete(`/calls/${toDelete.id}`, { preserveScroll: true, onSuccess: () => setToDelete(null) });

    return (
        <>
            <PhoneTabs active="calls" />
            <PageHead eyebrow={t('eyebrow.calls')} title={contact ? `${t('contacts.history')}: ${contact.name}` : t('calls.title')}
                subtitle={contact ? contact.phone : null}>
                {contact && (
                    <button type="button" className="btn btn-outline" onClick={() => apply({ contact: 0, page: 1 })}>
                        <i className="bi bi-x-lg" /> {t('common.all')}
                    </button>
                )}
                {can('calls.create') && (
                    <button type="button" className="btn btn-primary" onClick={() => setModal({ show: true, call: null })}>
                        <i className="bi bi-telephone-plus" /> {t('calls.log')}
                    </button>
                )}
            </PageHead>

            <div className="od-card od-toolbar" data-reveal style={rd(2)}>
                <div className="od-search">
                    <i className="bi bi-search" />
                    <input className="form-control" placeholder={t('calls.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('common.search')} />
                </div>
                <div className="od-seg">
                    {['all', 'pending', 'done'].map((s) => (
                        <button type="button" key={s} className={filters.status === s ? 'active' : ''} onClick={() => apply({ status: s, page: 1 })}>
                            {s === 'all' ? t('common.all') : t(`calls.${s}`)}
                        </button>
                    ))}
                </div>
                <select className="form-select" value={filters.priority} onChange={(e) => apply({ priority: e.target.value, page: 1 })} aria-label={t('priority.label')}>
                    <option value="all">{t('priority.label')}: {t('common.all')}</option>
                    {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
                </select>
                {can('calls.view', 'all') && (
                    <select className="form-select" value={filters.user} onChange={(e) => apply({ user: e.target.value, page: 1 })} aria-label={t('calls.forUser')}>
                        <option value={0}>{t('calls.forUser')} {t('common.everyone')}</option>
                        {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                )}
            </div>

            {calls.data.length === 0 ? (
                <div className="od-card"><Empty icon="bi-telephone-x">{t('calls.empty')}</Empty></div>
            ) : (
                <div className="od-grid-2">
                    {calls.data.map((c, i) => (
                        <article key={c.id} className={`od-card lift od-call ${c.status === 'done' ? 'is-done' : ''}`} data-reveal style={rd(i + 3, 50)}>
                            <div className="od-call-top">
                                <span className="ico"><i className={`bi ${c.status === 'done' ? 'bi-telephone-x' : 'bi-telephone-inbound'}`} /></span>
                                <div className="flex-grow-1 min-w-0">
                                    <div className="od-call-name">{c.caller_name}</div>
                                    <div className="d-flex align-items-center gap-2 flex-wrap mt-1">
                                        <a className="od-phone" href={`tel:${c.phone}`}>{c.phone}</a>
                                        {c.company && <span className="od-muted">{c.company}</span>}
                                    </div>
                                </div>
                                <PriorityChip value={c.priority} />
                            </div>

                            {c.notes && <p className="od-call-notes" dir="auto">{c.notes}</p>}

                            <div className="od-call-meta">
                                <span><i className="bi bi-clock" /> {date(c.called_at, { day: 'numeric', month: 'short' })}, {time(c.called_at)}</span>
                                {can('calls.view', 'all') && <span><i className="bi bi-person" /> {t('calls.forUser')} {c.for_user}</span>}
                                <span><i className="bi bi-pencil-square" /> {t('calls.loggedBy', { name: c.logger })}</span>
                            </div>

                            <div className="od-call-actions">
                                {c.can_edit && (
                                    <button type="button" className={`btn btn-sm ${c.status === 'done' ? 'btn-outline' : 'btn-success-soft'}`} onClick={() => toggle(c)}>
                                        <i className={`bi ${c.status === 'done' ? 'bi-arrow-counterclockwise' : 'bi-check2'}`} />
                                        {c.status === 'done' ? t('calls.markPending') : t('calls.markDone')}
                                    </button>
                                )}
                                {c.status === 'done' && <span className="od-chip st-available"><i className="bi bi-check2-all" /> {t('calls.done')}</span>}
                                <div className="end">
                                    {c.can_edit && (
                                        <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => setModal({ show: true, call: c })} aria-label={t('common.edit')}>
                                            <i className="bi bi-pencil" />
                                        </button>
                                    )}
                                    {c.can_delete && (
                                        <button type="button" className="btn btn-ghost btn-icon btn-sm text-danger" onClick={() => setToDelete(c)} aria-label={t('common.delete')}>
                                            <i className="bi bi-trash" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </article>
                    ))}
                </div>
            )}

            {calls.last_page > 1 && (
                <div className="od-pager">
                    {calls.links.map((l, i) => (
                        <Link key={i} href={l.url ?? '#'} preserveScroll preserveState
                            className={`btn btn-sm ${l.active ? 'btn-primary' : 'btn-outline'} ${!l.url ? 'disabled' : ''}`}
                            dangerouslySetInnerHTML={{ __html: l.label }} />
                    ))}
                </div>
            )}

            <CallModal show={modal.show} call={modal.call} onClose={() => setModal((m) => ({ ...m, show: false }))} />
            <ConfirmDialog show={!!toDelete} onClose={() => setToDelete(null)} onConfirm={destroy} />
        </>
    );
}

Calls.layout = withLayout('nav.calls');
export default Calls;
