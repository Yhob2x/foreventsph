<?php

namespace Tests\Feature\Api;

use App\Enums\EventPlanRole;
use App\Models\AuditLog;
use App\Models\EventPlan;
use App\Models\EventPlanDocument;
use App\Services\EventPlans\EventPlanDocumentService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Testing\TestResponse;
use Mockery;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

/** Private documents of a plan (WP-6.5). */
class EventPlanDocumentApiTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    private const PDF = "%PDF-1.4\n1 0 obj\n<<>>\nendobj\n%%EOF";

    private EventPlan $plan;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        Storage::fake('local');
        $this->plan = $this->plan();
    }

    /** A real upload: Laravel's fake files report the type of their name, not of their bytes. */
    private function file(string $name, string $bytes): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'doc');
        file_put_contents($path, $bytes);
        $this->beforeApplicationDestroyed(fn () => @unlink($path));

        return new UploadedFile($path, $name, test: true);
    }

    /** @param  array<string, mixed>  $more */
    private function upload(string $name = 'Quotation ng catering.pdf', string $bytes = self::PDF, array $more = []): TestResponse
    {
        return $this->post($this->on($this->plan, '/documents'), $more + ['file' => $this->file($name, $bytes), 'category' => 'quotation'], ['Accept' => 'application/json']);
    }

    public function test_a_document_is_stored_privately_and_downloaded_safely(): void
    {
        $task = $this->plan->tasks()->first()->ulid;
        $id = $this->upload(more: ['task' => $task])->assertCreated()
            ->assertJsonPath('data.documents.0.file_name', 'Quotation ng catering.pdf')->assertJsonPath('data.documents.0.task', $task)
            ->assertJsonPath('data.documents.0.can_delete', true)->assertJsonPath('data.activities.0.action', 'documents.added')->json('data.documents.0.id');
        $path = EventPlanDocument::sole()->path;
        Storage::disk('local')->assertExists($path);
        $this->assertStringNotContainsString($path, $this->getJson($this->on($this->plan))->content());
        $this->assertStringNotContainsString('catering', $path);

        $answer = $this->get($this->on($this->plan, "/documents/{$id}"))->assertOk()->assertDownload('Quotation ng catering.pdf')
            ->assertHeader('X-Content-Type-Options', 'nosniff')->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringContainsString('no-store', $answer->headers->get('Cache-Control'));
        $this->assertSame(self::PDF, $answer->streamedContent());
        $this->assertSame(['event_plan.document_uploaded', 'event_plan.document_downloaded'], AuditLog::query()->where('action', 'like', 'event_plan.document%')->orderBy('id')->pluck('action')->all());
        $this->assertStringNotContainsString('catering', AuditLog::query()->where('action', 'like', 'event_plan.document%')->get()->toJson());

        $this->patchJson($this->on($this->plan, "/documents/{$id}"), ['name' => 'Final ../../quote', 'category' => 'contract', 'task' => null])->assertOk()
            ->assertJsonPath('data.documents.0.file_name', 'Final .. .. quote.pdf')->assertJsonPath('data.documents.0.category', 'contract')->assertJsonPath('data.documents.0.task', null);
        $this->deleteJson($this->on($this->plan, "/documents/{$id}"))->assertOk()->assertJsonCount(0, 'data.documents');
        Storage::disk('local')->assertMissing($path);
        $this->get($this->on($this->plan, "/documents/{$id}"), ['Accept' => 'application/json'])->assertNotFound();
    }

    /** @return array<string, array{string, string}> */
    public static function refusedFiles(): array
    {
        return [
            'a web page called PDF' => ['quote.pdf', '<html><script>alert(1)</script></html>'],
            'a PDF called PNG' => ['quote.png', self::PDF],
            'a script' => ['quote.php', '<?php echo 1;'],
            'an SVG' => ['quote.svg', '<svg xmlns="http://www.w3.org/2000/svg"/>'],
            'a program' => ['quote.exe', "MZ\x90\x00"],
            'a zip called Word' => ['quote.docx', "PK\x03\x04 something else"],
            'Word with macros' => ['quote.docx', "PK\x03\x04 [Content_Types].xml word/document.xml word/vbaProject.bin"],
            'an Excel file called Word' => ['quote.docx', "PK\x03\x04 [Content_Types].xml xl/workbook.xml"],
            'an empty file' => ['quote.pdf', ''],
        ];
    }

    #[DataProvider('refusedFiles')]
    public function test_only_real_documents_are_accepted(string $name, string $bytes): void
    {
        $this->upload($name, $bytes)->assertUnprocessable()->assertJsonValidationErrors('file', 'error.details');
        $this->assertSame([], Storage::disk('local')->allFiles('event-plans'));
        $this->assertSame(0, EventPlanDocument::count());
    }

    public function test_office_files_and_pictures_are_accepted_and_sizes_are_limited(): void
    {
        $this->upload('quote.docx', "PK\x03\x04 [Content_Types].xml word/document.xml")->assertCreated();
        $this->upload('table.xlsx', "PK\x03\x04 [Content_Types].xml xl/workbook.xml")->assertCreated();
        $this->upload('Hall.JPEG', UploadedFile::fake()->image('hall.jpeg', 20, 20)->getContent())->assertCreated()->assertJsonPath('data.documents.0.file_name', 'Hall.jpg');
        $this->upload(more: ['file' => UploadedFile::fake()->create('big.pdf', 10241, 'application/pdf')])->assertUnprocessable();
        $this->upload(more: ['category' => 'passport'])->assertUnprocessable();
        $other = $this->plan(['title' => 'Another']);
        $this->upload(more: ['task' => $other->tasks()->first()->ulid])->assertUnprocessable();

        EventPlanDocument::query()->first()->forceFill(['size_bytes' => EventPlanDocumentService::MAX_BYTES])->save();
        $this->upload()->assertConflict()->assertJsonPath('error.code', 'PLAN_STORAGE_FULL');
        EventPlanDocument::query()->update(['size_bytes' => 1]);
        for ($i = $this->plan->documents()->count(); $i < EventPlanDocumentService::MAX_FILES; $i++) {
            EventPlanDocument::query()->first()->replicate(['ulid'])->save();
        }
        $this->travel(2)->minutes();
        $this->upload()->assertConflict()->assertJsonPath('error.code', 'PLAN_LIST_FULL');
        $this->assertCount(3, Storage::disk('local')->allFiles('event-plans'));
    }

    /** @return array<string, array{string, string}> */
    public static function endpoints(): array
    {
        return ['upload' => ['post', ''], 'download' => ['get', '/{document}'], 'change' => ['patch', '/{document}'], 'delete' => ['delete', '/{document}']];
    }

    #[DataProvider('endpoints')]
    public function test_only_people_who_can_edit_the_plan_reach_its_documents(string $method, string $path): void
    {
        $path = '/documents'.str_replace('{document}', $this->upload()->json('data.documents.0.id'), $path);
        $viewer = $this->planMember($this->plan, 'viewer', 'viewer@example.test');
        foreach ([$this->user('customer', 'stranger@example.test'), $this->user('super_admin', 'admin@example.test')] as $outsider) {
            $this->actingAs($outsider)->json($method, $this->on($this->plan, $path))->assertNotFound();
        }
        $this->actingAs($viewer)->json($method, $this->on($this->plan, $path))->assertForbidden();
        // A viewer does not even learn that there are documents.
        $seen = $this->getJson($this->on($this->plan))->assertOk()->assertJsonMissingPath('data.documents');
        $this->assertStringNotContainsString('documents.', $seen->content());
        // Another plan of the same owner does not open it either.
        $other = $this->plan(['title' => 'Another']);
        if ($path !== '/documents') {
            $this->actingAs($this->customer)->json($method, $this->on($other, $path), ['name' => 'X'])->assertNotFound();
        }
        $this->app['auth']->forgetGuards();
        $this->json($method, $this->on($this->plan, $path))->assertUnauthorized();
        $this->assertSame(1, EventPlanDocument::count());
    }

    public function test_an_editor_deletes_only_their_own_uploads(): void
    {
        $mine = $this->upload('Owner.pdf')->json('data.documents.0.id');
        $editor = $this->planMember($this->plan, EventPlanRole::Editor->value, 'editor@example.test');
        $this->actingAs($editor);
        $theirs = $this->upload('Editor.pdf')->assertCreated()->json('data.documents.0.id');
        $this->getJson($this->on($this->plan))->assertJsonPath('data.documents.*.can_delete', [true, false]);
        $this->deleteJson($this->on($this->plan, "/documents/{$mine}"))->assertForbidden();
        $this->deleteJson($this->on($this->plan, "/documents/{$theirs}"))->assertOk();
        $this->assertSame([$mine], EventPlanDocument::pluck('ulid')->all());
    }

    public function test_a_plan_stays_due_when_its_files_cannot_be_deleted(): void
    {
        $plan = $this->plan();
        $this->actingAs($this->customer)->deleteJson($this->on($plan))->assertNoContent();
        $this->travel(31)->days();
        $disk = Mockery::mock(Storage::disk('local'))->makePartial();
        $disk->shouldReceive('deleteDirectory')->andReturnFalse();
        Storage::set('local', $disk);
        $this->artisan('retention:purge')->assertFailed();
        $this->assertTrue(EventPlan::withTrashed()->whereKey($plan->id)->exists());
    }

    public function test_the_files_go_when_the_plan_or_its_owner_is_erased(): void
    {
        $this->upload();
        $this->getJson('/api/v1/me/export')->assertOk()->assertJsonPath('data.event_plans.0.documents.0.name', 'Quotation ng catering.pdf');
        $kept = $this->plan(['title' => 'Another']);
        [$first, $this->plan] = [$this->plan, $kept];
        $this->upload();
        $this->plan = $first;
        $this->deleteJson($this->on($this->plan))->assertNoContent();
        $this->assertCount(2, Storage::disk('local')->allFiles('event-plans')); // support can still restore a plan for 30 days
        $this->travel(31)->days();
        $this->artisan('retention:purge')->assertSuccessful();
        $this->assertCount(1, Storage::disk('local')->allFiles('event-plans'));
        $this->assertSame([$kept->id], EventPlanDocument::pluck('event_plan_id')->all());
    }
}
