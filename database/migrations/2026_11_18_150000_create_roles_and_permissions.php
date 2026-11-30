<?php

use App\Models\Role;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Replaces the fixed users.role enum with editable roles + a permission matrix.
 * Existing users keep their role (admin / secretary / employee become the starting roles).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('roles', function (Blueprint $table) {
            $table->id();
            $table->string('name', 60);
            $table->string('slug', 60)->unique();
            $table->string('description', 255)->nullable();
            $table->string('color', 20)->default('mint');
            $table->json('permissions');
            $table->boolean('is_system')->default(false);
            $table->timestamps();
        });

        $ids = [];
        foreach (config('permissions.defaults') as $slug => $def) {
            $ids[$slug] = DB::table('roles')->insertGetId([
                'name' => $def['name'],
                'slug' => $slug,
                'color' => $def['color'],
                'is_system' => $def['is_system'],
                'permissions' => json_encode(Role::expand($def['permissions'])),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        Schema::table('users', function (Blueprint $table) {
            $table->foreignId('role_id')->nullable()->after('password')->constrained('roles')->restrictOnDelete();
        });

        foreach ($ids as $slug => $id) {
            DB::table('users')->where('role', $slug)->update(['role_id' => $id]);
        }
        DB::table('users')->whereNull('role_id')->update(['role_id' => $ids['employee']]);

        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn('role');
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->enum('role', ['admin', 'secretary', 'employee'])->default('employee')->after('password');
        });

        foreach (DB::table('roles')->get() as $role) {
            $legacy = in_array($role->slug, ['admin', 'secretary'], true) ? $role->slug : 'employee';
            DB::table('users')->where('role_id', $role->id)->update(['role' => $legacy]);
        }

        Schema::table('users', function (Blueprint $table) {
            $table->dropConstrainedForeignId('role_id');
        });
        Schema::dropIfExists('roles');
    }
};
