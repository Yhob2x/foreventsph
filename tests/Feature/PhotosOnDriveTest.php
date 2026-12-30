<?php

namespace Tests\Feature;

use App\Exceptions\ApiException;
use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\User;
use App\Services\ContentStudio\ContentPhotos;
use App\Services\Promo\PromoContentBuilder;
use App\Services\Rankings\MonthlyRankingService;
use App\Services\Suppliers\PortfolioService;
use App\Services\Suppliers\ShareCardService;
use App\Support\Media\DrivePhotos;
use Closure;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Console\Scheduling\Schedule;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\File;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use ReflectionMethod;
use RuntimeException;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** Supplier photos on Google Drive (WP-9.26), against a faked Drive that keeps files in memory. */
class PhotosOnDriveTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    /** @var array<string, string> Drive file id => bytes */
    private array $drive = [];

    private bool $driveIsDown = false;

    private bool $driveBreaksFiles = false;

    private bool $driveBreaksDownloads = false;

    private ?Closure $duringTransfer = null;

    private ?Closure $duringCheck = null;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Storage::fake('local');
        config(['services.google_drive' => ['client_id' => 'id', 'client_secret' => 'secret', 'refresh_token' => 'refresh', 'cache_mb' => 500]]);
        Http::preventStrayRequests();
        Http::fake(fn (Request $request) => $this->answer($request));
        $this->supplier = $this->publicSupplier();
    }

    public function test_a_moved_photo_has_a_drive_id_and_no_local_file(): void
    {
        $asset = $this->localPhoto()->mediaAsset;
        $before = $asset->variants;

        app(DrivePhotos::class)->move($asset);

        foreach ($asset->fresh()->variants as $name => $variant) {
            $this->assertSame("bytes of {$name}", $this->drive[$variant['drive_id']]);
            $this->assertSame($before[$name], array_diff_key($variant, ['drive_id' => true]));
            $this->assertNoLocalFile($variant['path']);
        }
        $this->assertCount(2, $this->drive);
    }

    public function test_a_failed_check_keeps_the_local_file(): void
    {
        $asset = $this->localPhoto()->mediaAsset;
        $this->driveBreaksFiles = true;

        try {
            app(DrivePhotos::class)->move($asset);
            $this->fail('A broken upload was accepted.');
        } catch (RuntimeException) {
            foreach ($asset->fresh()->variants as $variant) {
                $this->assertArrayNotHasKey('drive_id', $variant);
                Storage::disk('public')->assertExists($variant['path']);
            }
            $this->assertSame([], $this->drive);
        }
    }

    public function test_moving_twice_uploads_once(): void
    {
        $asset = $this->localPhoto()->mediaAsset;

        app(DrivePhotos::class)->move($asset);
        app(DrivePhotos::class)->move($asset->fresh());

        $this->assertCount(2, $this->requests('POST', '/upload/'));
    }

    public function test_verification_proof_never_moves(): void
    {
        $asset = $this->localPhoto()->mediaAsset;
        $asset->forceFill(['collection' => 'verification_evidence'])->save();

        app(DrivePhotos::class)->move($asset);

        Http::assertNothingSent();
    }

    public function test_a_photo_deleted_during_the_upload_leaves_nothing_on_drive(): void
    {
        $asset = $this->localPhoto()->mediaAsset;
        $this->duringTransfer = fn () => MediaAsset::query()->whereKey($asset->id)->delete();

        app(DrivePhotos::class)->move($asset);

        $this->assertSame([], $this->drive);
    }

    public function test_a_photo_hidden_during_the_upload_stays_private(): void
    {
        $asset = $this->localPhoto()->mediaAsset;
        $this->duringTransfer = fn () => $this->setDisk($asset, 'local');

        app(DrivePhotos::class)->move($asset);

        foreach ($asset->fresh()->variants as $variant) {
            $this->assertSame('local', $variant['disk']);
            $this->assertArrayHasKey('drive_id', $variant);
            $this->assertNoLocalFile($variant['path']);
        }
    }

    public function test_hiding_and_showing_a_drive_photo_needs_no_drive_request(): void
    {
        $photo = $this->drivePhoto();
        $path = $photo->mediaAsset->variants['card']['path'];
        Storage::disk('public')->put($path, 'temporary copy');
        $this->driveIsDown = true;
        $sent = Http::recorded()->count();
        $url = $this->ownerUrl($photo);

        $this->patchJson($url, ['visibility' => 'hidden'])->assertOk();
        foreach ($photo->mediaAsset->fresh()->variants as $variant) {
            $this->assertSame('local', $variant['disk']);
            $this->assertArrayHasKey('drive_id', $variant);
        }
        $this->assertNoLocalFile($path);

        $this->patchJson($url, ['visibility' => 'visible'])->assertOk();
        $this->assertSame(['public'], array_values(array_unique(array_column($photo->mediaAsset->fresh()->variants, 'disk'))));
        $this->assertSame($sent, Http::recorded()->count());
    }

    public function test_hiding_with_an_old_model_keeps_the_drive_id(): void
    {
        $asset = $this->localPhoto()->mediaAsset;
        $old = MediaAsset::query()->findOrFail($asset->id);
        app(DrivePhotos::class)->move($asset);

        app(PortfolioService::class)->takeOffline($old);

        foreach ($asset->fresh()->variants as $variant) {
            $this->assertSame('local', $variant['disk']);
            $this->assertArrayHasKey('drive_id', $variant);
        }
    }

    public function test_deleting_a_photo_deletes_its_drive_files(): void
    {
        $photo = $this->drivePhoto();

        $this->deleteJson($this->ownerUrl($photo))->assertSuccessful();

        $this->assertSame([], $this->drive);
    }

    public function test_the_drive_id_is_not_in_any_response(): void
    {
        $photo = $this->drivePhoto();
        $this->ownerUrl($photo);
        $admin = User::factory()->create();
        $admin->assignRole('admin');
        $owned = "/api/v1/supplier/businesses/{$this->supplier->ulid}/portfolio";

        $answers = [$this->getJson("/api/v1/suppliers/{$this->supplier->slug}")->assertOk()->getContent(), $this->getJson($owned)->assertOk()->getContent()];
        $this->setDisk($photo->mediaAsset, 'local');
        $photo->forceFill(['visibility' => 'hidden'])->save();
        $answers[] = $this->getJson($owned)->assertOk()->assertSee('expiration=')->getContent();
        $this->setDisk($photo->mediaAsset, 'public');
        $answers[] = $this->actingAs($admin)->getJson("/api/v1/admin/suppliers/{$this->supplier->ulid}")->assertOk()->assertSee('card.webp')->getContent();

        foreach ($answers as $answer) {
            $this->assertStringNotContainsString('drive', $answer);
        }
    }

    public function test_a_deleted_business_stays_due_until_drive_has_deleted_its_photos(): void
    {
        $this->drivePhoto();
        $this->supplier->delete();
        Supplier::onlyTrashed()->whereKey($this->supplier->id)->update(['deleted_at' => now()->subDays(60)]);
        $purgedAt = fn () => Supplier::onlyTrashed()->findOrFail($this->supplier->id)->purged_at;

        $this->driveIsDown = true;
        $this->artisan('retention:purge');
        $this->assertNull($purgedAt());

        $this->driveIsDown = false;
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertNotNull($purgedAt());
        $this->assertSame([], $this->drive);
    }

    private function drivePhoto(): PortfolioItem
    {
        $photo = $this->localPhoto();
        app(DrivePhotos::class)->move($photo->mediaAsset);

        return $photo->load('mediaAsset');
    }

    /** Signs in the owner. */
    private function ownerUrl(PortfolioItem $photo): string
    {
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        $owner = $this->memberOf($this->supplier);
        $owner->assignRole('supplier');
        $this->actingAs($owner);

        return "/api/v1/supplier/businesses/{$this->supplier->ulid}/portfolio/{$photo->ulid}";
    }

    public function test_a_public_drive_photo_is_shown_and_kept_as_a_temporary_copy(): void
    {
        $path = $this->drivePhoto()->mediaAsset->variants['card']['path'];

        $response = $this->get("/storage/{$path}")->assertOk()->assertHeader('Content-Type', 'image/webp')->assertHeaderMissing('Set-Cookie');

        $this->assertSame('bytes of card', $response->getContent());
        $this->assertStringContainsString('max-age=2592000', $response->headers->get('Cache-Control'));
        $this->assertStringContainsString('public', $response->headers->get('Cache-Control'));
        $this->assertSame('bytes of card', Storage::disk('public')->get($path));
        $this->assertCount(1, Storage::disk('public')->allFiles());
    }

    public function test_a_hidden_drive_photo_needs_a_signed_link(): void
    {
        $asset = $this->drivePhoto()->mediaAsset;
        $path = $asset->variants['card']['path'];
        $this->setDisk($asset, 'local');

        $this->get("/storage/{$path}")->assertNotFound();
        $response = $this->get($this->signedUrl($path))->assertOk();

        $this->assertSame('bytes of card', $response->getContent());
        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
        $this->assertNoLocalFile($path);
    }

    public function test_a_signed_link_to_a_hidden_photo_that_is_not_on_drive_still_works(): void
    {
        $asset = $this->localPhoto()->mediaAsset;
        app(PortfolioService::class)->takeOffline($asset);
        $path = $asset->variants['card']['path'];

        $this->get("/storage/{$path}")->assertNotFound();
        $this->assertSame('bytes of card', $this->get($this->signedUrl($path))->assertOk()->streamedContent());
    }

    public function test_a_photo_hidden_during_the_download_leaves_no_public_copy(): void
    {
        $asset = $this->drivePhoto()->mediaAsset;
        $path = $asset->variants['card']['path'];
        $this->duringTransfer = fn () => $this->setDisk($asset, 'local');

        $this->get("/storage/{$path}")->assertNotFound();

        $this->assertNoLocalFile($path);
    }

    public function test_an_address_with_another_supplier_or_a_deleted_photo_is_not_found(): void
    {
        $asset = $this->drivePhoto()->mediaAsset;
        $path = $asset->variants['card']['path'];

        $this->get('/storage/'.str_replace($this->supplier->ulid, 'another', $path))->assertNotFound();
        $asset->delete();
        $this->get("/storage/{$path}")->assertNotFound();
    }

    public function test_drive_down_gives_an_answer_that_browsers_do_not_keep(): void
    {
        $path = $this->drivePhoto()->mediaAsset->variants['card']['path'];
        $this->driveIsDown = true;

        $response = $this->get("/storage/{$path}")->assertStatus(503);

        $this->assertStringContainsString('no-store', $response->headers->get('Cache-Control'));
    }

    /** The address of the real private disk; a faked disk makes links without a signature. */
    private function signedUrl(string $path): string
    {
        return URL::temporarySignedRoute('storage.local', now()->addHour(), ['path' => $path], absolute: false);
    }

    public function test_read_uses_the_local_file_without_asking_drive(): void
    {
        $path = $this->localPhoto()->mediaAsset->variants['card']['path'];

        $this->assertSame('bytes of card', app(DrivePhotos::class)->read($path));
        $this->assertNull(app(DrivePhotos::class)->read(null));
        $this->assertNull(app(DrivePhotos::class)->read('suppliers/none/logo/none/card.webp'));
        Http::assertNothingSent();
    }

    public function test_read_gets_a_drive_photo_and_treats_a_drive_error_as_a_missing_photo(): void
    {
        $path = $this->drivePhoto()->mediaAsset->variants['card']['path'];

        $this->assertSame('bytes of card', app(DrivePhotos::class)->read($path));
        $this->driveIsDown = true;
        $this->assertNull(app(DrivePhotos::class)->read($path));
    }

    public function test_pictures_drawn_on_the_server_use_a_photo_that_is_only_on_drive(): void
    {
        $image = imagecreatetruecolor(80, 60);
        ob_start();
        imagewebp($image);
        $webp = (string) ob_get_clean();
        $photo = $this->drivePhoto();
        $this->drive = array_map(fn () => $webp, $this->drive);
        $path = $photo->mediaAsset->variants['large']['path'];
        $photo->setRelation('mediaAsset', $photo->mediaAsset);
        $open = fn (string $class, mixed $argument) => (new ReflectionMethod($class, 'open'))->invoke(app($class), $argument);

        $this->assertNotNull(ContentPhotos::open($path));
        $this->assertNotNull($open(PromoContentBuilder::class, $path));
        $this->assertNotNull($open(ShareCardService::class, $path));
        $this->assertNotNull($open(MonthlyRankingService::class, $photo));
    }

    public function test_no_service_reads_a_photo_from_the_public_disk_alone(): void
    {
        foreach (File::allFiles(app_path('Services')) as $file) {
            if ($file->getFilename() !== 'PortfolioService.php') {
                $this->assertDoesNotMatchRegularExpression('/disk\((\'public\'|\$variant\[).*->get\(/', $file->getContents(), $file->getFilename());
            }
        }
    }

    public function test_to_drive_moves_every_waiting_photo_and_a_second_run_uploads_nothing(): void
    {
        $this->localPhoto();
        $this->localPhoto();

        $this->artisan('photos:to-drive')->expectsOutputToContain('Moved 2 photo(s)')->assertSuccessful();
        $this->assertCount(4, $this->drive);
        $this->assertSame([], Storage::disk('public')->allFiles());

        $this->artisan('photos:to-drive')->expectsOutputToContain('Moved 0 photo(s)')->assertSuccessful();
        $this->assertCount(4, $this->requests('POST', '/upload/'));
    }

    public function test_to_drive_goes_on_after_one_photo_fails_and_the_next_run_moves_it(): void
    {
        $first = $this->localPhoto()->mediaAsset;
        $second = $this->localPhoto()->mediaAsset;
        $this->driveBreaksFiles = true;
        $uploads = 0;
        $this->duringTransfer = function () use (&$uploads): void {
            $this->driveBreaksFiles = ++$uploads === 1;
        };

        $this->artisan('photos:to-drive')->expectsOutputToContain($first->ulid)->assertFailed();
        Storage::disk('public')->assertExists($first->variants['card']['path']);
        $this->assertNoLocalFile($second->variants['card']['path']);

        $this->artisan('photos:to-drive')->assertSuccessful();
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_to_drive_without_credentials_fails_and_changes_nothing(): void
    {
        $this->localPhoto();
        config(['services.google_drive.refresh_token' => null]);

        $this->artisan('photos:to-drive')->expectsOutputToContain('GOOGLE_DRIVE_')->assertFailed();

        $this->assertCount(2, Storage::disk('public')->allFiles());
        Http::assertNothingSent();
    }

    public function test_two_runs_never_work_at_the_same_time(): void
    {
        $this->localPhoto();
        $lock = Cache::lock(DrivePhotos::LOCK, 60);
        $lock->get();

        $this->artisan('photos:to-drive')->expectsOutputToContain('already running')->assertSuccessful();
        $this->artisan('photos:from-drive')->expectsOutputToContain('already running')->assertSuccessful();
        Http::assertNothingSent();

        $lock->release();
        $this->artisan('photos:to-drive')->expectsOutputToContain('Moved 1 photo(s)')->assertSuccessful();
    }

    public function test_from_drive_brings_public_and_hidden_photos_back(): void
    {
        $shown = $this->drivePhoto()->mediaAsset;
        $hidden = $this->drivePhoto()->mediaAsset;
        $this->setDisk($hidden, 'local');

        $this->artisan('photos:from-drive')->expectsOutputToContain('Brought back 2 photo(s)')->assertSuccessful();

        $this->assertSame('bytes of card', Storage::disk('public')->get($shown->variants['card']['path']));
        $this->assertSame('bytes of card', Storage::disk('local')->get($hidden->variants['card']['path']));
        Storage::disk('public')->assertMissing($hidden->variants['card']['path']);
        $this->assertSame([], DrivePhotos::ids($shown->fresh()));
        $this->assertSame([], $this->drive);
    }

    public function test_from_drive_keeps_the_address_of_a_photo_it_could_not_download(): void
    {
        $asset = $this->drivePhoto()->mediaAsset;
        $this->driveIsDown = true;

        $this->artisan('photos:from-drive')->assertFailed();

        $this->assertCount(2, DrivePhotos::ids($asset->fresh()));
    }

    public function test_old_temporary_copies_are_deleted_but_never_the_only_file(): void
    {
        $only = $this->localPhoto()->mediaAsset;
        $only->forceFill(['processing_status' => 'failed'])->save(); // not moved, so its files are the only ones
        $variants = $this->drivePhoto()->mediaAsset->variants;
        $copy = function (string $name, int $days, int $bytes) use ($variants): string {
            Storage::disk('public')->put($variants[$name]['path'], str_repeat('x', $bytes));
            touch(Storage::disk('public')->path($variants[$name]['path']), now()->subDays($days)->getTimestamp());

            return $variants[$name]['path'];
        };
        $lonely = $only->variants['card']['path'];
        touch(Storage::disk('public')->path($lonely), now()->subDays(30)->getTimestamp());

        $old = $copy('card', 8, 10);
        $recent = $copy('large', 2, 10);
        $this->artisan('photos:to-drive')->assertSuccessful();
        Storage::disk('public')->assertMissing($old)->assertExists([$recent, $lonely]);

        config(['services.google_drive.cache_mb' => 1]);
        $older = $copy('card', 3, 700 * 1024);
        $newer = $copy('large', 1, 700 * 1024);
        $this->artisan('photos:to-drive')->assertSuccessful();
        Storage::disk('public')->assertMissing($older)->assertExists([$newer, $lonely]);
    }

    public function test_nothing_moves_by_itself(): void
    {
        $this->assertSame([], array_filter(app(Schedule::class)->events(), fn ($event) => str_contains((string) $event->command, 'photos:')));
    }

    public function test_a_temporary_copy_stays_when_drive_cannot_confirm_the_photo(): void
    {
        $path = $this->oldCopy($this->drivePhoto());
        $this->driveIsDown = true;

        $this->artisan('photos:to-drive')->assertFailed();

        Storage::disk('public')->assertExists($path);
    }

    public function test_a_copy_whose_drive_file_is_gone_becomes_the_lasting_file_and_moves_again(): void
    {
        $photo = $this->drivePhoto();
        $path = $this->oldCopy($photo);
        $lost = $photo->mediaAsset->variants['card']['drive_id'];
        unset($this->drive[$lost]);

        $this->artisan('photos:to-drive')->assertSuccessful();
        Storage::disk('public')->assertExists($path);
        $this->assertArrayNotHasKey('drive_id', $photo->mediaAsset->fresh()->variants['card']);

        $this->artisan('photos:to-drive')->assertSuccessful();
        $this->assertContains('bytes of card', $this->drive);
        $this->assertNoLocalFile($path);
    }

    public function test_cleaning_does_not_delete_a_photo_brought_back_meanwhile(): void
    {
        $photo = $this->drivePhoto();
        $path = $this->oldCopy($photo);
        $this->duringCheck = function () use ($photo): void {
            $asset = MediaAsset::query()->findOrFail($photo->media_asset_id);
            $asset->forceFill(['variants' => array_map(fn (array $variant) => array_diff_key($variant, ['drive_id' => true]), $asset->variants)])->save();
        };

        $this->artisan('photos:to-drive')->assertSuccessful();

        Storage::disk('public')->assertExists($path);
    }

    public function test_bringing_back_a_damaged_download_keeps_the_photo_on_drive(): void
    {
        $asset = $this->drivePhoto()->mediaAsset;
        $this->driveBreaksDownloads = true;

        $this->artisan('photos:from-drive')->assertFailed();

        $this->assertCount(2, DrivePhotos::ids($asset->fresh()));
        $this->assertCount(2, $this->drive);
    }

    public function test_while_drive_is_down_only_the_first_visitor_waits(): void
    {
        $variants = $this->drivePhoto()->mediaAsset->variants;
        $this->driveIsDown = true;
        $this->get("/storage/{$variants['card']['path']}")->assertStatus(503);
        $sent = Http::recorded()->count();

        $this->get("/storage/{$variants['large']['path']}")->assertStatus(503);
        $this->assertSame($sent, Http::recorded()->count());

        $this->driveIsDown = false;
        $this->travel(1)->minutes();
        $this->get("/storage/{$variants['large']['path']}")->assertOk();
    }

    public function test_a_finished_post_is_never_made_without_its_photo_while_drive_is_down(): void
    {
        $path = $this->drivePhoto()->mediaAsset->variants['large']['path'];
        $this->driveIsDown = true;

        foreach ([fn () => ContentPhotos::open($path), fn () => (new ReflectionMethod(PromoContentBuilder::class, 'open'))->invoke(app(PromoContentBuilder::class), $path)] as $open) {
            try {
                $open();
                $this->fail('The picture would be made without its photo.');
            } catch (ApiException $exception) {
                $this->assertSame(503, $exception->status);
            }
        }
    }

    /** A temporary copy of the card that is due for cleaning. */
    private function oldCopy(PortfolioItem $photo): string
    {
        $path = $photo->mediaAsset->variants['card']['path'];
        Storage::disk('public')->put($path, 'bytes of card');
        touch(Storage::disk('public')->path($path), now()->subDays(8)->getTimestamp());

        return $path;
    }

    /** A public photo whose card and large files are on the public disk. */
    private function localPhoto(array $item = []): PortfolioItem
    {
        $photo = $this->publicPhoto($this->supplier, $item);
        foreach ($photo->mediaAsset->variants as $name => $variant) {
            Storage::disk('public')->put($variant['path'], "bytes of {$name}");
        }

        return $photo;
    }

    private function assertNoLocalFile(string $path): void
    {
        Storage::disk('public')->assertMissing($path);
        Storage::disk('local')->assertMissing($path);
    }

    /** What hiding or showing the photo saves, done by another request. */
    private function setDisk(MediaAsset $asset, string $disk): void
    {
        $fresh = MediaAsset::query()->findOrFail($asset->id);
        $fresh->forceFill(['variants' => array_map(fn (array $variant) => ['disk' => $disk] + $variant, $fresh->variants)])->save();
    }

    /** @return array<int, mixed> */
    private function requests(string $method, string $part): array
    {
        return Http::recorded(fn (Request $request) => $request->method() === $method && str_contains($request->url(), $part))->all();
    }

    private function answer(Request $request): mixed
    {
        if (str_contains($request->url(), 'oauth2.googleapis.com/token')) {
            return Http::response(['access_token' => 'token', 'expires_in' => 3599]);
        }
        if ($this->driveIsDown) {
            return Http::response('', 500);
        }
        $id = basename((string) parse_url($request->url(), PHP_URL_PATH));
        if (str_contains($request->url(), '/upload/')) {
            $this->duringTransfer?->__invoke();
            preg_match('/Content-Type: image\/webp\r\n\r\n(.*)\r\n--/s', $request->body(), $match);
            $id = 'drive-'.(count(Http::recorded()) + 1);
            $this->drive[$id] = $match[1];

            return Http::response(['id' => $id, 'size' => (string) strlen($match[1]), 'md5Checksum' => $this->driveBreaksFiles ? 'other' : md5($match[1])]);
        }
        if ($id === 'files') {
            return Http::response(['files' => [['id' => 'folder']]]);
        }
        if ($request->method() === 'DELETE') {
            unset($this->drive[$id]);

            return Http::response('', 204);
        }
        if (str_contains($request->url(), 'fields=md5Checksum')) {
            $this->duringCheck?->__invoke();

            return isset($this->drive[$id]) ? Http::response(['md5Checksum' => md5($this->drive[$id]), 'trashed' => false]) : Http::response('', 404);
        }
        $this->duringTransfer?->__invoke();
        if ($this->driveBreaksDownloads) {
            return Http::response('half');
        }

        return isset($this->drive[$id]) ? Http::response($this->drive[$id]) : Http::response('', 404);
    }
}
