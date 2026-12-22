<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Http\Requests\Api\DeclineProposalRequest;
use App\Http\Resources\MyProposalResource;
use App\Services\Proposals\ProposalService;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

/**
 * Proposals on the signed-in customer's own event requests (WP-3.3). Another customer's request or
 * proposal is a 404; drafts are never shown. Accepting comes with WP-3.4.
 */
class MyProposalController extends Controller
{
    public function __construct(private readonly ProposalService $proposals) {}

    public function index(Request $request, string $ulid): AnonymousResourceCollection
    {
        $eventRequest = $request->user()->eventRequests()->where('ulid', $ulid)->firstOrFail();

        return MyProposalResource::collection(
            $this->proposals->forCustomer($request->user())->where('event_request_id', $eventRequest->id)
                ->orderByDesc('sent_at')->orderByDesc('id')->limit(100)->get(),
        );
    }

    /** The first open marks a sent proposal viewed. */
    public function show(Request $request, string $ulid): MyProposalResource
    {
        return MyProposalResource::make($this->proposals->open($request->user(), $ulid));
    }

    public function decline(DeclineProposalRequest $request, string $ulid): MyProposalResource
    {
        return MyProposalResource::make($this->proposals->decline($request->user(), $ulid, $request->validated('reason')));
    }
}
