<?php

namespace App\Services\Suppliers;

use App\Enums\MediaCollection;
use App\Enums\MediaProcessingStatus;
use App\Enums\MediaVisibility;
use App\Enums\ModerationStatus;
use App\Enums\PortfolioItemType;
use App\Enums\PortfolioItemVisibility;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Jobs\ProcessPortfolioImage;
use App\Models\MediaAsset;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\User;
use App\Services\Entitlements\EntitlementService;
use App\Support\Audit\AuditLogger;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class PortfolioService
{
    public function __construct(
        private readonly EntitlementService $entitlements,
        private readonly AuditLogger $audit,
        private readonly ProfileCompleteness $completeness,
    ) {}

    public function upload(Supplier $supplier, User $user, UploadedFile $file, ?string $caption, ?string $altText): PortfolioItem
    {
        return DB::transaction(function () use ($supplier, $user, $file, $caption, $altText) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }

            $this->assertUnderPhotoCap($locked, 'image', 'Your plan allows {limit} photos.');
            $this->assertUnderStorageCap($locked, 'image');

            $asset = $this->storeOriginal($locked, $user, $file, MediaCollection::Portfolio);

            $item = new PortfolioItem;
            $item->forceFill([
                'ulid' => (string) Str::ulid(),
                'supplier_id' => $locked->id,
                'media_asset_id' => $asset->id,
                'item_type' => PortfolioItemType::Image,
                'caption' => $caption,
                'alt_text' => $altText,
                'visibility' => PortfolioItemVisibility::Visible,
                'moderation_status' => 'approved',
                'rights_attested_at' => now(),
                'sort_order' => (int) $locked->portfolioItems()->max('sort_order') + 1,
            ])->save();

            ProcessPortfolioImage::dispatch($asset->id)->afterCommit();
            $this->audit->record('supplier.portfolio.uploaded', $user, $item, changes: [
                'fields' => ['image', 'caption', 'alt_text', 'rights_attested'],
            ]);
            $this->completeness->refresh($locked);

            return $item->load('mediaAsset');
        });
    }

    /**
     * An allowlisted video link (BR-068, WP-2.10): no media asset, and it uses a slot of the same
     * portfolio cap as photos (owner decision CAT-3), checked under the supplier lock.
     */
    public function addVideo(Supplier $supplier, User $user, string $url, ?string $caption): PortfolioItem
    {
        return DB::transaction(function () use ($supplier, $user, $url, $caption) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }

            $this->assertUnderPhotoCap($locked, 'url', 'Your plan allows {limit} portfolio items, and videos count too.');
            $this->assertUnderStorageCap($locked, 'url');

            $item = new PortfolioItem;
            $item->forceFill([
                'ulid' => (string) Str::ulid(),
                'supplier_id' => $locked->id,
                'item_type' => PortfolioItemType::VideoLink,
                'external_video_url' => $url,
                'caption' => $caption,
                'visibility' => PortfolioItemVisibility::Visible,
                'moderation_status' => 'approved',
                'rights_attested_at' => now(),
                'sort_order' => (int) $locked->portfolioItems()->max('sort_order') + 1,
            ])->save();

            $this->audit->record('supplier.portfolio.video_added', $user, $item, changes: [
                'fields' => ['external_video_url', 'caption', 'rights_attested'],
            ]);
            $this->completeness->refresh($locked);

            return $item;
        });
    }

    /** Replaces the logo or cover; the previous image's files are removed after commit. */
    public function replaceBusinessImage(Supplier $supplier, User $user, UploadedFile $file, MediaCollection $collection): Supplier
    {
        $column = match ($collection) {
            MediaCollection::Logo => 'logo_media_asset_id',
            MediaCollection::Cover => 'cover_media_asset_id',
            default => throw new \InvalidArgumentException('Only logo and cover images can be replaced.'),
        };

        return DB::transaction(function () use ($supplier, $user, $file, $collection, $column) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }

            $previous = $locked->{$column} ? MediaAsset::query()->find($locked->{$column}) : null;
            $asset = $this->storeOriginal($locked, $user, $file, $collection);
            $locked->forceFill([$column => $asset->id])->save();

            ProcessPortfolioImage::dispatch($asset->id)->afterCommit();
            $this->audit->record("supplier.{$collection->value}.replaced", $user, $locked, changes: ['fields' => [$column]]);
            if ($previous !== null) {
                $previous->delete();
                $this->deleteFilesAfterCommit($previous);
            }

            return $locked;
        });
    }

    /** @param array<string, mixed> $changes */
    public function update(Supplier $supplier, PortfolioItem $item, User $user, array $changes): PortfolioItem
    {
        return DB::transaction(function () use ($supplier, $item, $user, $changes) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }
            $item = $locked->portfolioItems()->whereKey($item->getKey())->lockForUpdate()->firstOrFail();

            if ($item->visibility === PortfolioItemVisibility::HiddenByPlan && array_key_exists('visibility', $changes)) {
                throw ValidationException::withMessages([
                    'visibility' => 'This photo is hidden by your current plan and cannot be made visible manually.',
                ]);
            }

            // Showing a photo the supplier hid uses a cap slot again: check it under the same lock.
            if ($item->visibility === PortfolioItemVisibility::Hidden && ($changes['visibility'] ?? null) === PortfolioItemVisibility::Visible->value) {
                $this->assertUnderPhotoCap($locked, 'visibility', 'Your plan allows {limit} visible photos. Hide or delete another photo first.');
            }

            $item->fill($changes);
            if ($item->isDirty('portfolio_album_id')) {
                $this->clearCovers($item);
            }
            $dirty = array_keys($item->getDirty());
            $wasVisible = $item->getOriginal('visibility') === PortfolioItemVisibility::Visible;
            if ($dirty !== []) {
                $item->save();
                // A photo the supplier hides leaves the public disk, so a link someone already has stops working
                // (for example after a client withdraws consent). A photo an admin removed stays offline.
                if (in_array('visibility', $dirty, true) && $item->moderation_status !== ModerationStatus::Removed) {
                    if ($wasVisible && $item->visibility === PortfolioItemVisibility::Hidden) {
                        $this->makeFilesPrivate($item->load('mediaAsset'));
                    } elseif (! $wasVisible && $item->visibility === PortfolioItemVisibility::Visible) {
                        $this->makeFilesPublic($item->load('mediaAsset'));
                    }
                }
                $this->audit->record('supplier.portfolio.updated', $user, $item, changes: ['fields' => $dirty]);
            }

            return $item->load('mediaAsset');
        });
    }

    /** @param list<string> $ids */
    public function reorder(Supplier $supplier, User $user, array $ids): void
    {
        DB::transaction(function () use ($supplier, $user, $ids) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }
            $total = $locked->portfolioItems()->count();
            $items = $locked->portfolioItems()->whereIn('ulid', $ids)->lockForUpdate()->get()->keyBy('ulid');
            if ($items->count() !== count($ids) || count($ids) !== $total) {
                throw ValidationException::withMessages([
                    'items' => 'Your photos changed in another window. The list is updated now, so try again.',
                ]);
            }

            foreach ($ids as $index => $ulid) {
                $items[$ulid]->forceFill(['sort_order' => $index])->save();
            }
            $this->audit->record('supplier.portfolio.reordered', $user, $locked, changes: ['count' => count($ids)]);
        });
    }

    public function delete(Supplier $supplier, PortfolioItem $item, User $user): void
    {
        DB::transaction(function () use ($supplier, $item, $user) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }
            $item = $locked->portfolioItems()->whereKey($item->getKey())->lockForUpdate()->firstOrFail();
            $asset = $item->mediaAsset;

            $this->audit->record('supplier.portfolio.deleted', $user, $item, changes: ['fields' => ['deleted_at']]);
            $this->clearCovers($item);
            $item->delete();
            $asset?->delete();
            $this->completeness->refresh($locked);

            if ($asset !== null) {
                $this->deleteFilesAfterCommit($asset);
            }
        });
    }

    /** Soft deletes and album moves never fire the cover FK, so clear covers that point at this item. */
    private function clearCovers(PortfolioItem $item): void
    {
        PortfolioAlbum::query()->where('cover_portfolio_item_id', $item->id)->update(['cover_portfolio_item_id' => null]);
    }

    /**
     * After the plan changes (§10.4, WP-4.2): in sort order, the first {limit} photos that use the cap are visible and the
     * rest of the visible ones become hidden_by_plan. Nothing is deleted; plan-hidden photos come back when the limit
     * allows. Call inside the transaction, after locking the supplier row.
     */
    public function applyPhotoCap(Supplier $locked): void
    {
        $limit = $this->entitlements->limit($locked, 'portfolio.max_photos');
        $items = $locked->portfolioItems()->countsTowardPhotoCap()->orderBy('sort_order')->orderBy('id')->get(['id', 'visibility']);
        $keep = $limit === null ? $items : $items->take($limit);
        $over = $limit === null ? collect() : $items->slice($limit);

        $restore = $keep->where('visibility', PortfolioItemVisibility::HiddenByPlan)->pluck('id');
        $hide = $over->where('visibility', PortfolioItemVisibility::Visible)->pluck('id');
        if ($restore->isNotEmpty()) {
            PortfolioItem::query()->whereKey($restore)->update(['visibility' => PortfolioItemVisibility::Visible]);
        }
        if ($hide->isNotEmpty()) {
            PortfolioItem::query()->whereKey($hide)->update(['visibility' => PortfolioItemVisibility::HiddenByPlan]);
        }
    }

    /** Call inside the transaction, after locking the supplier row (invariant I-03). */
    private function assertUnderPhotoCap(Supplier $locked, string $field, string $message): void
    {
        $limit = $this->entitlements->limit($locked, 'portfolio.max_photos');
        if ($limit !== null && $locked->portfolioItems()->countsTowardPhotoCap()->count() >= $limit) {
            throw ValidationException::withMessages([$field => str_replace('{limit}', (string) $limit, $message)]);
        }
    }

    /** Photos the supplier hid do not use the cap, so stored items (any visibility) get their own ceiling. */
    private function assertUnderStorageCap(Supplier $locked, string $field): void
    {
        $limit = $this->entitlements->limit($locked, 'portfolio.max_photos');
        // Twice the plan's photo limit: room to hide and swap photos, not unbounded storage.
        $total = $limit === null ? null : 2 * $limit;
        if ($total !== null && $locked->portfolioItems()->count() >= $total) {
            throw ValidationException::withMessages([$field => "You can keep up to {$total} photos and videos, including hidden ones. Delete some to add more."]);
        }
    }

    private function storeOriginal(Supplier $supplier, User $user, UploadedFile $file, MediaCollection $collection): MediaAsset
    {
        $assetUlid = (string) Str::ulid();
        $path = $file->storeAs("suppliers/{$supplier->ulid}/{$collection->value}/{$assetUlid}", 'original.'.$file->extension(), 'local');
        if (! $path) {
            throw new \RuntimeException('Unable to store the original image.');
        }
        // Without its row nothing would ever process or remove this private original.
        DB::afterRollBack(fn () => Storage::disk('local')->delete($path));

        $asset = new MediaAsset;
        $asset->forceFill([
            'ulid' => $assetUlid,
            'supplier_id' => $supplier->id,
            'uploaded_by_user_id' => $user->id,
            'collection' => $collection,
            'disk' => 'local',
            'path' => $path,
            'visibility' => MediaVisibility::Private,
            'mime_type' => $file->getMimeType(),
            'size_bytes' => $file->getSize(),
            'checksum_sha256' => hash_file('sha256', $file->getRealPath()),
            'processing_status' => MediaProcessingStatus::Pending,
        ])->save();

        return $asset;
    }

    /**
     * Takes a removed photo's files off the public disk, so a saved link stops working. They are kept on
     * the private disk until the supplier deletes the item. Call inside the transaction that removes it.
     */
    public function makeFilesPrivate(PortfolioItem $item): void
    {
        $this->takeOffline($item->mediaAsset);
    }

    /** Every public photo, the logo and the cover of a business that is being deleted. */
    public function makeAllFilesPrivate(Supplier $supplier): void
    {
        $supplier->portfolioItems()->with('mediaAsset')->get()->each(fn (PortfolioItem $item) => $this->takeOffline($item->mediaAsset));
        $this->takeOffline($supplier->logo);
        $this->takeOffline($supplier->cover);
    }

    private function takeOffline(?MediaAsset $asset): void
    {
        $variants = $asset?->variants ?? [];
        $public = [];
        foreach ($variants as $name => $variant) {
            if (($variant['disk'] ?? 'public') !== 'public') {
                continue;
            }
            $file = Storage::disk('public')->get($variant['path']);
            if ($file !== null && ! Storage::disk('local')->put($variant['path'], $file)) {
                throw new \RuntimeException('Unable to move the removed photo to private storage.');
            }
            $public[] = $variant['path'];
            $variants[$name]['disk'] = 'local';
        }
        if ($public === []) {
            return;
        }
        $asset->forceFill(['variants' => $variants, 'visibility' => MediaVisibility::Private])->save();
        DB::afterCommit(fn () => Storage::disk('public')->delete($public));
    }

    /** Puts a restored photo's files back on the public disk. Call inside the transaction that restores it. */
    public function makeFilesPublic(PortfolioItem $item): void
    {
        $this->bringOnline($item->mediaAsset);
    }

    /**
     * After a suspension ends: the logo, the cover and every photo that was public before (visible or hidden by
     * the plan, not removed by an admin) go back on the public disk. Photos the supplier hid stay private.
     */
    public function makePublicFilesOnline(Supplier $supplier): void
    {
        $supplier->portfolioItems()->with('mediaAsset')
            ->whereIn('visibility', [PortfolioItemVisibility::Visible, PortfolioItemVisibility::HiddenByPlan])->where('moderation_status', '!=', ModerationStatus::Removed)
            ->get()->each(fn (PortfolioItem $item) => $this->bringOnline($item->mediaAsset));
        $this->bringOnline($supplier->logo);
        $this->bringOnline($supplier->cover);
    }

    private function bringOnline(?MediaAsset $asset): void
    {
        $variants = $asset?->variants ?? [];
        $private = [];
        foreach ($variants as $name => $variant) {
            if (($variant['disk'] ?? 'public') !== 'local') {
                continue;
            }
            $file = Storage::disk('local')->get($variant['path']);
            if ($file !== null && ! Storage::disk('public')->put($variant['path'], $file)) {
                throw new \RuntimeException('Unable to move the restored photo to public storage.');
            }
            $private[] = $variant['path'];
            $variants[$name]['disk'] = 'public';
        }
        if ($private === []) {
            return;
        }
        $asset->forceFill(['variants' => $variants, 'visibility' => MediaVisibility::Public])->save();
        DB::afterCommit(fn () => Storage::disk('local')->delete($private));
    }

    private function deleteFilesAfterCommit(MediaAsset $asset): void
    {
        DB::afterCommit(function () use ($asset): void {
            // The worker may have finished the public files after this request loaded the row.
            $asset = MediaAsset::withTrashed()->find($asset->id) ?? $asset;
            Storage::disk($asset->disk)->delete($asset->path);
            foreach (($asset->variants ?? []) as $variant) {
                Storage::disk($variant['disk'] ?? 'public')->delete($variant['path']);
            }
        });
    }
}
