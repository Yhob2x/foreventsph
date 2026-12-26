<?php

namespace Tests\Feature\Security;

use App\Models\SupplierPackage;
use App\Models\SupplierService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\Concerns\BillingFixtures;
use Tests\TestCase;

class OfferingAbuseTest extends TestCase
{
    use BillingFixtures, RefreshDatabase;

    private const PRICES = ['-1', '-0.01', '1e5', '0.001', 'NaN', 'INF', '0x10', '99999999999.00'];

    public function test_odd_service_and_package_prices_are_refused(): void
    {
        $this->actingAs($this->owner);
        foreach (self::PRICES as $price) {
            $this->postJson($this->url('services'), ['category' => 'photography', 'name' => 'Coverage', 'price_from' => $price])->assertUnprocessable();
            $this->postJson($this->url('packages'), ['category' => 'photography', 'name' => 'Package', 'price_type' => 'fixed', 'price_from' => $price])->assertUnprocessable();
        }
        $this->postJson($this->url('packages'), ['category' => 'photography', 'name' => 'Package', 'price_type' => 'range', 'price_from' => '500.00', 'price_to' => '100.00'])->assertUnprocessable();
        $this->assertSame(0, SupplierService::count() + SupplierPackage::count());
    }

    public function test_a_free_business_cannot_add_services_and_packages_without_end(): void
    {
        $rows = fn (array $more) => array_map(fn (int $i) => ['ulid' => strtolower((string) Str::ulid()), 'supplier_id' => $this->supplier->id, 'name' => "Item {$i}",
            'is_active' => true, 'created_at' => now(), 'updated_at' => now()] + $more, range(1, 500));
        $category = DB::table('supplier_categories')->where('slug', 'photography')->value('id');
        DB::table('supplier_services')->insert($rows(['supplier_category_id' => $category]));
        DB::table('supplier_packages')->insert($rows(['price_type' => 'on_request']));

        $this->actingAs($this->owner);
        $this->postJson($this->url('services'), ['category' => 'photography', 'name' => 'One more service'])->assertUnprocessable();
        $this->postJson($this->url('packages'), ['category' => 'photography', 'name' => 'One more package', 'price_type' => 'on_request'])->assertUnprocessable();
    }

    public function test_albums_have_a_technical_limit(): void
    {
        $now = now();
        DB::table('portfolio_albums')->insert(array_map(fn (int $i) => ['ulid' => strtolower((string) Str::ulid()), 'supplier_id' => $this->supplier->id, 'title' => "Album {$i}",
            'visibility' => 'visible', 'sort_order' => $i, 'created_at' => $now, 'updated_at' => $now], range(1, 499)));
        $this->actingAs($this->owner);
        $this->postJson($this->url('albums'), ['title' => 'Number 500'])->assertCreated();
        $this->postJson($this->url('albums'), ['title' => 'Number 501'])->assertUnprocessable();
    }
}
