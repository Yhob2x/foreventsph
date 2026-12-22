<?php

namespace App\Http\Controllers\Api\Admin;

use App\Enums\EventRequestStatus;
use App\Http\Controllers\Controller;
use App\Models\EventRequest;
use App\Models\SupplierCategory;
use App\Services\EventRequests\EventRequestService;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Admin follow-up of event requests (WP-2.5, PRD Q-03): list, detail with the customer's contact for
 * manual follow-up, close or reject as spam. Admins only (`event-requests.moderate`); never suppliers.
 */
class EventRequestController extends Controller
{
    private const WITH = ['eventType', 'location', 'categories'];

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

        $page = EventRequest::query()->with(self::WITH)
            ->when($filters['status'] ?? null, fn (Builder $q, string $status) => $q->where('status', $status))
            ->when($filters['category'] ?? null, fn (Builder $q, string $slug) => $q->whereHas('categories', fn (Builder $c) => $c->where('slug', $slug)))
            ->when($filters['location'] ?? null, fn (Builder $q, string $slug) => $q->whereHas('location', fn (Builder $l) => $l->where('slug', $slug)))
            ->when($filters['date_from'] ?? null, fn (Builder $q, string $date) => $q->whereDate('event_date', '>=', $date))
            ->when($filters['date_to'] ?? null, fn (Builder $q, string $date) => $q->whereDate('event_date', '<=', $date))
            ->latest()->orderByDesc('id')->paginate(20);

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

        return response()->json(['data' => $this->summary($eventRequest) + [
            'admin_note' => $eventRequest->admin_note,
            'consent_given_at' => $eventRequest->consent_given_at?->toIso8601String(),
            'customer' => $customer === null ? null : [
                'name' => $customer->name,
                'email' => $customer->email,
                'mobile_number' => $customer->profile?->mobile_number,
            ],
        ]]);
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
            'notes' => $eventRequest->notes,
            'created_at' => $eventRequest->created_at?->toIso8601String(),
        ];
    }
}
