<?php

namespace App\Console\Commands;

use App\Enums\UserStatus;
use App\Models\ContentReport;
use App\Models\EventPlan;
use App\Models\EventPlanActivity;
use App\Models\EventPlanDocument;
use App\Models\EventPlanMember;
use App\Models\EventPlanTask;
use App\Models\EventRequest;
use App\Models\InquiryMessage;
use App\Models\LeadDistribution;
use App\Models\ModerationAction;
use App\Models\PortfolioItem;
use App\Models\SupplierInquiry;
use App\Models\SupplierInvite;
use App\Models\SupplierProposal;
use App\Models\SupplierQuotation;
use App\Models\SupportThread;
use App\Models\User;
use App\Services\EventPlans\EventPlanDocumentService;
use App\Services\Moderation\ContentReportService;
use App\Support\Audit\AuditLogger;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Throwable;

/**
 * Anonymizes accounts 30 days after their owner asked to delete them (REQ-M15-02), then soft-deletes them.
 * Audit rows keep only the anonymized user id.
 */
class PurgeDeletedAccounts extends Command
{
    protected $signature = 'account:purge-deleted';

    protected $description = 'Anonymize accounts whose deletion was requested 30 or more days ago';

    public function handle(AuditLogger $audit): int
    {
        $purged = $failed = 0;

        User::query()
            ->where('status', UserStatus::Deactivated)
            ->whereNotNull('deletion_requested_at')
            ->where('deletion_requested_at', '<=', now()->subDays(30))
            // The messages on offers go with the account, so an open report on one is decided first (WP-8.3).
            ->whereNotIn('id', EventRequest::withTrashed()->select('customer_user_id')->whereNotNull('customer_user_id')
                ->whereIn('id', LeadDistribution::query()->select('event_request_id')->whereIn('id', InquiryMessage::underReview('lead_distribution_id'))))
            ->orderBy('id')
            ->chunkById(50, function ($users) use (&$purged, &$failed, $audit): void {
                foreach ($users as $user) {
                    try {
                        DB::transaction(function () use ($user, $audit): void {
                            $user->profile()->delete();
                            $user->interests()->detach();
                            $user->favoriteSuppliers()->detach();
                            // Appreciations go with the account and stop counting (WP-2.3, data minimization).
                            $photoIds = DB::table('portfolio_appreciations')->where('user_id', $user->id)->pluck('portfolio_item_id');
                            DB::table('portfolio_appreciations')->where('user_id', $user->id)->delete();
                            PortfolioItem::withTrashed()->whereIn('id', $photoIds)->where('appreciations_count', '>', 0)->toBase()->decrement('appreciations_count');
                            // Q-05 (owner 2026-12-22, OD-11 review pending): suppliers keep the inquiry; only the account link goes.
                            SupplierInquiry::withTrashed()->where('customer_user_id', $user->id)->update(['customer_user_id' => null]);
                            // Messages follow their inquiry: the supplier keeps the thread, without who sent it (WP-2.6, OD-11 review pending).
                            InquiryMessage::withTrashed()->where('sender_user_id', $user->id)->update(['sender_user_id' => null]);
                            // Event requests go with the account (BR-291), and with them their leads, proposals and every
                            // contact share (WP-3.4), so no supplier can see this customer's contact afterwards.
                            // Requests of live accounts: `retention:purge`, 12 months after the event.
                            // Decided reports on their messages stay for moderation history, without the message.
                            $leads = LeadDistribution::query()->select('id')->whereIn('event_request_id', EventRequest::withTrashed()->select('id')->where('customer_user_id', $user->id));
                            ContentReport::query()->whereNotIn('status', ContentReportService::UNRESOLVED)
                                ->whereIn('inquiry_message_id', InquiryMessage::withTrashed()->select('id')->whereIn('lead_distribution_id', $leads))->update(['inquiry_message_id' => null]);
                            // Before the offers go: the link from a quotation to its offer is lost with them (WP-4.8).
                            SupplierQuotation::forgetCustomer(SupplierQuotation::query()->whereIn('supplier_proposal_id', SupplierProposal::withTrashed()->select('id')->whereIn('lead_distribution_id', $leads)));
                            EventRequest::withTrashed()->where('customer_user_id', $user->id)->forceDelete();
                            // Event plans go with the account, published versions included (WP-6.1). Copies other people made are
                            // theirs and stay, without this person's name or the title they gave the original.
                            $copies = EventPlan::withTrashed()->where('source_creator_id', $user->id);
                            EventPlanActivity::query()->where('action', 'plan.copied')->whereIn('event_plan_id', $copies->clone()->select('id'))->update(['subject' => null]);
                            $copies->toBase()->update(['source_creator_name' => null, 'source_title' => null, 'source_creator_id' => null]);
                            EventPlan::withTrashed()->where('owner_user_id', $user->id)->get()->each->forceDelete();
                            EventPlanMember::query()->where('user_id', $user->id)->orWhere('email', mb_strtolower($user->email))->delete();
                            SupplierInvite::query()->where('accepted_by_user_id', $user->id)->orWhere('email', mb_strtolower($user->email))->delete();
                            EventPlanTask::query()->where('assigned_user_id', $user->id)->update(['assigned_user_id' => null]);
                            EventPlanTask::query()->where('completed_by_user_id', $user->id)->update(['completed_by_user_id' => null]);
                            EventPlanActivity::query()->where('user_id', $user->id)->update(['user_id' => null]);
                            EventPlanDocument::query()->where('uploaded_by_user_id', $user->id)->update(['uploaded_by_user_id' => null]);
                            // Reports the user filed stay for moderation history, without who filed them (WP-2.9).
                            ContentReport::query()->where('reporter_user_id', $user->id)->update(['reporter_user_id' => null, 'reporter_email' => null]);
                            // Decisions about the account go with it; a review the user asked for a business stays, without who asked.
                            ModerationAction::query()->where('user_id', $user->id)->delete();
                            ModerationAction::query()->where('appealed_by_user_id', $user->id)->update(['appealed_by_user_id' => null]);
                            SupportThread::query()->where('user_id', $user->id)->get()->each(function (SupportThread $thread): void {
                                EventPlanDocumentService::erase($thread->folder());
                                $thread->delete();
                            });
                            $user->notifications()->delete();
                            $user->syncRoles([]);
                            $user->forceFill([
                                'name' => 'Deleted user',
                                'email' => "deleted-{$user->ulid}@deleted.invalid",
                                'google_id' => null,
                                'password' => null,
                                'remember_token' => null,
                            ])->save();
                            $user->delete();
                            $audit->record('account.purged', null, $user);
                        });
                        $purged++;
                    } catch (Throwable $e) {
                        report($e); // one account that fails must not keep the later ones waiting
                        $failed++;
                    }
                }
            });

        $this->info("Anonymized {$purged} deleted account(s).");

        return $failed === 0 ? self::SUCCESS : self::FAILURE;
    }
}
