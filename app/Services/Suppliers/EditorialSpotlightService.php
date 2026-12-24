<?php

namespace App\Services\Suppliers;

use App\Enums\EditorialPickKind;
use App\Models\EditorialPick;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use Carbon\CarbonInterface;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Editorial spotlight (recognition audit R-3): the team picks a supplier for a window. Never sold, never plan-gated,
 * never a change to search order (D-5). Every pick and early end is audited with the admin's reason.
 */
class EditorialSpotlightService
{
    /** A "New supplier spotlight" may only show a business published this many days before the pick starts. */
    public const NEW_SUPPLIER_DAYS = 90;

    public function __construct(private readonly AuditLogger $audit) {}

    public function create(Supplier $supplier, EditorialPickKind $kind, CarbonInterface $starts, CarbonInterface $ends, User $admin, string $reason): EditorialPick
    {
        return DB::transaction(function () use ($supplier, $kind, $starts, $ends, $admin, $reason) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if (! Supplier::query()->whereKey($locked->id)->publiclyEligible()->exists()) {
                throw ValidationException::withMessages(['supplier' => 'Only a published business can be spotlighted.']);
            }
            if ($kind === EditorialPickKind::NewSupplier && ($locked->published_at === null || $locked->published_at->lt($starts->copy()->subDays(self::NEW_SUPPLIER_DAYS)))) {
                throw ValidationException::withMessages(['kind' => 'A new supplier spotlight is for businesses published in the last '.self::NEW_SUPPLIER_DAYS.' days.']);
            }
            $overlapping = EditorialPick::query()->where('starts_at', '<', $ends)->where('ends_at', '>', $starts)->lockForUpdate()->get();
            if ($overlapping->contains('supplier_id', $locked->id)) {
                throw ValidationException::withMessages(['starts_at' => 'This business is already spotlighted at that time.']);
            }
            if ($overlapping->count() >= EditorialPick::MAX) {
                throw ValidationException::withMessages(['starts_at' => 'All '.EditorialPick::MAX.' spotlight places are taken at that time.']);
            }
            $pick = EditorialPick::query()->forceCreate([
                'supplier_id' => $locked->id, 'kind' => $kind, 'starts_at' => $starts, 'ends_at' => $ends, 'created_by_user_id' => $admin->id,
            ]);
            $this->audit->record('spotlight.created', $admin, $pick, reason: $reason, changes: [
                'supplier' => $locked->slug, 'kind' => $kind->value, 'starts_at' => $starts->toIso8601String(), 'ends_at' => $ends->toIso8601String(),
            ]);

            return $pick;
        });
    }

    public function end(EditorialPick $pick, User $admin, string $reason): EditorialPick
    {
        return DB::transaction(function () use ($pick, $admin, $reason) {
            $pick = EditorialPick::query()->whereKey($pick->getKey())->lockForUpdate()->firstOrFail();
            $now = now()->startOfSecond(); // the columns hold whole seconds
            if ($pick->ends_at <= $now) {
                return $pick;
            }
            // Not started yet: the window moves to the past second, so it shows nothing, frees its place and stays valid.
            $pick->forceFill(['starts_at' => $pick->starts_at >= $now ? $now->copy()->subSecond() : $pick->starts_at, 'ends_at' => $now])->save();
            $this->audit->record('spotlight.ended', $admin, $pick, reason: $reason);

            return $pick;
        });
    }

    /** @return Collection<int, EditorialPick> live picks of businesses that are still public, oldest start first */
    public function live(): Collection
    {
        return EditorialPick::query()->liveAt(now())->whereHas('supplier', fn ($q) => $q->publiclyEligible())
            ->orderBy('starts_at')->orderBy('id')->get()->unique('supplier_id')->take(EditorialPick::MAX)->values();
    }
}
