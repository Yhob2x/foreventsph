<?php

namespace Tests\Concerns;

use App\Enums\LocationType;
use App\Enums\SupplierMemberRole;
use App\Models\Location;
use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Support\Str;

/** Public suppliers and photos for the WP-2.3 tests (same rules as PortfolioFeedApiTest). */
trait PublicPortfolioFixtures
{
    private ?Location $fixtureCity = null;

    protected function publicSupplier(bool $published = true, array $attributes = []): Supplier
    {
        if ($this->fixtureCity === null) {
            $this->seed(SupplierCategorySeeder::class);
            $this->fixtureCity = new Location;
            $this->fixtureCity->forceFill([
                'name' => 'City of Kabankalan', 'slug' => 'kabankalan-city', 'type' => LocationType::City,
                'is_active' => true, 'psgc_code' => '9920000000',
            ])->save();
        }
        $factory = Supplier::factory();
        $supplier = ($published ? $factory->published() : $factory)->create($attributes);
        $supplier->categories()->attach(SupplierCategory::where('slug', 'photography')->firstOrFail()->id, ['is_primary' => true, 'sort_order' => 0]);
        $supplier->serviceAreas()->attach($this->fixtureCity->id);

        return $supplier;
    }

    /** The profile picture and the cover photo a business needs to go live. */
    protected function profileImages(Supplier $supplier): Supplier
    {
        foreach (['logo', 'cover'] as $collection) {
            $ulid = (string) Str::ulid();
            $asset = MediaAsset::forceCreate([
                'ulid' => $ulid, 'supplier_id' => $supplier->id, 'collection' => $collection, 'disk' => 'local',
                'path' => "suppliers/{$supplier->ulid}/{$collection}/{$ulid}/original.jpg", 'visibility' => 'public',
                'mime_type' => 'image/jpeg', 'size_bytes' => 1000, 'checksum_sha256' => hash('sha256', $ulid),
                'processing_status' => 'ready',
            ]);
            $supplier->forceFill(["{$collection}_media_asset_id" => $asset->id])->save();
        }

        return $supplier;
    }

    protected function publicPhoto(Supplier $supplier, array $item = []): PortfolioItem
    {
        $ulid = (string) Str::ulid();
        $variant = fn (string $name, int $w) => ['disk' => 'public', 'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/{$name}.webp", 'width' => $w, 'height' => (int) ($w * 0.75), 'mime_type' => 'image/webp'];
        $asset = MediaAsset::forceCreate([
            'ulid' => $ulid, 'supplier_id' => $supplier->id, 'collection' => 'portfolio', 'disk' => 'local',
            'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/original.jpg", 'visibility' => 'public',
            'mime_type' => 'image/jpeg', 'size_bytes' => 1000, 'checksum_sha256' => str_repeat('a', 64),
            'variants' => ['card' => $variant('card', 800), 'large' => $variant('large', 1600)],
            'processing_status' => 'ready',
        ]);

        return PortfolioItem::forceCreate(array_merge([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'media_asset_id' => $asset->id,
            'item_type' => 'image', 'caption' => 'Garden wedding', 'alt_text' => 'Couple under trees',
            'visibility' => 'visible', 'moderation_status' => 'approved', 'rights_attested_at' => now(), 'sort_order' => 0,
        ], $item));
    }

    protected function memberOf(Supplier $supplier): User
    {
        $user = User::factory()->create();
        $supplier->members()->attach($user->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);

        return $user;
    }
}
