import { useEffect, useRef, useState } from 'react';
import { Link, router, useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { rd } from '@/lib/reveal';
import { PageHead, withLayout } from '@/Layouts/AppLayout';
import Modal from '@/Components/Modal';
import { ConfirmDialog, Empty, Field } from '@/Components/ui';

const EMPTY = { type: '', subtype: '', subject: '', delivered_at: '', received_at: '', number: '', notes: '' };

/** Category name in the screen's language (the Super admin can leave the English name empty). */
export const catName = (c, locale) => (locale === 'en' && c?.name_en ? c.name_en : c?.name);

/*
 * Highlight the searched words inside a text, whatever way they were typed:
 * ا matches أ إ آ ٱ, ه matches ة, ي matches ى ئ, و matches ؤ, digits match Arabic digits,
 * and tashkeel / tatweel between letters is skipped (same rules as the server's search).
 */
const VARIANTS = { 'ا': '[اأإآٱ]', 'ه': '[هة]', 'ي': '[يىئ]', 'و': '[وؤ]' };
const DIGITS = ['0٠۰', '1١۱', '2٢۲', '3٣۳', '4٤۴', '5٥۵', '6٦۶', '7٧۷', '8٨۸', '9٩۹'];
const plainWord = (s) => s.replace(/[ً-ٰٟـ]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه')
    .replace(/[ىئ]/g, 'ي').replace(/ؤ/g, 'و').replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).toLowerCase();
const letters = (w) => [...w].map((c) => {
    if (VARIANTS[c]) return VARIANTS[c];
    if (/\d/.test(c)) return `[${DIGITS[c]}]`;
    return c.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&');
}).join('[\\u064B-\\u065F\\u0670\\u0640]*');
// "الطيار" also marks "طيار" in "للطيار" (the server drops a leading ال the same way).
const wordPattern = (w) => (w.length > 4 && w.startsWith('ال') ? `(?:${letters('ال')})?${letters(w.slice(2))}` : letters(w));

export function Highlight({ text, query }) {
    const words = [...new Set(plainWord(query ?? '').split(/\s+/).filter(Boolean))].sort((a, b) => b.length - a.length);
    if (!text || !words.length) return text ?? null;
    const re = new RegExp(`(${words.map(wordPattern).join('|')})`, 'gi');
    return String(text).split(re).map((part, i) => (i % 2 ? <mark key={i} className="od-hl">{part}</mark> : part));
}

/** 2026-01-01 → 01/01/2026 (how the office writes dates). */
const day = (d) => (d ? d.split('-').reverse().join('/') : '—');

function TypeChip({ cat, subtype, q }) {
    const { locale } = useT();
    return (
        <span className={`od-reg-type tc-${cat?.color ?? 'slate'}`}>
            {catName(cat, locale) ?? '—'}
            {subtype && <small dir="auto"> · <Highlight text={subtype} query={q} /></small>}
        </span>
    );
}

/** Upload an .xlsx sheet with the old register layout. */
function ImportModal({ show, onClose }) {
    const { t } = useT();
    const form = useForm({ file: null });
    const [missing, setMissing] = useState(false);
    const input = useRef(null);

    useEffect(() => { if (show) { form.reset(); form.clearErrors(); setMissing(false); } }, [show]);

    const submit = () => {
        if (!form.data.file) { setMissing(true); input.current?.focus(); return; }
        form.post('/board/import', { forceFormData: true, preserveScroll: true, onSuccess: onClose });
    };

    return (
        <Modal show={show} onClose={onClose} icon="bi-file-earmark-spreadsheet" title={t('board.importTitle')} subtitle={t('board.importHint')}
            onSubmit={submit}
            footer={(
                <>
                    <button type="button" className="btn btn-light" onClick={onClose}>{t('common.cancel')}</button>
                    <button type="submit" className="btn btn-primary px-4" disabled={form.processing}>
                        {form.processing ? t('common.loading') : t('board.importBtn')}
                    </button>
                </>
            )}>
            <Field label={t('board.chooseFile')} error={form.errors.file || (missing ? t('board.noFile') : null)} className="">
                <input ref={input} type="file" accept=".xlsx" className={`form-control ${form.errors.file || missing ? 'is-invalid' : ''}`}
                    onChange={(e) => { form.setData('file', e.target.files[0] ?? null); setMissing(false); }} />
            </Field>
        </Modal>
    );
}

function Board({ items, filters, total, counts, subtypes, categories, can }) {
    const { flash } = usePage().props;
    const { t, locale } = useT();
    const byKey = Object.fromEntries(categories.map((c) => [c.key, c]));
    const [q, setQ] = useState(filters.q);
    const [editing, setEditing] = useState(null);
    const [open, setOpen] = useState(false);
    const [importOpen, setImportOpen] = useState(false);
    const [toDelete, setToDelete] = useState(null);
    const first = useRef(true);
    const subjectRef = useRef(null);
    const form = useForm(EMPTY);
    const { data, setData, errors, processing } = form;

    const [searching, setSearching] = useState(false);
    const go = (next) => router.get('/board', Object.fromEntries(Object.entries({ ...filters, ...next }).filter(([, v]) => v)),
        { preserveState: true, preserveScroll: true, replace: true, only: ['items', 'filters'],
            onStart: () => setSearching(true), onFinish: () => setSearching(false) });

    useEffect(() => {
        if (first.current) { first.current = false; return undefined; }
        const id = setTimeout(() => go({ q }), 180);   // results narrow down with every letter
        return () => clearTimeout(id);
    }, [q]);

    const query = new URLSearchParams(Object.entries(filters).filter(([, v]) => v)).toString();
    const filtered = filters.q || filters.type || filters.from || filters.to;

    const openForm = (item = null) => {
        setEditing(item);
        form.clearErrors();
        setData(item ? {
            type: item.type, subtype: item.subtype ?? '', subject: item.subject, delivered_at: item.delivered_at ?? '',
            received_at: item.received_at ?? '', number: item.number ?? '', notes: item.notes ?? '',
        } : { ...EMPTY, type: categories[0]?.key ?? '', received_at: new Date().toLocaleDateString('en-CA') });
        setOpen(true);
    };
    const submit = () => {
        if (!data.subject.trim()) {
            form.setError('subject', t('common.required'));
            subjectRef.current?.focus();
            return;
        }
        const opts = { preserveScroll: true, onSuccess: () => setOpen(false) };
        if (editing) form.put(`/board/${editing.id}`, opts);
        else form.post('/board', opts);
    };
    const destroy = () => router.delete(`/board/${toDelete.id}`, { preserveScroll: true, onSuccess: () => setToDelete(null) });

    const result = flash?.import;
    const all = Object.values(counts).reduce((a, b) => a + b, 0);

    return (
        <>
            <PageHead eyebrow={t('eyebrow.board')} title={t('board.title')} subtitle={t('board.subtitle', { n: total })}>
                <a className="btn btn-outline" href={`/board/export${query ? `?${query}` : ''}`} title={t('board.exportHint')}>
                    <i className="bi bi-download" /> {t('board.export')}
                </a>
                {can.import && (
                    <button type="button" className="btn btn-outline" onClick={() => setImportOpen(true)}>
                        <i className="bi bi-file-earmark-spreadsheet" /> {t('board.import')}
                    </button>
                )}
                {can.create && (
                    <button type="button" className="btn btn-primary" onClick={() => openForm()}>
                        <i className="bi bi-plus-lg" /> {t('board.add')}
                    </button>
                )}
            </PageHead>

            {result && (
                <div className="od-import-result" role="status">
                    <strong><i className="bi bi-check2-circle" /> {t('board.imported', result)}</strong>
                    {result.skipped_count > 0 && (
                        <div className="od-muted mt-1">{t('board.skipped', { n: result.skipped_count, rows: result.skipped.join(', ') })}</div>
                    )}
                </div>
            )}

            <div className="od-card od-reg-tools" data-reveal style={rd(2)}>
                <div className="od-search">
                    <i className={searching ? 'spinner-border spinner-border-sm od-search-spin' : 'bi bi-search'} aria-hidden="true" />
                    <input className="form-control" placeholder={t('board.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} aria-label={t('common.search')} />
                </div>
                <div className="od-reg-chips" role="group" aria-label={t('board.type')}>
                    <button type="button" className={!filters.type ? 'active' : ''} onClick={() => go({ type: '' })}>
                        {t('board.all')} <span>{all}</span>
                    </button>
                    {categories.map((c) => (
                        <button key={c.key} type="button" className={`tc-${c.color} ${filters.type === c.key ? 'active' : ''}`} onClick={() => go({ type: c.key })}>
                            {catName(c, locale)} <span>{counts[c.key] ?? 0}</span>
                        </button>
                    ))}
                </div>
                <div className="od-reg-dates">
                    <label>
                        <span>{t('board.received')} · {t('board.from')}</span>
                        <input type="date" className="form-control" value={filters.from} onChange={(e) => go({ from: e.target.value })} />
                    </label>
                    <label>
                        <span>{t('board.to')}</span>
                        <input type="date" className="form-control" value={filters.to} onChange={(e) => go({ to: e.target.value })} />
                    </label>
                    {filtered && (
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setQ(''); go({ q: '', type: '', from: '', to: '' }); }}>
                            <i className="bi bi-x-lg" /> {t('board.clear')}
                        </button>
                    )}
                </div>
            </div>

            {filtered && <p className="od-muted mb-2">{t('board.results', { n: items.total })}</p>}

            {items.data.length === 0 ? (
                // Keys: the empty card and the list must be different elements, or React reuses the empty
                // card's <div> for the list and its fade-in never runs (the list stayed invisible).
                <div key="empty" className="od-card"><Empty icon="bi-journal-text">{filtered ? t('board.empty') : t('board.emptyAll')}</Empty></div>
            ) : (
                <div key="list" className="od-card od-reg" data-reveal style={rd(3)}>
                    <div className="od-reg-row head" aria-hidden="true">
                        <span>{t('board.count')}</span><span>{t('board.type')}</span><span>{t('board.subject')}</span>
                        <span>{t('board.delivered')}</span><span>{t('board.received')}</span><span>{t('board.number')}</span><span />
                    </div>
                    {items.data.map((it) => (
                        <article key={it.id} className="od-reg-row">
                            <span className="serial">{it.serial}</span>
                            <span className="type"><TypeChip cat={byKey[it.type]} subtype={it.subtype} q={filters.q} /></span>
                            <div className="subject">
                                <p dir="auto"><Highlight text={it.subject} query={filters.q} /></p>
                                {it.notes && <small dir="auto"><i className="bi bi-sticky" /> <Highlight text={it.notes} query={filters.q} /></small>}
                            </div>
                            <span className="date" data-label={t('board.delivered')}>{day(it.delivered_at)}</span>
                            <span className="date" data-label={t('board.received')}>{day(it.received_at)}</span>
                            <span className="num" data-label={t('board.number')} dir="auto">{it.number ? <Highlight text={it.number} query={filters.q} /> : '—'}</span>
                            <span className="actions">
                                {can.edit && (
                                    <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => openForm(it)} aria-label={t('common.edit')}>
                                        <i className="bi bi-pencil" />
                                    </button>
                                )}
                                {can.delete && (
                                    <button type="button" className="btn btn-ghost btn-icon btn-sm text-danger" onClick={() => setToDelete(it)} aria-label={t('common.delete')}>
                                        <i className="bi bi-trash" />
                                    </button>
                                )}
                            </span>
                        </article>
                    ))}
                </div>
            )}

            {items.last_page > 1 && (
                <div className="od-pager">
                    {items.links.map((l, i) => (
                        <Link key={i} href={l.url ?? '#'} preserveScroll preserveState
                            className={`btn btn-sm ${l.active ? 'btn-primary' : 'btn-outline'} ${!l.url ? 'disabled' : ''}`}
                            dangerouslySetInnerHTML={{ __html: l.label }} />
                    ))}
                </div>
            )}

            <Modal show={open} onClose={() => setOpen(false)} icon={editing ? 'bi-pencil' : 'bi-journal-plus'} size="lg"
                title={editing ? t('board.edit') : t('board.add')} onSubmit={submit}
                footer={(
                    <>
                        <button type="button" className="btn btn-light" onClick={() => setOpen(false)}>{t('common.cancel')}</button>
                        <button type="submit" className="btn btn-primary px-4" disabled={processing}>{t('common.save')}</button>
                    </>
                )}>
                <div className="row g-3">
                    <div className="col-12">
                        <Field label={t('board.type')} error={errors.type} className="">
                            <div className="od-seg od-reg-seg w-100" role="radiogroup" aria-label={t('board.type')}>
                                {categories.map((c) => (
                                    <button key={c.key} type="button" role="radio" aria-checked={data.type === c.key}
                                        className={`tc-${c.color} ${data.type === c.key ? 'active' : ''}`} onClick={() => setData('type', c.key)}>
                                        {catName(c, locale)}
                                    </button>
                                ))}
                            </div>
                        </Field>
                    </div>
                    {byKey[data.type]?.has_subtypes !== false && (
                    <div className="col-12">
                        <Field label={t('board.subtype')} error={errors.subtype} className="" optional>
                            <input className="form-control" list="board-subtypes" placeholder={t('board.subtypePh')} value={data.subtype}
                                onChange={(e) => setData('subtype', e.target.value)} />
                            <datalist id="board-subtypes">
                                {(subtypes?.[data.type] ?? []).map((s) => <option key={s} value={s} />)}
                            </datalist>
                        </Field>
                    </div>
                    )}
                    <div className="col-12">
                        <Field label={t('board.subject')} error={errors.subject} className="">
                            <textarea ref={subjectRef} dir="auto" rows={3} className={`form-control ${errors.subject ? 'is-invalid' : ''}`} placeholder={t('board.subjectPh')}
                                value={data.subject} onChange={(e) => { setData('subject', e.target.value); if (errors.subject) form.clearErrors('subject'); }} />
                        </Field>
                    </div>
                    <div className="col-sm-6">
                        <Field label={t('board.delivered')} error={errors.delivered_at} className="" optional>
                            <input type="date" className={`form-control ${errors.delivered_at ? 'is-invalid' : ''}`} value={data.delivered_at} onChange={(e) => setData('delivered_at', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-sm-6">
                        <Field label={t('board.received')} error={errors.received_at} className="" optional>
                            <input type="date" className={`form-control ${errors.received_at ? 'is-invalid' : ''}`} value={data.received_at} onChange={(e) => setData('received_at', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-sm-6">
                        <Field label={t('board.number')} error={errors.number} className="" optional>
                            <input className="form-control" dir="auto" placeholder={t('board.numberPh')} value={data.number} onChange={(e) => setData('number', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-sm-6">
                        <Field label={t('board.notes')} error={errors.notes} className="" optional>
                            <input className="form-control" dir="auto" value={data.notes} onChange={(e) => setData('notes', e.target.value)} />
                        </Field>
                    </div>
                </div>
            </Modal>

            {can.import && <ImportModal show={importOpen} onClose={() => setImportOpen(false)} />}
            <ConfirmDialog show={!!toDelete} onClose={() => setToDelete(null)} onConfirm={destroy} />
        </>
    );
}

Board.layout = withLayout('nav.board');
export default Board;
