<?php

namespace Tests\Feature\Api;

use App\Enums\CollaboratorStatus;
use App\Enums\SupplierStatus;
use App\Models\PortfolioAlbum;
use App\Models\PortfolioAlbumCollaborator;
use App\Models\Supplier;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** WP-2.17: only accepted credits of public suppliers show on albums, the feed and the credited profile. */
class AlbumCollaboratorsPublicApiTest extends TestCase
{
    use PublicPortfolioFixtures, RefreshDatabase;

    private Supplier $owner;

    private PortfolioAlbum $album;

    protected function setUp(): void
    {
        parent::setUp();
        $this->owner = $this->publicSupplier(attributes: ['name' => 'Santos Photo']);
        $this->album = PortfolioAlbum::forceCreate(['ulid' => (string) Str::ulid(), 'supplier_id' => $this->owner->id, 'title' => 'Santos wedding', 'visibility' => 'visible']);
        $this->publicPhoto($this->owner, ['portfolio_album_id' => $this->album->id]);
    }

    private function credit(Supplier $guest, CollaboratorStatus $status, ?PortfolioAlbum $album = null): PortfolioAlbumCollaborator
    {
        $row = new PortfolioAlbumCollaborator;
        $row->forceFill(['portfolio_album_id' => ($album ?? $this->album)->id, 'supplier_id' => $guest->id, 'role_label' => 'Flowers', 'status' => $status])->save();

        return $row;
    }

    public function test_album_and_feed_show_only_accepted_public_credits(): void
    {
        $accepted = $this->publicSupplier(attributes: ['name' => 'Bloom Florals']);
        $this->credit($accepted, CollaboratorStatus::Accepted);
        $this->credit($this->publicSupplier(), CollaboratorStatus::Pending);
        $this->credit($this->publicSupplier(), CollaboratorStatus::Declined);
        $this->credit($this->publicSupplier(), CollaboratorStatus::Removed);
        $this->credit($this->publicSupplier(published: false), CollaboratorStatus::Accepted);

        $album = $this->getJson("/api/v1/suppliers/{$this->owner->slug}")->assertOk()->json('data.albums.0');
        $this->assertSame([['id' => $accepted->ulid, 'name' => 'Bloom Florals', 'slug' => $accepted->slug, 'logo_url' => null, 'role' => 'Flowers']], $album['collaborators']);

        $item = $this->getJson('/api/v1/portfolio')->assertOk()->json('data.0');
        $this->assertSame([$accepted->ulid], array_column($item['collaborators'], 'id'));
    }

    public function test_suspended_collaborator_disappears(): void
    {
        $guest = $this->publicSupplier();
        $this->credit($guest, CollaboratorStatus::Accepted);
        $guest->forceFill(['status' => SupplierStatus::Suspended])->save();

        $this->assertSame([], $this->getJson("/api/v1/suppliers/{$this->owner->slug}")->json('data.albums.0.collaborators'));
    }

    public function test_credited_profile_lists_collaborations_apart_from_own_work(): void
    {
        $guest = $this->publicSupplier();
        $this->credit($guest, CollaboratorStatus::Accepted);

        $data = $this->getJson("/api/v1/suppliers/{$guest->slug}")->assertOk()->json('data');
        $this->assertCount(1, $data['collaborations']);
        $this->assertSame('Santos wedding', $data['collaborations'][0]['album']['title']);
        $this->assertSame(['name' => 'Santos Photo', 'slug' => $this->owner->slug], $data['collaborations'][0]['owner']);
        $this->assertSame('Flowers', $data['collaborations'][0]['role']);
        $this->assertNotNull($data['collaborations'][0]['cover']['url']);
        // Not the credited supplier's own work: no albums, no portfolio, no photo count.
        $this->assertSame([], $data['albums']);
        $this->assertSame([], $data['portfolio']);
        $this->assertSame(0, $data['public_portfolio_count']);
    }

    public function test_hidden_deleted_or_unpublished_albums_drop_out_of_collaborations(): void
    {
        $guest = $this->publicSupplier();
        $this->credit($guest, CollaboratorStatus::Accepted);
        $url = "/api/v1/suppliers/{$guest->slug}";

        $this->album->forceFill(['visibility' => 'hidden'])->save();
        $this->assertSame([], $this->getJson($url)->json('data.collaborations'));

        $this->album->forceFill(['visibility' => 'visible'])->save();
        $this->owner->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->assertSame([], $this->getJson($url)->json('data.collaborations'));

        $this->owner->forceFill(['status' => SupplierStatus::Published])->save();
        $this->album->delete();
        $this->assertSame([], $this->getJson($url)->json('data.collaborations'));
    }

    public function test_pending_credit_is_not_on_the_credited_profile_and_payloads_leak_nothing(): void
    {
        $guest = $this->publicSupplier();
        $this->credit($guest, CollaboratorStatus::Pending);
        $this->assertSame([], $this->getJson("/api/v1/suppliers/{$guest->slug}")->json('data.collaborations'));

        $this->credit($this->publicSupplier(attributes: ['public_email' => 'secret@example.test']), CollaboratorStatus::Accepted);
        $body = $this->getJson("/api/v1/suppliers/{$this->owner->slug}")->getContent().$this->getJson('/api/v1/portfolio')->getContent();
        $this->assertStringNotContainsString('secret@example.test', $body);
        $this->assertStringNotContainsString('invited_by', $body);
    }
}
