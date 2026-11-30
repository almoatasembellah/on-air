import { useMemo, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import { useT } from '@/i18n';
import Modal from '@/Components/Modal';
import { Field } from '@/Components/ui';
import { catName } from '@/Pages/Board';

/** Same rules as BoardItem::normalize on the server (alef forms, ى, final ه = ة, spaces, case). */
const norm = (s) => (s ?? '').toLowerCase().replace(/\s+/g, ' ').trim()
    .replace(/[إأآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ه(?= |$)/g, 'ة');

/** Settings → board register categories (Super admin only): add, rename, recolor, delete (moving items). */
export default function BoardCategories({ categories, colors, subtypeGroups = [] }) {
    const { t, locale } = useT();
    const [editing, setEditing] = useState(null);       // null = closed, {} = new, category = edit
    const [toDelete, setToDelete] = useState(null);
    const [moveTo, setMoveTo] = useState('');
    const [moveError, setMoveError] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const form = useForm({ name: '', name_en: '', color: colors[0], has_subtypes: true });
    const { data, setData, errors, processing } = form;
    const [moveMatching, setMoveMatching] = useState(true);

    // Old items whose sub-type is this name ("رقابة"), or category + sub-type is ("مذكرة قيادات").
    const matches = useMemo(() => {
        const target = norm(data.name);
        if (!target) return [];
        const names = Object.fromEntries(categories.map((c) => [c.key, c.name]));
        return subtypeGroups.filter((g) => g.type !== editing?.key
            && (norm(g.subtype) === target || norm(`${names[g.type] ?? ''} ${g.subtype}`) === target));
    }, [data.name, subtypeGroups, categories, editing]);
    const matchCount = matches.reduce((a, g) => a + g.n, 0);

    const open = (c = {}) => {
        form.clearErrors();
        setData({ name: c.name ?? '', name_en: c.name_en ?? '', color: c.color ?? colors[categories.length % colors.length], has_subtypes: c.has_subtypes ?? true });
        setMoveMatching(true);
        setEditing(c);
    };
    const save = () => {
        if (!data.name.trim()) { form.setError('name', t('common.required')); return; }
        const opts = { preserveScroll: true, onSuccess: () => setEditing(null) };
        form.transform((d) => ({ ...d, move_matching: matchCount > 0 && moveMatching }));
        if (editing?.id) form.put(`/board-categories/${editing.id}`, opts);
        else form.post('/board-categories', opts);
    };
    const askDelete = (c) => { setToDelete(c); setMoveTo(''); setMoveError(null); };
    const destroy = () => {
        if (toDelete.count > 0 && !moveTo) { setMoveError(t('settings.cats.chooseMove')); return; }
        setDeleting(true);
        router.delete(`/board-categories/${toDelete.id}`, {
            data: { move_to: moveTo || null },
            preserveScroll: true,
            onSuccess: () => setToDelete(null),
            onError: (e) => setMoveError(e.move_to ?? null),
            onFinish: () => setDeleting(false),
        });
    };

    return (
        <section className="od-card od-card-body p-4" data-reveal style={{ '--rd': '240ms' }}>
            <div className="d-flex align-items-start gap-3 flex-wrap mb-3">
                <div className="flex-grow-1" style={{ minWidth: 0 }}>
                    <h2 className="h4 fw-bold mb-1"><i className="bi bi-journal-text" /> {t('settings.cats.title')}</h2>
                    <p className="od-muted mb-0">{t('settings.cats.subtitle')}</p>
                </div>
                <button type="button" className="btn btn-primary" onClick={() => open()}>
                    <i className="bi bi-plus-lg" /> {t('settings.cats.add')}
                </button>
            </div>

            <div className="od-cat-list">
                {categories.map((c) => (
                    <div key={c.id} className="od-cat-row">
                        <span className={`od-reg-type tc-${c.color}`}>{catName(c, locale)}</span>
                        <div className="name">
                            <strong dir="auto">{c.name}</strong>
                            <small><bdi>{c.name_en || '—'}</bdi> · <bdi>{t('settings.cats.items', { n: c.count })}</bdi> · <bdi>{c.has_subtypes ? t('settings.cats.withSub') : t('settings.cats.noSub')}</bdi></small>
                        </div>
                        <div className="end">
                            <button type="button" className="btn btn-ghost btn-icon btn-sm" onClick={() => open(c)} aria-label={t('common.edit')}>
                                <i className="bi bi-pencil" />
                            </button>
                            {categories.length > 1 && (
                                <button type="button" className="btn btn-ghost btn-icon btn-sm text-danger" onClick={() => askDelete(c)} aria-label={t('common.delete')}>
                                    <i className="bi bi-trash" />
                                </button>
                            )}
                        </div>
                    </div>
                ))}
            </div>

            <Modal show={!!editing} onClose={() => setEditing(null)} icon={editing?.id ? 'bi-pencil' : 'bi-tag'}
                title={editing?.id ? t('settings.cats.edit') : t('settings.cats.add')} onSubmit={save}
                footer={(
                    <>
                        <button type="button" className="btn btn-light" onClick={() => setEditing(null)}>{t('common.cancel')}</button>
                        <button type="submit" className="btn btn-primary px-4" disabled={processing}>{t('common.save')}</button>
                    </>
                )}>
                <div className="row g-3">
                    <div className="col-sm-6">
                        <Field label={t('settings.cats.name')} error={errors.name} className="">
                            <input className={`form-control ${errors.name ? 'is-invalid' : ''}`} dir="rtl" placeholder="رقابة" value={data.name}
                                onChange={(e) => { setData('name', e.target.value); if (errors.name) form.clearErrors('name'); }} />
                        </Field>
                    </div>
                    <div className="col-sm-6">
                        <Field label={t('settings.cats.nameEn')} error={errors.name_en} className="" optional>
                            <input className="form-control" dir="ltr" placeholder="Audit" value={data.name_en} onChange={(e) => setData('name_en', e.target.value)} />
                        </Field>
                    </div>
                    <div className="col-12">
                        <Field label={t('settings.cats.color')} error={errors.color} className="">
                            <div className="od-colors" role="radiogroup" aria-label={t('settings.cats.color')}>
                                {colors.map((c) => (
                                    <button key={c} type="button" role="radio" aria-checked={data.color === c} aria-label={c}
                                        className={`tc-${c} ${data.color === c ? 'active' : ''}`} onClick={() => setData('color', c)} />
                                ))}
                            </div>
                        </Field>
                        <label className="od-cat-switch">
                            <span className="form-check form-switch m-0">
                                <input type="checkbox" role="switch" className="form-check-input" checked={data.has_subtypes}
                                    onChange={(e) => setData('has_subtypes', e.target.checked)} />
                            </span>
                            <span>
                                <strong>{t('settings.cats.hasSub')}</strong>
                                <small>{t('settings.cats.hasSubHint')}</small>
                            </span>
                        </label>
                        {matchCount > 0 && (
                            <label className="od-cat-match">
                                <input type="checkbox" className="form-check-input" checked={moveMatching} onChange={(e) => setMoveMatching(e.target.checked)} />
                                <span>
                                    <strong>{t('settings.cats.moveMatching', { n: matchCount })}</strong>
                                    <small>{matches.slice(0, 4).map((g) => `${catName(categories.find((c) => c.key === g.type), locale) ?? ''} · ${g.subtype} (${g.n})`).join('، ')}</small>
                                </span>
                            </label>
                        )}
                        <div className="mt-3">
                            <span className={`od-reg-type tc-${data.color}`}>{(locale === 'en' && data.name_en) || data.name || t('settings.cats.preview')}</span>
                        </div>
                    </div>
                </div>
            </Modal>

            <Modal show={!!toDelete} onClose={() => setToDelete(null)} icon="bi-trash" tone="danger"
                title={t('settings.cats.deleteTitle', { name: toDelete ? catName(toDelete, locale) : '' })}
                subtitle={toDelete?.count ? t('settings.cats.inUse', { n: toDelete.count }) : t('settings.cats.notUsed')}
                onSubmit={destroy}
                footer={(
                    <>
                        <button type="button" className="btn btn-light" onClick={() => setToDelete(null)}>{t('common.cancel')}</button>
                        <button type="submit" className="btn btn-danger px-4" disabled={deleting}>{t('common.delete')}</button>
                    </>
                )}>
                {toDelete?.count > 0 && (
                    <Field label={t('settings.cats.moveTo')} error={moveError} className="">
                        <select className={`form-select ${moveError ? 'is-invalid' : ''}`} value={moveTo} onChange={(e) => { setMoveTo(e.target.value); setMoveError(null); }}>
                            <option value="">{t('settings.cats.choose')}</option>
                            {categories.filter((c) => c.id !== toDelete.id).map((c) => <option key={c.key} value={c.key}>{catName(c, locale)}</option>)}
                        </select>
                    </Field>
                )}
            </Modal>
        </section>
    );
}
