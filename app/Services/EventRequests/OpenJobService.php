<?php

namespace App\Services\EventRequests;

use App\Enums\AvailabilityStatus;
use App\Enums\EventRequestStatus;
use App\Enums\LeadDistributionStatus;
use App\Enums\LeadSource;
use App\Enums\ProposalStatus;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Enums\VerificationStatus;
use App\Exceptions\ApiException;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierProposal;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use App\Support\FreshReads;
use App\Support\LocalDate;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Open jobs (WP-8.1): event requests whose customer lets other verified suppliers apply. One job is one requested
 * service. Applying makes a lead of source `applied`, so the proposal, acceptance and contact sharing are the ones
 * matched leads use. A place is taken only when the proposal is sent. Paid plans change nothing here.
 */
class OpenJobService
{
    /** Offers from applicants per service, on top of the matched suppliers. */
    public const PLACES = 5;

    /** Applications a day, per person and per business: each one shows a customer's notes. */
    public const DAILY_LIMIT = 20;

    /** Reasons a business cannot apply, as `meta.blocked` and as an error. */
    private const REASONS = [
        'suspended' => [409, 'SUPPLIER_SUSPENDED', 'This business is suspended, so it cannot apply. The dashboard shows what you can do.'],
        'not_published' => [403, 'NOT_PUBLISHED', 'Publish your business to apply.'],
        'not_verified' => [403, 'NOT_VERIFIED', 'Only verified businesses can apply. Get verified first.'],
        'monthly_limit' => [409, 'MONTHLY_LIMIT', 'You reached this month\'s limit of leads. You can apply again next month.'],
    ];

    public function __construct(private readonly AuditLogger $audit) {}

    /** Jobs this business can apply to now, one row per request and service. @return Builder<EventRequest> */
    public function jobs(Supplier $supplier): Builder
    {
        return $this->offered($supplier)->where('open_to_applications', true)
            ->whereNotExists($this->proposals()->where('p.status', ProposalStatus::Accepted)->whereNull('b.deleted_at'))
            ->where($this->applicants(), '<', self::PLACES);
    }

    /** Why this business cannot apply, or null. `$except`: a lead of its own that must not count toward the month. */
    public function blocked(Supplier $supplier, ?LeadDistribution $except = null): ?string
    {
        return match (true) {
            $supplier->status === SupplierStatus::Suspended => 'suspended',
            ! Supplier::query()->publiclyEligible()->whereKey($supplier->id)->exists() => 'not_published',
            $supplier->verification_status !== VerificationStatus::Verified => 'not_verified',
            LeadDistribution::query()->counted()->where('supplier_id', $supplier->id)->where('id', '!=', $except->id ?? 0)
                ->where('distributed_at', '>=', LocalDate::now()->startOfMonth()->utc())->count() >= LeadMatchingService::limits()['monthly_lead_cap'] => 'monthly_limit',
            default => null,
        };
    }

    /** Doing it again gives the lead this business already has. */
    public function apply(Supplier $supplier, string $requestUlid, string $categorySlug, User $actor): LeadDistribution
    {
        FreshReads::forNextTransaction();

        return DB::transaction(function () use ($supplier, $requestUlid, $categorySlug, $actor): LeadDistribution {
            // The order matching uses: request, then supplier.
            $request = EventRequest::query()->where('ulid', $requestUlid)->lockForUpdate()->first() ?? throw $this->gone();
            $supplier = Supplier::query()->whereKey($supplier->id)->lockForUpdate()->firstOrFail();
            if ($held = $request->leadDistributions()->where('supplier_id', $supplier->id)->first()) {
                return $held;
            }
            $categoryId = (int) SupplierCategory::query()->where('slug', $categorySlug)->value('id');
            if (! $this->offered($supplier)->whereKey($request->id)->where('s.supplier_category_id', $categoryId)->exists()) {
                throw $this->gone();
            }
            $this->assertOpen($request, $categoryId, $supplier);
            // The route limiter counts after the response, so parallel requests could all pass it.
            if (LeadDistribution::query()->where('supplier_id', $supplier->id)->where('source', LeadSource::Applied)->where('created_at', '>', now()->subDay())->count() >= self::DAILY_LIMIT) {
                throw new ApiException(429, 'RATE_LIMITED', 'You can apply to '.self::DAILY_LIMIT.' jobs a day. Please try again tomorrow.');
            }

            $lead = new LeadDistribution;
            $lead->forceFill([
                'event_request_id' => $request->id, 'supplier_id' => $supplier->id, 'supplier_category_id' => $categoryId,
                'source' => LeadSource::Applied, 'status' => LeadDistributionStatus::Viewed, 'category_rank' => 0,
                'distributed_at' => now(), 'viewed_at' => now(),
            ])->save();
            $this->audit->record('lead.applied', $actor, $lead);

            return $lead;
        });
    }

    /** The same rules again when an application is sent. The caller holds the locks on request, lead and supplier. */
    public function assertCanSend(EventRequest $request, LeadDistribution $lead): void
    {
        $supplier = Supplier::query()->findOrFail($lead->supplier_id);
        if (! $supplier->categories()->where('supplier_categories.is_active', true)->whereKey($lead->supplier_category_id)->exists()
            || $supplier->members()->whereKey($request->customer_user_id)->exists()) {
            throw new ApiException(409, 'APPLICATIONS_CLOSED', 'Your business can no longer apply for this service. Check the services in your profile.');
        }
        $this->assertOpen($request, $lead->supplier_category_id, $supplier, $lead);
    }

    private function assertOpen(EventRequest $request, int $categoryId, Supplier $supplier, ?LeadDistribution $lead = null): void
    {
        if ($reason = $this->blocked($supplier, $lead)) {
            throw new ApiException(...self::REASONS[$reason]);
        }
        if (! $request->open_to_applications) {
            throw new ApiException(409, 'APPLICATIONS_CLOSED', 'The customer no longer takes applications for this event.');
        }
        $proposals = fn () => SupplierProposal::query()->where('event_request_id', $request->id)
            ->whereHas('lead', fn (Builder $q) => $q->where('supplier_category_id', $categoryId));
        if ($proposals()->where('status', ProposalStatus::Accepted)->whereHas('supplier')->exists()) {
            throw new ApiException(409, 'APPLICATIONS_CLOSED', 'The customer already accepted an offer for this service.');
        }
        if ($proposals()->whereIn('status', ProposalStatus::STANDING)->whereHas('supplier', fn (Builder $q) => $q->where('status', '!=', SupplierStatus::Suspended))->whereHas('lead', fn (Builder $q) => $q->where('source', LeadSource::Applied))->count() >= self::PLACES) {
            throw new ApiException(409, 'APPLICATIONS_FULL', 'All '.self::PLACES.' places for this service are taken. A place can become free again, so you can try later.');
        }
    }

    /**
     * Live requests that ever allowed applications, for the services this business offers, after matching ran, and not
     * its own or already with it. Businesses of one owner share one place per service (BR-160).
     *
     * @return Builder<EventRequest>
     */
    private function offered(Supplier $supplier): Builder
    {
        $owners = DB::table('supplier_users')->select('user_id')->where('supplier_id', $supplier->id)->where('role', SupplierMemberRole::Owner->value);
        $siblings = DB::table('supplier_users')->select('supplier_id')->where('role', SupplierMemberRole::Owner->value)->whereIn('user_id', $owners);

        return EventRequest::query()->join('event_request_services as s', 's.event_request_id', '=', 'event_requests.id')
            ->whereIn('event_requests.status', EventRequestStatus::LIVE)->whereNotNull('matched_at')->whereNotNull('applications_consent_given_at')
            ->whereDate('event_date', '>=', LocalDate::today())
            ->whereNotIn(DB::raw('DATE(event_date)'), $supplier->availabilityDates()->where('status', AvailabilityStatus::Unavailable)->toBase()->select('availability_date'))
            ->whereIn('s.supplier_category_id', $supplier->categories()->where('supplier_categories.is_active', true)->pluck('supplier_categories.id'))
            ->whereNotIn('customer_user_id', DB::table('supplier_users')->select('user_id')->where('supplier_id', $supplier->id))
            ->whereHas('customer', fn (Builder $q) => $q->where('status', UserStatus::Active))
            ->whereDoesntHave('leadDistributions', fn (Builder $q) => $q->where('supplier_id', $supplier->id)
                ->orWhere(fn (Builder $o) => $o->whereColumn('supplier_category_id', 's.supplier_category_id')->whereIn('supplier_id', $siblings)->where('status', '!=', LeadDistributionStatus::Declined)));
    }

    /** Offers applicants hold for the service of the outer row; also what the list shows as places taken. A closed or suspended business holds none. */
    public function applicants(): \Illuminate\Database\Query\Builder
    {
        return $this->proposals()->selectRaw('COUNT(*)')->where('l.source', LeadSource::Applied)->whereIn('p.status', ProposalStatus::STANDING)
            ->whereNull('b.deleted_at')->where('b.status', '!=', SupplierStatus::Suspended);
    }

    /** Proposals for the request and service of the outer row. */
    private function proposals(): \Illuminate\Database\Query\Builder
    {
        return DB::table('supplier_proposals as p')->join('lead_distributions as l', 'l.id', '=', 'p.lead_distribution_id')
            ->join('suppliers as b', 'b.id', '=', 'p.supplier_id')
            ->whereColumn('p.event_request_id', 'event_requests.id')->whereColumn('l.supplier_category_id', 's.supplier_category_id')->whereNull('p.deleted_at');
    }

    private function gone(): ApiException
    {
        return new ApiException(404, 'JOB_GONE', 'This job is no longer open.');
    }
}
