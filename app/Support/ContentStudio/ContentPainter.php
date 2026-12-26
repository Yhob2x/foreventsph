<?php

namespace App\Support\ContentStudio;

use App\Enums\ContentLayout;
use App\Enums\PromoRatio;
use App\Support\ShareCards\CardCanvas;
use App\Support\ShareCards\CardFont;
use GdImage;

/**
 * Draws a Content Studio post with GD (WP-9.19). Flat paper, one accent color, large type, thin lines. Text sizes follow
 * the room there is, never below MIN, which still reads on a phone where a post is about a third of its size.
 */
final class ContentPainter
{
    /** Raise when a layout changes, so cached thumbnails are drawn again. */
    public const VERSION = 1;

    private const MIN = 24;

    private CardCanvas $c;

    /** @var array<string, ?string> */
    private array $color;

    private CardFont $display;

    private CardFont $strong = CardFont::SansSemibold;

    private bool $wide;

    /** The area for content: left, top, right, bottom. */
    private float $x;

    private float $top;

    private float $right;

    private float $bottom;

    /**
     * @param  array<string, mixed>  $data  snapshot payload
     * @param  array<string, mixed>  $design  normalized
     * @param  list<array{image: GdImage, credit: string, x: float, y: float, zoom: float}>  $photos
     */
    public function __construct(private readonly ContentLayout $layout, private readonly array $data, private readonly array $design, private readonly array $photos,
        private readonly ?GdImage $logo, private readonly string $site, private readonly PromoRatio $ratio) {}

    /** How many pictures the post has. */
    public static function slides(ContentLayout $layout, array $design): int
    {
        return $layout === ContentLayout::EducationalCarousel ? count($design['points']) + 2 : 1;
    }

    /** @param 'jpg'|'png' $format */
    public function render(string $format, ?int $width = null, int $slide = 1): string
    {
        [$w, $h] = $this->ratio->size();
        $this->color = ContentDesign::PALETTES[$this->design['palette']];
        $this->display = match ($this->design['typography']) {
            'modern' => CardFont::SansBold, 'geometric' => CardFont::Geometric, default => CardFont::Serif,
        };
        $this->c = new CardCanvas($this->color['paper'], $w, $h, $width === null ? 2 : 1);
        $this->wide = $this->ratio === PromoRatio::Landscape;
        // Stories keep the top and bottom clear of the app's own buttons.
        [$side, $edge, $foot] = match ($this->ratio) {
            PromoRatio::Landscape => [56, 48, 44], PromoRatio::Story => [84, 250, 270], default => [72, 68, 62],
        };
        [$this->x, $this->top, $this->right, $this->bottom] = [$side, $edge, $w - $side, $h - $foot];

        match ($this->layout) {
            ContentLayout::EditorialRanking => $this->ranking(),
            ContentLayout::SupplierSpotlight => $this->spotlight(),
            ContentLayout::FeaturedPortfolio => $this->portfolio(),
            ContentLayout::MarketplaceStatistics => $this->statistics(),
            ContentLayout::CategoryHighlight => $this->category(),
            ContentLayout::LocationHighlight => $this->location(),
            ContentLayout::EventTips => $this->tips(),
            ContentLayout::Announcement => $this->announcement(),
            ContentLayout::PromotionalBanner => $this->banner(),
            ContentLayout::EducationalCarousel => $this->carousel($slide),
        };

        return $this->c->encode($format, $width);
    }

    // Layouts.

    private function ranking(): void
    {
        $entries = $this->data['entries'];
        $this->header();
        $this->footer();
        $this->basis();
        [$x, $w] = [$this->x, $this->right - $this->x];
        $columns = $this->wide && count($entries) > 5 ? 2 : 1;
        if ($columns === 2) {
            $y = $this->heading($this->x, $this->top + 56, $w, 1, 48);
            $y = $this->paragraph($this->design['subtitle'], $this->x, $y + 4, $w, 1, 25, 20, $this->color['muted']) + 14;
        } elseif ($this->wide) {
            // Headline on the left, the list on the right.
            $y = $this->heading($this->x, $this->top + 78, 400, 4, 58);
            $this->paragraph($this->design['subtitle'], $this->x, $y + 14, 400, 3, 27, self::MIN, $this->color['muted']);
            [$x, $y, $w] = [530, $this->top, $this->right - 530];
        } else {
            $y = $this->heading($this->x, $this->top + 80, $w, 2, count($entries) > 7 && $this->ratio === PromoRatio::Square ? 66 : 84);
            $y = $this->paragraph($this->design['subtitle'], $this->x, $y + 12, $w, 2, 32, 26, $this->color['muted']) + 26;
        }

        $perColumn = (int) ceil(count($entries) / $columns);
        $gap = 44;
        $columnWidth = ($w - $gap * ($columns - 1)) / $columns;
        $row = min(($this->bottom - $y) / $perColumn, $this->ratio === PromoRatio::Story ? 190 : 150);
        // With room for two lines, what the business does stands under the name; else beside it, where it fits.
        $below = $row >= 82 && $this->detail($entries[0]) !== [];
        $size = min(46, $below ? $row * 0.4 : $row * 0.56);
        $number = $this->data['ordered'] ? $this->c->measure('00', $size * 1.1, $this->display) + $size * 0.7 : 0;
        // One size for all names, so no business looks larger than another.
        $name = min(array_map(fn (array $entry) => $this->c->fit(CardCanvas::clean($entry['name']) ?? 'Event supplier', $columnWidth - $number, 1, $size, min($size, self::MIN), $this->strong)['size'], $entries));
        foreach ($entries as $i => $entry) {
            [$cx, $cy] = [$x + intdiv($i, $perColumn) * ($columnWidth + $gap), $y + ($i % $perColumn) * $row];
            $this->c->rect($cx, $cy, $columnWidth, 1.5, $this->color['line']);
            if ($this->data['ordered']) {
                $this->c->text(str_pad((string) $entry['place'], 2, '0', STR_PAD_LEFT), $cx, $cy + ($row - $size * 1.1) / 2, $size * 1.1, $this->display, $this->color['accent']);
            }
            $this->entry($entry, $cx + $number, $cy, $columnWidth - $number, $row, $name, $below);
        }
    }

    /** The name of one place on the list, and what the business does. */
    private function entry(array $entry, float $x, float $y, float $w, float $row, float $size, bool $below): void
    {
        $name = CardCanvas::clean($entry['name']) ?? 'Event supplier';
        $details = $this->detail($entry);
        if ($below) {
            $small = max(self::MIN, min(28, $size * 0.64));
            $top = $y + ($row - $size - $small * 1.3) / 2;
            $this->line($name, $x, $top, $w, $size, $this->strong, $this->color['ink'], $size);
            $this->line($details[0] ?? '', $x, $top + $size * 1.08 + 4, $w, $small, CardFont::Sans, $this->color['muted'], 20);

            return;
        }
        $this->line($name, $x, $y + ($row - $size) / 2, $w, $size, $this->strong, $this->color['ink'], $size);
        $free = $w - $this->c->measure($name, $size, $this->strong) - 28;
        foreach ($details as $detail) {
            if ($this->c->measure($detail, self::MIN, CardFont::Sans) <= $free) {
                $this->c->text($detail, $x + $w, $y + ($row - self::MIN) / 2, self::MIN, CardFont::Sans, $this->color['muted'], align: 'right');
                break;
            }
        }
    }

    /** What can stand beside a name, from the longest to the shortest. @return list<string> */
    private function detail(array $entry): array
    {
        $parts = array_values(array_filter([$this->shows('category') ? $entry['category'] : null, $this->shows('town') ? $entry['town'] : null]));

        return count($parts) > 1 ? [implode(' · ', $parts), ...$parts] : $parts;
    }

    private function spotlight(): void
    {
        $supplier = $this->data['supplier'];
        if ($this->photos === []) {
            $this->header();
            $this->footer($this->shows('url') ? $this->profile() : null);
            $this->basis();
            $this->about($this->x, $this->top + ($this->wide ? 74 : 110), $this->right - $this->x, true);

            return;
        }
        if ($this->wide) {
            $this->photo(0, 0, 0, 540, $this->c->height);
            $this->x = 588;
            $this->header();
            $this->footer($this->shows('url') ? $this->profile() : null);
            $this->basis();
            $this->about($this->x, $this->top + 62, $this->right - $this->x, false);

            return;
        }
        $words = mb_strlen($this->design['subtitle'].$this->design['description'].($this->shows('intro') ? $supplier['intro'] : ''));
        $height = match ($this->ratio) {
            PromoRatio::Story => $words < 100 ? 1120 : 900, PromoRatio::Portrait => $words < 100 ? 790 : 690, default => 500,
        };
        $this->photo(0, 0, 0, $this->c->width, $height);
        $this->footer($this->shows('url') ? $this->profile() : null, true);
        $this->basis();
        $this->about($this->x, $height + 40, $this->right - $this->x, false);
    }

    /** Label, name, place, words and services of a business, from the top down while there is room. */
    private function about(float $x, float $y, float $w, bool $large): void
    {
        $supplier = $this->data['supplier'];
        if ($this->logo !== null && $this->shows('logo')) {
            $size = $this->wide ? 76 : 104;
            $this->c->photo($this->logo, CardCanvas::shape('circle', $this->right - $size, $y, $size, $size), $this->right - $size, $y, $size, $size, [0.5, 0.5]);
            $label = $w - $size - 24;
        }
        $y = $this->paragraph($this->design['headline'], $x, $y, $label ?? $w, $this->wide ? 2 : 1, $this->wide ? 26 : 30, self::MIN, $this->color['accent'], $this->strong) + 8;
        $fit = $this->c->fit(CardCanvas::clean($supplier['name']) ?? 'Event supplier', $label ?? $w, 2, $large && ! $this->wide ? 104 : ($this->wide ? 54 : 74), 36, $this->display);
        $y = $this->draw($fit, $x, $y, $this->display, $this->color['ink'], 1.06) + 10;
        $y = $this->paragraph(implode(' · ', array_filter([$supplier['category'], $supplier['town']])), $x, $y, $w, 1, $this->wide ? 26 : 32, self::MIN, $this->color['muted']) + 16;
        foreach ([
            [$this->design['subtitle'], 2, $this->strong, $this->color['ink']],
            [$this->design['description'], 3, CardFont::Sans, $this->color['ink']],
            [$this->shows('intro') && filled($supplier['intro']) ? '“'.trim((string) $supplier['intro']).'”' : '', 3, CardFont::Sans, $this->color['ink']],
            [$this->shows('services') && $supplier['services'] !== [] ? implode('  ·  ', $supplier['services']) : '', 2, $this->strong, $this->color['accent']],
        ] as [$text, $lines, $font, $color]) {
            $size = $this->wide ? 25 : 31;
            // A part that has no room is left out whole, not cut.
            $room = (int) floor(($this->bottom - $y) / ($size * 1.32));
            if (filled($text) && $room >= 1) {
                $y = $this->paragraph($text, $x, $y, $w, min($lines, $room), $size, self::MIN, $color, $font) + 14;
            }
        }
    }

    private function portfolio(): void
    {
        $supplier = $this->data['supplier'];
        $count = count($this->photos);
        $gap = 12;
        if ($count === 0) {
            $this->spotlight();

            return;
        }
        if ($this->wide) {
            $this->mosaic(0, 0, 660, $this->c->height, $gap);
            $this->x = 704;
            $this->header();
            [$x, $y, $w] = [$this->x, $this->top + 70, $this->right - $this->x];
        } else {
            $height = match ($this->ratio) {
                PromoRatio::Story => $this->design['description'] === '' ? 1240 : 1060, PromoRatio::Portrait => $this->design['description'] === '' ? 900 : 830, default => 610,
            };
            $this->mosaic(0, 0, $this->c->width, $height, $gap);
            [$x, $y, $w] = [$this->x, $height + 34, $this->right - $this->x];
        }
        $this->footer($this->shows('url') ? $this->profile() : null, ! $this->wide);
        $this->basis();
        $y = $this->paragraph($this->design['headline'], $x, $y, $w, $this->wide ? 2 : 1, $this->wide ? 26 : 30, self::MIN, $this->color['accent'], $this->strong) + 6;
        $title = $this->design['subtitle'] !== '' ? $this->design['subtitle'] : $supplier['name'];
        $fit = $this->c->fit(CardCanvas::clean($title) ?? 'Portfolio', $w, $this->wide ? 3 : 2, $this->wide ? 48 : 64, 34, $this->display);
        $y = $this->draw($fit, $x, $y, $this->display, $this->color['ink'], 1.08) + 8;
        $by = implode(' · ', array_filter([$title === $supplier['name'] ? null : $supplier['name'], $supplier['category'], $supplier['town']]));
        $y = $this->paragraph($by, $x, $y, $w, 2, $this->wide ? 26 : 30, self::MIN, $this->color['muted']) + 12;
        $room = (int) floor(($this->bottom - $y) / 38);
        if ($room >= 1) {
            $this->paragraph($this->design['description'], $x, $y, $w, min(3, $room), 28, self::MIN, $this->color['ink']);
        }
    }

    private function statistics(): void
    {
        $this->header();
        $this->footer();
        $this->basis();
        $w = $this->right - $this->x;
        $y = $this->heading($this->x, $this->top + ($this->wide ? 62 : 84), $w, $this->wide ? 1 : 2, $this->wide ? 56 : 84);
        $y = $this->paragraph($this->design['subtitle'], $this->x, $y + 10, $w, $this->wide ? 1 : 2, $this->wide ? 26 : 32, $this->wide ? 20 : self::MIN, $this->color['muted']) + ($this->wide ? 22 : 36);

        $stats = array_values(array_filter($this->data['stats'], fn (array $stat) => ! in_array($stat['key'], $this->design['hidden'], true)));
        $numbers = array_values(array_filter($stats, fn (array $stat) => $stat['rows'] === []));
        $lists = array_values(array_filter($stats, fn (array $stat) => $stat['rows'] !== []));
        $gap = 32;
        $listHeight = $this->wide ? 76 : 112;
        $listColumns = $this->wide ? min(2, max(1, count($lists))) : 1;
        $area = $this->bottom - $y - $listHeight * ceil(count($lists) / $listColumns);
        $label = $this->wide ? 24 : 28;
        // More columns only when the figures would become small.
        $columns = $this->wide ? min(4, max(1, count($numbers))) : (count($numbers) > 1 ? 2 : 1);
        while (! $this->wide && $columns < 4 && $area / max(1, ceil(count($numbers) / $columns)) < 124) {
            $columns++;
        }
        $rows = (int) ceil(count($numbers) / $columns);
        $row = $rows === 0 ? 0 : min($area / $rows, $this->wide ? 190 : 330);
        $cell = ($w - $gap * ($columns - 1)) / $columns;
        $size = max(30, min($this->wide ? 92 : 168, $row - $label * 1.4 - 28));
        foreach ($numbers as $i => $stat) {
            [$cx, $cy] = [$this->x + ($i % $columns) * ($cell + $gap), $y + intdiv($i, $columns) * $row];
            $this->c->rect($cx, $cy, $cell, 1.5, $this->color['line']);
            $this->line(number_format((int) $stat['value']), $cx, $cy + 12, $cell, $size, $this->display, $this->color['accent'], 30);
            $this->line($stat['label'], $cx, $cy + 14 + $size * 1.04, $cell, $label, CardFont::Sans, $this->color['ink'], 20);
        }
        $y += $rows * $row;
        $cell = ($w - $gap * ($listColumns - 1)) / $listColumns;
        foreach ($lists as $i => $stat) {
            [$cx, $cy] = [$this->x + ($i % $listColumns) * ($cell + $gap), $y + intdiv($i, $listColumns) * $listHeight];
            $size = $this->wide ? 26 : 34;
            $parts = array_map(fn (array $item) => $item['name'].($item['value'] === null ? '' : ' '.number_format((int) $item['value'])), $stat['rows']);
            // Whole names only: the last ones are left out when they do not fit.
            while (count($parts) > 1 && $this->c->measure(implode('  ·  ', $parts), 22, $this->strong) > $cell) {
                array_pop($parts);
            }
            $this->c->rect($cx, $cy, $cell, 1.5, $this->color['line']);
            $this->line($stat['label'], $cx, $cy + 12, $cell, $this->wide ? 20 : self::MIN, CardFont::Sans, $this->color['muted'], 20);
            $this->line(implode('  ·  ', $parts), $cx, $cy + ($this->wide ? 38 : 48), $cell, $size, $this->strong, $this->color['ink'], 20);
        }
    }

    private function category(): void
    {
        $count = count($this->photos);
        if ($count === 0) {
            $this->location();

            return;
        }
        if ($this->wide) {
            $this->mosaic(0, 0, 600, $this->c->height, 10, true);
            $this->x = 648;
            $this->header();
            $y = $this->top + 62;
        } else {
            $height = match ($this->ratio) {
                PromoRatio::Story => 860, PromoRatio::Portrait => 640, default => 460,
            };
            $this->mosaic(0, 0, $this->c->width, $height, 10, true);
            $y = $height + 40;
        }
        $this->footer($this->site, ! $this->wide);
        $this->basis();
        $this->placeText($y, false);
    }

    private function location(): void
    {
        if ($this->photos !== [] && $this->wide) {
            $this->photo(0, 760, 0, $this->c->width - 760, $this->c->height);
            $this->right = 704;
        }
        $this->header();
        $this->footer($this->site);
        $this->basis();
        if (! $this->wide && $this->photos !== []) {
            // One photo across the top.
            $height = match ($this->ratio) {
                PromoRatio::Story => 470, PromoRatio::Portrait => 330, default => 210,
            };
            $this->photo(0, $this->x, $this->top + 62, $this->right - $this->x, $height);
            $this->top += $height + 20;
        }
        $this->placeText($this->top + ($this->wide ? 62 : 84), true);
    }

    /** Label, large name, how many suppliers, a sentence and the list. */
    private function placeText(float $y, bool $rows): void
    {
        $w = $this->right - $this->x;
        $y = $this->paragraph($this->design['headline'], $this->x, $y, $w, $this->wide ? 2 : 1, $this->wide ? 26 : 32, self::MIN, $this->color['accent'], $this->strong) + 6;
        $fit = $this->c->fit(CardCanvas::clean($this->data['name']) ?? '', $w, 2, $this->wide ? 60 : 96, 40, $this->display);
        $y = $this->draw($fit, $this->x, $y, $this->display, $this->color['ink'], 1.04) + 10;
        $y = $this->paragraph($this->design['subtitle'], $this->x, $y, $w, $this->wide ? 1 : 2, $this->wide ? 26 : 32, $this->wide ? 20 : self::MIN, $this->color['muted']) + 10;
        if ($this->shows('count')) {
            $y = $this->paragraph($this->data['count'] === 1 ? '1 published supplier' : number_format($this->data['count']).' published suppliers', $this->x, $y, $w, 1, $this->wide ? 27 : 34, self::MIN, $this->color['ink'], $this->strong) + 10;
        }
        $lines = $this->shows('lines') ? $this->data['lines'] : [];
        $size = $this->wide ? 25 : 30;
        // The list needs its room before the sentence gets any.
        $listMin = $lines === [] ? 0 : ($rows ? min(3, count($lines)) * 48 : $size * 1.4);
        $room = (int) floor(($this->bottom - $y - $listMin - 16) / ($size * 1.32));
        if ($this->design['description'] !== '' && $room >= 1) {
            $y = $this->paragraph($this->design['description'], $this->x, $y, $w, min(3, $room), $size, self::MIN, $this->color['muted']) + 16;
        }
        if ($lines === []) {
            return;
        }
        if (! $rows) {
            $fits = (int) floor(($this->bottom - $y) / ($size * 1.32));
            if ($fits < 1) {
                return;
            }
            $this->paragraph(implode('  ·  ', array_map(fn (array $line) => "{$line['name']} {$line['value']}", $lines)), $this->x, $y, $w, min(2, $fits), $size, 22, $this->color['ink']);

            return;
        }
        // Whole rows only: the names that fit, most suppliers first.
        $columns = $this->wide || $this->ratio === PromoRatio::Square ? 2 : 1;
        $perColumn = max(1, min((int) ceil(count($lines) / $columns), (int) floor(($this->bottom - $y) / 48)));
        $height = min(($this->bottom - $y) / $perColumn, $this->ratio === PromoRatio::Story ? 84 : 72);
        $cell = ($w - 32 * ($columns - 1)) / $columns;
        foreach (array_slice($lines, 0, $perColumn * $columns) as $i => $line) {
            [$cx, $cy] = [$this->x + ($i % $columns) * ($cell + 32), $y + intdiv($i, $columns) * $height];
            $this->c->rect($cx, $cy, $cell, 1.5, $this->color['line']);
            $text = $this->wide ? 24 : 30;
            $this->c->text(number_format((int) $line['value']), $cx + $cell, $cy + ($height - $text) / 2, $text, $this->strong, $this->color['accent'], align: 'right');
            $this->line($line['name'], $cx, $cy + ($height - $text) / 2, $cell - 70, $text, CardFont::Sans, $this->color['ink'], 20);
        }
    }

    private function tips(): void
    {
        $this->header();
        $this->footer($this->shows('url') ? $this->site : null);
        $w = $this->right - $this->x;
        if ($this->wide) {
            $y = $this->heading($this->x, $this->top + 78, 380, 4, 54);
            $this->paragraph($this->design['subtitle'], $this->x, $y + 12, 380, 3, 26, self::MIN, $this->color['muted']);
            $this->points(490, $this->top, $this->right - 490, count($this->design['points']) > 3 ? 2 : 1);

            return;
        }
        $y = $this->heading($this->x, $this->top + 80, $w, 2, 84);
        $y = $this->paragraph($this->design['subtitle'], $this->x, $y + 10, $w, 2, 32, 26, $this->color['muted']) + 30;
        $this->points($this->x, $y, $w, 1);
    }

    /** Numbered lines, as large as all of them fit. */
    private function points(float $x, float $y, float $w, int $columns): void
    {
        $points = array_map(fn (string $point) => CardCanvas::clean($point) ?? '', $this->design['points']);
        if ($points === []) {
            return;
        }
        $perColumn = (int) ceil(count($points) / $columns);
        $gap = 36;
        $cell = ($w - $gap * ($columns - 1)) / $columns;
        for ($size = $columns > 1 ? 28 : ($this->ratio === PromoRatio::Story ? 44 : 38); ; $size -= 1) {
            $indent = $size * 1.9;
            $wrapped = array_map(fn (string $point) => $this->c->lines($point, $cell - $indent, $size, CardFont::Sans), $points);
            $tallest = 0;
            foreach (array_chunk($wrapped, $perColumn) as $column) {
                $tallest = max($tallest, array_sum(array_map(fn (array $lines) => count($lines) * $size * 1.28 + $size * 0.9, $column)));
            }
            if ($tallest <= $this->bottom - $y || $size <= 19) {
                break;
            }
        }
        $spare = min($size * 1.1, max(0, ($this->bottom - $y - $tallest) / $perColumn));
        foreach (array_chunk($wrapped, $perColumn, true) as $c => $column) {
            $cy = $y;
            $cx = $x + $c * ($cell + $gap);
            foreach ($column as $i => $lines) {
                $this->c->rect($cx, $cy, $cell, 1.5, $this->color['line']);
                $cy += ($size * 0.9 + $spare) / 2;
                $this->c->text((string) ($i + 1), $cx, $cy, $size * 1.05, $this->display, $this->color['accent']);
                foreach ($lines as $line) {
                    $this->c->text($line, $cx + $indent, $cy, $size, CardFont::Sans, $this->color['ink']);
                    $cy += $size * 1.28;
                }
                $cy += ($size * 0.9 + $spare) / 2;
            }
        }
    }

    private function announcement(): void
    {
        $w = $this->right - $this->x;
        if ($this->photos !== [] && $this->wide) {
            $this->photo(0, 720, 0, $this->c->width - 720, $this->c->height);
            $this->right = 672;
            $w = $this->right - $this->x;
        } elseif ($this->photos !== []) {
            $height = match ($this->ratio) {
                PromoRatio::Story => 760, PromoRatio::Portrait => 520, default => 330,
            };
            $this->photo(0, 0, 0, $this->c->width, $height);
            $this->top = $height + 36;
        }
        $this->header();
        $this->footer($this->shows('url') ? $this->site : null);
        $this->basis();
        $this->message($w, $this->top + ($this->wide ? 70 : 92), $this->wide ? 66 : 112);
    }

    private function banner(): void
    {
        $w = $this->right - $this->x;
        if ($this->photos !== [] && $this->wide) {
            $this->photo(0, 700, 0, $this->c->width - 700, $this->c->height);
            $this->right = 652;
            $w = $this->right - $this->x;
        } elseif ($this->photos !== []) {
            $height = match ($this->ratio) {
                PromoRatio::Story => 880, PromoRatio::Portrait => 600, default => 440,
            };
            $this->photo(0, 0, $this->c->height - $height, $this->c->width, $height);
            $this->bottom = $this->c->height - $height - 40;
        }
        $this->header();
        if ($this->photos === [] || $this->wide) {
            $this->footer($this->shows('url') ? $this->site : null);
        } elseif ($this->shows('url')) {
            // The photo takes the foot of the picture, so the address stands above it.
            $this->line($this->site, $this->x, $this->bottom - 28, $w, 26, $this->strong, $this->color['muted']);
            $this->bottom -= 46;
        }
        $this->basis();
        $this->message($w, $this->top + ($this->wide ? 66 : 84), $this->wide ? 60 : ($this->photos === [] ? 120 : 88));
    }

    /** Figure, headline, texts and button. All shrink together until everything fits, so nothing overlaps. */
    private function message(float $w, float $y, float $size): void
    {
        $figure = $this->data['figure'] ?? null;
        $texts = array_values(array_filter([$this->design['subtitle'], $this->design['description']]));
        // The place or service that a banner is about.
        if (isset($this->data['name'])) {
            array_unshift($texts, $this->data['name'].($this->shows('count') ? ' · '.($this->data['count'] === 1 ? '1 published supplier' : number_format($this->data['count']).' published suppliers') : ''));
        }
        $headline = CardCanvas::clean($this->design['headline']) ?? '';
        $large = $this->ratio === PromoRatio::Story || $this->ratio === PromoRatio::Portrait ? 1.3 : 1.0;
        // The headline gets at most four lines.
        while ($size > 40 && count($this->c->lines($headline, $w, $size * $large * ($figure === null ? 1 : 0.6), $this->display)) > 4) {
            $size -= 2;
        }
        for ($scale = $large; ; $scale -= 0.05) {
            $small = max(22, ($this->wide ? 27 : 34) * $scale);
            $number = $figure === null ? 0 : ($this->wide ? 110 : 180) * $scale;
            $button = $this->design['cta'] === '' ? 0 : max(24, ($this->wide ? 25 : 32) * min(1, $scale));
            $title = max(34, $size * $scale * ($figure === null ? 1 : 0.6));
            $lines = $headline === '' ? [] : $this->c->lines($headline, $w, $title, $this->display);
            $height = ($number > 0 ? $number * 1.06 + $small * 2 : 0) + count($lines) * $title * 1.08 + $small * 0.7 + ($button > 0 ? $button * 2.1 + $small * 0.5 : 0)
                + array_sum(array_map(fn (string $text) => count($this->c->lines(CardCanvas::clean($text) ?? '', $w, $small, CardFont::Sans)) * $small * 1.32 + $small * 0.4, $texts));
            if ($height <= $this->bottom - $y || $scale <= 0.5) {
                break;
            }
        }
        if ($figure !== null) {
            $this->line(number_format((int) $figure['value']), $this->x, $y, $w, $number, $this->display, $this->color['accent'], 60);
            $y = $this->paragraph($figure['label'], $this->x, $y + $number * 1.06, $w, 1, $small, 20, $this->color['ink'], $this->strong) + $small * 0.68;
        }
        $y = $this->draw(['lines' => $lines, 'size' => $title], $this->x, $y, $this->display, $this->color['ink'], 1.08) + $small * 0.7;
        foreach ($texts as $i => $text) {
            $first = $i === 0 && count($texts) > 1;
            $room = max(1, (int) floor(($this->bottom - $y - ($button > 0 ? $button * 2.6 : 0)) / ($small * 1.32)));
            $y = $this->paragraph($text, $this->x, $y, $w, $room, $small, $small, $first ? $this->color['ink'] : $this->color['muted'], $first ? $this->strong : CardFont::Sans) + $small * 0.4;
        }
        if ($button > 0) {
            $this->button($this->x, $y + $small * 0.4, $w, $button);
        }
    }

    private function carousel(int $slide): void
    {
        $total = self::slides($this->layout, $this->design);
        $this->header("{$slide} / {$total}");
        $this->footer($this->shows('url') ? $this->site : null);
        $w = $this->right - $this->x;
        if ($slide <= 1) {
            $fit = $this->c->fit(CardCanvas::clean($this->design['headline']) ?? '', $w, 4, 136, 60, $this->display);
            $y = $this->draw($fit, $this->x, 250, $this->display, $this->color['ink'], 1.04) + 28;
            $this->paragraph($this->design['subtitle'], $this->x, $y, $w, 3, 42, 30, $this->color['muted']);
            $this->line('Swipe to read', $this->x, $this->bottom - 40, $w, 30, $this->strong, $this->color['accent']);

            return;
        }
        if ($slide >= $total) {
            $fit = $this->c->fit(CardCanvas::clean($this->design['cta'] !== '' ? $this->design['cta'] : $this->design['footer']) ?? '', $w, 4, 116, 56, $this->display);
            $y = $this->draw($fit, $this->x, 300, $this->display, $this->color['ink'], 1.06) + 36;
            $this->paragraph($this->site, $this->x, $y, $w, 1, 44, 28, $this->color['accent'], $this->strong);

            return;
        }
        $this->c->text((string) ($slide - 1), $this->x - 4, 190, 230, $this->display, $this->color['accent']);
        $this->c->rect($this->x, 470, 96, 4, $this->color['accent']);
        $fit = $this->c->fit(CardCanvas::clean($this->design['points'][$slide - 2]) ?? '', $w, 5, 72, 44, CardFont::SansSemibold);
        $this->draw($fit, $this->x, 520, CardFont::SansSemibold, $this->color['ink'], 1.2);
    }

    // Parts.

    /** The logo, and on the right what the post is about. */
    private function header(?string $note = null): void
    {
        $size = $this->wide ? 25 : 32;
        $this->c->wordmark($this->x, $this->top, $size, $this->color['ink'], $this->color['mark']);
        if ($note !== null) {
            $this->c->text($note, $this->right, $this->top + 2, $size * 0.86, CardFont::Sans, $this->color['muted'], align: 'right');
        }
    }

    /** Line at the foot: the footer text, and an address on the right. Under a photo the logo stands here. Moves `bottom` up. */
    private function footer(?string $address = null, bool $logo = false): void
    {
        $size = $this->wide ? 22 : 26;
        $y = $this->bottom - $size;
        $w = $this->right - $this->x;
        $left = CardCanvas::clean($this->design['footer']);
        if ($logo) {
            $this->c->wordmark($this->x, $y - 2, $size + 2, $this->color['ink'], $this->color['mark']);
            $used = $this->c->wordmarkWidth($size + 2) + 32;
            if (($address ?? $left) !== null) {
                $fit = $this->c->fit($address ?? $left, $w - $used, 1, $size, 20, CardFont::Sans);
                $this->c->text($fit['lines'][0], $this->right, $y, $fit['size'], CardFont::Sans, $this->color['muted'], align: 'right');
            }
        } else {
            $both = $left !== null && $address !== null && $this->c->measure($left, $size, CardFont::Sans) + $this->c->measure($address, $size, $this->strong) + 40 <= $w;
            if ($address !== null && ($both || $left === null)) {
                $fit = $this->c->fit($address, $w, 1, $size, 18, $this->strong);
                $this->c->text($fit['lines'][0], $this->right, $y, $fit['size'], $this->strong, $this->color['ink'], align: 'right');
            } elseif ($address !== null) {
                // Not enough room side by side: the address first, it is what people need.
                $left = $address;
            }
            if ($left !== null) {
                $this->line($left, $this->x, $y, $w, $size, CardFont::Sans, $this->color['muted'], 18);
            }
        }
        $this->c->rect($this->x, $y - ($this->wide ? 16 : 24), $w, 1.5, $this->color['line']);
        $this->bottom = $y - ($this->wide ? 32 : 46);
    }

    /** What the picture is based on. Always drawn: no option turns it off. Moves `bottom` up. */
    private function basis(): void
    {
        $text = CardCanvas::clean($this->data['basis'] ?? null);
        if ($text === null) {
            return;
        }
        $size = $this->wide ? 20 : 24;
        $lines = $this->c->lines($text, $this->right - $this->x, $size, CardFont::Sans);
        $height = count($lines) * $size * 1.28;
        foreach ($lines as $i => $line) {
            $this->c->text($line, $this->x, $this->bottom - $height + $i * $size * 1.28, $size, CardFont::Sans, $this->color['muted']);
        }
        $this->bottom -= $height + ($this->wide ? 14 : 22);
    }

    private function button(float $x, float $y, float $w, float $size): void
    {
        $fit = $this->c->fit(CardCanvas::clean($this->design['cta']) ?? '', $w - $size * 2.4, 1, $size, 20, $this->strong);
        [$bw, $bh] = [$this->c->measure($fit['lines'][0], $fit['size'], $this->strong) + $size * 2.4, $size * 2.1];
        $this->c->polygon(CardCanvas::shape('rounded', $x, $y, $bw, $bh, $bh / 2), $this->color['accent']);
        $this->c->text($fit['lines'][0], $x + $bw / 2, $y + ($bh - $fit['size']) / 2, $fit['size'], $this->strong, $this->color['paper'], align: 'center');
    }

    /** @param bool $even equal columns instead of one large photo */
    private function mosaic(float $x, float $y, float $w, float $h, float $gap, bool $even = false): void
    {
        $count = count($this->photos);
        if ($count === 1) {
            $this->photo(0, $x, $y, $w, $h);
        } elseif ($even && ! $this->wide || $count === 2) {
            $cell = ($w - $gap * ($count - 1)) / $count;
            foreach (array_keys($this->photos) as $i) {
                $this->photo($i, $x + $i * ($cell + $gap), $y, $cell, $h);
            }
        } else {
            $big = round($w * 0.64);
            $half = ($h - $gap) / 2;
            $this->photo(0, $x, $y, $big, $h);
            $this->photo(1, $x + $big + $gap, $y, $w - $big - $gap, $half);
            $this->photo(2, $x + $big + $gap, $y + $half + $gap, $w - $big - $gap, $half);
        }
    }

    /** A photo with its crop. A photo of a business the picture does not name carries that name. */
    private function photo(int $index, float $x, float $y, float $w, float $h): void
    {
        $photo = $this->photos[$index];
        $this->c->photo($photo['image'], CardCanvas::shape('rect', $x, $y, $w, $h), $x, $y, $w, $h, [$photo['x'], $photo['y']], $photo['zoom']);
        if (isset($this->data['supplier'])) {
            return;
        }
        $fit = $this->c->fit('Photo: '.(CardCanvas::clean($photo['credit']) ?? 'Event supplier'), $w - 40, 1, 20, 16, CardFont::Sans);
        $width = $this->c->measure($fit['lines'][0], $fit['size'], CardFont::Sans) + 24;
        $this->c->rect($x, $y + $h - 36, $width, 36, '#20231D', 0.78);
        $this->c->text($fit['lines'][0], $x + 12, $y + $h - 28, $fit['size'], CardFont::Sans, '#FFFFFF');
    }

    private function heading(float $x, float $y, float $w, int $lines, float $size): float
    {
        $text = CardCanvas::clean($this->design['headline']);

        return $text === null ? $y : $this->draw($this->c->fit($text, $w, $lines, $size, 28, $this->display), $x, $y, $this->display, $this->color['ink'], 1.06);
    }

    /** @return float the top of what comes next */
    private function paragraph(?string $text, float $x, float $y, float $w, int $lines, float $size, float $min, string $color, CardFont $font = CardFont::Sans): float
    {
        $text = CardCanvas::clean($text);

        return $text === null ? $y : $this->draw($this->c->fit($text, $w, $lines, $size, min($size, $min), $font), $x, $y, $font, $color, 1.32);
    }

    /** One line that shrinks to its room, and ends with "…" only below the smallest size. */
    private function line(string $text, float $x, float $y, float $w, float $size, CardFont $font, string $color, float $min = self::MIN): void
    {
        $fit = $this->c->fit(CardCanvas::clean($text) ?? '', $w, 1, $size, min($size, $min), $font);
        $this->c->text($fit['lines'][0], $x, $y + ($size - $fit['size']) / 2, $fit['size'], $font, $color);
    }

    /** @param array{lines: list<string>, size: float} $fit */
    private function draw(array $fit, float $x, float $y, CardFont $font, string $color, float $leading): float
    {
        foreach ($fit['lines'] as $line) {
            $this->c->text($line, $x, $y, $fit['size'], $font, $color);
            $y += $fit['size'] * $leading;
        }

        return $y;
    }

    private function shows(string $section): bool
    {
        return ! in_array($section, $this->design['hidden'], true);
    }

    private function profile(): string
    {
        return $this->site.'/suppliers/'.$this->data['supplier']['slug'];
    }
}
