<?php

namespace Tests\Feature;

use App\Support\Media\GoogleDrive;
use Illuminate\Http\Client\Request;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Facades\Http;
use RuntimeException;
use Tests\TestCase;

/** The Google Drive client against faked answers; no test talks to Google. */
class GoogleDriveTest extends TestCase
{
    protected function setUp(): void
    {
        parent::setUp();
        Http::preventStrayRequests();
        config(['services.google_drive' => ['client_id' => 'id', 'client_secret' => 'secret', 'refresh_token' => 'refresh', 'cache_mb' => 500]]);
    }

    public function test_upload_returns_the_id_when_size_and_md5_match(): void
    {
        $this->fakeDrive(['*/upload/drive/v3/files*' => Http::response(['id' => 'file-1', 'size' => '4', 'md5Checksum' => md5('webp')])]);

        $this->assertSame('file-1', app(GoogleDrive::class)->upload('suppliers/a/card.webp', 'webp'));

        Http::assertSent(fn (Request $request) => str_contains($request->url(), 'uploadType=multipart')
            && str_contains($request->body(), '"parents":["folder-1"]') && str_contains($request->body(), 'webp')
            && $request->hasHeader('Authorization', 'Bearer token-1'));
    }

    public function test_upload_with_another_md5_deletes_the_drive_file_and_throws(): void
    {
        $this->fakeDrive([
            '*/upload/drive/v3/files*' => Http::response(['id' => 'file-1', 'size' => '4', 'md5Checksum' => md5('other')]),
            '*/drive/v3/files/file-1*' => Http::response('', 204),
        ]);

        try {
            app(GoogleDrive::class)->upload('card.webp', 'webp');
            $this->fail('A wrong checksum was accepted.');
        } catch (RuntimeException) {
            Http::assertSent(fn (Request $request) => $request->method() === 'DELETE' && str_contains($request->url(), '/files/file-1'));
        }
    }

    public function test_the_folder_is_created_once(): void
    {
        $this->fakeDrive([
            '*/upload/drive/v3/files*' => Http::response(['id' => 'file-1', 'size' => '4', 'md5Checksum' => md5('webp')]),
            '*/drive/v3/files*' => fn (Request $request) => Http::response($request->method() === 'POST' ? ['id' => 'folder-new'] : ['files' => []]),
        ]);

        $drive = app(GoogleDrive::class);
        $drive->upload('a.webp', 'webp');
        $drive->upload('b.webp', 'webp');

        $this->assertCount(1, Http::recorded(fn (Request $request) => $request->method() === 'POST' && str_ends_with((string) parse_url($request->url(), PHP_URL_PATH), '/drive/v3/files')
            && ! str_contains($request->url(), '/upload/')));
    }

    public function test_a_rejected_token_is_renewed_once(): void
    {
        $this->fakeDrive(['*/drive/v3/files/file-1*' => Http::sequence()->push('', 401)->push('webp')]);

        $this->assertSame('webp', app(GoogleDrive::class)->download('file-1'));
        $this->assertCount(2, Http::recorded(fn (Request $request) => str_contains($request->url(), '/token')));
    }

    public function test_missing_files_are_null_and_already_deleted(): void
    {
        $this->fakeDrive(['*/drive/v3/files/gone*' => Http::response('', 404)]);

        $this->assertNull(app(GoogleDrive::class)->download('gone'));
        app(GoogleDrive::class)->delete('gone');
    }

    public function test_a_drive_error_throws(): void
    {
        $this->fakeDrive(['*/drive/v3/files/file-1*' => Http::response('', 500)]);

        foreach (['download', 'delete'] as $method) {
            try {
                app(GoogleDrive::class)->{$method}('file-1');
                $this->fail("{$method} hid a Drive error.");
            } catch (RequestException $exception) {
                $this->assertSame(500, $exception->response->status());
            }
        }
    }

    /** @param array<string, mixed> $answers */
    private function fakeDrive(array $answers): void
    {
        Http::fake(['https://oauth2.googleapis.com/token' => Http::response(['access_token' => 'token-1', 'expires_in' => 3599])] + $answers
            + ['*/drive/v3/files*' => Http::response(['files' => [['id' => 'folder-1']]])]);
    }
}
