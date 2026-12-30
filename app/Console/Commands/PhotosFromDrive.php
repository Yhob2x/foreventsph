<?php

namespace App\Console\Commands;

use App\Support\Media\DrivePhotos;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Throwable;

/** Undoes photos:to-drive. Remove its cron job first, or the next run moves the photos again. */
class PhotosFromDrive extends Command
{
    protected $signature = 'photos:from-drive';

    protected $description = 'Bring every supplier photo back from Google Drive to local storage';

    public function handle(DrivePhotos $photos): int
    {
        $lock = Cache::lock(DrivePhotos::LOCK, 3600);
        if (! $lock->get()) {
            $this->warn('Another photo move is already running.');

            return self::SUCCESS;
        }

        try {
            $back = $failed = 0;
            foreach (DrivePhotos::photos()->lazyById(100) as $asset) {
                if (DrivePhotos::ids($asset) === []) {
                    continue;
                }
                try {
                    $photos->bringBack($asset);
                    $back++;
                } catch (Throwable $exception) {
                    report($exception);
                    $this->error("Photo {$asset->ulid} stays on Google Drive: {$exception->getMessage()}");
                    $failed++;
                }
            }
            $this->info("Brought back {$back} photo(s), {$failed} failed.");
        } finally {
            $lock->release();
        }

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }
}
