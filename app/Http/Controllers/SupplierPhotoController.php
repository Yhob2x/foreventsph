<?php

namespace App\Http\Controllers;

use App\Models\MediaAsset;
use App\Support\Media\DrivePhotos;
use Illuminate\Filesystem\ServeFile;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\Response;
use Throwable;

/**
 * A supplier photo whose file is not in public storage: it is on Google Drive (ADR-0010) or hidden. The web server
 * answers all others itself. Comes before Laravel's own route for signed links, so it answers those for photos too.
 */
class SupplierPhotoController extends Controller
{
    public function __invoke(Request $request, DrivePhotos $photos, string $supplier, string $collection, string $asset, string $file): Response
    {
        $path = "suppliers/{$supplier}/{$collection}/{$asset}/{$file}";
        $media = MediaAsset::query()->where('ulid', $asset)->first();
        $name = basename($file, '.webp');
        $variant = $media?->variants[$name] ?? null;
        abort_unless(($variant['path'] ?? null) === $path, 404);

        $public = ($variant['disk'] ?? 'public') === 'public';
        if (! isset($variant['drive_id'])) {
            abort_if($public && ! Storage::disk('public')->exists($path), 404);

            return $public ? Storage::disk('public')->response($path) : (new ServeFile('local', config('filesystems.disks.local'), true))($request, $path);
        }
        abort_unless($public || $request->hasValidRelativeSignature(), 404);
        // Normally the web server answers for a copy that is here.
        if ($public && Storage::disk('public')->exists($path)) {
            return Storage::disk('public')->response($path);
        }

        try {
            $bytes = $photos->fetch($variant['drive_id']);
        } catch (Throwable $exception) {
            report($exception);

            return response('', 503, ['Cache-Control' => 'no-store', 'Retry-After' => '60']);
        }
        // Hidden while it was being downloaded.
        abort_if($bytes === null || ($public && ! $photos->keepCopy($media, $name, $bytes)), 404);

        return response($bytes, 200, [
            'Content-Type' => 'image/webp',
            'Cache-Control' => $public ? 'public, max-age=2592000' : 'private, no-store',
        ]);
    }
}
