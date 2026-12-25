<?php

namespace App\Http\Controllers\Api;

use App\Enums\InquiryMessageSender;
use App\Enums\ProposalStatus;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\AcceptProposalRequest;
use App\Http\Requests\Api\DeclineProposalRequest;
use App\Http\Requests\Api\ShareContactRequest;
use App\Http\Requests\StoreInquiryMessageRequest;
use App\Http\Resources\MyProposalResource;
use App\Models\LeadDistribution;
use App\Models\Supplier;
use App\Models\SupplierProposal;
use App\Services\Inquiries\InquiryMessageService;
use App\Services\Proposals\ContactShareService;
use App\Services\Proposals\ProposalService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Proposals on the signed-in customer's own event requests (WP-3.3). Another customer's request or
 * proposal is a 404; drafts are never shown. Accept and "Share my contact" (WP-3.4) are the only actions
 * that reveal the customer's contact to a supplier (BR-171).
 */
class MyProposalController extends Controller
{
    public function __construct(private readonly ProposalService $proposals, private readonly ContactShareService $shares) {}

    public function index(Request $request, string $ulid): AnonymousResourceCollection
    {
        $eventRequest = $request->user()->eventRequests()->where('ulid', $ulid)->firstOrFail();

        $proposals = $this->proposals->forCustomer($request->user())->where('event_request_id', $eventRequest->id)
            ->orderByDesc('sent_at')->orderByDesc('id')->limit(100)->get();
        // One query for the categories that already have an accepted proposal, instead of one per proposal.
        $accepted = SupplierProposal::query()->where('supplier_proposals.event_request_id', $eventRequest->id)->where('supplier_proposals.status', ProposalStatus::Accepted)->whereHas('supplier')
            ->join('lead_distributions', 'lead_distributions.id', '=', 'supplier_proposals.lead_distribution_id')
            ->pluck('lead_distributions.supplier_category_id')->all();
        $listed = Supplier::query()->publiclyEligible()->whereKey($proposals->pluck('supplier_id')->unique())->pluck('id')->all();
        $proposals->each(fn (SupplierProposal $proposal) => $proposal
            ->setAttribute('accepted_in_category', in_array($proposal->lead?->supplier_category_id, $accepted))
            ->setAttribute('supplier_listed', in_array($proposal->supplier_id, $listed)));

        return MyProposalResource::collection($proposals);
    }

    /** The first open marks a sent proposal viewed. */
    public function show(Request $request, string $ulid): MyProposalResource
    {
        return MyProposalResource::make($this->proposals->open($request->user(), $ulid));
    }

    /** Messages with the supplier about the offer (WP-8.3), newest first. Shares no contact details. */
    public function messages(Request $request, string $ulid, InquiryMessageService $messages): JsonResponse
    {
        return $messages->thread($this->lead($request, $ulid), InquiryMessageSender::Customer);
    }

    public function sendMessage(StoreInquiryMessageRequest $request, string $ulid, InquiryMessageService $messages): JsonResponse
    {
        return $messages->send($this->lead($request, $ulid), $request->user(), InquiryMessageSender::Customer, $request->validated('body'));
    }

    private function lead(Request $request, string $ulid): LeadDistribution
    {
        return $this->proposals->forCustomer($request->user())->where('ulid', $ulid)->firstOrFail()->lead;
    }

    public function decline(DeclineProposalRequest $request, string $ulid): MyProposalResource
    {
        return MyProposalResource::make($this->proposals->decline($request->user(), $ulid, $request->validated('reason')));
    }

    /** Not a booking or payment (BR-185): records intent and shares the contact with that supplier only. */
    public function accept(AcceptProposalRequest $request, string $ulid): MyProposalResource
    {
        return MyProposalResource::make($this->shares->accept($request->user(), $ulid));
    }

    public function shareContact(ShareContactRequest $request, string $ulid): JsonResponse
    {
        $lead = $this->shares->share($request->user(), $ulid, $request->validated('supplier'));

        return response()->json(['data' => [
            'supplier' => $request->validated('supplier'),
            'contact_shared_at' => $lead->contact_shared_at->toIso8601String(),
        ]]);
    }
}
