<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanRole;
use App\Enums\EventPlanSupplierStatus;
use App\Enums\PackagePriceType;
use App\Enums\SupplierMemberRole;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Models\EventPlan;
use App\Models\PortfolioAlbumCollaborator;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierPackage;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Turns an inquiry about a full event package into a plan (WP-8.2). Only the customer who sent it can do this. They own
 * the plan; the owner of the organizer's business manages it like any other administrator, until the customer removes them.
 */
class OrganizerPlanService
{
    /** Photos of the package's album that a new plan starts with. */
    private const PHOTOS = 6;

    public function __construct(private readonly EventPlanService $plans, private readonly AuditLogger $audit) {}

    /** Doing it again gives the same plan. */
    public function start(SupplierInquiry $inquiry, User $customer): EventPlan
    {
        return DB::transaction(function () use ($inquiry, $customer): EventPlan {
            $inquiry = SupplierInquiry::query()->whereKey($inquiry->id)->lockForUpdate()->firstOrFail();
            $package = $inquiry->package;
            if ($package?->full_event_type_id === null || $inquiry->is_spam_flagged) {
                throw new ApiException(409, 'NOT_A_FULL_PACKAGE', 'This inquiry is not about a full event package.');
            }
            $supplier = Supplier::query()->publiclyEligible()->find($inquiry->supplier_id);
            $organizer = $supplier?->members()->wherePivot('role', SupplierMemberRole::Owner->value)->where('users.status', UserStatus::Active)->orderBy('supplier_users.id')->first();
            if ($organizer === null || $supplier->members()->whereKey($customer->id)->exists()) {
                throw new ApiException(409, 'ORGANIZER_UNAVAILABLE', 'This organizer is not available on foreventsPh right now.');
            }
            $plan = $inquiry->event_plan_id === null ? null : EventPlan::query()->find($inquiry->event_plan_id);
            if ($plan !== null && $plan->owner_user_id !== $customer->id) {
                throw new ApiException(403, 'FORBIDDEN', 'You sent this inquiry from somebody else\'s plan. Ask its owner to invite the organizer.');
            }

            $plan ??= $this->newPlan($inquiry, $package, $supplier, $customer);
            $this->letIn($plan, $customer, $supplier, $organizer, $package);
            $inquiry->forceFill(['event_plan_id' => $plan->id])->save();

            return $plan;
        });
    }

    private function newPlan(SupplierInquiry $inquiry, SupplierPackage $package, Supplier $supplier, User $customer): EventPlan
    {
        $price = $package->price_type === PackagePriceType::Fixed && $package->hasTotalPrice() ? $package->price_from : null;
        $plan = $this->plans->create($customer, [
            'request_key' => (string) Str::uuid(),
            'title' => Str::limit("{$package->fullEventType->name} with {$supplier->name}", 147),
            'event_type' => $package->fullEventType->slug,
            'event_date' => $inquiry->event_date?->toDateString(),
            'event_time' => $inquiry->event_time,
            'location' => $inquiry->location?->slug,
            'guest_count' => $inquiry->guest_count,
            'budget_total' => $price ?? $inquiry->budget,
            'services' => [], // the organizer finds the suppliers, so no task asks the customer to
        ]);

        // One price for everything, instead of a line per service.
        $plan->budgetItems()->delete();
        $plan->budgetItems()->make()->forceFill(['name' => $package->name, 'planned_amount' => $price, 'supplier_category_id' => $package->supplier_category_id, 'sort_order' => 0])->save();
        $next = (int) $plan->tasks()->max('sort_order') + 1;
        foreach ($package->inclusions ?? [] as $i => $inclusion) {
            $plan->tasks()->make()->forceFill(['category' => 'Included in the package', 'title' => $inclusion, 'sort_order' => $next + $i])->save();
        }
        $photos = $package->album?->publicPhotos()->limit(self::PHOTOS)->pluck('id') ?? [];
        foreach ($photos as $i => $photo) {
            $plan->inspirations()->make()->forceFill(['portfolio_item_id' => $photo, 'sort_order' => $i])->save();
        }

        return $plan;
    }

    private function letIn(EventPlan $plan, User $customer, Supplier $supplier, User $organizer, SupplierPackage $package): void
    {
        $this->plans->change($plan, function (EventPlan $plan) use ($customer, $supplier, $organizer, $package): void {
            $member = $plan->members()->where(fn ($q) => $q->where('user_id', $organizer->id)->orWhere('email', mb_strtolower($organizer->email)))->first();
            if ($plan->organizer_supplier_id === $supplier->id && $member?->role === EventPlanRole::Administrator) {
                return;
            }
            if ($plan->organizer_supplier_id !== null && $plan->organizer_supplier_id !== $supplier->id) {
                throw new ApiException(409, 'PLAN_HAS_ORGANIZER', 'This plan already has an organizer. Remove them under People first.');
            }
            if ($member === null && $plan->members()->count() >= EventPlanMemberService::MAX_MEMBERS) {
                throw new ApiException(409, 'PLAN_MEMBERS_FULL', 'A plan can have up to '.EventPlanMemberService::MAX_MEMBERS.' people besides you.', ['max' => EventPlanMemberService::MAX_MEMBERS]);
            }
            $member ??= $plan->members()->make();
            $member->forceFill([
                'user_id' => $organizer->id, 'email' => mb_strtolower($organizer->email), 'role' => EventPlanRole::Administrator,
                'invited_by_user_id' => $customer->id, 'accepted_at' => $member->accepted_at ?? now(), 'token_hash' => null, 'expires_at' => null,
            ])->save();
            $plan->forceFill(['organizer_supplier_id' => $supplier->id])->save();
            $this->addTeam($plan, $supplier, $package);

            $this->plans->log($plan, $customer, 'members.organizer_added', $supplier->name);
            $this->audit->record('event_plan.organizer_added', $customer, $plan, changes: ['supplier' => $supplier->ulid, 'user' => $organizer->ulid]);
            InAppNotice::toUser($organizer, 'event_plan.organizer_added', 'You have a new client event', "You can now manage \"{$plan->title}\" for your client.", "/account/plans/{$plan->ulid}");
        });
    }

    /** The organizer as chosen, and the credited suppliers of the album as suggestions. A supplier already in the plan stays as it is. */
    private function addTeam(EventPlan $plan, Supplier $supplier, SupplierPackage $package): void
    {
        $main = $supplier->categories()->where('supplier_categories.is_active', true)->orderByDesc('supplier_category_assignments.is_primary')->value('supplier_categories.id');
        $rows = $plan->planSuppliers()->get()->keyBy('supplier_id');
        ($rows->get($supplier->id) ?? $plan->planSuppliers()->make()->forceFill(['supplier_id' => $supplier->id, 'supplier_category_id' => $package->supplier_category_id ?? $main]))
            ->forceFill(['status' => EventPlanSupplierStatus::Selected])->save();

        $room = EventPlanService::MAX_SUPPLIERS - $plan->planSuppliers()->count();
        ($package->album?->publicCollaborators ?? collect())->reject(fn (PortfolioAlbumCollaborator $credit) => $rows->has($credit->supplier_id))->take(max(0, $room))
            ->each(fn (PortfolioAlbumCollaborator $credit) => $plan->planSuppliers()->make()->forceFill([
                'supplier_id' => $credit->supplier_id, 'status' => EventPlanSupplierStatus::Suggested,
                'supplier_category_id' => $credit->supplier_category_id ?? $credit->supplier->categories()->orderByDesc('supplier_category_assignments.is_primary')->value('supplier_categories.id'),
            ])->save());
    }
}
