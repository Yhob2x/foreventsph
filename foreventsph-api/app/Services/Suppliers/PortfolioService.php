<?php

namespace App\Services\Suppliers;

use App\Enums\MediaCollection;
use App\Enums\MediaProcessingStatus;
use App\Enums\MediaVisibility;
use App\Enums\PortfolioItemType;
use App\Enums\PortfolioItemVisibility;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Jobs\ProcessPortfolioImage;
use App\Models\MediaAsset;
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

            $limit = $this->entitlements->limit($locked, 'portfolio.max_photos');
            $used = $locked->portfolioItems()->count();
            if ($limit !== null && $used >= $limit) {
                throw ValidationException::withMessages(['image' => "Your plan allows {$limit} photos."]);
            }

            $assetUlid = (string) Str::ulid();
            $directory = "suppliers/{$locked->ulid}/portfolio/{$assetUlid}";
            $path = $file->storeAs($directory, 'original.'.$file->extension(), 'local');
            if (! $path) {
                throw new \RuntimeException('Unable to store the original image.');
            }

            $asset = new MediaAsset;
            $asset->forceFill([
                'ulid' => $assetUlid,
                'supplier_id' => $locked->id,
                'uploaded_by_user_id' => $user->id,
                'collection' => MediaCollection::Portfolio,
                'disk' => 'local',
                'path' => $path,
                'visibility' => MediaVisibility::Private,
                'mime_type' => $file->getMimeType(),
                'size_bytes' => $file->getSize(),
                'checksum_sha256' => hash_file('sha256', $file->getRealPath()),
                'processing_status' => MediaProcessingStatus::Pending,
            ])->save();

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
            $dirty = array_keys($item->getDirty());
            if ($dirty !== []) {
                $item->save();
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
                    'items' => 'Submit the complete ordered list of portfolio items belonging to this business.',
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
            $item->delete();
            $asset?->delete();
            $this->completeness->refresh($locked);

            if ($asset !== null) {
                DB::afterCommit(function () use ($asset): void {
                    Storage::disk($asset->disk)->delete($asset->path);
                    foreach (($asset->variants ?? []) as $variant) {
                        Storage::disk($variant['disk'] ?? 'public')->delete($variant['path']);
                    }
                });
            }
        });
    }
}
