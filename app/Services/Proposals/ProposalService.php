<?php

namespace App\Services\Proposals;

use App\Enums\EventRequestStatus;
use App\Enums\InquiryMessageSender;
use App\Enums\LeadDistributionStatus;
use App\Enums\LeadSource;
use App\Enums\PortfolioItemType;
use App\Enums\ProposalStatus;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierProposal;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\EventRequests\OpenJobService;
use App\Support\Audit\AuditLogger;
use App\Support\EachRow;
use App\Support\FreshReads;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Proposals (WP-3.3, M23, §9.4). State machine draft → sent → viewed → declined | expired | withdrawn (BR-182);
 * accepting comes with WP-3.4. A supplier writes one proposal per lead; a new one only after withdrawing the
 * last (DATABASE_DESIGN, under the lead's row lock). Totals are computed here in integer centavos (BR-183),
 * never taken from the client. Sending reveals nothing about the customer (BR-171). Audit entries carry ids
 * and states only.
 */
class ProposalService
{
    /** Largest DECIMAL(12,2) total, in centavos. */
    private const MAX_TOTAL_CENTS = 999_999_999_999;

    public function __construct(private readonly AuditLogger $audit, private readonly OpenJobService $jobs) {}

    /**
     * Create or replace the lead's draft (items are replaced as a whole).
     *
     * @param  array{title: string, summary?: ?string, exclusions?: ?string, availability?: ?string, photos?: list<string>, valid_until: string, terms_note?: ?string, items: list<array{description: string, quantity: int|float|string, unit_price: int|float|string}>}  $data
     */
    public function saveDraft(Supplier $supplier, string $leadUlid, User $actor, array $data): void
    {
        DB::transaction(function () use ($supplier, $leadUlid, $actor, $data) {
            [$request, $lead] = $this->lockLive($supplier, $leadUlid);
            $proposal = $this->current($lead);
            if ($proposal !== null && $proposal->status !== ProposalStatus::Draft) {
                throw new ApiException(409, 'PROPOSAL_NOT_DRAFT', 'Only a draft proposal can be changed.');
            }
            $this->assertValidity($data['valid_until'], $request);
            $photos = $this->ownPhotos($supplier, $data['photos'] ?? []);

            [$items, $total] = self::priced($data['items'], 'items');

            $isNew = $proposal === null;
            $proposal ??= (new SupplierProposal)->forceFill([
                'supplier_id' => $supplier->id,
                'lead_distribution_id' => $lead->id,
                'event_request_id' => $request->id,
                'created_by_user_id' => $actor->id,
                'status' => ProposalStatus::Draft,
            ]);
            $proposal->forceFill([
                'title' => $data['title'],
                'summary' => $data['summary'] ?? null,
                'exclusions' => $data['exclusions'] ?? null,
                'availability' => $data['availability'] ?? null,
                'valid_until' => $data['valid_until'],
                'terms_note' => $data['terms_note'] ?? null,
                'total_amount' => $total,
            ])->save();
            $proposal->items()->delete();
            $proposal->items()->createMany($items);
            $proposal->portfolioItems()->sync($photos);
            if ($isNew) {
                $this->audit->record('proposal.drafted', $actor, $proposal, changes: ['lead_distribution_id' => $lead->id]);
            }
        });
    }

    /** draft → sent; the lead becomes responded and the customer gets an in-app notice (no contact data). */
    public function send(Supplier $supplier, string $leadUlid, User $actor): void
    {
        FreshReads::forNextTransaction(); // the places left are counted under the locks
        DB::transaction(function () use ($supplier, $leadUlid, $actor) {
            [$request, $lead] = $this->lockLive($supplier, $leadUlid);
            $proposal = $this->current($lead);
            if ($proposal === null || $proposal->status !== ProposalStatus::Draft) {
                throw new ApiException(409, 'PROPOSAL_NOT_DRAFT', 'There is no draft proposal to send.');
            }
            $this->assertValidity($proposal->valid_until->toDateString(), $request);
            if ($lead->source === LeadSource::Applied) {
                $this->jobs->assertCanSend($request, $lead);
                // It counts toward the month in which it is first sent, not the one in which the form was opened.
                $lead->proposals()->whereNotNull('sent_at')->exists() || $lead->distributed_at = now();
                // Nobody matched before: the customer now has an offer to look at.
                $request->status === EventRequestStatus::Open || $request->forceFill(['status' => EventRequestStatus::Open])->save();
            }

            $proposal->forceFill(['status' => ProposalStatus::Sent, 'sent_at' => now()])->save();
            $before = $lead->status->value;
            $lead->forceFill([
                'status' => LeadDistributionStatus::Responded,
                'responded_at' => now(),
                'viewed_at' => $lead->viewed_at ?? now(),
            ])->save();
            $this->audit->record('proposal.sent', $actor, $proposal, changes: [
                'status' => ['before' => 'draft', 'after' => 'sent'],
                'lead_status' => ['before' => $before, 'after' => 'responded'],
            ]);
            $category = $lead->category()->value('name') ?? 'your event';
            InAppNotice::toUser(User::find($request->customer_user_id), 'proposal.received', 'New proposal',
                "{$supplier->name} sent you a proposal for {$category}.", "/account/proposals/{$proposal->ulid}");
        });
    }

    /**
     * sent/viewed → withdrawn, and accepted → withdrawn until the event date (BR-187, WP-9.14): the customer is told at once and
     * the service is free again. The lead goes back to viewed so the supplier may write a new one or decline.
     */
    public function withdraw(Supplier $supplier, string $leadUlid, User $actor): void
    {
        DB::transaction(function () use ($supplier, $leadUlid, $actor) {
            [$request, $lead] = $this->lock($supplier, $leadUlid);
            $proposal = $this->current($lead);
            $accepted = $proposal?->status === ProposalStatus::Accepted;
            if ($accepted && $request->event_date !== null && $request->event_date->toDateString() < LocalDate::today()) {
                throw new ApiException(409, 'PROPOSAL_ACCEPTED', 'The event date has passed, so this accepted proposal can\'t be withdrawn.');
            }
            if ($proposal === null || ! in_array($proposal->status, ProposalStatus::STANDING, true)) {
                throw new ApiException(409, 'PROPOSAL_NOT_PENDING', 'Only a sent proposal can be withdrawn.');
            }
            $before = $proposal->status->value;
            $proposal->forceFill(['status' => ProposalStatus::Withdrawn, 'withdrawn_at' => now()])->save();
            if ($lead->status === LeadDistributionStatus::Responded) {
                $lead->forceFill(['status' => LeadDistributionStatus::Viewed, 'responded_at' => null])->save();
            }
            $this->audit->record('proposal.withdrawn', $actor, $proposal, changes: ['status' => ['before' => $before, 'after' => 'withdrawn']]);
            if ($accepted) { // also when the request is closed: the customer counts on this supplier
                InAppNotice::toUser(User::find($request->customer_user_id), 'proposal.backed_out', 'A supplier can no longer do your event',
                    "{$supplier->name} withdrew the proposal you accepted.".($request->status->isLive() ? ' You can accept another proposal for this service.' : ''), "/account/proposals/{$proposal->ulid}");
            } else {
                $this->tellCustomer($request, $proposal, 'proposal.withdrawn', 'Proposal withdrawn', "{$supplier->name} withdrew their proposal");
            }
        });
    }

    /** Only while the request is open: afterwards there is nothing left to decide. */
    private function tellCustomer(?EventRequest $request, SupplierProposal $proposal, string $type, string $title, string $body): void
    {
        if ($request?->status->isLive()) {
            InAppNotice::toUser(User::find($request->customer_user_id), $type, $title, $body.'.', "/account/proposals/{$proposal->ulid}");
        }
    }

    /** Proposals the customer may see: sent at least once, supplier not deleted, own non-deleted request. @return Builder<SupplierProposal> */
    public function forCustomer(User $customer): Builder
    {
        return SupplierProposal::query()
            ->where('status', '!=', ProposalStatus::Draft)
            ->whereNotNull('sent_at') // an unsent draft becomes expired when the request ends
            ->whereHas('eventRequest', fn ($q) => $q->where('customer_user_id', $customer->id))
            ->whereHas('supplier')
            ->with(self::customerRelations());
    }

    /** What MyProposalResource shows; only photos that are public now. @return array<int|string, mixed> */
    public static function customerRelations(): array
    {
        return ['items', 'eventRequest', 'supplier.logo', 'lead' => fn ($q) => $q->with('category')->withThread(InquiryMessageSender::Customer), 'portfolioItems' => fn ($q) => $q->publiclyVisible()->with(['mediaAsset', 'supplier'])];
    }

    /** The customer's first open marks a sent proposal viewed. */
    public function open(User $customer, string $ulid): SupplierProposal
    {
        return DB::transaction(function () use ($customer, $ulid) {
            $proposal = $this->forCustomer($customer)->where('ulid', $ulid)->lockForUpdate()->firstOrFail();
            if ($proposal->status === ProposalStatus::Sent) {
                $proposal->forceFill(['status' => ProposalStatus::Viewed, 'viewed_at' => now()])->save();
            }

            return $proposal;
        });
    }

    /** sent/viewed → declined by the customer; the supplier is told in-app (no customer data). */
    public function decline(User $customer, string $ulid, ?string $reason): SupplierProposal
    {
        return DB::transaction(function () use ($customer, $ulid, $reason) {
            $proposal = $this->forCustomer($customer)->where('ulid', $ulid)->lockForUpdate()->firstOrFail();
            if (! in_array($proposal->status, ProposalStatus::PENDING, true)) {
                throw new ApiException(409, 'PROPOSAL_NOT_PENDING', 'This proposal can no longer be declined.');
            }
            $before = $proposal->status->value;
            $proposal->forceFill([
                'status' => ProposalStatus::Declined,
                'declined_at' => now(),
                'viewed_at' => $proposal->viewed_at ?? now(),
                'decline_reason' => $reason,
            ])->save();
            $this->audit->record('proposal.declined', $customer, $proposal, changes: ['status' => ['before' => $before, 'after' => 'declined']]);
            $category = $proposal->lead?->category?->name ?? 'an event';
            InAppNotice::toSupplier($proposal->supplier, 'proposal.declined', 'Proposal declined',
                "A customer declined your proposal for {$category}.", 'leads', $proposal->lead ? ['lead' => $proposal->lead->ulid] : []);

            return $proposal->load(self::customerRelations()); // again: the messages are closed now
        });
    }

    /** BR-184: sent/viewed proposals past their validity date expire. Returns how many. */
    public function expireDue(EachRow $rows = new EachRow): int
    {
        $expired = 0;
        SupplierProposal::query()->whereIn('status', ProposalStatus::PENDING)
            ->whereDate('valid_until', '<', LocalDate::today())
            ->chunkById(200, function ($proposals) use ($rows, &$expired): void {
                foreach ($proposals as $proposal) {
                    $expired += $rows->run(fn () => DB::transaction(function () use ($proposal): int {
                        $locked = SupplierProposal::query()->whereKey($proposal->getKey())->lockForUpdate()->first();
                        if ($locked === null || ! in_array($locked->status, ProposalStatus::PENDING, true)) {
                            return 0;
                        }
                        $before = $locked->status->value;
                        $locked->forceFill(['status' => ProposalStatus::Expired, 'expired_at' => now()])->save();
                        $this->audit->record('proposal.expired', null, $locked, changes: ['status' => ['before' => $before, 'after' => 'expired']]);
                        if ($locked->supplier !== null) {
                            $this->tellCustomer($locked->eventRequest, $locked, 'proposal.expired', 'Proposal expired', "The proposal from {$locked->supplier->name} is past its valid-until date, so it can no longer be accepted");
                        }

                        return 1;
                    }));
                }
            });

        return $expired;
    }

    /**
     * Locks the request, then the supplier's lead (the order EventRequestService uses), 404 when not theirs.
     *
     * @return array{EventRequest, LeadDistribution}
     */
    private function lock(Supplier $supplier, string $leadUlid): array
    {
        $requestId = LeadDistribution::query()->where('supplier_id', $supplier->id)->where('ulid', $leadUlid)->value('event_request_id');
        $request = EventRequest::query()->whereKey($requestId)->lockForUpdate()->firstOrFail();
        $lead = LeadDistribution::query()->where('supplier_id', $supplier->id)->where('ulid', $leadUlid)->lockForUpdate()->firstOrFail();

        return [$request, $lead];
    }

    /** BR-189: no writing or sending for a lead or request that is no longer live. @return array{EventRequest, LeadDistribution} */
    private function lockLive(Supplier $supplier, string $leadUlid): array
    {
        [$request, $lead] = $this->lock($supplier, $leadUlid);
        // BR-049: a suspended business keeps reading its leads but cannot write to customers.
        if (Supplier::query()->whereKey($supplier->id)->lockForUpdate()->value('status') === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }
        if (! $request->status->isLive() || ! in_array($lead->status, LeadDistributionStatus::LIVE, true)) {
            throw new ApiException(409, 'LEAD_NOT_OPEN', 'This request is no longer open for proposals.');
        }

        return [$request, $lead];
    }

    /** The lead's proposal that still counts, locked: a withdrawn one, or one past its date, may be followed by a new one. */
    private function current(LeadDistribution $lead): ?SupplierProposal
    {
        return SupplierProposal::query()->where('lead_distribution_id', $lead->id)
            ->whereNotIn('status', [ProposalStatus::Withdrawn, ProposalStatus::Expired])->latest('id')->lockForUpdate()->first();
    }

    /**
     * Only photos of this business that anyone can see already, in the order given.
     *
     * @param  list<string>  $ulids
     * @return array<int, array{sort_order: int}>
     */
    private function ownPhotos(Supplier $supplier, array $ulids): array
    {
        $ids = $ulids === [] ? collect() : PortfolioItem::query()->publicWork()->where('item_type', PortfolioItemType::Image)
            ->where('supplier_id', $supplier->id)->whereIn('ulid', $ulids)->pluck('id', 'ulid');
        if ($ids->count() !== count($ulids)) {
            throw ValidationException::withMessages(['photos' => 'One of these photos is no longer public in your portfolio. Choose your photos again.']);
        }

        return collect($ulids)->mapWithKeys(fn (string $ulid, int $i) => [$ids[$ulid] => ['sort_order' => $i]])->all();
    }

    /** Valid from today up to the event date (a calendar date, BR-184). */
    private function assertValidity(string $validUntil, EventRequest $request): void
    {
        if ($validUntil < LocalDate::today()) {
            throw ValidationException::withMessages(['valid_until' => 'The valid-until date has passed. Choose today or a later date.']);
        }
        if ($request->event_date !== null && $validUntil > $request->event_date->toDateString()) {
            throw ValidationException::withMessages(['valid_until' => 'The valid-until date can\'t be after the event date.']);
        }
    }

    /** "12.5" → 1250. Input is validated as a non-negative number with at most 2 decimals. */
    /**
     * Lines with their totals, and the sum: whole centavos, each line rounded half-up (BR-183). Quotations use it too.
     *
     * @param  array<int, array{description: string, quantity: int|float|string, unit_price: int|float|string}>  $lines
     * @return array{0: list<array{description: string, quantity: string, unit_price: string, line_total: string, sort_order: int}>, 1: string}
     */
    public static function priced(array $lines, string $field): array
    {
        $items = [];
        $total = 0;
        foreach (array_values($lines) as $i => $item) {
            $quantity = self::hundredths((string) $item['quantity']);
            $price = self::hundredths((string) $item['unit_price']);
            $line = intdiv($quantity * $price + 50, 100);
            $total += $line;
            $items[] = [
                'description' => $item['description'],
                'quantity' => self::decimal($quantity),
                'unit_price' => self::decimal($price),
                'line_total' => self::decimal($line),
                'sort_order' => $i,
            ];
        }
        if ($total > self::MAX_TOTAL_CENTS) {
            throw ValidationException::withMessages([$field => 'The total is too large.']);
        }

        return [$items, self::decimal($total)];
    }

    private static function hundredths(string $value): int
    {
        [$whole, $fraction] = array_pad(explode('.', ltrim($value, '+'), 2), 2, '');

        return (int) $whole * 100 + (int) str_pad($fraction, 2, '0');
    }

    private static function decimal(int $hundredths): string
    {
        return intdiv($hundredths, 100).'.'.str_pad((string) ($hundredths % 100), 2, '0', STR_PAD_LEFT);
    }
}
