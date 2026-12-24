<?php

namespace App\Console\Commands;

use App\Enums\EventRequestStatus;
use App\Models\EventRequest;
use App\Services\EventRequests\LeadMatchingService;
use App\Support\LocalDate;
use Illuminate\Console\Command;
use Throwable;

/**
 * WP-3.1: run matching now for one request, or for every live request (backfill). Idempotent. The hourly `--stuck` run
 * finishes only what the queued job did not (O-12); a request that ran and found nobody gets no late leads from it.
 */
class MatchEventRequests extends Command
{
    /** How long the queued job and its retries get before a request counts as stuck. */
    public const STUCK_AFTER_MINUTES = 15;

    protected $signature = 'event-requests:match
        {ulid? : One request; omit to match every live request}
        {--stuck : Only requests whose matching did not finish}';

    protected $description = 'Match event requests with suppliers and send the leads';

    public function handle(LeadMatchingService $matching): int
    {
        $ulid = $this->argument('ulid');
        $query = EventRequest::query()->whereIn('status', EventRequestStatus::LIVE)->when($ulid, fn ($q) => $q->where('ulid', $ulid))
            ->when($this->option('stuck'), fn ($q) => $q
                ->where(fn ($w) => $w->where('status', EventRequestStatus::Matching)->orWhereNull('matched_at'))
                ->where('updated_at', '<=', now()->subMinutes(self::STUCK_AFTER_MINUTES))
                ->where('event_date', '>=', LocalDate::today())); // past ones wait for event-requests:expire
        if ($ulid !== null && ! $query->exists()) {
            $this->error('No live event request with that id.');

            return self::FAILURE;
        }

        $requests = 0;
        $leads = 0;
        $failed = false;
        $query->orderBy('id')->chunkById(100, function ($chunk) use ($matching, &$requests, &$leads, &$failed): void {
            foreach ($chunk as $request) {
                try {
                    $leads += $matching->match($request);
                    $requests++;
                } catch (Throwable $e) {
                    // One bad request must not keep the others waiting.
                    report($e);
                    $this->error("Event request {$request->ulid} could not be matched; see the log.");
                    $failed = true;
                }
            }
        });
        $this->info("Matched {$requests} event request(s); {$leads} new lead(s) sent.");

        return $failed ? self::FAILURE : self::SUCCESS;
    }
}
