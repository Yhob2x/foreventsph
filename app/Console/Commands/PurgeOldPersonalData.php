<?php

namespace App\Console\Commands;

use App\Enums\ContentReportStatus;
use App\Enums\EventRequestStatus;
use App\Enums\MediaCollection;
use App\Models\ContentReport;
use App\Models\EventPlan;
use App\Models\EventPlanMember;
use App\Models\EventPlanTemplate;
use App\Models\EventRequest;
use App\Models\GeneratedContent;
use App\Models\InquiryMessage;
use App\Models\LeadDistribution;
use App\Models\MediaAsset;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioItem;
use App\Models\PromoDesign;
use App\Models\ProposalItem;
use App\Models\SavedReply;
use App\Models\Supplier;
use App\Models\SupplierAvailabilityDate;
use App\Models\SupplierInquiry;
use App\Models\SupplierInvite;
use App\Models\SupplierPackage;
use App\Models\SupplierProposal;
use App\Models\SupplierQuotation;
use App\Models\SupplierService;
use App\Models\SupplierVerification;
use App\Models\SupportThread;
use App\Models\User;
use App\Services\EventPlans\EventPlanDocumentService;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use App\Support\Media\DrivePhotos;
use App\Support\Media\GoogleDrive;
use Illuminate\Console\Command;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Throwable;

/**
 * Erases personal data whose retention period is over (O-09, BR-291). Rows stay, without who they were about, so
 * statistics, billing and moderation history still add up. The periods are the proposals of MASTER_BLUEPRINT
 * §14.2; the OD-11 legal review may change them. Something named in a report that is still open waits for the decision.
 */
class PurgeOldPersonalData extends Command
{
    /** Inquiries and event requests: months after the event date (an inquiry without a date: after it was sent). */
    public const EVENT_MONTHS = 12;

    /** Contact details, texts and photo files of a deleted business: days after the deletion. */
    public const DELETED_BUSINESS_DAYS = 30;

    /** Event plans their owner deleted, and invites nobody used: days until they are erased (WP-6.1). */
    public const DELETED_PLAN_DAYS = 30;

    /** Saved quotations: months after their last change (WP-4.8). */
    public const QUOTATION_MONTHS = 12;

    /** Help chats: months after the last message (WP-9.15, OD-11 review pending). */
    public const HELP_MONTHS = 12;

    /** What a supplier reads in place of an erased name or message. */
    public const REMOVED = 'Removed';

    private const OPEN_REPORT = [ContentReportStatus::Open, ContentReportStatus::InReview];

    protected $signature = 'retention:purge {--dry-run : Only count what would be erased}';

    protected $description = 'Erase personal data whose retention period is over';

    public function handle(AuditLogger $audit): int
    {
        $steps = [
            'inquiries' => [$this->dueInquiries(), $this->eraseInquiry(...)],
            'event_requests' => [$this->dueEventRequests(), $this->eraseEventRequest(...)],
            'quotations' => [SupplierQuotation::query()->where('updated_at', '<=', now()->subMonthsNoOverflow(self::QUOTATION_MONTHS)), fn (SupplierQuotation $quotation): bool => (bool) $quotation->delete()],
            'help_chats' => [SupportThread::query()->where('last_message_at', '<=', now()->subMonthsNoOverflow(self::HELP_MONTHS)), fn (SupportThread $thread): bool => EventPlanDocumentService::erase($thread->folder()) && $thread->delete()],
            'deleted_businesses' => [$this->dueSuppliers(), $this->eraseSupplier(...)],
            'deleted_event_plans' => [$this->dueEventPlans(), fn (EventPlan $plan): bool => EventPlanDocumentService::erase(EventPlanDocumentService::folder($plan)) && $plan->forceDelete()], // files first: tried again when that fails
            'unused_plan_invites' => [EventPlanMember::query()->whereNull('user_id')->where('expires_at', '<=', now()->subDays(self::DELETED_PLAN_DAYS)), fn (EventPlanMember $invite): bool => (bool) $invite->delete()],
        ];
        $sessions = DB::table('sessions')->whereIn('user_id', User::onlyTrashed()->select('id'));

        if ($this->option('dry-run')) {
            $counts = array_map(fn (array $step) => $step[0]->count(), $steps) + ['sessions' => $sessions->count()];
            $this->info('Would erase: '.$this->summary($counts));

            return self::SUCCESS;
        }

        $counts = [];
        $failed = false;
        foreach ($steps as $name => [$due, $erase]) {
            $counts[$name] = 0;
            $due->clone()->select('id')->chunkById(100, function ($rows) use ($due, $erase, $name, &$counts, &$failed): void {
                foreach ($rows as $row) {
                    try {
                        // Read again under a lock: a report may have been filed since the list was made.
                        $done = DB::transaction(function () use ($due, $erase, $row): ?bool {
                            $locked = $due->clone()->whereKey($row->id)->lockForUpdate()->first();

                            return $locked === null ? null : $erase($locked);
                        });
                    } catch (Throwable $e) {
                        // One bad row must not keep all others; it stays due and is tried again tomorrow.
                        report($e);
                        $done = false;
                    }
                    $counts[$name] += $done === true ? 1 : 0;
                    $failed = $failed || $done === false;
                }
            });
        }
        $counts['sessions'] = $sessions->delete();
        if (array_sum($counts) > 0) {
            $audit->record('retention.purged', changes: $counts);
        }
        $this->info('Erased: '.$this->summary($counts));

        return $failed ? self::FAILURE : self::SUCCESS;
    }

    /** @return Builder<SupplierInquiry> */
    private function dueInquiries(): Builder
    {
        $before = LocalDate::now()->startOfDay()->subMonthsNoOverflow(self::EVENT_MONTHS);

        return SupplierInquiry::withTrashed()->whereNull('anonymized_at')
            ->where(fn (Builder $q) => $q->where('event_date', '<', $before->toDateString())
                ->orWhere(fn (Builder $undated) => $undated->whereNull('event_date')->where('created_at', '<', $before->copy()->utc())))
            ->whereNotIn('id', InquiryMessage::underReview('supplier_inquiry_id'));
    }

    private function eraseInquiry(SupplierInquiry $inquiry): bool
    {
        $inquiry->forceFill([
            'customer_user_id' => null, 'event_plan_id' => null, 'contact_name' => self::REMOVED, 'contact_email' => null, 'contact_mobile' => null,
            'preferred_contact_method' => null, 'contact_verified_at' => null, 'message' => self::REMOVED, 'ip_hash' => null,
            'anonymized_at' => now(),
        ])->save();
        // The rows stay: reply times and reports count them.
        InquiryMessage::withTrashed()->where('supplier_inquiry_id', $inquiry->id)->update(['sender_user_id' => null, 'body' => self::REMOVED]);
        SupplierQuotation::forgetCustomer(SupplierQuotation::query()->where('supplier_inquiry_id', $inquiry->id));

        return true;
    }

    /** @return Builder<EventRequest> */
    private function dueEventRequests(): Builder
    {
        // A request that is still live waits for `event-requests:expire`, which also ends its leads and proposals.
        return EventRequest::withTrashed()->whereNotNull('customer_user_id')
            ->where('event_date', '<', LocalDate::now()->subMonthsNoOverflow(self::EVENT_MONTHS)->toDateString())
            ->where(fn (Builder $q) => $q->whereNotIn('status', EventRequestStatus::LIVE)->orWhereNotNull('deleted_at'))
            ->whereNotIn('id', LeadDistribution::query()->select('event_request_id')->whereIn('id', InquiryMessage::underReview('lead_distribution_id')));
    }

    private function eraseEventRequest(EventRequest $request): bool
    {
        // Without the customer, a supplier who was shown the contact no longer sees it (SupplierLeadResource).
        $request->forceFill(['customer_user_id' => null, 'event_plan_id' => null, 'notes' => null, 'admin_note' => null])->save();
        $request->leadDistributions()->update(['contact_shared_by_user_id' => null]);
        $proposals = SupplierProposal::withTrashed()->where('event_request_id', $request->id);
        ProposalItem::query()->whereIn('supplier_proposal_id', $proposals->clone()->select('id'))->update(['description' => self::REMOVED]);
        SupplierQuotation::forgetCustomer(SupplierQuotation::query()->whereIn('supplier_proposal_id', $proposals->clone()->select('id')));
        $proposals->update(['title' => 'Proposal', 'summary' => null, 'exclusions' => null, 'terms_note' => null, 'decline_reason' => null]);
        InquiryMessage::withTrashed()->whereIn('lead_distribution_id', $request->leadDistributions()->select('id'))->update(['sender_user_id' => null, 'body' => self::REMOVED]);

        return true;
    }

    /** @return Builder<EventPlan> */
    private function dueEventPlans(): Builder
    {
        return EventPlan::onlyTrashed()->where('deleted_at', '<=', now()->subDays(self::DELETED_PLAN_DAYS))
            ->whereNotIn('id', EventPlanTemplate::query()->select('event_plan_id')
                ->whereIn('id', ContentReport::query()->select('event_plan_template_id')->whereNotNull('event_plan_template_id')->whereIn('status', self::OPEN_REPORT)));
    }

    /** @return Builder<Supplier> */
    private function dueSuppliers(): Builder
    {
        $open = fn (string $column) => ContentReport::query()->select($column)->whereNotNull($column)->whereIn('status', self::OPEN_REPORT);

        return Supplier::onlyTrashed()->whereNull('purged_at')
            ->where('deleted_at', '<=', now()->subDays(self::DELETED_BUSINESS_DAYS))
            ->whereNotIn('id', $open('supplier_id'))
            ->whereNotIn('id', PortfolioItem::withTrashed()->select('supplier_id')->whereIn('id', $open('portfolio_item_id')));
    }

    /**
     * The name, address on foreventsPh and category stay for billing, the audit log and customers' own history.
     * Verification evidence has its own rule (`verification:evidence-purge`).
     */
    private function eraseSupplier(Supplier $supplier): bool
    {
        $collections = [MediaCollection::Portfolio, MediaCollection::Logo, MediaCollection::Cover];
        foreach ($collections as $collection) {
            foreach (['local', 'public'] as $disk) {
                // Files first: a business whose files could not be deleted stays due and is tried again.
                if (! Storage::disk($disk)->deleteDirectory("suppliers/{$supplier->ulid}/{$collection->value}")) {
                    $this->warn("Could not delete the {$collection->value} files of supplier {$supplier->ulid}.");

                    return false;
                }
            }
        }
        try {
            MediaAsset::withTrashed()->where('supplier_id', $supplier->id)->whereIn('collection', $collections)->get()
                ->flatMap(fn (MediaAsset $asset) => DrivePhotos::ids($asset))->each(fn (string $id) => app(GoogleDrive::class)->delete($id));
        } catch (Throwable $exception) {
            report($exception);
            $this->warn("Could not delete the Google Drive photos of supplier {$supplier->ulid}.");

            return false;
        }
        MediaAsset::query()->where('supplier_id', $supplier->id)->whereIn('collection', $collections)->delete();
        PortfolioItem::withTrashed()->where('supplier_id', $supplier->id)->update(['caption' => null, 'alt_text' => null, 'external_video_url' => null]);
        PortfolioAlbum::withTrashed()->where('supplier_id', $supplier->id)->update(['title' => self::REMOVED, 'description' => null]);
        SupplierPackage::withTrashed()->where('supplier_id', $supplier->id)->forceDelete();
        SupplierService::withTrashed()->where('supplier_id', $supplier->id)->forceDelete();
        SupplierVerification::query()->where('supplier_id', $supplier->id)->where('is_disputed', false)->update(['supplier_note' => null]);
        $this->erasePosts($supplier);
        PromoDesign::query()->where('supplier_id', $supplier->id)->delete();
        SavedReply::query()->where('supplier_id', $supplier->id)->delete();
        SupplierQuotation::query()->where('supplier_id', $supplier->id)->delete();
        // Its private notes can name a customer, up to two years ahead.
        SupplierAvailabilityDate::query()->where('supplier_id', $supplier->id)->delete();
        SupplierInvite::query()->where('supplier_id', $supplier->id)->delete();
        $supplier->forceFill([
            'tagline' => null, 'description' => null, 'address_line' => null, 'show_address' => false,
            'public_email' => null, 'public_phone' => null, 'facebook_url' => null, 'instagram_url' => null,
            'tiktok_url' => null, 'website_url' => null, 'logo_media_asset_id' => null, 'cover_media_asset_id' => null,
            'purged_at' => now(),
        ])->saveQuietly();

        return true;
    }

    /**
     * Content Studio posts that name the business and were never published (WP-9.20): they cannot be used any more, and hold
     * its name, texts and photos. Published posts stay as the record of what was public; the owner decides about them.
     */
    private function erasePosts(Supplier $supplier): void
    {
        GeneratedContent::query()->whereJsonContains('supplier_ulids', $supplier->ulid)->whereDoesntHave('publications')
            ->each(function (GeneratedContent $post): void {
                Storage::disk('local')->deleteDirectory("content-studio/{$post->ulid}");
                $post->delete();
            });
    }

    /** @param array<string, int> $counts */
    private function summary(array $counts): string
    {
        return collect($counts)->map(fn (int $count, string $name) => $count.' '.str_replace('_', ' ', $name))->join(', ').'.';
    }
}
