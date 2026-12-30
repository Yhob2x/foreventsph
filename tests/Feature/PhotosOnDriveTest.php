<?php

namespace Tests\Feature;

use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Support\Media\DrivePhotos;
use Closure;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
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

    private ?Closure $duringTransfer = null;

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
        $this->duringTransfer?->__invoke();

        return isset($this->drive[$id]) ? Http::response($this->drive[$id]) : Http::response('', 404);
    }
}
