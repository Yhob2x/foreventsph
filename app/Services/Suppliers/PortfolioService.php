<?php

namespace App\Services\Suppliers;

use App\Enums\AlbumLayout;
use App\Enums\MediaCollection;
use App\Enums\MediaProcessingStatus;
use App\Enums\MediaVisibility;
use App\Enums\ModerationActionType;
use App\Enums\ModerationStatus;
use App\Enums\PortfolioItemType;
use App\Enums\PortfolioItemVisibility;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Jobs\DeleteDriveFiles;
use App\Jobs\ProcessPortfolioImage;
use App\Models\MediaAsset;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Entitlements\EntitlementService;
use App\Services\Moderation\ModerationActionService;
use App\Support\Audit\AuditLogger;
use App\Support\Media\DrivePhotos;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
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
        private readonly ModerationActionService $decisions,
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
            // One whose processing failed may be sent again.
            if ($locked->portfolioItems()->whereHas('mediaAsset', fn ($q) => $q->where('checksum_sha256', hash_file('sha256', $file->getRealPath()))->where('processing_status', '!=', MediaProcessingStatus::Failed))->exists()) {
                throw ValidationException::withMessages(['image' => 'You already added this photo. Choose another one, or change the one in Manage photos.']);
            }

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
            $this->decisions->lift([ModerationActionType::ImageRemoved], ['supplier_id' => $locked->id, 'image' => $collection->value]);

            ProcessPortfolioImage::dispatch($asset->id)->afterCommit();
            $this->audit->record("supplier.{$collection->value}.replaced", $user, $locked, changes: ['fields' => [$column]]);
            $this->completeness->refresh($locked);
            if ($previous !== null) {
                $previous->delete();
                $this->deleteFilesAfterCommit($previous);
            }

            return $locked;
        });
    }

    /** An admin takes the logo or cover offline (WP-9.33). The owner uploads another one, which closes the decision. */
    public function removeBusinessImage(Supplier $supplier, User $admin, MediaCollection $collection, string $reason): void
    {
        $column = "{$collection->value}_media_asset_id";
        DB::transaction(function () use ($supplier, $admin, $collection, $reason, $column) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            $image = $locked->{$column} ? MediaAsset::query()->find($locked->{$column}) : null;
            if ($image === null) {
                throw new ApiException(409, 'IMAGE_MISSING', 'This image is already gone. Reload the page.');
            }
            $locked->forceFill([$column => null])->save();
            $image->delete();
            $this->deleteFilesAfterCommit($image);
            $this->audit->record("supplier.{$collection->value}.removed", $admin, $locked, reason: $reason);
            $this->decisions->record(ModerationActionType::ImageRemoved, ['supplier_id' => $locked->id, 'image' => $collection->value], $admin, $reason);
            $name = $collection === MediaCollection::Logo ? 'profile picture' : 'cover photo';
            InAppNotice::toSupplier($locked, 'image.removed', "Your {$name} was removed", "An admin removed the {$name} of {$locked->name}. The reason is on your dashboard. You can upload another one.", '');
            $this->completeness->refresh($locked);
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

            $item->fill($changes);
            // Showing a photo the supplier hid, or moving it to another album, can use a cap slot: checked under the same lock.
            $shown = $item->getOriginal('visibility') === PortfolioItemVisibility::Hidden && $item->visibility === PortfolioItemVisibility::Visible;
            $moved = $item->isDirty('portfolio_album_id');
            $usageBefore = $shown || $moved ? $this->photoUsage($locked) : null;
            if ($moved) {
                $this->clearCovers($item);
            }
            $dirty = array_keys($item->getDirty());
            $wasVisible = $item->getOriginal('visibility') === PortfolioItemVisibility::Visible;
            if ($dirty !== []) {
                $item->save();
                if ($usageBefore !== null) {
                    $moved
                        ? $this->assertCapsAllow($locked, $usageBefore, 'album')
                        : $this->assertCapsAllow($locked, $usageBefore, 'visibility', 'Your plan allows {limit} visible photos. Hide or delete another photo first.');
                }
                // A photo the supplier hides leaves the public disk, so a link someone already has stops working
                // (for example after a client withdraws consent). A photo an admin removed stays offline.
                if (in_array('visibility', $dirty, true) && $item->moderation_status !== ModerationStatus::Removed) {
                    if ($wasVisible && $item->visibility === PortfolioItemVisibility::Hidden) {
                        $this->makeFilesPrivate($item->load('mediaAsset'));
                    } elseif (! $wasVisible && $item->visibility === PortfolioItemVisibility::Visible) {
                        $this->makeFilesPublic($item->load('mediaAsset'));
                    }
                }
                if (array_intersect(['visibility', 'portfolio_album_id'], $dirty) !== []) {
                    $this->applyPhotoCap($locked); // a slot this frees goes to the next photo the plan hid
                    $item->refresh();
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
            $this->applyPhotoCap($locked); // over the limit, the order decides which photos show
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
            $this->applyPhotoCap($locked); // the slot it frees goes to the next photo the plan hid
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
     * After the plan or the photos change (§10.4, WP-4.2): in sort order, the photos that fit each cap (portfolio photos, and
     * catalog item photos in service-linked albums) are visible and the rest of the visible ones become
     * hidden_by_plan. Nothing is deleted; plan-hidden photos come back when the limit allows. Call inside the
     * transaction, after locking the supplier row.
     */
    public function applyPhotoCap(Supplier $locked): void
    {
        ['keep' => $keep, 'over' => $over] = $this->walkCaps($locked, $this->capLimits($locked));

        $restore = $keep->where('visibility', PortfolioItemVisibility::HiddenByPlan)->pluck('id');
        $hide = $over->where('visibility', PortfolioItemVisibility::Visible)->pluck('id');
        if ($restore->isNotEmpty()) {
            PortfolioItem::query()->whereKey($restore)->update(['visibility' => PortfolioItemVisibility::Visible]);
        }
        if ($hide->isNotEmpty()) {
            PortfolioItem::query()->whereKey($hide)->update(['visibility' => PortfolioItemVisibility::HiddenByPlan]);
        }
    }

    /**
     * Photo slots in use per cap; a before/after pair counts as one.
     *
     * @return array{portfolio: int, catalog: int}
     */
    public function photoUsage(Supplier $supplier): array
    {
        return $this->walkCaps($supplier, ['portfolio' => null, 'catalog' => null])['used'];
    }

    /** @return array{portfolio: ?int, catalog: ?int} */
    public function capLimits(Supplier $supplier): array
    {
        return [
            'portfolio' => $this->entitlements->limit($supplier, 'portfolio.max_photos'),
            'catalog' => $this->entitlements->limit($supplier, 'catalog.max_photos'),
        ];
    }

    /**
     * Call after saving a change, under the supplier lock: refuses (and so rolls back) a change that adds use to a
     * full cap. A cap that is already over its limit after a downgrade does not block edits that do not add to it.
     *
     * @param  array{portfolio: int, catalog: int}  $before
     */
    public function assertCapsAllow(Supplier $locked, array $before, string $field, string $portfolioMessage = 'Your plan allows {limit} portfolio photos.'): void
    {
        $after = $this->photoUsage($locked);
        foreach ($this->capLimits($locked) as $cap => $limit) {
            if ($limit !== null && $after[$cap] > $before[$cap] && $after[$cap] > $limit) {
                $message = $cap === 'catalog' ? 'Your plan allows {limit} photos in albums linked to a service.' : $portfolioMessage;
                throw ValidationException::withMessages([$field => str_replace('{limit}', (string) $limit, $message)]);
            }
        }
    }

    /**
     * Counting items in sort order. Each uses one slot of its cap, except the second photo of a before/after pair
     * in a `pairs` album. An item is kept while its cap has room; the others are over.
     *
     * @param  array{portfolio: ?int, catalog: ?int}  $limits
     * @return array{used: array{portfolio: int, catalog: int}, keep: Collection<int, PortfolioItem>, over: Collection<int, PortfolioItem>}
     */
    private function walkCaps(Supplier $supplier, array $limits): array
    {
        $used = ['portfolio' => 0, 'catalog' => 0];
        $keptInAlbum = [];
        $keep = collect();
        $over = collect();
        $items = $supplier->portfolioItems()->countsTowardPhotoCap()->withCapPool()
            ->orderBy('portfolio_items.sort_order')->orderBy('portfolio_items.id')->get();
        foreach ($items as $item) {
            $cap = (int) $item->cap_catalog === 1 ? 'catalog' : 'portfolio';
            $album = $item->cap_album_id;
            $cost = $item->cap_layout === AlbumLayout::Pairs->value && ($keptInAlbum[$album] ?? 0) % 2 === 1 ? 0 : 1;
            if ($limits[$cap] !== null && $limits[$cap] < $used[$cap] + $cost) {
                $over->push($item);

                continue;
            }
            $used[$cap] += $cost;
            if ($album !== null) {
                $keptInAlbum[$album] = ($keptInAlbum[$album] ?? 0) + 1;
            }
            $keep->push($item);
        }

        return ['used' => $used, 'keep' => $keep, 'over' => $over];
    }

    /** New uploads and videos are loose items, so they use the portfolio cap. Call after locking the supplier row (I-03). */
    private function assertUnderPhotoCap(Supplier $locked, string $field, string $message): void
    {
        $limit = $this->entitlements->limit($locked, 'portfolio.max_photos');
        if ($limit !== null && $this->photoUsage($locked)['portfolio'] >= $limit) {
            throw ValidationException::withMessages([$field => str_replace('{limit}', (string) $limit, $message)]);
        }
    }

    /** Photos the supplier hid do not use the cap, so stored items (any visibility) get their own ceiling. */
    private function assertUnderStorageCap(Supplier $locked, string $field): void
    {
        $limits = $this->capLimits($locked);
        // Twice the plan's portfolio and catalog photo limits together: room to hide and swap photos, not unbounded storage.
        $total = in_array(null, $limits, true) ? null : 2 * array_sum($limits);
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

    public function takeOffline(?MediaAsset $asset): void
    {
        $this->reloadLocked($asset);
        $variants = $asset?->variants ?? [];
        $public = [];
        foreach ($variants as $name => $variant) {
            if (($variant['disk'] ?? 'public') !== 'public') {
                continue;
            }
            // A photo on Google Drive stays there; only who may see it changes.
            $file = isset($variant['drive_id']) ? null : Storage::disk('public')->get($variant['path']);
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

    /** Saving variants read before a move to Google Drive would lose the only address of the photo. */
    private function reloadLocked(?MediaAsset $asset): void
    {
        $current = $asset === null ? null : MediaAsset::withTrashed()->whereKey($asset->getKey())->lockForUpdate()->first();
        if ($current !== null) {
            $asset->setRawAttributes($current->getAttributes(), true);
        }
    }

    private function bringOnline(?MediaAsset $asset): void
    {
        $this->reloadLocked($asset);
        $variants = $asset?->variants ?? [];
        $private = [];
        foreach ($variants as $name => $variant) {
            if (($variant['disk'] ?? 'public') !== 'local') {
                continue;
            }
            $file = isset($variant['drive_id']) ? null : Storage::disk('local')->get($variant['path']);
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
            $driveIds = DrivePhotos::ids($asset);
            if ($driveIds !== []) {
                DeleteDriveFiles::dispatch($driveIds);
            }
        });
    }
}
