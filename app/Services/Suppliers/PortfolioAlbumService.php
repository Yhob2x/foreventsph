<?php

namespace App\Services\Suppliers;

use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\PortfolioAlbum;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use Closure;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/** Event albums (WP-2.10): every change runs in a transaction under the supplier row lock. */
final class PortfolioAlbumService
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** @param array<string, mixed> $attributes */
    public function create(Supplier $supplier, User $user, array $attributes): PortfolioAlbum
    {
        return $this->locked($supplier, function (Supplier $locked) use ($user, $attributes) {
            $album = new PortfolioAlbum;
            $album->fill($attributes)->forceFill([
                'ulid' => (string) Str::ulid(),
                'supplier_id' => $locked->id,
                'sort_order' => (int) $locked->portfolioAlbums()->max('sort_order') + 1,
            ])->save();
            $this->audit->record('supplier.portfolio.album.created', $user, $album, changes: ['fields' => array_keys($attributes)]);

            return $album;
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @param  string|null|false  $cover  item ulid, null to clear, false to leave unchanged
     */
    public function update(Supplier $supplier, PortfolioAlbum $album, User $user, array $attributes, string|null|false $cover): PortfolioAlbum
    {
        return $this->locked($supplier, function (Supplier $locked) use ($album, $user, $attributes, $cover) {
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
            if ($dirty !== []) {
                $album->save();
                $this->audit->record('supplier.portfolio.album.updated', $user, $album, changes: ['fields' => $dirty]);
            }

            return $album;
        });
    }

    /** Soft delete; the album's items become loose items (the FK only fires on a hard delete). */
    public function delete(Supplier $supplier, PortfolioAlbum $album, User $user): void
    {
        $this->locked($supplier, function (Supplier $locked) use ($album, $user) {
            $album = $locked->portfolioAlbums()->whereKey($album->getKey())->lockForUpdate()->firstOrFail();
            $album->items()->update(['portfolio_album_id' => null]);
            $album->forceFill(['cover_portfolio_item_id' => null])->save();
            $album->delete();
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
                throw ValidationException::withMessages(['albums' => 'Submit the complete ordered list of albums belonging to this business.']);
            }
            foreach ($ids as $index => $ulid) {
                $albums[$ulid]->forceFill(['sort_order' => $index])->save();
            }
            $this->audit->record('supplier.portfolio.album.reordered', $user, $locked, changes: ['count' => count($ids)]);
        });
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
