<?php

namespace App\Console\Commands;

use App\Services\Suppliers\ShareCardService;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Storage;

/** Deletes cached share cards after 30 days; one that is still used is drawn again on the next request. */
class PruneShareCards extends Command
{
    protected $signature = 'share-cards:prune';

    protected $description = 'Delete cached share card images older than 30 days';

    public function handle(): int
    {
        $disk = Storage::disk(ShareCardService::DISK);
        $old = array_filter($disk->allFiles(ShareCardService::DIRECTORY), fn (string $file) => $disk->lastModified($file) < now()->subDays(30)->getTimestamp());
        $disk->delete(array_values($old));
        $this->info('Deleted '.count($old).' share card(s).');

        return self::SUCCESS;
    }
}
