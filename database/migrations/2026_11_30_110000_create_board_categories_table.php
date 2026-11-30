<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Board register categories (قرار، مذكرة، إعارة ...). The Super admin adds more from Settings.
 * board_items.type holds the category "key".
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('board_categories', function (Blueprint $table) {
            $table->id();
            $table->string('key', 20)->unique();
            $table->string('name', 60);             // Arabic name (also used in the Excel export)
            $table->string('name_en', 60)->nullable();
            $table->string('color', 20)->default('sky');
            $table->unsignedSmallInteger('sort')->default(0);
            $table->timestamps();
        });

        $now = now();
        DB::table('board_categories')->insert([
            ['key' => 'decision', 'name' => 'قرار', 'name_en' => 'Decision', 'color' => 'violet', 'sort' => 1, 'created_at' => $now, 'updated_at' => $now],
            ['key' => 'memo', 'name' => 'مذكرة', 'name_en' => 'Memo', 'color' => 'sky', 'sort' => 2, 'created_at' => $now, 'updated_at' => $now],
            ['key' => 'loan', 'name' => 'إعارة', 'name_en' => 'Loan', 'color' => 'amber', 'sort' => 3, 'created_at' => $now, 'updated_at' => $now],
        ]);
    }

    public function down(): void
    {
        Schema::dropIfExists('board_categories');
    }
};
