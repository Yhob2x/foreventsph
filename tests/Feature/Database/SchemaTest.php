<?php

namespace Tests\Feature\Database;

use Illuminate\Foundation\Testing\DatabaseMigrations;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schema;
use Tests\TestCase;

class SchemaTest extends TestCase
{
    use DatabaseMigrations;

    /** Phase 1 tables (docs/DATABASE_DESIGN.md §11.1). */
    private const PHASE_1_TABLES = [
        'roles', 'permissions', 'model_has_roles', 'model_has_permissions', 'role_has_permissions',
        'locations', 'supplier_categories', 'event_types', 'consent_texts', 'platform_settings',
        'subscription_plans', 'subscription_features', 'subscription_limits',
        'suppliers', 'supplier_slug_redirects', 'supplier_users', 'supplier_category_assignments',
        'supplier_event_types', 'supplier_service_areas', 'supplier_services', 'supplier_packages',
        'media_assets', 'user_profiles', 'supplier_verifications', 'supplier_verification_evidence',
        'portfolio_albums', 'portfolio_items', 'supplier_inquiries', 'notifications', 'audit_logs',
        'content_reports', 'lead_distributions', 'lead_matches', 'supplier_proposals', 'proposal_items', 'proposal_portfolio_items', 'inquiry_messages',
        'supplier_subscriptions', 'promo_collections', 'promo_templates', 'promo_template_categories', 'promo_designs', 'promo_template_events',
    ];

    /** Tables that belong to later phases and must not exist yet. */
    private const LATER_PHASE_TABLES = [
        'customer_profiles', 'supplier_reviews',
    ];

    /** Phase 4 monetization (WP-4.2, WP-4.4; gate waived by the owner 2026-12-23). */
    private const PHASE_4_TABLES = ['supplier_subscriptions', 'subscription_payments', 'payment_transactions', 'featured_placements'];

    /** Event planner (WP-6.1; owner request 2026-12-25). */
    private const PLANNER_TABLES = [
        'event_plans', 'event_plan_members', 'event_plan_tasks', 'event_plan_budget_items', 'event_plan_milestones', 'event_plan_suppliers',
        'event_plan_inspirations', 'event_plan_activities', 'event_plan_templates', 'event_plan_template_versions', 'event_plan_template_views', 'event_plan_template_daily_views',
        'event_plan_run_sheet_items', 'event_plan_payments', 'event_plan_guests', 'event_plan_documents', 'event_plan_starters',
    ];

    /** Foreign keys given an explicit short name in their migration (WP-2.13). */
    private const NAMED_FOREIGN_KEYS = ['portfolio_album_attribute_values.category_attribute_option_id'];

    /**
     * MySQL and MariaDB reject identifiers longer than 64 characters; SQLite does not,
     * so the test database would not catch an over-long auto-generated index name.
     */
    public function test_index_and_foreign_key_names_fit_mysql_identifier_limit(): void
    {
        $tooLong = [];

        foreach (Schema::getTables() as $table) {
            foreach (Schema::getIndexes($table['name']) as $index) {
                if (strlen($index['name']) > 64) {
                    $tooLong[] = $index['name'];
                }
            }
            foreach (Schema::getForeignKeys($table['name']) as $foreignKey) {
                // SQLite keeps no constraint names, so a key named explicitly in its migration is listed here.
                if (in_array($table['name'].'.'.implode(',', $foreignKey['columns']), self::NAMED_FOREIGN_KEYS, true)) {
                    continue;
                }
                $name = $foreignKey['name'] ?? $table['name'].'_'.implode('_', $foreignKey['columns']).'_foreign';
                if (strlen($name) > 64) {
                    $tooLong[] = $name;
                }
            }
        }

        $this->assertSame([], $tooLong, 'Give these indexes an explicit short name');
    }

    public function test_phase_1_tables_exist_and_later_phase_tables_do_not(): void
    {
        foreach (self::PHASE_1_TABLES as $table) {
            $this->assertTrue(Schema::hasTable($table), "Missing table {$table}");
        }

        foreach ([...self::PHASE_4_TABLES, ...self::PLANNER_TABLES] as $table) {
            $this->assertTrue(Schema::hasTable($table), "Missing table {$table}");
        }

        foreach (self::LATER_PHASE_TABLES as $table) {
            $this->assertFalse(Schema::hasTable($table), "Table {$table} belongs to a later phase");
        }
    }

    public function test_users_table_gains_public_ulid_status_and_soft_deletes(): void
    {
        $this->assertTrue(Schema::hasColumns('users', [
            'ulid', 'status', 'last_login_at', 'two_factor_secret', 'two_factor_recovery_codes',
            'two_factor_confirmed_at', 'deletion_requested_at', 'deleted_at',
        ]));
    }

    public function test_inquiries_have_an_optional_customer_account_link_from_wp_2_6(): void
    {
        $this->assertTrue(Schema::hasColumn('supplier_inquiries', 'customer_user_id'));
        $this->assertTrue(Schema::hasColumns('supplier_inquiries', ['consent_text_id', 'consent_given_at', 'ip_hash']));
    }

    public function test_phase_1_migrations_roll_back_and_reapply_cleanly(): void
    {
        // Everything after Laravel's three base migrations (users, cache, jobs); later work packages add more.
        $steps = count(glob(database_path('migrations/*.php'))) - 3;
        $this->assertSame(0, Artisan::call('migrate:rollback', ['--step' => $steps]));

        foreach (self::PHASE_1_TABLES as $table) {
            $this->assertFalse(Schema::hasTable($table), "Table {$table} survived rollback");
        }
        $this->assertFalse(Schema::hasColumn('users', 'ulid'));
        $this->assertFalse(Schema::hasColumn('users', 'google_id'));
        $this->assertTrue(Schema::hasTable('users'));

        $this->assertSame(0, Artisan::call('migrate'));
        $this->assertTrue(Schema::hasTable('content_reports'));
        $this->assertTrue(Schema::hasColumn('users', 'ulid'));
        $this->assertTrue(Schema::hasColumn('users', 'google_id'));
        $this->assertTrue(Schema::hasColumn('supplier_verification_evidence', 'ulid'));
    }
}
