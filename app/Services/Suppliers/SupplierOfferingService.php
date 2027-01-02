<?php

namespace App\Services\Suppliers;

use App\Enums\CategoryAttributeScope;
use App\Enums\CollaboratorStatus;
use App\Enums\ModerationActionType;
use App\Enums\PackagePriceType;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\EventType;
use App\Models\PortfolioAlbumCollaborator;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierPackage;
use App\Models\SupplierService;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Moderation\ModerationActionService;
use App\Support\Audit\AuditLogger;
use App\Support\Suppliers\OfferingSpecs;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/** Transactional service/package management for one supplier business (M10). */
final class SupplierOfferingService
{
    /** Far above any real menu. A technical limit against endless rows, not a plan limit. */
    public const MAX_OFFERINGS = 200;

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly ProfileCompleteness $completeness,
        private readonly PortfolioService $portfolio,
        private readonly ModerationActionService $decisions,
    ) {}

    /**
     * An admin takes one package or service offline, or puts it back (WP-9.33). Only a shown one can be removed, so
     * putting it back never shows what its owner had hidden. While removed, the owner may edit it but not show it.
     */
    public function setRemoved(SupplierPackage|SupplierService $item, User $admin, bool $removed, string $reason): SupplierPackage|SupplierService
    {
        return DB::transaction(function () use ($item, $admin, $removed, $reason) {
            $supplier = Supplier::query()->whereKey($item->supplier_id)->lockForUpdate()->firstOrFail();
            $locked = $item->newQuery()->whereKey($item->getKey())->lockForUpdate()->firstOrFail();
            if ($removed ? ! $locked->is_active : $locked->removed_at === null) {
                throw new ApiException(409, 'OFFERING_UNCHANGED', 'This changed in the meantime. Reload the page.');
            }
            $locked->forceFill(['removed_at' => $removed ? now() : null, 'is_active' => ! $removed])->save();
            [$kind, $column] = $locked instanceof SupplierPackage ? ['package', 'supplier_package_id'] : ['service', 'supplier_service_id'];
            $about = ['supplier_id' => $supplier->id, $column => $locked->id];
            $this->audit->record("supplier.{$kind}.".($removed ? 'removed' : 'restored'), $admin, $locked, reason: $reason, changes: ['supplier_id' => $supplier->id]);
            if ($removed) {
                $this->decisions->record(ModerationActionType::OfferingRemoved, $about, $admin, $reason);
                InAppNotice::toSupplier($supplier, 'offering.removed', "A {$kind} was taken offline", "An admin took the {$kind} “{$locked->name}” of {$supplier->name} offline. The reason is on your dashboard.", '');
            } else {
                $this->decisions->lift([ModerationActionType::OfferingRemoved], $about);
                InAppNotice::toSupplier($supplier, 'offering.restored', "A {$kind} is back online", "Customers can see the {$kind} “{$locked->name}” of {$supplier->name} again.", 'services-packages');
            }
            $this->refreshMinimumPackagePrice($supplier);
            $this->refreshCompleteness($supplier);

            return $locked;
        });
    }

    /** @param array<string, mixed> $data */
    public function createService(Supplier $supplier, User $user, array $data): SupplierService
    {
        return DB::transaction(function () use ($supplier, $user, $data) {
            $this->lockAndAssertEditable($supplier);
            if ($supplier->services()->count() >= self::MAX_OFFERINGS) {
                throw ValidationException::withMessages(['name' => 'A business can have up to '.self::MAX_OFFERINGS.' services. Delete one you no longer offer first.']);
            }
            $category = $this->assignedCategory($supplier, $data['category']);

            $service = new SupplierService;
            $service->fill([
                'supplier_category_id' => $category->id,
                'name' => $data['name'],
                'description' => $data['description'] ?? null,
                'price_from' => $data['price_from'] ?? null,
                'price_to' => $data['price_to'] ?? null,
                'price_unit' => $data['price_unit'] ?? null,
                'specs' => OfferingSpecs::normalize(CategoryAttributeScope::Service, $category->id, $data['specs'] ?? null),
                'is_active' => $data['is_active'] ?? true,
                'sort_order' => self::lastPlace($supplier->services()),
            ]);
            $service->supplier()->associate($supplier);
            $service->save();

            $this->audit->record('supplier.service.created', $user, $service, changes: [
                'fields' => ['category', 'name', 'description', 'price_from', 'price_to', 'price_unit', 'specs', 'is_active'],
            ]);
            $this->refreshCompleteness($supplier);

            return $service->load('category');
        });
    }

    /** @param array<string, mixed> $data */
    public function updateService(Supplier $supplier, SupplierService $service, User $user, array $data): SupplierService
    {
        return DB::transaction(function () use ($supplier, $service, $user, $data) {
            $this->lockAndAssertEditable($supplier);
            $service = $supplier->services()->whereKey($service->getKey())->lockForUpdate()->firstOrFail();
            $this->assertMayShow($service, $data);

            if (array_key_exists('category', $data)) {
                $newCategoryId = $this->assignedCategory($supplier, $data['category'], $service->supplier_category_id)->id;
                if ($newCategoryId !== $service->supplier_category_id
                    && $supplier->packages()->where('supplier_service_id', $service->id)->exists()) {
                    throw ValidationException::withMessages(['category' => 'Unlink or update packages using this service before changing its category.']);
                }
                $data['supplier_category_id'] = $newCategoryId;
                unset($data['category']);
            }
            $data = $this->withSpecs(CategoryAttributeScope::Service, $data, $service->supplier_category_id);

            $service->fill($data);
            $changed = array_keys($service->getDirty());
            if ($changed !== []) {
                $service->save();
                $this->audit->record('supplier.service.updated', $user, $service, changes: ['fields' => $changed]);
                $this->refreshCompleteness($supplier);
            }

            return $service->load('category');
        });
    }

    public function deleteService(Supplier $supplier, SupplierService $service, User $user): void
    {
        DB::transaction(function () use ($supplier, $service, $user) {
            $this->lockAndAssertEditable($supplier);
            $service = $supplier->services()->whereKey($service->getKey())->lockForUpdate()->firstOrFail();
            if ($supplier->packages()->where('supplier_service_id', $service->id)->exists()) {
                throw ValidationException::withMessages(['service' => 'Unlink or remove packages using this service before deleting it.']);
            }
            $this->audit->record('supplier.service.deleted', $user, $service, changes: ['fields' => ['deleted_at']]);
            $service->delete();
            $this->portfolio->applyPhotoCap($supplier); // photos of its albums use the portfolio slots again
            $this->refreshCompleteness($supplier);
        });
    }

    /** @param array<string, mixed> $data */
    public function createPackage(Supplier $supplier, User $user, array $data): SupplierPackage
    {
        return DB::transaction(function () use ($supplier, $user, $data) {
            $this->lockAndAssertEditable($supplier);
            if ($supplier->packages()->count() >= self::MAX_OFFERINGS) {
                throw ValidationException::withMessages(['name' => 'A business can have up to '.self::MAX_OFFERINGS.' packages. Delete one you no longer offer first.']);
            }
            [$categoryId, $serviceId] = $this->resolvePackageLinks($supplier, $data);

            $package = new SupplierPackage;
            $package->fill($this->fullEvent($supplier, $data) + [
                'supplier_category_id' => $categoryId,
                'supplier_service_id' => $serviceId,
                'name' => $data['name'],
                'description' => $data['description'] ?? null,
                'price_type' => $data['price_type'],
                'price_from' => $data['price_from'] ?? null,
                'price_to' => $data['price_to'] ?? null,
                'price_unit' => $data['price_unit'] ?? null,
                'min_guests' => $data['min_guests'] ?? null,
                'max_guests' => $data['max_guests'] ?? null,
                'inclusions' => $data['inclusions'] ?? [],
                'details' => $data['details'] ?? null,
                'specs' => OfferingSpecs::normalize(CategoryAttributeScope::Package, $categoryId, $data['specs'] ?? null),
                'is_active' => $data['is_active'] ?? true,
                'sort_order' => self::lastPlace($supplier->packages()),
            ]);
            $package->supplier()->associate($supplier);
            $package->save();
            $this->tellCredited($supplier, $package);

            $this->refreshMinimumPackagePrice($supplier);
            $this->audit->record('supplier.package.created', $user, $package, changes: [
                'fields' => ['category', 'service', 'name', 'description', 'price_type', 'price_from', 'price_to', 'price_unit', 'min_guests', 'max_guests', 'inclusions', 'details', 'specs', 'is_active'],
            ]);
            $this->refreshCompleteness($supplier);

            return $package->load(['category', 'service']);
        });
    }

    /** @param array<string, mixed> $data */
    public function updatePackage(Supplier $supplier, SupplierPackage $package, User $user, array $data): SupplierPackage
    {
        return DB::transaction(function () use ($supplier, $package, $user, $data) {
            $this->lockAndAssertEditable($supplier);
            $package = $supplier->packages()->whereKey($package->getKey())->lockForUpdate()->firstOrFail();
            $this->assertMayShow($package, $data);

            $linksChanged = array_key_exists('category', $data) || array_key_exists('service', $data);
            if ($linksChanged) {
                $categorySlug = array_key_exists('category', $data)
                    ? $data['category']
                    : (array_key_exists('service', $data) ? null : $package->category?->slug);
                $serviceUlid = array_key_exists('service', $data) ? $data['service'] : $package->service?->ulid;
                [$categoryId, $serviceId] = $this->resolvePackageLinks($supplier, [
                    'category' => $categorySlug,
                    'service' => $serviceUlid,
                ], $package->supplier_service_id, $package->supplier_category_id);
                $data['supplier_category_id'] = $categoryId;
                $data['supplier_service_id'] = $serviceId;
                unset($data['category'], $data['service']);
            }
            $data = $this->withSpecs(CategoryAttributeScope::Package, $data, $package->supplier_category_id);

            if (array_key_exists('full_event', $data)) {
                $data = $this->fullEvent($supplier, $data, $package) + $data;
            }
            unset($data['full_event'], $data['album']);

            $package->fill($data);
            $changed = array_keys($package->getDirty());
            if ($changed !== []) {
                $package->save();
                if ($package->wasChanged('portfolio_album_id')) {
                    $this->tellCredited($supplier, $package);
                }
                $this->refreshMinimumPackagePrice($supplier);
                $this->audit->record('supplier.package.updated', $user, $package, changes: ['fields' => $changed]);
                $this->refreshCompleteness($supplier);
            }

            return $package->load(['category', 'service']);
        });
    }

    public function deletePackage(Supplier $supplier, SupplierPackage $package, User $user): void
    {
        DB::transaction(function () use ($supplier, $package, $user) {
            $this->lockAndAssertEditable($supplier);
            $package = $supplier->packages()->whereKey($package->getKey())->lockForUpdate()->firstOrFail();
            $this->audit->record('supplier.package.deleted', $user, $package, changes: ['fields' => ['deleted_at']]);
            $package->delete();
            $this->refreshMinimumPackagePrice($supplier);
            $this->refreshCompleteness($supplier);
        });
    }

    /**
     * Specs follow the row's (possibly new) category (§5.4): sent specs are validated against it; a
     * category change without specs clears them, since the old category's details no longer apply.
     *
     * @param  array<string, mixed>  $data
     * @return array<string, mixed>
     */
    private function withSpecs(CategoryAttributeScope $scope, array $data, ?int $currentCategoryId): array
    {
        $categoryId = array_key_exists('supplier_category_id', $data) ? $data['supplier_category_id'] : $currentCategoryId;
        if (array_key_exists('specs', $data)) {
            $data['specs'] = OfferingSpecs::normalize($scope, $categoryId, $data['specs']);
        } elseif ($categoryId != $currentCategoryId) {
            $data['specs'] = null;
        }

        return $data;
    }

    /** @param  array<string, mixed>  $data */
    private function assertMayShow(SupplierPackage|SupplierService $item, array $data): void
    {
        if ($item->removed_at !== null && ($data['is_active'] ?? false)) {
            throw ValidationException::withMessages(['is_active' => 'foreventsPh took this offline. Read the reason on your dashboard and ask for a review there.']);
        }
    }

    /**
     * The supplier's own order (WP-9.57); customers see the same one.
     *
     * @param  'services'|'packages'  $kind
     * @param  list<string>  $ids  every ULID, in the new order
     */
    public function reorder(Supplier $supplier, User $user, string $kind, array $ids): void
    {
        DB::transaction(function () use ($supplier, $user, $kind, $ids) {
            $locked = $this->lockAndAssertEditable($supplier);
            $items = $locked->{$kind}()->get()->toBase()->keyBy('ulid');
            if (count($ids) !== $items->count() || $items->except($ids)->isNotEmpty()) {
                throw ValidationException::withMessages([$kind => 'Your list changed in another window. It is updated now, so try again.']);
            }
            foreach ($ids as $index => $ulid) {
                $items[$ulid]->forceFill(['sort_order' => $index])->save();
            }
            $this->audit->record($kind === 'services' ? 'supplier.service.reordered' : 'supplier.package.reordered', $user, $locked, changes: ['count' => count($ids)]);
        });
    }

    /** After the others once the supplier chose an order; before that everything is 0 and sorts by name. */
    private static function lastPlace(HasMany $items): int
    {
        $last = (int) $items->max('sort_order');

        return $last === 0 ? 0 : $last + 1;
    }

    private function lockAndAssertEditable(Supplier $supplier): Supplier
    {
        $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
        if ($locked->status === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }

        return $locked;
    }

    /** An item may keep the category it has after an admin closes it; only a new choice needs an active one. */
    private function assignedCategory(Supplier $supplier, string $slug, ?int $currentId = null): SupplierCategory
    {
        $category = $supplier->categories()
            ->where('supplier_categories.slug', $slug)
            ->where(fn ($q) => $q->where('supplier_categories.is_active', true)->orWhere('supplier_categories.id', $currentId))
            ->first();

        if ($category === null) {
            throw ValidationException::withMessages(['category' => 'Choose an active category assigned to this business.']);
        }

        return $category;
    }

    /**
     * A service deactivated after it was linked may stay linked; only a new link needs an active one.
     *
     * @param  array<string, mixed>  $data
     * @return array{int|null, int|null}
     */
    private function resolvePackageLinks(Supplier $supplier, array $data, ?int $linkedServiceId = null, ?int $currentCategoryId = null): array
    {
        $category = filled($data['category'] ?? null) ? $this->assignedCategory($supplier, $data['category'], $currentCategoryId) : null;
        $service = null;

        if (filled($data['service'] ?? null)) {
            $service = $supplier->services()->where('ulid', $data['service'])->first();
            if ($service === null) {
                throw ValidationException::withMessages(['service' => 'Choose a service belonging to this business.']);
            }
            if (! $service->is_active && $service->id !== $linkedServiceId) {
                throw ValidationException::withMessages(['service' => 'Choose an active service.']);
            }
            if ($category !== null && $category->id !== $service->supplier_category_id) {
                throw ValidationException::withMessages(['category' => 'The package category must match its linked service.']);
            }
            $category ??= $service->category;
        }

        return [$category?->id, $service?->id];
    }

    /**
     * The columns of a full event package (WP-8.2). An event type or album it already has may stay after it was closed.
     *
     * @param  array<string, mixed>  $data
     * @return array{full_event_type_id: ?int, portfolio_album_id: ?int}
     */
    private function fullEvent(Supplier $supplier, array $data, ?SupplierPackage $current = null): array
    {
        if (blank($data['full_event'] ?? null)) {
            return ['full_event_type_id' => null, 'portfolio_album_id' => null];
        }
        $event = EventType::query()->where('slug', $data['full_event'])
            ->where(fn ($q) => $q->where('is_active', true)->orWhere('id', $current?->full_event_type_id))->value('id')
            ?? throw ValidationException::withMessages(['full_event' => 'Choose an available event type.']);
        $album = $supplier->portfolioAlbums()->where('ulid', $data['album'])->value('id')
            ?? throw ValidationException::withMessages(['album' => 'Choose an album of this business.']);

        return ['full_event_type_id' => $event, 'portfolio_album_id' => $album];
    }

    /** Their credit now shows next to something for sale, so they must know and can leave it. */
    private function tellCredited(Supplier $supplier, SupplierPackage $package): void
    {
        $package->unsetRelation('album');
        $package->album?->collaborators()->whereIn('status', [CollaboratorStatus::Accepted, CollaboratorStatus::Pending])->with('supplier')->get()
            ->each(fn (PortfolioAlbumCollaborator $credit) => $credit->status === CollaboratorStatus::Pending
                ? InAppNotice::toSupplier($credit->supplier, 'collaboration.in_full_package', 'You are asked to join a full package',
                    "{$supplier->name} wants to show you in the package “{$package->name}”, with “{$package->album->title}”. Accept or decline the credit. Customers do not see the package before you answer.", 'portfolio')
                : InAppNotice::toSupplier($credit->supplier, 'collaboration.in_full_package', 'Your credit shows in a full package',
                    "{$supplier->name} uses “{$package->album->title}”, which credits you, in the package “{$package->name}”. You can leave the credit if you do not want this.", 'portfolio'));
    }

    private function refreshMinimumPackagePrice(Supplier $supplier): void
    {
        $minimum = $supplier->packages()
            ->where('is_active', true)
            ->where('price_type', '!=', PackagePriceType::OnRequest->value)
            ->whereNotNull('price_from')
            ->min('price_from');

        Supplier::query()->whereKey($supplier->getKey())->update(['min_package_price' => $minimum]);
    }

    private function refreshCompleteness(Supplier $supplier): void
    {
        $this->completeness->refresh($supplier->refresh());
    }
}
