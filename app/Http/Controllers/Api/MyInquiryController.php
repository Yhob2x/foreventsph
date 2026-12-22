<?php

namespace App\Http\Controllers\Api;

use App\Enums\InquiryStatus;
use App\Http\Controllers\Controller;
use App\Http\Resources\Public\PublicSupplierResource;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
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
        $page = SupplierInquiry::query()
            ->where('customer_user_id', $request->user()->id)
            ->with(['eventType', 'supplier' => fn ($q) => $q->withTrashed()->with('logo')])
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
                    'created_at' => $inquiry->created_at?->toIso8601String(),
                    'status' => $this->status($inquiry),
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
