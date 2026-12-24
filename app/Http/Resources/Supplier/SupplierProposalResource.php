<?php

namespace App\Http\Resources\Supplier;

use App\Models\ProposalItem;
use App\Models\SupplierProposal;
use App\Support\Privacy\ContactMask;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

/**
 * The supplier's own proposal (WP-3.3). Explicit allowlist; the customer's decline reason is shown with
 * contact details masked (§8.5). Never internal ids.
 *
 * @mixin SupplierProposal
 */
class SupplierProposalResource extends JsonResource
{
    /** @return array<string, mixed> */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->ulid,
            'status' => $this->status->value,
            'title' => $this->title,
            'summary' => $this->summary,
            'exclusions' => $this->exclusions,
            'availability' => $this->availability?->value,
            'photos' => $this->portfolioItems->pluck('ulid')->all(),
            'items' => self::items($this->resource),
            'total_amount' => $this->total_amount,
            'currency' => 'PHP',
            'valid_until' => $this->valid_until->toDateString(),
            'terms_note' => $this->terms_note,
            'sent_at' => $this->sent_at?->toIso8601String(),
            'viewed_at' => $this->viewed_at?->toIso8601String(),
            'accepted_at' => $this->accepted_at?->toIso8601String(),
            'declined_at' => $this->declined_at?->toIso8601String(),
            'decline_reason' => ContactMask::mask($this->decline_reason),
            'withdrawn_at' => $this->withdrawn_at?->toIso8601String(),
            'expired_at' => $this->expired_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }

    /** @return list<array{description: string, quantity: string, unit_price: string, line_total: string}> */
    public static function items(SupplierProposal $proposal): array
    {
        return $proposal->items->map(fn (ProposalItem $item) => [
            'description' => $item->description,
            'quantity' => $item->quantity,
            'unit_price' => $item->unit_price,
            'line_total' => $item->line_total,
        ])->values()->all();
    }
}
