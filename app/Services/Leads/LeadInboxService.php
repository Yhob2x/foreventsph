<?php

namespace App\Services\Leads;

use App\Enums\InquiryMessageSender;
use App\Enums\LeadDeclineReason;
use App\Enums\LeadDistributionStatus;
use App\Exceptions\ApiException;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\Audit\AuditLogger;
use App\Support\FreshReads;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Supplier lead inbox (WP-3.2, M22): delivered → viewed on first open, delivered/viewed → declined (free,
 * no charge or credit change, FR-08). Leads of deleted requests are hidden. The customer is
 * told once every supplier asked for a service has declined (WP-9.14), never who declined. Audit entries carry ids and states only.
 */
class LeadInboxService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** @return Builder<LeadDistribution> */
    public function visible(Supplier $supplier): Builder
    {
        return LeadDistribution::query()->where('supplier_id', $supplier->id)
            ->whereHas('eventRequest')
            ->withThread(InquiryMessageSender::Supplier)
            ->with(['supplier', 'category', 'latestProposal.items', 'latestProposal.portfolioItems' => fn ($q) => $q->publicWork(), 'eventRequest' => fn ($q) => $q->with(['eventType', 'location', 'categories', 'customer.profile'])]);
    }

    public function find(Supplier $supplier, string $ulid): LeadDistribution
    {
        return $this->visible($supplier)->where('ulid', $ulid)->firstOrFail();
    }

    public function open(Supplier $supplier, string $ulid): LeadDistribution
    {
        return DB::transaction(function () use ($supplier, $ulid) {
            $lead = $this->visible($supplier)->where('ulid', $ulid)->lockForUpdate()->firstOrFail();
            if ($lead->status === LeadDistributionStatus::Delivered) {
                $lead->forceFill(['status' => LeadDistributionStatus::Viewed, 'viewed_at' => now()])->save();
            }

            return $lead;
        });
    }

    public function decline(Supplier $supplier, string $ulid, User $actor, ?LeadDeclineReason $reason): LeadDistribution
    {
        FreshReads::forNextTransaction();

        return DB::transaction(function () use ($supplier, $ulid, $actor, $reason) {
            // The request first, as ProposalService does: of two suppliers declining at once, the second one sees the first.
            $request = EventRequest::query()->whereKey(LeadDistribution::query()->where('supplier_id', $supplier->id)->where('ulid', $ulid)->value('event_request_id'))
                ->lockForUpdate()->firstOrFail();
            $lead = $this->visible($supplier)->where('ulid', $ulid)->lockForUpdate()->firstOrFail();
            if (! in_array($lead->status, LeadDistributionStatus::OPEN, true)) {
                throw new ApiException(409, 'LEAD_NOT_OPEN', 'This lead can no longer be declined.');
            }
            $before = $lead->status->value;
            $lead->forceFill([
                'status' => LeadDistributionStatus::Declined,
                'declined_at' => now(),
                'viewed_at' => $lead->viewed_at ?? now(),
                'decline_reason' => $reason,
            ])->save();
            $this->audit->record('lead.declined', $actor, $lead, changes: ['status' => ['before' => $before, 'after' => 'declined']]);
            $this->tellCustomer($request, $lead);

            return $lead;
        });
    }

    /** Only about the services this answer was the last one for. */
    private function tellCustomer(EventRequest $request, LeadDistribution $lead): void
    {
        $services = $request->declinedCategories()->filter(fn (SupplierCategory $category) => $category->id === $lead->supplier_category_id
            || $request->alsoFits->where('supplier_category_id', $category->id)->contains('supplier_id', $lead->supplier_id));
        if ($services->isNotEmpty() && $request->status->isLive()) {
            InAppNotice::toUser(User::find($request->customer_user_id), 'event_request.all_declined', 'No supplier is available yet',
                "Every supplier we asked for {$services->pluck('name')->join(', ', ' and ')} declined. Our team can see your request and may follow up. You can also look for suppliers yourself.", '/account/event-requests');
        }
    }
}
