<?php

namespace App\Console\Commands;

use App\Support\Media\DrivePhotos;
use App\Support\Media\GoogleDrive;
use App\Support\SystemStatus;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Cache;
use Throwable;

/** Runs only when someone calls it or a cron job of the hosting does (owner decision 2026-12-30); the app never schedules it. */
class PhotosToDrive extends Command
{
    /** This many failures in a row mean Drive itself is not working. */
    private const GIVE_UP_AFTER = 10;

    protected $signature = 'photos:to-drive';

    protected $description = 'Move supplier photos from local storage to Google Drive, then delete old temporary copies';

    public function handle(DrivePhotos $photos, GoogleDrive $drive): int
    {
        if (! $drive->configured()) {
            $this->error('Set GOOGLE_DRIVE_CLIENT_ID, GOOGLE_DRIVE_CLIENT_SECRET and GOOGLE_DRIVE_REFRESH_TOKEN in .env first.');

            return self::FAILURE;
        }
        $lock = Cache::lock(DrivePhotos::LOCK, 3600);
        if (! $lock->get()) {
            $this->warn('Another photo move is already running.');

            return self::SUCCESS;
        }

        try {
            $moved = $failed = $inARow = 0;
            foreach (DrivePhotos::photos()->lazyById(100) as $asset) {
                if (! DrivePhotos::waits($asset)) {
                    continue;
                }
                try {
                    $photos->move($asset);
                    $moved++;
                    $inARow = 0;
                } catch (Throwable $exception) {
                    report($exception);
                    $this->error("Photo {$asset->ulid} stays in local storage: {$exception->getMessage()}");
                    $failed++;
                    if (++$inARow === self::GIVE_UP_AFTER) {
                        $this->error('Google Drive does not answer correctly, so this run stops here.');
                        break;
                    }
                }
            }
            $deleted = 0;
            try {
                $deleted = $photos->pruneCopies();
            } catch (Throwable $exception) {
                report($exception);
                $this->error("Temporary copies stay, because Google Drive could not confirm the photos: {$exception->getMessage()}");
                $failed++;
            }
            $this->info("Moved {$moved} photo(s) to Google Drive, {$failed} failed, deleted {$deleted} old temporary file(s).");
        } finally {
            $lock->release();
        }

        // The hosting's cron job runs this, not the app's scheduler, so it reports to the admin overview itself.
        $failed === 0 ? SystemStatus::taskFinished($this->signature) : SystemStatus::taskFailed($this->signature);

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }
}
