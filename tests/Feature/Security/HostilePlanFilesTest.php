<?php

namespace Tests\Feature\Security;

use App\Models\EventPlan;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\Concerns\PlannerFixtures;
use Tests\TestCase;

class HostilePlanFilesTest extends TestCase
{
    use PlannerFixtures, RefreshDatabase;

    private EventPlan $plan;

    protected function setUp(): void
    {
        parent::setUp();
        $this->setUpMatching();
        Storage::fake('local');
        $this->plan = $this->plan();
    }

    private function file(string $name, string $bytes): UploadedFile
    {
        $path = tempnam(sys_get_temp_dir(), 'prb');
        file_put_contents($path, $bytes);
        $this->beforeApplicationDestroyed(fn () => @unlink($path));

        return new UploadedFile($path, $name, test: true);
    }

    /** @return array<string, array{string}> */
    public static function names(): array
    {
        return [
            'half sign' => ['½ downpayment'], 'care of sign' => ['Quote ℅ Bea'], 'fullwidth slash' => ['quote／final'],
            'line breaks' => ["a\r\nX-Injected: 1"], 'right to left override' => ["invoice\u{202E}gnp.exe"], 'percent and quote' => ['50% "off"; filename=x.html'],
            'traversal' => ['../../../.env'], 'only Japanese' => ['見積書'], 'fraction slash' => ['1⁄2 paid'], 'fullwidth backslash' => ['a＼b'],
        ];
    }

    #[DataProvider('names')]
    public function test_every_accepted_document_name_downloads_as_a_plain_attachment(string $name): void
    {
        $id = $this->post($this->on($this->plan, '/documents'), ['file' => $this->file('q.pdf', "%PDF-1.4\n%%EOF"), 'category' => 'quotation', 'name' => $name], ['Accept' => 'application/json'])
            ->assertCreated()->json('data.documents.0.id');
        $answer = $this->get($this->on($this->plan, "/documents/{$id}"), ['Accept' => 'application/json']);
        $this->assertSame(200, $answer->getStatusCode());
        $header = $answer->headers->get('Content-Disposition');
        $this->assertStringStartsWith('attachment;', $header);
        $this->assertDoesNotMatchRegularExpression('/[\r\n\x{202E}]/u', $header);
        $answer->assertHeaderMissing('X-Injected')->assertHeader('Content-Type', 'application/pdf');
    }

    public function test_a_small_csv_with_very_many_columns_does_not_keep_the_server_busy(): void
    {
        // 24 KB of the allowed 1 MB; the work grows with columns times rows.
        $csv = 'Name'.str_repeat(',', 20000)."\n".str_repeat(",\n", 2000)."Ana\n";
        $start = hrtime(true);
        $this->post($this->on($this->plan, '/guests/import'), ['file' => $this->file('g.csv', $csv)], ['Accept' => 'application/json'])->assertSuccessful();
        $seconds = (hrtime(true) - $start) / 1e9;
        $this->assertLessThan(0.5, $seconds);
    }
}
