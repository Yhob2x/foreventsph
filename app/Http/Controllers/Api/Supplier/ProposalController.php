<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Http\Requests\Supplier\SaveProposalRequest;
use App\Http\Resources\Supplier\SupplierLeadResource;
use App\Models\Supplier;
use App\Services\Leads\LeadInboxService;
use App\Services\Proposals\ProposalService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

/**
 * A supplier's proposal for one of its own leads (WP-3.3, M23). Members only (SupplierPolicy, non-members 404).
 * The lead identifies the proposal (one not withdrawn per lead); each action answers with the updated lead.
 */
class ProposalController extends Controller
{
    public function __construct(private readonly ProposalService $proposals, private readonly LeadInboxService $leads) {}

    public function save(SaveProposalRequest $request, Supplier $supplier, string $lead): JsonResponse
    {
        $this->proposals->saveDraft($supplier, $lead, $request->user(), $request->validated());

        return $this->lead($supplier, $lead);
    }

    public function send(Request $request, Supplier $supplier, string $lead): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $this->proposals->send($supplier, $lead, $request->user());

        return $this->lead($supplier, $lead);
    }

    public function withdraw(Request $request, Supplier $supplier, string $lead): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $this->proposals->withdraw($supplier, $lead, $request->user());

        return $this->lead($supplier, $lead);
    }

    private function lead(Supplier $supplier, string $lead): JsonResponse
    {
        return response()->json(['data' => new SupplierLeadResource($this->leads->find($supplier, $lead))]);
    }
}
