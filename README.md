English | [العربية](README.ar.md)

# On Air · أون إير

An internal office app: tasks, calls and a phone directory, the board register, meetings, each employee's live status, announcements,
an emergency **Help** button, and an automatic daily report that includes "what's due tomorrow". It works in Arabic (RTL) and English (LTR),
and can be installed on a phone like an app (PWA) and receive notifications even when it's closed.

> Test accounts are created by `database/seeders/DatabaseSeeder.php`. **Change their passwords before the site goes online.**

---

## 1) Tech stack and pattern

| Layer | Choice |
|---|---|
| Pattern | **MVC**: Controllers and Models in Laravel, and the pages (Views) written in React and rendered through Inertia.js |
| Backend | Laravel 12 · PHP 8.2 |
| Frontend | React 18 + Inertia.js 2 · Bootstrap 5 (LTR + RTL) · Bootstrap Icons |
| Database | MySQL / MariaDB |
| Real-time | Laravel Reverb (WebSockets) + Laravel Echo |
| Mobile notifications | Web Push (VAPID) via `laravel-notification-channels/webpush` |
| Excel import | `openspout/openspout` (reads .xlsx and .csv without needing the GD extension) |
| PDF | Generated in the browser (html2pdf.js) so Arabic comes out right |
| Look | "deep-space" dark theme, mint color, glass surfaces, Inter + IBM Plex Sans Arabic fonts |
| Motion | Medium: elements fade in gradually, the logo radar spins, GSAP for modals and counters. Turned off if the device has "reduce motion" enabled |
| Themes | **Night** (Graphite Mint: dark grey + mint) and **Day** (Arctic White: white + cobalt blue). The sun/moon button is in the sidebar (and in the personal menu on small phones). The choice is saved on the device, and the first time it follows the device setting. |
| Layout | A sidebar on desktop, and a bottom tab bar on phones and tablets. |

---

## 2) File structure

```
app/
  Http/Controllers/   ← Home, Today, Meeting, Call, Contact, Task, Report, Announcement, Help, User, Role, Settings...
  Http/Middleware/    ← EnsurePermission (perm:...) + HandleInertiaRequests (البيانات المشتركة لكل الصفحات)
  Models/             ← User, Role, Task, Meeting, Call, Contact, Announcement, HelpRequest
  Notifications/      ← OfficeAlert (إشعار واحد لكل الأنواع: داخل الأبلكيشن + Real-time + موبايل)
  Services/           ← DailyReport (بيجمّع التقرير اليومي)
config/permissions.php ← جدول الصلاحيات والأدوار الأساسية
database/migrations/   ← الجداول
lang/{ar,en}/push.php  ← نص إشعارات الموبايل
resources/js/
  Pages/               ← Home, Today, Meetings, Calls, Contacts, Reports, Announcements, Users, Roles, Settings, Auth/Login
  Components/          ← TaskModal, TaskItem, MeetingModal, MeetingCard, CallModal, SendHelpModal, HelpAlert...
  i18n/dictionary.js   ← كل نصوص الواجهة عربي وإنجليزي
  lib/                 ← sound.js (أصوات التنبيه)، pwa.js (التثبيت والإشعارات)، can.js (الصلاحيات)
public/                ← manifest.webmanifest, sw.js (Service Worker), icons/, offline.html, favicon.svg
routes/web.php         ← كل الروابط
routes/console.php     ← المهام المجدولة (التقرير اليومي + تذكير الاجتماعات)
tests/Feature/         ← الاختبارات
```

What the notes in the tree mean:

- `Http/Middleware/`: `HandleInertiaRequests` holds the data shared by every page.
- `Notifications/`: `OfficeAlert` is one notification for every type: in-app + real-time + mobile.
- `Services/`: `DailyReport` builds the daily report.
- `config/permissions.php`: the permissions table and the base roles.
- `database/migrations/`: the tables.
- `lang/{ar,en}/push.php`: the text of mobile notifications.
- `i18n/dictionary.js`: all interface text in Arabic and English.
- `lib/`: `sound.js` (alert sounds), `pwa.js` (install and notifications), `can.js` (permissions).
- `routes/web.php`: all routes. `routes/console.php`: scheduled jobs (daily report + meeting reminders).
- `tests/Feature/`: the tests.

---

## 3) Running locally

First time only:

```bash
composer install
```

```bash
npm install
```

```bash
php artisan migrate:fresh --seed
```

After that, every time, open 4 Terminal windows (one command per window, and leave them open):

```bash
php artisan serve --port=8100
```

```bash
php artisan reverb:start --port=8081
```

```bash
npm run dev
```

```bash
php artisan schedule:work
```

Open http://localhost:8100. If you won't run `npm run dev`, run `npm run build` once instead.

**Windows / XAMPP only:** for mobile notifications to work, PHP needs to know where the OpenSSL config is. Do this once:

```bash
setx OPENSSL_CONF "C:\xampp\php\extras\ssl\openssl.cnf"
```

Then close the Terminal, open a new one, and run `php artisan serve` and `php artisan schedule:work` again.
Without it, in-app notifications work normally, but mobile notifications are skipped (and a line is written to `storage/logs`). Linux / cPanel servers don't need this step.

---

## 4) Deploying to the server (cPanel) step by step

1. On your machine: `npm run build` (creates the `public/build` folder).
2. Make a zip of the project **without**: `node_modules`, `.env`, `README.md`, `tests`, `storage/logs/*`, `.playwright-mcp`.
3. In cPanel → **MySQL Databases**: create a database and a user, and give the user all privileges (ALL PRIVILEGES). Keep them somewhere safe (not in this file).
4. Upload the zip and extract it **outside** `public_html` (for example in `~/onair`).
5. Point the domain to `~/onair/public` (from **Domains** → Document Root), or move the contents of `public` to `public_html` and fix the paths in `index.php`.
6. Copy `.env.example` to `.env` and edit: `APP_URL` (https), `APP_ENV=production`, `APP_DEBUG=false`, the `DB_*` values, and `VAPID_SUBJECT` (a real email).
7. From the cPanel **Terminal** (or SSH):

```bash
composer install --no-dev --optimize-autoloader
```

```bash
php artisan key:generate
```

```bash
php artisan migrate --force --seed
```

```bash
php artisan webpush:vapid
```

```bash
php artisan storage:link
```

```bash
php artisan config:cache
```

8. **Cron Job** (cPanel → Cron Jobs, every minute) for the reminders and the daily report:
   `* * * * * cd ~/onair && php artisan schedule:run >> /dev/null 2>&1`
9. **Reverb (real-time):** needs a process that's always running. If the hosting is shared and doesn't allow it, ask the host about "Supervisor" or use a VPS. Without it the pages work, but live updates (status, instant alerts) won't, and mobile notifications will keep working.
10. **Important:** the site must be **HTTPS** (enable SSL from cPanel → SSL/TLS or AutoSSL). Without it there's no installing on phones and no notifications.
11. Change the test accounts' passwords right away from the **Team accounts** page.

---

## 5) Using each screen

| Screen | What's in it |
|---|---|
| **Home** (`/`) | 3 cards: **My tasks** (with the deadline and priority; mark them done), **My calls** (the ones that need a reply), and upcoming **Meetings**. Each card has an add button. |
| **Today** (`/today`) | A summary of the day: today's numbers, today's meeting schedule, the team's status, the tasks finished today, and the latest announcements. |
| **Meetings** (`/meetings`) | Cards grouped by day (today, tomorrow, ...). "Upcoming" and "Past". **Start time only** (nobody knows when a meeting will end). Reminder 5/10/15/30 minutes or an hour before. |
| **Calls** (`/calls`) | Log a call: as soon as you type the number or the name, it suggests from the **phone directory** and fills in the details. Search and filter, and mark as "replied". |
| **Phone directory** (`/contacts`) | Every number that calls is saved automatically. You can add/edit/delete, search by name, number or company, see the number's call history, and **import from Excel**. |
| **Board** (`/board`) | Replaces the «مجلس ادارة 2026» sheet: a table of decisions, memos and secondments (No., type, subject, date handed to the secretariat, date received, decision/memo number, notes). Search, filter by type and by date received, add/edit/delete with a form, and **Export Excel**. Visible only to the Super admin and those given the «Board» permission. On phones each row becomes a card. |
| **Announcements** | To one person or to the whole office, with a priority. |
| **Daily report** (`/reports`) | Its own tab: today's meetings and calls, **the tasks finished today** (as soon as a task is marked done it appears here, noting if it was finished late), open tasks, and what's due tomorrow. PDF download. |
| **Help** (the red button) | You pick a colleague to come and get you out of a meeting → they get a full-screen alert with an alarm sound and your location. When they press "I'm on my way" you get a notification. |
| **Team accounts** | Add/edit/deactivate accounts, change the role, and **custom permissions per person** (see below). |
| **Roles & permissions** | Edit each role's permissions or create a new role. |
| **Settings** | Personal details, language, the default person for the Help button, change password, install the app, turn on notifications, and test the alert sound. |

### Automatic status during a meeting
- As soon as a meeting starts, its owner and the attendees whose status is **Available** switch to **Busy** by themselves, with the note «In a meeting: meeting name», and everyone sees it instantly.
- Anyone on **Do not disturb**, or who chose **Busy** themselves, isn't touched.
- When the meeting ends, anyone in the meeting (or whoever booked it) presses **«Meeting ended»**: from the meeting card (Home, Today, Meetings) or from the status window at the top. The meeting is recorded as ended with the time, and everyone goes back to **Available**.
- If nobody presses it, the automatic status goes back to Available at midnight so nobody stays Busy into the next day.
- If you change your status yourself at any time, your choice wins.
- If the meeting is moved to another time, it goes back to "open" and sets Busy again at the new time.
- Needs `php artisan schedule:work` (or the Cron) running; the `office:meeting-status` job runs every minute.

### Tasks
- Every task has: **the task** + **the Purpose** + **Deadline (date and time)** + **priority** (low / normal / high / urgent).
- The manager or the secretary can assign a task to anyone, who then gets a notification.
- As soon as a task is marked **done**: the finish time is recorded, it goes into that day's **daily report**, and whoever assigned it gets a notification (noting if it was finished after the deadline). If it's reopened, it leaves the report.

### Importing numbers from Excel
1. Phone directory → **Import from Excel** → **Download a ready-made sheet** (or use your own sheet).
2. Columns: `Name`, `Phone`, `Company`, `Notes`. The first row can be the column names in Arabic (الاسم، الرقم، الشركة، ملاحظات) or English, or no names at all (then this order).
3. Numbers that already exist **are updated, not duplicated** (even if written differently, like `010 1234-5678` and `01012345678`).
4. Excel sometimes drops the leading zero if the number is stored as a Number, and the app puts it back for Egyptian numbers (10 digits starting with 1).
5. After the import it shows: how many were added, how many were updated, and the row numbers that were skipped (no name or a wrong number). Limit: 5000 rows, 5 MB.

### Board (replacing the Excel sheet)
1. **Who sees it:** only the Super admin, until you give it to someone. From **Team accounts** → edit the person → «Custom permissions for this person» → **Board** → choose «All» for: view, add, edit, delete (and import if you want). Repeat for both people.
2. **Adding an item:** the **Add item** button → type (decision / memo / secondment, and any type the Super admin added) → optional subtype (leadership, medical, assignment..., and it suggests what was typed before) → subject (required) → the two dates → the number → notes. The serial number (No.) is set automatically after the last number.
3. **Search:** in the subject, number, subtype, notes or serial number, and the results narrow with every letter you type. If you type **more than one word** it returns items containing **all the words** even if they're not next to each other or are in different fields («الطيار ندب» = «ندب الطيار»). The closest come first (those that start with the word before those where the word is inside another word), and the words are highlighted in the results. **Spelling-tolerant:** أ/إ/آ = ا, ة = ه, ى/ئ = ي, ؤ = و, diacritics and «ـ» are removed, Arabic digits ١٢٣ = 123, and «السلطة» finds «للسلطة» and «بالسلطة». Above it are the type buttons (with the count of each type) and from/to for the date received.
4. **Export Excel:** downloads an Arabic (right-to-left) `.xlsx` file with the same columns as the old sheet + a subtype column, and **with the same search and filters that are on screen** (no filters = the whole register). The first row is frozen and has a Filter.
5. **Import Excel:** if you have another sheet with the same columns. Rows are added after the existing ones (they don't delete them). Limit 10 MB / 10000 rows.
6. **The old data:** 1566 rows were imported from the sheet. The types that were written in many ways were split like this: anything starting with «قرار» = decision, «اعارة» = secondment, «مذكرة/مذكره ...» = memo and the rest becomes a subtype (for example «مذكرة قيادات» = memo · leadership). Anything else (oversight, permanent undersecretary, staff abroad...) was set to **memo** with the word itself as the subtype. If a type should be a decision, fix it from the edit button.
7. **Adding new types (Super admin only):** **Settings** → the **«Board types»** card → **Add type** → the Arabic name (required), the English name (optional, shown when the language is English), and the color. The new type appears right away in the form, the filter buttons and the Export. You can edit any type's name or color. **Deleting:** if the type has items, you must pick another type to move the items to (nothing is deleted), and at least one type must remain. The import also recognizes the new types (for example if you add «رقابة», any row with «رقابة» goes to it). **Moving old items:** while you type the type's name, if there are old items whose subtype has the same name (for example 101 «مذكرة · رقابة»), a checked box appears saying «Move the N old items to this type». Leave it checked and they move to the new type and lose the subtype, or uncheck it to leave them as they are. It also works with a compound name like «مذكرة قيادات» (= memo + leadership), and when editing.
8. From the command line (if you want to re-import): `php artisan office:board-import "path\to\file.xlsx"` (and to delete the old data first add `--fresh`). **Take a backup first.**

---

## 6) Roles and permissions

| Role | In short |
|---|---|
| **Super admin** | Always has every permission, and can't be reduced or deleted. The first account (from the seed) is the Super admin. |
| **Manager** | Sees everyone's meetings, tasks and reports, assigns tasks to anyone, books meetings and logs calls for anyone. Doesn't manage accounts or roles. |
| **Secretary** | Meetings, calls and the phone directory (including import and delete), and tasks for everyone, plus reports and office-wide announcements. |
| **Employee** | Only their own things (their meetings, calls, tasks, report), and can view and add to the phone directory. |

- Each permission has a level: **No** / **Own** (only their own things) / **All** (everyone's things and acting on their behalf).
- **Custom permissions per person:** from Team accounts → edit → «Custom permissions for this person». The base is the role, and you can add or remove a permission for this person only. Choosing «Role» leaves it as the role has it. Only what differs from the role is saved, so if you edit the role later, the change reaches the person for the other permissions.
- Only someone with "Manage roles" can grant custom permissions. Nobody can change their own role or permissions or deactivate their own account, and at least **one active Super admin** must always remain.
- **Board** isn't given to any role by default (other than the Super admin): it's given to specific people through custom permissions.
- Permissions are checked on the server too (not just hidden buttons), so nobody can open a page or send a request they're not allowed to.

---

## 7) Installing on the phone (PWA) and notifications

- **HTTPS is required.** The plain Wi-Fi address (`http://192.168.x.x`) won't work for installing or notifications. Only `localhost` is allowed without HTTPS.
- **Android / Chrome / Edge:** menu → **Install On Air**, or Settings → **On Air on this device**.
- **iPhone (iOS 16.4+):** Safari → Share → **Add to Home Screen**, open it from the icon, then Settings → Notifications → **Turn on**.
- While the app is open in front of you, its own sound and alert play; when it's closed, the phone plays its notification sound.
- **iPhone:** every push must show a notification (even if the app is open), otherwise iOS cancels the subscription. That's why, if the app is open, the notification appears silent and disappears after a second and a half. The subscription renews by itself every time the app is opened.

---

## 8) Config keys (`.env`)

| Key | Meaning |
|---|---|
| `APP_NAME` | `"On Air"` |
| `APP_URL` | The site's URL (https on the server) |
| `APP_TIMEZONE` | `Africa/Cairo` |
| `DB_*` | Database settings |
| `REVERB_APP_ID` / `KEY` / `SECRET` / `HOST` / `PORT` | Real-time settings (local port 8081) |
| `OFFICE_REPORT_TIME` | The time of the daily report notification (Sunday to Thursday), default `17:00` |
| `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` | Mobile notification keys (`php artisan webpush:vapid` once). If new keys are generated, every device must turn notifications on again. |
| `VAPID_SUBJECT` | A **real** email `mailto:...` or an https link. Apple rejects fake domains (like `.test` or `localhost`) with 403 BadJwtToken and the iPhone receives nothing. |
| `REVERB_PUBLIC_HOST` / `PORT` / `SCHEME` | Only for the temporary link (Cloudflare Tunnel). Delete them when you close the link. |
| `TRUSTED_PROXIES` | If the site is behind a proxy (default `127.0.0.1`) |

---

## 9) Database tables and backup

| Table | What's in it |
|---|---|
| `users` | Accounts + `role_id` + `permissions` (the person's custom permissions) |
| `roles` | Roles and each role's permissions |
| `tasks` | Tasks: `title`, `purpose`, `due_at`, `priority`, `done`, `completed_at` |
| `meetings` + `meeting_user` | Meetings (`starts_at`, the end is optional), attendees, and reminders |
| `calls` | Calls, linked to `contact_id` |
| `contacts` | Phone directory (`phone_key` = digits only, so there are no duplicates) |
| `board_categories` | Board types: `key`, `name`, `name_en`, `color`, `sort` (the three base ones `decision` / `memo` / `loan`) |
| `board_items` | The board register: `serial` (No.), `type` (= the type's `key`), `subtype`, `subject`, `delivered_at`, `received_at`, `number`, `notes` |
| `announcements`, `help_requests` | Announcements and Help requests |
| `notifications` | In-app notifications |
| `push_subscriptions` | Devices that have mobile notifications on |

**Backup (local):**

```bash
C:\xampp\mysql\bin\mysqldump.exe -uroot officedesk > backup.sql
```

**On cPanel:** Backup → Download a MySQL Database Backup, or phpMyAdmin → Export.
Before updating On Air, a copy was made in `storage/app/backups/` (this folder isn't pushed to Git).

---

## 10) Security notes

- `.env` is never pushed to Git or put in a package (it holds `APP_KEY`, the Reverb keys and the private VAPID key).
- Permissions are checked in every Controller on the server. Custom per-person permissions can only be granted by whoever manages roles.
- Sign-in has an attempt limit (6 per minute), and so do Help, the import, and the number search.
- The import file: only `.xlsx` or `.csv`, max 5 MB and 5000 rows, and any error is logged without stopping the site.
- The Service Worker only caches static files; it never caches pages or data.
- The temporary link (Cloudflare Tunnel) opens the site to anyone who has the link, so don't send it to anyone outside the office, and close it after testing.

---

## 11) Troubleshooting

| Problem | Fix |
|---|---|
| The page says Database error | Make sure MySQL is running in XAMPP (green). |
| Status and alerts don't update live | Make sure `php artisan reverb:start --port=8081` is running, and that `REVERB_PORT` in `.env` is the same port. |
| Reminders or the daily report don't arrive | `php artisan schedule:work` (local) or the Cron (server) must be running. |
| Mobile notifications never arrive | The site must be HTTPS, on Windows `OPENSSL_CONF` (above), and `VAPID_SUBJECT` a real email. Check `storage/logs/laravel.log`. |
| No notifications on iPhone | The app must be installed from Safari to the home screen on iOS 16.4+, and opened once after the update. Settings → Notifications → On Air → sounds on, and Focus off. |
| No sound while the app is open | Tap the screen once after opening it (phones block sound before the first touch), turn the volume up, and check the iPhone's silent switch. |
| The import says "we couldn't read the file" | Save the sheet as `.xlsx` or `.csv` (not the old `.xls`). |
| Numbers skipped in the import | The row must have a name and a valid number (5 to 30 digits/symbols). The row numbers are listed in the result message. |
| `.env` changes don't take effect on Apache | `php artisan config:clear` then `php artisan config:cache`. |
| Do the tests run on the real data? | No, they run on `officedesk_test` (`phpunit.xml`). Run `php artisan config:clear` before them. |

---

## 12) Tests

```bash
php artisan test
```

54 tests (tasks and the report, the phone directory and import, the board (permissions, search, Export, import and type management), meetings, the home page, roles and custom permissions, notifications, the PWA...).

---

## 13) Still to do (To-do)

- [ ] Deploy to a real server with HTTPS and change the test accounts' passwords.
- [ ] Run Reverb on the server (Supervisor or VPS).
- [ ] Test notifications and sound on real phones (iPhone and Android) after the update.
- [ ] (Optional) A native app with Capacitor for a custom notification sound when the app is closed.
- [ ] Review the board types that were set to «memo» from the old sheet (oversight, permanent undersecretary...) and change those that should be a decision or a new type.
- [x] The Super admin adds board types from Settings.
- [x] The board page with a form + Export Excel instead of the sheet.
- [x] Developer credit in the footer of every page and the sign-in page.
