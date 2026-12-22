<?php

namespace App\Jobs;

use App\Models\EventRequest;
use App\Services\EventRequests\LeadMatchingService;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldBeUnique;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;

/** Queued matching for one event request (WP-3.1, BR-157). One pending job per request; the service is idempotent. */
class MatchEventRequest implements ShouldBeUnique, ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable;

    public int $tries = 3;

    public function __construct(public readonly int $eventRequestId) {}

    public function uniqueId(): string
    {
        return (string) $this->eventRequestId;
    }

    public function handle(LeadMatchingService $matching): void
    {
        $request = EventRequest::query()->find($this->eventRequestId);
        if ($request !== null) {
            $matching->match($request);
        }
    }
}
