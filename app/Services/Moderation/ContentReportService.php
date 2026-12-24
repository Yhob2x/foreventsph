<?php

namespace App\Services\Moderation;

use App\Enums\ContentReportStatus;
use App\Enums\ContentReportTarget;
use App\Enums\InquiryMessageSender;
use App\Enums\ModerationStatus;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\ContentReport;
use App\Models\EventPlanTemplate;
use App\Models\InquiryMessage;
use App\Models\PortfolioItem;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Services\EventPlans\EventPlanPublicationService;
use App\Services\Inquiries\InquiryMessageService;
use App\Services\Suppliers\SupplierVerificationService;
use App\Support\Audit\AuditLogger;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;

/**
 * Content reports (WP-2.11). Anyone may report a public photo, profile or event plan, and a party to an inquiry a
 * message they received (WP-2.6); an admin dismisses the report or acts on it. Resolving one report
 * resolves every unresolved report on the same target.
 * Audit entries carry ids only, never the reporter's email.
 */
class ContentReportService
{
    public const UNRESOLVED = [ContentReportStatus::Open, ContentReportStatus::InReview];

    public function __construct(
        private readonly SupplierVerificationService $reviews,
        private readonly AuditLogger $audit,
        private readonly PortfolioModerationService $moderation,
        private readonly InquiryMessageService $messages,
        private readonly EventPlanPublicationService $plans,
    ) {}

    /**
     * @param  array{target_type: string, target: string, reason: string, details?: ?string, reporter_email?: ?string}  $data
     * @return bool false when the same reporter already has an unresolved report on this target
     */
    public function submit(array $data, ?User $user, string $ipHash): bool
    {
        $type = ContentReportTarget::from($data['target_type']);
        $target = $this->target($type, $data['target'], $user);

        // shortcut: no unique index, so two simultaneous identical submits can both insert; add a lock if that shows up.
        $duplicate = ContentReport::query()->where($this->sameTarget($type, $target))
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
            ...$target,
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

    /**
     * @param  'remove_item'|'remove_message'|'hide_plan'|'suspend_supplier'  $action
     * @param  string  $note  for admins only; it may say who reported it
     * @param  string  $shownReason  what the affected side reads
     */
    public function act(ContentReport $report, User $admin, string $action, string $note, string $shownReason): int
    {
        return DB::transaction(function () use ($report, $admin, $action, $note, $shownReason) {
            $locked = $this->lockUnresolved($report);
            if (($action === 'hide_plan') !== ($locked->target_type === ContentReportTarget::EventPlan)) {
                throw new ApiException(422, 'WRONG_ACTION', 'This action does not fit what was reported.');
            }
            if ($action === 'hide_plan') {
                $this->plans->hide(EventPlanTemplate::query()->findOrFail($locked->event_plan_template_id), $admin, $shownReason, $note);

                return $this->resolve($locked, $admin, ContentReportStatus::Actioned, $note, $action);
            }
            if ($action !== 'remove_message') {
                // Before the item, in the order PortfolioService locks them.
                Supplier::withTrashed()->whereKey($locked->supplier_id)->lockForUpdate()->firstOrFail();
            }

            if ($action === 'remove_item') {
                if ($locked->target_type !== ContentReportTarget::PortfolioItem) {
                    throw new ApiException(422, 'NOT_A_PORTFOLIO_ITEM', 'Only a reported photo or video can be removed.');
                }
                $item = PortfolioItem::withTrashed()->whereKey($locked->portfolio_item_id)->lockForUpdate()->firstOrFail();
                if ($item->moderation_status !== ModerationStatus::Removed) {
                    $this->moderation->remove($item, $admin, $note, $shownReason);
                }
            } elseif ($action === 'remove_message') {
                if ($locked->target_type !== ContentReportTarget::InquiryMessage) {
                    throw new ApiException(422, 'NOT_A_MESSAGE', 'Only a reported message can be removed.');
                }
                $this->removeMessage(InquiryMessage::withTrashed()->whereKey($locked->inquiry_message_id)->lockForUpdate()->firstOrFail(), $admin, $note, $shownReason);
            } else {
                // A supplier can report a customer's message; that must never suspend the supplier.
                if ($locked->target_type === ContentReportTarget::InquiryMessage
                    && InquiryMessage::withTrashed()->findOrFail($locked->inquiry_message_id)->sender_role !== InquiryMessageSender::Supplier) {
                    throw new ApiException(422, 'NOT_SENT_BY_SUPPLIER', 'The customer sent this message, so the supplier cannot be suspended for it.');
                }
                $supplier = Supplier::withTrashed()->whereKey($locked->supplier_id)->firstOrFail();
                // Another report may already have suspended it; the report is still resolved.
                if ($supplier->status !== SupplierStatus::Suspended) {
                    $this->reviews->publicationDecision($supplier, $admin, 'suspend', $note, $shownReason);
                }
            }

            return $this->resolve($locked, $admin, ContentReportStatus::Actioned, $note, $action);
        });
    }

    /** Hides the text from both sides and tells the sender's side why, without the note or who reported it. */
    private function removeMessage(InquiryMessage $message, User $admin, string $note, string $shownReason): void
    {
        if ($message->trashed()) {
            return;
        }
        $message->delete();
        $inquiry = SupplierInquiry::withTrashed()->with(['customer', 'supplier'])->findOrFail($message->supplier_inquiry_id);
        $this->audit->record('inquiry_message.removed', $admin, $message, reason: $note, changes: [
            'message_id' => $message->ulid,
            'supplier_id' => $inquiry->supplier_id,
            'sender_role' => $message->sender_role->value,
        ]);
        $this->messages->notify($inquiry, $message->sender_role, 'inquiry.message_removed', 'A message was removed', "An admin removed a message sent from your side of an inquiry after a content review. Reason: {$shownReason}");
    }

    /**
     * The report's target columns. 404 unless the target is public or, for a message, the reporter received it.
     *
     * @return array{supplier_id: ?int, portfolio_item_id: ?int, inquiry_message_id: ?int, event_plan_template_id: ?int}
     */
    private function target(ContentReportTarget $type, string $target, ?User $user): array
    {
        if ($type === ContentReportTarget::InquiryMessage) {
            abort_if($user === null, 404);
            $message = InquiryMessage::query()->where('ulid', $target)->with('inquiry.supplier')->firstOrFail();
            Gate::forUser($user)->authorize('report', $message);

            return ['supplier_id' => $message->inquiry->supplier_id, 'portfolio_item_id' => null, 'inquiry_message_id' => $message->id, 'event_plan_template_id' => null];
        }
        if ($type === ContentReportTarget::PortfolioItem) {
            $item = PortfolioItem::query()->publiclyVisible()->where('ulid', $target)->first(['id', 'supplier_id']);
            abort_if($item === null, 404);

            return ['supplier_id' => $item->supplier_id, 'portfolio_item_id' => $item->id, 'inquiry_message_id' => null, 'event_plan_template_id' => null];
        }
        if ($type === ContentReportTarget::EventPlan) {
            $planId = EventPlanTemplate::query()->viewable()->where('slug', $target)->value('id');
            abort_if($planId === null, 404);

            return ['supplier_id' => null, 'portfolio_item_id' => null, 'inquiry_message_id' => null, 'event_plan_template_id' => $planId];
        }
        $supplierId = Supplier::query()->publiclyEligible()->where('slug', $target)->value('id');
        abort_if($supplierId === null, 404);

        return ['supplier_id' => $supplierId, 'portfolio_item_id' => null, 'inquiry_message_id' => null, 'event_plan_template_id' => null];
    }

    /** @param  array{supplier_id: ?int, portfolio_item_id: ?int, inquiry_message_id: ?int, event_plan_template_id: ?int}  $target */
    private function sameTarget(ContentReportTarget $type, array $target): \Closure
    {
        // where() with null compiles to "is null".
        return fn (Builder $q) => $q->where(['target_type' => $type, ...$target]);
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
        $ids = ContentReport::query()->where($this->sameTarget($report->target_type, $report->only(['supplier_id', 'portfolio_item_id', 'inquiry_message_id', 'event_plan_template_id'])))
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
            ...($report->inquiry_message_id === null ? [] : ['inquiry_message_id' => $report->inquiry_message_id]),
            ...($report->event_plan_template_id === null ? [] : ['event_plan_template_id' => $report->event_plan_template_id]),
            'resolved_report_ids' => $ids->all(),
        ]);

        return $ids->count();
    }
}
