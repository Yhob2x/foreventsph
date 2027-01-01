<?php

namespace Tests\Feature\Api;

use App\Enums\SupplierStatus;
use App\Models\ConsentText;
use App\Models\EventRequest;
use App\Models\LeadDistribution;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierInquiry;
use App\Models\SupplierPackage;
use App\Models\SupplierProposal;
use App\Models\SupplierQuotation;
use App\Models\User;
use App\Services\Billing\SubscriptionService;
use App\Services\Proposals\ContactShareService;
use App\Services\Quotations\QuotationService;
use App\Support\ShareCards\CardFont;
use App\Support\ShareCards\QuotationCard;
use Database\Seeders\SubscriptionCatalogueSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\Concerns\MatchingFixtures;
use Tests\TestCase;

/** WP-4.8: quotations with the business's logo. Synthetic values only. */
class QuotationsApiTest extends TestCase
{
    use MatchingFixtures, RefreshDatabase;

    private const LINES = [
        ['description' => 'Full-day photo coverage', 'quantity' => '1', 'unit_price' => '18000'],
        ['description' => 'Extra hour', 'quantity' => '2', 'unit_price' => '1500'],
    ];

    private Supplier $mine;

    private User $owner;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Storage::fake('public');
        $this->setUpMatching();
        $this->seed(SubscriptionCatalogueSeeder::class);
        $this->mine = $this->supplier('Mine Studio', ['public_phone' => '0900 000 0000']);
        $this->owner = $this->member($this->mine, 'owner@example.test');
        $this->actingAs($this->owner);
    }

    private function pro(int $days = 30): void
    {
        app(SubscriptionService::class)->grant($this->mine, SubscriptionPlan::where('code', 'pro')->sole(), $this->user('super_admin', uniqid().'@example.test'), $days, 'Launch partner');
    }

    private function url(string $path = ''): string
    {
        return "/api/v1/supplier/businesses/{$this->mine->ulid}/quotations{$path}";
    }

    /** @param array<string, mixed> $more */
    private function save(array $more = []): SupplierQuotation
    {
        $id = $this->postJson($this->url(), [...['lines' => self::LINES, 'customer_name' => 'Ana Test', 'event_name' => 'Wedding', 'note' => 'For Ana'], ...$more])->assertCreated()->json('data.id');

        return SupplierQuotation::where('ulid', $id)->sole();
    }

    /** @param array<string, mixed> $more */
    private function inquiry(array $more = []): SupplierInquiry
    {
        return SupplierInquiry::query()->forceCreate([...[
            'supplier_id' => $this->mine->id, 'contact_name' => 'Ana Test', 'contact_email' => 'ana@example.test', 'message' => 'Hello', 'status' => 'viewed',
            'event_date' => '2029-02-14', 'consent_given_at' => now(), 'consent_text_id' => ConsentText::query()->first()->id,
        ], ...$more]);
    }

    private function sentOffer(): SupplierProposal
    {
        $this->submit();
        $this->actingAs($this->owner);
        $lead = LeadDistribution::where('supplier_id', $this->mine->id)->sole();
        $url = "/api/v1/supplier/businesses/{$this->mine->ulid}/leads/{$lead->ulid}/proposal";
        $this->putJson($url, ['title' => 'Offer', 'valid_until' => now()->addWeek()->toDateString(), 'items' => self::LINES])->assertOk();
        $this->postJson("{$url}/send")->assertOk();

        return SupplierProposal::sole();
    }

    private function shareContact(SupplierProposal $offer): void
    {
        $offer->lead->forceFill([
            'contact_shared_at' => now(), 'contact_shared_via' => 'customer_shared',
            'contact_share_consent_text_id' => ConsentText::current(ContactShareService::CONSENT_KEY)->value('id'),
        ])->save();
    }

    public function test_the_server_adds_up_the_total(): void
    {
        $this->pro();
        $this->postJson($this->url(), ['lines' => self::LINES, 'total_amount' => '1.00'])->assertCreated()
            ->assertJsonPath('data.total_amount', '21000.00')->assertJsonPath('data.lines.1.line_total', '3000.00');
        $this->postJson($this->url(), ['lines' => [['description' => 'Ribbon', 'quantity' => '0.33', 'unit_price' => '0.10']]])->assertJsonPath('data.total_amount', '0.03');
        $this->postJson($this->url(), ['lines' => []])->assertUnprocessable();
        $this->postJson($this->url(), ['lines' => [['description' => '', 'quantity' => '0', 'unit_price' => '-1']]])->assertUnprocessable()
            ->assertJsonValidationErrors(['lines.0.description', 'lines.0.quantity', 'lines.0.unit_price'], 'error.details');
    }

    public function test_starting_values_from_an_inquiry_an_offer_and_a_package(): void
    {
        $this->package($this->mine, ['price_type' => 'fixed', 'price_from' => 18000, 'inclusions' => json_encode(['300 photos', 'Album'])]);
        $package = SupplierPackage::where('supplier_id', $this->mine->id)->latest('id')->first();
        $gold = [['description' => 'Package', 'quantity' => '1.00', 'unit_price' => '18000.00']];
        $this->getJson($this->url("/start?package={$package->ulid}"))->assertOk()->assertJsonPath('data.lines', $gold)
            ->assertJsonPath('data.inclusions', '300 photos, Album')->assertJsonPath('data.customer_name', null)->assertJsonPath('meta.can_use', false);

        $inquiry = $this->inquiry(['supplier_package_id' => $package->id]);
        $this->getJson($this->url("/start?inquiry={$inquiry->ulid}"))->assertOk()->assertJsonPath('data.lines', $gold)
            ->assertJsonPath('data.customer_name', 'Ana Test')->assertJsonPath('data.event_date', '2029-02-14')->assertJsonPath('data.inquiry', $inquiry->ulid);

        $offer = $this->sentOffer();
        $this->getJson($this->url("/start?proposal={$offer->ulid}"))->assertOk()->assertJsonPath('data.lines.1.unit_price', '1500.00')
            ->assertJsonPath('data.valid_until', $offer->valid_until->toDateString())->assertJsonPath('data.customer_name', null); // not shared yet
        $this->shareContact($offer);
        $this->getJson($this->url("/start?proposal={$offer->ulid}"))->assertJsonPath('data.customer_name', $offer->eventRequest->customer->name);
    }

    public function test_the_start_time_comes_along_is_saved_and_is_drawn(): void
    {
        $this->pro();
        $this->getJson($this->url('/start?inquiry='.$this->inquiry(['event_time' => '18:30'])->ulid))->assertOk()->assertJsonPath('data.event_time', '18:30');
        $texts = $this->drawnTexts();
        $quotation = $this->save(['event_date' => '2029-02-14', 'event_time' => '18:30']);
        $this->getJson($this->url())->assertJsonPath('data.0.event_time', '18:30');
        $this->post($this->url("/{$quotation->ulid}/export"))->assertOk();
        $this->assertStringContainsString('Feb 14, 2029, 6:30 PM', implode(' ', $texts->getArrayCopy()));
        $this->postJson($this->url(), ['lines' => self::LINES, 'event_time' => 'evening'])->assertJsonValidationErrors('event_time', 'error.details');
    }

    public function test_a_hidden_customer_gives_no_name(): void
    {
        $inquiry = $this->inquiry();
        $this->mine->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->getJson($this->url("/start?inquiry={$inquiry->ulid}"))->assertOk()->assertJsonPath('data.customer_name', null)->assertDontSee('Ana Test');
    }

    public function test_a_suspended_business_no_longer_sees_the_customer_in_saved_quotations(): void
    {
        $this->pro();
        $quotation = $this->save();
        $texts = $this->drawnTexts();
        $this->get($this->url("/{$quotation->ulid}/preview"))->assertOk();
        $this->assertContains('For Ana Test · Wedding', $texts->getArrayCopy());

        $this->mine->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->getJson($this->url())->assertOk()->assertJsonPath('data.0.customer_name', null)->assertJsonPath('data.0.note', null)->assertDontSee('Ana');
        $texts->exchangeArray([]);
        $this->get($this->url("/{$quotation->ulid}/preview"))->assertOk();
        $this->assertStringNotContainsString('Ana', implode(' ', $texts->getArrayCopy()));
        $this->assertSame('Ana Test', $quotation->refresh()->customer_name); // back when the suspension ends

        // The offer's customer shared their contact and then asked to delete their account.
        $this->mine->forceFill(['status' => SupplierStatus::Published])->save();
        $offer = $this->sentOffer();
        $this->shareContact($offer);
        $id = $this->save(['proposal' => $offer->ulid])->ulid;
        $name = fn () => collect($this->getJson($this->url())->assertOk()->json('data'))->firstWhere('id', $id)['customer_name'];
        $this->assertSame('Ana Test', $name());
        $offer->eventRequest->customer->forceFill(['deletion_requested_at' => now()])->save();
        $this->assertNull($name());
    }

    /** Every text the picture draws, in order. @return \ArrayObject<int, string> */
    private function drawnTexts(): \ArrayObject
    {
        $texts = new \ArrayObject;
        $this->app->instance(QuotationCard::class, new class($texts) extends QuotationCard
        {
            public function __construct(private \ArrayObject $texts) {}

            protected function text(string $text, float $x, float $size, CardFont $font, string $color, string $align = 'left'): void
            {
                $this->texts->append($text);
                parent::text($text, $x, $size, $font, $color, $align);
            }
        });

        return $texts;
    }

    public function test_the_whole_text_of_a_long_quotation_fits_in_the_picture(): void
    {
        $this->pro();
        $line = ['description' => 'two travel two edit session reception coverage photos Full video prenup reception travel album of reception edit edit edit edit coverage coverage edited day with travel prenup photos Negros photos session photographers prenup reception reception travel edited the session reception video ceremony edited', 'quantity' => '1', 'unit_price' => '1000'];
        $quotation = $this->save(['lines' => array_fill(0, 9, $line)]);
        $picture = imagecreatefromstring($this->post($this->url("/{$quotation->ulid}/export"))->assertOk()->getContent());
        // This text takes one row more at twice the size. The margin under the last line is still empty.
        for ($y = imagesy($picture) - 60; $y < imagesy($picture); $y += 4) {
            for ($x = 72; $x < 700; $x += 2) {
                $this->assertSame(0xFFFFFF, imagecolorat($picture, $x, $y) & 0xFFFFFF);
            }
        }
    }

    public function test_an_inquiry_offer_or_quotation_of_another_business_is_404(): void
    {
        $this->pro();
        $mine = $this->save();
        $theirs = $this->inquiry(['supplier_id' => $this->supplier('Other Studio')->id]);
        $this->getJson($this->url("/start?inquiry={$theirs->ulid}"))->assertNotFound();
        $this->postJson($this->url(), ['lines' => self::LINES, 'inquiry' => $theirs->ulid])->assertNotFound();
        $this->getJson($this->url('/start?proposal=01jnothing0000000000000000'))->assertNotFound();

        $this->actingAs($this->member($this->supplier('Third Studio'), 'third@example.test'));
        foreach ([['getJson', ''], ['getJson', '/start'], ['getJson', "/{$mine->ulid}/preview"], ['deleteJson', "/{$mine->ulid}"], ['postJson', "/{$mine->ulid}/export"], ['postJson', '/preview']] as [$method, $path]) {
            $this->{$method}($this->url($path))->assertNotFound();
        }
        $this->assertSame(1, SupplierQuotation::count());
    }

    public function test_free_can_fill_in_and_preview_but_not_save_or_download(): void
    {
        $this->postJson($this->url(), ['lines' => self::LINES])->assertForbidden()->assertJsonPath('error.code', 'PREMIUM_REQUIRED');
        $this->post($this->url('/preview'), ['lines' => self::LINES], ['Accept' => 'application/json'])->assertOk()->assertHeader('Content-Type', 'image/png');

        $this->pro(3);
        $quotation = $this->save();
        $clean = $this->post($this->url("/{$quotation->ulid}/export"))->assertOk()->getContent();
        $this->assertSame($clean, $this->get($this->url("/{$quotation->ulid}/preview"))->assertOk()->getContent());

        $this->travel(4)->days();
        app(SubscriptionService::class)->advance();
        $this->getJson($this->url())->assertOk()->assertJsonCount(1, 'data')->assertJsonPath('meta.can_use', false);
        $this->assertNotSame($clean, $this->get($this->url("/{$quotation->ulid}/preview"))->assertOk()->getContent());
        $this->postJson($this->url("/{$quotation->ulid}/export"))->assertForbidden();
        $this->patchJson($this->url("/{$quotation->ulid}"), ['lines' => self::LINES])->assertForbidden();
        $this->deleteJson($this->url("/{$quotation->ulid}"))->assertNoContent();
    }

    public function test_a_suspended_business_cannot_download_and_the_number_saved_is_limited(): void
    {
        $this->pro();
        $quotation = $this->save();
        for ($i = 1; $i < QuotationService::MAX_SAVED; $i++) {
            $quotation->replicate(['ulid'])->save();
        }
        $this->postJson($this->url(), ['lines' => self::LINES])->assertConflict()->assertJsonPath('error.code', 'QUOTATION_LIMIT_REACHED');
        $this->mine->forceFill(['status' => SupplierStatus::Suspended])->save();
        $this->postJson($this->url("/{$quotation->ulid}/export"))->assertConflict()->assertJsonPath('error.code', 'SUPPLIER_SUSPENDED');
    }

    public function test_a_quotation_is_deleted_12_months_after_its_last_change(): void
    {
        $this->pro();
        $old = $this->save();
        $this->travel(11)->months();
        SupplierQuotation::whereKey($old->id)->update(['updated_at' => now()]);
        $this->travel(11)->months();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertModelExists($old);
        $this->travel(32)->days();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertModelMissing($old);
    }

    public function test_quotations_and_replies_go_with_the_business(): void
    {
        $this->pro();
        $this->save();
        $this->mine->savedReplies()->create(['title' => 'Hi', 'body' => 'Hello']);
        $this->mine->delete();
        $this->travel(31)->days();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertSame([0, 0], [SupplierQuotation::count(), $this->mine->savedReplies()->count()]);
    }

    public function test_erasing_the_customer_takes_the_name_from_the_quotation(): void
    {
        $this->pro();
        $fromInquiry = $this->save(['inquiry' => $this->inquiry(['event_date' => now()->subMonths(11)->toDateString()])->ulid]);
        $offer = $this->sentOffer();
        $fromOffer = $this->save(['proposal' => $offer->ulid]);
        $alone = $this->save();

        $this->travel(2)->months();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertForgotten($fromInquiry);
        $this->assertSame('Ana Test', $fromOffer->fresh()->customer_name);

        $offer->eventRequest->forceFill(['event_date' => now()->subMonths(13)->toDateString(), 'status' => 'expired'])->save();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertForgotten($fromOffer);
        $this->assertSame('Ana Test', $alone->fresh()->customer_name);
    }

    public function test_deleting_the_account_takes_the_name_from_a_quotation_of_an_offer(): void
    {
        $this->pro();
        $offer = $this->sentOffer();
        $quotation = $this->save(['proposal' => $offer->ulid]);
        $offer->eventRequest->customer->forceFill(['status' => 'deactivated', 'deletion_requested_at' => now()])->save();
        $this->travel(31)->days();
        $this->artisan('account:purge-deleted')->assertSuccessful();
        $this->assertSame(0, EventRequest::withTrashed()->count());
        $this->assertForgotten($quotation);
    }

    private function assertForgotten(SupplierQuotation $before): void
    {
        $after = $before->fresh();
        $this->assertSame([null, null, null], [$after->customer_name, $after->event_name, $after->note]);
        $this->assertSame([$before->lines, $before->updated_at->toDateTimeString()], [$after->lines, $after->updated_at->toDateTimeString()]);
    }

    public function test_the_picture_grows_and_never_calls_itself_an_invoice(): void
    {
        $card = new class extends QuotationCard
        {
            /** @var list<string> */
            public array $words = [];

            protected function text(string $text, float $x, float $size, CardFont $font, string $color, string $align = 'left'): void
            {
                $this->words[] = $text;
                parent::text($text, $x, $size, $font, $color, $align);
            }
        };
        $this->app->instance(QuotationCard::class, $card);
        $quotations = $this->app->make(QuotationService::class);
        $draw = fn (array $data) => $quotations->preview($quotations->unsaved($this->mine, $data));

        [$width, $short] = getimagesizefromstring($draw(['lines' => self::LINES]));
        $this->assertSame([1080, 1080], [$width, $short]);
        $card->words = [];
        $long = ['description' => trim(str_repeat('Long coverage 🎉 ', 25)), 'quantity' => '1', 'unit_price' => '999.50'];
        $tall = getimagesizefromstring($draw([
            'lines' => array_fill(0, 30, $long), 'customer_name' => 'Ana 🎉', 'inclusions' => str_repeat('a', 900), 'note' => "One\n\nTwo", 'valid_until' => '2029-01-10',
        ]))[1];
        $this->assertGreaterThan(4000, $tall);
        $all = implode(' ', $card->words);
        foreach (['Mine Studio', 'Quotation', 'For Ana', '₱999.50', '₱29,985', 'Valid until Jan 10, 2029', 'Prepared by Mine Studio', 'Two', '0900 000 0000'] as $expected) {
            $this->assertStringContainsString($expected, $all);
        }
        $this->assertDoesNotMatchRegularExpression('/invoice|receipt|🎉/iu', $all);
        // Every letter of a word longer than the line is there, three times: the height is measured at both scales first.
        $this->assertSame(2700, substr_count(str_replace(['Includes:', ' '], '', implode('', array_filter($card->words, fn ($w) => str_contains($w, 'aaaa')))), 'a'));
    }
}
