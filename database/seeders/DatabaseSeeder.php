<?php

namespace Database\Seeders;

use App\Models\Announcement;
use App\Models\Call;
use App\Models\Meeting;
use App\Models\Role;
use App\Models\Task;
use App\Models\User;
use Illuminate\Database\Seeder;

/**
 * Demo data. Every demo account uses the password: Office@2026
 */
class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        $password = 'Office@2026';
        // Roles (admin / secretary / employee) are created by the roles migration.
        $role = Role::pluck('id', 'slug');

        $admin = User::create([
            'name' => 'Omar Hassan', 'email' => 'admin@office.test', 'password' => $password,
            'role_id' => $role['admin'], 'job_title' => 'General Manager', 'phone' => '01000000001', 'locale' => 'ar',
        ]);
        $secretary = User::create([
            'name' => 'Mona Adel', 'email' => 'secretary@office.test', 'password' => $password,
            'role_id' => $role['secretary'], 'job_title' => 'Executive Secretary', 'phone' => '01000000002', 'locale' => 'ar',
        ]);
        $employees = collect([
            ['Karim Fathy', 'karim@office.test', 'Sales Manager', 'busy'],
            ['Salma Nabil', 'salma@office.test', 'HR Specialist', 'available'],
            ['Youssef Ali', 'youssef@office.test', 'Finance Lead', 'dnd'],
            ['Nour Samir', 'nour@office.test', 'Project Coordinator', 'available'],
        ])->map(fn ($e, $i) => User::create([
            'name' => $e[0], 'email' => $e[1], 'password' => $password, 'role_id' => $role['employee'],
            'job_title' => $e[2], 'status' => $e[3], 'phone' => '0100000001'.$i, 'locale' => 'ar',
        ]));

        $admin->update(['default_helper_id' => $secretary->id]);
        $employees->each(fn ($u) => $u->update(['default_helper_id' => $secretary->id]));
        $secretary->update(['default_helper_id' => $admin->id]);

        $everyone = collect([$admin, $secretary])->merge($employees);
        $today = now()->startOfDay();

        $meetings = [
            [$admin, 'Board weekly sync', 0, 10, 60, 'blue', 'Board room', [$employees[0], $employees[2]]],
            [$admin, 'Client: Nile Logistics', 0, 13, 45, 'violet', 'Meeting room 2', [$employees[0]]],
            [$employees[0], 'Sales pipeline review', 0, 15, 30, 'green', 'Sales office', [$employees[3]]],
            [$admin, 'Budget planning Q1', 1, 9, 90, 'amber', 'Finance office', [$employees[2]]],
            [$employees[1], 'Interviews: frontend role', 1, 11, 120, 'rose', 'HR room', [$admin]],
            [$admin, 'Partner call: Cairo Bank', 1, 14, 30, 'teal', 'Online', []],
            [$employees[3], 'Project kickoff', 2, 10, 60, 'blue', 'Main hall', [$employees[0], $employees[1]]],
            [$admin, 'Monthly all-hands', -1, 12, 60, 'violet', 'Main hall', $employees->all()],
        ];

        foreach ($meetings as [$owner, $title, $day, $hour, $mins, $color, $loc, $attendees]) {
            $start = $today->copy()->addDays($day)->setTime($hour, 0);
            $m = Meeting::create([
                'title' => $title, 'location' => $loc, 'color' => $color,
                'starts_at' => $start, 'ends_at' => $start->copy()->addMinutes($mins),
                'owner_id' => $owner->id, 'created_by' => $secretary->id,
                'description' => 'Prepared by the secretary office.',
            ]);
            $m->attendees()->sync(collect($attendees)->pluck('id'));
        }

        $calls = [
            ['Ahmed Mostafa', '01223456789', 'Nile Logistics', 'Wants to confirm the contract signing date.', 'high', $admin],
            ['Hala Ibrahim', '01112223334', 'Cairo Bank', 'Call back about the credit facility.', 'urgent', $admin],
            ['Tarek Saeed', '01001112223', null, 'Asked about the open sales position.', 'normal', $employees[0]],
            ['Dina Farouk', '01556667778', 'Delta Supplies', 'Invoice #2291 question.', 'low', $employees[2]],
        ];
        foreach ($calls as $i => [$name, $phone, $company, $notes, $priority, $for]) {
            Call::create([
                'caller_name' => $name, 'phone' => $phone, 'company' => $company, 'notes' => $notes,
                'priority' => $priority, 'for_user_id' => $for->id, 'logged_by' => $secretary->id,
                'called_at' => now()->subMinutes(30 + $i * 50), 'status' => $i === 3 ? 'done' : 'pending',
            ]);
        }

        foreach ($everyone as $u) {
            Task::create(['user_id' => $u->id, 'created_by' => $u->id, 'title' => 'Review tomorrow agenda',
                'due_date' => $today->copy()->addDay(), 'priority' => 'normal']);
        }
        Task::create(['user_id' => $admin->id, 'created_by' => $secretary->id, 'title' => 'Sign Nile Logistics contract',
            'due_date' => $today->copy()->addDay(), 'priority' => 'high']);
        Task::create(['user_id' => $admin->id, 'created_by' => $admin->id, 'title' => 'Approve November payroll',
            'due_date' => $today, 'priority' => 'urgent', 'done' => true]);

        Announcement::create(['sender_id' => $admin->id, 'title' => 'Welcome to Pingo',
            'body' => 'All meetings and calls are now tracked here. Keep your status up to date.', 'level' => 'info']);
        Announcement::create(['sender_id' => $secretary->id, 'title' => 'Fire drill at 2:00 PM',
            'body' => 'Please gather at the main entrance when the alarm sounds.', 'level' => 'important']);
    }
}
