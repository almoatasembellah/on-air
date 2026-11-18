# OfficeDesk

Internal office assistant: meetings calendar, call log, live staff status, announcements,
**Send help** alerts, and an automatic daily report with "what to do tomorrow".
Arabic (RTL) and English (LTR).

## Stack

| Layer | Choice |
|---|---|
| Pattern | MVC (Laravel controllers + Eloquent models, React pages as views via Inertia.js) |
| Backend | Laravel 12, PHP 8.2 |
| Frontend | React 18 + Inertia.js 2, Bootstrap 5 (LTR + RTL), Bootstrap Icons |
| Database | MySQL / MariaDB |
| Real-time | Laravel Reverb (WebSockets) + Laravel Echo |
| Calendar | FullCalendar 6 |
| Motion | GSAP (`@gsap/react`) — respects `prefers-reduced-motion` |
| PDF | Generated in the browser (html2pdf.js), so Arabic renders correctly |

## Run it locally

You need 3 processes (plus a 4th for the scheduled daily report):

```bash
php artisan serve --port=8100
```

```bash
php artisan reverb:start --port=8080
```

```bash
npm run dev
```

```bash
php artisan schedule:work
```

Open http://localhost:8100. If you skip `npm run dev`, run `npm run build` once instead.

First-time setup:

```bash
composer install
```

```bash
npm install
```

```bash
php artisan migrate:fresh --seed
```

## Demo accounts

All demo accounts use the password **`Office@2026`** (set in `database/seeders/DatabaseSeeder.php`).

| Role | Email |
|---|---|
| Admin (General Manager) | admin@office.test |
| Secretary | secretary@office.test |
| Employees | karim@office.test, salma@office.test, youssef@office.test, nour@office.test |

## Roles

- **Admin** — everything, plus creating / editing / deactivating accounts.
- **Secretary** — books meetings and logs calls for anyone, sees everyone's calendar and reports, can announce to the whole office.
- **Employee** — sees and manages their own meetings, calls and tasks; can send announcements to one person.

## Features

- **Today** dashboard: timeline of today's meetings with a live "now" line, calls to return, tasks, live team status, latest announcements.
- **Calendar**: month / week / day / list, drag & drop to reschedule, filter by person (secretary/admin).
- **Calls**: caller name, phone, company, notes, priority (low → urgent), returned / to return, search and filters.
- **Status**: Available / Busy / Do not disturb + optional note; updates for everyone instantly.
- **Announcements**: to one person or the whole office, with importance level.
- **Send help**: pick a colleague (your default is preselected) → they get a full-screen alert with an alarm sound and your current meeting/room. When they press "I'm on my way", you are notified.
  Alerts that arrive while someone is offline pop up when they next open the app (within 15 minutes).
- **Daily report**: today's meetings, calls and tasks + tomorrow's meetings, due tasks and calls still to return. Download as PDF.
  A notification is sent automatically Sunday–Thursday at `OFFICE_REPORT_TIME` (default 17:00, Cairo time).

## Tests

```bash
php artisan test
```

Tests run against the `officedesk_test` database (see `phpunit.xml`).
