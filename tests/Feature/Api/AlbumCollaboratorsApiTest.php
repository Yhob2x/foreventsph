<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierStatus;
use App\Models\AuditLog;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioAlbumCollaborator;
use App\Models\Supplier;
use App\Models\User;
use Database\Seeders\RoleSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** WP-2.17: album credits, owner side and credited supplier side. */
class AlbumCollaboratorsApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private Supplier $owner;

    private User $ownerUser;

    private PortfolioAlbum $album;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(RoleSeeder::class);
        $this->withHeaders(['Origin' => 'http://localhost:8000', 'Referer' => 'http://localhost:8000/']);
        $this->owner = $this->publicSupplier();
        $this->ownerUser = $this->supplierUser($this->owner);
        $this->album = PortfolioAlbum::forceCreate(['ulid' => (string) Str::ulid(), 'supplier_id' => $this->owner->id, 'title' => 'Santos wedding', 'visibility' => 'visible']);
    }

    private function supplierUser(Supplier $supplier): User
    {
        $user = $this->memberOf($supplier);
        $user->assignRole('supplier');

        return $user;
    }

    private function base(Supplier $supplier): string
    {
        return "/api/v1/supplier/businesses/{$supplier->ulid}";
    }

    private function invite(Supplier $guest, array $extra = [])
    {
        return $this->actingAs($this->ownerUser)->postJson($this->base($this->owner)."/albums/{$this->album->ulid}/collaborators", ['supplier' => $guest->ulid] + $extra);
    }

    public function test_owner_invites_several_suppliers_with_roles(): void
    {
        $florist = $this->publicSupplier();
        $floristUser = $this->supplierUser($florist);
        $caterer = $this->publicSupplier();

        $this->invite($florist, ['role' => 'Flowers'])->assertCreated()->assertJsonPath('data.status', 'pending')->assertJsonPath('data.role', 'Flowers');
        $this->invite($caterer, ['category' => 'photography'])->assertCreated()->assertJsonPath('data.role', 'Photography');

        $this->actingAs($this->ownerUser)->getJson($this->base($this->owner)."/albums/{$this->album->ulid}/collaborators")
            ->assertOk()->assertJsonCount(2, 'data');
        $this->assertSame(2, AuditLog::where('action', 'supplier.collaborator.invited')->count());
        $this->assertSame('collaboration.invited', $floristUser->notifications()->first()->data['type']);
    }

    public function test_duplicate_invite_is_rejected_and_reinvite_after_decline_reuses_the_row(): void
    {
        $guest = $this->publicSupplier();
        $guestUser = $this->supplierUser($guest);
        $id = $this->invite($guest)->assertCreated()->json('data.id');
        $this->invite($guest)->assertUnprocessable()->assertJsonValidationErrors('supplier', 'error.details');

        $this->actingAs($guestUser)->postJson($this->base($guest)."/collaborations/{$id}/decline")->assertOk()->assertJsonPath('data.status', 'declined');
        $this->invite($guest)->assertCreated()->assertJsonPath('data.id', $id)->assertJsonPath('data.status', 'pending');
        $this->assertSame(1, PortfolioAlbumCollaborator::count());
    }

    public function test_self_hidden_and_over_cap_invites_are_rejected(): void
    {
        $this->invite($this->owner)->assertUnprocessable();
        $this->invite($this->publicSupplier(published: false))->assertUnprocessable();
        $this->actingAs($this->ownerUser)->postJson($this->base($this->owner)."/albums/{$this->album->ulid}/collaborators", ['supplier' => (string) Str::ulid()])->assertUnprocessable();

        foreach (range(1, PortfolioAlbumCollaborator::MAX_PER_ALBUM) as $i) {
            $this->invite($this->publicSupplier())->assertCreated();
        }
        $this->invite($this->publicSupplier())->assertUnprocessable()->assertJsonValidationErrors('supplier', 'error.details');
    }

    public function test_credited_supplier_accepts_then_leaves_and_owner_is_told(): void
    {
        $guest = $this->publicSupplier();
        $guestUser = $this->supplierUser($guest);
        $id = $this->invite($guest)->json('data.id');

        $this->actingAs($guestUser)->getJson($this->base($guest).'/collaborations')->assertOk()
            ->assertJsonPath('data.0.status', 'pending')->assertJsonPath('data.0.owner.slug', $this->owner->slug)->assertJsonPath('data.0.album.title', 'Santos wedding');
        $this->actingAs($guestUser)->postJson($this->base($guest)."/collaborations/{$id}/leave")->assertUnprocessable();
        $this->actingAs($guestUser)->postJson($this->base($guest)."/collaborations/{$id}/accept")->assertOk()->assertJsonPath('data.status', 'accepted');
        $this->actingAs($guestUser)->postJson($this->base($guest)."/collaborations/{$id}/decline")->assertUnprocessable();
        $this->assertSame('collaboration.accepted', $this->ownerUser->notifications()->first()->data['type']);

        $this->actingAs($guestUser)->postJson($this->base($guest)."/collaborations/{$id}/leave")->assertOk()->assertJsonPath('data.status', 'removed');
        $this->assertSame(1, AuditLog::where('action', 'supplier.collaborator.left')->count());
        $this->actingAs($guestUser)->getJson($this->base($guest).'/collaborations')->assertJsonCount(0, 'data');
    }

    public function test_owner_removes_a_credit(): void
    {
        $guest = $this->publicSupplier();
        $id = $this->invite($guest)->json('data.id');

        $this->actingAs($this->ownerUser)->deleteJson($this->base($this->owner)."/albums/{$this->album->ulid}/collaborators/{$id}")->assertNoContent();
        $this->assertSame('removed', PortfolioAlbumCollaborator::first()->status->value);
        $this->assertSame(1, AuditLog::where('action', 'supplier.collaborator.removed')->count());
        $this->actingAs($this->ownerUser)->getJson($this->base($this->owner)."/albums/{$this->album->ulid}/collaborators")->assertJsonCount(0, 'data');
    }

    public function test_collaborator_cannot_edit_the_album_or_manage_its_credits(): void
    {
        $guest = $this->publicSupplier();
        $guestUser = $this->supplierUser($guest);
        $id = $this->invite($guest)->json('data.id');
        $this->actingAs($guestUser)->postJson($this->base($guest)."/collaborations/{$id}/accept")->assertOk();

        $this->actingAs($guestUser)->patchJson($this->base($this->owner)."/albums/{$this->album->ulid}", ['title' => 'Mine now'])->assertNotFound();
        $this->actingAs($guestUser)->deleteJson($this->base($this->owner)."/albums/{$this->album->ulid}")->assertNotFound();
        $this->actingAs($guestUser)->postJson($this->base($this->owner)."/albums/{$this->album->ulid}/collaborators", ['supplier' => $guest->ulid])->assertNotFound();
        $this->actingAs($guestUser)->deleteJson($this->base($this->owner)."/albums/{$this->album->ulid}/collaborators/{$id}")->assertNotFound();
        // The owner cannot answer on the credited supplier's behalf either.
        $this->actingAs($this->ownerUser)->postJson($this->base($guest)."/collaborations/{$id}/leave")->assertNotFound();
        $this->assertSame('Santos wedding', $this->album->fresh()->title);
    }

    public function test_album_detail_change_notifies_accepted_collaborators_only(): void
    {
        $accepted = $this->publicSupplier();
        $acceptedUser = $this->supplierUser($accepted);
        $pending = $this->publicSupplier();
        $pendingUser = $this->supplierUser($pending);
        $id = $this->invite($accepted)->json('data.id');
        $this->invite($pending);
        $this->actingAs($acceptedUser)->postJson($this->base($accepted)."/collaborations/{$id}/accept");

        $this->actingAs($this->ownerUser)->patchJson($this->base($this->owner)."/albums/{$this->album->ulid}", ['title' => 'Santos–Reyes wedding'])->assertOk();

        $this->assertSame(1, $acceptedUser->notifications()->where('data', 'like', '%collaboration.album_updated%')->count());
        $this->assertSame(0, $pendingUser->notifications()->where('data', 'like', '%collaboration.album_updated%')->count());
    }

    public function test_search_lists_public_suppliers_except_self(): void
    {
        $other = $this->publicSupplier(attributes: ['name' => 'Bloom Florals']);
        $this->publicSupplier(published: false, attributes: ['name' => 'Bloom Hidden']);

        $this->actingAs($this->ownerUser)->getJson($this->base($this->owner).'/collaborator-search?q=Bloom&category=photography')
            ->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('data.0.id', $other->ulid)
            ->assertJsonMissingPath('data.0.email');
        $this->actingAs($this->ownerUser)->getJson($this->base($this->owner).'/collaborator-search?q='.urlencode($this->owner->name))
            ->assertJsonMissing(['id' => $this->owner->ulid]);
    }

    public function test_suspended_owner_cannot_invite(): void
    {
        $this->owner->forceFill(['status' => SupplierStatus::Suspended])->save();

        $this->invite($this->publicSupplier())->assertStatus(409);
        $this->assertSame(0, PortfolioAlbumCollaborator::count());
    }
}
