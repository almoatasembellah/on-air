<?php

use App\Models\Role;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * On Air update:
 *  - Tasks get a purpose, a deadline with a time (due_at) and the moment they were finished (completed_at).
 *  - Meetings only need a start time (ends_at becomes optional).
 *  - A shared phone directory (contacts), filled from calls, by hand or from an Excel sheet.
 *  - Roles: Super admin / Manager / Secretary / Employee, plus extra permissions per person (users.permissions).
 */
return new class extends Migration
{
    public function up(): void
    {
        // ---- Tasks
        Schema::table('tasks', function (Blueprint $table) {
            $table->text('purpose')->nullable()->after('title');
            $table->dateTime('due_at')->nullable()->after('purpose')->index();
            $table->timestamp('completed_at')->nullable()->after('done')->index();
        });
        DB::table('tasks')->update([
            'due_at' => DB::raw("TIMESTAMP(due_date, '17:00:00')"),
            'completed_at' => DB::raw('CASE WHEN done = 1 THEN updated_at ELSE NULL END'),
        ]);
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropIndex(['due_date']);
            $table->dropColumn('due_date');
        });

        // ---- Meetings: start time only
        Schema::table('meetings', function (Blueprint $table) {
            $table->dateTime('ends_at')->nullable()->change();
        });

        // ---- Phone directory
        Schema::create('contacts', function (Blueprint $table) {
            $table->id();
            $table->string('name');
            $table->string('phone', 30);
            $table->string('phone_key', 30)->unique();   // digits only, used to find duplicates
            $table->string('company')->nullable();
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('last_call_at')->nullable();
            $table->timestamps();
            $table->index('name');
        });

        Schema::table('calls', function (Blueprint $table) {
            $table->foreignId('contact_id')->nullable()->after('id')->constrained()->nullOnDelete();
        });

        // Numbers already in the call log become contacts (latest name wins) and get linked.
        $ids = [];
        foreach (DB::table('calls')->orderByDesc('called_at')->get() as $call) {
            $key = preg_replace('/\D+/', '', $call->phone);
            if ($key === '') {
                continue;
            }
            $ids[$key] ??= DB::table('contacts')->insertGetId([
                'name' => $call->caller_name, 'phone' => $call->phone, 'phone_key' => $key,
                'company' => $call->company, 'created_by' => $call->logged_by,
                'last_call_at' => $call->called_at, 'created_at' => now(), 'updated_at' => now(),
            ]);
            DB::table('calls')->where('id', $call->id)->update(['contact_id' => $ids[$key]]);
        }

        // ---- Roles
        Schema::table('users', function (Blueprint $table) {
            $table->json('permissions')->nullable()->after('role_id');   // per-person overrides on top of the role
        });

        $defaults = config('permissions.defaults');
        DB::table('roles')->where('slug', 'admin')->update(['name' => $defaults['admin']['name']]);

        foreach ($defaults as $slug => $def) {
            $role = DB::table('roles')->where('slug', $slug)->first();
            if (! $role) {
                DB::table('roles')->insert([
                    'name' => $def['name'], 'slug' => $slug, 'color' => $def['color'], 'is_system' => $def['is_system'],
                    'permissions' => json_encode(Role::expand($def['permissions'])),
                    'created_at' => now(), 'updated_at' => now(),
                ]);

                continue;
            }
            // Existing roles keep what the admin chose; only the new permission keys get their default.
            if (! $role->is_system) {
                $current = json_decode($role->permissions, true) ?: [];
                $expanded = Role::expand($def['permissions']);
                foreach ($expanded as $key => $level) {
                    $current[$key] ??= $level;
                }
                DB::table('roles')->where('id', $role->id)->update(['permissions' => json_encode($current)]);
            }
        }
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('permissions'));
        DB::table('roles')->where('slug', 'admin')->update(['name' => 'Admin']);
        Schema::table('calls', fn (Blueprint $table) => $table->dropConstrainedForeignId('contact_id'));
        Schema::dropIfExists('contacts');

        Schema::table('tasks', function (Blueprint $table) {
            $table->date('due_date')->nullable()->index()->after('title');
        });
        DB::table('tasks')->update(['due_date' => DB::raw('DATE(due_at)')]);
        Schema::table('tasks', function (Blueprint $table) {
            $table->dropColumn(['purpose', 'due_at', 'completed_at']);
        });

        DB::table('meetings')->whereNull('ends_at')->update(['ends_at' => DB::raw('DATE_ADD(starts_at, INTERVAL 1 HOUR)')]);
        Schema::table('meetings', function (Blueprint $table) {
            $table->dateTime('ends_at')->nullable(false)->change();
        });
    }
};
