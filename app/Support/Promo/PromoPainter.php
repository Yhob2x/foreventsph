<?php

namespace App\Support\Promo;

use App\Enums\PromoComposition;
use App\Enums\PromoRatio;
use App\Support\ShareCards\CardCanvas;
use App\Support\ShareCards\CardFont;
use Illuminate\Support\Str;

/**
 * Base of the template painters. Coordinates are pixels of the final picture (PromoRatio::size()). A layout places
 * photos (pic), columns of text (stack) and the supplier's details (foot) in boxes; the boxes turn around for the
 * mirrored arrangement. Every layout must work in all three shapes, with long or missing texts and without photos.
 */
abstract class PromoPainter
{
    protected readonly float $w;

    protected readonly float $h;

    /** Outer margin. */
    protected readonly float $m;

    /** Smallest supporting text that is still easy to read in a feed. */
    protected readonly float $small;

    /** Smallest size in the column being set; a very full one goes a little below $small. */
    private float $floor;

    /** Colours that read well on the surface set with on(). */
    protected string $ink;

    protected string $muted;

    protected string $accent;

    /** Pixels by which the fullest column ran out of its box; 0 when everything fits. */
    private float $overflow = 0;

    /** Whether the stand-in for a missing photo carries the initial; not where the layout covers part of the photo. */
    private bool $letter = true;

    /** Words set in italics between upright ones, as in magazine headlines. */
    private const LIGHT_WORDS = ['a', 'an', 'and', 'are', 'as', 'at', 'for', 'from', 'her', 'his', 'in', 'is', 'of', 'on', 'our', 'that', 'the', 'to', 'we', 'with', 'you', 'your', '&'];

    final public function __construct(
        protected readonly CardCanvas $c,
        protected readonly PromoContent $content,
        protected readonly PromoLook $look,
        protected readonly PromoRatio $ratio,
    ) {
        [$this->w, $this->h] = $ratio->size();
        $this->m = $this->wide() ? 48 : 64;
        $this->small = $this->wide() ? 18 : 21;
        $this->floor = $this->small;
        $this->on($look->paper);
    }

    /** Draws the layout and returns how far text ran out of its box, which is 0 unless a layout is wrong. */
    final public function paint(PromoComposition $composition): float
    {
        $this->letter = ! in_array($composition, [PromoComposition::FreshCut, PromoComposition::GlamCall, PromoComposition::SeasonCampaign, PromoComposition::MarqueeAct], true);
        $this->artwork();
        $this->{Str::camel($composition->value)}();

        return $this->overflow;
    }

    protected function wide(): bool
    {
        return $this->ratio === PromoRatio::Landscape;
    }

    protected function tall(): bool
    {
        return $this->ratio === PromoRatio::Portrait;
    }

    /** One value per shape: square, portrait, landscape. */
    protected function by(float $square, float $portrait, float $landscape): float
    {
        return $this->wide() ? $landscape : ($this->tall() ? $portrait : $square);
    }

    /** From here on, text stands on this colour. */
    protected function on(string $ground): void
    {
        $best = PromoLook::contrast($this->look->ink, $ground) >= PromoLook::contrast($this->look->paper, $ground) ? $this->look->ink : $this->look->paper;
        $this->ink = PromoLook::contrast($best, $ground) >= 4.5 ? $best : PromoLook::on($ground);
        $this->muted = $ground === $this->look->paper ? $this->look->muted : self::mix($this->ink, $ground, 0.8);
        if (PromoLook::contrast($this->muted, $ground) < 4.5) {
            $this->muted = $this->ink;
        }
        $this->accent = PromoLook::readable($this->look->accent, $ground, $this->ink);
    }

    /** From here on, text stands on a darkened photo. */
    protected function onPhoto(): void
    {
        $this->ink = '#FFFFFF';
        $this->muted = '#F1EFEA';
        $this->accent = PromoLook::contrast($this->look->accent, '#2A2A2A') >= 4.5 ? $this->look->accent : '#FFFFFF';
    }

    /** The darker of the look's paper and ink, for layouts that need a dark ground in every palette. */
    protected function dark(): string
    {
        return PromoLook::contrast($this->look->paper, '#FFFFFF') >= PromoLook::contrast($this->look->ink, '#FFFFFF') ? $this->look->paper : $this->look->ink;
    }

    protected static function mix(string $a, string $b, float $share): string
    {
        [$x, $y] = array_map(fn (string $hex) => array_map(hexdec(...), str_split(ltrim($hex, '#'), 2)), [$a, $b]);

        return vsprintf('#%02X%02X%02X', array_map(fn (int $p, int $q) => (int) round($p * $share + $q * (1 - $share)), $x, $y));
    }

    // ---- Surfaces and photos ----

    /** The left edge of a box, turned around for the mirrored arrangement. */
    protected function at(float $x, float $w = 0): float
    {
        return $this->content->mirrored ? $this->w - $x - $w : $x;
    }

    protected function rect(float $x, float $y, float $w, float $h, string $color, float $opacity = 1): void
    {
        $this->c->rect($this->at($x, $w), $y, $w, $h, $color, $opacity);
    }

    protected function frame(float $x, float $y, float $w, float $h, float $line, string $color): void
    {
        $this->c->frame($this->at($x, $w), $y, $w, $h, $line, $color);
    }

    /** The template's uploaded background picture, which shows wherever a layout leaves the paper open. */
    private function artwork(): void
    {
        if ($this->content->artwork !== null) {
            $this->c->photo($this->content->artwork, CardCanvas::shape('rect', 0, 0, $this->w, $this->h), 0, 0, $this->w, $this->h);
        }
    }

    /**
     * Photo number $index in a box. With fewer photos than places, the places left show details of the photos there
     * are; without any, quiet panels, the first with the initial.
     *
     * @param  array{float, float}|null  $focus
     */
    protected function pic(int $index, float $x, float $y, float $w, float $h, string $shape = 'rect', float $tilt = 0, ?array $focus = null): void
    {
        $x = $this->at($x, $w);
        $tilt = $this->content->mirrored ? -$tilt : $tilt;
        $count = count($this->content->photos);
        if ($count === 0) {
            // Text stands on a photo that fills the page, so its stand-in is dark and has no letter.
            $page = $w >= $this->w && $h >= $this->h;
            $this->c->polygon($tilt === 0.0 ? CardCanvas::shape($shape, $x, $y, $w, $h) : CardCanvas::turnedBox($x, $y, $w, $h, $tilt),
                $page ? $this->dark() : ($index % 2 === 0 ? $this->look->soft : self::mix($this->look->accent, $this->look->soft, 0.14)));
            if ($page || $index > 0 || ! $this->letter) {
                return;
            }
            $size = min($w, $h) * 0.4;
            $ink = PromoLook::readable($this->look->accent, $this->look->soft, PromoLook::on($this->look->soft));
            $this->c->text(mb_strtoupper(mb_substr($this->content->name, 0, 1)), $x + $w / 2, $y + $h / 2 - $size * 0.55, $size, CardFont::Serif, $ink, align: 'center');

            return;
        }
        $again = intdiv($index, $count);
        $photo = $this->content->photos[$index % $count];
        $focus ??= $again === 0 ? [0.5, 0.38] : [[0.25, 0.3], [0.75, 0.6], [0.5, 0.8], [0.3, 0.7]][($again - 1) % 4];
        $zoom = $again === 0 ? 1 : 1.5 + 0.25 * min(3, $again);
        $tilt === 0.0
            ? $this->c->photo($photo, CardCanvas::shape($shape, $x, $y, $w, $h), $x, $y, $w, $h, $focus, $zoom)
            : $this->c->turnedPhoto($photo, $x, $y, $w, $h, $tilt, $focus, $zoom);
    }

    /** A photo print with a white edge and a soft shadow. */
    protected function printed(int $index, float $x, float $y, float $w, float $h, float $tilt, float $edge = 14, ?float $foot = null, string $paper = '#FFFFFF'): void
    {
        $foot ??= $edge;
        $this->sheet($x - $edge, $y - $edge, $w + 2 * $edge, $h + $edge + $foot, $paper, $tilt);
        // The photo turns around the middle of the whole print, which sits lower when the foot is wider.
        $drop = ($foot - $edge) / 2;
        $turn = deg2rad($tilt);
        $this->pic($index, $x - $drop * sin($turn), $y + $drop - $drop * cos($turn), $w, $h, 'rect', $tilt);
    }

    /** A sheet of paper with a soft shadow. */
    protected function sheet(float $x, float $y, float $w, float $h, string $color, float $tilt = 0): void
    {
        $x = $this->at($x, $w);
        $tilt = $this->content->mirrored ? -$tilt : $tilt;
        for ($i = 7; $i >= 1; $i--) {
            $this->c->polygon(CardCanvas::turnedBox($x - $i * 2, $y - $i * 2 + 8, $w + $i * 4, $h + $i * 4, $tilt), '#000000', 0.028);
        }
        $this->c->polygon(CardCanvas::turnedBox($x, $y, $w, $h, $tilt), $color);
    }

    /** Darkens a photo so white text reads on it; the second value only towards the bottom (or top). */
    protected function shade(float $all, float $edge = 0, float $from = 0.4, bool $top = false): void
    {
        $this->c->rect(0, 0, $this->w, $this->h, '#0B0B0B', $all);
        if ($edge > 0) {
            $top ? $this->c->gradient(0, 0, $this->w, $this->h * (1 - $from), '#0B0B0B', '#0B0B0B', false, $edge, 0)
                : $this->c->gradient(0, $this->h * $from, $this->w, $this->h * (1 - $from), '#0B0B0B', '#0B0B0B', false, 0, $edge);
        }
    }

    // ---- Text ----

    /**
     * A column of text. Sizes and gaps shrink together until everything fits the height, so nothing is cut off.
     * Returns the y below the last piece.
     *
     * @param  list<PromoItem|null>  $items  null: this supplier has nothing to say there
     */
    protected function stack(array $items, float $x, float $y, float $w, float $h, string $align = 'left', string $valign = 'top'): float
    {
        $items = array_values(array_filter($items));
        $x = $this->at($x, $w);
        $total = function (float $scale) use (&$items, $w): float {
            $sum = 0;
            foreach ($items as $i => $item) {
                $sum += ($i === 0 ? 0 : $item->gap * $scale) + ($item->height)($scale, $w);
            }

            return $sum;
        };
        // Smaller step by step; then slightly below the usual smallest size; then without the least important text.
        foreach ([1, 0.84, 0.84] as $try => $floor) {
            $this->floor = $this->small * $floor;
            if ($try === 2) {
                $items = array_values(array_filter($items, fn (PromoItem $item) => ! $item->optional)) ?: $items;
            }
            for ($scale = 1.0; $scale > 0.3 && $total($scale) > $h; $scale -= 0.05);
            if ($total($scale) <= $h) {
                break;
            }
        }
        $used = $total($scale);
        $this->overflow = max($this->overflow, $used - $h);
        $y += max(0, $h - $used) * ['top' => 0, 'middle' => 0.5, 'bottom' => 1][$valign];
        foreach ($items as $i => $item) {
            $y += $i === 0 ? 0 : $item->gap * $scale;
            ($item->draw)($x, $y, $w, $scale, $align);
            $y += ($item->height)($scale, $w);
        }
        $this->floor = $this->small;

        return $y;
    }

    /**
     * A column of text above the supplier's details, in one box.
     *
     * @param  list<PromoItem|null>  $items
     */
    protected function panel(array $items, float $x, float $top, float $w, float $bottom, string $foot = 'row', string $align = 'left', string $valign = 'top', bool $who = false, ?CardFont $font = null): void
    {
        $end = $this->foot($x, $bottom, $w, $foot, who: $who, font: $font);
        $this->stack($items, $x, $top, $w, $end - $top - ($this->wide() ? 22 : 32), $align, $valign);
    }

    /** Large display text. With $mixed, the small words of a serif headline are set in its italic. */
    protected function head(?string $text, float $max, float $min = 30, int $lines = 3, ?CardFont $font = null, float $leading = 1.04, ?string $color = null, bool $mixed = false, bool $caps = false, float $gap = 20): ?PromoItem
    {
        if ($text === null) {
            return null;
        }
        $font = self::readableFace($font ?? $this->look->font, $text);
        $text = $caps ? mb_strtoupper($text) : $text;
        $color ??= $this->ink;
        $set = fn (float $scale, float $width) => $this->setWords($text, $width, $lines, max($min, $max * $scale), $min, $font, $mixed);

        return new PromoItem(
            fn (float $scale, float $width) => count($set($scale, $width)['lines']) * $set($scale, $width)['size'] * $leading,
            function (float $x, float $y, float $width, float $scale, string $align) use ($set, $color, $leading, $font): void {
                ['lines' => $rows, 'size' => $size] = $set($scale, $width);
                foreach ($rows as $row) {
                    $this->words($row, $x, $y, $width, $size, $color, $align, $font);
                    $y += $size * $leading;
                }
            }, $gap);
    }

    /** @param list<array{string, CardFont}> $row */
    private function words(array $row, float $x, float $y, float $width, float $size, string $color, string $align, CardFont $font): void
    {
        $space = $this->space($size, $font);
        $wide = $this->rowWidth($row, $size, $space);
        $x += ($width - $wide) * ['left' => 0, 'center' => 0.5, 'right' => 1][$align];
        if ($align === 'left' && $size >= 40) {
            // A swash reaching past its start stays inside the margin.
            $x += max(0, -$this->c->bearing($row[0][0], $size, $row[0][1]));
        }
        foreach ($row as [$word, $face]) {
            $this->c->text($word, $x, $y, $size, $face, $color);
            $x += $this->advance($word, $size, $face) + $space;
        }
    }

    private function space(float $size, CardFont $font): float
    {
        return max($size * (in_array($font, [CardFont::Script, CardFont::Signature, CardFont::Neon], true) ? 0.3 : 0.16), $this->c->measure('n n', $size, $font) - $this->c->measure('nn', $size, $font));
    }

    /** @param list<array{string, CardFont}> $row */
    private function rowWidth(array $row, float $size, float $space): float
    {
        $last = array_pop($row);

        return array_sum(array_map(fn (array $word) => $this->advance($word[0], $size, $word[1]) + $space, $row)) + $this->c->measure($last[0], $size, $last[1]);
    }

    /** From the start of a word to where the next one begins, without what an italic letter leans over. */
    private function advance(string $word, float $size, CardFont $font): float
    {
        return $this->c->measure($word.'n', $size, $font) - $this->c->measure('n', $size, $font);
    }

    /**
     * Words broken into lines of about the same length, at the largest size that fits.
     *
     * @return array{lines: list<list<array{string, CardFont}>>, size: float}
     */
    private function setWords(string $text, float $width, int $lines, float $max, float $min, CardFont $font, bool $mixed): array
    {
        $italic = match (true) {
            ! $mixed => null, $font === CardFont::Editorial => CardFont::EditorialItalic, $font === CardFont::Serif => CardFont::SerifItalic, default => null
        };
        $words = array_map(fn (string $word) => [$word, $italic !== null && in_array(mb_strtolower($word), self::LIGHT_WORDS, true) ? $italic : $font], explode(' ', $text));
        $break = function (float $size, float $limit) use ($words, $font): array {
            $space = $this->space($size, $font);
            $rows = [[]];
            $used = 0;
            foreach ($words as $word) {
                $wide = $this->c->measure($word[0], $size, $word[1]);
                if ($used > 0 && $used + $space + $wide > $limit) {
                    $rows[] = [];
                    $used = 0;
                }
                $rows[array_key_last($rows)][] = $word;
                $used += ($used > 0 ? $space : 0) + $this->advance($word[0], $size, $word[1]);
            }

            return $rows;
        };
        for ($size = $max; $size >= $min; $size -= max(2, $size * 0.03)) {
            if (max(array_map(fn (array $word) => $this->c->measure($word[0], $size, $word[1]), $words)) > $width) {
                continue;
            }
            $rows = $break($size, $width);
            if (count($rows) > $lines) {
                continue;
            }
            // Narrower for as long as it takes no extra line: no single word left alone on the last one.
            for ($limit = $width * 0.95; count($rows) > 1 && $limit > $width * 0.4; $limit -= $width * 0.05) {
                $even = $break($size, $limit);
                if (count($even) > count($rows) || max(array_map(fn (array $row) => $this->rowWidth($row, $size, $this->space($size, $font)), $even)) > $width) {
                    break;
                }
                $rows = $even;
            }

            return ['lines' => $rows, 'size' => $size];
        }
        $fit = $this->c->fit($text, $width, $lines, $min, $min, $font);

        return ['lines' => array_map(fn (string $line) => [[$line, $font]], $fit['lines']), 'size' => $fit['size']];
    }

    /** Running text; long ones get fewer lines and end with "…" when the column is full. */
    protected function body(?string $text, float $size, int $lines = 3, ?string $color = null, CardFont $font = CardFont::Sans, float $gap = 16, float $leading = 1.36): ?PromoItem
    {
        if ($text === null) {
            return null;
        }
        $font = self::readableFace($font, $text);
        $color ??= $this->muted;
        $set = function (float $scale, float $width) use ($text, $size, $lines, $font): array {
            $now = max($this->floor, $size * $scale ** 0.6);

            return $this->c->fit($text, $width, max(1, $scale < 0.5 ? (int) ceil($lines / 2) : $lines), $now, min($now, $this->floor), $font);
        };

        return new PromoItem(
            fn (float $scale, float $width) => count($set($scale, $width)['lines']) * $set($scale, $width)['size'] * $leading,
            function (float $x, float $y, float $width, float $scale, string $align) use ($set, $color, $font, $leading): void {
                ['lines' => $rows, 'size' => $now] = $set($scale, $width);
                foreach ($rows as $row) {
                    $this->c->text($row, $x + $width * self::share($align), $y, $now, $font, $color, align: $align);
                    $y += $now * $leading;
                }
            }, $gap, true);
    }

    private static function share(string $align): float
    {
        return ['left' => 0, 'center' => 0.5, 'right' => 1][$align];
    }

    /** Letter-spaced small capitals on one line. */
    protected function caps(?string $text, ?string $color = null, ?float $size = null, float $tracking = 3, CardFont $font = CardFont::SansSemibold, float $gap = 20): ?PromoItem
    {
        if ($text === null) {
            return null;
        }
        $size ??= $this->small - 1;
        $color ??= $this->muted;

        return new PromoItem(fn () => $size * 1.3, function (float $x, float $y, float $width, float $scale, string $align) use ($text, $size, $color, $tracking, $font): void {
            $this->label($text, $x + $width * self::share($align), $y, $width, $size, $color, $align, $tracking, $font);
        }, $gap, true);
    }

    /** "Category · Town", the line that says who is talking. */
    protected function who(): ?string
    {
        return implode(' · ', array_filter([$this->content->category, $this->content->location])) ?: null;
    }

    /** The supplier's price, large. An old price in brackets is set smaller and never split. */
    protected function price(float $size, ?string $color = null, float $gap = 22, ?CardFont $font = null): ?PromoItem
    {
        $price = $this->content->price;
        if ($price === null) {
            return null;
        }
        $color ??= $this->accent;
        $font = self::readableFace($font ?? CardFont::SansBold, $price);
        $min = $this->small + 3;
        $noted = fn (float $scale, float $width) => $this->notedPrice($price, $width, 2, max($min, $size * $scale), $min);
        $plain = fn (float $scale, float $width) => $this->c->fit($price, $width, 2, max($min, $size * $scale), $min, $font);

        return new PromoItem(
            fn (float $scale, float $width) => $noted($scale, $width)['height'] ?? count($plain($scale, $width)['lines']) * $plain($scale, $width)['size'] * 1.1,
            function (float $x, float $y, float $width, float $scale, string $align) use ($noted, $plain, $color, $font): void {
                $x += $width * self::share($align);
                if (($parts = $noted($scale, $width)) !== null) {
                    $this->drawPrice($parts, $x, $y, $color, $align);

                    return;
                }
                ['lines' => $rows, 'size' => $now] = $plain($scale, $width);
                foreach ($rows as $row) {
                    $this->c->text($row, $x, $y, $now, $font, $color, align: $align);
                    $y += $now * 1.1;
                }
            }, $gap);
    }

    /**
     * The inclusions or steps.
     *
     * @param  'plain'|'ruled'|'numbered'|'dashed'|'timeline'  $style
     */
    protected function items(string $style, float $size, ?string $color = null, CardFont $font = CardFont::Sans, float $gap = 24, int $columns = 1): ?PromoItem
    {
        $details = $this->content->details;
        if ($details === []) {
            return null;
        }
        $color ??= $this->ink;
        [$accent, $muted] = [$this->accent, $this->muted];
        $columns = count($details) > 3 ? $columns : 1;
        $rows = array_chunk($details, $columns);
        $air = ['plain' => 1.42, 'ruled' => 2.0, 'numbered' => 2.0, 'dashed' => 1.8, 'timeline' => 2.1][$style];
        $inset = ['numbered' => 2.1, 'timeline' => 1.7][$style] ?? 0;
        $set = function (string $line, float $scale, float $width) use ($size, $font, $inset, $columns): array {
            $now = max($this->floor, $size * $scale ** 0.7);
            $width = $columns > 1 ? ($width - 32) / $columns : $width;

            return $this->c->fit($line, $width - $now * $inset, $scale < 0.6 ? 1 : 2, $now, min($now, $this->floor), self::readableFace($font, $line));
        };
        $step = fn (array $fit, float $scale) => $fit['size'] * (($air - 1) * max(0.35, $scale ** 1.2) + 0.1) + count($fit['lines']) * $fit['size'] * 1.18;
        $height = fn (array $row, float $scale, float $width) => max(array_map(fn (string $line) => $step($set($line, $scale, $width), $scale), $row));

        return new PromoItem(
            fn (float $scale, float $width) => array_sum(array_map(fn (array $row) => $height($row, $scale, $width), $rows)),
            function (float $x, float $y, float $width, float $scale, string $align) use ($rows, $set, $height, $style, $inset, $columns, $color, $font, $accent, $muted): void {
                $number = 0;
                foreach ($rows as $r => $row) {
                    $tall = $height($row, $scale, $width);
                    if ($style === 'ruled' || $style === 'numbered') {
                        $this->c->rect($x, $y, $width, 1.5, $muted, 0.4);
                    } elseif ($style === 'dashed' && $r > 0) {
                        for ($dash = 0; $dash < $width; $dash += 14) {
                            $this->c->rect($x + $dash, $y, min(7, $width - $dash), 1.5, $muted, 0.6);
                        }
                    }
                    foreach ($row as $i => $line) {
                        $fit = $set($line, $scale, $width);
                        $face = self::readableFace($font, $line);
                        $top = $y + ($tall - count($fit['lines']) * $fit['size'] * 1.18) / 2;
                        $left = $x + $i * (($width - 32) / $columns + 32) * ($columns > 1 ? 1 : 0);
                        $room = $columns > 1 ? ($width - 32) / $columns : $width;
                        $number++;
                        if ($style === 'numbered') {
                            $this->c->text((string) $number, $left, $top, $fit['size'], $this->look->font, $accent);
                        } elseif ($style === 'timeline') {
                            $middle = $y + $tall / 2;
                            $this->c->rect($left + 6, $r === 0 ? $middle : $y, 2, $r === 0 || $r === count($rows) - 1 ? $tall / 2 : $tall, $accent);
                            $this->c->circle($left + 7, $middle, 7, $accent);
                        }
                        $left += $fit['size'] * $inset;
                        $room -= $fit['size'] * $inset;
                        foreach ($fit['lines'] as $part) {
                            $this->c->text($part, $left + $room * ($inset > 0 ? 0 : self::share($align)), $top, $fit['size'], $face, $color, align: $inset > 0 ? 'left' : $align);
                            $top += $fit['size'] * 1.18;
                        }
                    }
                    $y += $tall;
                }
            }, $gap);
    }

    /**
     * What to do next.
     *
     * @param  'arrow'|'line'|'bar'|'box'  $style  words with an arrow, words on a line, a filled bar, an outlined box
     */
    protected function cta(string $style = 'arrow', ?string $color = null, ?float $size = null, float $gap = 28): ?PromoItem
    {
        $text = $this->content->cta;
        if ($text === null) {
            return null;
        }
        $color ??= $this->accent;
        $size ??= $this->small + 2;
        $padded = $style === 'bar' || $style === 'box';
        $font = CardFont::SansSemibold;
        $set = fn (float $width) => $this->c->fit($text, $width - ($padded ? $size * 2.4 : ($style === 'arrow' ? $size * 2.6 : 0)), 1, $size, 16, $font);

        return new PromoItem(
            fn () => $size * ($padded ? 2.5 : 1.55),
            function (float $x, float $y, float $width, float $scale, string $align) use ($set, $style, $padded, $color, $size, $font): void {
                ['lines' => [$line], 'size' => $now] = $set($width);
                $words = $this->c->measure($line, $now, $font);
                $wide = $words + ($padded ? $size * 2.4 : ($style === 'arrow' ? $size * 2.6 : 0));
                $x += ($width - $wide) * self::share($align);
                if ($padded) {
                    $style === 'bar' ? $this->c->rect($x, $y, $wide, $size * 2.5, $color) : $this->c->frame($x, $y, $wide, $size * 2.5, 2, $color);
                    $this->c->text($line, $x + $size * 1.2, $y + $size * 0.74, $now, $font, $style === 'bar' ? PromoLook::on($color) : $color);

                    return;
                }
                $this->c->text($line, $x, $y, $now, $font, $color);
                if ($style === 'line') {
                    $this->c->rect($x, $y + $now * 1.3, $words, 2, $color);

                    return;
                }
                [$from, $to, $mid] = [$x + $words + $size * 0.7, $x + $words + $size * 2.5, $y + $now * 0.56];
                $this->c->line($from, $mid, $to, $mid, 2, $color);
                $this->c->line($to - $size * 0.4, $mid - $size * 0.34, $to, $mid, 2, $color);
                $this->c->line($to - $size * 0.4, $mid + $size * 0.34, $to, $mid, 2, $color);
            }, $gap);
    }

    protected function rule(float $width = 64, float $line = 2, ?string $color = null, float $gap = 22): PromoItem
    {
        $color ??= $this->accent;

        return new PromoItem(fn () => $line, function (float $x, float $y, float $room, float $scale, string $align) use ($width, $line, $color): void {
            $width = min($width, $room);
            $this->c->rect($x + ($room - $width) * self::share($align), $y, $width, $line, $color);
        }, $gap);
    }

    /** A handwritten word or line in a box, as large as fits; it may lie over a photo. */
    protected function script(?string $text, float $x, float $y, float $w, float $max, string $color, string $align = 'center', float $tilt = 0, CardFont $font = CardFont::Signature): void
    {
        if ($text === null) {
            return;
        }
        $font = self::readableFace($font, $text);
        for ($size = $max; $size > 40 && $this->c->measure($text, $size, $font) > $w; $size -= 4);
        $text = $this->c->fit($text, $w, 1, $size, $size, $font)['lines'][0];
        $x = $this->at($x, $w) + $w * self::share($align);
        $this->c->turnedText($text, $x, $y, $size, $font, $color, $tilt, align: $align);
    }

    /**
     * Draws text that crosses the edge of a photo: in its own colour on the paper, in white inside the photo.
     *
     * @param  callable(string): void  $draw  gets the colour
     */
    protected function across(callable $draw, string $color, float $x, float $y, float $w, float $h): void
    {
        $draw($color);
        $x = $this->at($x, $w);
        $this->c->clip($x, $y, $w, $h);
        $draw('#FFFFFF');
        $this->c->clip();
    }

    /** The last word of a headline and what comes before it; a single word stays whole. @return array{?string, ?string} */
    protected function lastWord(?string $text): array
    {
        $cut = $text === null ? false : mb_strrpos($text, ' ');

        return $cut === false ? [$text, null] : [mb_substr($text, 0, $cut), mb_substr($text, $cut + 1)];
    }

    /** A headline in two halves of about the same length. @return array{?string, ?string} */
    protected function halves(?string $text): array
    {
        $words = $text === null ? [] : explode(' ', $text);
        if (count($words) < 2) {
            return [$text, null];
        }
        [$best, $gap] = [1, INF];
        for ($i = 1; $i < count($words); $i++) {
            $difference = abs(mb_strlen(implode(' ', array_slice($words, 0, $i))) - mb_strlen(implode(' ', array_slice($words, $i))));
            if ($difference < $gap) {
                [$best, $gap] = [$i, $difference];
            }
        }

        return [implode(' ', array_slice($words, 0, $best)), implode(' ', array_slice($words, $best))];
    }

    // ---- The supplier's details ----

    /**
     * Business name, contacts and QR code, set up from $bottom. Returns the y of its upper edge.
     *
     * @param  'row'|'center'|'column'  $style  one line across; the code in the middle; for a narrow column
     * @param  bool  $who  also category and town, when the layout does not show them elsewhere
     */
    protected function foot(float $x, float $bottom, float $w, string $style = 'row', bool $rule = true, bool $who = false, ?CardFont $font = null): float
    {
        $x = $this->at($x, $w);
        $font = self::readableFace($font ?? CardFont::SansBold, $this->content->name);
        $code = $this->content->url === null ? 0 : $this->c->qrSize($this->content->url, 4);
        $size = $this->small;
        $nameSize = $size * ($font === CardFont::SansBold ? 1.3 : 1.6);
        $lines = [...($who && $this->who() !== null ? [$this->who()] : []), ...$this->content->contacts];
        $credit = $size * 0.86;

        if ($style === 'column') {
            $logo = $this->content->logo === null ? 0 : 64;
            $name = $this->c->fit($this->content->name, $w - ($logo > 0 ? $logo + 16 : 0), 2, $nameSize, $size, $font);
            $nameHeight = max($logo, count($name['lines']) * $name['size'] * 1.12);
            $height = $nameHeight + 10 + count($lines) * $size * 1.36 + 16 + max($code, $credit * 1.2);
            $y = $bottom - $height;
            if ($rule) {
                $this->c->rect($x, $y - 22, $w, 1.5, $this->muted, 0.5);
            }
            $this->logo($x, $y, $logo);
            $this->fitted($name, $x + ($logo > 0 ? $logo + 16 : 0), $y + ($nameHeight - count($name['lines']) * $name['size'] * 1.12) / 2, $font, $this->ink, 1.12);
            $y += $nameHeight + 10;
            foreach ($lines as $line) {
                $this->one($line, $x, $y, $w, $size, $this->muted);
                $y += $size * 1.36;
            }
            $this->qr($x, $y + 16);
            $this->c->wordmark($x + ($code > 0 ? $code + 16 : 0), $bottom - $credit * 1.2, $credit, $this->ink, $this->ink);

            return $bottom - $height - ($rule ? 22 : 0);
        }

        $height = max($code, 2 * $size * 1.36 + $nameSize * 1.25 + $credit * 1.5);
        $logo = $style === 'center' || $this->content->logo === null ? 0 : min(96, $height);
        $left = $x + ($logo > 0 ? $logo + 22 : 0);
        $room = $w - ($left - $x) - ($code > 0 ? $code + 28 : 0);
        // A name that does not fit on one line gets two.
        $name = $this->c->fit($this->content->name, $room, 1, $nameSize, $size, $font);
        if (str_ends_with($name['lines'][0], '…')) {
            $name = $this->c->fit($this->content->name, $room, 2, $size * 1.1, $size, $font);
        }
        $nameHeight = count($name['lines']) === 1 ? $nameSize * 1.25 : 2 * $name['size'] * 1.12 + 4;
        $height = max($height, 2 * $size * 1.36 + $nameHeight + $credit * 1.5);
        $y = $bottom - $height;
        if ($rule) {
            $this->c->rect($x, $y - 24, $w, 1.5, $this->muted, 0.5);
        }
        if ($style === 'center') {
            $room = ($w - $code) / 2 - 28;
            $name = $this->c->fit($this->content->name, $room, 2, $nameSize, $size, $font);
            $below = $this->fitted($name, $x, $y, $font, $this->ink, 1.12);
            if ($who && $this->who() !== null) {
                $this->one($this->who(), $x, $below + 4, $room, $size, $this->muted);
            }
            $this->c->wordmark($x, $bottom - $credit * 1.2, $credit, $this->ink, $this->ink);
            $this->qr($x + ($w - $code) / 2, $y);
            foreach ($this->content->contacts as $i => $line) {
                $this->one($line, $x + $w, $y + 4 + $i * $size * 1.36, $room, $size, $this->muted, 'right');
            }

            return $y - ($rule ? 24 : 0);
        }
        $this->logo($x, $y, $logo);
        $this->fitted($name, $left, $y - 2, $font, $this->ink, 1.12);
        // What does not fit beside each other goes below, on as many lines as there is height for.
        $most = max(2, (int) floor(($height - $nameHeight - $credit * 1.5) / ($size * 1.36)));
        $rows = [''];
        foreach ($lines as $line) {
            $longer = $rows[array_key_last($rows)] === '' ? $line : $rows[array_key_last($rows)].'  ·  '.$line;
            if ($rows[0] === '' || $this->c->measure($longer, $size, CardFont::Sans) <= $room || count($rows) === $most) {
                $rows[array_key_last($rows)] = $longer;
            } else {
                $rows[] = $line;
            }
        }
        foreach ($rows as $i => $row) {
            if ($row !== '') {
                $this->one($row, $left, $y + $nameHeight + $i * $size * 1.36, $room, $size, $this->muted);
            }
        }
        $this->c->wordmark($left, $bottom - $credit * 1.2, $credit, $this->ink, $this->ink);
        $this->qr($x + $w - $code, $y + $height - $code);

        return $y - ($rule ? 24 : 0);
    }

    /** @param array{lines: list<string>, size: float} $fit */
    private function fitted(array $fit, float $x, float $y, CardFont $font, string $color, float $leading): float
    {
        foreach ($fit['lines'] as $line) {
            $this->c->text($line, $x, $y, $fit['size'], $font, $color);
            $y += $fit['size'] * $leading;
        }

        return $y;
    }

    /** One line of supporting text that shrinks to fit. */
    protected function one(string $text, float $x, float $y, float $width, float $size, string $color, string $align = 'left', CardFont $font = CardFont::Sans): void
    {
        $fit = $this->c->fit($text, $width, 1, $size, 15, self::readableFace($font, $text));
        $this->c->text($fit['lines'][0], $x, $y + ($size - $fit['size']) * 0.8, $fit['size'], self::readableFace($font, $text), $color, align: $align);
    }

    /** Letter-spaced capitals on one line, shrinking to fit; `$x` is the side named by $align. */
    protected function label(string $text, float $x, float $y, float $width, float $size, string $color, string $align = 'left', float $tracking = 3, CardFont $font = CardFont::SansSemibold): void
    {
        $text = mb_strtoupper($text);
        $font = self::readableFace($font, $text);
        while ($size > 14 && $this->c->measure($text, $size, $font, $tracking) > $width) {
            $size--;
            $tracking = max(0, $tracking - 0.25);
        }
        if ($this->c->measure($text, $size, $font, $tracking) > $width) {
            [$text, $tracking] = [$this->c->fit($text, $width, 1, $size, $size, $font)['lines'][0], 0];
        }
        $this->c->text($text, $x, $y, $size, $font, $color, (float) $tracking, $align);
    }

    /** Small capitals running up the side of the design; `$x` is the baseline, `$y` the middle. */
    protected function sideline(?string $text, float $x, float $y, float $room, string $color, float $size = 18): void
    {
        if ($text === null) {
            return;
        }
        $text = mb_strtoupper($text);
        for ($tracking = 4.0; $tracking > 0 && $this->c->measure($text, $size, CardFont::SansSemibold, $tracking) > $room; $tracking -= 1);
        $text = $this->c->measure($text, $size, CardFont::SansSemibold, $tracking) > $room ? $this->c->fit($text, $room, 1, $size, $size, CardFont::SansSemibold)['lines'][0] : $text;
        $this->c->turnedText($text, $this->at($x), $y, $size, CardFont::SansSemibold, $color, 90, $tracking, 'center');
    }

    private function logo(float $x, float $y, float $size): void
    {
        if ($this->content->logo !== null && $size > 0) {
            $this->c->photo($this->content->logo, CardCanvas::shape('circle', $x, $y, $size, $size), $x, $y, $size, $size, [0.5, 0.5]);
        }
    }

    /** QR code to the public profile, always dark on white: that is what phones read best. */
    protected function qr(float $x, float $y): void
    {
        if ($this->content->url !== null) {
            $this->c->qr($this->content->url, round($x), round($y), $this->c->qrSize($this->content->url, 4));
        }
    }

    /**
     * A price with its old price in brackets: "(was ₱10,000)" is set smaller, beside it or on a line of its own, and is
     * never split. Null when the price has no such note or does not fit whole.
     *
     * @return array{parts: list<array{string, float, float, float}>, width: float, height: float} text, x, y and size of each part
     */
    private function notedPrice(string $price, float $width, int $lines, float $max, float $min): ?array
    {
        if (preg_match('/^(.+?)\s+(\([^()]+\))$/u', $price, $match) !== 1) {
            return null;
        }
        [, $main, $note] = $match;
        $measure = fn (string $text, float $size) => $this->c->measure($text, $size, CardFont::SansBold);
        $small = fn (float $size) => max($this->wide() ? 17 : 19, $size * 0.64);
        for ($size = $max; $size >= $min; $size -= 2) {
            $used = $measure($main, $size) + $size * 0.28;
            if ($used + $measure($note, $small($size)) <= $width) {
                // 0.8: both sit on one baseline.
                return ['parts' => [[$main, 0, 0, $size], [$note, $used, ($size - $small($size)) * 0.8, $small($size)]],
                    'width' => $used + $measure($note, $small($size)), 'height' => $size * 1.12];
            }
            if ($lines > 1 && $size < $max * 0.8) {
                break;
            }
        }
        for ($size = $lines > 1 ? $max : 0; $size >= $min; $size -= 2) {
            $wide = max($measure($main, $size), $measure($note, $small($size)));
            if ($wide <= $width) {
                return ['parts' => [[$main, 0, 0, $size], [$note, 0, $size * 1.14, $small($size)]], 'width' => $wide, 'height' => $size * 1.14 + $small($size) * 1.12];
            }
        }

        return null;
    }

    /** @param array{parts: list<array{string, float, float, float}>, width: float, height: float} $price */
    private function drawPrice(array $price, float $x, float $y, string $color, string $align): void
    {
        $share = self::share($align);
        $stacked = $price['parts'][1][1] === 0;
        foreach ($price['parts'] as [$text, $dx, $dy, $size]) {
            $wide = $stacked ? $this->c->measure($text, $size, CardFont::SansBold) : $price['width'];
            $this->c->text($text, $x - $wide * $share + $dx, $y + $dy, $size, CardFont::SansBold, $color);
        }
    }

    /** Most display fonts have no peso sign and Italiana has no dashes; such a text gets a face that has them. */
    protected static function readableFace(CardFont $font, string $text): CardFont
    {
        return match (true) {
            str_contains($text, '₱') && ! in_array($font, [CardFont::Sans, CardFont::SansSemibold, CardFont::SansBold, CardFont::Poster, CardFont::Script], true) => CardFont::SansBold,
            $font === CardFont::Fine && preg_match('/[–—]/u', $text) === 1 => CardFont::Roman,
            default => $font,
        };
    }
}
