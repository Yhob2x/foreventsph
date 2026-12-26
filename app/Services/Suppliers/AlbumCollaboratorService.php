<?php

namespace App\Services\Suppliers;

use App\Enums\CollaboratorStatus;
use App\Enums\SupplierStatus;
use App\Exceptions\ApiException;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioAlbumCollaborator;
use App\Models\Supplier;
use App\Models\User;
use App\Notifications\InAppNotice;
use App\Support\Audit\AuditLogger;
use App\Support\LocalDate;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;

/**
 * Event collaborators (WP-2.17). Every state change, its audit row and its in-app notice commit together.
 * The album owner invites and removes; the credited supplier accepts, declines or leaves. Neither side can
 * touch the album's content through this service.
 */
final class AlbumCollaboratorService
{
    /** Album fields whose change is worth telling accepted collaborators about. */
    public const NOTIFY_FIELDS = ['title', 'description', 'event_type_id', 'location_id', 'event_month', 'supplier_category_id'];

    public function __construct(private readonly AuditLogger $audit) {}

    public function invite(Supplier $owner, PortfolioAlbum $album, User $by, Supplier $guest, ?int $categoryId, ?string $roleLabel): PortfolioAlbumCollaborator
    {
        if ($owner->status === SupplierStatus::Suspended) {
            throw ApiException::supplierSuspended();
        }
        if ($guest->is($owner)) {
            throw ValidationException::withMessages(['supplier' => 'You cannot credit your own business.']);
        }
        if (! Supplier::query()->whereKey($guest->getKey())->publiclyEligible()->exists()) {
            throw ValidationException::withMessages(['supplier' => 'Only suppliers with a public profile can be credited.']);
        }

        return DB::transaction(function () use ($owner, $album, $by, $guest, $categoryId, $roleLabel) {
            PortfolioAlbum::query()->whereKey($album->getKey())->lockForUpdate()->firstOrFail();
            $row = $album->collaborators()->where('supplier_id', $guest->id)->first();
            if ($row !== null && in_array($row->status, [CollaboratorStatus::Pending, CollaboratorStatus::Accepted], true)) {
                throw ValidationException::withMessages(['supplier' => 'This supplier is already credited on this album.']);
            }
            // Only a refusal by the credited supplier leaves an answer date on a closed credit (see transition()).
            $again = $row?->responded_at?->copy()->setTimezone(LocalDate::TIMEZONE)->addDays(PortfolioAlbumCollaborator::COOLDOWN_DAYS)->startOfDay();
            if ($again?->isFuture()) {
                throw ValidationException::withMessages(['supplier' => "This supplier declined or left this credit. You can ask again from {$again->format('j F Y')}."]);
            }
            $active = $album->collaborators()->whereIn('status', [CollaboratorStatus::Pending, CollaboratorStatus::Accepted])->count();
            if ($active >= PortfolioAlbumCollaborator::MAX_PER_ALBUM) {
                throw ValidationException::withMessages(['supplier' => 'An album can credit up to '.PortfolioAlbumCollaborator::MAX_PER_ALBUM.' suppliers.']);
            }
            // A declined or removed credit is reopened on the same row: never a second one.
            $row ??= new PortfolioAlbumCollaborator;
            $row->forceFill([
                'portfolio_album_id' => $album->id, 'supplier_id' => $guest->id,
                'supplier_category_id' => $categoryId, 'role_label' => $roleLabel,
                'status' => CollaboratorStatus::Pending, 'invited_by_user_id' => $by->id, 'responded_at' => null,
            ])->save();
            $this->audit->record('supplier.collaborator.invited', $by, $row, changes: ['album' => $album->ulid, 'supplier' => $guest->ulid]);
            // What they would agree to: the album may already sell a whole event (WP-9.17).
            $package = $owner->packages()->where('is_active', true)->whereNotNull('full_event_type_id')->where('portfolio_album_id', $album->id)->value('name');
            // Taking an unanswered request back and sending it again must not ring every time.
            RateLimiter::attempt($this->noticeKey($row), 1, fn () => InAppNotice::toSupplier($guest, 'collaboration.invited', 'Collaboration request',
                "{$owner->name} credited you on “{$album->title}”. Accept to show it on your profile.".($package === null ? '' : " You then also show in the package “{$package}”."), 'portfolio'), PortfolioAlbumCollaborator::COOLDOWN_DAYS * 86400);

            return $row;
        });
    }

    public function remove(Supplier $owner, PortfolioAlbumCollaborator $row, User $by): void
    {
        $this->transition($row, $by, [CollaboratorStatus::Pending, CollaboratorStatus::Accepted, CollaboratorStatus::Declined], CollaboratorStatus::Removed, 'removed');
    }

    /** @param  'accept'|'decline'|'leave'  $action */
    public function respond(Supplier $guest, PortfolioAlbumCollaborator $row, User $by, string $action): PortfolioAlbumCollaborator
    {
        [$from, $to, $verb] = match ($action) {
            'accept' => [[CollaboratorStatus::Pending], CollaboratorStatus::Accepted, 'accepted'],
            'decline' => [[CollaboratorStatus::Pending], CollaboratorStatus::Declined, 'declined'],
            'leave' => [[CollaboratorStatus::Accepted], CollaboratorStatus::Removed, 'left'],
        };
        $row = $this->transition($row, $by, $from, $to, $verb);
        RateLimiter::clear($this->noticeKey($row)); // answered: a later request is news again
        $album = $row->album;
        if ($album !== null && $album->supplier !== null) {
            InAppNotice::toSupplier($album->supplier, "collaboration.{$verb}", 'Collaboration '.$verb,
                "{$guest->name} {$verb} the credit on “{$album->title}”.", 'portfolio');
        }

        return $row;
    }

    /** Called by PortfolioAlbumService after the owner edits an album's details. */
    public function albumUpdated(PortfolioAlbum $album, Supplier $owner): void
    {
        $album->collaborators()->where('status', CollaboratorStatus::Accepted)->with('supplier')->get()
            ->each(fn (PortfolioAlbumCollaborator $row) => InAppNotice::toSupplier($row->supplier, 'collaboration.album_updated', 'Credited album changed',
                "{$owner->name} changed the details of “{$album->title}”. You can leave the credit if it no longer fits.", 'portfolio'));
    }

    private function noticeKey(PortfolioAlbumCollaborator $row): string
    {
        return 'collaboration-invited:'.$row->id;
    }

    /**
     * `responded_at` is the credited supplier's own answer. The owner taking the credit off keeps the date of a
     * refusal, so the cooldown holds, and clears the date of an acceptance.
     *
     * @param  list<CollaboratorStatus>  $from
     */
    private function transition(PortfolioAlbumCollaborator $row, User $by, array $from, CollaboratorStatus $to, string $verb): PortfolioAlbumCollaborator
    {
        return DB::transaction(function () use ($row, $by, $from, $to, $verb) {
            $locked = PortfolioAlbumCollaborator::query()->whereKey($row->getKey())->lockForUpdate()->firstOrFail();
            if (! in_array($locked->status, $from, true)) {
                throw ValidationException::withMessages(['status' => 'This credit is '.$locked->status->value.'.']);
            }
            $old = $locked->status->value;
            $answered = match (true) {
                $verb !== 'removed' => now(),
                $locked->status === CollaboratorStatus::Declined => $locked->responded_at,
                default => null,
            };
            $locked->forceFill(['status' => $to, 'responded_at' => $answered])->save();
            $this->audit->record("supplier.collaborator.{$verb}", $by, $locked, changes: ['status' => ['from' => $old, 'to' => $to->value]]);

            return $locked;
        });
    }
}
