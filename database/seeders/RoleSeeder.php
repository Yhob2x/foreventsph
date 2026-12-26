<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Global roles and admin permissions (docs/USER_ROLES_PERMISSIONS.md §1.1, §4.2).
 * Supplier ownership is not a permission: it lives in supplier_users and Policies.
 */
class RoleSeeder extends Seeder
{
    public const ROLES = ['customer', 'supplier', 'admin', 'super_admin'];

    public const ADMIN_PERMISSIONS = [
        'admin.access', 'suppliers.verify', 'suppliers.moderate', 'taxonomy.manage', 'reports.manage',
        'inquiries.moderate', 'event-requests.moderate', 'users.manage', 'privacy-requests.manage',
        'analytics.platform', 'payments.manage', 'featured.manage', 'reviews.moderate',
        'audit-logs.view', 'data.export', 'promo-templates.manage', 'support.manage', 'content-studio.manage',
    ];

    /** Plan prices, refunds and plans given by hand need a super admin (BR-237). */
    public const SUPER_ADMIN_ONLY_PERMISSIONS = ['settings.manage', 'admins.manage', 'plans.manage', 'payments.adjust'];

    public function run(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach ([...self::ADMIN_PERMISSIONS, ...self::SUPER_ADMIN_ONLY_PERMISSIONS] as $name) {
            Permission::findOrCreate($name, 'web');
        }

        foreach (self::ROLES as $name) {
            Role::findOrCreate($name, 'web');
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();

        Role::findByName('admin', 'web')->syncPermissions(self::ADMIN_PERMISSIONS);
        Role::findByName('super_admin', 'web')->syncPermissions([...self::ADMIN_PERMISSIONS, ...self::SUPER_ADMIN_ONLY_PERMISSIONS]);

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }
}
