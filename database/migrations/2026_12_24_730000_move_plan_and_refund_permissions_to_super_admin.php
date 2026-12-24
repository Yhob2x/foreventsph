<?php

use Illuminate\Database\Migrations\Migration;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * O-07 (BR-237): installs that are already seeded lose `plans.manage` on the plain admin role at migrate time, so
 * nobody has to remember to run RoleSeeder again. A new install has no roles yet; RoleSeeder gives it the same result.
 */
return new class extends Migration
{
    public function up(): void
    {
        $this->move(fn (Role $admin) => $admin->revokePermissionTo('plans.manage'));
    }

    public function down(): void
    {
        $this->move(fn (Role $admin) => $admin->givePermissionTo('plans.manage'));
    }

    /** @param  Closure(Role): mixed  $change */
    private function move(Closure $change): void
    {
        $roles = Role::query()->with('permissions')->where('guard_name', 'web')->whereIn('name', ['admin', 'super_admin'])->get()->keyBy('name');
        if ($roles->count() < 2) {
            return;
        }
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Permission::findOrCreate('plans.manage', 'web');
        Permission::findOrCreate('payments.adjust', 'web');
        $roles['super_admin']->givePermissionTo('plans.manage', 'payments.adjust');
        $change($roles['admin']);
        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
};
