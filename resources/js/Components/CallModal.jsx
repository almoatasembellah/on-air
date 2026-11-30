import { useEffect, useRef, useState } from 'react';
import { useForm, usePage } from '@inertiajs/react';
import { useT } from '@/i18n';
import { useCan } from '@/lib/can';
import { PRIORITIES, toLocalInput } from '@/lib/ui';
import Modal from './Modal';
import { Field } from './ui';

/**
 * Suggestions from the shared phone directory while typing a name or a number.
 * Returns [items, clear]. Only asks the server after a short pause.
 */
function useContactLookup(query, enabled) {
    const [items, setItems] = useState([]);
    useEffect(() => {
        const q = query.trim();
        const digits = q.replace(/\D/g, '');
        if (!enabled || (q.length < 2 && digits.length < 3)) { setItems([]); return undefined; }
        const id = setTimeout(() => {
            window.axios.get('/contacts/lookup', { params: { q } })
                .then((r) => setItems(r.data))
                .catch(() => setItems([]));
        }, 250);
        return () => clearTimeout(id);
    }, [query, enabled]);
    return [items, () => setItems([])];
}

/** Log or edit a phone call: name, number, notes, priority. Numbers are saved to Contacts automatically. */
export default function CallModal({ show, onClose, call, contact }) {
    const { auth, team } = usePage().props;
    const { t } = useT();
    const can = useCan();
    const forOthers = can('calls.create', 'all');
    const lookupOn = can('contacts.view') && !call;
    const form = useForm({
        caller_name: '', phone: '', company: '', notes: '', priority: 'normal',
        for_user_id: auth.user.id, called_at: toLocalInput(new Date()),
    });
    const [focus, setFocus] = useState(null);       // which field shows suggestions: 'name' | 'phone'
    const [filled, setFilled] = useState(false);
    const blurTimer = useRef(null);

    useEffect(() => {
        if (!show) return;
        form.clearErrors();
        setFilled(false);
        form.setData(call ? {
            caller_name: call.caller_name, phone: call.phone, company: call.company ?? '', notes: call.notes ?? '',
            priority: call.priority, for_user_id: call.for_user_id, called_at: call.called_at,
        } : {
            caller_name: contact?.name ?? '', phone: contact?.phone ?? '', company: contact?.company ?? '', notes: '', priority: 'normal',
            for_user_id: forOthers ? (team.find((u) => u.role === 'admin')?.id ?? auth.user.id) : auth.user.id,
            called_at: toLocalInput(new Date()),
        });
    }, [show, call, contact]);

    const { data, setData, errors, processing } = form;
    const [suggestions, clearSuggestions] = useContactLookup(focus === 'name' ? data.caller_name : focus === 'phone' ? data.phone : '', lookupOn && show && !!focus);

    const pick = (c) => {
        setData((d) => ({ ...d, caller_name: c.name, phone: c.phone, company: c.company ?? d.company }));
        setFilled(true);
        setFocus(null);
        clearSuggestions();
    };
    const onFocus = (field) => { clearTimeout(blurTimer.current); setFocus(field); };
    // Delay so a tap on a suggestion still lands before the list closes.
    const onBlur = () => { blurTimer.current = setTimeout(() => setFocus(null), 180); };

    const submit = () => {
        const opts = { preserveScroll: true, onSuccess: onClose };
        if (call) form.put(`/calls/${call.id}`, opts);
        else form.post('/calls', opts);
    };

    const list = (field) => focus === field && suggestions.length > 0 && (
        <div className="od-suggest" role="listbox">
            <small><i className="bi bi-person-lines-fill" /> {t('contacts.suggest')}</small>
            {suggestions.map((c) => (
                <button type="button" key={c.id} role="option" aria-selected="false" onMouseDown={(e) => e.preventDefault()} onClick={() => pick(c)}>
                    <strong dir="auto">{c.name}</strong>
                    <span dir="ltr">{c.phone}{c.company ? ` · ${c.company}` : ''}</span>
                </button>
            ))}
        </div>
    );

    return (
        <Modal
            show={show}
            onClose={onClose}
            size="lg"
            icon="bi-telephone-plus"
            title={call ? t('calls.edit') : t('calls.log')}
            onSubmit={submit}
            footer={(
                <>
                    <button type="button" className="btn btn-light" onClick={onClose}>{t('common.cancel')}</button>
                    <button type="submit" className="btn btn-primary px-4" disabled={processing}>
                        {processing ? t('common.saving') : t('common.save')}
                    </button>
                </>
            )}
        >
            <div className="row g-3">
                <div className="col-md-6">
                    <Field label={t('calls.phone')} error={errors.phone} className="">
                        <div className="od-suggest-wrap">
                            <input type="tel" dir="ltr" autoComplete="off" className={`form-control ${errors.phone ? 'is-invalid' : ''}`} value={data.phone}
                                onFocus={() => onFocus('phone')} onBlur={onBlur}
                                onChange={(e) => { setData('phone', e.target.value); setFilled(false); }} />
                            {list('phone')}
                        </div>
                    </Field>
                </div>
                <div className="col-md-6">
                    <Field label={t('calls.caller')} error={errors.caller_name} hint={filled ? t('contacts.fromDirectory') : null} className="">
                        <div className="od-suggest-wrap">
                            <input autoComplete="off" className={`form-control ${errors.caller_name ? 'is-invalid' : ''}`} value={data.caller_name}
                                onFocus={() => onFocus('name')} onBlur={onBlur}
                                onChange={(e) => { setData('caller_name', e.target.value); setFilled(false); }} />
                            {list('name')}
                        </div>
                    </Field>
                </div>
                <div className="col-md-6">
                    <Field label={t('calls.company')} error={errors.company} className="" optional>
                        <input className="form-control" value={data.company} onChange={(e) => setData('company', e.target.value)} />
                    </Field>
                </div>
                <div className="col-md-6">
                    <Field label={t('calls.time')} error={errors.called_at} className="">
                        <input type="datetime-local" className="form-control" value={data.called_at}
                            onChange={(e) => setData('called_at', e.target.value)} />
                    </Field>
                </div>
                {forOthers && (
                    <div className="col-md-6">
                        <Field label={t('calls.forUser')} error={errors.for_user_id} className="">
                            <select className="form-select" value={data.for_user_id} onChange={(e) => setData('for_user_id', Number(e.target.value))}>
                                {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                            </select>
                        </Field>
                    </div>
                )}
                <div className={forOthers ? 'col-md-6' : 'col-12'}>
                    <Field label={t('priority.label')} error={errors.priority} className="">
                        <div className="od-seg w-100" role="radiogroup">
                            {PRIORITIES.map((p) => (
                                <button type="button" key={p} role="radio" aria-checked={data.priority === p}
                                    className={`flex-fill imp-${p} ${data.priority === p ? 'active' : ''}`} onClick={() => setData('priority', p)}>
                                    {t(`priority.${p}`)}
                                </button>
                            ))}
                        </div>
                    </Field>
                </div>
                <div className="col-12">
                    <Field label={t('calls.notes')} error={errors.notes} className="" optional>
                        <textarea className="form-control" rows={3} value={data.notes} placeholder={t('calls.notesPh')}
                            onChange={(e) => setData('notes', e.target.value)} />
                    </Field>
                </div>
            </div>
        </Modal>
    );
}
