<?php

namespace Tests\Feature\Api;

use App\Services\Suppliers\ProfileCompleteness;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

class ProfileCompletenessTest extends TestCase
{
    use PublicPortfolioFixtures;
    use RefreshDatabase;

    private function missing($supplier): array
    {
        return array_column(app(ProfileCompleteness::class)->evaluate($supplier->fresh())['missing'], 'key');
    }

    public function test_only_three_photos_customers_can_see_complete_the_photos_item(): void
    {
        $supplier = $this->publicSupplier();
        $this->publicPhoto($supplier);
        $this->publicPhoto($supplier, ['visibility' => 'hidden']);
        $this->publicPhoto($supplier, ['moderation_status' => 'removed']);
        $this->publicPhoto($supplier)->mediaAsset->forceFill(['processing_status' => 'pending'])->save();
        $this->assertContains('photos', $this->missing($supplier));

        $this->publicPhoto($supplier);
        $this->publicPhoto($supplier);
        $this->assertNotContains('photos', $this->missing($supplier));
    }

    public function test_one_service_or_one_package_is_enough_and_the_logo_counts(): void
    {
        $supplier = $this->publicSupplier();
        $this->assertContains('offerings', $this->missing($supplier));
        $this->assertContains('logo', $this->missing($supplier));

        $supplier->services()->create(['name' => 'Wedding photography', 'supplier_category_id' => $supplier->categories()->first()->id, 'is_active' => true]);
        $supplier->forceFill(['logo_media_asset_id' => $this->publicPhoto($supplier)->media_asset_id])->save();

        $this->assertNotContains('offerings', $this->missing($supplier));
        $this->assertNotContains('logo', $this->missing($supplier));
    }
}
