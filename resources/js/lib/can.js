import { usePage } from '@inertiajs/react';
import { translate } from '@/i18n';

/**
 * Permission check against the signed-in user's role.
 *   can('calls.view')         → at least "own"
 *   can('calls.create', 'all') → only "all" (acting for others / everyone's records)
 */
export function canFor(user, key, level = 'own') {
    const v = user?.perms?.[key] ?? 'none';
    return level === 'all' ? v === 'all' : v !== 'none';
}

export function useCan() {
    const { auth } = usePage().props;
    return (key, level) => canFor(auth.user, key, level);
}

/** Built-in roles are translated; custom roles show the name the admin typed. */
export function roleLabel(locale, slug, name) {
    const known = translate(locale, `role.${slug}`);
    return known === `role.${slug}` ? (name ?? slug) : known;
}
