<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Enums\InquiryMessageSender;
use App\Enums\LeadDeclineReason;
use App\Enums\LeadDistributionStatus;
use App\Enums\VerificationStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreInquiryMessageRequest;
use App\Http\Requests\Supplier\DeclineLeadRequest;
use App\Http\Resources\Supplier\SupplierLeadResource;
use App\Models\PlatformSetting;
use App\Models\Supplier;
use App\Services\Inquiries\InquiryMessageService;
use App\Services\Leads\LeadInboxService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;

/** Supplier lead inbox (WP-3.2, M22). Members only (SupplierPolicy, non-members 404); own leads only. */
class LeadController extends Controller
{
    public function __construct(private readonly LeadInboxService $leads) {}

    public function index(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        $data = $request->validate([
            'status' => ['sometimes', Rule::enum(LeadDistributionStatus::class)],
            'per_page' => ['sometimes', 'integer', 'min:1', 'max:50'],
        ]);

        $page = $this->leads->visible($supplier)
            ->when($data['status'] ?? null, fn ($q, string $status) => $q->where('status', $status))
            ->orderByDesc('distributed_at')->orderByDesc('id')
            ->paginate($data['per_page'] ?? 20);

        return response()->json([
            'data' => SupplierLeadResource::collection($page->items()),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
                // Opened before, with a customer message nobody read yet. New ones are counted by their status.
                'unread_messages' => $this->leads->visible($supplier)->where('status', '!=', LeadDistributionStatus::Delivered)
                    ->whereHas('messages', fn ($q) => $q->where('sender_role', InquiryMessageSender::Customer)->whereNull('read_at'))->count(),
                // Leads go to verified businesses (BR-027); the empty inbox says so.
                'needs_verification' => (bool) PlatformSetting::valueOf('matching_require_verified', true) && $supplier->verification_status !== VerificationStatus::Verified,
            ],
        ]);
    }

    /** Opening a delivered lead marks it viewed (first open only), unless the member can only view (BR-032): it stays new for those who can answer. */
    public function show(Supplier $supplier, string $lead): JsonResponse
    {
        Gate::authorize('view', $supplier);

        $opened = Gate::allows('update', $supplier) ? $this->leads->open($supplier, $lead) : $this->leads->find($supplier, $lead);

        return response()->json(['data' => new SupplierLeadResource($opened)]);
    }

    /** Messages with the customer about the offer (WP-8.3), newest first. */
    public function messages(Supplier $supplier, string $lead, InquiryMessageService $messages): JsonResponse
    {
        Gate::authorize('view', $supplier);

        return $messages->thread($this->leads->find($supplier, $lead), InquiryMessageSender::Supplier);
    }

    public function sendMessage(StoreInquiryMessageRequest $request, Supplier $supplier, string $lead, InquiryMessageService $messages): JsonResponse
    {
        Gate::authorize('update', $supplier);

        return $messages->send($this->leads->find($supplier, $lead), $request->user(), InquiryMessageSender::Supplier, $request->validated('body'));
    }

    public function decline(DeclineLeadRequest $request, Supplier $supplier, string $lead): JsonResponse
    {
        $reason = $request->validated('reason');
        $declined = $this->leads->decline($supplier, $lead, $request->user(), $reason === null ? null : LeadDeclineReason::from($reason));

        return response()->json(['data' => new SupplierLeadResource($declined)]);
    }
}
