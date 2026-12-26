<?php

namespace Tests\Feature\Security;

use App\Enums\SupplierMemberRole;
use App\Jobs\ProcessPortfolioImage;
use App\Models\MediaAsset;
use App\Models\Supplier;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class HostileUploadsTest extends TestCase
{
    use RefreshDatabase;

    private Supplier $supplier;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed([RoleSeeder::class, SubscriptionCatalogueSeeder::class]);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        Storage::fake('local');
        Storage::fake('public');
        Queue::fake();
        $owner = User::factory()->create();
        $owner->assignRole('supplier');
        $this->supplier = Supplier::factory()->create();
        $this->supplier->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
        $this->actingAs($owner);
    }

    private static function jpeg(int $side = 60): string
    {
        ob_start();
        imagejpeg(imagecreatetruecolor($side, $side));

        return ob_get_clean();
    }

    private function send(string $kind, mixed $image): TestResponse
    {
        return $this->post("/api/v1/supplier/businesses/{$this->supplier->ulid}/{$kind}", ['image' => $image, 'rights_attested' => '1'], ['Accept' => 'application/json']);
    }

    private function file(string $name, string $bytes): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'prb');
        file_put_contents($path, $bytes);
        $this->beforeApplicationDestroyed(fn () => @unlink($path));

        return new UploadedFile($path, $name, 'image/jpeg', test: true);
    }

    /** @return array<string, array{string}> */
    public static function kinds(): array
    {
        return ['logo' => ['logo'], 'cover' => ['cover'], 'portfolio' => ['portfolio']];
    }

    #[DataProvider('kinds')]
    public function test_text_or_a_list_instead_of_a_file_is_a_validation_error(string $kind): void
    {
        $statuses = [$this->send($kind, 'not a file')->status(), $this->send($kind, ['a' => 'b'])->status()];
        $this->assertSame([422, 422], $statuses);
    }

    #[DataProvider('kinds')]
    public function test_files_that_are_not_safe_pictures_are_refused(string $kind): void
    {
        $png = fn (int $w, int $h) => "\x89PNG\r\n\x1a\n".pack('N', 13).($ihdr = 'IHDR'.pack('NN', $w, $h)."\x08\x02\0\0\0").pack('N', crc32($ihdr));
        foreach ([
            'text' => ['a.jpg', 'hello'], 'php' => ['a.php.jpg', '<?php echo 1;'], 'gif polyglot' => ['a.jpg', 'GIF89a<?php echo 1;'],
            'html' => ['a.jpg', '<html><script>alert(1)</script>'], 'svg' => ['a.jpg', '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'],
            'svg name' => ['a.svg', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>'], 'bomb' => ['a.png', $png(50000, 50000)],
        ] as $case => [$name, $bytes]) {
            $this->travel(1)->minutes();
            $this->assertSame(422, $this->send($kind, $this->file($name, $bytes))->status(), $case);
        }
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_a_picture_with_code_and_metadata_inside_becomes_a_clean_webp(): void
    {
        $jpeg = self::jpeg();
        $payload = 'GPS 10.0 122.8 <?php system($_GET[0]); ?><script>alert(1)</script>';
        $jpeg = substr($jpeg, 0, 2)."\xFF\xFE".pack('n', strlen($payload) + 2).$payload.substr($jpeg, 2).$payload;
        $this->send('portfolio', $this->file("../../x\0.php.jpg", $jpeg))->assertCreated();
        $asset = MediaAsset::sole();
        $this->assertStringEndsWith('/original.jpg', $asset->path);
        (new ProcessPortfolioImage($asset->id))->handle();
        $this->assertSame([], Storage::disk('local')->allFiles()); // the original is gone
        $files = Storage::disk('public')->allFiles();
        $this->assertCount(3, $files);
        foreach ($files as $file) {
            $bytes = Storage::disk('public')->get($file);
            $this->assertStringEndsWith('.webp', $file);
            $this->assertStringStartsWith('RIFF', $bytes);
            $this->assertStringNotContainsString('<?php', $bytes);
            $this->assertStringNotContainsString('GPS', $bytes);
        }
    }

    public function test_a_truncated_picture_leaves_nothing_public(): void
    {
        ob_start();
        imagepng(imagecreatetruecolor(400, 400), null, 0);
        $this->send('portfolio', $this->file('a.png', substr(ob_get_clean(), 0, 100_000)))->assertCreated();
        try {
            (new ProcessPortfolioImage(MediaAsset::sole()->id))->handle();
        } catch (\Throwable) {
        }
        $this->assertSame('failed', MediaAsset::sole()->processing_status->value);
        $this->assertSame([], Storage::disk('public')->allFiles());
    }

    public function test_evidence_that_is_not_a_document_or_picture_is_refused(): void
    {
        foreach (['<html><script>1</script>', '<svg xmlns="http://www.w3.org/2000/svg"/>', 'GIF89a<?php 1;', "PK\x03\x04", '<?php echo 1;'] as $bytes) {
            $this->travel(1)->minutes();
            $this->post("/api/v1/supplier/businesses/{$this->supplier->ulid}/verification", ['evidence' => [['type' => 'business_document', 'file' => $this->file('permit.pdf', $bytes)]]], ['Accept' => 'application/json'])->assertUnprocessable();
        }
        $this->assertSame([], Storage::disk('local')->allFiles());
    }

    public function test_private_files_need_their_own_valid_signature_and_nobody_can_write(): void
    {
        // The real disk routes; the files here are in the faked disk.
        $disk = Storage::disk('local');
        $disk->put('suppliers/x/verification/secret.pdf', 'SECRET');
        $disk->put('suppliers/x/a.webp', 'photo');
        $disk->buildTemporaryUrlsUsing(fn ($path, $until, $options) => url()->temporarySignedRoute('storage.local', $until, ['path' => $path] + $options, absolute: false));
        $good = $disk->temporaryUrl('suppliers/x/a.webp', now()->addHour());
        $this->get($good)->assertOk();
        foreach (['/storage/suppliers/x/verification/secret.pdf', '/storage/suppliers/x/a.webp', str_replace('a.webp', 'verification/secret.pdf', $good), $good.'&x=1', '/storage/..%2f..%2f.env', '/storage/../../.env'] as $url) {
            $this->assertContains($this->get($url)->status(), [403, 404], $url);
        }
        foreach (['/storage/evil.php', $good, $good.'&upload=1', '/storage/evil.php?upload=1'] as $url) {
            $this->assertContains($this->call('PUT', $url, content: 'x')->status(), [403, 404], $url);
        }
        $this->assertSame('photo', $disk->get('suppliers/x/a.webp'));
        $this->travel(61)->minutes();
        $this->assertContains($this->get($good)->status(), [403, 404]);
    }
}
