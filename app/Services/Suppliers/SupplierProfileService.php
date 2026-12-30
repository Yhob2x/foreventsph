<?php

namespace App\Services\Suppliers;

use App\Enums\LocationType;
use App\Enums\PaymentStatus;
use App\Enums\SubscriptionStatus;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Exceptions\ApiException;
use App\Models\CategoryAttribute;
use App\Models\EditorialPick;
use App\Models\EventType;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\SubscriptionPayment;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierSlugRedirect;
use App\Models\User;
use App\Services\Billing\FeaturedPlacementService;
use App\Services\Billing\PaymentFiles;
use App\Services\Entitlements\EntitlementService;
use App\Support\Audit\AuditLogger;
use App\Support\Suppliers\SupplierSlug;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\ValidationException;

/**
 * Business-profile changes by supplier members (M09). Every write runs in a transaction,
 * is audited and recomputes the completeness score.
 */
class SupplierProfileService
{
    /** [R] Proposal: enough for a sole proprietor with a few brands, small enough to slow abuse. */
    public const MAX_BUSINESSES_PER_USER = 5;

    /** [R] Proposal: categories per business, so a profile stays focused and ranking fair. */
    public const MAX_CATEGORIES = 5;

    /** BR-030: only the owner changes these. */
    public const OWNER_FIELDS = ['name', 'public_email', 'public_phone', 'facebook_url', 'instagram_url', 'tiktok_url', 'website_url'];

    public const MAX_EVENT_TYPES = 20;

    /** Service areas may be a whole province (BR-041) or a city/municipality. */
    private const SERVICE_AREA_TYPES = [LocationType::Province, LocationType::City, LocationType::Municipality];

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly EntitlementService $entitlements,
        private readonly ProfileCompleteness $completeness,
        private readonly PortfolioService $portfolio,
        private readonly FeaturedPlacementService $featured,
        private readonly EditorialSpotlightService $spotlight,
        private readonly SupplierVerificationService $verifications,
    ) {}

    /**
     * @param  array<string, mixed>  $data  validated profile fields
     */
    public function create(User $user, array $data): Supplier
    {
        if (! $user->hasVerifiedEmail()) {
            throw ApiException::emailNotVerified();
        }

        return SupplierSlug::retry(fn (bool $again) => DB::transaction(function () use ($user, $data, $again) {
            // Lock the user's row so two parallel requests cannot both pass the limit check.
            User::query()->whereKey($user->getKey())->lockForUpdate()->first();
            if ($user->suppliers()->count() >= self::MAX_BUSINESSES_PER_USER) {
                throw ApiException::businessLimitReached(self::MAX_BUSINESSES_PER_USER);
            }

            $supplier = new Supplier;
            $supplier->fill($data);
            $supplier->forceFill([
                'slug' => $data['slug'] ?? SupplierSlug::generate($data['name'], $again),
                'status' => SupplierStatus::Draft,
                'verification_status' => VerificationStatus::NotSubmitted,
                'created_by_user_id' => $user->id,
            ])->save();

            $supplier->members()->attach($user->id, [
                'role' => SupplierMemberRole::Owner->value,
                'accepted_at' => now(),
            ]);

            $this->audit->record('supplier.created', $user, $supplier, changes: ['fields' => array_keys($data)]);
            $this->completeness->refresh($supplier);

            // Read again: columns left to their database default (show_address) are null on the new model.
            return $supplier->refresh();
        }));
    }

    /**
     * @param  array<string, mixed>  $data  validated profile fields
     */
    public function update(Supplier $supplier, User $user, array $data): Supplier
    {
        return DB::transaction(function () use ($supplier, $user, $data) {
            // Locked and read again: an admin may be verifying or suspending this business right now.
            $supplier = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            $this->assertEditable($supplier);
            $verifiedAs = $supplier->only(['name', 'facebook_url']);
            $oldSlug = $supplier->slug;
            $newSlug = $data['slug'] ?? $oldSlug;
            unset($data['slug']);

            $supplier->fill($data);

            // Only a real change counts: an editor's form may send these fields back as they are.
            if ($newSlug !== $oldSlug || $supplier->isDirty(self::OWNER_FIELDS)) {
                $allowed = Gate::forUser($user)->inspect('updateIdentity', $supplier);
                if ($allowed->denied()) {
                    throw ApiException::ownerOnly((string) $allowed->message());
                }
            }

            if ($newSlug !== $oldSlug) {
                // Returning to an earlier slug removes its redirect; the slug being left gets one (BR-007).
                SupplierSlugRedirect::query()->where('old_slug', $newSlug)->where('supplier_id', $supplier->id)->delete();
                $supplier->forceFill(['slug' => $newSlug]);
                $redirect = new SupplierSlugRedirect;
                $redirect->forceFill(['old_slug' => $oldSlug, 'supplier_id' => $supplier->id])->save();
            }

            $changed = array_keys($supplier->getDirty());
            $supplier->save();

            if ($changed !== []) {
                // Field names only: contact details are personal data and stay out of the audit log.
                $this->audit->record('supplier.updated', $user, $supplier, changes: [
                    'fields' => $changed,
                    'slug' => $newSlug !== $oldSlug ? ['before' => $oldSlug, 'after' => $newSlug] : null,
                ]);
                // Only a real change counts as activity: an empty save must not refresh last_activity_at.
                if (in_array('base_location_id', $changed, true)) {
                    $supplier->applyServiceAreaCap($this->entitlements->limit($supplier, 'service_areas.max')); // the base town stays first
                }
                $this->completeness->refresh($supplier);
                $this->verifications->recheckAfterEdit($supplier, $user, $verifiedAs);
            }

            return $supplier;
        });
    }

    /**
     * Replaces the categories; the first slug becomes the primary category.
     *
     * @param  list<string>  $slugs
     */
    public function replaceCategories(Supplier $supplier, User $user, array $slugs): Supplier
    {
        $this->assertEditable($supplier);

        if ($slugs === []) {
            $this->fail('categories', 'Choose at least one category.');
        }
        if (count($slugs) > self::MAX_CATEGORIES) {
            $this->fail('categories', 'Choose up to '.self::MAX_CATEGORIES.' categories.');
        }

        $ids = SupplierCategory::query()->where('is_active', true)->whereIn('slug', $slugs)->pluck('id', 'slug');
        if ($ids->count() !== count($slugs)) {
            $this->fail('categories', 'Choose categories from the list.');
        }

        // A category an admin closed is not offered in the form, so leaving it out is not a removal: keep it and its details.
        $current = $supplier->categories()->get();
        $closedIds = $current->where('is_active', false)->pluck('id')->all();
        $removedIds = array_diff($current->pluck('id')->all(), $ids->values()->all(), $closedIds);
        if ($removedIds !== [] && (
            $supplier->services()->whereIn('supplier_category_id', $removedIds)->exists()
            || $supplier->packages()->whereIn('supplier_category_id', $removedIds)->exists()
        )) {
            $this->fail('categories', 'Reassign or remove services and packages using a category before removing it from this business.');
        }

        $sync = [];
        foreach ($slugs as $position => $slug) {
            $sync[$ids[$slug]] = ['is_primary' => $position === 0, 'sort_order' => $position];
        }
        foreach ($closedIds as $id) {
            $sync[$id] = ['is_primary' => false, 'sort_order' => count($sync)];
        }

        return $this->replace($supplier, $user, 'categories', function () use ($supplier, $sync, $removedIds) {
            // Same transaction (WP-2.12, §5.2): a removed category takes its declared details with it.
            Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->first();
            $saved = $supplier->categories()->get()->mapWithKeys(fn (SupplierCategory $c) => [
                $c->id => ['is_primary' => (bool) $c->pivot->is_primary, 'sort_order' => (int) $c->pivot->sort_order],
            ])->all();
            if ($saved == $sync) {
                return false;
            }
            if ($removedIds !== []) {
                $supplier->attributeValues()->whereIn('category_attribute_id',
                    CategoryAttribute::query()->whereIn('supplier_category_id', $removedIds)->select('id'))->delete();
            }
            $supplier->categories()->sync($sync);

            return true;
        }, $slugs);
    }

    /**
     * Replaces the service areas, limited by the plan's `service_areas.max` (BR-045).
     *
     * @param  list<string>  $slugs
     */
    public function replaceServiceAreas(Supplier $supplier, User $user, array $slugs): Supplier
    {
        $this->assertEditable($supplier);

        if ($slugs === []) {
            $this->fail('service_areas', 'Choose at least one place you serve.');
        }

        $ids = Location::query()->active()
            ->whereIn('type', array_map(fn (LocationType $t) => $t->value, self::SERVICE_AREA_TYPES))
            ->whereIn('slug', $slugs)
            ->pluck('id');
        if ($ids->count() !== count($slugs)) {
            $this->fail('service_areas', 'Choose places from the list.');
        }

        return DB::transaction(function () use ($supplier, $user, $slugs, $ids) {
            // Row lock: the limit check and the write happen as one step.
            Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->first();

            // After a downgrade the saved areas over the limit stay, hidden (BR-062); only adding new ones is refused.
            $max = $this->entitlements->limit($supplier, 'service_areas.max');
            if ($max !== null && count($slugs) > $max && $ids->diff($supplier->allServiceAreas()->pluck('locations.id'))->isNotEmpty()) {
                $this->fail('service_areas', "Your current plan allows up to {$max} service areas.");
            }

            // A town an admin closed is not offered in the form, so leaving it out is not a removal (BR-042).
            $closed = $supplier->allServiceAreas()->where('locations.is_active', false)->pluck('locations.id');

            return $this->replace($supplier, $user, 'service_areas', function () use ($supplier, $ids, $closed, $max) {
                $changed = array_filter($supplier->allServiceAreas()->sync($ids->merge($closed)->all())) !== [];
                $supplier->applyServiceAreaCap($max); // removing one can bring a hidden one back

                return $changed;
            }, $slugs);
        });
    }

    /**
     * @param  list<string>  $slugs
     */
    public function replaceEventTypes(Supplier $supplier, User $user, array $slugs): Supplier
    {
        $this->assertEditable($supplier);

        if (count($slugs) > self::MAX_EVENT_TYPES) {
            $this->fail('event_types', 'Choose up to '.self::MAX_EVENT_TYPES.' event types.');
        }

        $ids = EventType::query()->where('is_active', true)->whereIn('slug', $slugs)->pluck('id');
        if ($ids->count() !== count($slugs)) {
            $this->fail('event_types', 'Choose event types from the list.');
        }

        // Kept for the same reason as closed categories and towns (BR-042).
        $closed = $supplier->eventTypes()->where('event_types.is_active', false)->pluck('event_types.id');

        return $this->replace($supplier, $user, 'event_types', fn () => array_filter($supplier->eventTypes()->sync($ids->merge($closed)->all())) !== [], $slugs);
    }

    public function delete(Supplier $supplier, User $user): void
    {
        DB::transaction(function () use ($supplier, $user) {
            // Locked first, so an image job that is finishing now is either done and seen here, or sees the deletion.
            $supplier = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            $this->audit->record('supplier.deleted', $user, $supplier, changes: ['slug' => $supplier->slug, 'status' => $supplier->status->value]);
            // Saved photo links stop working too, as when one photo is deleted.
            $this->portfolio->makeAllFilesPrivate($supplier);
            // A deleted business has no plan and no payment waiting (WP-4.2); the payment history stays.
            $supplier->subscriptions()->current()->update(['status' => SubscriptionStatus::Expired, 'expired_at' => now()]);
            $supplier->subscriptions()->where('status', SubscriptionStatus::PendingPayment)->update(['status' => SubscriptionStatus::Cancelled, 'cancelled_at' => now()]);
            SubscriptionPayment::query()->where('supplier_id', $supplier->id)->where('status', PaymentStatus::Pending)->get()->each(function (SubscriptionPayment $payment): void {
                PaymentFiles::deleteReceipt($payment);
                $payment->forceFill(['status' => PaymentStatus::Void, 'receipt_path' => null])->save();
            });
            // Its featured places and spotlight picks end too, so they do not block a place for others.
            FeaturedPlacement::query()->where('supplier_id', $supplier->id)->where('ends_at', '>', now())
                ->where(fn ($q) => $q->whereNull('subscription_payment_id')->orWhereNotNull('booked_at'))->get()
                ->each(fn (FeaturedPlacement $placement) => $this->featured->end($placement, $user, 'The business was deleted.', tell: false));
            EditorialPick::query()->where('supplier_id', $supplier->id)->where('ends_at', '>', now())->get()
                ->each(fn (EditorialPick $pick) => $this->spotlight->end($pick, $user, 'The business was deleted.'));
            $supplier->delete();
        });
    }

    /**
     * Saving the same list again is not activity: no audit entry and no fresh last_activity_at.
     *
     * @param  callable(): bool  $sync  true when something changed
     * @param  list<string>  $slugs
     */
    private function replace(Supplier $supplier, User $user, string $what, callable $sync, array $slugs): Supplier
    {
        return DB::transaction(function () use ($supplier, $user, $what, $sync, $slugs) {
            if (! $sync()) {
                return $supplier;
            }
            $supplier->touch();
            $this->audit->record("supplier.{$what}_replaced", $user, $supplier, changes: ['after' => $slugs]);
            $this->completeness->refresh($supplier);

            return $supplier;
        });
    }

    private function assertEditable(Supplier $supplier): void
    {
        if ($supplier->status === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }
    }

    private function fail(string $field, string $message): never
    {
        throw ValidationException::withMessages([$field => $message]);
    }
}
