import { useEffect, useRef, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { rd } from '@/lib/reveal';
import { PageHead, withLayout } from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import CallModal from '@/Components/CallModal';
import { Avatar, ConfirmDialog, Empty, Field } from '@/Components/ui';

/** Calls ⇄ Contacts switch shown on top of both pages. */
export function PhoneTabs({ active }) {
    const { t } = useT();
    const { auth } = usePage().props;
    const perms = auth.user.perms;
    if (perms['calls.view'] === 'none' || perms['contacts.view'] === 'none') return null;
    return (
        <nav className="od-subnav" aria-label={t('nav.calls')}>
            <Link href="/calls" className={active === 'calls' ? 'active' : ''}><i className="bi bi-telephone" /> {t('nav.calls')}</Link>
            <Link href="/contacts" className={active === 'contacts' ? 'active' : ''}><i className="bi bi-person-lines-fill" /> {t('nav.contacts')}</Link>
        </nav>
    );
}

/** Upload an .xlsx / .csv sheet of contacts. */
function ImportModal({ show, onClose }) {
    const { t } = useT();
    const form = useForm({ file: null });
    const [missing, setMissing] = useState(false);
    const input = useRef(null);

    useEffect(() => { if (show) { form.reset(); form.clearErrors(); setMissing(false); } }, [show]);

    const submit = () => {
        if (!form.data.file) { setMissing(true); input.current?.focus(); return; }
        form.post('/contacts/import', { forceFormData: true, preserveScroll: true, onSuccess: onClose });
    };

    return (
        <Modal show={show} onClose={onClose} icon="bi-file-earmark-spreadsheet" title={t('contacts.importTitle')} subtitle={t('contacts.importHint')}
            onSubmit={submit}
            footer={(
                <>
                    <button type="button" className="btn btn-light" onClick={onClose}>{t('common.cancel')}</button>
                    <button type="submit" className="btn btn-primary px-4" disabled={form.processing}>
                        {form.processing ? t('common.loading') : t('contacts.importBtn')}
                    </button>
                </>
            )}>
            <a className="btn btn-outline mb-3" href="/contacts/template"><i className="bi bi-download" /> {t('contacts.template')}</a>
            <Field label={t('contacts.chooseFile')} error={form.errors.file || (missing ? t('contacts.noFile') : null)} className="">
                <input ref={input} type="file" accept=".xlsx,.csv" className={`form-control ${form.errors.file || missing ? 'is-invalid' : ''}`}
                    onChange={(e) => { form.setData('file', e.target.files[0] ?? null); setMissing(false); }} />
            </Field>
        </Modal>
    );
}

function Contacts({ contacts, filters, total, can }) {
    const { flash } = usePage().props;
    const { t, relative } = useT();
    const [q, setQ] = useState(filters.q);
    const [editing, setEditing] = useState(null);
    const [open, setOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [toDelete, setToDelete] = useState(null);
    const [callFor, setCallFor] = useState(null);
    const first = useRef(true);
    const form = useForm({ name: '', phone: '', company: '', notes: '' });

    useEffect(() => {
        if (first.current) { first.current = false; return undefined; }
        const id = setTimeout(() => router.get('/contacts', { q }, { preserveState: true, preserveScroll: true, replace: true }), 300);
        return () => clearTimeout(id);
    }, [q]);

    const openForm = (c = null) => {
        setEditing(c);
        form.clearErrors();
        form.setData(c ? { name: c.name, phone: c.phone, company: c.company ?? '', notes: c.notes ?? '' } : { name: '', phone: '', company: '', notes: '' });
        setOpen(true);
    };
    const submit = () => {
        const opts = { preserveScroll: true, onSuccess: () => setOpen(false) };
        if (editing) form.put(`/contacts/${editing.id}`, opts);
        else form.post('/contacts', opts);
    };
    const destroy = () => router.delete(`/contacts/${toDelete.id}`, { preserveScroll: true, onSuccess: () => setToDelete(null) });

    const result = flash?.import;
    const { data, setData, errors, processing } = form;

    return (
        <>
            <PhoneTabs active="contacts" />
            <PageHead eyebrow={t('eyebrow.contacts')} title={t('contacts.title')} subtitle={t('contacts.subtitle', { n: total })}>
                {can.import && (
                    <button type="button" className="btn btn-outline" onClick={() => setImportOpen(true)}>
                        <i className="bi bi-file-earmark-spreadsheet" /> {t('contacts.import')}
                    </button>
                )}
                {can.create && (
                    <button type="button" className="btn btn-primary" onClick={() => openForm()}>
                        <i className="bi bi-person-plus" /> {t('contacts.add')}
                    </button>
                )}
            </PageHead>

            {result && (
                <div className="od-import-result" role="status">
                    <strong><i className="bi bi-check2-circle" /> {t('contacts.imported', result)}</strong>
                    {result.skipped_count > 0 && (
                        <div className="od-muted mt-1">{t('contacts.skipped', { n: result.skipped_count, rows: result.skipped.join(', ') })}</div>
                    )}
                </div>
            )}

            <div className="od-card od-toolbar" data-reveal style={rd(2)}>
                <div className="od-search flex-grow-1">
                    <i className="bi bi-search" />
                    <input className="form-control" placeholder={t('contacts.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('common.search')} />
                </div>
            </div>

            {contacts.data.length === 0 ? (
                <div className="od-card"><Empty icon="bi-person-lines-fill">{filters.q ? t('contacts.empty') : t('contacts.emptyAll')}</Empty></div>
            ) : (
                <div className="od-grid-3">
                    {contacts.data.map((c, i) => (
                        <article key={c.id} className="od-card lift od-contact" data-reveal style={rd(i + 3, 40)}>
                            <div className="od-contact-top">
                                <Avatar user={{ id: c.id, name: c.name }} />
                                <div className="who">
                                    <strong dir="auto">{c.name}</strong>
                                    <a className="od-phone" href={`tel:${c.phone}`}>{c.phone}</a>
                                </div>
                            </div>
                            <div className="od-contact-meta">
                                {c.company && <span><i className="bi bi-building" /> {c.company}</span>}
                                {c.calls > 0 && <span><i className="bi bi-telephone" /> {t('contacts.calls', { n: c.calls })}</span>}
                                {c.last_call_at && <span><i className="bi bi-clock-history" /> {t('contacts.lastCall', { when: relative(c.last_call_at) })}</span>}
                            </div>
                            {c.notes && <p className="od-contact-notes" dir="auto">{c.notes}</p>}
                            <div className="od-contact-actions">
                                {can.call && (
                                    <button type="button" className="btn btn-success-soft btn-sm" onClick={() => setCallFor(c)}>
                                        <i className="bi bi-telephone-plus" /> {t('contacts.logCall')}
                                    </button>
                                )}
                                {c.calls > 0 && (
                                    <Link href={`/calls?contact=${c.id}`} className="btn btn-outline btn-sm"><i className="bi bi-clock-history" /> {t('contacts.history')}</Link>
                                )}
                                <div className="end">
                                    {can.edit && (
                                        <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => openForm(c)} aria-label={t('common.edit')}>
                                            <i className="bi bi-pencil" />
                                        </button>
                                    )}
                                    {can.delete && (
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

            {contacts.last_page > 1 && (
                <div className="od-pager">
                    {contacts.links.map((l, i) => (
                        <Link key={i} href={l.url ?? '#'} preserveScroll preserveState
                            className={`btn btn-sm ${l.active ? 'btn-primary' : 'btn-outline'} ${!l.url ? 'disabled' : ''}`}
                            dangerouslySetInnerHTML={{ __html: l.label }} />
                    ))}
                </div>
            )}

            <Modal show={open} onClose={() => setOpen(false)} icon={editing ? 'bi-pencil' : 'bi-person-plus'}
                title={editing ? t('contacts.edit') : t('contacts.add')} onSubmit={submit}
                footer={(
                    <>
                        <button type="button" className="btn btn-light" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
                        <button type="submit" className="btn btn-primary px-4" disabled={processing}>{t('common.save')}</button>
                    </>
                )}>
                <div className="row g-3">
                    <div className="col-md-6">
                        <Field label={t('contacts.name')} error={errors.name} className="">
                            <input className={`form-control ${errors.name ? 'is-invalid' : ''}`} value={data.name} onChange={(e) => setData('name', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-md-6">
                        <Field label={t('contacts.phone')} error={errors.phone || errors.phone_key} className="">
                            <input type="tel" dir="ltr" className={`form-control ${errors.phone || errors.phone_key ? 'is-invalid' : ''}`} value={data.phone} onChange={(e) => setData('phone', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-12">
                        <Field label={t('contacts.company')} error={errors.company} className="" optional>
                            <input className="form-control" value={data.company} onChange={(e) => setData('company', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-12">
                        <Field label={t('contacts.notes')} error={errors.notes} className="" optional>
                            <textarea className="form-control" rows={3} value={data.notes} onChange={(e) => setData('notes', e.target.value)} />
                        </Field>
                    </div>
                </div>
            </Modal>

            <ImportModal show={importOpen} onClose={() => setImportOpen(false)} />
            <CallModal show={!!callFor} contact={callFor} onClose={() => setCallFor(null)} />
            <ConfirmDialog show={!!toDelete} onClose={() => setToDelete(null)} onConfirm={destroy} />
        </>
    );
}

Contacts.layout = withLayout('nav.contacts');
export default Contacts;
