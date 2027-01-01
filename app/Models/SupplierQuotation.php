<?php

namespace App\Models;

use App\Casts\ClockTime;
use App\Models\Concerns\HasPublicUlid;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * A quotation a business made for its own customer (WP-4.8). The picture is drawn again each time. It may hold a
 * customer's name, so it is private to the business and has its own retention period (BR-291).
 */
#[Fillable(['customer_name', 'event_name', 'event_date', 'event_time', 'lines', 'inclusions', 'note', 'valid_until'])]
class SupplierQuotation extends Model
{
    use HasPublicUlid;

    /** What may say who the customer is. */
    private const CUSTOMER = ['customer_name' => null, 'event_name' => null, 'note' => null];

    protected function casts(): array
    {
        return ['event_date' => 'date', 'event_time' => ClockTime::class, 'valid_until' => 'date', 'lines' => 'array', 'total_amount' => 'decimal:2'];
    }

    /** @return BelongsTo<Supplier, $this> */
    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    /** @return BelongsTo<SupplierInquiry, $this> */
    public function inquiry(): BelongsTo
    {
        return $this->belongsTo(SupplierInquiry::class, 'supplier_inquiry_id');
    }

    /** @return BelongsTo<SupplierProposal, $this> */
    public function proposal(): BelongsTo
    {
        return $this->belongsTo(SupplierProposal::class, 'supplier_proposal_id');
    }

    /**
     * As the business may see it now: without the customer while it is suspended (BR-175), or after a customer who
     * shared their contact on the offer left. Only for showing and drawing: never save the copy.
     */
    public function shown(): self
    {
        $lead = $this->supplier_proposal_id === null ? null : $this->proposal?->lead;
        if (! $this->supplier->hidesCustomerContact() && ($lead?->contact_shared_at === null || $lead->showsContact())) {
            return $this;
        }

        return (clone $this)->forceFill(self::CUSTOMER);
    }

    /** Takes out what may say who the customer is. "Last change" stays, so the retention period does not start again. */
    public static function forgetCustomer(Builder $quotations): void
    {
        $quotations->toBase()->update(self::CUSTOMER);
    }
}
