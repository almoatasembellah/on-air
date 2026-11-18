// Turns a stored notification payload into readable text in the viewer's language.
export const NOTIF_ICONS = {
    meeting: 'bi-calendar-event', call: 'bi-telephone', announcement: 'bi-megaphone',
    help: 'bi-life-preserver', help_ack: 'bi-person-walking', task: 'bi-check2-square', report: 'bi-file-earmark-text',
};

export function notifText(t, data) {
    const actor = data.actor ?? '';
    switch (data.type) {
        case 'meeting':
            return { heading: t(`notif.meeting_${data.action ?? 'created'}`, { actor }), detail: `${data.title} — ${data.body}` };
        case 'call':
            return { heading: t('notif.call', { actor }), detail: `${data.title}${data.body ? ` — ${data.body}` : ''}` };
        case 'announcement':
            return { heading: t('notif.announcement', { actor }), detail: data.title };
        case 'help':
            return { heading: t('notif.help', { actor }), detail: data.body || data.location || '' };
        case 'help_ack':
            return { heading: t('notif.help_ack', { actor }), detail: '' };
        case 'task':
            return { heading: t('notif.task', { actor }), detail: data.title };
        case 'report':
            return { heading: t('notif.report'), detail: t('notif.reportBody', data) };
        default:
            return { heading: data.title, detail: data.body };
    }
}
