<?php

namespace App\Http\Controllers\Api;

use App\Enums\InquiryMessageSender;
use App\Enums\InquiryStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreInquiryMessageRequest;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Services\EventPlans\OrganizerPlanService;
use App\Services\Inquiries\InquiryMessageService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

/**
 * Inquiries the signed-in customer sent (WP-2.6, R-4). Own rows only, explicit field allowlist:
 * never the IP hash, spam score or flag, the supplier's outcome or any contact details.
 */
class MyInquiryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate(['inquiry' => ['sometimes', 'string', 'max:26'], 'page' => ['sometimes', 'integer', 'min:1']]);
        $page = SupplierInquiry::query()
            ->where('customer_user_id', $request->user()->id)
            ->when($filters['inquiry'] ?? null, fn ($q, string $ulid) => $q->where('ulid', $ulid))
            ->withThread(InquiryMessageSender::Customer)
            ->with(['eventType', 'package', 'plan', 'supplier' => fn ($q) => $q->withTrashed()->with('logo')])
            ->orderByDesc('created_at')->orderByDesc('id')
            ->paginate(20);

        $eligible = Supplier::query()->publiclyEligible()
            ->whereKey(collect($page->items())->pluck('supplier_id')->unique())->pluck('id')->flip();

        return response()->json([
            'data' => collect($page->items())->map(function (SupplierInquiry $inquiry) use ($eligible): array {
                $supplier = $inquiry->supplier;
                $public = $supplier !== null && $eligible->has($supplier->id);

                return [
                    'id' => $inquiry->ulid,
                    // A supplier that is no longer listed shows by name only, without a link or logo.
                    'supplier' => [
                        'name' => $supplier?->name,
                        'slug' => $public ? $supplier->slug : null,
                        'logo_url' => $public ? PublicSupplierResource::publicMediaUrl($supplier->logo) : null,
                    ],
                    'event_type' => $inquiry->eventType?->name,
                    'event_date' => $inquiry->event_date?->toDateString(),
                    'event_time' => $inquiry->event_time,
                    'created_at' => $inquiry->created_at?->toIso8601String(),
                    'message' => $inquiry->message,
                    'status' => $this->status($inquiry),
                    'thread' => $inquiry->threadSummary(),
                    // A full event package (WP-8.2): the customer can start the event with its organizer, once.
                    'full_package' => $inquiry->package?->full_event_type_id === null ? null : [
                        'name' => $inquiry->package->name,
                        'plan' => $started = $inquiry->plan?->organizer_supplier_id === $inquiry->supplier_id ? $inquiry->plan->ulid : null,
                        'can_start' => $started === null && $public && ! $inquiry->is_spam_flagged && ($inquiry->plan === null || $inquiry->plan->owner_user_id === $inquiry->customer_user_id),
                    ],
                ];
            })->values(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
        ]);
    }

    /** "Start the event" (WP-8.2): the customer lets the organizer of a full event package manage a plan of theirs. */
    public function startPlan(Request $request, string $inquiry, OrganizerPlanService $organizers): JsonResponse
    {
        return response()->json(['data' => ['plan' => $organizers->start($this->own($request, $inquiry), $request->user())->ulid]]);
    }

    /** Messages with the supplier inside one inquiry (WP-2.6), newest first. */
    public function messages(Request $request, string $inquiry, InquiryMessageService $messages): JsonResponse
    {
        return $messages->thread($this->own($request, $inquiry), InquiryMessageSender::Customer);
    }

    public function sendMessage(StoreInquiryMessageRequest $request, string $inquiry, InquiryMessageService $messages): JsonResponse
    {
        return $messages->send($this->own($request, $inquiry), $request->user(), InquiryMessageSender::Customer, $request->validated('body'));
    }

    private function own(Request $request, string $ulid): SupplierInquiry
    {
        return SupplierInquiry::query()->where('customer_user_id', $request->user()->id)->where('ulid', $ulid)->firstOrFail();
    }

    /** Customer-facing status. A spam-flagged inquiry reads as "sent" so the spam check is not revealed. */
    private function status(SupplierInquiry $inquiry): string
    {
        if ($inquiry->is_spam_flagged) {
            return 'sent';
        }

        return match ($inquiry->status) {
            InquiryStatus::Viewed => 'seen',
            InquiryStatus::Responded => 'replied',
            InquiryStatus::Closed => 'closed',
            default => 'sent',
        };
    }
}
