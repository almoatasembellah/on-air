<?php

use App\Models\BoardItem;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 *  - board_items.search: subject + sub-type + number + notes written in one "plain" form
 *    (أ إ آ → ا، ة → ه، ى → ي، no tashkeel, Arabic digits → 0-9), so a search finds the row however it is typed.
 *  - board_categories.has_subtypes: the Super admin decides which categories use a sub-type (off for قرار).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('board_items', function (Blueprint $table) {
            $table->text('search')->nullable()->after('notes');
        });
        Schema::table('board_categories', function (Blueprint $table) {
            $table->boolean('has_subtypes')->default(true)->after('color');
        });
        DB::table('board_categories')->where('key', 'decision')->update(['has_subtypes' => false]);

        DB::table('board_items')->orderBy('id')->chunkById(500, function ($rows) {
            foreach ($rows as $r) {
                DB::table('board_items')->where('id', $r->id)->update(['search' => BoardItem::searchText((array) $r)]);
            }
        });
    }

    public function down(): void
    {
        Schema::table('board_items', fn (Blueprint $t) => $t->dropColumn('search'));
        Schema::table('board_categories', fn (Blueprint $t) => $t->dropColumn('has_subtypes'));
    }
};
