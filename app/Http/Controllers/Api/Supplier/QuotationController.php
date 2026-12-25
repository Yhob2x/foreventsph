<?php

namespace App\Http\Controllers\Api\Supplier;

use App\Http\Controllers\Controller;
use App\Http\Requests\Supplier\QuotationRequest;
use App\Http\Resources\Supplier\QuotationResource;
use App\Models\Supplier;
use App\Models\SupplierQuotation;
use App\Services\Quotations\QuotationService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Gate;

/** Quotations of one business (WP-4.8). After the plan ends they can still be read and deleted. */
class QuotationController extends Controller
{
    public function __construct(private readonly QuotationService $quotations) {}

    public function index(Supplier $supplier): JsonResponse
    {
        Gate::authorize('view', $supplier);
        // At most QuotationService::MAX_SAVED, so one answer holds them all.
        $list = $supplier->quotations()->with('proposal.lead.eventRequest.customer')->latest('updated_at')->latest('id')->get()->each->setRelation('supplier', $supplier);

        return response()->json(['data' => QuotationResource::collection($list), 'meta' => ['can_use' => $this->quotations->canUse($supplier)]]);
    }

    /** Starting values from an inquiry, an offer or a package; nothing is saved. */
    public function start(Request $request, Supplier $supplier): JsonResponse
    {
        Gate::authorize('update', $supplier);
        $from = $request->validate(['inquiry' => ['nullable', 'string', 'max:26'], 'proposal' => ['nullable', 'string', 'max:26'], 'package' => ['nullable', 'string', 'max:26']]);

        return response()->json(['data' => $this->quotations->start($supplier, $from), 'meta' => ['can_use' => $this->quotations->canUse($supplier)]]);
    }

    public function store(QuotationRequest $request, Supplier $supplier): JsonResponse
    {
        return response()->json(['data' => new QuotationResource($this->quotations->create($supplier, $request->validated()))], 201);
    }

    public function update(QuotationRequest $request, Supplier $supplier, string $quotation): JsonResponse
    {
        return response()->json(['data' => new QuotationResource($this->quotations->update($this->find($supplier, $quotation), $request->validated()))]);
    }

    public function destroy(Supplier $supplier, string $quotation): Response
    {
        Gate::authorize('update', $supplier);
        $this->find($supplier, $quotation)->delete();

        return response()->noContent();
    }

    /** The picture of values that are not saved. */
    public function draft(QuotationRequest $request, Supplier $supplier): Response
    {
        return PromoTemplateController::image($this->quotations->preview($this->quotations->unsaved($supplier, $request->validated())), 'png');
    }

    public function preview(Supplier $supplier, string $quotation): Response
    {
        Gate::authorize('view', $supplier);

        return PromoTemplateController::image($this->quotations->preview($this->find($supplier, $quotation)), 'png');
    }

    public function export(Supplier $supplier, string $quotation): Response
    {
        Gate::authorize('update', $supplier);

        return PromoTemplateController::image($this->quotations->export($this->find($supplier, $quotation)), 'png');
    }

    private function find(Supplier $supplier, string $ulid): SupplierQuotation
    {
        return $supplier->quotations()->where('ulid', $ulid)->firstOrFail()->setRelation('supplier', $supplier);
    }
}
