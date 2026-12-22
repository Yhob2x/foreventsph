<?php

namespace Tests\Feature\Database;

use App\Models\SubscriptionLimit;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Services\Entitlements\EntitlementException;
use App\Services\Entitlements\EntitlementService;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class EntitlementServiceTest extends TestCase
{
    use RefreshDatabase;

    private EntitlementService $entitlements;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(SubscriptionCatalogueSeeder::class);
        $this->entitlements = app(EntitlementService::class);
        $this->supplier = Supplier::factory()->create();
    }

    public function test_suppliers_resolve_to_the_default_free_plan_in_phase_1(): void
    {
        $this->assertSame('free', $this->entitlements->planFor($this->supplier)->code);
    }

    public function test_reads_typed_free_plan_values_from_the_database(): void
    {
        $this->assertSame(12, $this->entitlements->limit($this->supplier, 'portfolio.max_photos'));
        $this->assertSame(3, $this->entitlements->limit($this->supplier, 'service_areas.max'));
        $this->assertTrue($this->entitlements->allows($this->supplier, 'inquiries.direct'));
        $this->assertFalse($this->entitlements->allows($this->supplier, 'featured.eligible'));
        $this->assertSame('basic', $this->entitlements->value($this->supplier, 'analytics.level'));
    }

    public function test_admin_changes_to_limits_apply_after_flush_and_unlimited_is_null(): void
    {
        $this->entitlements->limit($this->supplier, 'service_areas.max');

        SubscriptionLimit::whereRelation('feature', 'feature_key', 'service_areas.max')->update(['value' => 'unlimited']);
        SubscriptionLimit::whereRelation('feature', 'feature_key', 'portfolio.max_photos')->update(['value' => '9']);

        $this->assertSame(3, $this->entitlements->limit($this->supplier, 'service_areas.max'), 'cached within the request');

        $this->entitlements->flush();
        $this->assertNull($this->entitlements->limit($this->supplier, 'service_areas.max'));
        $this->assertSame(9, $this->entitlements->limit($this->supplier, 'portfolio.max_photos'));
    }

    public function test_is_scoped_to_one_request(): void
    {
        $this->assertSame(app(EntitlementService::class), app(EntitlementService::class));

        app()->forgetScopedInstances();

        $this->assertNotSame($this->entitlements, app(EntitlementService::class));
    }

    public function test_fails_closed_without_a_default_plan(): void
    {
        SubscriptionPlan::query()->update(['is_default' => false]);

        $this->expectException(EntitlementException::class);
        $this->entitlements->limit($this->supplier, 'portfolio.max_photos');
    }

    public function test_fails_closed_for_unknown_features_and_wrong_types(): void
    {
        try {
            $this->entitlements->allows($this->supplier, 'no.such.feature');
            $this->fail('Unknown feature accepted');
        } catch (EntitlementException) {
        }

        $this->expectException(EntitlementException::class);
        $this->entitlements->allows($this->supplier, 'portfolio.max_photos');
    }

    public function test_rejects_corrupt_stored_values(): void
    {
        SubscriptionLimit::whereRelation('feature', 'feature_key', 'portfolio.max_photos')->update(['value' => 'six']);

        $this->expectException(EntitlementException::class);
        $this->entitlements->limit($this->supplier, 'portfolio.max_photos');
    }
}
