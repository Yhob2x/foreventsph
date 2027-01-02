<?php

namespace Tests\Feature\Api;

use App\Enums\EventRequestStatus;
use App\Models\AuditLog;
use App\Models\ContentReport;
use App\Models\ContentTemplate;
use App\Models\GeneratedContent;
use App\Models\InquiryMessage;
use App\Models\LeadDistribution;
use App\Models\MediaAsset;
use App\Models\PortfolioAlbum;
use App\Models\Supplier;
use App\Models\SupplierAvailabilityDate;
use App\Models\SupplierInquiry;
use App\Models\SupplierInvite;
use App\Models\SupplierPackage;
use App\Models\SupplierPointEvent;
use App\Models\SupplierProposal;
use App\Models\SupplierVerification;
use App\Models\User;
use App\Services\Suppliers\SupplierPoints;
use App\Services\Suppliers\SupplierProfileService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\MatchingFixtures;
use Tests\Concerns\PublicPortfolioFixtures;
use Tests\TestCase;

/** O-09, BR-291: `retention:purge` erases old personal data and nothing else. */
class RetentionPurgeTest extends TestCase
{
    use MatchingFixtures, PublicPortfolioFixtures, RefreshDatabase;

    private Supplier $studio;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        Storage::fake('local');
        Storage::fake('public');
        $this->studio = $this->supplier('Studio');
        $this->owner = $this->member($this->studio, 'owner@example.test');
    }

    private function inquire(?User $customer, ?string $eventDate): SupplierInquiry
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();
        if ($customer !== null) {
            $this->actingAs($customer);
        }
        $id = $this->postJson("/api/v1/suppliers/{$this->studio->slug}/inquiries", array_filter([
            'contact_name' => 'Bea Secret', 'contact_email' => 'bea-secret@example.test', 'contact_mobile' => '09175550123',
            'preferred_contact_method' => 'email', 'event_type' => 'birthday', 'event_date' => $eventDate, 'location' => 'kabankalan-city',
            'message' => 'SECRET message for the studio', 'consent' => true,
        ]))->assertCreated()->json('data.id');

        return SupplierInquiry::where('ulid', $id)->sole();
    }

    private function message(SupplierInquiry $inquiry): InquiryMessage
    {
        return InquiryMessage::forceCreate(['supplier_inquiry_id' => $inquiry->id, 'sender_user_id' => $this->customer->id, 'sender_role' => 'customer', 'body' => 'SECRET reply']);
    }

    private function purge(string $expected): void
    {
        $this->artisan('retention:purge')->expectsOutputToContain($expected)->assertSuccessful();
    }

    public function test_inquiries_are_made_anonymous_12_months_after_the_event(): void
    {
        $event = now()->addMonth();
        $guest = $this->inquire(null, $event->toDateString());
        $signedIn = $this->inquire($this->customer, $event->toDateString());
        $message = $this->message($signedIn);
        $undated = $this->inquire(null, null);

        $this->travelTo($event->copy()->addMonths(12)->subDays(2)); // the undated one was sent 12 months and more ago
        $this->purge('Erased: 1 inquiries, 0 event requests, 0 quotations, 0 help chats, 0 deleted businesses, 0 deleted event plans, 0 unused plan invites, 0 sessions.');
        $this->assertNotNull($undated->fresh()->anonymized_at);
        $this->assertSame('bea-secret@example.test', $guest->fresh()->contact_email);

        $this->travelTo($event->copy()->addMonths(12)->addDays(2));
        $this->artisan('retention:purge', ['--dry-run' => true])->expectsOutputToContain('Would erase: 2 inquiries')->assertSuccessful();
        $this->assertNull($guest->fresh()->anonymized_at);
        $this->purge('Erased: 2 inquiries');
        foreach ([$guest, $signedIn, $undated] as $inquiry) {
            $row = $inquiry->fresh();
            $this->assertStringNotContainsStringIgnoringCase('secret', json_encode($row->getAttributes()).$message->fresh()->body);
            $this->assertSame([null, null, null, null], [$row->contact_mobile, $row->ip_hash, $row->customer_user_id, $message->fresh()->sender_user_id]);
            $this->assertNotNull($row->location_id); // statistics still work
        }
        $this->purge('Erased: 0 inquiries');
        $audit = AuditLog::where('action', 'retention.purged')->orderByDesc('id')->first();
        $this->assertSame(2, $audit->changes['inquiries']);
        $this->assertSame(2, AuditLog::where('action', 'retention.purged')->count()); // nothing erased, nothing recorded

        $this->actingAs($this->owner)->getJson("/api/v1/supplier/businesses/{$this->studio->ulid}/inquiries")->assertOk()
            ->assertJsonCount(3, 'data')->assertJsonPath('data.0.contact.name', 'Removed');
    }

    public function test_an_inquiry_with_an_open_report_waits_for_the_decision(): void
    {
        $inquiry = $this->inquire($this->customer, now()->addMonth()->toDateString());
        $report = ContentReport::forceCreate([
            'target_type' => 'inquiry_message', 'inquiry_message_id' => $this->message($inquiry)->id, 'supplier_id' => $this->studio->id,
            'reason' => 'other', 'status' => 'in_review',
        ]);
        $this->travel(14)->months();
        $this->purge('Erased: 0 inquiries');
        $report->forceFill(['status' => 'dismissed'])->save();
        $this->purge('Erased: 1 inquiries');
    }

    /** A supplier's inquiry to itself earns nothing; without its sender it must not start to. */
    public function test_erasing_never_gives_points(): void
    {
        $inquiry = $this->inquire($this->customer, now()->addMonth()->toDateString());
        $inquiry->forceFill(['customer_user_id' => $this->owner->id])->save(); // sent before joining the team
        InquiryMessage::forceCreate(['supplier_inquiry_id' => $inquiry->id, 'sender_user_id' => $this->owner->id, 'sender_role' => 'supplier', 'body' => 'Hello me']);
        $this->travel(14)->months();
        $this->purge('Erased: 1 inquiries');
        app(SupplierPoints::class)->award($this->studio);
        $this->assertSame(0, SupplierPointEvent::where('source_type', 'supplier_inquiry')->count());
    }

    public function test_event_requests_are_made_anonymous_and_shared_contact_ends(): void
    {
        $request = $this->submit(['event_date' => now()->addMonth()->toDateString()]);
        $lead = LeadDistribution::sole();
        $url = "/api/v1/supplier/businesses/{$this->studio->ulid}/leads/{$lead->ulid}";
        $this->actingAs($this->owner)->putJson("{$url}/proposal", [
            'title' => 'For Bea Secret', 'summary' => 'SECRET party', 'terms_note' => 'SECRET terms', 'valid_until' => now()->addWeek()->toDateString(),
            'items' => [['description' => 'Photos for Bea Secret', 'quantity' => 1, 'unit_price' => 1000]],
        ])->assertOk();
        $this->postJson("{$url}/proposal/send")->assertOk();
        $proposal = SupplierProposal::sole();
        $this->actingAs($this->customer)->postJson("/api/v1/me/proposals/{$proposal->ulid}/accept", ['consent' => true])->assertOk();
        $this->actingAs($this->owner)->getJson($url)->assertJsonPath('data.shared_contact.name', 'Bea Secret');

        $this->travel(14)->months();
        $this->purge('0 event requests'); // still live: `event-requests:expire` ends it first
        $this->artisan('event-requests:expire')->assertSuccessful();
        $this->purge('1 event requests');

        $request->refresh();
        $this->assertSame([null, null, EventRequestStatus::Expired], [$request->customer_user_id, $request->notes, $request->status]);
        $this->assertStringNotContainsStringIgnoringCase('secret', json_encode($proposal->fresh()->getAttributes()));
        $this->assertSame('Removed', $proposal->items()->sole()->description);
        $this->assertSame('1000.00', (string) $proposal->fresh()->total_amount);
        $this->actingAs($this->owner)->getJson($url)->assertOk()->assertJsonPath('data.shared_contact', null)->assertJsonPath('data.notes', null);
        $admin = $this->user('admin', 'admin@example.test');
        $this->actingAs($admin)->getJson("/api/v1/admin/event-requests/{$request->ulid}")->assertOk()->assertJsonPath('data.customer', null);
        $this->purge('0 event requests');
    }

    public function test_a_deleted_business_loses_contact_details_and_files_after_30_days(): void
    {
        $this->studio->forceFill(['public_email' => 'studio@example.test', 'public_phone' => '09175550199', 'address_line' => '1 Rizal St', 'description' => 'Call 0917'])->save();
        $photo = $this->publicPhoto($this->studio);
        $asset = $photo->mediaAsset;
        $live = $this->supplier('Live', ['public_phone' => '09175550177']);
        $kept = $this->publicPhoto($live)->mediaAsset;
        foreach ([$asset, $kept] as $file) {
            Storage::disk('local')->put($file->path, 'original');
            Storage::disk('public')->put($file->variants['card']['path'], 'webp');
        }
        $evidence = "suppliers/{$this->studio->ulid}/verification/1/permit.pdf";
        Storage::disk('local')->put($evidence, 'pdf');
        $package = SupplierPackage::forceCreate(['supplier_id' => $this->studio->id, 'name' => 'Text 0917', 'price_type' => 'on_request', 'is_active' => true]);
        $inquiry = $this->inquire(null, now()->addMonth()->toDateString());
        $inquiry->forceFill(['supplier_package_id' => $package->id])->save();
        $album = PortfolioAlbum::forceCreate(['supplier_id' => $this->studio->id, 'title' => 'Bea and Juan', 'description' => 'At home']);
        SupplierInvite::forceCreate(['supplier_id' => $this->studio->id, 'email' => 'new@example.test', 'role' => 'editor', 'token_hash' => str_repeat('b', 64), 'expires_at' => now()->addWeek()]);
        $check = SupplierVerification::forceCreate(['supplier_id' => $this->studio->id, 'status' => 'verified', 'submitted_at' => now(), 'supplier_note' => 'Call 0917']);
        $logo = "suppliers/{$this->studio->ulid}/logo/1/original.png";
        Storage::disk('local')->put($logo, 'png');
        // Posts of the Content Studio: a published one stays as the record of what was public.
        $template = ContentTemplate::query()->firstOrFail();
        $post = fn (string $ulid) => GeneratedContent::forceCreate([
            'title' => 'Spotlight', 'category' => 'supplier', 'type' => 'supplier_spotlight', 'status' => 'draft', 'content_template_id' => $template->id, 'ratio' => 'square',
            'filters' => [], 'design' => [], 'caption' => 'Text', 'caption_style' => 'professional', 'hashtags' => [], 'supplier_ulids' => [$ulid],
        ]);
        [$draft, $shown, $other] = [$post($this->studio->ulid), $post($this->studio->ulid), $post($live->ulid)];
        $shown->publications()->forceCreate(['generated_content_id' => $shown->id, 'published_at' => now()]);
        foreach ([$this->studio, $live] as $business) {
            $business->availabilityDates()->create(['availability_date' => now()->addDays(700)->toDateString(), 'status' => 'unavailable', 'private_notes' => 'Reyes wedding 0917']);
        }
        app(SupplierProfileService::class)->delete($this->studio, $this->owner);

        $this->travel(29)->days();
        $this->purge('0 deleted businesses');
        Storage::disk('local')->assertExists($asset->path);

        $this->travel(2)->days();
        $report = ContentReport::forceCreate(['target_type' => 'portfolio_item', 'portfolio_item_id' => $photo->id, 'reason' => 'other', 'status' => 'open']);
        $this->purge('0 deleted businesses');
        $report->forceFill(['status' => 'dismissed'])->save();
        $this->purge('1 deleted businesses');

        $row = Supplier::withTrashed()->find($this->studio->id);
        $this->assertSame('Studio', $row->name);
        foreach (['public_email', 'public_phone', 'address_line', 'facebook_url', 'description', 'tagline', 'website_url'] as $field) {
            $this->assertNull($row->{$field}, $field);
        }
        $this->assertEqualsCanonicalizing([$shown->id, $other->id], GeneratedContent::query()->pluck('id')->all());
        $this->assertNull($photo->fresh()->caption);
        $this->assertSame(['Removed', null], [$album->fresh()->title, $album->fresh()->description]);
        $this->assertNull($check->fresh()->supplier_note);
        $this->assertSame([0, 0], [SupplierPackage::withTrashed()->count(), SupplierInvite::count()]);
        $this->assertSame([$live->id], SupplierAvailabilityDate::query()->pluck('supplier_id')->all());
        $this->assertNull($inquiry->fresh()->supplier_package_id);
        $this->assertNull($inquiry->fresh()->anonymized_at); // the inquiry keeps its own period
        $this->assertSoftDeleted($asset);
        // Only the verification proof, which has its own 90-day rule, and the other business are left.
        $this->assertEqualsCanonicalizing([$evidence, $kept->path], Storage::disk('local')->allFiles());
        $this->assertSame([$kept->variants['card']['path']], Storage::disk('public')->allFiles());
        $this->assertSame('09175550177', $live->fresh()->public_phone);
        $this->assertNotNull(MediaAsset::find($kept->id));
        $this->purge('0 deleted businesses');
    }

    /** The last day of the period, on the Philippine calendar. */
    public function test_the_period_ends_on_the_philippine_date(): void
    {
        $inquiry = $this->inquire(null, now()->addMonth()->toDateString());
        $inquiry->forceFill(['event_date' => '2027-03-10'])->save();
        $this->travelTo(Carbon::parse('2028-03-10 23:59', 'Asia/Manila'));
        $this->purge('Erased: 0 inquiries');
        $this->travelTo(Carbon::parse('2028-03-11 00:01', 'Asia/Manila')); // still 10 March in UTC
        $this->purge('Erased: 1 inquiries');
    }

    public function test_deleted_rows_are_erased_too(): void
    {
        $inquiry = $this->inquire($this->customer, now()->addMonth()->toDateString());
        $message = $this->message($inquiry);
        $message->delete();
        $inquiry->delete();
        $request = $this->submit(['event_date' => now()->addMonth()->toDateString()]);
        $request->delete();
        $this->travel(14)->months();
        $this->purge('Erased: 1 inquiries, 1 event requests');
        $this->assertSame('Removed', InquiryMessage::withTrashed()->find($message->id)->body);
    }

    public function test_one_failing_business_does_not_stop_the_others_and_is_tried_again(): void
    {
        $second = $this->supplier('Second');
        foreach ([$this->studio, $second] as $supplier) {
            $supplier->delete();
        }
        $this->travel(31)->days();
        $fail = true;
        Supplier::retrieved(function (Supplier $supplier) use (&$fail): void {
            throw_if($fail && ($supplier->getAttributes()['name'] ?? null) === 'Studio', new \RuntimeException('Disk is gone'));
        });
        $this->artisan('retention:purge')->expectsOutputToContain('1 deleted businesses')->assertFailed();
        $this->assertSame(1, AuditLog::where('action', 'retention.purged')->sole()->changes['deleted_businesses']);
        $fail = false;
        $this->purge('1 deleted businesses');
        $this->assertSame(2, Supplier::onlyTrashed()->whereNotNull('purged_at')->count());
    }

    public function test_sessions_of_erased_accounts_go(): void
    {
        $gone = $this->user('customer', 'gone@example.test');
        $gone->delete();
        foreach (['a' => $gone->id, 'b' => $this->customer->id, 'c' => null] as $id => $user) {
            DB::table('sessions')->insert(['id' => $id, 'user_id' => $user, 'ip_address' => '203.0.113.5', 'user_agent' => 'x', 'payload' => '', 'last_activity' => time()]);
        }
        $this->purge('1 sessions');
        $this->assertSame(['b', 'c'], DB::table('sessions')->orderBy('id')->pluck('id')->all());
    }

    public function test_it_runs_every_day(): void
    {
        $this->artisan('schedule:list')->expectsOutputToContain('retention:purge')->assertSuccessful();
    }
}
