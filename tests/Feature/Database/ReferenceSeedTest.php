<?php

namespace Tests\Feature\Database;

use App\Models\ConsentText;
use App\Models\EventType;
use App\Models\PlatformSetting;
use App\Models\SubscriptionFeature;
use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class ReferenceSeedTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['locations.data_file' => storage_path('framework/testing/no-such-psgc.csv')]);
    }

    public function test_seeds_reference_data_only_and_is_idempotent(): void
    {
        $this->seed(DatabaseSeeder::class);
        $this->seed(DatabaseSeeder::class);

        $this->assertSame(['admin', 'customer', 'super_admin', 'supplier'], Role::orderBy('name')->pluck('name')->all());
        $this->assertSame(20, Permission::count());
        $this->assertSame(13, SupplierCategory::count());
        $this->assertSame(8, EventType::count());
        $this->assertSame(5, ConsentText::count());
        $this->assertSame(8, PlatformSetting::count());
        $this->assertSame(10, SubscriptionFeature::count());

        // No fabricated content: no users, no suppliers.
        $this->assertSame(0, User::count());
        $this->assertSame(0, Supplier::count());
    }

    public function test_a_new_database_offers_free_and_pro(): void
    {
        $this->seed(DatabaseSeeder::class);

        $plan = SubscriptionPlan::where('is_default', true)->sole();
        $this->assertSame('free', $plan->code);
        $this->assertSame('0.00', $plan->price_monthly);
        // Two plans (owner 2026-12-25). Pro is not offered until an admin turns it on (P4-1).
        $this->assertSame(['free', 'pro'], SubscriptionPlan::orderBy('sort_order')->pluck('code')->all());
        $pro = SubscriptionPlan::where('code', 'pro')->sole();
        $this->assertSame(['399.00', '3990.00', true, false], [$pro->price_monthly, $pro->price_annual, $pro->is_active, $pro->is_public]);

        $limits = fn (SubscriptionPlan $plan): array => SubscriptionLimit::with('feature')->where('subscription_plan_id', $plan->id)->get()
            ->mapWithKeys(fn ($l) => [$l->feature->feature_key => $l->value])->sortKeys()->all();

        $this->assertSame([
            'analytics.level' => 'basic',
            'catalog.max_photos' => '10',
            'featured.eligible' => 'false',
            'leads.matching' => 'true',
            'portfolio.max_photos' => '12',
            'promo.premium_templates' => 'false',
            'quotations.branded' => 'false',
            'replies.saved' => 'false',
            'service_areas.max' => '3',
            'team.max_members' => '1',
        ], $limits($plan));
        $this->assertSame([
            'analytics.level' => 'advanced',
            'catalog.max_photos' => '60',
            'featured.eligible' => 'true',
            'leads.matching' => 'true',
            'portfolio.max_photos' => '60',
            'promo.premium_templates' => 'true',
            'quotations.branded' => 'true',
            'replies.saved' => 'true',
            'service_areas.max' => 'unlimited',
            'team.max_members' => '5',
        ], $limits($pro));
    }

    public function test_admin_cannot_manage_settings_or_admins_but_super_admin_can(): void
    {
        $this->seed(DatabaseSeeder::class);

        $admin = Role::findByName('admin', 'web');
        $superAdmin = Role::findByName('super_admin', 'web');

        $this->assertTrue($admin->hasPermissionTo('suppliers.verify'));
        $this->assertFalse($admin->hasPermissionTo('settings.manage'));
        $this->assertFalse($admin->hasPermissionTo('admins.manage'));
        $this->assertTrue($superAdmin->hasPermissionTo('settings.manage'));
        $this->assertTrue($superAdmin->hasPermissionTo('admins.manage'));
        $this->assertSame(0, Role::findByName('supplier', 'web')->permissions()->count());
        $this->assertSame(0, Role::findByName('customer', 'web')->permissions()->count());
    }

    public function test_reseeding_never_overwrites_admin_changes(): void
    {
        $this->seed(DatabaseSeeder::class);

        SupplierCategory::where('slug', 'photography')->update(['name' => 'Photo & Prints', 'is_active' => false]);
        PlatformSetting::where('setting_key', 'lead_max_suppliers_per_category')->update(['value' => '3']);
        $free = SubscriptionPlan::where('code', 'free')->value('id');
        SubscriptionLimit::where('subscription_plan_id', $free)->whereRelation('feature', 'feature_key', 'portfolio.max_photos')->update(['value' => '8']);

        $this->seed(DatabaseSeeder::class);

        $category = SupplierCategory::where('slug', 'photography')->sole();
        $this->assertSame('Photo & Prints', $category->name);
        $this->assertFalse($category->is_active);
        $this->assertSame(3, PlatformSetting::where('setting_key', 'lead_max_suppliers_per_category')->sole()->value);
        $this->assertSame('8', SubscriptionLimit::where('subscription_plan_id', $free)->whereRelation('feature', 'feature_key', 'portfolio.max_photos')->sole()->value);
    }

    public function test_consent_texts_store_an_integrity_hash_of_the_exact_wording(): void
    {
        $this->seed(DatabaseSeeder::class);

        foreach (ConsentText::all() as $text) {
            $this->assertSame(hash('sha256', $text->body), $text->body_sha256);
            $this->assertStringContainsString('foreventsPh', $text->body);
        }
    }
}
