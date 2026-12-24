<?php

namespace App\Services\EventPlans;

use App\Enums\EventPlanVersionStatus;
use App\Enums\EventPlanVisibility;
use App\Exceptions\ApiException;
use App\Models\EventPlan;
use App\Models\EventPlanTemplate;
use App\Models\EventPlanTemplateVersion;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\Audit\AuditLogger;
use App\Support\Privacy\ContactMask;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Publishing a plan and moderating what was published (WP-6.1, ADR-0008). Readers see a fixed snapshot; editing
 * the plan changes nothing until its owner publishes again. Unlisted versions go live at once, public ones after
 * an admin approves them, and until then the version that is live stays. Taking a plan down stops new copies only.
 * Lock order everywhere: creator, plan, template, version.
 */
class EventPlanPublicationService
{
    public function __construct(
        private readonly EventPlanSnapshot $snapshots,
        private readonly EventPlanService $plans,
        private readonly AuditLogger $audit,
    ) {}

    /** @param  array{visibility: string, creator_name: string, include_budget: bool, include_suppliers: bool, include_inspiration: bool, cover?: ?string, preview_key: string}  $options */
    public function publish(EventPlan $plan, User $owner, array $options): EventPlanTemplate
    {
        return DB::transaction(function () use ($plan, $owner, $options): EventPlanTemplate {
            // Under the owner's row: an admin's suspension and this submission cannot pass each other. Shared, because
            // every change to a plan holds the plan while its activity row takes a shared lock on the person.
            $owner = User::query()->whereKey($owner->id)->sharedLock()->firstOrFail();
            if ($owner->plan_publishing_suspended_at !== null) {
                throw new ApiException(403, 'PUBLISHING_SUSPENDED', 'You cannot publish plans right now. Contact foreventsPh support if you think this is a mistake.');
            }
            $visibility = EventPlanVisibility::from($options['visibility']);
            $plan = EventPlan::query()->whereKey($plan->id)->lockForUpdate()->firstOrFail();
            $template = EventPlanTemplate::query()->where('event_plan_id', $plan->id)->lockForUpdate()->first();
            if ($template?->hidden_at !== null && $visibility !== EventPlanVisibility::Public) {
                throw new ApiException(409, 'PLAN_HIDDEN', 'An admin took this plan down. Fix it and publish it as public, so an admin can check it again.');
            }

            $snapshot = $this->snapshots->make($plan, $options);
            if (! hash_equals(EventPlanSnapshot::key($snapshot), $options['preview_key'])) {
                throw new ApiException(409, 'PLAN_CHANGED', 'The plan changed after your preview. Check the new preview before you publish.');
            }
            $this->refuseContactDetails($snapshot);

            $latest = $template?->versions()->first();
            if ($visibility === EventPlanVisibility::Public && $latest?->status === EventPlanVersionStatus::Pending && $latest->snapshot == $snapshot) {
                return $template; // sent twice: this version is already waiting
            }
            if ($template === null) {
                $template = new EventPlanTemplate;
                $template->forceFill([
                    // Without the title: the address stays when a title is refused or changed. The random part keeps an unlisted link from being guessed.
                    'slug' => $plan->eventType->slug.'-plan-'.Str::lower(Str::random(12)),
                    'event_plan_id' => $plan->id, 'owner_user_id' => $owner->id, 'visibility' => EventPlanVisibility::Private,
                    'creator_name' => $snapshot['creator_name'], 'title' => $plan->title, 'event_type_id' => $plan->event_type_id,
                ])->save();
            }
            $this->withdrawPending($template);
            $version = new EventPlanTemplateVersion;
            $version->forceFill([
                'event_plan_template_id' => $template->id,
                'version' => (int) $template->versions()->max('version') + 1,
                'visibility' => $visibility,
                'status' => $visibility === EventPlanVisibility::Public ? EventPlanVersionStatus::Pending : EventPlanVersionStatus::Unreviewed,
                'snapshot' => $snapshot,
                'submitted_by_user_id' => $owner->id,
                'consented_at' => now(),
            ])->save();
            if ($visibility === EventPlanVisibility::Unlisted) {
                $this->goLive($template, $version);
            }
            $this->plans->log($plan, $owner, $visibility === EventPlanVisibility::Public ? 'publication.submitted' : 'publication.unlisted');
            $this->audit->record('event_plan.published', $owner, $template, changes: ['version' => $version->version, 'visibility' => $visibility->value, 'status' => $version->status->value]);

            return $template;
        });
    }

    /** Also ends a waiting review. Nothing to do for a plan that was never published. */
    public function unpublish(EventPlan $plan, User $owner): void
    {
        DB::transaction(function () use ($plan, $owner): void {
            EventPlan::query()->whereKey($plan->id)->lockForUpdate()->firstOrFail(); // the activity row below needs it
            $template = EventPlanTemplate::query()->where('event_plan_id', $plan->id)->lockForUpdate()->first();
            if ($template === null) {
                return;
            }
            $before = $template->visibility;
            $withdrawn = $this->withdrawPending($template);
            if ($before === EventPlanVisibility::Private && $withdrawn === 0) {
                return;
            }
            $template->forceFill(['visibility' => EventPlanVisibility::Private, 'live_version_id' => null])->save();
            $this->plans->log($plan, $owner, 'publication.unpublished');
            $this->audit->record('event_plan.unpublished', $owner, $template, changes: ['visibility' => ['before' => $before->value, 'after' => 'private']]);
        });
    }

    /** @param  'approve'|'reject'  $decision */
    public function review(EventPlanTemplate $template, User $admin, int $versionNumber, string $decision, string $reason): void
    {
        DB::transaction(function () use ($template, $admin, $versionNumber, $decision, $reason): void {
            $template = $this->lock($template);
            // The number the admin read: a newer submission must be read before it can be approved.
            $version = $template->versions()->where('version', $versionNumber)->lockForUpdate()->firstOrFail();
            if ($version->status !== EventPlanVersionStatus::Pending) {
                throw new ApiException(409, 'PLAN_VERSION_CHANGED', 'This version is no longer waiting for a decision. Refresh to see the latest one.');
            }
            $approved = $decision === 'approve';
            $before = $this->state($template);
            $version->forceFill([
                'status' => $approved ? EventPlanVersionStatus::Approved : EventPlanVersionStatus::Rejected,
                'reviewed_by_user_id' => $admin->id, 'reviewed_at' => now(), 'review_reason' => $reason,
            ])->save();
            if ($approved) {
                $template->forceFill(['hidden_at' => null, 'hidden_reason' => null]);
                $this->goLive($template, $version);
            }
            $this->audit->record('event_plan.'.($approved ? 'approved' : 'rejected'), $admin, $template, $reason, [
                'version' => $version->version, 'review' => ['before' => 'pending', 'after' => $version->status->value],
                'status' => ['before' => $before, 'after' => $this->state($template)],
            ]);
            $approved
                ? $this->tell($template, 'event_plan.approved', 'Your plan is public', "\"{$version->snapshot['title']}\" is now in Discover Event Plans.")
                : $this->tell($template, 'event_plan.rejected', 'Your plan was not published', "\"{$version->snapshot['title']}\" was not approved. Reason: {$reason}");
        });
    }

    public function hide(EventPlanTemplate $template, User $admin, string $reason, ?string $note = null): void
    {
        DB::transaction(function () use ($template, $admin, $reason, $note): void {
            $template = $this->lock($template);
            if ($template->hidden_at !== null) {
                return;
            }
            $before = $this->state($template);
            $template->forceFill(['hidden_at' => now(), 'hidden_reason' => $reason])->save();
            $this->audit->record('event_plan.hidden', $admin, $template, $note ?? $reason, ['status' => ['before' => $before, 'after' => 'hidden']]);
            $this->tell($template, 'event_plan.hidden', 'Your published plan was taken down', "\"{$template->title}\" can no longer be seen or copied. Your own plan is unchanged. Reason: {$reason}");
        });
    }

    public function restore(EventPlanTemplate $template, User $admin, string $reason): void
    {
        DB::transaction(function () use ($template, $admin, $reason): void {
            $template = $this->lock($template);
            if ($template->hidden_at === null) {
                return;
            }
            $template->forceFill(['hidden_at' => null, 'hidden_reason' => null])->save();
            $this->audit->record('event_plan.restored', $admin, $template, $reason, ['status' => ['before' => 'hidden', 'after' => $this->state($template)]]);
            $this->tell($template, 'event_plan.restored', 'Your published plan is back', "\"{$template->title}\" can be seen again.");
        });
    }

    /** Stops someone from publishing, or allows it again. Plans that are already live stay until an admin hides them. */
    public function setPublishing(EventPlanTemplate $template, User $admin, bool $allowed, string $reason): void
    {
        DB::transaction(function () use ($template, $admin, $allowed, $reason): void {
            $creator = User::query()->whereKey($template->owner_user_id)->lockForUpdate()->firstOrFail();
            if ($allowed === ($creator->plan_publishing_suspended_at === null)) {
                return;
            }
            $creator->forceFill(['plan_publishing_suspended_at' => $allowed ? null : now()])->save();
            if (! $allowed) {
                EventPlanTemplate::query()->where('owner_user_id', $creator->id)->orderBy('id')->lockForUpdate()->get()->each(fn (EventPlanTemplate $t) => $this->withdrawPending($t));
            }
            [$before, $after] = $allowed ? ['suspended', 'allowed'] : ['allowed', 'suspended'];
            $this->audit->record($allowed ? 'event_plan.publishing_allowed' : 'event_plan.publishing_suspended', $admin, $template, $reason, [
                'user' => $creator->ulid, 'status' => ['before' => $before, 'after' => $after],
            ]);
            $allowed
                ? $this->tell($template, 'event_plan.publishing_allowed', 'You can publish plans again', 'You can publish your event plans again.')
                : $this->tell($template, 'event_plan.publishing_suspended', 'You can no longer publish plans', "Your own plans are unchanged. Reason: {$reason}");
        });
    }

    /** One word for admins: hidden, private, unlisted or public. */
    public function state(EventPlanTemplate $template): string
    {
        return $template->hidden_at !== null ? 'hidden' : $template->visibility->value;
    }

    private function goLive(EventPlanTemplate $template, EventPlanTemplateVersion $version): void
    {
        $snapshot = $version->snapshot;
        $template->forceFill([
            'visibility' => $version->visibility,
            'live_version_id' => $version->id,
            'published_at' => $template->published_at ?? now(),
            'supplier_category_count' => count(array_unique(array_filter(array_column($snapshot['suppliers'], 'supplier_category')))),
            'cover_portfolio_item_id' => $snapshot['cover_id'],
        ] + array_intersect_key($snapshot, array_flip(['creator_name', 'title', 'theme', 'event_type_id', 'location_id', 'guest_count', 'budget_total', 'currency'])))->save();
    }

    private function withdrawPending(EventPlanTemplate $template): int
    {
        return $template->versions()->where('status', EventPlanVersionStatus::Pending)->update(['status' => EventPlanVersionStatus::Withdrawn, 'updated_at' => now()]);
    }

    /** @param  array<string, mixed>  $snapshot */
    public function refuseContactDetails(array $snapshot): void
    {
        $errors = [];
        foreach (EventPlanSnapshot::texts($snapshot) as $field => $texts) {
            foreach ($texts as $text) {
                if (self::hasContactDetails($text)) {
                    $errors[$field] = 'Remove the phone number, email or link from "'.Str::limit($text, 60).'" before you publish.';
                    break;
                }
            }
        }
        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }

    /**
     * Stricter than ContactMask alone, because nobody reads an unlisted plan first: digits in other forms or with other
     * signs between them, and links. Dates, years and round amounts are taken out first, so they are never refused.
     * shortcut: best effort. Numbers in words, "(at)", names of social accounts and rare link endings pass; reports catch those.
     */
    private static function hasContactDetails(string $text): bool
    {
        $plain = preg_replace([
            '/[\p{Cf}\p{M}]+/u', '/[\p{Z}\t]+/u', '/\p{Pd}/u',
            '#\b(?:20\d\d-\d{1,2}-\d{1,2}|\d{1,2}/\d{1,2}/20\d\d|20\d\d ?- ?20\d\d|\d{1,2} ?- ?\d{1,2},? 20\d\d|[1-9]\d{0,3}000 ?- ?[1-9]\d{0,3}000)\b(?!-)#',
        ], ['', ' ', '-', ' x '], \Normalizer::normalize($text, \Normalizer::FORM_KC) ?: $text);

        return ContactMask::mask($plain) !== $plain
            // A mobile number with up to three other signs between its digits. Not ':', so a list of times is no number.
            || preg_match('/(?:\+?63|0)[^\p{L}\d:]{0,3}9(?:[^\p{L}\d:]{0,3}\d){9}(?!\d)/u', $plain) === 1
            || preg_match('#https?://|\bwww\.|\b[a-z0-9-]+(?: ?\. ?(?:com|net|org|ph)\b|\.[a-z]{2,}/\w)#i', $plain) === 1
            // Lower case only: "J.CO donuts" and "the venue.Site visit" are no links.
            || preg_match('#\b[A-Za-z0-9-]+\.(?:me|io|co|app|shop|site|link|info|biz|xyz|online|store|ly|gg|ee)\b#', $plain) === 1;
    }

    private function lock(EventPlanTemplate $template): EventPlanTemplate
    {
        return EventPlanTemplate::query()->whereKey($template->id)->lockForUpdate()->firstOrFail();
    }

    private function tell(EventPlanTemplate $template, string $type, string $title, string $body): void
    {
        $plan = $template->plan()->first();
        InAppNotice::toUser(User::find($template->owner_user_id), $type, $title, $body, $plan === null || $plan->trashed() ? '/account/plans' : "/account/plans/{$plan->ulid}/publish");
    }
}
