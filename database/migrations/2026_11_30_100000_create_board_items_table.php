<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Board of directors register (مجلس الإدارة): decisions, memos and loans sent to the board secretariat.
 * Replaces the shared Excel sheet. Only the Super admin and people given the "board" permissions see it.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('board_items', function (Blueprint $table) {
            $table->id();
            $table->unsignedInteger('serial')->index();            // the "#" column, numbered automatically
            $table->string('type', 20)->index();                   // decision | memo | loan
            $table->string('subtype', 100)->nullable()->index();   // قيادات، علاج، ندب ... (free text with suggestions)
            $table->text('subject');
            $table->date('delivered_at')->nullable()->index();     // تاريخ التسليم للأمانة
            $table->date('received_at')->nullable()->index();      // تاريخ الورود
            $table->string('number', 100)->nullable()->index();    // رقم القرار / المذكرة (sometimes text like "سحب")
            $table->string('notes', 1000)->nullable();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('updated_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('board_items');
    }
};
