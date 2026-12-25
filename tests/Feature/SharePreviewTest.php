<?php

namespace Tests\Feature;

use App\Enums\LocationType;
use App\Enums\SupplierStatus;
use App\Models\Location;
use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class SharePreviewTest extends TestCase
{
    use RefreshDatabase;

    private function photo(Supplier $supplier, array $item = []): PortfolioItem
    {
        $ulid = (string) Str::ulid();
        $asset = MediaAsset::forceCreate([
            'ulid' => $ulid, 'supplier_id' => $supplier->id, 'collection' => 'portfolio', 'disk' => 'local',
            'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/original.jpg", 'visibility' => 'public',
            'mime_type' => 'image/jpeg', 'size_bytes' => 1000, 'checksum_sha256' => str_repeat('a', 64),
            'variants' => ['large' => ['disk' => 'public', 'path' => "p/{$ulid}/large.webp", 'width' => 1600, 'height' => 1200, 'mime_type' => 'image/webp']],
            'processing_status' => 'ready',
        ]);

        return PortfolioItem::forceCreate(array_merge([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'media_asset_id' => $asset->id,
            'item_type' => 'image', 'caption' => 'Garden wedding', 'alt_text' => 'Couple under trees',
            'visibility' => 'visible', 'moderation_status' => 'approved', 'rights_attested_at' => now(), 'sort_order' => 0,
        ], $item));
    }

    public function test_share_page_has_open_graph_tags_for_the_shared_photo_and_redirects_people(): void
    {
        config(['app.url' => 'https://foreventsph.test']);
        $supplier = Supplier::factory()->published()->create(['name' => 'Sulyap <Studio>', 'tagline' => 'Weddings in Kabankalan']);
        $this->seed(SupplierCategorySeeder::class);
        $supplier->categories()->attach(SupplierCategory::where('slug', 'photography')->firstOrFail()->id, ['is_primary' => true, 'sort_order' => 0]);
        $city = new Location;
        $city->forceFill(['name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9920000000'])->save();
        $supplier->serviceAreas()->attach($city->id);
        $photo = $this->photo($supplier);
        $hidden = $this->photo($supplier, ['visibility' => 'hidden', 'caption' => 'Secret']);

        $html = $this->get("/share/suppliers/{$supplier->slug}?photo={$photo->ulid}")->assertOk()
            ->assertHeader('Content-Type', 'text/html; charset=UTF-8')->getContent();

        $this->assertStringContainsString('<meta property="og:title" content="Garden wedding · Sulyap &lt;Studio&gt; on foreventsPh">', $html);
        $this->assertStringContainsString('<meta property="og:description" content="Weddings in Kabankalan">', $html);
        // The preview picture is the share card for that photo, never the raw upload.
        $this->assertStringContainsString("<meta property=\"og:image\" content=\"https://foreventsph.test/share/suppliers/{$supplier->slug}/card?photo={$photo->ulid}&amp;template=", $html);
        $this->assertStringNotContainsString('large.webp', $html);
        $this->assertStringContainsString('<meta property="og:image:alt" content="Couple under trees">', $html);
        // The content security policy refuses inline scripts: the redirect is a file that opens the page's first link.
        $this->assertStringContainsString("<a href=\"https://foreventsph.test/suppliers/{$supplier->slug}#photo-{$photo->ulid}\">", $html);
        $this->assertSame(['<script src="/share-redirect.js" defer>'], preg_match_all('/<script[^>]*>/', $html, $scripts) ? $scripts[0] : []);
        $this->assertFileExists(public_path('share-redirect.js'));
        $this->assertStringContainsString("<meta property=\"og:url\" content=\"https://foreventsph.test/share/suppliers/{$supplier->slug}?photo={$photo->ulid}\">", $html);
        $this->assertStringNotContainsString('<Studio>', $html);

        // A hidden photo's id falls back to the supplier preview, never exposing that photo.
        $fallback = $this->get("/share/suppliers/{$supplier->slug}?photo={$hidden->ulid}")->assertOk()->getContent();
        $this->assertStringNotContainsString('Secret', $fallback);
        $this->assertStringContainsString('<meta property="og:title" content="Sulyap &lt;Studio&gt; on foreventsPh">', $fallback);
    }

    public function test_the_page_sends_people_on_without_inline_code_that_the_security_policy_blocks(): void
    {
        $supplier = Supplier::factory()->published()->create();
        $this->seed(SupplierCategorySeeder::class);
        $supplier->categories()->attach(SupplierCategory::firstOrFail()->id, ['is_primary' => true, 'sort_order' => 0]);
        $city = Location::forceCreate(['name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => '9920000000']);
        $supplier->serviceAreas()->attach($city->id);

        $html = $this->get("/share/suppliers/{$supplier->slug}")->assertOk()->getContent();
        $this->assertSame(1, preg_match_all('/<script\b/', $html));
        $this->assertStringContainsString('<script src="/share-redirect.js" defer></script>', $html);
        $this->assertFileExists(public_path('share-redirect.js'));
    }

    public function test_share_page_is_not_found_for_unpublished_suppliers(): void
    {
        $supplier = Supplier::factory()->published()->create(['status' => SupplierStatus::Suspended]);

        $this->get("/share/suppliers/{$supplier->slug}")->assertNotFound();
        $this->get('/share/suppliers/no-such-supplier')->assertNotFound();
    }
}
