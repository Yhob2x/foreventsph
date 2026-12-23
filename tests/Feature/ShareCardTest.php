<?php

namespace Tests\Feature;

use App\Enums\LocationType;
use App\Enums\ShareCardTemplate;
use App\Enums\SupplierStatus;
use App\Http\Controllers\Api\Public\SupplierDiscoveryController;
use App\Models\Location;
use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Services\Suppliers\ShareCardService;
use App\Support\ShareCards\ShareCardStyle;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Social share cards (WP-2.14): what a card may show, every design, caching and cleanup. */
class ShareCardTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Storage::fake('public');
        config(['app.url' => 'https://foreventsph.test']);
        $this->seed(SupplierCategorySeeder::class);
    }

    private function supplier(string $category = 'photography'): Supplier
    {
        $supplier = Supplier::factory()->published()->create(['name' => 'Sulyap Studio', 'tagline' => 'Weddings and debuts']);
        $supplier->categories()->attach(SupplierCategory::where('slug', $category)->firstOrFail()->id, ['is_primary' => true, 'sort_order' => 0]);
        $city = new Location;
        $city->forceFill(['name' => 'City of Kabankalan', 'slug' => 'kabankalan-city-'.Str::lower(Str::random(4)), 'type' => LocationType::City, 'is_active' => true, 'psgc_code' => (string) random_int(1000000000, 9999999999)])->save();
        $supplier->serviceAreas()->attach($city->id);
        $supplier->forceFill(['base_location_id' => $city->id])->save();

        return $supplier;
    }

    /** A public photo with a real picture file, so the card draws it. */
    private function photo(Supplier $supplier, array $item = [], int $width = 900, int $height = 600): PortfolioItem
    {
        $ulid = (string) Str::ulid();
        $path = "p/{$ulid}/large.jpg";
        $image = imagecreatetruecolor($width, $height);
        imagefill($image, 0, 0, imagecolorallocate($image, random_int(0, 255), 120, 80));
        ob_start();
        imagejpeg($image);
        Storage::disk('public')->put($path, (string) ob_get_clean());

        $asset = MediaAsset::forceCreate([
            'ulid' => $ulid, 'supplier_id' => $supplier->id, 'collection' => 'portfolio', 'disk' => 'local',
            'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/original.jpg", 'visibility' => 'public',
            'mime_type' => 'image/jpeg', 'size_bytes' => 1000, 'checksum_sha256' => str_repeat('a', 64),
            'variants' => ['large' => ['disk' => 'public', 'path' => $path, 'width' => $width, 'height' => $height, 'mime_type' => 'image/jpeg']],
            'processing_status' => 'ready',
        ]);

        return PortfolioItem::forceCreate(array_merge([
            'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'media_asset_id' => $asset->id,
            'item_type' => 'image', 'caption' => 'Garden wedding', 'alt_text' => 'Couple under trees',
            'visibility' => 'visible', 'moderation_status' => 'approved', 'rights_attested_at' => now(), 'sort_order' => 0,
        ], $item));
    }

    private function publicSupplier(Supplier $supplier): Supplier
    {
        $supplier = $supplier->fresh();
        app(SupplierDiscoveryController::class)->show($supplier);

        return $supplier;
    }

    public function test_every_design_draws_a_1200_by_630_card_for_a_profile_and_a_work(): void
    {
        $supplier = $this->supplier();
        $wide = $this->photo($supplier);
        $tall = $this->photo($supplier, ['caption' => 'Debut portrait'], 600, 900);

        foreach (ShareCardTemplate::cases() as $template) {
            foreach ([[], ['photo' => $wide->ulid], ['photo' => $tall->ulid], ['feature' => $tall->ulid]] as $choice) {
                $query = http_build_query([...$choice, 'template' => $template->value, 'format' => 'png']);
                $response = $this->get("/share/suppliers/{$supplier->slug}/card?{$query}")->assertOk()->assertHeader('Content-Type', 'image/png');
                $this->assertSame([1200, 630], array_slice(getimagesizefromstring($response->getContent()), 0, 2), "{$template->value} {$query}");
            }
        }
    }

    public function test_a_card_without_any_photo_still_draws(): void
    {
        $supplier = $this->supplier('sounds-lights');

        foreach (ShareCardTemplate::cases() as $template) {
            $this->get("/share/suppliers/{$supplier->slug}/card?template={$template->value}")->assertOk()->assertHeader('Content-Type', 'image/jpeg');
        }
    }

    public function test_a_hidden_or_unapproved_photo_never_reaches_a_card(): void
    {
        $supplier = $this->supplier();
        $visible = $this->photo($supplier);
        $hidden = $this->photo($supplier, ['visibility' => 'hidden', 'caption' => 'Secret', 'appreciations_count' => 99]);
        $removed = $this->photo($supplier, ['moderation_status' => 'removed', 'caption' => 'Removed', 'appreciations_count' => 99]);
        $other = $this->photo($this->supplier(), ['caption' => 'Not theirs']);
        $cards = app(ShareCardService::class);
        $public = $this->publicSupplier($supplier);

        foreach ([$hidden, $removed, $other] as $item) {
            $asWork = $cards->card($public, photo: $item->ulid);
            $this->assertFalse($asWork->work);
            $this->assertSame('Sulyap Studio', $asWork->title);
            $this->assertSame($visible->mediaAsset->variants['large']['path'], $asWork->photoPath);

            $featured = $cards->card($public, feature: $item->ulid);
            $this->assertSame($visible->mediaAsset->variants['large']['path'], $featured->photoPath);
        }
    }

    public function test_a_work_card_shows_that_work_and_a_profile_card_the_chosen_or_most_liked_photo(): void
    {
        $supplier = $this->supplier();
        $first = $this->photo($supplier, ['sort_order' => 0]);
        $liked = $this->photo($supplier, ['sort_order' => 1, 'appreciations_count' => 5, 'caption' => null]);
        $cards = app(ShareCardService::class);
        $public = $this->publicSupplier($supplier);

        $profile = $cards->card($public);
        $this->assertFalse($profile->work);
        $this->assertSame($liked->mediaAsset->variants['large']['path'], $profile->photoPath);
        $this->assertSame('Weddings and debuts', $profile->text);
        $this->assertSame('City of Kabankalan', $profile->location);
        $this->assertSame("https://foreventsph.test/suppliers/{$supplier->slug}", $profile->url);
        $this->assertSame(ShareCardTemplate::Editorial, $profile->template); // photography's suggestion

        $this->assertSame($first->mediaAsset->variants['large']['path'], $cards->card($public, feature: $first->ulid)->photoPath);

        $work = $cards->card($public, ShareCardTemplate::Bold, $first->ulid);
        $this->assertTrue($work->work);
        $this->assertSame('Garden wedding', $work->title);
        $this->assertSame('Sulyap Studio', $work->byline);
        $this->assertSame('Photography', $work->category);
        $this->assertSame(ShareCardTemplate::Bold, $work->template);
        $this->assertSame("https://foreventsph.test/suppliers/{$supplier->slug}#photo-{$first->ulid}", $work->url);
        $this->assertSame("foreventsph.test/suppliers/{$supplier->slug}", $work->displayUrl());

        // A work without a caption is titled with the business name.
        $this->assertSame('Sulyap Studio', $cards->card($public, photo: $liked->ulid)->title);
    }

    public function test_each_category_gets_its_own_presentation(): void
    {
        $style = fn (?string $slug) => ShareCardStyle::for($slug === null ? null : SupplierCategory::where('slug', $slug)->firstOrFail());

        $this->assertSame(ShareCardTemplate::Editorial, $style('photography')->template);
        $this->assertSame('View portfolio', $style('photography')->cta);
        $this->assertSame(ShareCardTemplate::Minimalist, $style('catering')->template);
        $this->assertSame('arch', $style('event-styling-florists')->shape);
        $this->assertTrue($style('event-styling-florists')->italic);
        $this->assertSame(ShareCardTemplate::Modern, $style('sounds-lights')->template);
        $this->assertTrue($style('sounds-lights')->dark);
        $this->assertSame(ShareCardTemplate::Minimalist, $style(null)->template);

        $supplier = $this->supplier('sounds-lights');
        $this->getJson("/api/v1/suppliers/{$supplier->slug}")->assertOk()->assertJsonPath('data.share_template', 'modern');
    }

    public function test_card_is_cookie_free_cached_and_answers_not_modified(): void
    {
        $supplier = $this->supplier();
        $photo = $this->photo($supplier);

        $first = $this->get("/share/suppliers/{$supplier->slug}/card?photo={$photo->ulid}")->assertOk()
            ->assertHeader('Content-Type', 'image/jpeg')->assertHeaderMissing('Set-Cookie');
        $this->assertStringContainsString('public', (string) $first->headers->get('Cache-Control'));
        $this->assertCount(1, Storage::disk('local')->allFiles("share-cards/{$supplier->ulid}"));

        $this->get("/share/suppliers/{$supplier->slug}/card?photo={$photo->ulid}", ['If-None-Match' => (string) $first->headers->get('ETag')])->assertStatus(304);

        // A new caption is a new card, so link previews never keep the old picture.
        $before = app(ShareCardService::class)->card($this->publicSupplier($supplier), photo: $photo->ulid)->hash();
        $photo->update(['caption' => 'Beach wedding']);
        $this->assertNotSame($before, app(ShareCardService::class)->card($this->publicSupplier($supplier), photo: $photo->ulid)->hash());
    }

    public function test_card_is_only_for_public_suppliers(): void
    {
        $suspended = Supplier::factory()->published()->create(['status' => SupplierStatus::Suspended]);

        $this->get("/share/suppliers/{$suspended->slug}/card")->assertNotFound();
        $this->get('/share/suppliers/no-such-supplier/card')->assertNotFound();
    }

    public function test_prune_deletes_cards_older_than_30_days(): void
    {
        $disk = Storage::disk('local');
        $disk->put('share-cards/a/old.jpg', 'x');
        $disk->put('share-cards/a/new.jpg', 'x');
        touch($disk->path('share-cards/a/old.jpg'), now()->subDays(31)->getTimestamp());

        $this->artisan('share-cards:prune')->expectsOutput('Deleted 1 share card(s).')->assertSuccessful();

        $this->assertFalse($disk->exists('share-cards/a/old.jpg'));
        $this->assertTrue($disk->exists('share-cards/a/new.jpg'));
    }
}
