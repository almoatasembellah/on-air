import { useRef, useState } from 'react';
import { router, usePage } from '@inertiajs/react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import listPlugin from '@fullcalendar/list';
import arLocale from '@fullcalendar/core/locales/ar';
import { useT } from '@/i18n';
import { toLocalInput } from '@/lib/ui';
import { withLayout } from '@/Layouts/AppLayout';
import MeetingModal from '@/Components/MeetingModal';
import { toast } from '@/lib/toast';

function Calendar({ initialUser }) {
    const { auth, team, locale } = usePage().props;
    const { t } = useT();
    const cal = useRef(null);
    const [viewUser, setViewUser] = useState(initialUser);
    const [modal, setModal] = useState({ show: false, meeting: null, preset: null });

    const refetch = () => cal.current?.getApi().refetchEvents();

    const fetchEvents = (info, success, failure) => {
        window.axios.get('/calendar/events', { params: { start: info.startStr, end: info.endStr, user: viewUser } })
            .then(({ data }) => success(data))
            .catch(failure);
    };

    // Drag & drop / resize → save new times.
    const move = (info) => {
        const e = info.event;
        router.put(`/meetings/${e.id}`, {
            move_only: true,
            starts_at: toLocalInput(e.start),
            ends_at: toLocalInput(e.end ?? new Date(e.start.getTime() + 3600000)),
            all_day: e.allDay,
        }, {
            preserveScroll: true,
            preserveState: true,
            onError: () => { info.revert(); toast({ title: t('common.confirmTitle'), level: 'urgent' }); },
        });
    };

    const changeUser = (id) => {
        setViewUser(id);
        setTimeout(refetch, 0);
    };

    return (
        <>
            <div className="od-page-head">
                <div>
                    <h1>{t('calendar.title')}</h1>
                </div>
                <div className="d-flex gap-2 align-items-center">
                    {auth.user.can_manage && (
                        <div className="d-flex align-items-center gap-2">
                            <label className="small od-muted text-nowrap" htmlFor="viewUser">{t('calendar.viewing')}</label>
                            <select id="viewUser" className="form-select" style={{ minWidth: 200 }} value={viewUser}
                                onChange={(e) => changeUser(Number(e.target.value))}>
                                <option value={0}>{t('calendar.allPeople')}</option>
                                {team.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                            </select>
                        </div>
                    )}
                    <button type="button" className="btn btn-primary text-nowrap" onClick={() => setModal({ show: true, meeting: null, preset: null })}>
                        <i className="bi bi-calendar-plus me-1" /> {t('calendar.newMeeting')}
                    </button>
                </div>
            </div>

            <div className="od-card od-cal">
                <FullCalendar
                    ref={cal}
                    plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, listPlugin]}
                    initialView="timeGridWeek"
                    locales={[arLocale]}
                    locale={locale === 'ar' ? 'ar' : 'en-gb'}
                    direction={locale === 'ar' ? 'rtl' : 'ltr'}
                    firstDay={6}
                    headerToolbar={{ start: 'prev,next today', center: 'title', end: 'dayGridMonth,timeGridWeek,timeGridDay,listWeek' }}
                    buttonText={{ today: t('common.today'), month: t('calendar.month'), week: t('calendar.week'), day: t('calendar.day'), list: t('calendar.list') }}
                    height="auto"
                    slotMinTime="07:00:00"
                    slotMaxTime="21:00:00"
                    scrollTime="08:00:00"
                    nowIndicator
                    allDaySlot
                    selectable
                    selectMirror
                    editable
                    dayMaxEvents={3}
                    events={fetchEvents}
                    select={(sel) => setModal({ show: true, meeting: null, preset: { start: sel.start, end: sel.end, allDay: sel.allDay } })}
                    eventClick={(info) => setModal({ show: true, meeting: info.event, preset: null })}
                    eventDrop={move}
                    eventResize={move}
                    eventTimeFormat={{ hour: 'numeric', minute: '2-digit', meridiem: 'short' }}
                />
            </div>

            <MeetingModal
                show={modal.show}
                meeting={modal.meeting}
                preset={modal.preset}
                ownerId={viewUser || auth.user.id}
                onClose={() => { setModal((m) => ({ ...m, show: false })); cal.current?.getApi().unselect(); }}
                onSaved={refetch}
            />
        </>
    );
}

Calendar.layout = withLayout('nav.calendar');
export default Calendar;
