<?php

namespace Tests\Feature;

use App\Models\BoardCategory;
use App\Models\BoardItem;
use App\Models\Call;
use App\Models\Contact;
use App\Models\HelpRequest;
use App\Models\Meeting;
use App\Models\Role;
use App\Models\Task;
use App\Models\User;
use App\Notifications\OfficeAlert;
use DateTimeImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Inertia\Testing\AssertableInertia as Assert;
use OpenSpout\Common\Entity\Row;
use OpenSpout\Reader\XLSX\Reader as XlsxReader;
use OpenSpout\Writer\XLSX\Writer as XlsxWriter;
use Tests\TestCase;

class OfficeDeskTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $role = 'employee', array $attrs = []): User
    {
        return User::factory()->create(['role_id' => Role::where('slug', $role)->value('id'), ...$attrs]);
    }

    public function test_guests_are_sent_to_login(): void
    {
        $this->get('/')->assertRedirect('/login');
        $this->get('/login')->assertOk();
    }

    public function test_inactive_users_cannot_sign_in(): void
    {
        $u = $this->user('employee', ['is_active' => false]);
        $this->post('/login', ['email' => $u->email, 'password' => 'password'])->assertSessionHasErrors('email');
        $this->assertGuest();
    }

    public function test_every_main_page_loads(): void
    {
        $admin = $this->user('admin');
        foreach (['/', '/today', '/meetings', '/meetings?when=past', '/calls', '/contacts', '/announcements', '/reports', '/settings', '/users', '/roles'] as $url) {
            $this->actingAs($admin)->get($url)->assertOk();
        }
        $this->actingAs($admin)->get('/calendar')->assertRedirect('/meetings');   // old notification links
    }

    public function test_only_admin_manages_accounts(): void
    {
        $this->actingAs($this->user('secretary'))->get('/users')->assertForbidden();
        $this->actingAs($this->user('employee'))->post('/users', [])->assertForbidden();
    }

    public function test_employee_cannot_edit_someone_elses_meeting(): void
    {
        $owner = $this->user();
        $meeting = Meeting::create([
            'title' => 'Private', 'starts_at' => now(), 'ends_at' => now()->addHour(),
            'color' => 'blue', 'owner_id' => $owner->id, 'created_by' => $owner->id,
        ]);

        $this->actingAs($this->user())->delete("/meetings/{$meeting->id}")->assertForbidden();
        $this->actingAs($this->user('secretary'))->delete("/meetings/{$meeting->id}")->assertRedirect();
        $this->assertModelMissing($meeting);
    }

    public function test_employee_only_sees_own_meetings(): void
    {
        $a = $this->user();
        $b = $this->user();
        Meeting::create(['title' => 'B only', 'starts_at' => now()->addHour(),
            'color' => 'blue', 'owner_id' => $b->id, 'created_by' => $b->id]);

        // Even asking for B's meetings, an employee only gets their own.
        $this->actingAs($a)->get('/meetings?user='.$b->id)->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('Meetings')->has('meetings.data', 0)->where('filters.user', $a->id));
        $this->actingAs($this->user('secretary'))->get('/meetings')->assertOk()
            ->assertInertia(fn (Assert $p) => $p->has('meetings.data', 1));
    }

    public function test_secretary_logs_call_for_manager_who_gets_notified(): void
    {
        $boss = $this->user('admin');
        $this->actingAs($this->user('secretary'))->post('/calls', [
            'caller_name' => 'Ahmed', 'phone' => '01223456789', 'priority' => 'urgent',
            'for_user_id' => $boss->id, 'called_at' => now()->toDateTimeString(), 'notes' => 'Call back',
        ])->assertRedirect()->assertSessionHas('success', 'call.saved');

        $this->assertDatabaseHas('calls', ['caller_name' => 'Ahmed', 'for_user_id' => $boss->id]);
        $this->assertSame('call', $boss->notifications()->first()->data['type']);
    }

    public function test_employee_call_is_always_logged_for_themselves(): void
    {
        $me = $this->user();
        $other = $this->user();
        $this->actingAs($me)->post('/calls', [
            'caller_name' => 'X', 'phone' => '0100000', 'priority' => 'low',
            'for_user_id' => $other->id, 'called_at' => now()->toDateTimeString(),
        ]);
        $this->assertSame($me->id, Call::first()->for_user_id);
    }

    public function test_send_help_flow(): void
    {
        $me = $this->user();
        $helper = $this->user('secretary');

        $this->actingAs($me)->post('/help', ['to_user_id' => $helper->id, 'message' => 'Room 2'])->assertRedirect();
        $help = HelpRequest::firstOrFail();
        $this->assertSame('help', $helper->notifications()->first()->data['type']);

        // Only the person asked can acknowledge.
        $this->actingAs($this->user())->post("/help/{$help->id}/ack")->assertForbidden();
        $this->actingAs($helper)->post("/help/{$help->id}/ack")->assertRedirect();

        $this->assertSame('acknowledged', $help->fresh()->status);
        $this->assertSame('help_ack', $me->notifications()->first()->data['type']);
    }

    public function test_cannot_send_help_to_yourself(): void
    {
        $me = $this->user();
        $this->actingAs($me)->post('/help', ['to_user_id' => $me->id])->assertSessionHasErrors('to_user_id');
    }

    public function test_only_managers_can_announce_to_everyone(): void
    {
        $this->actingAs($this->user())->post('/announcements', [
            'title' => 'Hi', 'body' => 'All', 'level' => 'info', 'audience' => 'all',
        ])->assertForbidden();

        $this->user();
        $this->actingAs($this->user('secretary'))->post('/announcements', [
            'title' => 'Hi', 'body' => 'All', 'level' => 'info', 'audience' => 'all',
        ])->assertRedirect();
        $this->assertDatabaseHas('announcements', ['title' => 'Hi', 'recipient_id' => null]);
    }

    public function test_status_update(): void
    {
        $me = $this->user();
        $this->actingAs($me)->post('/status', ['status' => 'dnd', 'status_message' => 'Budget'])->assertRedirect();
        $this->assertSame('dnd', $me->fresh()->status);
        $this->actingAs($me)->post('/status', ['status' => 'sleeping'])->assertSessionHasErrors('status');
    }

    public function test_daily_report_command_notifies_everyone(): void
    {
        $users = collect([$this->user(), $this->user('admin')]);
        $this->artisan('office:daily-report')->assertSuccessful();
        $users->each(fn ($u) => $this->assertSame('report', $u->notifications()->first()->data['type']));
    }

    // ---------- Meeting reminders ----------

    private function meetingAt(User $owner, $startsAt, array $attrs = []): Meeting
    {
        return Meeting::create([
            'title' => 'Budget review', 'location' => 'Room 2', 'starts_at' => $startsAt, 'ends_at' => $startsAt->copy()->addHour(),
            'color' => 'blue', 'owner_id' => $owner->id, 'created_by' => $owner->id, ...$attrs,
        ]);
    }

    private function reminders(User $user)
    {
        return $user->notifications()->get()->filter(fn ($n) => $n->data['type'] === 'reminder');
    }

    public function test_reminder_goes_to_owner_attendees_and_booker_once(): void
    {
        $this->travelTo(now()->setTime(10, 0));
        $boss = $this->user('admin');
        $secretary = $this->user('secretary');
        $guest = $this->user();
        $meeting = $this->meetingAt($boss, now()->addMinutes(8), ['created_by' => $secretary->id, 'remind_minutes' => 10]);
        $meeting->attendees()->sync([$guest->id]);

        $this->artisan('office:meeting-reminders')->assertSuccessful();
        $this->artisan('office:meeting-reminders')->assertSuccessful(); // second run sends nothing new

        foreach ([$boss, $secretary, $guest] as $u) {
            $this->assertCount(1, $this->reminders($u));
        }
        $data = $this->reminders($boss)->first()->data;
        $this->assertSame(8, $data['minutes']);
        $this->assertSame('10:08', $data['time']);
        $this->assertNotNull($meeting->fresh()->reminded_at);
    }

    public function test_no_reminder_too_early_turned_off_or_all_day(): void
    {
        $this->travelTo(now()->setTime(10, 0));
        $me = $this->user();
        $this->meetingAt($me, now()->addMinutes(20), ['remind_minutes' => 10]);   // window not open yet
        $this->meetingAt($me, now()->addMinutes(5), ['remind_minutes' => null]);  // reminder off
        $this->meetingAt($me, now()->addMinutes(5), ['all_day' => true]);
        $this->meetingAt($me, now()->subMinutes(5));                               // already started

        $this->artisan('office:meeting-reminders')->assertSuccessful();
        $this->assertCount(0, $this->reminders($me));
    }

    public function test_moving_a_meeting_sends_the_reminder_again(): void
    {
        $this->travelTo(now()->setTime(10, 0));
        $me = $this->user();
        $meeting = $this->meetingAt($me, now()->addMinutes(5));
        $this->artisan('office:meeting-reminders');

        $meeting->update(['starts_at' => now()->addMinutes(7), 'ends_at' => now()->addHour()]);
        $this->assertNull($meeting->fresh()->reminded_at);

        $this->artisan('office:meeting-reminders');
        $this->assertCount(2, $this->reminders($me));
    }

    public function test_meeting_form_saves_reminder_choice(): void
    {
        $me = $this->user();
        $base = ['title' => 'Sync', 'starts_at' => now()->addDay()->toDateTimeString(), 'ends_at' => now()->addDay()->addHour()->toDateTimeString(), 'color' => 'blue'];

        $this->actingAs($me)->post('/meetings', [...$base, 'remind_minutes' => 30])->assertSessionHasNoErrors();
        $this->actingAs($me)->post('/meetings', [...$base, 'remind_minutes' => null])->assertSessionHasNoErrors();
        $this->actingAs($me)->post('/meetings', [...$base, 'remind_minutes' => 7])->assertSessionHasErrors('remind_minutes');

        $this->assertSame([30, null], Meeting::orderBy('id')->pluck('remind_minutes')->all());
    }

    // ---------- Installable app / push notifications ----------

    public function test_app_manifest_and_service_worker_are_served(): void
    {
        $manifest = json_decode(file_get_contents(public_path('manifest.webmanifest')), true);
        $this->assertSame('On Air', $manifest['name']);
        $this->assertSame('standalone', $manifest['display']);
        foreach ($manifest['icons'] as $icon) {
            $this->assertFileExists(public_path(ltrim($icon['src'], '/')));
        }
        $this->assertFileExists(public_path('sw.js'));
        $this->assertFileExists(public_path('offline.html'));

        $this->actingAs($this->user())->get('/')->assertSee('rel="manifest"', false);
    }

    public function test_device_can_turn_push_on_and_off(): void
    {
        $me = $this->user();
        $sub = ['endpoint' => 'https://fcm.googleapis.com/fcm/send/abc123', 'keys' => ['p256dh' => 'BPkey', 'auth' => 'authkey'], 'contentEncoding' => 'aes128gcm'];

        $this->post('/push/subscribe', $sub)->assertRedirect('/login');                 // guests can't
        $this->actingAs($me)->postJson('/push/subscribe', [...$sub, 'endpoint' => 'http://evil.test/x'])->assertStatus(422);
        $this->actingAs($me)->postJson('/push/subscribe', $sub)->assertOk();
        $this->assertSame(1, $me->pushSubscriptions()->count());

        // Same phone, someone else signs in: the subscription moves to them.
        $other = $this->user();
        $this->actingAs($other)->postJson('/push/subscribe', $sub)->assertOk();
        $this->assertSame(0, $me->pushSubscriptions()->count());
        $this->assertSame(1, $other->pushSubscriptions()->count());

        $this->actingAs($other)->postJson('/push/unsubscribe', ['endpoint' => $sub['endpoint']])->assertOk();
        $this->assertSame(0, $other->pushSubscriptions()->count());
    }

    public function test_push_text_is_in_the_recipients_language(): void
    {
        $alert = new OfficeAlert(type: 'reminder', title: 'Budget review', body: 'Room 2', level: 'important',
            url: '/calendar', extra: ['minutes' => 8, 'time' => '10:08', 'meeting_id' => 5]);

        $ar = $alert->toWebPush($this->user('employee', ['locale' => 'ar']))->toArray();
        $this->assertSame('الاجتماع هيبدأ بعد 8 دقايق', $ar['title']);
        $this->assertSame('Budget review — 10:08 — Room 2', $ar['body']);
        $this->assertSame('/calendar', $ar['data']['url']);

        $en = $alert->toWebPush($this->user('employee', ['locale' => 'en']))->toArray();
        $this->assertSame('Meeting starts in 8 min', $en['title']);
    }

    public function test_a_broken_push_never_breaks_the_action(): void
    {
        $boss = $this->user('admin');
        $boss->updatePushSubscription('https://push.invalid/endpoint', 'not-a-real-key', 'nope');

        $this->actingAs($this->user('secretary'))->post('/calls', [
            'caller_name' => 'Ahmed', 'phone' => '0100000', 'priority' => 'urgent',
            'for_user_id' => $boss->id, 'called_at' => now()->toDateTimeString(),
        ])->assertRedirect()->assertSessionHas('success', 'call.saved');

        $this->assertSame('call', $boss->notifications()->first()->data['type']);   // in-app copy still saved
    }

    // ---------- Roles & permissions ----------

    public function test_admin_creates_custom_role_and_it_controls_access(): void
    {
        $admin = $this->user('admin');
        $this->actingAs($admin)->post('/roles', [
            'name' => 'Receptionist', 'color' => 'teal',
            'permissions' => [
                'calls' => ['view' => 'all', 'create' => 'all', 'edit' => 'own', 'delete' => 'none'],
                'meetings' => ['view' => 'none'],
            ],
        ])->assertRedirect()->assertSessionHas('success', 'role.saved');

        $role = Role::where('name', 'Receptionist')->firstOrFail();
        $this->assertSame('all', $role->level('calls.view'));
        $this->assertSame('none', $role->level('calls.delete'));
        $this->assertSame('none', $role->level('reports.view')); // missing keys default to none

        $receptionist = User::factory()->create(['role_id' => $role->id]);
        $this->actingAs($receptionist)->get('/calls')->assertOk();
        $this->actingAs($receptionist)->get('/meetings')->assertForbidden();
        $this->actingAs($receptionist)->get('/reports')->assertForbidden();
    }

    public function test_invalid_permission_levels_are_rejected(): void
    {
        $this->actingAs($this->user('admin'))->post('/roles', [
            'name' => 'Bad', 'color' => 'mint',
            'permissions' => ['users' => ['view' => 'own']], // users only allows none / all
        ])->assertSessionHasErrors('permissions.users.view');
    }

    public function test_only_role_managers_can_open_roles(): void
    {
        $this->actingAs($this->user('secretary'))->get('/roles')->assertForbidden();
        $this->actingAs($this->user('employee'))->post('/roles', ['name' => 'X', 'color' => 'mint'])->assertForbidden();
    }

    public function test_admin_role_cannot_be_limited_or_deleted(): void
    {
        $admin = $this->user('admin');
        $adminRole = Role::where('slug', 'admin')->first();

        $this->actingAs($admin)->put("/roles/{$adminRole->id}", [
            'name' => 'Admin', 'color' => 'mint', 'permissions' => ['users' => ['view' => 'none']],
        ])->assertRedirect();
        $this->assertSame('all', $adminRole->fresh()->level('users.view'));

        $this->actingAs($admin)->delete("/roles/{$adminRole->id}")->assertStatus(422);
    }

    public function test_role_with_people_cannot_be_deleted(): void
    {
        $this->user('employee');
        $employeeRole = Role::where('slug', 'employee')->first();

        $this->actingAs($this->user('admin'))->delete("/roles/{$employeeRole->id}")
            ->assertSessionHas('error', 'role.inUse');
        $this->assertModelExists($employeeRole);
    }

    public function test_own_level_limits_to_own_records(): void
    {
        $me = $this->user('employee');
        $other = $this->user('employee');
        $theirs = Call::create(['caller_name' => 'X', 'phone' => '0100000', 'priority' => 'low', 'for_user_id' => $other->id,
            'logged_by' => $other->id, 'called_at' => now()]);
        $mine = Call::create(['caller_name' => 'Y', 'phone' => '0100000', 'priority' => 'low', 'for_user_id' => $me->id,
            'logged_by' => $other->id, 'called_at' => now()]);

        $this->actingAs($me)->put("/calls/{$theirs->id}", ['status' => 'done'])->assertForbidden();
        $this->actingAs($me)->put("/calls/{$mine->id}", ['status' => 'done'])->assertRedirect();
        $this->assertSame('done', $mine->fresh()->status);
    }

    public function test_nobody_can_change_their_own_role(): void
    {
        $admin = $this->user('admin');
        $this->actingAs($admin)->put("/users/{$admin->id}", [
            'name' => $admin->name, 'email' => $admin->email,
            'role_id' => Role::where('slug', 'employee')->value('id'), 'is_active' => false,
        ])->assertRedirect();

        $this->assertSame('admin', $admin->fresh()->role->slug);
        $this->assertTrue($admin->fresh()->is_active);
    }

    // ---------- On Air: tasks, contacts, meetings, home, roles ----------

    public function test_task_has_purpose_deadline_and_importance(): void
    {
        $me = $this->user();
        $this->actingAs($me)->post('/tasks', ['title' => 'Send contract'])->assertSessionHasErrors(['due_at', 'priority']);

        $this->actingAs($me)->post('/tasks', [
            'title' => 'Send contract', 'purpose' => 'Client signs before Thursday',
            'due_at' => now()->addDay()->setTime(15, 0)->format('Y-m-d\TH:i'), 'priority' => 'high',
        ])->assertSessionHas('success', 'task.saved');

        $task = Task::firstOrFail();
        $this->assertSame('Client signs before Thursday', $task->purpose);
        $this->assertSame('15:00', $task->due_at->format('H:i'));
        $this->assertSame('high', $task->priority);
        $this->assertNull($task->completed_at);
    }

    public function test_finished_task_goes_to_report_and_tells_who_assigned_it(): void
    {
        $boss = $this->user('manager');
        $worker = $this->user();
        $this->actingAs($boss)->post('/tasks', [
            'title' => 'Prepare slides', 'purpose' => 'Board meeting', 'priority' => 'urgent',
            'due_at' => now()->subHour()->format('Y-m-d\TH:i'), 'user_id' => $worker->id,
        ])->assertRedirect();
        $task = Task::firstOrFail();
        $this->assertSame($worker->id, $task->user_id);
        $this->assertSame('task', $worker->notifications()->first()->data['type']);

        $this->actingAs($worker)->put("/tasks/{$task->id}", ['done' => true])->assertSessionHas('success', 'task.finished');
        $task->refresh();
        $this->assertNotNull($task->completed_at);

        $note = $boss->notifications()->first()->data;
        $this->assertSame('task_done', $note['type']);
        $this->assertTrue($note['late']);   // deadline had passed

        // It is in today's report as finished (late), with its purpose.
        $this->actingAs($worker)->get('/reports')->assertInertia(fn (Assert $p) => $p
            ->where('report.stats.tasks_done', 1)
            ->where('report.today.tasks_done.0.title', 'Prepare slides')
            ->where('report.today.tasks_done.0.purpose', 'Board meeting')
            ->where('report.today.tasks_done.0.late', true));

        // Reopening takes it out of the report again.
        $this->actingAs($worker)->put("/tasks/{$task->id}", ['done' => false]);
        $this->assertNull($task->fresh()->completed_at);
        $this->actingAs($worker)->get('/reports')->assertInertia(fn (Assert $p) => $p->where('report.stats.tasks_done', 0));
    }

    public function test_every_call_saves_the_number_in_contacts(): void
    {
        $sec = $this->user('secretary');
        $boss = $this->user('admin');
        $call = fn ($phone, $name) => $this->actingAs($sec)->post('/calls', [
            'caller_name' => $name, 'phone' => $phone, 'company' => 'Nile Co', 'priority' => 'normal',
            'for_user_id' => $boss->id, 'called_at' => now()->format('Y-m-d\TH:i'),
        ])->assertSessionHas('success', 'call.saved');

        $call('010 1234-5678', 'Al-Mutasim Bellah');
        $call('01012345678', 'Al-Mutasim Bellah');   // same number, other spelling

        $this->assertSame(1, Contact::count());
        $contact = Contact::first();
        $this->assertSame('01012345678', $contact->phone_key);
        $this->assertSame(2, Call::where('contact_id', $contact->id)->count());

        // Typing part of the number or the name finds it.
        $this->actingAs($sec)->getJson('/contacts/lookup?q=1234')->assertOk()->assertJsonPath('0.name', 'Al-Mutasim Bellah');
        $this->actingAs($sec)->getJson('/contacts/lookup?q=Mutasim')->assertOk()->assertJsonCount(1);
        $this->actingAs($sec)->get('/calls?contact='.$contact->id)->assertInertia(fn (Assert $p) => $p->has('calls.data', 2)->where('contact.id', $contact->id));
    }

    public function test_contacts_permissions_and_duplicates(): void
    {
        $emp = $this->user();
        $this->actingAs($emp)->post('/contacts', ['name' => 'Al-Mutasim Bellah', 'phone' => '01000000001'])->assertSessionHas('success', 'contact.saved');
        $this->actingAs($emp)->post('/contacts', ['name' => 'Copy', 'phone' => '0100 000 0001'])->assertSessionHasErrors('phone_key');

        $contact = Contact::first();
        $this->actingAs($emp)->get('/contacts?q=Mutasim')->assertOk()->assertInertia(fn (Assert $p) => $p->has('contacts.data', 1)->where('can.delete', false));
        $this->actingAs($emp)->delete("/contacts/{$contact->id}")->assertForbidden();
        $this->actingAs($emp)->post('/contacts/import', [])->assertForbidden();
        $this->actingAs($this->user('secretary'))->delete("/contacts/{$contact->id}")->assertSessionHas('success', 'contact.deleted');
    }

    public function test_import_contacts_from_excel(): void
    {
        Contact::create(['name' => 'Old name', 'phone' => '01011111111']);
        $path = tempnam(sys_get_temp_dir(), 'imp').'.xlsx';
        $w = new XlsxWriter;
        $w->openToFile($path);
        $w->addRow(Row::fromValues(['الاسم', 'الرقم', 'الشركة', 'ملاحظات']));        // Arabic headers
        $w->addRow(Row::fromValues(['Al-Mutasim Bellah', 1022222222, 'On Air', 'VIP']));  // typed as a number: leading 0 lost
        $w->addRow(Row::fromValues(['New name', '010-1111-1111', '', '']));               // existing number → updated
        $w->addRow(Row::fromValues(['', '01033333333']));                                 // no name → skipped
        $w->addRow(Row::fromValues(['Bad number', 'abc']));                               // skipped
        $w->close();

        $file = new UploadedFile($path, 'contacts.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);
        $this->actingAs($this->user('secretary'))->post('/contacts/import', ['file' => $file])
            ->assertSessionHas('import', fn ($r) => $r['added'] === 1 && $r['updated'] === 1 && $r['skipped'] === [4, 5]);

        $this->assertSame('01022222222', Contact::where('name', 'Al-Mutasim Bellah')->value('phone'));
        $this->assertSame('New name', Contact::where('phone_key', '01011111111')->value('name'));
        $this->assertSame(2, Contact::count());

        $this->actingAs($this->user('secretary'))->get('/contacts/template')->assertOk()->assertDownload('contacts-template.xlsx');
    }

    public function test_meeting_needs_only_a_start_time(): void
    {
        $me = $this->user();
        $this->actingAs($me)->post('/meetings', [
            'title' => 'Kick-off', 'starts_at' => now()->addHours(2)->format('Y-m-d\TH:i'), 'color' => 'green', 'remind_minutes' => 15,
        ])->assertSessionHas('success', 'meeting.saved');
        $m = Meeting::firstOrFail();
        $this->assertNull($m->ends_at);

        $this->actingAs($me)->get('/meetings')->assertInertia(fn (Assert $p) => $p->has('meetings.data', 1)->where('meetings.data.0.title', 'Kick-off'));
        $this->actingAs($me)->get('/meetings?when=past')->assertInertia(fn (Assert $p) => $p->has('meetings.data', 0));
    }

    public function test_home_shows_my_tasks_calls_and_meetings(): void
    {
        $me = $this->user();
        Task::create(['user_id' => $me->id, 'created_by' => $me->id, 'title' => 'Mine', 'due_at' => now()->addDay(), 'priority' => 'normal']);
        Task::create(['user_id' => $this->user()->id, 'created_by' => $me->id, 'title' => 'Not mine', 'due_at' => now(), 'priority' => 'normal']);
        Meeting::create(['title' => 'Later today', 'starts_at' => now()->addHour(), 'color' => 'blue', 'owner_id' => $me->id, 'created_by' => $me->id]);

        $this->actingAs($me)->get('/')->assertOk()->assertInertia(fn (Assert $p) => $p->component('Home')
            ->has('tasks', 1)->where('tasks.0.title', 'Mine')->has('calls', 0)->has('meetings', 1));
        $this->actingAs($me)->get('/today')->assertOk()->assertInertia(fn (Assert $p) => $p->component('Today')->where('tasksOpen', 1));
    }

    public function test_four_roles_exist(): void
    {
        $this->assertEqualsCanonicalizing(['admin', 'manager', 'secretary', 'employee'], Role::pluck('slug')->all());
        $this->assertSame('Super admin', Role::where('slug', 'admin')->value('name'));
        $manager = $this->user('manager');
        $this->assertTrue($manager->mayAll('reports.view'));
        $this->assertFalse($manager->may('users.view'));
    }

    public function test_super_admin_gives_one_person_extra_permissions(): void
    {
        $admin = $this->user('admin');
        $emp = $this->user();
        $other = $this->user();
        Call::create(['caller_name' => 'X', 'phone' => '0100000000', 'priority' => 'normal', 'status' => 'pending',
            'for_user_id' => $other->id, 'logged_by' => $other->id, 'called_at' => now()]);

        $this->actingAs($emp)->get('/calls?user='.$other->id)->assertInertia(fn (Assert $p) => $p->has('calls.data', 0));

        $payload = fn (array $perms) => [
            'name' => $emp->name, 'email' => $emp->email, 'role_id' => $emp->role_id, 'is_active' => true, 'permissions' => $perms,
        ];
        $this->actingAs($admin)->put("/users/{$emp->id}", $payload(['calls' => ['view' => 'all'], 'meetings' => ['view' => 'own']]))
            ->assertSessionHas('success', 'user.updated');
        // Only the real change is stored ("own" is already what the role gives).
        $this->assertSame(['calls.view' => 'all'], $emp->fresh()->permissions);
        $this->actingAs($emp->fresh())->get('/calls?user='.$other->id)->assertInertia(fn (Assert $p) => $p->has('calls.data', 1));

        // People who can't manage roles can't hand out permissions, and nobody can change their own.
        $sec = $this->user('secretary', ['permissions' => ['users.view' => 'all', 'users.edit' => 'all']]);
        $this->actingAs($sec)->put("/users/{$emp->id}", $payload(['users' => ['edit' => 'all']]));
        $this->assertSame(['calls.view' => 'all'], $emp->fresh()->permissions);
        $this->actingAs($emp->fresh())->put("/users/{$emp->id}", $payload(['roles' => ['manage' => 'all']]))->assertForbidden();
    }

    public function test_last_super_admin_cannot_be_removed(): void
    {
        $admin = $this->user('admin');
        $second = $this->user('admin');
        $employeeRole = Role::where('slug', 'employee')->value('id');

        // With two admins, one can be demoted…
        $this->actingAs($admin)->put("/users/{$second->id}", ['name' => $second->name, 'email' => $second->email, 'role_id' => $employeeRole, 'is_active' => true])
            ->assertSessionHas('success', 'user.updated');
        // …but the last one can never be demoted or deactivated (by someone with user rights).
        $hr = $this->user('employee', ['permissions' => ['users.view' => 'all', 'users.edit' => 'all', 'users.delete' => 'all']]);
        $this->actingAs($hr)->put("/users/{$admin->id}", ['name' => $admin->name, 'email' => $admin->email, 'role_id' => $employeeRole, 'is_active' => true])
            ->assertSessionHas('error', 'user.lastAdmin');
        $this->actingAs($hr)->delete("/users/{$admin->id}")->assertSessionHas('error', 'user.lastAdmin');
        $this->assertTrue($admin->fresh()->isSuperAdmin() && $admin->fresh()->is_active);
    }

    // ---------- Automatic Busy during meetings ----------

    public function test_meeting_start_sets_people_busy_then_back_to_available(): void
    {
        $this->travelTo(now()->setTime(10, 0));     // fixed morning time: "+2 hours" must not cross midnight
        $owner = $this->user('employee', ['status' => 'available', 'locale' => 'en']);
        $guest = $this->user('employee', ['status' => 'available', 'locale' => 'ar']);
        $dnd = $this->user('employee', ['status' => 'dnd']);
        $outsider = $this->user('employee', ['status' => 'available']);
        $m = Meeting::create(['title' => 'Budget', 'starts_at' => now()->subMinute(), 'color' => 'blue',
            'owner_id' => $owner->id, 'created_by' => $owner->id]);
        $m->attendees()->sync([$guest->id, $dnd->id]);

        $this->artisan('office:meeting-status')->assertSuccessful();

        $this->assertSame('busy', $owner->fresh()->status);
        $this->assertSame('In a meeting: Budget', $owner->fresh()->status_message);
        $this->assertSame('في اجتماع: Budget', $guest->fresh()->status_message);
        $this->assertSame('dnd', $dnd->fresh()->status);            // never overrides Do not disturb
        $this->assertSame('available', $outsider->fresh()->status); // not in the meeting
        $this->assertNotNull($m->fresh()->status_applied_at);

        // Runs every minute but applies once: someone who sets themselves Available stays Available.
        $this->actingAs($guest->fresh())->post('/status', ['status' => 'available'])->assertRedirect();
        $this->assertNull($guest->fresh()->auto_status_until);
        $this->artisan('office:meeting-status')->expectsOutputToContain('Busy: 0');
        $this->assertSame('available', $guest->fresh()->status);

        // Time alone doesn't end it (meetings have no end time)…
        $this->travel(2)->hours();
        $this->artisan('office:meeting-status');
        $this->assertSame('busy', $owner->fresh()->status);

        // …"Meeting done" does: end time stamped, everyone it made Busy is Available again.
        $this->actingAs($outsider)->post("/meetings/{$m->id}/done")->assertForbidden();
        $this->actingAs($guest->fresh())->post("/meetings/{$m->id}/done")->assertSessionHas('success', 'meeting.done');
        $this->assertNotNull($m->fresh()->ends_at);
        $this->assertSame('available', $owner->fresh()->status);
        $this->assertNull($owner->fresh()->status_message);
        $this->assertNull($owner->fresh()->auto_meeting_id);
        $this->assertSame('dnd', $dnd->fresh()->status);
    }

    public function test_automatic_busy_ends_at_midnight_if_nobody_marks_done(): void
    {
        $this->travelTo(now()->setTime(15, 0));
        $me = $this->user('employee', ['status' => 'available']);
        Meeting::create(['title' => 'Long one', 'starts_at' => now()->subMinute(), 'color' => 'blue', 'owner_id' => $me->id, 'created_by' => $me->id]);
        $this->artisan('office:meeting-status');
        $this->assertSame('busy', $me->fresh()->status);

        $this->travelTo(now()->addDay()->setTime(0, 1));
        $this->artisan('office:meeting-status');
        $this->assertSame('available', $me->fresh()->status);
    }

    public function test_future_meeting_cannot_be_marked_done(): void
    {
        $me = $this->user();
        $m = Meeting::create(['title' => 'Tomorrow', 'starts_at' => now()->addDay(), 'color' => 'blue', 'owner_id' => $me->id, 'created_by' => $me->id]);
        $this->actingAs($me)->post("/meetings/{$m->id}/done")->assertStatus(422);
        $this->assertNull($m->fresh()->ends_at);
    }

    public function test_manual_busy_is_never_undone_and_future_meetings_wait(): void
    {
        $me = $this->user('employee', ['status' => 'busy', 'status_message' => 'Writing report']);
        Meeting::create(['title' => 'Later', 'starts_at' => now()->addMinutes(30), 'color' => 'blue', 'owner_id' => $me->id, 'created_by' => $me->id]);
        Meeting::create(['title' => 'Now', 'starts_at' => now()->subMinutes(2), 'color' => 'blue', 'owner_id' => $me->id, 'created_by' => $me->id]);

        $this->artisan('office:meeting-status');
        $this->travel(2)->hours();
        $this->artisan('office:meeting-status');

        // Their own Busy (with their own note) is left alone the whole time.
        $this->assertSame('busy', $me->fresh()->status);
        $this->assertSame('Writing report', $me->fresh()->status_message);
    }

    public function test_moving_a_meeting_applies_busy_again(): void
    {
        $me = $this->user('employee', ['status' => 'available']);
        $m = Meeting::create(['title' => 'Sync', 'starts_at' => now()->subMinute(), 'color' => 'blue', 'owner_id' => $me->id, 'created_by' => $me->id]);
        $this->artisan('office:meeting-status');
        $this->assertNotNull($m->fresh()->status_applied_at);

        $m->update(['starts_at' => now()->addHour()]);
        $this->assertNull($m->fresh()->status_applied_at);
    }

    /* ---------- Board register (مجلس الإدارة) ---------- */

    private function boardUser(): User
    {
        $all = ['board.view' => 'all', 'board.create' => 'all', 'board.edit' => 'all', 'board.delete' => 'all', 'board.import' => 'all'];

        return $this->user('employee', ['permissions' => $all]);
    }

    public function test_board_is_hidden_from_everyone_without_the_permission(): void
    {
        $item = BoardItem::create(['type' => 'decision', 'subject' => 'Secret']);
        foreach (['employee', 'secretary', 'manager'] as $role) {
            $u = $this->user($role);
            $this->assertSame('none', $u->level('board.view'));
            $this->actingAs($u)->get('/board')->assertForbidden();
            $this->actingAs($u)->get('/board/export')->assertForbidden();
            $this->actingAs($u)->post('/board', ['type' => 'memo', 'subject' => 'x'])->assertForbidden();
            $this->actingAs($u)->delete("/board/{$item->id}")->assertForbidden();
        }
        $this->actingAs($this->user('admin'))->get('/board')->assertOk()
            ->assertInertia(fn (Assert $p) => $p->component('Board')->where('can.create', true));
    }

    public function test_board_crud_for_a_person_given_the_permission(): void
    {
        $me = $this->boardUser();
        BoardItem::create(['type' => 'memo', 'subject' => 'First', 'serial' => 41]);

        $this->actingAs($me)->post('/board', [
            'type' => 'decision', 'subtype' => 'ندب', 'subject' => 'ندب الطيار Al-Mutasim Bellah', 'delivered_at' => '2026-11-29',
            'received_at' => '2026-11-30', 'number' => '1678', 'notes' => '',
        ])->assertSessionHas('success', 'board.saved');
        $item = BoardItem::where('number', '1678')->firstOrFail();
        $this->assertSame(42, $item->serial);                    // numbered after the last one
        $this->assertNull($item->notes);
        $this->assertSame($me->id, $item->created_by);

        $this->actingAs($me)->put("/board/{$item->id}", ['type' => 'loan', 'subject' => 'Changed', 'number' => 'سحب'])
            ->assertSessionHas('success', 'board.updated');
        $fresh = $item->fresh();
        $this->assertSame(['loan', 'Changed', 'سحب', 42], [$fresh->type, $fresh->subject, $fresh->number, $fresh->serial]);

        $this->actingAs($me)->post('/board', ['type' => 'other', 'subject' => ''])->assertSessionHasErrors(['type', 'subject']);

        $this->actingAs($me)->delete("/board/{$item->id}")->assertSessionHas('success', 'board.deleted');
        $this->assertSame(1, BoardItem::count());
    }

    public function test_board_search_filters_and_export(): void
    {
        $me = $this->boardUser();
        BoardItem::create(['type' => 'decision', 'subject' => 'ندب كريم', 'received_at' => '2026-01-01', 'number' => '3']);
        BoardItem::create(['type' => 'memo', 'subtype' => 'علاج', 'subject' => 'ياسر سلامة', 'received_at' => '2026-02-10']);
        BoardItem::create(['type' => 'memo', 'subject' => 'ندب هاني', 'received_at' => '2026-03-05']);

        $this->actingAs($me)->get('/board?q=ندب')->assertInertia(fn (Assert $p) => $p->where('items.total', 2));
        $this->actingAs($me)->get('/board?q=علاج')->assertInertia(fn (Assert $p) => $p->where('items.total', 1));
        $this->actingAs($me)->get('/board?type=memo&from=2026-03-01')
            ->assertInertia(fn (Assert $p) => $p->where('items.total', 1)->where('items.data.0.subject', 'ندب هاني')->where('counts.memo', 2));

        $res = $this->actingAs($me)->get('/board/export?q=ندب');
        $res->assertOk()->assertDownload('board-'.now()->format('Y-m-d').'.xlsx');
        $reader = new XlsxReader;
        $reader->open($res->baseResponse->getFile()->getPathname());
        $rows = [];
        foreach ($reader->getSheetIterator() as $sheet) {
            foreach ($sheet->getRowIterator() as $row) {
                $rows[] = $row->toArray();
            }
        }
        $reader->close();
        $this->assertSame('الموضوع', $rows[0][3]);
        $this->assertCount(3, $rows);                             // header + 2 matching rows
        $this->assertSame(['قرار', 'ندب كريم', 3], [$rows[1][1], $rows[1][3], $rows[1][6]]);
        $this->assertSame('2026-01-01', $rows[1][5]->format('Y-m-d'));
    }

    public function test_board_import_reads_the_old_sheet_layout(): void
    {
        $path = tempnam(sys_get_temp_dir(), 'brd').'.xlsx';
        $w = new XlsxWriter;
        $w->openToFile($path);
        // Same layout as the office sheet: empty column, "#" and category without titles.
        $w->addRow(Row::fromValues(['', '', '', 'الموضوعات', 'تاريخ تسليم للامانة', 'تاريخ ورودها', 'رقم القرار/المذكرة', 'ملاحظات']));
        $w->addRow(Row::fromValues(['', 1, 'مذكرة قيادات', 'Al-Mutasim Bellah - مدير عام', new DateTimeImmutable('2025-12-29'), new DateTimeImmutable('2026-01-01'), 16734, '']));
        $w->addRow(Row::fromValues(['', 2, 'قرار ', 'انهاء ندب', '30/12/2025', '01/01/2026', 3, 'صادر امانة عامة']));
        $w->addRow(Row::fromValues(['', 3, 'اعارة', 'إعارة أخصائي', '', '', 'سحب', '']));
        $w->addRow(Row::fromValues(['', 4, 'رقابة', 'تقرير رقابة', '', '', '', '']));
        $w->addRow(Row::fromValues(['', 5, '', '', '', '', '', '']));          // empty numbered line: ignored
        $w->close();

        $file = new UploadedFile($path, 'board.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', null, true);
        $this->actingAs($this->boardUser())->post('/board/import', ['file' => $file])
            ->assertSessionHas('import', fn ($r) => $r['added'] === 4 && $r['skipped_count'] === 0);

        $rows = BoardItem::orderBy('serial')->get();
        $this->assertSame([['memo', 'قيادات'], ['decision', null], ['loan', null], ['memo', 'رقابة']], $rows->map(fn ($i) => [$i->type, $i->subtype])->all());
        $this->assertSame(['2025-12-29', '2026-01-01'], [$rows[0]->delivered_at->toDateString(), $rows[0]->received_at->toDateString()]);
        $this->assertSame(['2025-12-30', '3', 'صادر امانة عامة'], [$rows[1]->delivered_at->toDateString(), $rows[1]->number, $rows[1]->notes]);
        $this->assertSame('سحب', $rows[2]->number);

        $this->actingAs($this->user('secretary'))->post('/board/import', ['file' => $file])->assertForbidden();
    }

    public function test_only_super_admin_manages_board_categories(): void
    {
        $boardUser = $this->boardUser();
        foreach ([$boardUser, $this->user('secretary'), $this->user('manager')] as $u) {
            $this->actingAs($u)->post('/board-categories', ['name' => 'رقابة', 'color' => 'rose'])->assertForbidden();
            $this->actingAs($u)->get('/settings')->assertInertia(fn (Assert $p) => $p->where('boardCategories', null));
        }

        $admin = $this->user('admin');
        $this->actingAs($admin)->post('/board-categories', ['name' => 'رقابة', 'name_en' => 'Audit', 'color' => 'rose'])
            ->assertSessionHas('success', 'boardCategory.saved');
        $this->actingAs($admin)->post('/board-categories', ['name' => 'رقابة', 'color' => 'pink'])->assertSessionHasErrors(['name', 'color']);
        $cat = BoardCategory::where('name', 'رقابة')->firstOrFail();
        $this->actingAs($admin)->get('/settings')->assertInertia(fn (Assert $p) => $p->has('boardCategories', 4)->where('boardCategories.3.name_en', 'Audit'));

        // The new category works in the form, the filters and the export.
        $this->actingAs($boardUser)->post('/board', ['type' => $cat->key, 'subject' => 'تقرير الرقابة'])->assertSessionHas('success', 'board.saved');
        $this->actingAs($boardUser)->get('/board?type='.$cat->key)->assertInertia(fn (Assert $p) => $p->where('items.total', 1)->has('categories', 4));
        $this->actingAs($admin)->put("/board-categories/{$cat->id}", ['name' => 'رقابة إدارية', 'color' => 'teal'])->assertSessionHas('success', 'boardCategory.updated');
        $this->assertSame('teal', $cat->fresh()->color);
    }

    public function test_deleting_a_used_board_category_moves_its_items(): void
    {
        $admin = $this->user('admin');
        $cat = BoardCategory::create(['name' => 'رقابة', 'color' => 'rose']);
        BoardItem::create(['type' => $cat->key, 'subject' => 'A']);
        BoardItem::create(['type' => $cat->key, 'subject' => 'B']);

        $this->actingAs($admin)->delete("/board-categories/{$cat->id}")->assertSessionHasErrors('move_to');
        $this->actingAs($admin)->delete("/board-categories/{$cat->id}", ['move_to' => $cat->key])->assertSessionHasErrors('move_to');
        $this->actingAs($admin)->delete("/board-categories/{$cat->id}", ['move_to' => 'memo'])->assertSessionHas('success', 'boardCategory.deleted');
        $this->assertSame(2, BoardItem::where('type', 'memo')->count());
        $this->assertNull($cat->fresh());

        // Never the last one.
        BoardCategory::whereNotIn('key', ['memo'])->delete();
        $this->actingAs($admin)->delete('/board-categories/'.BoardCategory::first()->id)->assertSessionHas('error', 'boardCategory.last');
    }

    public function test_board_import_uses_added_categories(): void
    {
        BoardCategory::create(['name' => 'رقابة', 'color' => 'rose']);
        BoardCategory::create(['name' => 'مذكرة ندب', 'color' => 'teal']);
        $this->assertSame([BoardCategory::where('name', 'رقابة')->value('key'), 'سنوية'], BoardItem::splitCategory('رقابة سنوية'));
        $this->assertSame([BoardCategory::where('name', 'مذكرة ندب')->value('key'), null], BoardItem::splitCategory('مذكره ندب'));
        $this->assertSame(['memo', 'قيادات'], BoardItem::splitCategory('مذكرة قيادات'));
        $this->assertSame(['loan', null], BoardItem::splitCategory('اعاره'));
        $this->assertSame(['memo', 'وكيل دائم'], BoardItem::splitCategory('وكيل دائم'));
    }

    public function test_new_board_category_takes_old_items_with_that_subtype(): void
    {
        $admin = $this->user('admin');
        BoardItem::create(['type' => 'memo', 'subtype' => 'رقابة', 'subject' => 'A']);
        BoardItem::create(['type' => 'memo', 'subtype' => 'رقابه', 'subject' => 'B']);          // other spelling
        BoardItem::create(['type' => 'decision', 'subtype' => 'رقابة', 'subject' => 'C']);
        BoardItem::create(['type' => 'memo', 'subtype' => 'رقابة مالية', 'subject' => 'D']);    // not the same sub-type
        BoardItem::create(['type' => 'memo', 'subtype' => 'قيادات', 'subject' => 'E']);

        $this->actingAs($admin)->get('/settings')->assertInertia(fn (Assert $p) => $p->has('subtypeGroups', 5));

        // Unticked: nothing moves.
        $this->actingAs($admin)->post('/board-categories', ['name' => 'رقابة', 'color' => 'rose', 'move_matching' => false])
            ->assertSessionHas('success', 'boardCategory.saved');
        $cat = BoardCategory::where('name', 'رقابة')->firstOrFail();
        $this->assertSame(0, BoardItem::where('type', $cat->key)->count());

        // Ticked (on edit too): A, B and C move and lose the sub-type; D and E stay.
        $this->actingAs($admin)->put("/board-categories/{$cat->id}", ['name' => 'رقابة', 'color' => 'rose', 'move_matching' => true])
            ->assertSessionHas('success', 'boardCategory.moved');
        $this->assertEqualsCanonicalizing(['A', 'B', 'C'], BoardItem::where('type', $cat->key)->pluck('subject')->all());
        $this->assertSame(0, BoardItem::where('type', $cat->key)->whereNotNull('subtype')->count());
        $this->assertSame('memo', BoardItem::where('subject', 'D')->value('type'));

        // "مذكرة قيادات" = category memo + sub-type قيادات.
        $this->actingAs($admin)->post('/board-categories', ['name' => 'مذكرة قيادات', 'color' => 'teal', 'move_matching' => true])
            ->assertSessionHas('success', 'boardCategory.moved');
        $this->assertSame(BoardCategory::where('name', 'مذكرة قيادات')->value('key'), BoardItem::where('subject', 'E')->value('type'));
    }

    public function test_board_search_ignores_arabic_letter_variants(): void
    {
        $me = $this->boardUser();
        BoardItem::create(['type' => 'memo', 'subject' => 'ندب أحمد إبراهيم إلى السلطة']);
        BoardItem::create(['type' => 'memo', 'subject' => 'مستشفى الطيران', 'number' => '1678']);
        BoardItem::create(['type' => 'memo', 'subject' => 'آخر']);

        foreach (['أحمد', 'احمد', 'إحمد', 'آحمد', 'ابراهيم', 'السلطه', 'اِبْرَاهِيم', 'مستشفي', '١٦٧٨', 'ندب احمد'] as $q) {
            $this->actingAs($me)->get('/board?q='.urlencode($q))->assertInertia(fn (Assert $p) => $p->where('items.total', 1), "search: {$q}");
        }
        $this->actingAs($me)->get('/board?q=100%25')->assertInertia(fn (Assert $p) => $p->where('items.total', 0));   // % is literal
    }

    public function test_categories_without_subtypes_drop_the_subtype(): void
    {
        $me = $this->boardUser();
        $this->assertFalse(BoardCategory::where('key', 'decision')->value('has_subtypes'));
        $this->actingAs($me)->post('/board', ['type' => 'decision', 'subtype' => 'ندب', 'subject' => 'قرار ندب'])->assertSessionHas('success');
        $this->assertNull(BoardItem::where('subject', 'قرار ندب')->value('subtype'));
        $this->actingAs($me)->post('/board', ['type' => 'memo', 'subtype' => 'ندب', 'subject' => 'مذكرة ندب'])->assertSessionHas('success');
        $this->assertSame('ندب', BoardItem::where('subject', 'مذكرة ندب')->value('subtype'));

        // The Super admin switches it per category.
        $admin = $this->user('admin');
        $memo = BoardCategory::where('key', 'memo')->first();
        $this->actingAs($admin)->put("/board-categories/{$memo->id}", ['name' => 'مذكرة', 'color' => 'sky', 'has_subtypes' => false])->assertSessionHas('success');
        $this->assertFalse($memo->fresh()->has_subtypes);
        $this->actingAs($admin)->post('/board-categories', ['name' => 'رقابة', 'color' => 'rose'])->assertSessionHas('success');
        $this->assertTrue(BoardCategory::where('name', 'رقابة')->value('has_subtypes'));     // on by default
    }

    public function test_board_search_matches_all_words_in_any_order_closest_first(): void
    {
        $me = $this->boardUser();
        BoardItem::create(['type' => 'memo', 'subject' => 'تجديد ندب الطيار محمد للسلطة', 'serial' => 1]);
        BoardItem::create(['type' => 'memo', 'subject' => 'الطيار أحمد', 'notes' => 'ندب', 'serial' => 2]);   // words in different fields
        BoardItem::create(['type' => 'memo', 'subject' => 'ندب الطيار علي', 'serial' => 3]);
        BoardItem::create(['type' => 'memo', 'subject' => 'سند صرف', 'serial' => 4]);
        BoardItem::create(['type' => 'memo', 'subject' => 'ندب موظف', 'serial' => 5]);

        $this->actingAs($me)->get('/board?q='.urlencode('الطيار ندب'))->assertInertia(fn (Assert $p) => $p->where('items.total', 3)
            ->where('items.data.0.subject', 'ندب الطيار علي'));                       // starts with a searched word
        $this->actingAs($me)->get('/board?q='.urlencode('ندب السلطه الطيار'))->assertInertia(fn (Assert $p) => $p->where('items.total', 1));
        // One letter already narrows; words that start with it come before matches inside a word.
        $this->actingAs($me)->get('/board?q='.urlencode('ند'))->assertInertia(fn (Assert $p) => $p->where('items.total', 5)
            ->where('items.data.4.subject', 'سند صرف'));
        $this->actingAs($me)->get('/board?q=3')->assertInertia(fn (Assert $p) => $p->where('items.data.0.serial', 3));
    }
}
