<?php

namespace App\Http\Controllers\Api;

use App\Enums\EventRequestStatus;
use App\Enums\InquiryStatus;
use App\Enums\UserStatus;
use App\Exceptions\ApiException;
use App\Http\Controllers\Controller;
use App\Http\Requests\Api\Account\DeleteAccountRequest;
use App\Http\Requests\Api\Account\UpdateAccountRequest;
use App\Http\Resources\MeResource;
use App\Models\ContentReport;
use App\Models\EventPlan;
use App\Models\EventPlanMember;
use App\Models\EventRequest;
use App\Models\InquiryMessage;
use App\Models\LeadDistribution;
use App\Models\ModerationAction;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierProposal;
use App\Models\SupportAttachment;
use App\Models\SupportMessage;
use App\Models\SupportThread;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Services\Moderation\ModerationActionService;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Notifications\DatabaseNotification;
use Illuminate\Support\Arr;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\DB;

/**
 * The signed-in user's own account (REQ-M15-02): edit profile, export my data, delete account.
 */
class AccountController extends Controller
{
    public function __construct(private readonly AuditLogger $audit) {}

    public function update(UpdateAccountRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        DB::transaction(function () use ($request, $user): void {
            $user->forceFill(['name' => $request->validated('name')])->save();
            $profile = $user->profile()->firstOrNew();
            if ($profile->mobile_number !== $request->validated('mobile_number')) {
                $profile->forceFill(['mobile_number' => $request->validated('mobile_number'), 'mobile_verified_at' => null]);
            }
            $profile->save();
        });

        return MeResource::make($user->load(['roles', 'suppliers', 'profile']))->response();
    }

    public function export(Request $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user()->load(['roles', 'suppliers', 'profile', 'interests']);
        $this->audit->record('account.data_exported', $user, $user);

        $data = [
            'exported_at' => now()->toIso8601String(),
            'account' => [
                'id' => $user->ulid,
                'name' => $user->name,
                'email' => $user->email,
                'email_verified_at' => $user->email_verified_at?->toIso8601String(),
                'roles' => $user->getRoleNames()->values()->all(),
                'created_at' => $user->created_at?->toIso8601String(),
                'last_login_at' => $user->last_login_at?->toIso8601String(),
            ],
            'profile' => [
                'mobile_number' => $user->profile?->mobile_number,
                'locale' => $user->profile?->locale,
            ],
            'interests' => $user->interests->pluck('name')->values()->all(),
            'favorites' => $user->favoriteSuppliers()->withTrashed()->orderByPivot('created_at', 'desc')->get()
                ->map(fn (Supplier $supplier) => [
                    'name' => $supplier->name,
                    'slug' => $supplier->slug,
                    'saved_at' => $supplier->pivot->created_at?->toIso8601String(),
                ])->values()->all(),
            // Photos the user appreciated (WP-2.3), newest first.
            'appreciations' => DB::table('portfolio_appreciations')
                ->join('portfolio_items', 'portfolio_items.id', '=', 'portfolio_appreciations.portfolio_item_id')
                ->join('suppliers', 'suppliers.id', '=', 'portfolio_items.supplier_id')
                ->where('portfolio_appreciations.user_id', $user->id)
                ->orderByDesc('portfolio_appreciations.id')
                ->get(['portfolio_items.ulid', 'suppliers.name', 'portfolio_appreciations.created_at'])
                ->map(fn ($row) => [
                    'photo_id' => $row->ulid,
                    'supplier' => $row->name,
                    'appreciated_at' => $row->created_at ? Carbon::parse($row->created_at)->toIso8601String() : null,
                ])->values()->all(),
            // Inquiries the user sent while signed in (WP-2.6): what they entered, and the messages of both sides.
            'inquiries' => SupplierInquiry::query()->where('customer_user_id', $user->id)
                ->with(['eventType', 'location', 'supplier' => fn ($q) => $q->withTrashed(), 'messages' => fn ($q) => $q->withTrashed()->orderBy('created_at')->orderBy('id')])
                ->orderByDesc('created_at')->orderByDesc('id')->get()
                ->map(fn (SupplierInquiry $inquiry) => [
                    'id' => $inquiry->ulid,
                    'supplier' => $inquiry->supplier?->name,
                    'contact_name' => $inquiry->contact_name,
                    'contact_email' => $inquiry->contact_email,
                    'contact_mobile' => $inquiry->contact_mobile,
                    'event_type' => $inquiry->eventType?->name,
                    'event_date' => $inquiry->event_date?->toDateString(),
                    'event_time' => $inquiry->event_time,
                    'location' => $inquiry->location?->name,
                    'guest_count' => $inquiry->guest_count,
                    'budget' => $inquiry->budget,
                    'message' => $inquiry->message,
                    'status' => $inquiry->is_spam_flagged ? InquiryStatus::New->value : $inquiry->status?->value,
                    'sent_at' => $inquiry->created_at?->toIso8601String(),
                    'messages' => $inquiry->messages->map(fn (InquiryMessage $message) => $this->exportedMessage($message, $user))->values()->all(),
                ])->values()->all(),
            // Event requests (WP-2.5): what the customer entered, the consent time and the status.
            'event_requests' => $user->eventRequests()->with(['eventType', 'location', 'categories', 'leadDistributions' => fn ($q) => $q->withOffer()->orderBy('id')->with([
                'category', 'supplier' => fn ($s) => $s->withTrashed(), 'proposals' => fn ($p) => $p->whereNotNull('sent_at')->orderBy('id'), 'messages' => fn ($m) => $m->withTrashed()->orderBy('created_at')->orderBy('id'),
            ])])
                ->orderByDesc('created_at')->orderByDesc('id')->get()
                ->map(fn (EventRequest $eventRequest) => [
                    'id' => $eventRequest->ulid,
                    'event_type' => $eventRequest->eventType?->name,
                    'event_date' => $eventRequest->event_date?->toDateString(),
                    'event_time' => $eventRequest->event_time,
                    'location' => $eventRequest->location?->name,
                    'guest_count' => $eventRequest->guest_count,
                    'budget_total' => $eventRequest->budget_total,
                    'services' => $eventRequest->categories->pluck('name')->values()->all(),
                    'notes' => $eventRequest->notes,
                    // Same as the Account list: a spam rejection reads as closed.
                    'status' => ($eventRequest->status === EventRequestStatus::RejectedSpam ? EventRequestStatus::Closed : $eventRequest->status)->value,
                    'consent_given_at' => $eventRequest->consent_given_at?->toIso8601String(),
                    'open_to_applications' => $eventRequest->open_to_applications,
                    'applications_consent_given_at' => $eventRequest->applications_consent_given_at?->toIso8601String(),
                    'submitted_at' => $eventRequest->created_at?->toIso8601String(),
                    // What suppliers offered, and the messages of both sides (WP-8.3).
                    'offers' => $eventRequest->leadDistributions->map(fn (LeadDistribution $lead) => [
                        'supplier' => $lead->supplier?->name,
                        'service' => $lead->category?->name,
                        'proposals' => $lead->proposals->map(fn (SupplierProposal $proposal) => ['title' => $proposal->title, 'summary' => $proposal->summary, 'total' => $proposal->total_amount, 'status' => $proposal->status->value, 'sent_at' => $proposal->sent_at->toIso8601String()])->all(),
                        'messages' => $lead->messages->map(fn (InquiryMessage $message) => $this->exportedMessage($message, $user))->all(),
                    ])->values()->all(),
                ])->values()->all(),
            // Plans of other people the user takes part in: by name only.
            'joined_plans' => EventPlanMember::query()->where('user_id', $user->id)->whereHas('plan', fn ($q) => $q->where('owner_user_id', '!=', $user->id))->with('plan')->get()
                ->map(fn (EventPlanMember $member) => ['title' => $member->plan->title, 'role' => $member->role->value])->all(),
            // Event plans the user owns (WP-6.1), with everything written in them; other people by name only.
            'event_plans' => $user->eventPlans()->with(['eventType', 'location', 'members.user', 'tasks', 'budgetItems', 'milestones', 'runSheetItems', 'payments', 'guests', 'documents', 'planSuppliers.supplier', 'inspirations.portfolioItem' => fn ($q) => $q->withTrashed(), 'template'])
                ->orderByDesc('id')->get()->map(fn (EventPlan $plan) => [
                    'id' => $plan->ulid,
                    'title' => $plan->title,
                    'event_type' => $plan->eventType->name,
                    'theme' => $plan->theme,
                    'style' => $plan->style,
                    'setting' => $plan->setting?->value,
                    'colors' => $plan->colors ?? [],
                    'description' => $plan->description,
                    'event_date' => $plan->event_date?->toDateString(),
                    'event_time' => $plan->event_time,
                    'location' => $plan->location?->name,
                    'venue_name' => $plan->venue_name,
                    'guest_count' => $plan->guest_count,
                    'budget_total' => $plan->budget_total,
                    'is_budget_flexible' => $plan->is_budget_flexible,
                    'copied_from' => $plan->source_title,
                    'published_as' => $plan->template?->live_version_id === null ? null : $plan->template->visibility->value,
                    'people' => $plan->members->map(fn ($m) => ['name' => $m->user?->name, 'invited_email' => $m->user_id === null ? $m->email : null, 'role' => $m->role->value])->all(),
                    'tasks' => $plan->tasks->map(fn ($t) => ['category' => $t->category, 'title' => $t->title, 'priority' => $t->priority->value, 'notes' => $t->notes, 'due_date' => $t->due_date?->toDateString(), 'completed_at' => $t->completed_at?->toIso8601String()])->all(),
                    'budget' => $plan->budgetItems->map(fn ($b) => ['name' => $b->name, 'planned_amount' => $b->planned_amount, 'quoted_amount' => $b->quoted_amount, 'actual_amount' => $b->actual_amount, 'payment_status' => $b->payment_status->value, 'quote_notes' => $b->quote_notes])->all(),
                    'timeline' => $plan->milestones->map(fn ($m) => ['kind' => $m->kind->value, 'title' => $m->title, 'notes' => $m->notes, 'due_date' => $m->due_date?->toDateString(), 'is_confirmed' => $m->is_confirmed])->all(),
                    'event_day' => $plan->runSheetItems->map(fn ($r) => ['starts_at' => $r->starts_at, 'ends_at' => $r->ends_at, 'is_next_day' => $r->is_next_day, 'title' => $r->title, 'responsible' => $r->responsible, 'location' => $r->location, 'notes' => $r->notes])->all(),
                    'guests' => $plan->guests->map(fn ($g) => ['name' => $g->name, 'group' => $g->group_name, 'seats' => $g->seats, 'reply' => $g->reply->value, 'dietary' => $g->dietary, 'table' => $g->table_name, 'notes' => $g->notes, 'attended_at' => $g->attended_at?->toIso8601String()])->all(),
                    'payments' => $plan->payments->map(fn ($p) => ['description' => $p->description, 'amount' => $p->amount, 'paid_on' => $p->paid_on->toDateString(), 'notes' => $p->notes])->all(),
                    // The files themselves are downloaded from the plan.
                    'documents' => $plan->documents->map(fn ($d) => ['name' => $d->fileName(), 'category' => $d->category->value, 'size_bytes' => $d->size_bytes, 'uploaded_at' => $d->created_at?->toIso8601String()])->all(),
                    'suppliers' => $plan->planSuppliers->map(fn ($s) => ['name' => $s->knownName(), 'status' => $s->status->value, 'notes' => $s->notes])->all(),
                    'inspirations' => $plan->inspirations->map(fn ($i) => ['title' => $i->title, 'group' => $i->group_name, 'notes' => $i->notes, 'link_url' => $i->link_url, 'photo_id' => $i->portfolioItem?->ulid])->all(),
                    'created_at' => $plan->created_at?->toIso8601String(),
                ])->values()->all(),
            // Contact shares (WP-3.4): which supplier can see the account contact, since when, why, and the consent wording version.
            'contact_shares' => LeadDistribution::query()->whereNotNull('contact_shared_at')
                ->whereHas('eventRequest', fn ($q) => $q->where('customer_user_id', $user->id))
                ->with(['eventRequest', 'supplier' => fn ($q) => $q->withTrashed(), 'shareConsentText'])
                ->orderByDesc('contact_shared_at')->orderByDesc('id')->get()
                ->map(fn (LeadDistribution $lead) => [
                    'event_request_id' => $lead->eventRequest->ulid,
                    'supplier' => $lead->supplier?->name,
                    'reason' => $lead->contact_shared_via->value,
                    'shared_at' => $lead->contact_shared_at->toIso8601String(),
                    'consent_version' => $lead->shareConsentText?->version,
                ])->values()->all(),
            // In-app notifications (WP-2.7): the same display-safe fields as the notifications page.
            'notifications' => $user->notifications()->get()->map(fn (DatabaseNotification $n) => [
                'type' => (string) ($n->data['type'] ?? ''),
                'title' => (string) ($n->data['title'] ?? ''),
                'body' => (string) ($n->data['body'] ?? ''),
                'read_at' => $n->read_at?->toIso8601String(),
                'created_at' => $n->created_at?->toIso8601String(),
            ])->values()->all(),
            // Content reports the user filed while signed in (WP-2.11): what they entered and the status; never the admin's note.
            'content_reports' => ContentReport::query()->where('reporter_user_id', $user->id)
                ->with(['supplier' => fn ($q) => $q->withTrashed(), 'portfolioItem' => fn ($q) => $q->withTrashed(), 'inquiryMessage' => fn ($q) => $q->withTrashed(), 'eventPlanTemplate'])
                ->orderByDesc('created_at')->orderByDesc('id')->get()
                ->map(fn (ContentReport $report) => [
                    'id' => $report->ulid,
                    'target_type' => $report->target_type->value,
                    'supplier' => $report->supplier?->name,
                    'photo_id' => $report->portfolioItem?->ulid,
                    'message_id' => $report->inquiryMessage?->ulid,
                    'event_plan' => $report->eventPlanTemplate?->title,
                    'reason' => $report->reason->value,
                    'details' => $report->details,
                    'reporter_email' => $report->reporter_email,
                    'status' => $report->status->value,
                    'reported_at' => $report->created_at?->toIso8601String(),
                ])->values()->all(),
            // Support tickets (WP-9.18), both sides; never which admin answered, and never the admins' internal notes.
            'support_tickets' => SupportThread::query()->where('user_id', $user->id)->with(['publicMessages' => fn ($q) => $q->orderBy('id'), 'publicMessages.attachments'])->orderBy('id')->get()
                ->map(fn (SupportThread $thread) => [
                    'number' => $thread->ticket_number, 'category' => $thread->category->value, 'subject' => $thread->subject,
                    'status' => $thread->status->value, 'opened_at' => $thread->created_at?->toIso8601String(),
                    'messages' => $thread->publicMessages->map(fn (SupportMessage $message) => [
                        'from' => $message->from_admin ? 'foreventsPh' : 'you', 'body' => $message->body, 'sent_at' => $message->created_at?->toIso8601String(),
                        'files' => $message->attachments->map(fn (SupportAttachment $file) => $file->fileName())->all(),
                    ])->all(),
                ])->all(),
            // Decisions about the account, and the reviews this user asked for (BR-316, BR-317).
            // A person who left the business keeps only their own message.
            'decisions' => ModerationAction::query()->with(['portfolioItem', 'supplier' => fn ($q) => $q->withTrashed()])
                ->where(fn ($q) => $q->where('user_id', $user->id)->orWhere('appealed_by_user_id', $user->id))->latest('id')->get()
                ->map(fn (ModerationAction $action) => $action->supplier_id === null || $user->suppliers->contains('id', $action->supplier_id)
                    ? [
                        'supplier' => $action->supplier?->name,
                        ...Arr::except(ModerationActionService::present($action), 'can_ask_review'),
                        'ended_at' => $action->lifted_at?->toIso8601String(),
                    ]
                    : [
                        'supplier' => $action->supplier?->name,
                        'type' => $action->type->value,
                        'review' => ['message' => $action->appeal, 'sent_at' => $action->appealed_at?->toIso8601String()],
                    ])->values()->all(),
            'businesses' => $user->suppliers->map(fn (Supplier $supplier) => [
                'id' => $supplier->ulid,
                'name' => $supplier->name,
                'role' => $supplier->pivot->role->value,
            ])->values()->all(),
        ];

        return response()->json(['data' => $data])
            ->header('Content-Disposition', 'attachment; filename="foreventsph-my-data.json"');
    }

    /** @return array<string, mixed> */
    private function exportedMessage(InquiryMessage $message, User $user): array
    {
        return [
            'id' => $message->ulid,
            'from' => $message->sender_role->value,
            // A removed message keeps its text here only for the person who wrote it.
            'body' => $message->trashed() && $message->sender_user_id !== $user->id ? null : $message->body,
            'removed' => $message->trashed(),
            'sent_at' => $message->created_at?->toIso8601String(),
        ];
    }

    /**
     * Deactivates the account now; account:purge-deleted anonymizes it after 30 days (REQ-M15-02).
     */
    public function destroy(DeleteAccountRequest $request): JsonResponse
    {
        /** @var User $user */
        $user = $request->user();

        if ($user->suppliers()->exists()) {
            throw new ApiException(409, 'SUPPLIER_ACCOUNT', 'This account manages a supplier business. Delete the business first: on your business profile, open Edit profile info and use Delete business at the end. Only the owner can delete a business.');
        }
        if ($user->hasAnyRole(['admin', 'super_admin'])) {
            throw new ApiException(409, 'ADMIN_ACCOUNT', 'Admin accounts cannot be deleted here.');
        }

        DB::transaction(function () use ($user): void {
            $user->forceFill(['status' => UserStatus::Deactivated, 'deletion_requested_at' => now()])->save();
            // WP-3.6: live requests end at the deletion request, so their leads and pending proposals expire now
            // (EventRequest::booted) instead of staying visible to suppliers until the purge 30 days later.
            $user->eventRequests()->whereIn('status', EventRequestStatus::LIVE)->lockForUpdate()->get()
                ->each(fn (EventRequest $request) => $request->forceFill(['status' => EventRequestStatus::Cancelled])->save());
            // The purge takes their plans along, so people they shared one with hear it while they can still open it.
            $last = LocalDate::now()->addDays(30)->format('F j, Y');
            foreach (EventPlan::query()->where('owner_user_id', $user->id)->with(['members' => fn ($q) => $q->accepted()->with('user')])->get() as $plan) {
                foreach ($plan->members as $member) {
                    InAppNotice::toUser($member->user, 'event_plan.owner_leaving', 'A shared plan will be deleted',
                        "The owner of \"{$plan->title}\" is closing their account. The plan is deleted on {$last}. Save what you need before then.", "/account/plans/{$plan->ulid}");
                }
            }
            $this->audit->record('account.deletion_requested', $user, $user);
        });

        Auth::guard('web')->logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return response()->json(null, 204);
    }
}
