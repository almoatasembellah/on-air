<?php

use App\Http\Controllers\AnnouncementController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BoardCategoryController;
use App\Http\Controllers\BoardController;
use App\Http\Controllers\CallController;
use App\Http\Controllers\ContactController;
use App\Http\Controllers\HelpController;
use App\Http\Controllers\HomeController;
use App\Http\Controllers\MeetingController;
use App\Http\Controllers\NotificationController;
use App\Http\Controllers\PushSubscriptionController;
use App\Http\Controllers\ReportController;
use App\Http\Controllers\RoleController;
use App\Http\Controllers\SettingsController;
use App\Http\Controllers\StatusController;
use App\Http\Controllers\TaskController;
use App\Http\Controllers\TodayController;
use App\Http\Controllers\UserController;
use Illuminate\Support\Facades\Route;

Route::get('/locale/{locale}', [AuthController::class, 'locale'])->name('locale');

Route::middleware('guest')->group(function () {
    Route::get('/login', [AuthController::class, 'create'])->name('login');
    Route::post('/login', [AuthController::class, 'store'])->middleware('throttle:6,1');
});

Route::middleware('auth')->group(function () {
    Route::post('/logout', [AuthController::class, 'destroy'])->name('logout');

    Route::get('/', HomeController::class)->name('home');
    Route::get('/today', TodayController::class)->name('today');

    Route::get('/meetings', [MeetingController::class, 'index'])->name('meetings');
    Route::redirect('/calendar', '/meetings');   // old links in notifications
    Route::post('/meetings', [MeetingController::class, 'store']);
    Route::put('/meetings/{meeting}', [MeetingController::class, 'update']);
    Route::delete('/meetings/{meeting}', [MeetingController::class, 'destroy']);
    Route::post('/meetings/{meeting}/done', [MeetingController::class, 'done']);

    Route::get('/calls', [CallController::class, 'index'])->name('calls');
    Route::post('/calls', [CallController::class, 'store']);
    Route::put('/calls/{call}', [CallController::class, 'update']);
    Route::delete('/calls/{call}', [CallController::class, 'destroy']);

    Route::get('/contacts', [ContactController::class, 'index'])->name('contacts');
    Route::get('/contacts/lookup', [ContactController::class, 'lookup'])->middleware('throttle:120,1');
    Route::get('/contacts/template', [ContactController::class, 'template']);
    Route::post('/contacts/import', [ContactController::class, 'import'])->middleware('throttle:10,1');
    Route::post('/contacts', [ContactController::class, 'store']);
    Route::put('/contacts/{contact}', [ContactController::class, 'update']);
    Route::delete('/contacts/{contact}', [ContactController::class, 'destroy']);

    // Board register (مجلس الإدارة)
    Route::get('/board', [BoardController::class, 'index'])->name('board');
    Route::get('/board/export', [BoardController::class, 'export'])->middleware('throttle:20,1');
    Route::post('/board/import', [BoardController::class, 'import'])->middleware('throttle:10,1');
    Route::post('/board', [BoardController::class, 'store']);
    Route::put('/board/{item}', [BoardController::class, 'update']);
    Route::delete('/board/{item}', [BoardController::class, 'destroy']);
    // Board categories (Super admin, from Settings)
    Route::post('/board-categories', [BoardCategoryController::class, 'store']);
    Route::put('/board-categories/{category}', [BoardCategoryController::class, 'update']);
    Route::delete('/board-categories/{category}', [BoardCategoryController::class, 'destroy']);

    Route::post('/status', StatusController::class);

    Route::get('/announcements', [AnnouncementController::class, 'index'])->name('announcements');
    Route::post('/announcements', [AnnouncementController::class, 'store']);
    Route::delete('/announcements/{announcement}', [AnnouncementController::class, 'destroy']);

    Route::get('/notifications', [NotificationController::class, 'index']);
    Route::post('/notifications/read-all', [NotificationController::class, 'readAll']);
    Route::post('/notifications/{id}/read', [NotificationController::class, 'read']);

    Route::post('/push/subscribe', [PushSubscriptionController::class, 'store'])->middleware('throttle:20,1');
    Route::post('/push/unsubscribe', [PushSubscriptionController::class, 'destroy'])->middleware('throttle:20,1');

    Route::post('/help',[HelpController::class, 'store'])->middleware('throttle:10,1');
    Route::post('/help/{help}/ack', [HelpController::class, 'acknowledge']);

    Route::post('/tasks', [TaskController::class, 'store']);
    Route::put('/tasks/{task}', [TaskController::class, 'update']);
    Route::delete('/tasks/{task}', [TaskController::class, 'destroy']);

    Route::get('/reports', ReportController::class)->name('reports');

    Route::get('/settings', [SettingsController::class, 'edit'])->name('settings');
    Route::put('/settings', [SettingsController::class, 'update']);
    Route::put('/settings/password', [SettingsController::class, 'password']);

    Route::middleware('perm:users.view')->group(function () {
        Route::get('/users', [UserController::class, 'index'])->name('users');
        Route::post('/users', [UserController::class, 'store']);
        Route::put('/users/{user}', [UserController::class, 'update']);
        Route::delete('/users/{user}', [UserController::class, 'destroy']);
    });

    Route::middleware('perm:roles.manage')->group(function () {
        Route::get('/roles', [RoleController::class, 'index'])->name('roles');
        Route::post('/roles', [RoleController::class, 'store']);
        Route::put('/roles/{role}', [RoleController::class, 'update']);
        Route::delete('/roles/{role}', [RoleController::class, 'destroy']);
    });
});
