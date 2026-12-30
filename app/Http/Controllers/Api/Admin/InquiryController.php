<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Models\SupplierInquiry;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/**
 * Who gets inquiries, and which look like spam (WP-9.33). Never the sender's name, contact, event or message: an admin
 * needs none of them to see abuse, and only the addressed supplier and the sender may read them.
 */
class InquiryController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $filters = $request->validate([
            'show' => ['nullable', Rule::in(['spam', 'all'])],
            'q' => ['nullable', 'string', 'max:100'],
            'page' => ['nullable', 'integer', 'min:1'],
        ]);
        $page = SupplierInquiry::query()
            ->with(['supplier' => fn ($q) => $q->withTrashed()->select('id', 'ulid', 'name', 'deleted_at'), 'customer:id,ulid'])
            ->when(($filters['show'] ?? null) === 'spam', fn (Builder $q) => $q->where('is_spam_flagged', true))
            ->when($filters['q'] ?? null, fn (Builder $q, string $text) => $q->whereHas('supplier', fn (Builder $s) => $s->where('name', 'like', '%'.addcslashes($text, '%_\\').'%')))
            ->latest('id')->paginate(20);

        return response()->json([
            'data' => $page->getCollection()->map(fn (SupplierInquiry $inquiry) => [
                'id' => $inquiry->ulid,
                'sent_at' => $inquiry->created_at?->toIso8601String(),
                'supplier' => $inquiry->supplier === null ? null : ['id' => $inquiry->supplier->ulid, 'name' => $inquiry->supplier->name, 'deleted' => $inquiry->supplier->trashed()],
                // The account that sent it; a guest has none.
                'customer_id' => $inquiry->customer?->ulid,
                'status' => $inquiry->status->value,
                'outcome' => $inquiry->outcome?->value,
                'spam_score' => $inquiry->spam_score,
                'spam' => $inquiry->is_spam_flagged,
            ])->all(),
            'meta' => [
                'current_page' => $page->currentPage(),
                'last_page' => $page->lastPage(),
                'per_page' => $page->perPage(),
                'total' => $page->total(),
            ],
        ]);
    }
}
