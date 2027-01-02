<?php

namespace App\Services\Suppliers;

use App\Enums\ContentReportReason;
use App\Enums\ContentReportStatus;
use App\Enums\ContentReportTarget;
use App\Enums\MediaCollection;
use App\Enums\MediaVisibility;
use App\Enums\ModerationActionType;
use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\VerificationStatus;
use App\Exceptions\ApiException;
use App\Models\ContentReport;
use App\Models\MediaAsset;
use App\Models\PlatformSetting;
use App\Models\Supplier;
use App\Models\SupplierVerification;
use App\Models\SupplierVerificationEvidence;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Policies\SupplierPolicy;
use App\Services\Moderation\ModerationActionService;
use App\Support\Audit\AuditLogger;
use App\Support\Suppliers\FacebookMessengerUrl;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

final class SupplierVerificationService
{
    /** BR-292. */
    public const EVIDENCE_RETENTION_DAYS = 90;

    /** Off until the owner of foreventsPh turns it on (WP-9.20): then an admin sees only submissions that need a person. */
    public const AUTO_PUBLISH_KEY = 'publication_automatic';

    public function __construct(
        private readonly AuditLogger $audit,
        private readonly SupplierPolicy $policy,
        private readonly PortfolioService $portfolio,
        private readonly ModerationActionService $decisions,
        private readonly ProfileCompleteness $completeness,
    ) {}

    public function submit(Supplier $supplier, User $user, array $data): SupplierVerification
    {
        if ($this->policy->role($user, $supplier)?->value !== 'owner') {
            abort(404);
        }

        if ($supplier->status === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }

        return DB::transaction(function () use ($supplier, $user, $data) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            $latest = $locked->verifications()->latest('id')->first();

            if ($latest?->status === VerificationStatus::Pending) {
                throw ValidationException::withMessages([
                    'verification' => 'Your evidence is already waiting for administrator review.',
                ]);
            }
            if ($latest?->status === VerificationStatus::Verified) {
                throw ValidationException::withMessages([
                    'verification' => 'This business is already verified.',
                ]);
            }

            $verification = new SupplierVerification;
            $verification->forceFill([
                'ulid' => (string) Str::ulid(),
                'supplier_id' => $locked->id,
                'status' => VerificationStatus::Pending,
                'submitted_by_user_id' => $user->id,
                'submitted_at' => now(),
                'supplier_note' => $data['supplier_note'] ?? null,
            ])->save();

            $count = 0;
            foreach ($data['evidence'] as $entry) {
                $asset = null;
                /** @var UploadedFile|null $file */
                $file = $entry['file'] ?? null;

                if ($file instanceof UploadedFile) {
                    $assetUlid = (string) Str::ulid();
                    $extension = strtolower($file->guessExtension() ?: 'bin');
                    $path = $file->storeAs(
                        "suppliers/{$locked->ulid}/verification/{$verification->ulid}/{$assetUlid}",
                        "evidence.{$extension}",
                        'local',
                    );
                    if (! $path) {
                        throw new \RuntimeException('Unable to store verification evidence.');
                    }
                    // A later failure rolls the rows back; the file must not stay behind, unseen by the purge.
                    DB::afterRollBack(fn () => Storage::disk('local')->delete($path));

                    $asset = new MediaAsset;
                    $asset->forceFill([
                        'ulid' => $assetUlid,
                        'supplier_id' => $locked->id,
                        'uploaded_by_user_id' => $user->id,
                        'collection' => MediaCollection::VerificationEvidence,
                        'disk' => 'local',
                        'path' => $path,
                        'visibility' => MediaVisibility::Private,
                        'mime_type' => $file->getMimeType(),
                        'size_bytes' => $file->getSize(),
                        'checksum_sha256' => hash_file('sha256', $file->getRealPath()),
                        'processing_status' => 'ready',
                    ])->save();
                }

                $evidence = new SupplierVerificationEvidence;
                $evidence->forceFill([
                    'supplier_verification_id' => $verification->id,
                    'evidence_type' => $entry['type'],
                    'url' => $entry['url'] ?? null,
                    'media_asset_id' => $asset?->id,
                    'note' => $entry['note'] ?? null,
                ])->save();
                $count++;
            }

            $locked->forceFill([
                'verification_status' => VerificationStatus::Pending,
            ])->save();

            $this->audit->record('supplier.verification.submitted', $user, $verification, changes: [
                'evidence_count' => $count,
                'file_count' => collect($data['evidence'])->filter(fn ($item) => ($item['file'] ?? null) instanceof UploadedFile)->count(),
                'link_count' => collect($data['evidence'])->filter(fn ($item) => filled($item['url'] ?? null))->count(),
            ]);

            return $verification->load('evidence.mediaAsset');
        });
    }

    /**
     * O-01 (owner decision 2026-12-24): the badge vouches for a name and a Facebook link, so a verified business that
     * changes either goes back to review. Any other published business lands in the content reports, because customers
     * could be sent to somebody posing as another business. Call it inside the transaction that locked and saved $supplier.
     *
     * @param  array{name: string, facebook_url: ?string}  $verifiedAs  the values before the edit
     */
    public function recheckAfterEdit(Supplier $supplier, User $user, array $verifiedAs): void
    {
        $changed = array_keys(array_filter([
            'name' => self::sameName($verifiedAs['name']) !== self::sameName($supplier->name),
            'Facebook link' => self::samePage($verifiedAs['facebook_url']) !== self::samePage($supplier->facebook_url),
        ]));
        if ($changed === []) {
            return;
        }
        if ($supplier->verification_status !== VerificationStatus::Verified) {
            // A paused business can come back by itself, so a change made meanwhile must be seen as well.
            if ($supplier->status === SupplierStatus::Published || $supplier->paused_at !== null) {
                $this->reportIdentityChange($supplier, $verifiedAs, $changed);
            }

            return;
        }

        $record = new SupplierVerification;
        $record->forceFill([
            'ulid' => (string) Str::ulid(),
            'supplier_id' => $supplier->id,
            'status' => VerificationStatus::Pending,
            'submitted_by_user_id' => $user->id,
            'submitted_at' => now(),
            // The reviewer sees the current values next to this, so a further edit needs no new record.
            'supplier_note' => "Automatic new check: this business was verified as “{$verifiedAs['name']}” with the Facebook link "
                .($verifiedAs['facebook_url'] ?? '(none)').'. The '.implode(' and the ', $changed).' changed after that.',
        ])->save();
        $supplier->forceFill(['verification_status' => VerificationStatus::Pending, 'verified_at' => null])->save();

        $this->audit->record('supplier.verification.recheck', $user, $record, changes: ['fields' => $changed]);
        InAppNotice::toSupplier($supplier, 'verification.pending', 'Verification is being checked again',
            "{$user->name} changed the ".implode(' and the ', $changed)." of {$supplier->name}. The Verified badge is hidden, and new event request leads may stop, until an admin approves the change.", 'verification');
    }

    /**
     * A content report without a reporter. The admin sees the current name and Page next to it, so while it is open
     * a further edit needs no second one: this one still says what the business was published as.
     *
     * @param  array{name: string, facebook_url: ?string}  $before
     * @param  list<string>  $changed
     */
    private function reportIdentityChange(Supplier $supplier, array $before, array $changed): void
    {
        $automatic = ['target_type' => ContentReportTarget::Supplier, 'supplier_id' => $supplier->id, 'reporter_user_id' => null, 'reporter_email' => null, 'reporter_ip_hash' => null];
        if (ContentReport::query()->where($automatic)->whereIn('status', [ContentReportStatus::Open, ContentReportStatus::InReview])->exists()) {
            return;
        }
        (new ContentReport)->forceFill($automatic + [
            'reason' => ContentReportReason::Impersonation,
            'status' => ContentReportStatus::Open,
            'details' => "Automatic check: this published business was “{$before['name']}” with the Facebook link "
                .($before['facebook_url'] ?? '(none)').'. The '.implode(' and the ', $changed)
                .' changed after that. Open “Review business” to compare the current details and see businesses with a similar name.',
        ])->save();
    }

    /**
     * Other businesses with the same Facebook link or public phone (O-01), or the same or a similar name: a hint for the
     * admin, never a block, because one owner may run several brands. The same photo file counts too (WP-9.20).
     *
     * @return list<array{id: string, name: string, status: string, same: list<string>, same_owner: bool}>
     */
    public function sharedContacts(Supplier $supplier): array
    {
        $page = self::pageUsername($supplier->facebook_url);
        $phone = (string) $supplier->public_phone;
        // shortcut: reads every name in PHP, fine for some thousand businesses; store a normalized name when there are more.
        // A suspended business its owner deleted counts too: starting again under the same name must not hide the suspension.
        $others = fn () => Supplier::withTrashed()->whereKeyNot($supplier->id)
            ->where(fn ($query) => $query->whereNull('deleted_at')->orWhere('status', SupplierStatus::Suspended));
        $lookalikes = $others()->pluck('name', 'id')
            ->filter(fn (string $name) => self::similarName($name, $supplier->name))->keys();
        $isOwner = fn ($members) => $members->where('supplier_users.role', SupplierMemberRole::Owner->value);
        $owners = $isOwner($supplier->members())->pluck('users.id');
        $pictures = [MediaCollection::Portfolio, MediaCollection::Logo, MediaCollection::Cover];
        $photoTwins = MediaAsset::query()->whereIn('collection', $pictures)->where('supplier_id', '!=', $supplier->id)
            ->whereIn('checksum_sha256', MediaAsset::query()->where('supplier_id', $supplier->id)->whereIn('collection', $pictures)->select('checksum_sha256'))
            ->distinct()->pluck('supplier_id');

        return $others()
            ->where(fn ($query) => $query->whereIn('id', $lookalikes->merge($photoTwins))
                ->orWhere(fn ($q) => $q->where('status', SupplierStatus::Suspended)->whereHas('members', fn ($members) => $isOwner($members)->whereIn('users.id', $owners)))
                ->when($page !== '', fn ($q) => $q->orWhereRaw("REPLACE(LOWER(facebook_url), '.', '') LIKE ?", ["%{$page}%"]))
                ->when($phone !== '', fn ($q) => $q->orWhere('public_phone', $phone)))
            ->withExists(['members as same_owner' => fn ($members) => $isOwner($members)->whereIn('users.id', $owners)])
            ->orderBy('name')
            ->get(['id', 'ulid', 'name', 'status', 'facebook_url', 'public_phone', 'deleted_at'])
            ->map(fn (Supplier $other) => [
                'id' => $other->ulid,
                'name' => $other->name.($other->trashed() ? ' (deleted by its owner)' : ''),
                'status' => $other->status->value,
                'same' => array_keys(array_filter([
                    'name' => $lookalikes->contains($other->id),
                    'Facebook link' => $page !== '' && self::pageUsername($other->facebook_url) === $page,
                    'phone' => $phone !== '' && $other->public_phone === $phone,
                    'photo' => $photoTwins->contains($other->id),
                    // An owner may run several businesses; one of them suspended is what the admin must know.
                    'owner' => $other->same_owner && $other->status === SupplierStatus::Suspended,
                ])),
                'same_owner' => (bool) $other->same_owner,
            ])
            // The LIKE also finds longer Page names and numbers. Several matches first, so a common name does not push out a real copy.
            ->filter(fn (array $other) => $other['same'] !== [])->sortByDesc(fn (array $other) => count($other['same']))->take(10)->values()->all();
    }

    /** The Page's name without dots and letter case, which Facebook ignores; '' without a usable Page. */
    private static function pageUsername(?string $url): string
    {
        return str_replace('.', '', mb_strtolower(Str::after(FacebookMessengerUrl::fromFacebookUrl($url) ?? '', 'https://m.me/')));
    }

    /** Letter case and spaces do not make another name. */
    private static function sameName(string $name): string
    {
        return mb_strtolower(Str::squish($name));
    }

    /** The same letters and digits, one inside the other, or one character apart ("Studio" and "Studlo"). */
    private static function similarName(string $a, string $b): bool
    {
        [$a, $b] = array_map(fn (string $name) => preg_replace('/[^\p{L}\p{N}]+/u', '', mb_strtolower(Str::ascii($name) ?: $name)), [$a, $b]);
        [$short, $long] = strlen($a) <= strlen($b) ? [$a, $b] : [$b, $a];

        // Below 8 characters a part or a single letter says little ("Events", "Studio").
        return $short !== '' && ($short === $long || (strlen($short) >= 8 && (str_contains($long, $short) || levenshtein($short, $long) <= 1)));
    }

    /** One Page has several addresses (www, m, with or without a slash). */
    private static function samePage(?string $url): string
    {
        return mb_strtolower(FacebookMessengerUrl::fromFacebookUrl($url) ?? (string) $url);
    }

    /** @param  array{name: ?string, facebook_url: ?string}|null  $seen  what the admin's page showed; a change since then stops the decision */
    public function decide(
        SupplierVerification $verification,
        User $admin,
        VerificationStatus $status,
        ?string $reason = null,
        ?array $seen = null,
    ): SupplierVerification {
        if (! in_array($status, [VerificationStatus::Verified, VerificationStatus::NeedsInfo, VerificationStatus::Rejected], true)) {
            throw new \InvalidArgumentException('Unsupported verification decision.');
        }

        $verificationId = $verification->getKey();

        return DB::transaction(function () use ($verificationId, $admin, $status, $reason, $seen) {
            $initial = SupplierVerification::query()->findOrFail($verificationId);
            $supplier = Supplier::query()->whereKey($initial->supplier_id)->lockForUpdate()->firstOrFail();
            $record = SupplierVerification::query()->whereKey($verificationId)->lockForUpdate()->firstOrFail();
            $latestId = $supplier->verifications()->latest('id')->value('id');

            if ($latestId !== $record->id) {
                throw ValidationException::withMessages(['status' => 'Only the latest verification submission can be reviewed.']);
            }
            if (! in_array($record->status, [VerificationStatus::Pending, VerificationStatus::NeedsInfo], true)) {
                throw ValidationException::withMessages(['status' => 'This verification is no longer awaiting review.']);
            }
            if ($seen !== null && $seen !== $supplier->only(['name', 'facebook_url'])) {
                throw ValidationException::withMessages(['status' => 'The business changed its name or Facebook link while you were reviewing. Check the new details, then decide again.']);
            }

            $previousStatus = $record->status->value;
            $record->forceFill([
                'status' => $status,
                'reviewed_by_user_id' => $admin->id,
                'reviewed_at' => now(),
                'decision_reason' => $reason,
                'evidence_purge_after' => now()->addDays(self::EVIDENCE_RETENTION_DAYS)->toDateString(),
            ])->save();

            $supplier->forceFill([
                'verification_status' => $status,
                'verified_at' => $status === VerificationStatus::Verified ? now() : null,
            ])->save();

            $this->audit->record('supplier.verification.'.$status->value, $admin, $record, reason: $reason, changes: [
                'status' => ['before' => $previousStatus, 'after' => $status->value],
                'evidence_count' => $record->evidence()->count(),
            ]);
            $this->notifyVerification($supplier, $status);

            return $record->load('evidence.mediaAsset', 'supplier');
        });
    }

    public function revoke(SupplierVerification $verification, User $admin, string $reason): SupplierVerification
    {
        $verificationId = $verification->getKey();

        return DB::transaction(function () use ($verificationId, $admin, $reason) {
            $initial = SupplierVerification::query()->findOrFail($verificationId);
            $supplier = Supplier::query()->whereKey($initial->supplier_id)->lockForUpdate()->firstOrFail();
            $record = SupplierVerification::query()->whereKey($verificationId)->lockForUpdate()->firstOrFail();
            $latestId = $supplier->verifications()->latest('id')->value('id');

            if ($latestId !== $record->id || $record->status !== VerificationStatus::Verified) {
                throw ValidationException::withMessages(['verification' => 'Only the latest verified record can be revoked.']);
            }

            $record->forceFill([
                'status' => VerificationStatus::Revoked,
                'reviewed_by_user_id' => $admin->id,
                'reviewed_at' => now(),
                'decision_reason' => $reason,
                'evidence_purge_after' => now()->addDays(self::EVIDENCE_RETENTION_DAYS)->toDateString(),
            ])->save();

            $supplier->forceFill([
                'verification_status' => VerificationStatus::Revoked,
                'verified_at' => null,
            ])->save();

            $this->audit->record('supplier.verification.revoked', $admin, $record, reason: $reason, changes: [
                'status' => ['before' => VerificationStatus::Verified->value, 'after' => VerificationStatus::Revoked->value],
            ]);
            $this->notifyVerification($supplier, VerificationStatus::Revoked);

            return $record->load('supplier');
        });
    }

    public function submitForPublication(Supplier $supplier, User $user): Supplier
    {
        if ($this->policy->role($user, $supplier)?->value !== 'owner') {
            abort(404);
        }

        return DB::transaction(function () use ($supplier, $user) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }
            if (! in_array($locked->status, [SupplierStatus::Draft, SupplierStatus::Rejected], true)) {
                throw ValidationException::withMessages(['status' => 'This business cannot be submitted for publication review in its current status.']);
            }
            if (! $user->hasVerifiedEmail()) {
                throw ValidationException::withMessages(['email' => 'Verify your email before submitting your business for review.']);
            }
            if (! $locked->categories()->where('supplier_categories.is_active', true)->exists()) {
                throw ValidationException::withMessages(['categories' => 'Add at least one active category before submitting.']);
            }
            if (! $locked->serviceAreas()->where('locations.is_active', true)->exists()) {
                throw ValidationException::withMessages(['service_areas' => 'Add at least one service area before submitting.']);
            }
            // Inquiries go to the supplier through Messenger (WP-1.10); owner decision 2026-12-20.
            if (FacebookMessengerUrl::fromFacebookUrl($locked->facebook_url) === null) {
                throw ValidationException::withMessages(['facebook_url' => 'Add the link of your Facebook Page or profile. Customers message you through Messenger, so it is required to publish.']);
            }
            // Owner decision 2026-12-30: these two instead of 3 photos of work (WP-9.12), which are now optional.
            if (! $this->completeness->hasProfileImages($locked)) {
                throw ValidationException::withMessages(['photos' => 'Add a profile picture and a cover photo before submitting. An image that is still processing does not count yet.']);
            }

            $before = $locked->status->value;
            $locked->forceFill([
                'status' => SupplierStatus::PendingReview,
                'submitted_at' => now(),
                'status_reason' => null,
            ])->save();
            $this->decisions->lift(ModerationActionType::BUSINESS_STATUS, ['supplier_id' => $locked->id]);

            $held = $this->heldForReview($locked, $before);
            $this->audit->record('supplier.publication.submitted', $user, $locked, changes: [
                'status' => ['before' => $before, 'after' => SupplierStatus::PendingReview->value],
                'held_for' => $held,
            ]);

            return $held === [] ? $this->publicationDecision($locked, null, 'publish') : $locked;
        });
    }

    /**
     * Why a submission waits for an admin; empty when it may go online by itself (WP-9.20). Everything a machine can check
     * was checked before. A business that was refused, or looks like another one, always gets a person.
     *
     * @return list<string>
     */
    private function heldForReview(Supplier $supplier, string $before): array
    {
        if (! PlatformSetting::valueOf(self::AUTO_PUBLISH_KEY, false)) {
            return ['automatic publishing is off'];
        }

        return array_values(array_filter([
            $before === SupplierStatus::Rejected->value ? 'an admin asked for changes before' : null,
            $supplier->verification_status === VerificationStatus::Revoked ? 'its verification was revoked' : null,
            $this->sharedContacts($supplier) !== [] ? 'it looks like another business' : null,
        ]));
    }

    /** The owner takes the profile offline for a while and brings it back, without an admin (WP-9.20). Nothing else changes. */
    public function setPaused(Supplier $supplier, User $owner, bool $pause): Supplier
    {
        return DB::transaction(function () use ($supplier, $owner, $pause) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            if ($locked->status === SupplierStatus::Suspended) {
                throw ApiException::supplierSuspended();
            }
            // An unpublished business without `paused_at` was taken offline by an admin, and only an admin brings it back.
            if ($pause ? $locked->status !== SupplierStatus::Published : ($locked->status !== SupplierStatus::Unpublished || $locked->paused_at === null)) {
                throw ValidationException::withMessages(['status' => $pause ? 'Only a published profile can be paused.' : 'This profile is not paused.']);
            }
            if (! $pause) {
                $this->assertPublishable($locked);
            }
            $before = $locked->status->value;
            $locked->forceFill(['status' => $pause ? SupplierStatus::Unpublished : SupplierStatus::Published, 'paused_at' => $pause ? now() : null])->save();
            $this->audit->record($pause ? 'supplier.paused' : 'supplier.resumed', $owner, $locked, changes: ['status' => ['before' => $before, 'after' => $locked->status->value]]);
            [$title, $body] = $pause
                ? ['Your profile is paused', "{$owner->name} took {$locked->name} offline. Customers cannot find it until the owner puts it back."]
                : ['Your profile is back online', "Customers can find {$locked->name} again."];
            InAppNotice::toSupplier($locked, $pause ? 'supplier.paused' : 'supplier.resumed', $title, $body, '');

            return $locked;
        });
    }

    /** The same conditions as Supplier::scopePubliclyEligible, or "published" would still be invisible. */
    private function assertPublishable(Supplier $supplier): void
    {
        $missing = array_keys(array_filter([
            'an active category' => ! $supplier->categories()->where('supplier_categories.is_active', true)->exists(),
            'an active service area' => ! $supplier->serviceAreas()->where('locations.is_active', true)->exists(),
            'a Facebook link' => FacebookMessengerUrl::fromFacebookUrl($supplier->facebook_url) === null,
        ]));
        if ($missing !== []) {
            throw ValidationException::withMessages(['supplier' => 'Before publication the business still needs '.implode(', ', $missing).'.']);
        }
    }

    /**
     * @param  ?User  $admin  null when the system publishes after its own checks
     * @param  ?string  $shownReason  what the supplier reads, when $reason is a note for admins only (content reports)
     * @param  array{name: ?string, facebook_url: ?string}|null  $seen  what the admin's page showed; a change since then stops a publication
     */
    public function publicationDecision(Supplier $supplier, ?User $admin, string $action, ?string $reason = null, ?string $shownReason = null, ?array $seen = null): Supplier
    {
        return DB::transaction(function () use ($supplier, $admin, $action, $reason, $shownReason, $seen) {
            $locked = Supplier::query()->whereKey($supplier->getKey())->lockForUpdate()->firstOrFail();
            $before = $locked->status->value;

            [$status, $auditAction] = match ($action) {
                'publish' => [SupplierStatus::Published, 'supplier.published'],
                'unpublish' => [SupplierStatus::Unpublished, 'supplier.unpublished'],
                'reject' => [SupplierStatus::Rejected, 'supplier.rejected'],
                'suspend' => [SupplierStatus::Suspended, 'supplier.suspended'],
                'reinstate' => [SupplierStatus::Unpublished, 'supplier.reinstated'],
                'reinstate_publish' => [SupplierStatus::Published, 'supplier.reinstated'],
                default => throw new \InvalidArgumentException('Unsupported publication action.'),
            };

            $allowed = match ($action) {
                'publish' => [SupplierStatus::PendingReview, SupplierStatus::Unpublished],
                // A paused one too, or its owner could put it back.
                'unpublish' => $locked->paused_at === null ? [SupplierStatus::Published] : [SupplierStatus::Unpublished],
                'reject' => [SupplierStatus::PendingReview],
                'suspend' => [SupplierStatus::Published, SupplierStatus::Unpublished, SupplierStatus::PendingReview],
                'reinstate', 'reinstate_publish' => [SupplierStatus::Suspended],
                default => [],
            };
            if (! in_array($locked->status, $allowed, true)) {
                throw ValidationException::withMessages(['status' => 'This business cannot take that publication action in its current status.']);
            }

            if ($status === SupplierStatus::Published) {
                if ($locked->paused_at !== null) {
                    throw ValidationException::withMessages(['status' => 'The owner paused this profile. Only the owner can put it back online.']);
                }
                $this->assertPublishable($locked);
                // The owner may have replaced an image while the profile waited, and the new one failed. Also one suspended before it was ever online.
                if (($locked->status === SupplierStatus::PendingReview || ($locked->status === SupplierStatus::Suspended && $locked->published_at === null)) && ! $this->completeness->hasProfileImages($locked)) {
                    throw ValidationException::withMessages(['supplier' => 'Before publication the business still needs a profile picture and a cover photo.']);
                }
                if ($seen !== null && $seen !== $locked->only(['name', 'facebook_url'])) {
                    throw ValidationException::withMessages(['status' => 'The business changed its name or Facebook link while you were reviewing. Check the new details, then decide again.']);
                }
            }

            $locked->forceFill([
                'status' => $status,
                'status_reason' => $reason,
                // First publication only: a reinstated business must not jump to the top of "Newest" or pass as new.
                'published_at' => $status === SupplierStatus::Published ? ($locked->published_at ?? now()) : $locked->published_at,
                'suspended_at' => $status === SupplierStatus::Suspended ? now() : null,
                'paused_at' => null, // an admin's decision replaces the owner's pause
            ])->save();
            // A suspended business's files leave the public disk, so photo links already shared stop working too.
            if ($action === 'suspend') {
                $this->portfolio->makeAllFilesPrivate($locked);
            } elseif ($before === SupplierStatus::Suspended->value) {
                $this->portfolio->makePublicFilesOnline($locked);
            }

            $this->audit->record($auditAction, $admin, $locked, reason: $reason, changes: [
                'status' => ['before' => $before, 'after' => $status->value],
            ]);
            // The members read the reason on their dashboard (BR-316), never in the notice (REQ-M19-02).
            $this->decisions->lift(ModerationActionType::BUSINESS_STATUS, ['supplier_id' => $locked->id]);
            $type = match ($action) {
                'reject' => ModerationActionType::BusinessRejected,
                'suspend' => ModerationActionType::BusinessSuspended,
                // A reinstated business stays offline, so it also has a reason and a way to ask for a review.
                'unpublish', 'reinstate' => ModerationActionType::BusinessUnpublished,
                default => null,
            };
            if ($type !== null) {
                $this->decisions->record($type, ['supplier_id' => $locked->id], $admin, $shownReason ?? (string) $reason);
            }
            [$title, $body] = match ($action) {
                'publish' => ['Your business is published', "{$locked->name} is now listed on foreventsPh."],
                'unpublish' => ['Your business was unpublished', "{$locked->name} is no longer listed on foreventsPh. The reason is on your dashboard."],
                'reject' => ['Publication not approved', "{$locked->name} was not approved for publication. The reason is on your dashboard. Update your profile and submit it again."],
                'suspend' => ['Your business is suspended', "{$locked->name} is suspended and hidden from foreventsPh. The reason is on your dashboard."],
                'reinstate' => ['Your business is reinstated', "{$locked->name} is no longer suspended. It stays unpublished until an admin publishes it again."],
                'reinstate_publish' => ['Your business is reinstated', "{$locked->name} is no longer suspended and is listed on foreventsPh again."],
            };
            InAppNotice::toSupplier($locked, $auditAction, $title, $body, '');

            return $locked;
        });
    }

    private function notifyVerification(Supplier $supplier, VerificationStatus $status): void
    {
        [$title, $body] = match ($status) {
            VerificationStatus::Verified => ['Your business is verified', "{$supplier->name} now shows the verified badge."],
            VerificationStatus::NeedsInfo => ['Verification needs more information', "An admin asked for more evidence for {$supplier->name}."],
            VerificationStatus::Rejected => ['Verification not approved', "The verification evidence for {$supplier->name} was not approved."],
            VerificationStatus::Revoked => ['Verification revoked', "{$supplier->name} no longer shows the verified badge."],
        };
        InAppNotice::toSupplier($supplier, 'verification.'.$status->value, $title, $body, 'verification');
    }
}
