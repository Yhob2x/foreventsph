<?php

namespace App\Support\Media;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Str;
use RuntimeException;

/** Files in one private folder of the owner's Google Drive (ADR-0010). The drive.file scope shows only files this app made. */
class GoogleDrive
{
    private const FILES = 'https://www.googleapis.com/drive/v3/files';

    private const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

    /** Looked up once per run, never cached longer: photos must not go into a folder the owner has since put in the bin. */
    private ?string $folder = null;

    public function configured(): bool
    {
        return collect(['client_id', 'client_secret', 'refresh_token'])->every(fn (string $key) => filled(config("services.google_drive.{$key}")));
    }

    /** Returns the file id only when Drive reports the same size and MD5 as the bytes sent. */
    public function upload(string $name, string $bytes): string
    {
        $boundary = Str::random(40);
        $metadata = json_encode(['name' => $name, 'parents' => [$this->folder()]], JSON_THROW_ON_ERROR | JSON_UNESCAPED_SLASHES);
        $body = "--{$boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{$metadata}\r\n--{$boundary}\r\nContent-Type: image/webp\r\n\r\n{$bytes}\r\n--{$boundary}--";
        $file = $this->send(fn (PendingRequest $http) => $http->timeout(60)->withBody($body, "multipart/related; boundary={$boundary}")
            ->post(self::UPLOAD.'?uploadType=multipart&fields=id,size,md5Checksum'))->throw()->json();

        if ((int) ($file['size'] ?? -1) !== strlen($bytes) || ($file['md5Checksum'] ?? null) !== md5($bytes)) {
            if (isset($file['id'])) {
                $this->delete($file['id']);
            }
            throw new RuntimeException('Google Drive did not store the photo completely.');
        }

        return $file['id'];
    }

    /** Null when the file is not on Drive any more; any other failure throws. */
    public function download(string $id): ?string
    {
        $response = $this->send(fn (PendingRequest $http) => $http->get(self::FILES.'/'.rawurlencode($id), ['alt' => 'media']));

        if ($response->notFound()) {
            return null;
        }
        $bytes = $response->throw()->body();

        return $bytes !== '' ? $bytes : throw new RuntimeException('Google Drive sent an empty photo.');
    }

    /** What Drive has now, or null. A file in the bin still exists but is deleted after 30 days. @return array{md5: ?string, trashed: bool}|null */
    public function check(string $id): ?array
    {
        $response = $this->send(fn (PendingRequest $http) => $http->get(self::FILES.'/'.rawurlencode($id), ['fields' => 'md5Checksum,trashed']));
        if ($response->notFound()) {
            return null;
        }
        $file = $response->throw()->json();

        return ['md5' => $file['md5Checksum'] ?? null, 'trashed' => (bool) ($file['trashed'] ?? false)];
    }

    public function delete(string $id): void
    {
        $response = $this->send(fn (PendingRequest $http) => $http->delete(self::FILES.'/'.rawurlencode($id)));
        if (! $response->notFound()) {
            $response->throw();
        }
    }

    /**
     * @param  callable(PendingRequest): Response  $request
     *
     * @throws ConnectionException|RequestException
     */
    private function send(callable $request): Response
    {
        $http = fn () => Http::withToken($this->token())->connectTimeout(5)->timeout(15);
        $response = $request($http());
        if ($response->unauthorized()) {
            Cache::forget('google-drive:token');
            $response = $request($http());
        }

        return $response;
    }

    private function token(): string
    {
        return Cache::remember('google-drive:token', now()->addMinutes(50), fn (): string => Http::asForm()->connectTimeout(5)->timeout(15)
            ->post('https://oauth2.googleapis.com/token', [
                'grant_type' => 'refresh_token',
                'client_id' => config('services.google_drive.client_id'),
                'client_secret' => config('services.google_drive.client_secret'),
                'refresh_token' => config('services.google_drive.refresh_token'),
            ])->throw()->json('access_token'));
    }

    /** Only photos:to-drive uploads, one run at a time, so two folders cannot be made at once. */
    private function folder(): string
    {
        if ($this->folder !== null) {
            return $this->folder;
        }
        $name = 'foreventsPh photos ('.config('app.env').')';
        $type = 'application/vnd.google-apps.folder';
        $found = $this->send(fn (PendingRequest $http) => $http->get(self::FILES, [
            'q' => "name='{$name}' and mimeType='{$type}' and trashed=false", 'fields' => 'files(id)',
        ]))->throw()->json('files.0.id');

        return $this->folder = $found ?? $this->send(fn (PendingRequest $http) => $http->post(self::FILES.'?fields=id', ['name' => $name, 'mimeType' => $type]))->throw()->json('id');
    }
}
