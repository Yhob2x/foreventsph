<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Http\Resources\Supplier\SupplierLeadResource;
use App\Models\EventRequest;
use App\Models\Location;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Services\EventRequests\OpenJobService;
use App\Services\Leads\LeadInboxService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/**
 * Open jobs (WP-8.1). Every member can look; verified, published businesses can apply. A job never carries the
 * customer's name, contact, notes, exact budget or event plan.
 */
class OpenJobController extends Controller
{
    public function __construct(private readonly OpenJobService $jobs) {}

    public function index(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $filters = $request->validate([
            'category' => ['nullable', 'string', 'max:160'],
            'location' => ['nullable', 'string', 'max:160'],
            'page' => ['nullable', 'integer', 'min:1', 'max:1000'],
        ]);
        $blocked = $this->jobs->blocked($supplier);
        $jobs = fn () => $this->jobs->jobs($supplier)->when($blocked === 'suspended', fn ($q) => $q->whereRaw('1 = 0'));

        $page = $jobs()
            ->when($filters['category'] ?? null, fn ($q, string $slug) => $q->whereIn('s.supplier_category_id', SupplierCategory::query()->select('id')->where('slug', $slug)))
            ->when($filters['location'] ?? null, fn ($q, string $slug) => $q->whereIn('location_id', Location::query()->select('id')->where('slug', $slug)))
            ->select('event_requests.*', 's.supplier_category_id as job_category_id')->selectSub($this->jobs->applicants(), 'places_taken')
            ->with(['eventType', 'location', 'categories'])->orderByDesc('event_requests.id')->orderBy('s.id')->paginate(20);
        $services = SupplierCategory::query()->whereIn('id', $jobs()->select('s.supplier_category_id'))->orderBy('sort_order')->get();
        $named = fn (Location|SupplierCategory $row) => ['slug' => $row->slug, 'name' => $row->name];

        return response()->json([
            'data' => $page->getCollection()->map(fn (EventRequest $job) => [
                'request' => $job->ulid,
                'category' => $named($job->categories->firstWhere('id', $job->job_category_id)),
                'event_type' => $job->eventType?->name,
                'event_date' => $job->event_date->toDateString(),
                'location' => $job->location?->name,
                'guest_count' => $job->guest_count,
                'budget_band' => SupplierLeadResource::band($job->budget_total),
                'places' => OpenJobService::PLACES,
                'places_left' => OpenJobService::PLACES - (int) $job->places_taken,
                'posted_at' => $job->created_at->toIso8601String(),
            ])->all(),
            'meta' => [
                'current_page' => $page->currentPage(), 'last_page' => $page->lastPage(), 'per_page' => $page->perPage(), 'total' => $page->total(),
                'blocked' => $blocked,
                // Only choices that have a job.
                'categories' => $services->map($named)->all(),
                'locations' => Location::query()->whereIn('id', $jobs()->select('location_id'))->orderBy('name')->get()->map($named)->all(),
            ],
        ]);
    }

    public function apply(Request $request, Supplier $supplier, string $job, LeadInboxService $leads): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $data = $request->validate(['category' => ['required', 'string', 'max:160']]);
        $lead = $this->jobs->apply($supplier, $job, $data['category'], $request->user());

        return response()->json(['data' => new SupplierLeadResource($leads->find($supplier, $lead->ulid))], $lead->wasRecentlyCreated ? 201 : 200);
    }
}
