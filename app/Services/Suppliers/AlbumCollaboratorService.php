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
use Illuminate\Support\Facades\DB;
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
            InAppNotice::toSupplier($guest, 'collaboration.invited', 'Collaboration request',
                "{$owner->name} credited you on “{$album->title}”. Accept to show it on your profile.", 'portfolio');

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

    /** @param  list<CollaboratorStatus>  $from */
    private function transition(PortfolioAlbumCollaborator $row, User $by, array $from, CollaboratorStatus $to, string $verb): PortfolioAlbumCollaborator
    {
        return DB::transaction(function () use ($row, $by, $from, $to, $verb) {
            $locked = PortfolioAlbumCollaborator::query()->whereKey($row->getKey())->lockForUpdate()->firstOrFail();
            if (! in_array($locked->status, $from, true)) {
                throw ValidationException::withMessages(['status' => 'This credit is '.$locked->status->value.'.']);
            }
            $old = $locked->status->value;
            $locked->forceFill(['status' => $to, 'responded_at' => now()])->save();
            $this->audit->record("supplier.collaborator.{$verb}", $by, $locked, changes: ['status' => ['from' => $old, 'to' => $to->value]]);

            return $locked;
        });
    }
}
