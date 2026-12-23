<?php

namespace App\Services\Moderation;

use App\Enums\ContentReportStatus;
use App\Enums\ContentReportTarget;
use App\Enums\ModerationStatus;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\ContentReport;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Suppliers\PortfolioService;
use App\Services\Suppliers\SupplierVerificationService;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

/**
 * Content reports (WP-2.11). Anyone may report a public photo or profile; an admin dismisses the
 * report or acts on it. Resolving one report resolves every unresolved report on the same target.
 * Audit entries carry ids only, never the reporter's email.
 */
class ContentReportService
{
    public const UNRESOLVED = [ContentReportStatus::Open, ContentReportStatus::InReview];

    public function __construct(
        private readonly SupplierVerificationService $reviews,
        private readonly AuditLogger $audit,
        private readonly PortfolioService $portfolio,
    ) {}

    /**
     * @param  array{target_type: string, target: string, reason: string, details?: ?string, reporter_email?: ?string}  $data
     * @return bool false when the same reporter already has an unresolved report on this target
     */
    public function submit(array $data, ?User $user, string $ipHash): bool
    {
        $type = ContentReportTarget::from($data['target_type']);
        [$supplierId, $itemId] = $this->publicTarget($type, $data['target']);

        // shortcut: no unique index, so two simultaneous identical submits can both insert; add a lock if that shows up.
        $duplicate = ContentReport::query()->where($this->sameTarget($type, $supplierId, $itemId))
            ->whereIn('status', self::UNRESOLVED)
            ->where(fn (Builder $q) => $user === null
                ? $q->where('reporter_ip_hash', $ipHash)
                : $q->where('reporter_user_id', $user->id)->orWhere('reporter_ip_hash', $ipHash))
            ->exists();
        if ($duplicate) {
            return false;
        }

        $email = $data['reporter_email'] ?? $user?->email;
        (new ContentReport)->forceFill([
            'target_type' => $type,
            'supplier_id' => $supplierId,
            'portfolio_item_id' => $itemId,
            'reporter_user_id' => $user?->id,
            'reporter_email' => $email !== null ? mb_strtolower(trim($email)) : null,
            'reason' => $data['reason'],
            'details' => isset($data['details']) ? trim($data['details']) : null,
            'status' => ContentReportStatus::Open,
            'reporter_ip_hash' => $ipHash,
        ])->save();

        return true;
    }

    public function dismiss(ContentReport $report, User $admin, string $note): int
    {
        return DB::transaction(function () use ($report, $admin, $note) {
            $locked = $this->lockUnresolved($report);

            return $this->resolve($locked, $admin, ContentReportStatus::Dismissed, $note, 'dismiss');
        });
    }

    /** @param  'remove_item'|'suspend_supplier'  $action */
    public function act(ContentReport $report, User $admin, string $action, string $note): int
    {
        return DB::transaction(function () use ($report, $admin, $action, $note) {
            $locked = $this->lockUnresolved($report);

            if ($action === 'remove_item') {
                if ($locked->target_type !== ContentReportTarget::PortfolioItem) {
                    throw new ApiException(422, 'NOT_A_PORTFOLIO_ITEM', 'Only a reported photo or video can be removed.');
                }
                $item = PortfolioItem::withTrashed()->whereKey($locked->portfolio_item_id)->lockForUpdate()->firstOrFail();
                if ($item->moderation_status !== ModerationStatus::Removed) {
                    $before = $item->moderation_status->value;
                    $item->forceFill(['moderation_status' => ModerationStatus::Removed])->save();
                    $this->portfolio->makeFilesPrivate($item);
                    $this->audit->record('portfolio.removed', $admin, $item, reason: $note, changes: [
                        'supplier_id' => $item->supplier_id,
                        'moderation_status' => ['before' => $before, 'after' => ModerationStatus::Removed->value],
                    ]);
                    $supplier = Supplier::withTrashed()->findOrFail($item->supplier_id);
                    InAppNotice::toSupplier($supplier, 'portfolio.removed', 'A portfolio item was removed', "An admin removed a photo or video from {$supplier->name} after a content review.", 'portfolio');
                }
            } else {
                $supplier = Supplier::withTrashed()->whereKey($locked->supplier_id)->firstOrFail();
                // Another report may already have suspended it; the report is still resolved.
                if ($supplier->status !== SupplierStatus::Suspended) {
                    $this->reviews->publicationDecision($supplier, $admin, 'suspend', $note);
                }
            }

            return $this->resolve($locked, $admin, ContentReportStatus::Actioned, $note, $action);
        });
    }

    /** @return array{0: int, 1: ?int} supplier id and portfolio item id */
    private function publicTarget(ContentReportTarget $type, string $target): array
    {
        if ($type === ContentReportTarget::PortfolioItem) {
            $item = PortfolioItem::query()->publiclyVisible()->where('ulid', $target)->first(['id', 'supplier_id']);
            abort_if($item === null, 404);

            return [$item->supplier_id, $item->id];
        }
        $supplierId = Supplier::query()->publiclyEligible()->where('slug', $target)->value('id');
        abort_if($supplierId === null, 404);

        return [$supplierId, null];
    }

    private function sameTarget(ContentReportTarget $type, int $supplierId, ?int $itemId): \Closure
    {
        return fn (Builder $q) => $q->where('target_type', $type)->where('supplier_id', $supplierId)
            ->when($itemId === null, fn (Builder $q) => $q->whereNull('portfolio_item_id'), fn (Builder $q) => $q->where('portfolio_item_id', $itemId));
    }

    private function lockUnresolved(ContentReport $report): ContentReport
    {
        $locked = ContentReport::query()->whereKey($report->getKey())->lockForUpdate()->firstOrFail();
        if (! in_array($locked->status, self::UNRESOLVED, true)) {
            throw new ApiException(409, 'REPORT_ALREADY_RESOLVED', 'This report has already been resolved.');
        }

        return $locked;
    }

    private function resolve(ContentReport $report, User $admin, ContentReportStatus $status, string $note, string $action): int
    {
        $ids = ContentReport::query()->where($this->sameTarget($report->target_type, $report->supplier_id, $report->portfolio_item_id))
            ->whereIn('status', self::UNRESOLVED)->lockForUpdate()->pluck('id');
        ContentReport::query()->whereKey($ids)->update([
            'status' => $status->value,
            'resolved_by_user_id' => $admin->id,
            'resolved_at' => now(),
            'resolution_note' => $note,
            'updated_at' => now(),
        ]);
        $this->audit->record('content_report.'.$status->value, $admin, $report, reason: $note, changes: [
            'action' => $action,
            'target_type' => $report->target_type->value,
            'supplier_id' => $report->supplier_id,
            'portfolio_item_id' => $report->portfolio_item_id,
            'resolved_report_ids' => $ids->all(),
        ]);

        return $ids->count();
    }
}
