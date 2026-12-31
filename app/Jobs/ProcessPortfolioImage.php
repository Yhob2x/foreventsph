<?php

namespace App\Jobs;

use App\Enums\MediaProcessingStatus;
use App\Enums\ModerationStatus;
use App\Enums\PortfolioItemVisibility;
use App\Enums\SupplierStatus;
use App\Models\MediaAsset;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Services\Suppliers\PortfolioService;
use App\Services\Suppliers\ProfileCompleteness;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * Builds public WebP variants (thumb 400, card 800, large 1600 px wide) for any supplier image
 * collection (portfolio, logo, cover), then deletes the private original to save storage.
 */
class ProcessPortfolioImage implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    private const WIDTHS = ['thumb' => 400, 'card' => 800, 'large' => 1600];

    /** WebP cannot be taller than this; a long menu screenshot is scaled down instead of failing. */
    private const WEBP_MAX_SIDE = 16383;

    public int $tries = 3;

    public int $timeout = 120;

    public function __construct(public readonly int $mediaAssetId) {}

    public function handle(): void
    {
        $asset = MediaAsset::query()->with('supplier')->find($this->mediaAssetId);
        if ($asset === null || $asset->processing_status === MediaProcessingStatus::Ready) {
            return;
        }

        // A 100 MP upload decodes to ~400 MB in GD, plus a copy when it is rotated.
        ini_set('memory_limit', '1024M');

        $asset->forceFill([
            'processing_status' => MediaProcessingStatus::Processing,
            'processing_error' => null,
        ])->save();

        $written = [];
        try {
            $source = Storage::disk($asset->disk)->get($asset->path);
            $image = imagecreatefromstring($source);
            if ($image === false) {
                throw new \RuntimeException('The uploaded image could not be decoded.');
            }

            $image = self::orient($image, $source, $asset->mime_type);
            $width = imagesx($image);
            $height = imagesy($image);
            $base = self::directory($asset, $asset->supplier);
            $variants = [];

            foreach (self::WIDTHS as $name => $maxWidth) {
                $scale = min(1, $maxWidth / $width, self::WEBP_MAX_SIDE / $height);
                $targetWidth = max(1, (int) round($width * $scale));
                $targetHeight = max(1, (int) round($height * $scale));
                $canvas = imagecreatetruecolor($targetWidth, $targetHeight);
                imagealphablending($canvas, false);
                imagesavealpha($canvas, true);
                $transparent = imagecolorallocatealpha($canvas, 0, 0, 0, 127);
                imagefilledrectangle($canvas, 0, 0, $targetWidth, $targetHeight, $transparent);
                imagecopyresampled($canvas, $image, 0, 0, 0, 0, $targetWidth, $targetHeight, $width, $height);

                ob_start();
                $encoded = imagewebp($canvas, null, 82);
                $webp = ob_get_clean();
                imagedestroy($canvas);

                if (! $encoded || ! is_string($webp) || $webp === '') {
                    throw new \RuntimeException('WebP encoding failed.');
                }

                $path = "{$base}/{$name}.webp";
                if (! Storage::disk('public')->put($path, $webp, ['visibility' => 'public'])) {
                    throw new \RuntimeException('Unable to store the generated WebP variant.');
                }
                $written[] = $path;
                $variants[$name] = [
                    'disk' => 'public',
                    'path' => $path,
                    'url' => Storage::disk('public')->url($path),
                    'width' => $targetWidth,
                    'height' => $targetHeight,
                    'mime_type' => 'image/webp',
                ];
            }

            imagedestroy($image);
            // The photo or its business may have been deleted while this ran: then nothing public may stay behind.
            $saved = DB::transaction(function () use ($asset, $width, $height, $variants): bool {
                // The business first, in the order its deletion takes the locks.
                $supplier = Supplier::query()->whereKey($asset->supplier_id)->lockForUpdate()->first();
                $current = $supplier === null ? null : MediaAsset::query()->whereKey($asset->getKey())->lockForUpdate()->first();
                $current?->forceFill([
                    'width' => $width,
                    'height' => $height,
                    'variants' => $variants,
                    'visibility' => 'public',
                    'processing_status' => MediaProcessingStatus::Ready,
                    'processing_error' => null,
                    'exif_stripped_at' => now(),
                ])->save();
                // Hidden by the supplier or removed by an admin while it was processing: the files go straight to the private disk.
                $item = $current === null ? null : PortfolioItem::query()->where('media_asset_id', $current->id)->first();
                if ($current !== null && $supplier->status === SupplierStatus::Suspended) {
                    app(PortfolioService::class)->takeOffline($current); // reinstating the business brings the files back
                } elseif ($item !== null && ($item->visibility === PortfolioItemVisibility::Hidden || $item->moderation_status === ModerationStatus::Removed)) {
                    app(PortfolioService::class)->makeFilesPrivate($item->setRelation('mediaAsset', $current));
                }
                // A photo counts toward completeness only once it is ready, so store the score again now.
                if ($supplier !== null) {
                    app(ProfileCompleteness::class)->refresh($supplier);
                }

                return $current !== null;
            });
            if (! $saved) {
                Storage::disk('public')->delete($written);

                return;
            }

            // Only the compressed WebP variants are kept (owner decision 2026-12-20).
            Storage::disk($asset->disk)->delete($asset->path);
        } catch (Throwable $exception) {
            foreach ($written as $path) {
                Storage::disk('public')->delete($path);
            }
            $asset->forceFill([
                'processing_status' => MediaProcessingStatus::Failed,
                'processing_error' => mb_substr($exception->getMessage(), 0, 500),
            ])->save();
            throw $exception;
        }
    }

    /** A timeout or a killed worker skips the catch above; without this the photo would stay "Processing". */
    public function failed(?Throwable $exception): void
    {
        $asset = MediaAsset::withTrashed()->whereKey($this->mediaAssetId)->where('processing_status', MediaProcessingStatus::Processing)->first();
        if ($asset === null) {
            return;
        }
        $asset->forceFill([
            'processing_status' => MediaProcessingStatus::Failed,
            'processing_error' => mb_substr($exception?->getMessage() ?? 'The image job stopped.', 0, 500),
        ])->save();
        // Public files it had already written are listed nowhere else.
        $supplier = Supplier::withTrashed()->find($asset->supplier_id);
        if ($supplier !== null) {
            Storage::disk('public')->delete(array_map(
                fn (string $name): string => self::directory($asset, $supplier)."/{$name}.webp", array_keys(self::WIDTHS)));
        }
    }

    private static function directory(MediaAsset $asset, Supplier $supplier): string
    {
        return "suppliers/{$supplier->ulid}/{$asset->collection->value}/{$asset->ulid}";
    }

    /** Turns a phone photo upright; also used for the home hero (HomeHero). */
    public static function orient(\GdImage $image, string $source, string $mime): \GdImage
    {
        if ($mime !== 'image/jpeg') {
            return $image;
        }

        $orientation = self::jpegOrientation($source);
        $angle = match ($orientation) {
            3 => 180,
            5, 6, 7 => -90,
            8 => 90,
            default => 0,
        };
        $flip = match ($orientation) {
            2, 5 => IMG_FLIP_HORIZONTAL,
            4, 7 => IMG_FLIP_VERTICAL,
            default => null,
        };
        if ($angle === 0 && $flip === null) {
            return $image;
        }

        if ($angle !== 0) {
            $rotated = imagerotate($image, $angle, 0);
            imagedestroy($image);
            if (! $rotated instanceof \GdImage) {
                throw new \RuntimeException('Unable to auto-orient the uploaded image.');
            }
            $image = $rotated;
        }
        if ($flip !== null && ! imageflip($image, $flip)) {
            imagedestroy($image);
            throw new \RuntimeException('Unable to apply the uploaded image orientation.');
        }

        return $image;
    }

    /** Reads the TIFF orientation tag without requiring PHP's optional EXIF extension. */
    private static function jpegOrientation(string $jpeg): int
    {
        if (substr($jpeg, 0, 2) !== "\xFF\xD8") {
            return 1;
        }

        $offset = 2;
        $length = strlen($jpeg);
        while ($offset + 4 < $length) {
            if (ord($jpeg[$offset]) !== 0xFF) {
                break;
            }
            $marker = ord($jpeg[$offset + 1]);
            $segmentLength = unpack('n', substr($jpeg, $offset + 2, 2))[1] ?? 0;
            if ($segmentLength < 2 || $offset + 2 + $segmentLength > $length) {
                break;
            }
            if ($marker === 0xE1 && substr($jpeg, $offset + 4, 6) === "Exif\0\0") {
                $tiff = $offset + 10;
                if ($tiff + 8 > $length) {
                    return 1;
                }
                $endian = substr($jpeg, $tiff, 2);
                $little = $endian === 'II';
                if (! $little && $endian !== 'MM') {
                    return 1;
                }
                $u16 = static fn (int $at): int => (int) (unpack($little ? 'v' : 'n', substr($jpeg, $at, 2))[1] ?? 0);
                $u32 = static fn (int $at): int => (int) (unpack($little ? 'V' : 'N', substr($jpeg, $at, 4))[1] ?? 0);
                if ($u16($tiff + 2) !== 42) {
                    return 1;
                }
                $ifd = $tiff + $u32($tiff + 4);
                if ($ifd + 2 > $length) {
                    return 1;
                }
                $entries = min(512, $u16($ifd));
                for ($i = 0; $i < $entries; $i++) {
                    $entry = $ifd + 2 + ($i * 12);
                    if ($entry + 12 > $length) {
                        break;
                    }
                    if ($u16($entry) === 0x0112 && $u16($entry + 2) === 3 && $u32($entry + 4) === 1) {
                        return $u16($entry + 8);
                    }
                }

                return 1;
            }
            if (in_array($marker, [0xD8, 0xD9, 0xDA], true)) {
                break;
            }
            $offset += 2 + $segmentLength;
        }

        return 1;
    }
}
