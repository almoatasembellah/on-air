import { useEffect, useRef, useState } from 'react';
import { Link, router, usePage } from '@inertiajs/react';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import { useT } from '@/i18n';
import { PRIORITIES, prefersReducedMotion } from '@/lib/ui';
import { withLayout } from '@/Layouts/AppLayout';
import { ConfirmDialog, Empty, PriorityChip } from '@/Components/ui';
import CallModal from '@/Components/CallModal';

function Calls({ calls, filters }) {
    const { auth, team } = usePage().props;
    const { t, date, time } = useT();
    const [modal, setModal] = useState({ show: false, call: null });
    const [toDelete, setToDelete] = useState(null);
    const [q, setQ] = useState(filters.q);
    const scope = useRef(null);
    const first = useRef(true);

    const apply = (changes) => router.get('/calls', { ...filters, ...changes }, { preserveState: true, preserveScroll: true, replace: true });

    // Debounced search.
    useEffect(() => {
        if (first.current) { first.current = false; return; }
        const id = setTimeout(() => apply({ q, page: 1 }), 350);
        return () => clearTimeout(id);
    }, [q]);

    useGSAP(() => {
        if (prefersReducedMotion()) return;
        gsap.fromTo('.od-table tbody tr', { opacity: 0, y: 8 },
            { opacity: 1, y: 0, stagger: 0.03, duration: 0.35, ease: 'power2.out', clearProps: 'opacity,transform' });
    }, { scope, dependencies: [calls.current_page] });

    const toggle = (c) => router.put(`/calls/${c.id}`, { status: c.status === 'done' ? 'pending' : 'done' }, { preserveScroll: true, preserveState: true });
    const destroy = () => router.delete(`/calls/${toDelete.id}`, { preserveScroll: true, onSuccess: () => setToDelete(null) });

    return (
        <div ref={scope}>
            <div className="od-page-head">
                <h1>{t('calls.title')}</h1>
                <button type="button" className="btn btn-primary" onClick={() => setModal({ show: true, call: null })}>
                    <i className="bi bi-telephone-plus me-1" /> {t('calls.log')}
                </button>
            </div>

            <div className="od-card">
                <div className="od-toolbar">
                    <div className="position-relative" style={{ minWidth: 260 }}>
                        <i className="bi bi-search position-absolute od-muted" style={{ top: 11, insetInlineStart: 12 }} />
                        <input className="form-control" style={{ paddingInlineStart: 36 }} placeholder={t('calls.searchPh')}
                            value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('common.search')} />
                    </div>
                    <div className="od-seg">
                        {['all', 'pending', 'done'].map((s) => (
                            <button type="button" key={s} className={filters.status === s ? 'active' : ''} onClick={() => apply({ status: s, page: 1 })}>
                                {s === 'all' ? t('common.all') : t(`calls.${s}`)}
                            </button>
                        ))}
                    </div>
                    <select className="form-select w-auto" value={filters.priority} onChange={(e) => apply({ priority: e.target.value, page: 1 })} aria-label={t('priority.label')}>
                        <option value="all">{t('priority.label')}: {t('common.all')}</option>
                        {PRIORITIES.map((p) => <option key={p} value={p}>{t(`priority.${p}`)}</option>)}
                    </select>
                    {auth.user.can_manage && (
                        <select className="form-select w-auto" value={filters.user} onChange={(e) => apply({ user: e.target.value, page: 1 })} aria-label={t('calls.forUser')}>
                            <option value={0}>{t('calls.forUser')}: {t('common.everyone')}</option>
                            {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                        </select>
                    )}
                </div>

                {calls.data.length === 0 ? <Empty icon="bi-telephone-x">{t('calls.empty')}</Empty> : (
                    <div className="table-responsive">
                        <table className="od-table">
                            <thead>
                                <tr>
                                    <th>{t('calls.caller')}</th>
                                    <th>{t('calls.phone')}</th>
                                    <th>{t('calls.notes')}</th>
                                    {auth.user.can_manage && <th>{t('calls.forUser')}</th>}
                                    <th>{t('priority.label')}</th>
                                    <th>{t('calls.time')}</th>
                                    <th>{t('calls.status')}</th>
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                {calls.data.map((c) => (
                                    <tr key={c.id} className={c.status === 'done' ? 'is-done' : ''}>
                                        <td>
                                            <div className="fw-semibold text-nowrap">{c.caller_name}</div>
                                            {c.company && <small className="od-muted">{c.company}</small>}
                                        </td>
                                        <td><a className="od-phone" href={`tel:${c.phone}`}>{c.phone}</a></td>
                                        <td style={{ maxWidth: 300 }}>
                                            <div className="text-truncate" dir="auto" title={c.notes}>{c.notes || <span className="od-muted">—</span>}</div>
                                            <small className="od-muted">{t('calls.loggedBy', { name: c.logger })}</small>
                                        </td>
                                        {auth.user.can_manage && <td className="text-nowrap">{c.for_user}</td>}
                                        <td><PriorityChip value={c.priority} /></td>
                                        <td className="text-nowrap tnum small">
                                            {date(c.called_at, { day: 'numeric', month: 'short' })}<br />
                                            <span className="od-muted">{time(c.called_at)}</span>
                                        </td>
                                        <td>
                                            <button type="button" className={`btn btn-sm text-nowrap ${c.status === 'done' ? 'btn-light' : 'btn-outline-success'}`} onClick={() => toggle(c)}>
                                                <i className={`bi ${c.status === 'done' ? 'bi-check2-all' : 'bi-check2'} me-1`} />
                                                {c.status === 'done' ? t('calls.done') : t('calls.markDone')}
                                            </button>
                                        </td>
                                        <td>
                                            <div className="od-row-actions">
                                                <button type="button" className="btn btn-ghost btn-icon" onClick={() => setModal({ show: true, call: c })} aria-label={t('common.edit')}>
                                                    <i className="bi bi-pencil" />
                                                </button>
                                                <button type="button" className="btn btn-ghost btn-icon text-danger" onClick={() => setToDelete(c)} aria-label={t('common.delete')}>
                                                    <i className="bi bi-trash" />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}

                {calls.last_page > 1 && (
                    <div className="d-flex justify-content-center gap-1 p-3 border-top">
                        {calls.links.map((l, i) => (
                            <Link key={i} href={l.url ?? '#'} preserveScroll preserveState
                                className={`btn btn-sm ${l.active ? 'btn-primary' : 'btn-light'} ${!l.url ? 'disabled' : ''}`}
                                dangerouslySetInnerHTML={{ __html: l.label }} />
                        ))}
                    </div>
                )}
            </div>

            <CallModal show={modal.show} call={modal.call} onClose={() => setModal((m) => ({ ...m, show: false }))} />
            <ConfirmDialog show={!!toDelete} onClose={() => setToDelete(null)} onConfirm={destroy} />
        </div>
    );
}

Calls.layout = withLayout('nav.calls');
export default Calls;
