<?php

namespace App\Services\EventRequests;

use App\Enums\EventRequestStatus;
use App\Exceptions\ApiException;
use App\Jobs\MatchEventRequest;
use App\Models\ConsentText;
use App\Models\EventPlan;
use App\Models\EventRequest;
use App\Models\EventType;
use App\Models\Location;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\Audit\AuditLogger;
use App\Support\EachRow;
use App\Support\LocalDate;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Event request state machine (WP-2.5, BR-133..BR-136). Since WP-3.1 a submitted request is queued for
 * matching (LeadMatchingService); admins still follow up by hand, e.g. when nothing matched (BR-158).
 * Audit entries carry ids and states only, never event details or contact data.
 */
class EventRequestService
{
    public const CONSENT_KEY = 'event_request.share_with_matched_suppliers';

    /** The customer lets other verified suppliers apply (WP-8.1). */
    public const APPLICATIONS_CONSENT_KEY = 'event_request.open_to_applications';

    public const DAILY_LIMIT = 5;

    public function __construct(private readonly AuditLogger $audit) {}

    /** @param  array<string, mixed>  $data  validated StoreEventRequestRequest data */
    public function submit(User $customer, array $data): EventRequest
    {
        $consent = ConsentText::current(self::CONSENT_KEY)->first();
        if ($consent === null) {
            throw ValidationException::withMessages(['consent' => 'Event requests are temporarily unavailable. Please try again later.']);
        }

        $applications = ($data['open_to_applications'] ?? false) ? ConsentText::current(self::APPLICATIONS_CONSENT_KEY)->first()
            ?? throw ValidationException::withMessages(['open_to_applications' => 'Applications from other suppliers are temporarily unavailable. Untick that choice to send your request.']) : null;

        $plan = isset($data['plan']) ? EventPlan::query()->visibleTo($customer)->where('ulid', $data['plan'])->first() : null;
        if (isset($data['plan']) && ! $plan?->roleOf($customer)->canEdit()) {
            throw ValidationException::withMessages(['plan' => 'You can no longer change this event plan. Send your request without it.']);
        }

        $request = DB::transaction(function () use ($customer, $data, $consent, $applications, $plan) {
            // One request per customer at a time, so parallel sends see each other below.
            User::query()->whereKey($customer->id)->lockForUpdate()->first();
            $request = new EventRequest;
            $request->forceFill([
                'customer_user_id' => $customer->id,
                'event_plan_id' => $plan?->id,
                'event_type_id' => EventType::query()->where('slug', $data['event_type'])->value('id'),
                'location_id' => Location::query()->where('slug', $data['location'])->value('id'),
                'event_date' => $data['event_date'],
                'event_time' => $data['event_time'] ?? null,
                'guest_count' => $data['guest_count'],
                'budget_total' => $data['budget_total'] ?? null,
                'notes' => filled($data['notes'] ?? null) ? trim($data['notes']) : null,
                'status' => EventRequestStatus::Submitted,
                'consent_text_id' => $consent->id,
                'consent_given_at' => now(),
                'open_to_applications' => $applications !== null,
                'applications_consent_text_id' => $applications?->id,
                'applications_consent_given_at' => $applications === null ? null : now(),
            ]);
            $categories = SupplierCategory::query()->whereIn('slug', $data['categories'])->pluck('id');
            // Before the limit: who sends the last request of the day twice must hear that it was saved.
            if ($first = $this->alreadySent($request, $categories)) {
                return $first;
            }
            if (EventRequest::query()->where('customer_user_id', $customer->id)->where('created_at', '>', now()->subDay())->sharedLock()->count() >= self::DAILY_LIMIT) {
                throw new ApiException(429, 'RATE_LIMITED', 'You can send '.self::DAILY_LIMIT.' event requests a day. Please try again tomorrow.');
            }
            $request->save();
            $request->categories()->attach($categories);
            $this->audit->record('event_request.submitted', $customer, $request);

            return $request;
        }, 3); // a change of the same plan at that moment can deadlock: person first here, plan first there
        if ($request->wasRecentlyCreated) {
            MatchEventRequest::dispatch($request->id);
        }

        return $request->refresh();
    }

    /**
     * The same live request in the last 24 hours (BR-120): a double click, or a retry after the answer got lost.
     *
     * @param  Collection<int, int>  $categories
     */
    private function alreadySent(EventRequest $request, Collection $categories): ?EventRequest
    {
        $values = fn (EventRequest $of) => array_map(fn (string $field) => (string) $of->{$field},
            ['event_plan_id', 'event_type_id', 'location_id', 'event_date', 'event_time', 'guest_count', 'budget_total', 'notes', 'open_to_applications']);

        return EventRequest::query()->where('customer_user_id', $request->customer_user_id)->whereIn('status', EventRequestStatus::LIVE)
            ->where('created_at', '>', now()->subDay())->with('categories')->get()
            ->first(fn (EventRequest $sent) => $values($sent) === $values($request)
                && $sent->categories->pluck('id')->sort()->values()->all() === $categories->sort()->values()->all());
    }

    public function cancel(EventRequest $request, User $customer): EventRequest
    {
        return $this->transition($request, $customer, EventRequestStatus::Cancelled, 'event_request.cancelled');
    }

    /** No new applications (WP-8.1). Offers already sent stay; the consent record is kept. */
    public function closeApplications(EventRequest $request, User $customer): EventRequest
    {
        return DB::transaction(function () use ($request, $customer) {
            $locked = EventRequest::query()->whereKey($request->getKey())->lockForUpdate()->firstOrFail();
            if (! $locked->status->isLive()) {
                throw new ApiException(409, 'EVENT_REQUEST_NOT_OPEN', 'This request is no longer open.');
            }
            if ($locked->open_to_applications) {
                $locked->forceFill(['open_to_applications' => false])->save();
                $this->audit->record('event_request.applications_closed', $customer, $locked);
            }

            return $locked;
        });
    }

    /**
     * Admin follow-up outcome: `closed` (handled) or `rejected_spam` (BR-136), the latter also after the customer
     * cancelled, so fake requests can still be marked. The note stays admin-only.
     */
    public function decide(EventRequest $request, User $admin, EventRequestStatus $to, string $note): EventRequest
    {
        return DB::transaction(function () use ($request, $admin, $to, $note) {
            $wasCancelled = $to === EventRequestStatus::RejectedSpam
                && EventRequest::query()->whereKey($request->getKey())->lockForUpdate()->first()?->status === EventRequestStatus::Cancelled;
            $decided = $this->transition($request, $admin, $to, 'event_request.'.$to->value, $note, $wasCancelled);
            // A spam rejection reads as closed, as on the customer's own list (WP-2.5). Who cancelled it knows already.
            if (! $wasCancelled) {
                $this->notifyCustomer($decided, 'event_request.closed', 'Event request closed', 'Your event request was closed.');
            }

            return $decided;
        });
    }

    /** BR-134: live requests whose event date has passed. Returns how many were expired. */
    public function expireDue(EachRow $rows = new EachRow): int
    {
        $expired = 0;
        EventRequest::query()->whereIn('status', EventRequestStatus::LIVE)
            ->whereDate('event_date', '<', LocalDate::today())
            ->orderBy('id')
            ->chunkById(200, function ($requests) use ($rows, &$expired): void {
                foreach ($requests as $request) {
                    $expired += $rows->run(fn () => DB::transaction(function () use ($request): int {
                        $locked = EventRequest::query()->whereKey($request->getKey())->lockForUpdate()->first();
                        if ($locked === null || ! $locked->status->isLive()) {
                            return 0;
                        }
                        $locked->forceFill(['status' => EventRequestStatus::Expired])->save();
                        $this->audit->record('event_request.expired', null, $locked, changes: ['status' => ['before' => $request->status->value, 'after' => 'expired']]);
                        $this->notifyCustomer($locked, 'event_request.expired', 'Event request expired', 'Your event request expired because its event date has passed.');

                        return 1;
                    }));
                }
            });

        return $expired;
    }

    private function transition(EventRequest $request, User $actor, EventRequestStatus $to, string $action, ?string $note = null, bool $alsoEnded = false): EventRequest
    {
        return DB::transaction(function () use ($request, $actor, $to, $action, $note, $alsoEnded) {
            $locked = EventRequest::query()->whereKey($request->getKey())->lockForUpdate()->firstOrFail();
            if (! $locked->status->isLive() && ! $alsoEnded) {
                throw new ApiException(409, 'EVENT_REQUEST_NOT_OPEN', 'This request is no longer open.');
            }
            $before = $locked->status->value;
            $locked->forceFill(['status' => $to] + ($note !== null ? ['admin_note' => $note] : []))->save();
            $this->audit->record($action, $actor, $locked, changes: ['status' => ['before' => $before, 'after' => $to->value]]);

            return $locked;
        });
    }

    private function notifyCustomer(EventRequest $request, string $type, string $title, string $body): void
    {
        InAppNotice::toUser(User::find($request->customer_user_id), $type, $title, $body, '/account/event-requests');
    }
}
