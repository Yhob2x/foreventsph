<?php

namespace App\Services\Billing;

use App\Enums\FeaturedLabel;
use App\Enums\LocationType;
use App\Enums\PaymentMethod;
use App\Enums\PaymentStatus;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\PlatformSetting;
use App\Models\SubscriptionPayment;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierUser;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Entitlements\EntitlementService;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use Throwable;

/**
 * Featured weeks a supplier buys (WP-4.9): Monday to Sunday in Manila, one category in one town. The place is held while
 * the payment waits. Every change runs under the supplier row lock, then the category row lock.
 */
class FeaturedWeekService
{
    public const PRICE_KEY = 'featured_week_price';

    public const MIN_BUSINESSES_KEY = 'featured_week_min_businesses';

    /** How many weeks ahead can be booked, and the most weeks one owner gets in any that many weeks in a row. */
    public const AHEAD = 4;

    public const MOST = 2;

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly EntitlementService $entitlements,
        private readonly FeaturedPlacementService $places,
    ) {}

    public static function price(): string
    {
        return number_format((float) PlatformSetting::valueOf(self::PRICE_KEY, 99), 2, '.', '');
    }

    public static function minBusinesses(): int
    {
        return max(1, (int) PlatformSetting::valueOf(self::MIN_BUSINESSES_KEY, 8));
    }

    /**
     * The towns a week can be for: served by name or through a whole province.
     *
     * @param  bool  $bought  also towns over the plan's limit, for a week that was bought before the plan ended
     * @return Collection<int, Location>
     */
    public function towns(Supplier $supplier, bool $bought = false): Collection
    {
        $served = ($bought ? $supplier->allServiceAreas() : $supplier->serviceAreas())->where('locations.is_active', true)->pluck('locations.id');

        return Location::query()->active()->whereIn('type', [LocationType::City, LocationType::Municipality])
            ->where(fn ($q) => $q->whereIn('id', $served)->orWhereIn('province_id', $served)->orWhereIn('parent_id', $served))
            ->orderBy('name')->get();
    }

    /** @return array{listed: int, weeks: list<array{starts_on: string, free: int, reason: ?string}>} */
    public function options(Supplier $supplier, SupplierCategory $category, Location $town): array
    {
        $own = $this->ownPlaces($supplier, $category, $town);

        return [
            'listed' => $this->listed($category, $town),
            'weeks' => array_map(function (CarbonInterface $monday) use ($category, $town, $own) {
                $free = FeaturedPlacement::MAX - $this->places->mostTaken($category->id, $town->id, $monday, self::end($monday));

                return ['starts_on' => self::date($monday), 'free' => max(0, $free), 'reason' => $this->refusal($own, $monday, $free)];
            }, self::mondays()),
        ];
    }

    /**
     * @param  array{category: string, location: string, starts_on: string, method: string, payer_reference?: ?string, receipt?: UploadedFile, idempotency_key: string}  $data
     * @return array{0: SubscriptionPayment, 1: bool} the payment and whether it was created now
     */
    public function book(Supplier $supplier, User $user, array $data): array
    {
        $category = SupplierCategory::query()->where('slug', $data['category'])->where('is_active', true)->first();
        $town = Location::query()->active()->where('slug', $data['location'])->first();
        $monday = $this->monday($data['starts_on']);

        return DB::transaction(function () use ($supplier, $user, $data, $category, $town, $monday) {
            $locked = $this->lock($supplier, $category?->id);
            $existing = SubscriptionPayment::query()->where('idempotency_key', $data['idempotency_key'])->first();
            if ($existing !== null) {
                if ($existing->supplier_id !== $locked->id || $existing->purpose !== SubscriptionPayment::PURPOSE_WEEK) {
                    throw new ApiException(409, 'IDEMPOTENCY_KEY_REUSED', 'This checkout key was already used.');
                }

                return [$existing, false];
            }
            if (SubscriptionService::paymentInstructions() === '') {
                throw ValidationException::withMessages(['starts_on' => 'Featured weeks are not open for payment yet.']);
            }
            $this->assertCanShow($locked, $category, $town);
            if (! $this->entitlements->allows($locked, 'featured.eligible')) {
                throw ApiException::premiumRequired('A featured week needs a paid plan.');
            }
            if ($this->listed($category, $town) < self::minBusinesses()) {
                throw ValidationException::withMessages(['location' => 'Featured weeks open here when '.self::minBusinesses().' businesses are listed.']);
            }
            // One at a time, so references nobody checked cannot hold every place.
            if (SubscriptionPayment::query()->where('supplier_id', $locked->id)->where('purpose', SubscriptionPayment::PURPOSE_WEEK)->where('status', PaymentStatus::Pending)->exists()) {
                throw new ApiException(409, 'PAYMENT_PENDING', 'A payment for a featured week is already waiting for our check. Withdraw it first to send another.');
            }
            SubscriptionService::assertFewToday($locked);
            $this->assertFree($locked, $category, $town, $monday);

            $payment = SubscriptionPayment::query()->forceCreate([
                'supplier_id' => $locked->id,
                'purpose' => SubscriptionPayment::PURPOSE_WEEK,
                'amount' => self::price(),
                'status' => PaymentStatus::Pending,
                'method' => PaymentMethod::from($data['method']),
                'payer_reference' => $data['payer_reference'] ?? null,
                'receipt_path' => isset($data['receipt']) ? PaymentFiles::keepReceipt($data['receipt'], $locked) : null,
                'period_start' => self::date($monday),
                'period_end' => self::date($monday->copy()->addDays(6)),
                'submitted_by_user_id' => $user->id,
                'idempotency_key' => $data['idempotency_key'],
            ]);
            FeaturedPlacement::query()->forceCreate([
                'supplier_id' => $locked->id,
                'slot' => FeaturedPlacement::SLOT,
                'supplier_category_id' => $category->id,
                'location_id' => $town->id,
                'starts_at' => $monday->copy()->utc(),
                'ends_at' => self::end($monday)->utc(),
                'label' => FeaturedLabel::Featured,
                'subscription_payment_id' => $payment->id,
                'created_by_user_id' => $user->id,
            ]);
            $this->audit->record('payment.submitted', $user, $payment, changes: [
                'purpose' => $payment->purpose, 'amount' => $payment->amount, 'category' => $category->slug, 'location' => $town->slug, 'starts_on' => self::date($monday),
            ]);

            return [$payment, true];
        }, 3);
    }

    /** Another week for one that was paid or is being checked, but did not run. Its price and place on the list stay. */
    public function move(Supplier $supplier, FeaturedPlacement $placement, User $user, string $startsOn): FeaturedPlacement
    {
        $monday = $this->monday($startsOn);

        return DB::transaction(function () use ($supplier, $placement, $user, $monday) {
            $locked = $this->lock($supplier, $placement->supplier_category_id);
            $placement = $this->own($locked, $placement);
            if ($placement->weekState() !== 'rebook') {
                throw new ApiException(409, 'WEEK_NOT_MOVABLE', 'This week cannot be changed any more. Reload the page.');
            }
            $this->assertCanShow($locked, $placement->category, $placement->location, bought: true);
            $this->assertFree($locked, $placement->category, $placement->location, $monday);
            $before = self::date($placement->starts_at);
            $paid = $placement->payment->status !== PaymentStatus::Pending;
            $placement->forceFill([
                'starts_at' => $monday->copy()->utc(), 'ends_at' => self::end($monday)->utc(), 'booked_at' => $paid ? now() : null,
                'missed_notified_at' => null, 'refund_requested_at' => null,
            ])->save();
            $placement->payment->forceFill(['period_start' => self::date($monday), 'period_end' => self::date($monday->copy()->addDays(6))])->save();
            $this->audit->record('featured.moved', $user, $placement, changes: ['before' => $before, 'after' => self::date($monday)]);

            return $placement;
        }, 3);
    }

    /** The owner asks for the money back; a super admin records the refund (BR-237). The place stays until then. */
    public function askRefund(Supplier $supplier, FeaturedPlacement $placement, User $user): FeaturedPlacement
    {
        return DB::transaction(function () use ($supplier, $placement, $user) {
            $placement = $this->own($this->lock($supplier), $placement);
            if (! in_array($placement->weekState(), ['rebook', 'booked'], true)) {
                throw new ApiException(409, 'WEEK_NOT_REFUNDABLE', 'A refund can be asked for before the week starts, or when it did not run.');
            }
            if ($placement->refund_requested_at === null) {
                $placement->forceFill(['refund_requested_at' => now()])->save();
                $this->audit->record('featured.refund_requested', $user, $placement);
            }

            return $placement;
        });
    }

    /** Called by SubscriptionService::confirm in its transaction, with the supplier row locked. */
    public function confirmed(SubscriptionPayment $payment, Supplier $locked): void
    {
        $placement = $payment->placement()->lockForUpdate()->firstOrFail();
        $inTime = $placement->starts_at->isFuture();
        // Too late to run in full: the supplier chooses another week or a refund.
        $placement->forceFill($inTime ? ['booked_at' => now()] : ['missed_notified_at' => now()])->save();
        $where = self::describe($placement);
        $inTime
            ? InAppNotice::toSupplier($locked, 'payment_confirmed', 'Your featured week is booked', "{$locked->name} will be shown above the normal results for {$where}, labeled Featured. Your place in the normal results does not change.", 'plan')
            : InAppNotice::toSupplier($locked, 'featured.missed', 'Choose another featured week', "We confirmed your payment after the week had started: {$where}. Choose another week or ask for a refund.", 'plan');
    }

    /** Called by SubscriptionService::refund. A full refund before the start cancels the place. */
    public function refunded(SubscriptionPayment $payment, User $admin, string $reason): bool
    {
        $placement = $payment->placement()->lockForUpdate()->firstOrFail()->setRelation('payment', $payment);
        $cancel = $payment->status === PaymentStatus::Refunded && $placement->weekState() === 'booked';
        $placement->forceFill(['refund_requested_at' => null] + ($cancel ? ['booked_at' => null] : []))->save();
        if ($cancel) {
            $this->audit->record('featured.ended', $admin, $placement, $reason);
        }

        return $cancel;
    }

    /**
     * What to give back now: everything left when the week did not run, or the days lost when it was ended early.
     * A suggestion for the admin, who decides (spec "A booked week is delivered").
     */
    public static function suggestedRefund(FeaturedPlacement $placement): string
    {
        $cents = fn (string $value): int => (int) round(((float) $value) * 100);
        $price = $cents((string) $placement->payment->amount);
        $given = $cents((string) $placement->payment->refunded_amount);
        $lost = in_array($placement->weekState(), ['rebook', 'booked'], true) ? $price
            : (int) round($price * (int) ceil($placement->ends_at->diffInDays($placement->starts_at->copy()->addDays(7))) / 7);

        return number_format(max(0, $lost - $given) / 100, 2, '.', '');
    }

    /** Hourly: a week that started before we checked its payment, and the number of views after a week that ran. Each once. */
    public function notices(?CarbonInterface $now = null): int
    {
        $failures = 0;
        $now ??= now();
        $open = [PaymentStatus::Pending, PaymentStatus::Confirmed, PaymentStatus::PartiallyRefunded];
        $missed = FeaturedPlacement::query()->whereNull('booked_at')->whereNull('missed_notified_at')->where('starts_at', '<=', $now)
            ->whereHas('payment', fn ($q) => $q->whereIn('status', $open));
        $over = FeaturedPlacement::query()->whereNotNull('subscription_payment_id')->whereNotNull('booked_at')->whereNull('reported_at')->where('ends_at', '<=', $now);
        foreach ([[$missed, 'missed_notified_at'], [$over, 'reported_at']] as [$due, $column]) {
            foreach ($due->clone()->pluck('id') as $id) {
                try {
                    DB::transaction(function () use ($due, $id, $column, $now) {
                        $placement = $due->clone()->whereKey($id)->lockForUpdate()->with(['supplier', 'category', 'location'])->first();
                        $placement?->forceFill([$column => $now])->save();
                        if ($placement === null || $placement->supplier->trashed()) {
                            return;
                        }
                        $where = self::describe($placement);
                        $column === 'reported_at'
                            ? InAppNotice::toSupplier($placement->supplier, 'featured.report', 'Your featured week is over', "{$where}. ".self::views($placement), 'plan')
                            : InAppNotice::toSupplier($placement->supplier, 'featured.missed', 'Your featured week could not start', "We have not confirmed your payment yet, so this week did not start: {$where}. Choose another week or ask for a refund.", 'plan');
                    });
                } catch (Throwable $e) {
                    report($e); // the others still get their notice; this one is tried again in an hour
                    $failures++;
                }
            }
        }

        return $failures;
    }

    public static function views(FeaturedPlacement $placement): string
    {
        return $placement->profile_views === 1 ? '1 profile view came from it.' : number_format($placement->profile_views).' profile views came from it.';
    }

    /** @return array<string, mixed> */
    public static function present(FeaturedPlacement $placement): array
    {
        return [
            'id' => $placement->ulid,
            'payment_id' => $placement->payment->ulid,
            'category' => ['name' => $placement->category->name, 'slug' => $placement->category->slug],
            'location' => ['name' => $placement->location->name, 'slug' => $placement->location->slug],
            'starts_on' => self::date($placement->starts_at),
            'ends_on' => self::date($placement->ends_at->copy()->subSecond()),
            'state' => $placement->weekState(),
            'profile_views' => $placement->profile_views,
            // Once the week runs there is nothing left to ask back.
            'refund_requested' => $placement->refund_requested_at !== null && in_array($placement->weekState(), ['rebook', 'booked'], true),
            'payment_pending' => $placement->payment->status === PaymentStatus::Pending,
        ];
    }

    /** @return list<CarbonInterface> the Mondays that can be booked, 00:00 in Manila */
    private static function mondays(): array
    {
        $next = LocalDate::now()->startOfDay()->next(CarbonInterface::MONDAY);

        return array_map(fn (int $week) => $next->copy()->addWeeks($week), range(0, self::AHEAD - 1));
    }

    private function monday(string $date): CarbonInterface
    {
        foreach (self::mondays() as $monday) {
            if (self::date($monday) === $date) {
                return $monday;
            }
        }
        throw ValidationException::withMessages(['starts_on' => 'Choose one of the next '.self::AHEAD.' weeks.']);
    }

    private static function end(CarbonInterface $monday): CarbonInterface
    {
        return $monday->copy()->addWeek();
    }

    private static function date(CarbonInterface $at): string
    {
        return Carbon::instance($at)->setTimezone(LocalDate::TIMEZONE)->toDateString();
    }

    private static function describe(FeaturedPlacement $placement): string
    {
        [$from, $to] = [$placement->starts_at->copy()->timezone(LocalDate::TIMEZONE), $placement->ends_at->copy()->subSecond()->timezone(LocalDate::TIMEZONE)];

        return "{$placement->category->name} in {$placement->location->name}, {$from->format('F j')} to {$to->format('F j, Y')}";
    }

    /** The number a visitor sees for this search. */
    private function listed(SupplierCategory $category, Location $town): int
    {
        return Supplier::query()->publiclyEligible()->matchingDiscovery(['category' => $category->slug, 'location' => $town->slug])->count();
    }

    private function assertCanShow(Supplier $locked, ?SupplierCategory $category, ?Location $town, bool $bought = false): void
    {
        if ($locked->status === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }
        if (! Supplier::query()->whereKey($locked->id)->publiclyEligible()->exists()) {
            throw ValidationException::withMessages(['starts_on' => 'Only a business that is public can have a featured week.']);
        }
        if ($category === null || ! $locked->categories()->whereKey($category->id)->where('supplier_categories.is_active', true)->exists()) {
            throw ValidationException::withMessages(['category' => 'Choose a category of your business.']);
        }
        if ($town === null || ! $this->towns($locked, $bought)->contains('id', $town->id)) {
            throw ValidationException::withMessages(['location' => 'Choose a town your business serves.']);
        }
    }

    private function assertFree(Supplier $locked, SupplierCategory $category, Location $town, CarbonInterface $monday): void
    {
        $free = FeaturedPlacement::MAX - $this->places->mostTaken($category->id, $town->id, $monday, self::end($monday));
        match ($this->refusal($this->ownPlaces($locked, $category, $town), $monday, $free)) {
            'yours' => throw ValidationException::withMessages(['starts_on' => 'You already have a place here in that week.']),
            'limit' => throw ValidationException::withMessages(['starts_on' => 'You can have '.self::MOST.' weeks in any '.self::AHEAD.' in a row here.']),
            'full' => throw new ApiException(409, 'WEEK_TAKEN', 'This week was just taken. Choose another.'),
            null => null,
        };
    }

    /**
     * Places of this owner's businesses for the same search: they count as one business.
     *
     * @return Collection<int, FeaturedPlacement>
     */
    private function ownPlaces(Supplier $supplier, SupplierCategory $category, Location $town): Collection
    {
        $owners = SupplierUser::query()->where('role', SupplierMemberRole::Owner)->where('supplier_id', $supplier->id)->select('user_id');
        $businesses = SupplierUser::query()->where('role', SupplierMemberRole::Owner)->whereIn('user_id', $owners)->pluck('supplier_id')->push($supplier->id);

        return FeaturedPlacement::query()->whereIn('supplier_id', $businesses)->where('supplier_category_id', $category->id)->where('location_id', $town->id)
            ->where('ends_at', '>', LocalDate::now()->subWeeks(self::AHEAD)->utc())->takesPlace()->get();
    }

    /** @param  Collection<int, FeaturedPlacement>  $own */
    private function refusal(Collection $own, CarbonInterface $monday, int $free): ?string
    {
        if ($own->contains(fn (FeaturedPlacement $p) => $p->starts_at < self::end($monday) && $p->ends_at > $monday)) {
            return 'yours';
        }
        $bought = $own->filter(fn (FeaturedPlacement $p) => $p->isWeek());
        for ($back = 0; $back < self::AHEAD; $back++) {
            $from = $monday->copy()->subWeeks($back);
            if ($bought->filter(fn (FeaturedPlacement $p) => $p->starts_at >= $from && $p->starts_at < $from->copy()->addWeeks(self::AHEAD))->count() >= self::MOST) {
                return 'limit';
            }
        }

        return $free <= 0 ? 'full' : null;
    }

    private function own(Supplier $locked, FeaturedPlacement $placement): FeaturedPlacement
    {
        return FeaturedPlacement::query()->whereKey($placement->getKey())->where('supplier_id', $locked->id)->whereNotNull('subscription_payment_id')
            ->with(['payment', 'category', 'location'])->lockForUpdate()->firstOrFail();
    }

    /** Both locks come before any plain read: MySQL would otherwise keep showing the places from before the wait. */
    private function lock(Supplier $supplier, ?int $categoryId = null): Supplier
    {
        $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
        if ($categoryId !== null) {
            SupplierCategory::query()->whereKey($categoryId)->lockForUpdate()->first();
        }

        return $locked;
    }
}
