<?php

namespace App\Jobs;

use App\Support\Media\GoogleDrive;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;

/** Deletes the Google Drive files of a deleted photo; tried again while Drive is down. */
class DeleteDriveFiles implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $tries = 10;

    /** @var list<int> */
    public array $backoff = [60, 300, 900, 3600];

    /** @param list<string> $ids */
    public function __construct(public readonly array $ids) {}

    public function handle(GoogleDrive $drive): void
    {
        foreach ($this->ids as $id) {
            $drive->delete($id);
        }
    }
}
