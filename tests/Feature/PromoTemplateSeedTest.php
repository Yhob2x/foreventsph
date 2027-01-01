<?php

namespace Tests\Feature;

use App\Enums\PromoComposition;
use App\Enums\PromoPalette;
use App\Enums\PromoPurpose;
use App\Enums\PromoRatio;
use App\Models\PromoTemplate;
use App\Models\SupplierCategory;
use App\Services\Promo\PromoContentBuilder;
use App\Support\Promo\PromoContent;
use App\Support\Promo\PromoLook;
use App\Support\Promo\PromoRenderer;
use App\Support\ShareCards\CardCanvas;
use Database\Seeders\PromoTemplateSeeder;
use Database\Seeders\SupplierCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/** The built-in Promo Studio templates (WP-2.15): complete data, no made-up claims, and every layout draws. */
class PromoTemplateSeedTest extends TestCase
{
    use RefreshDatabase;

    public function test_templates_are_complete_and_seeding_again_changes_nothing(): void
    {
        $this->seed([SupplierCategorySeeder::class, PromoTemplateSeeder::class]);
        $edited = PromoTemplate::query()->firstOrFail();
        $edited->update(['name' => 'Renamed by an admin']);
        $count = PromoTemplate::count();
        $this->seed(PromoTemplateSeeder::class);
        $this->assertSame($count, PromoTemplate::count());
        $this->assertSame('Renamed by an admin', $edited->fresh()->name);

        foreach (PromoTemplateSeeder::templates() as $key => $data) {
            $template = PromoTemplate::query()->where('seed_key', $key)->with(['categories', 'collection'])->sole();
            $this->assertNotNull($template->collection, $key);
            $this->assertCount(count($data['categories'] ?? []), $template->categories, $key);
            $this->assertSame([], array_diff(array_keys($template->copy), $template->composition->fields()), "{$key}: text its layout does not show");
            $this->assertLessThanOrEqual(255, mb_strlen($template->description), $key);
            foreach (PromoContentBuilder::LIMITS as $field => $max) {
                $this->assertLessThanOrEqual($max, mb_strlen($template->copy[$field] ?? ''), "{$key}.{$field}");
            }
            $this->assertArrayNotHasKey('price', array_filter($template->copy), "{$key}: a price must come from the supplier");
            $this->assertDoesNotMatchRegularExpression('/₱|\bbest\b|trusted|award|\d+\s*%|rated|#1|guarantee/i', json_encode([$template->copy, $template->description], JSON_UNESCAPED_UNICODE), $key);
            foreach (PromoLook::COLORS as $color) {
                $this->assertMatchesRegularExpression('/^#[0-9A-Fa-f]{6}$/', $template->look[$color], "{$key}.{$color}");
            }
            $this->assertGreaterThanOrEqual(4.5, PromoLook::contrast($template->look['ink'], $template->look['paper']), $key);
        }
    }

    public function test_every_category_has_a_free_design_of_its_own(): void
    {
        $this->seed([SupplierCategorySeeder::class, PromoTemplateSeeder::class]);

        $free = PromoTemplate::query()->where('tier', 'free')->with('categories')->get()->pluck('categories')->flatten()->pluck('slug')->unique();
        $this->assertSame([], SupplierCategory::pluck('slug')->diff($free)->values()->all(), 'categories without a free design of their own');
    }

    public function test_both_tiers_cover_every_purpose_and_category(): void
    {
        $this->seed(SupplierCategorySeeder::class);
        $templates = collect(PromoTemplateSeeder::templates());

        $this->assertEqualsCanonicalizing(array_column(PromoPurpose::cases(), 'value'), $templates->where('tier', 'free')->pluck('purpose')->unique()->values()->all());
        $named = $templates->where('tier', 'premium')->pluck('categories')->filter()->flatten()->unique();
        $this->assertSame([], SupplierCategory::pluck('slug')->diff($named)->values()->all(), 'categories without a premium design of their own');
        // Premium is more than free designs in other colours.
        $this->assertSame([], array_intersect($templates->where('tier', 'free')->pluck('composition')->all(), $templates->where('tier', 'premium')->pluck('composition')->all()));
        $this->assertSame([], array_diff(array_column(PromoComposition::cases(), 'value'), $templates->pluck('composition')->all()), 'layouts without a template');
    }

    /** @return iterable<string, array{PromoComposition}> */
    public static function compositions(): iterable
    {
        foreach (PromoComposition::cases() as $composition) {
            yield $composition->value => [$composition];
        }
    }

    #[DataProvider('compositions')]
    public function test_every_layout_draws_in_every_shape_full_and_empty(PromoComposition $composition): void
    {
        $data = collect(PromoTemplateSeeder::templates())->firstWhere('composition', $composition->value);
        $template = new PromoTemplate(collect($data)->only(['composition', 'look', 'copy'])->all());
        $look = PromoLook::from($data['look'], '#FFE94A'); // a light highlight a supplier may pick
        $empty = new PromoContent(null, null, null, null, [], null, 'Ana', null, null, [], null, [], null);

        $full = app(PromoContentBuilder::class)->sample($template);
        foreach (PromoRatio::cases() as $ratio) {
            foreach ([$full, $empty] as $content) {
                $bytes = app(PromoRenderer::class)->render($composition, $look, $content, $ratio, 'jpg', 300);
                [$w, $h] = $ratio->size();
                $this->assertSame([300, (int) round($h * 300 / $w)], array_slice(getimagesizefromstring($bytes), 0, 2));
            }
        }
    }

    #[DataProvider('compositions')]
    public function test_the_longest_details_still_fit_every_shape(PromoComposition $composition): void
    {
        $data = collect(PromoTemplateSeeder::templates())->firstWhere('composition', $composition->value);
        $sample = app(PromoContentBuilder::class)->sample(new PromoTemplate(collect($data)->only(['composition', 'look', 'copy'])->all()));
        $long = [
            'headline' => 'Complete wedding photography and same-day edit video coverage package',
            'subline' => 'Full-day coverage for the ceremony and reception with two photographers, one videographer and a printed album for the family',
            'body' => str_repeat('We prepare everything with you from the first meeting to the last song of the night. ', 3),
            'price' => '₱125,000 – ₱185,500.50 per head', 'cta' => 'Send us your preferred date and venue now',
            'details' => array_fill(0, 6, 'Two photographers and one videographer for the whole day'),
        ];
        $shown = array_intersect_key($long, array_flip($composition->fields()));
        $content = new PromoContent(...[...get_object_vars($sample), ...$shown,
            'photos' => [], // text boxes are the same without them, and drawing is much faster
            'name' => 'Maria Concepcion Villanueva-Dela Peña Events, Catering and Photography Services', 'category' => 'Event Styling & Florists', 'location' => 'Kabankalan City',
            'contacts' => ['0917 123 4567', 'facebook.com/mariaconcepcionvillanuevaevents', 'bookings@mariaconcepcionvillanuevaevents.example.ph'],
            'url' => 'http://localhost:8000/suppliers/maria-concepcion-villanueva-dela-pena-events-catering']);

        foreach ([PromoRatio::Square, PromoRatio::Portrait, PromoRatio::Landscape] as $ratio) {
            foreach ($composition->mirrors() ? [false, true] : [false] as $mirrored) {
                [$w, $h] = $ratio->size();
                $drawn = new PromoContent(...[...get_object_vars($content), 'mirrored' => $mirrored]);
                $look = PromoLook::from($data['look']);
                $painter = $composition->painter();
                $this->assertLessThanOrEqual(1, (new $painter(new CardCanvas($look->paper, $w, $h, 1), $drawn, $look, $ratio))->paint($composition), "{$composition->value} {$ratio->value}: text does not fit");
            }
        }
    }

    public function test_a_story_continues_the_ground_of_its_layout(): void
    {
        $look = PromoLook::from(['paper' => '#FFFFFF', 'ink' => '#111111', 'muted' => '#444444', 'accent' => '#F4512C', 'soft' => '#EEEEEE', 'font' => 'Anton-Regular']);
        $content = new PromoContent('Now accepting bookings', null, null, null, [], null, 'Ana', null, null, [], null, [], null);
        $story = imagecreatefromstring(app(PromoRenderer::class)->render(PromoComposition::BookingNotice, $look, $content, PromoRatio::Story, 'png', 270));
        $this->assertSame([270, 480], [imagesx($story), imagesy($story)]);
        foreach ([2, 477] as $y) {
            $this->assertSame(0xF4512C, imagecolorat($story, 135, $y) & 0xFFFFFF);
        }
    }

    public function test_palettes_are_readable(): void
    {
        foreach (PromoPalette::cases() as $palette) {
            $colors = $palette->colors();
            $this->assertGreaterThanOrEqual(4.5, PromoLook::contrast($colors['ink'], $colors['paper']), $palette->value);
            $this->assertGreaterThanOrEqual(4.5, PromoLook::contrast($colors['muted'], $colors['paper']), $palette->value);
        }
    }
}
