<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\EventRequestStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\LeadMatch;
use App\Models\SupplierCategory;
use App\Services\EventRequests\EventRequestService;
use App\Services\EventRequests\LeadMatchingService;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Admin follow-up of event requests (WP-2.5, PRD Q-03): list, detail with the customer's contact for
 * manual follow-up, close or reject as spam. Since WP-3.1 the detail lists the matched suppliers and
 * admins can run matching again (idempotent). Admins only (`event-requests.moderate`); never suppliers.
 */
class EventRequestController extends Controller
{
    private const WITH = ['eventType', 'location', 'categories', 'knownLeads'];

    public function __construct(private readonly EventRequestService $requests, private readonly AuditLogger $audit) {}

    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'status' => ['nullable', Rule::enum(EventRequestStatus::class)],
            'category' => ['nullable', 'string', 'max:160'],
            'location' => ['nullable', 'string', 'max:160'],
            'date_from' => ['nullable', 'date_format:Y-m-d'],
            'date_to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:date_from'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);

        // Submitted requests: whoever waits longest comes first.
        $direction = ($filters['status'] ?? null) === EventRequestStatus::Submitted->value ? 'asc' : 'desc';
        $page = EventRequest::query()->with(self::WITH)
            ->when($filters['status'] ?? null, fn (Builder $q, string $status) => $q->where('status', $status))
            ->when($filters['category'] ?? null, fn (Builder $q, string $slug) => $q->whereHas('categories', fn (Builder $c) => $c->where('slug', $slug)))
            ->when($filters['location'] ?? null, fn (Builder $q, string $slug) => $q->whereHas('location', fn (Builder $l) => $l->where('slug', $slug)))
            ->when($filters['date_from'] ?? null, fn (Builder $q, string $date) => $q->whereDate('event_date', '>=', $date))
            ->when($filters['date_to'] ?? null, fn (Builder $q, string $date) => $q->whereDate('event_date', '<=', $date))
            ->orderBy('created_at', $direction)->orderBy('id', $direction)->paginate(20);

        return response()->json([
            'data' => $page->getCollection()->map(fn (EventRequest $eventRequest) => $this->summary($eventRequest))->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
        ]);
    }

    /** Includes the customer's contact; each view is audited (ids only). */
    public function show(Request $request, EventRequest $eventRequest): JsonResponse
    {
        $eventRequest->load([...self::WITH, 'customer' => fn ($q) => $q->withTrashed()->with('profile')]);
        $this->audit->record('event_request.contact_viewed', $request->user(), $eventRequest);
        $customer = $eventRequest->customer;

        return response()->json(['data' => $this->summary($eventRequest) + $this->leads($eventRequest) + [
            'admin_note' => $eventRequest->admin_note,
            'consent_given_at' => $eventRequest->consent_given_at?->toIso8601String(),
            'customer' => $customer === null ? null : [
                'name' => $customer->name,
                'email' => $customer->email,
                'mobile_number' => $customer->profile?->mobile_number,
            ],
        ]]);
    }

    /** "Run matching again" (WP-3.1): sends leads only where caps and eligibility now allow; never duplicates. */
    public function match(Request $request, EventRequest $eventRequest, LeadMatchingService $matching): JsonResponse
    {
        if (! $eventRequest->status->isLive()) {
            throw new ApiException(409, 'EVENT_REQUEST_NOT_OPEN', 'This request is no longer open.');
        }
        $this->audit->record('event_request.match_requested', $request->user(), $eventRequest);
        $new = $matching->match($eventRequest, $request->user());
        $eventRequest->refresh()->load(self::WITH);

        return response()->json(['data' => $this->summary($eventRequest) + $this->leads($eventRequest), 'meta' => ['new_leads' => $new]]);
    }

    public function close(Request $request, EventRequest $eventRequest): JsonResponse
    {
        return $this->decide($request, $eventRequest, EventRequestStatus::Closed);
    }

    public function rejectSpam(Request $request, EventRequest $eventRequest): JsonResponse
    {
        return $this->decide($request, $eventRequest, EventRequestStatus::RejectedSpam);
    }

    private function decide(Request $request, EventRequest $eventRequest, EventRequestStatus $to): JsonResponse
    {
        $data = $request->validate(['note' => ['required', 'string', 'min:5', 'max:2000']]);
        $updated = $this->requests->decide($eventRequest, $request->user(), $to, trim($data['note']));

        return response()->json(['data' => $this->summary($updated->load(self::WITH))]);
    }

    /** Matched suppliers and applicants (names and category only) and every candidate considered. @return array<string, mixed> */
    private function leads(EventRequest $eventRequest): array
    {
        $leads = $eventRequest->leadDistributions()->with(['supplier' => fn ($q) => $q->withTrashed(), 'category'])->orderBy('id')->get();

        return [
            'matched_at' => $eventRequest->matched_at?->toIso8601String(),
            'leads' => $leads->map(fn (LeadDistribution $lead) => [
                'supplier' => ['name' => $lead->supplier?->name, 'slug' => $lead->supplier?->slug],
                'category' => $lead->category?->name,
                'status' => $lead->status->value,
                'source' => $lead->source->value,
                'distributed_at' => $lead->distributed_at->toIso8601String(),
            ])->all(),
            // WP-3.2 (BR-156): every candidate considered, with the outcome; admins only.
            'matches' => $eventRequest->leadMatches()->with(['supplier' => fn ($q) => $q->withTrashed(), 'category'])
                ->orderBy('supplier_category_id')->orderByDesc('is_selected')->orderByRaw('rank_position IS NULL')->orderBy('rank_position')->orderBy('id')->get()
                ->map(fn (LeadMatch $match) => [
                    'supplier' => ['name' => $match->supplier?->name, 'slug' => $match->supplier?->slug],
                    'category' => $match->category?->name,
                    'is_selected' => $match->is_selected,
                    'rank_position' => $match->rank_position,
                    'reason' => $match->exclusion_reason?->value,
                ])->all(),
        ];
    }

    /** @return array<string, mixed> */
    private function summary(EventRequest $eventRequest): array
    {
        return [
            'id' => $eventRequest->ulid,
            'status' => $eventRequest->status->value,
            'event_type' => $eventRequest->eventType?->name,
            'event_date' => $eventRequest->event_date?->toDateString(),
            'location' => $eventRequest->location?->name,
            'guest_count' => $eventRequest->guest_count,
            'budget_total' => $eventRequest->budget_total,
            'categories' => $eventRequest->categories->map(fn (SupplierCategory $category) => $category->name)->values()->all(),
            // Services without a matched supplier, once matching has run (as in MyEventRequestResource).
            'unmatched_categories' => $eventRequest->matched_at === null ? [] : $eventRequest->categories
                ->reject(fn (SupplierCategory $category) => $eventRequest->knownLeads->contains('supplier_category_id', $category->id))
                ->pluck('name')->values()->all(),
            'notes' => $eventRequest->notes,
            'created_at' => $eventRequest->created_at?->toIso8601String(),
        ];
    }
}
