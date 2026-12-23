<?php

namespace App\Services\Moderation;

use App\Enums\MediaProcessingStatus;
use App\Enums\ModerationStatus;
use App\Enums\PortfolioItemVisibility;
use App\Exceptions\ApiException;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Suppliers\PortfolioService;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * The one place that removes or restores a portfolio item, for a report (WP-2.11) or an admin's own check.
 * The supplier is told what happened, never who reported it or the admin's note.
 */
class PortfolioModerationService
{
    public function __construct(private readonly PortfolioService $portfolio, private readonly AuditLogger $audit) {}

    public function remove(PortfolioItem $item, User $admin, string $reason): PortfolioItem
    {
        return DB::transaction(function () use ($item, $admin, $reason): PortfolioItem {
            $locked = PortfolioItem::withTrashed()->whereKey($item->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->moderation_status === ModerationStatus::Removed) {
                throw new ApiException(409, 'ALREADY_REMOVED', 'This item is already removed. Reload the page.');
            }
            // The worker would still write its public files after this, so wait until it is done.
            if (in_array($locked->mediaAsset?->processing_status, [MediaProcessingStatus::Pending, MediaProcessingStatus::Processing], true)) {
                throw new ApiException(409, 'PHOTO_PROCESSING', 'This photo is still being processed. Try again in a moment.');
            }
            $this->change($locked, $admin, ModerationStatus::Removed, $reason);
            $this->portfolio->makeFilesPrivate($locked);
            $this->notify($locked, 'portfolio.removed', 'A portfolio item was removed', 'An admin removed a photo or video from %s after a content review.');

            return $locked;
        });
    }

    /** Undoes a removal. The supplier's own choice to hide the item stays. */
    public function restore(PortfolioItem $item, User $admin, string $reason): PortfolioItem
    {
        return DB::transaction(function () use ($item, $admin, $reason): PortfolioItem {
            $locked = PortfolioItem::query()->whereKey($item->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->moderation_status !== ModerationStatus::Removed) {
                throw new ApiException(409, 'NOT_REMOVED', 'This item is not removed. Reload the page.');
            }
            if (! Supplier::query()->whereKey($locked->supplier_id)->exists()) {
                throw new ApiException(409, 'SUPPLIER_DELETED', 'This business was deleted, so its photos stay offline.');
            }
            $this->change($locked, $admin, ModerationStatus::Approved, $reason);
            // A photo the supplier hid keeps its files private until the supplier shows it again.
            if ($locked->visibility !== PortfolioItemVisibility::Hidden) {
                $this->portfolio->makeFilesPublic($locked);
            }
            $this->notify($locked, 'portfolio.restored', 'A portfolio item was restored', 'An admin restored a photo or video on %s.');

            return $locked;
        });
    }

    private function change(PortfolioItem $item, User $admin, ModerationStatus $to, string $reason): void
    {
        $before = $item->moderation_status->value;
        $item->forceFill(['moderation_status' => $to])->save();
        $this->audit->record($to === ModerationStatus::Removed ? 'portfolio.removed' : 'portfolio.restored', $admin, $item, reason: $reason, changes: [
            'supplier_id' => $item->supplier_id,
            'moderation_status' => ['before' => $before, 'after' => $to->value],
        ]);
    }

    private function notify(PortfolioItem $item, string $type, string $title, string $text): void
    {
        $supplier = Supplier::withTrashed()->findOrFail($item->supplier_id);
        InAppNotice::toSupplier($supplier, $type, $title, sprintf($text, $supplier->name), 'portfolio');
    }
}
