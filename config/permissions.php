<?php

/*
 * Permission matrix.
 * Each permission key is "module.action" and holds one level:
 *   none — not allowed
 *   own  — only their own records (own calendar, calls for them, their tasks...)
 *   all  — everyone's records (and doing it on behalf of others)
 * Modules marked 'flag' only use none / all.
 */
$scoped = ['none', 'own', 'all'];
$flag = ['none', 'all'];

return [
    'matrix' => [
        'meetings' => ['view' => $scoped, 'create' => $scoped, 'edit' => $scoped, 'delete' => $scoped],
        'calls' => ['view' => $scoped, 'create' => $scoped, 'edit' => $scoped, 'delete' => $scoped],
        'contacts' => ['view' => $flag, 'create' => $flag, 'edit' => $flag, 'delete' => $flag, 'import' => $flag],
        // Board register (مجلس الإدارة): nobody has it by default; give it to people from the Users page.
        'board' => ['view' => $flag, 'create' => $flag, 'edit' => $flag, 'delete' => $flag, 'import' => $flag],
        'tasks' => ['view' => $scoped, 'create' => $scoped, 'edit' => $scoped, 'delete' => $scoped],
        'announcements' => ['view' => $scoped, 'create' => $scoped, 'delete' => $scoped],
        'reports' => ['view' => $scoped],
        'users' => ['view' => $flag, 'create' => $flag, 'edit' => $flag, 'delete' => $flag],
        'roles' => ['manage' => $flag],
    ],

    // Starting roles. "admin" is the protected Super admin role (always everything).
    // Every person can also get extra permissions on top of their role (Users page).
    'defaults' => [
        'admin' => [
            'name' => 'Super admin', 'color' => 'mint', 'is_system' => true,
            'permissions' => '*',
        ],
        'manager' => [
            'name' => 'Manager', 'color' => 'amber', 'is_system' => false,
            'permissions' => [
                'meetings.view' => 'all', 'meetings.create' => 'all', 'meetings.edit' => 'own', 'meetings.delete' => 'own',
                'calls.view' => 'own', 'calls.create' => 'all', 'calls.edit' => 'own', 'calls.delete' => 'own',
                'contacts.view' => 'all', 'contacts.create' => 'all', 'contacts.edit' => 'all',
                'tasks.view' => 'all', 'tasks.create' => 'all', 'tasks.edit' => 'all', 'tasks.delete' => 'own',
                'announcements.view' => 'own', 'announcements.create' => 'all', 'announcements.delete' => 'own',
                'reports.view' => 'all',
            ],
        ],
        'secretary' => [
            'name' => 'Secretary', 'color' => 'sky', 'is_system' => false,
            'permissions' => [
                'meetings.view' => 'all', 'meetings.create' => 'all', 'meetings.edit' => 'all', 'meetings.delete' => 'all',
                'calls.view' => 'all', 'calls.create' => 'all', 'calls.edit' => 'all', 'calls.delete' => 'all',
                'contacts.view' => 'all', 'contacts.create' => 'all', 'contacts.edit' => 'all', 'contacts.delete' => 'all', 'contacts.import' => 'all',
                'tasks.view' => 'all', 'tasks.create' => 'all', 'tasks.edit' => 'all', 'tasks.delete' => 'all',
                'announcements.view' => 'own', 'announcements.create' => 'all', 'announcements.delete' => 'own',
                'reports.view' => 'all',
            ],
        ],
        'employee' => [
            'name' => 'Employee', 'color' => 'violet', 'is_system' => false,
            'permissions' => [
                'meetings.view' => 'own', 'meetings.create' => 'own', 'meetings.edit' => 'own', 'meetings.delete' => 'own',
                'calls.view' => 'own', 'calls.create' => 'own', 'calls.edit' => 'own', 'calls.delete' => 'own',
                'contacts.view' => 'all', 'contacts.create' => 'all',
                'tasks.view' => 'own', 'tasks.create' => 'own', 'tasks.edit' => 'own', 'tasks.delete' => 'own',
                'announcements.view' => 'own', 'announcements.create' => 'own', 'announcements.delete' => 'own',
                'reports.view' => 'own',
            ],
        ],
    ],
];
