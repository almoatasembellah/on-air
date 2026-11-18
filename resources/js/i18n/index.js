import { usePage } from '@inertiajs/react';
import { dictionary } from './dictionary';

export function translate(locale, key, params = {}) {
    const value = key.split('.').reduce((o, k) => (o ? o[k] : undefined), dictionary[locale])
        ?? key.split('.').reduce((o, k) => (o ? o[k] : undefined), dictionary.en)
        ?? key;
    return String(value).replace(/\{(\w+)\}/g, (_, p) => (params[p] ?? ''));
}

/** const { t, locale, dir } = useT(); */
export function useT() {
    const { locale = 'ar' } = usePage().props;
    const intlLocale = locale === 'ar' ? 'ar-EG' : 'en-GB';
    return {
        locale,
        dir: locale === 'ar' ? 'rtl' : 'ltr',
        t: (key, params) => translate(locale, key, params),
        time: (d) => new Date(d).toLocaleTimeString(intlLocale, { hour: 'numeric', minute: '2-digit' }),
        date: (d, opts = { weekday: 'long', day: 'numeric', month: 'long' }) =>
            new Date(d).toLocaleDateString(intlLocale, opts),
        relative: (d) => {
            const diff = (new Date(d) - new Date()) / 1000;
            const rtf = new Intl.RelativeTimeFormat(intlLocale, { numeric: 'auto' });
            const abs = Math.abs(diff);
            if (abs < 60) return rtf.format(Math.round(diff), 'second');
            if (abs < 3600) return rtf.format(Math.round(diff / 60), 'minute');
            if (abs < 86400) return rtf.format(Math.round(diff / 3600), 'hour');
            return rtf.format(Math.round(diff / 86400), 'day');
        },
    };
}
