<?php

namespace App\Services\Suppliers;

use App\Enums\CategoryAttributeScope;
use App\Enums\CategoryAttributeValueType;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\PortfolioAlbum;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use App\Support\Suppliers\OfferingSpecs;
use Closure;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Event albums (WP-2.10): every change runs in a transaction under the supplier row lock. */
final class PortfolioAlbumService
{
    /** Far above any real portfolio. A technical limit against endless rows, not a plan limit. */
    public const MAX_ALBUMS = 500;

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly AlbumCollaboratorService $collaborators,
        private readonly PortfolioService $portfolio,
    ) {}

    /**
     * @param  array<string, mixed>  $attributes
     * @param  list<string>|null  $tags  `attribute-key:option-key`; null for none
     */
    public function create(Supplier $supplier, User $user, array $attributes, ?array $tags = null): PortfolioAlbum
    {
        return $this->locked($supplier, function (Supplier $locked) use ($user, $attributes, $tags) {
            if ($locked->portfolioAlbums()->count() >= self::MAX_ALBUMS) {
                throw ValidationException::withMessages(['title' => 'A business can have up to '.self::MAX_ALBUMS.' albums. Delete one you no longer need first.']);
            }
            $album = new PortfolioAlbum;
            $album->fill($attributes)->forceFill([
                'ulid' => (string) Str::ulid(),
                'supplier_id' => $locked->id,
                'sort_order' => (int) $locked->portfolioAlbums()->max('sort_order') + 1,
            ])->save();
            $fields = array_keys($attributes);
            if ($this->syncTags($locked, $album, $tags ?? [])) {
                $fields[] = 'tags';
            }
            $this->audit->record('supplier.portfolio.album.created', $user, $album, changes: ['fields' => $fields]);

            return $album;
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @param  string|null|false  $cover  item ulid, null to clear, false to leave unchanged
     * @param  list<string>|null  $tags  `attribute-key:option-key`; null to leave unchanged
     */
    public function update(Supplier $supplier, PortfolioAlbum $album, User $user, array $attributes, string|null|false $cover, ?array $tags = null): PortfolioAlbum
    {
        return $this->locked($supplier, function (Supplier $locked) use ($album, $user, $attributes, $cover, $tags) {
            $album = $locked->portfolioAlbums()->whereKey($album->getKey())->lockForUpdate()->firstOrFail();
            $album->fill($attributes);
            if ($cover !== false) {
                $coverId = $cover === null ? null : $album->items()->where('ulid', $cover)->value('id');
                if ($cover !== null && $coverId === null) {
                    throw ValidationException::withMessages(['cover' => 'Choose a cover from this album\'s photos.']);
                }
                $album->forceFill(['cover_portfolio_item_id' => $coverId]);
            }
            $dirty = array_keys($album->getDirty());
            // Linking a service makes the photos catalog item photos, and the layout decides whether pairs count as one.
            $capField = $album->isDirty('supplier_service_id') ? 'service' : ($album->isDirty('layout') ? 'layout' : null);
            $usageBefore = $capField !== null ? $this->portfolio->photoUsage($locked) : null;
            if ($dirty !== []) {
                $album->save();
            }
            if ($usageBefore !== null) {
                $this->portfolio->assertCapsAllow($locked, $usageBefore, $capField);
                $this->portfolio->applyPhotoCap($locked); // slots this frees go to the next photos the plan hid
            }
            // A new category without new tags keeps only the tags that still apply.
            if (($tags !== null || in_array('supplier_category_id', $dirty, true)) && $this->syncTags($locked, $album, $tags)) {
                $dirty[] = 'tags';
            }
            if ($dirty !== []) {
                $this->audit->record('supplier.portfolio.album.updated', $user, $album, changes: ['fields' => $dirty]);
            }
            // Accepted collaborators hear when the event they are credited on changes (WP-2.17).
            if (array_intersect($dirty, AlbumCollaboratorService::NOTIFY_FIELDS) !== []) {
                $this->collaborators->albumUpdated($album, $locked);
            }

            return $album->unsetRelation('tagOptions');
        });
    }

    /** Soft delete; the album's items become loose items (the FK only fires on a hard delete). */
    public function delete(Supplier $supplier, PortfolioAlbum $album, User $user): void
    {
        $this->locked($supplier, function (Supplier $locked) use ($album, $user) {
            $album = $locked->portfolioAlbums()->whereKey($album->getKey())->lockForUpdate()->firstOrFail();
            // Without its album a whole-event package would show before the suppliers in it agreed (BR-380).
            if ($package = $locked->packages()->where('portfolio_album_id', $album->id)->value('name')) {
                throw ValidationException::withMessages(['album' => "The package “{$package}” shows this album. Choose another album in that package, or delete the package, then delete the album."]);
            }
            $album->items()->update(['portfolio_album_id' => null]);
            $album->forceFill(['cover_portfolio_item_id' => null])->save();
            $album->delete();
            $this->portfolio->applyPhotoCap($locked); // photos of a linked album use the portfolio slots again
            $this->audit->record('supplier.portfolio.album.deleted', $user, $album, changes: ['fields' => ['deleted_at']]);
        });
    }

    /** @param list<string> $ids */
    public function reorder(Supplier $supplier, User $user, array $ids): void
    {
        $this->locked($supplier, function (Supplier $locked) use ($user, $ids) {
            $total = $locked->portfolioAlbums()->count();
            $albums = $locked->portfolioAlbums()->whereIn('ulid', $ids)->lockForUpdate()->get()->keyBy('ulid');
            if ($albums->count() !== count($ids) || count($ids) !== $total) {
                throw ValidationException::withMessages(['albums' => 'Your albums changed in another window. The list is updated now, so try again.']);
            }
            foreach ($ids as $index => $ulid) {
                $albums[$ulid]->forceFill(['sort_order' => $index])->save();
            }
            $this->audit->record('supplier.portfolio.album.reordered', $user, $locked, changes: ['count' => count($ids)]);
        });
    }

    /**
     * Album tags (WP-2.13, §5.3): options of active album-scope attributes of the album's category, or of
     * the business's categories when the album has none (primary first; the first matching key wins).
     * `$tags` null keeps the current tags that still apply. Returns whether anything changed.
     *
     * @param  list<string>|null  $tags
     */
    private function syncTags(Supplier $supplier, PortfolioAlbum $album, ?array $tags): bool
    {
        $categoryIds = $album->supplier_category_id !== null ? [(int) $album->supplier_category_id]
            : $supplier->categories()->where('supplier_categories.is_active', true)
                ->orderBy('supplier_category_assignments.sort_order')->pluck('supplier_categories.id')->all();
        $definitions = OfferingSpecs::definitions(CategoryAttributeScope::Album, $categoryIds)
            ->sortBy(fn ($attribute) => array_search((int) $attribute->supplier_category_id, $categoryIds, true))
            ->unique('key')->keyBy('key');

        if ($tags === null) {
            $tags = $album->tagOptions()->with('attribute')->get()
                ->map(fn ($option) => $option->attribute->key.':'.$option->key)
                ->filter(function (string $tag) use ($definitions) {
                    [$key, $value] = explode(':', $tag, 2);

                    return $definitions->get($key)?->options->contains('key', $value) ?? false;
                })->values()->all();
        }

        $sync = [];
        foreach ($tags as $tag) {
            [$key, $value] = array_pad(explode(':', $tag, 2), 2, '');
            $option = $definitions->get($key)?->options->firstWhere('key', $value);
            if ($option === null) {
                throw ValidationException::withMessages(['tags' => 'Choose tags from the list for this album\'s category.']);
            }
            $attribute = $definitions[$key];
            if ($attribute->value_type === CategoryAttributeValueType::Single
                && collect($sync)->contains(fn ($pivot) => $pivot['category_attribute_id'] === $attribute->id)) {
                throw ValidationException::withMessages(['tags' => "{$attribute->label}: choose one option."]);
            }
            $sync[$option->id] = ['category_attribute_id' => $attribute->id];
        }

        $result = $album->tagOptions()->sync($sync);

        return $result['attached'] !== [] || $result['detached'] !== [] || $result['updated'] !== [];
    }

    /**
     * @template T
     *
     * @param  Closure(Supplier): T  $work
     * @return T
     */
    private function locked(Supplier $supplier, Closure $work): mixed
    {
        return DB::transaction(function () use ($supplier, $work) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }

            return $work($locked);
        });
    }
}
