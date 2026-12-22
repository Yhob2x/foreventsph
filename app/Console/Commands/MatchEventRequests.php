<?php

namespace App\Console\Commands;

use App\Enums\EventRequestStatus;
use App\Models\EventRequest;
use App\Services\EventRequests\LeadMatchingService;
use Illuminate\Console\Command;

/** WP-3.1: run matching now for one request, or for every live request (backfill). Idempotent. */
class MatchEventRequests extends Command
{
    protected $signature = 'event-requests:match {ulid? : One request; omit to match every live request}';

    protected $description = 'Match event requests with suppliers and send the leads';

    public function handle(LeadMatchingService $matching): int
    {
        $ulid = $this->argument('ulid');
        $query = EventRequest::query()->whereIn('status', EventRequestStatus::LIVE)->when($ulid, fn ($q) => $q->where('ulid', $ulid));
        if ($ulid !== null && ! $query->exists()) {
            $this->error('No live event request with that id.');

            return self::FAILURE;
        }

        $requests = 0;
        $leads = 0;
        $query->orderBy('id')->chunkById(100, function ($chunk) use ($matching, &$requests, &$leads): void {
            foreach ($chunk as $request) {
                $leads += $matching->match($request);
                $requests++;
            }
        });
        $this->info("Matched {$requests} event request(s); {$leads} new lead(s) sent.");

        return self::SUCCESS;
    }
}
