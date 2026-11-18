<?php

namespace Tests\Feature;

use App\Models\Call;
use App\Models\HelpRequest;
use App\Models\Meeting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OfficeDeskTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $role = 'employee', array $attrs = []): User
    {
        return User::factory()->create(['role' => $role, ...$attrs]);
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
        foreach (['/', '/calendar', '/calls', '/announcements', '/reports', '/settings', '/users'] as $url) {
            $this->actingAs($admin)->get($url)->assertOk();
        }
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

    public function test_employee_only_sees_own_calendar_feed(): void
    {
        $a = $this->user();
        $b = $this->user();
        Meeting::create(['title' => 'B only', 'starts_at' => now(), 'ends_at' => now()->addHour(),
            'color' => 'blue', 'owner_id' => $b->id, 'created_by' => $b->id]);

        $this->actingAs($a)->getJson('/calendar/events?start='.now()->subDay()->toDateString().'&end='.now()->addDay()->toDateString().'&user='.$b->id)
            ->assertOk()->assertJsonCount(0);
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
}
