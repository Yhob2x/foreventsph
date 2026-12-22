<?php

namespace Tests\Feature\Api;

use App\Models\MediaAsset;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** WP-2.3a: public images carry a srcset of their processed variants; nothing private leaks. */
class ResponsiveImageFieldsApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private function withThumb(MediaAsset $asset): void
    {
        $variants = $asset->variants;
        $variants['thumb'] = ['disk' => 'public', 'path' => str_replace('card.webp', 'thumb.webp', $variants['card']['path']), 'width' => 400, 'height' => 300, 'mime_type' => 'image/webp'];
        $asset->forceFill(['variants' => $variants])->save();
    }

    public function test_feed_profile_and_card_photos_carry_a_srcset_of_the_three_variants(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $this->withThumb($photo->mediaAsset);

        $item = $this->getJson('/api/v1/portfolio')->assertOk()->json('data.0');
        $this->assertMatchesRegularExpression('#/thumb\.webp 400w, .+/card\.webp 800w, .+/large\.webp 1600w$#', $item['image']['srcset']);
        $this->assertSame(['url', 'width', 'height', 'large_url', 'srcset'], array_keys($item['image']));

        $detail = $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()->json('data');
        $this->assertStringContainsString('/thumb.webp 400w', $detail['portfolio'][0]['srcset']);
        $this->assertSame(['id', 'type', 'video', 'album', 'appreciations', 'views', 'appreciated', 'caption', 'alt_text', 'image_url', 'srcset', 'width', 'height'], array_keys($detail['portfolio'][0]));

        $card = $this->getJson('/api/v1/suppliers')->assertOk()->json('data.0');
        $this->assertSame(['url', 'srcset'], array_keys($card['preview_photos'][0]));
        $this->assertStringContainsString('/card.webp 800w', $card['preview_photos'][0]['srcset']);
    }

    public function test_public_image_fields_never_expose_storage_details_or_the_original(): void
    {
        $supplier = $this->publicSupplier();
        $this->publicPhoto($supplier);

        foreach (['/api/v1/portfolio', "/api/v1/suppliers/{$supplier->slug}", '/api/v1/suppliers'] as $url) {
            $json = $this->getJson($url)->assertOk()->getContent();
            $this->assertStringNotContainsString('original.jpg', $json);
            $this->assertStringNotContainsString('"disk"', $json);
            $this->assertStringNotContainsString('"path":"suppliers', $json);
            $this->assertStringNotContainsString('"variants"', $json);
            $this->assertStringNotContainsString('checksum', $json);
            $this->assertStringNotContainsString('size_bytes', $json);
        }
    }

    public function test_a_variant_narrower_than_its_name_is_listed_once_by_real_width(): void
    {
        $supplier = $this->publicSupplier();
        $photo = $this->publicPhoto($supplier);
        $variants = $photo->mediaAsset->variants;
        $variants['card']['width'] = 500;
        $variants['large']['width'] = 500;
        $photo->mediaAsset->forceFill(['variants' => $variants])->save();

        $srcset = $this->getJson('/api/v1/portfolio')->assertOk()->json('data.0.image.srcset');
        $this->assertSame(1, substr_count($srcset, ' 500w'));
    }

    public function test_admin_publication_review_shows_thumbnails_of_every_photo_including_hidden_ones(): void
    {
        $this->seed(RoleSeeder::class);
        $supplier = $this->publicSupplier();
        $visible = $this->publicPhoto($supplier);
        $hidden = $this->publicPhoto($supplier, ['visibility' => 'hidden']);
        $this->withThumb($hidden->mediaAsset);
        $admin = User::factory()->create();
        $admin->assignRole('admin');

        $portfolio = collect($this->actingAs($admin)->getJson("/api/v1/admin/suppliers/{$supplier->ulid}")->assertOk()->json('data.portfolio'))->keyBy('id');
        $this->assertStringEndsWith('/thumb.webp', $portfolio[$hidden->ulid]['thumb_url']);
        $this->assertSame('hidden', $portfolio[$hidden->ulid]['visibility']);
        // Without a thumb variant the card variant stands in.
        $this->assertStringEndsWith('/card.webp', $portfolio[$visible->ulid]['thumb_url']);
    }

    public function test_admin_supplier_review_is_not_open_to_suppliers_or_guests(): void
    {
        $this->seed(RoleSeeder::class);
        $supplier = $this->publicSupplier();
        $this->getJson("/api/v1/admin/suppliers/{$supplier->ulid}")->assertUnauthorized();
        $owner = $this->memberOf($supplier);
        $owner->assignRole('supplier');
        $this->actingAs($owner)->getJson("/api/v1/admin/suppliers/{$supplier->ulid}")->assertForbidden();
    }
}
