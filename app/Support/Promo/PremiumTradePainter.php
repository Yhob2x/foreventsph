<?php

namespace App\Support\Promo;

use App\Support\ShareCards\CardCanvas;
use App\Support\ShareCards\CardFont;
use Closure;

/**
 * Premium layouts led by an offer or a trade.
 *
 * Texts are laid out as "items" (height, gap above, draw callback) in a stack: a missing text is null and leaves
 * no hole, and a stack that is too tall is measured again at a smaller scale until it fits.
 */
final class PremiumTradePainter extends PromoPainter
{
    private const M = 48;

    /** Menu card laid over the food photo; an opened menu folder in landscape. */
    protected function tastingMenu(): void
    {
        $l = $this->look;
        $this->c->rect(0, 0, $this->w, $this->h, $l->soft);
        $this->artwork();
        [$cover, $card, $plate] = match (true) {
            $this->wide() => [[0, 0, 400, 630], [300, 32, 864, 566], [172, 452, 128]],
            $this->tall() => [[0, 0, 1080, 560], [70, 400, 940, 910], [540, 405, 128]],
            default => [[0, 0, 520, 1080], [408, 40, 632, 1000], [214, 800, 178]],
        };
        if ($this->hasPhoto()) {
            $this->photo(0, ...$cover);
            $this->tall() ? $this->c->rect(0, $cover[3], $this->w, 8, $l->accent) : $this->c->rect($cover[2], 0, 8, $this->h, $l->accent);
        } else {
            $this->rings($cover[0] + $cover[2] / 2, $cover[1] + $cover[3] / 2, $this->accentOn($l->soft));
        }
        $shape = self::plaque(...[...$card, 34]);
        $this->shadow($shape);
        $this->c->polygon($shape, $l->paper);
        $line = $this->accentOn($l->paper);
        [$x, $y, $w, $h] = $card;
        $this->stroke(self::plaque($x + 14, $y + 14, $w - 28, $h - 28, 30), 2, $line);
        $this->stroke(self::plaque($x + 21, $y + 21, $w - 42, $h - 42, 28), 1, $line);
        $crest = $this->hasPhoto(1) || ! $this->hasPhoto();
        if ($crest) {
            [$cx, $cy, $r] = $plate;
            $this->shadow(CardCanvas::shape('circle', $cx - $r, $cy - $r, $r * 2, $r * 2));
            $this->c->circle($cx, $cy, $r, '#FFFFFF');
            $this->c->circle($cx, $cy, $r - 7, $line);
            $this->c->circle($cx, $cy, $r - 9, '#FFFFFF');
            $this->photo(1, $cx - $r + 20, $cy - $r + 20, $r * 2 - 40, $r * 2 - 40, 'circle');
        }

        $title = fn (float $cx, float $width) => fn (float $s) => [
            $this->caps($this->content->headline === null ? null : $this->content->category, $cx, $width, 22 * self::ease($s), $this->accentOn($l->paper, 4.5), 'center'),
            $this->type($this->title(), $cx, $width, $this->wide() ? 4 : 3, 76 * $s, $l->font, $l->ink, 'center', 10, 1.08),
            $this->type($this->content->subline, $cx, $width, 3, 30 * self::ease($s), CardFont::Sans, $l->muted, 'center', 18, 1.25),
        ];
        $courses = fn (float $cx, float $width, int $columns) => fn (float $s) => [
            $this->flourish($cx, min(320, $width), $line, 22 * $s),
            $this->courses($cx, $width, $columns, 31 * $s),
            $this->content->details === [] ? null : $this->flourish($cx, min(320, $width), $line, 22 * $s),
            $this->price($cx, $width, 48 * self::ease($s), $l->ink, 'center', 16),
            $this->button($cx, $width, 28 * self::ease($s), $l->accent, 'center', 20 * $s),
        ];
        if ($this->wide()) {
            $middle = $x + $w / 2;
            $this->c->gradient($middle - 26, $y + 24, 26, $h - 48, '#000000', '#000000', across: true, fromOpacity: 0, toOpacity: 0.1);
            $this->c->rect($middle, $y + 24, 1.5, $h - 48, $line);
            $foot = $this->footer($x + 48, $y + $h - 42, $w / 2 - 84, $l->ink, $l->muted, $l->paper);
            $this->stack($y + 46, $foot - 20, $title($x + $w / 4 + 4, $w / 2 - 90));
            if ($this->content->details === [] && $this->content->price === null && $this->content->cta === null) {
                foreach ([170, 162, 118] as $r) {
                    $this->stroke(CardCanvas::shape('circle', $x + $w * 3 / 4 - $r, $y + $h / 2 - $r, $r * 2, $r * 2), 2, $line);
                }
                $this->diamond($x + $w * 3 / 4, $y + $h / 2, 16, $line);

                return;
            }
            $this->stack($y + 46, $y + $h - 46, $courses($x + $w * 3 / 4 - 4, $w / 2 - 90, 1), from: 1.4);

            return;
        }
        $foot = $this->footer($x + 54, $y + $h - 48, $w - 108, $l->ink, $l->muted, $l->paper);
        $this->stack($this->tall() && $crest ? $plate[1] + $plate[2] + 18 : $y + 52, $foot - 24, fn (float $s) => [
            ...$title($x + $w / 2, $w - 120)($s),
            ...$courses($x + $w / 2, $w - 120, $this->tall() ? 2 : 1)($s),
        ], from: 1.4);
    }

    /** The details as numbered stops along a winding path. */
    protected function runOfShow(): void
    {
        $l = $this->look;
        $this->artwork();
        $stops = $this->content->details;
        $sharp = in_array($l->font, [CardFont::Poster, CardFont::Geometric], true);
        $accent = $this->accentOn($l->paper);
        $title = fn (float $x, float $width) => fn (float $s) => [
            $this->caps($this->content->headline === null ? null : $this->content->category, $x, $width, 22 * self::ease($s), $this->accentOn($l->paper, 4.5)),
            $this->type($this->title(), $x, $width, 4, ($sharp ? 92 : 84) * $s, $l->font, $l->ink, 'left', 12, $sharp ? 1.16 : 1.06),
            $this->type($this->content->subline, $x, $width, 4, 30 * self::ease($s), CardFont::Sans, $l->muted, 'left', 18, 1.28),
            $this->button($x, $width, 28 * self::ease($s), $l->accent, 'left', 24 * $s),
        ];
        if ($this->wide()) {
            $photo = $stops === [] ? 560 : 250;
            $this->photo(0, 0, 0, $photo, 630);
            $this->c->rect($photo, 0, 10, 630, $accent);
            $left = $photo + 50;
            $width = $stops === [] ? 1152 - $left : 396;
            $foot = $this->footer($left, 588, $width, $l->ink, $l->muted, $l->paper);
            $this->stack(48, $foot - 24, $title($left, $width));
            if ($stops !== []) {
                $this->c->rect(732, 0, 468, 630, $l->soft);
                $this->path(790, 0, 630, 48, 582, $stops, $sharp, fn (float $node) => [$node + 46, 1156 - $node - 46, 'left'], $l->soft);
            }

            return;
        }
        $foot = $this->footer(self::M, $this->h - 44, $this->w - 96, $l->ink, $l->muted, $l->paper);
        $split = $this->tall() ? 520 : 420;
        if ($stops === []) {
            $split = $foot - 400;
            $this->photo(0, 0, 0, $this->w, $split);
            $this->c->rect(0, $split, $this->w, 10, $accent);
            $this->stack($split + 40, $foot - 30, $title(self::M, 984));

            return;
        }
        if ($sharp) {
            $this->c->polygon([[650, 0], [672, 0], [562, $split], [540, $split]], $accent);
            $this->hasPhoto()
                ? $this->crop(0, [[690, 0], [1080, 0], [1080, $split], [580, $split]])
                : $this->c->polygon([[690, 0], [1080, 0], [1080, $split], [580, $split]], $l->soft);
        } else {
            $d = $this->tall() ? 560 : 470;
            $this->c->circle(1080 - $d * 0.36, $d * 0.36, $d / 2 + 26, $l->soft);
            $this->photo(0, 1080 - $d * 0.86, -$d * 0.14, $d, $d, 'circle');
        }
        $this->stack(self::M, $split - 10, $title(self::M, $this->tall() ? 500 : 510), 0.5);
        $this->c->rect(0, $split, $this->w, $foot - 28 - $split, $l->soft);
        $this->path(540, $split, $foot - 28, $split + 34, $foot - 62, $stops, $sharp, fn (float $node, int $i) => $i % 2 === 0
            ? [$node - 46, $node - 46 - self::M, 'right']
            : [$node + 46, $this->w - self::M - $node - 46, 'left'], $l->soft);
    }

    /** Dark stage: a truss with light beams, a glowing sign and a photo inside a neon tube. */
    protected function neonStage(): void
    {
        $l = $this->look;
        $c = $this->c;
        $this->artwork();
        $glow = $this->accentOn($l->paper);
        $wide = $this->wide();
        $foot = $this->footer(self::M, $this->h - 40, $this->w - 96, $l->ink, $l->muted, $l->paper, measure: true);
        $floor = $foot - 26;
        $lamps = $wide ? 6 : 5;
        for ($i = 0; $i < $lamps; $i++) {
            $x = $this->w * ($i + 0.5) / $lamps;
            $aim = $this->w / 2 + ($i - ($lamps - 1) / 2) * -$this->w * 0.2;
            foreach ([150, 95, 45] as $spread) {
                $c->polygon([[$x - 9, 44], [$x + 9, 44], [$aim + $spread, $floor], [$aim - $spread, $floor]], $i % 2 === 0 ? $glow : $l->soft, 0.09);
            }
        }
        $steel = self::mix($l->paper, $l->muted, 0.45);
        $c->rect(0, 6, $this->w, 4, $steel);
        $c->rect(0, 28, $this->w, 4, $steel);
        for ($x = 0; $x < $this->w; $x += 48) {
            $this->line([[$x, 30], [$x + 24, 8], [$x + 48, 30]], 2.5, $steel);
        }
        for ($i = 0; $i < $lamps; $i++) {
            $x = $this->w * ($i + 0.5) / $lamps;
            $c->polygon([[$x - 11, 24], [$x + 11, 24], [$x + 17, 50], [$x - 17, 50]], $steel);
            $c->circle($x, 50, 13, '#FFFFFF');
        }

        $box = $wide ? [700, 92, 452, $floor - 122] : [96, $floor - ($this->tall() ? 510 : 370), $this->w - 192, $this->tall() ? 480 : 340];
        $this->tube(CardCanvas::shape('rounded', ...[...$box, 34]), $glow);
        $inner = [$box[0] + 16, $box[1] + 16, $box[2] - 32, $box[3] - 32];
        if ($this->hasPhoto()) {
            $this->photo(0, ...[...$inner, 'rounded', 22]);
        } else {
            $this->equalizer(...[...$inner, $glow]);
        }

        [$x, $width, $align] = $wide ? [self::M, 600, 'left'] : [$this->w / 2, $this->w - 112, 'center'];
        $this->stack($wide ? 90 : 84, $wide ? $floor - 16 : $box[1] - 34, fn (float $s) => [
            $this->caps($this->content->headline === null ? null : $this->content->category, $x, $width, 22 * self::ease($s), $this->accentOn($l->paper, 4.5), $align, 5),
            $this->sign($this->title(), $x, $width, 118 * $s, $glow, $align),
            $this->type($this->content->subline, $x, $width - 40, 3, 30 * $s, CardFont::Sans, $l->ink, $align, 18, 1.25),
            $this->button($x, $width, 28 * self::ease($s), $glow, $align, 22 * $s),
        ]);
        $c->rect(0, $floor, $this->w, $this->h - $floor, $l->paper);
        $c->rect(0, $floor, $this->w, 3, $glow);
        $this->footer(self::M, $this->h - 40, $this->w - 96, $l->ink, $l->muted, $l->paper);
    }

    /** Theatre front: curtains, the photo on stage and a lit letter board with bulbs. */
    protected function marqueeAct(): void
    {
        $l = $this->look;
        $c = $this->c;
        $this->artwork();
        $wide = $this->wide();
        $foot = $this->footer(self::M, $this->h - 40, $this->w - 96, $l->ink, $l->muted, $l->paper, measure: true);
        $floor = $foot - 24;
        [$stage, $board] = match (true) {
            $wide => [[640, 0, 560, $floor], [48, 96, 690, $floor - 146]],
            $this->tall() => [[0, 0, 1080, $floor - 330], [64, $floor - 470, 952, 420]],
            default => [[0, 0, 1080, $floor - 250], [64, $floor - 392, 952, 342]],
        };
        [$sx, $sy, $sw, $sh] = $stage;
        $this->rays($wide ? 350 : 540, $wide ? $floor : $sh * 0.55, $l->accent);
        if ($this->hasPhoto()) {
            $this->photo(0, ...$stage);
        } else {
            $c->rect($sx, $sy, $sw, $sh, self::mix($l->paper, '#000000', 0.45));
            for ($i = 0; $i < 7; $i++) {
                $c->polygon(CardCanvas::shape('circle', $sx + $sw / 2 - 250 + $i * 28, $sy + $sh * 0.42 - 250 + $i * 28, 500 - $i * 56, 500 - $i * 56), $l->accent, 0.1);
            }
            $this->star($sx + $sw / 2, $sy + $sh * 0.42, 110, $this->accentOn(self::mix($l->paper, '#000000', 0.45)));
        }
        $c->rect($sx, $sy + $sh, $sw, $floor - $sy - $sh, self::mix($l->paper, '#000000', 0.6));
        $this->curtains([$sx, $sy, $sw, $floor], $wide ? 74 : 132);
        $c->rect(0, $floor, $this->w, $this->h - $floor, $l->paper);
        $c->rect(0, $floor, $this->w, 6, $l->accent);

        [$x, $y, $w, $h] = $board;
        $rim = 40;
        $this->shadow(CardCanvas::shape('rounded', $x, $y, $w, $h, 22), 0.16);
        $c->polygon(CardCanvas::shape('rounded', $x, $y, $w, $h, 22), $l->accent);
        $c->polygon(CardCanvas::shape('rounded', $x + 6, $y + 6, $w - 12, $h - 12, 18), self::mix($l->accent, '#000000', 0.55));
        $c->rect($x + $rim, $y + $rim, $w - $rim * 2, $h - $rim * 2, $l->soft);
        for ($rail = $y + $rim + 66; $rail < $y + $h - $rim - 20; $rail += 66) {
            $c->rect($x + $rim, $rail, $w - $rim * 2, 2, self::mix($l->soft, '#000000', 0.12));
        }
        $this->bulbs($x + $rim / 2 + 2, $y + $rim / 2 + 2, $w - $rim - 4, $h - $rim - 4);
        $on = PromoLook::on($l->soft);
        $hasButton = $this->content->cta !== null;
        $this->stack($y + $rim + 16, $y + $h - $rim - ($hasButton ? 30 : 14), fn (float $s) => [
            $this->type($this->title(), $x + $w / 2, $w - $rim * 2 - 44, 3, 128 * $s, $l->font, $on, 'center', 0, 1.14),
            $this->type($this->content->subline, $x + $w / 2, $w - $rim * 2 - 60, 2, 30 * self::ease($s), CardFont::SansSemibold, $on, 'center', 12, 1.22),
        ], from: 1.15);
        if ($hasButton) {
            $this->ticket($x + $w / 2, $y + $h - 4, $w - 160);
        }
        if ($this->content->headline !== null && $this->content->category !== null) {
            $this->crown($x + $w / 2, $y + 4, $w - 200);
        }
        $this->footer(self::M, $this->h - 40, $this->w - 96, $l->ink, $l->muted, $l->paper);
    }

    /** Product sheet: a photo mosaic beside a numbered item list. On dark paper it becomes a technical sheet. */
    protected function catalogueSheet(): void
    {
        $l = $this->look;
        $c = $this->c;
        $this->artwork();
        $dark = PromoLook::on($l->paper) === '#FFFFFF';
        $accent = $this->accentOn($l->paper);
        if ($dark && $this->content->artwork === null) {
            $grid = self::mix($l->paper, $l->soft, 0.55);
            for ($x = 0; $x < $this->w; $x += 40) {
                $c->rect($x, 0, 1, $this->h, $grid);
            }
            for ($y = 0; $y < $this->h; $y += 40) {
                $c->rect(0, $y, $this->w, 1, $grid);
            }
        }
        $head = fn (float $x, float $width, float $size) => fn (float $s) => [
            $this->caps($this->content->headline === null ? null : $this->content->category, $x, $width, 22 * self::ease($s), $this->accentOn($l->paper, 4.5)),
            $this->type($this->title(), $x, $width, 3, $size * $s, $l->font, $l->ink, 'left', 10, 1.1),
            $this->type($this->content->subline, $x, $width, 3, 30 * self::ease($s), CardFont::Sans, $l->muted, 'left', 18, 1.25),
        ];
        $list = fn (float $width) => fn (float $s) => [
            $this->rows(self::M + ($this->wide() ? 472 : 0), $width, 2, 27 * $s, $l->paper),
            $this->offerBar(self::M + ($this->wide() ? 472 : 0), $width, 46 * self::ease($s), $l->soft),
        ];
        $listed = $this->content->details !== [] || $this->content->price !== null || $this->content->cta !== null;
        if ($this->wide()) {
            $this->mosaic(0, 0, 470, 630, $dark);
            $foot = $this->footer(520, 590, 632, $l->ink, $l->muted, $l->paper);
            $c->rect(520, $foot - 20, 632, 2, $accent);
            $this->stack(42, $foot - 38, fn (float $s) => [...$head(520, 632, 62)($s), ...$list(632)($s)], from: 1.15);

            return;
        }
        $foot = $this->footer(self::M, $this->h - 42, $this->w - 96, $l->ink, $l->muted, $l->paper);
        $c->rect(self::M, $foot - 24, $this->w - 96, 3, $accent);
        if ($this->tall()) {
            $this->mosaic(0, 0, 1080, 560, $dark);
            $this->stack(596, $foot - 48, fn (float $s) => [...$head(self::M, 984, 82)($s), ...$list(984)($s)], from: 1.2);

            return;
        }
        $top = $this->stack(44, 300, $head(self::M, 984, 80), 0) + 26;
        $c->rect(self::M, $top - 6, 984, 3, $accent);
        $this->mosaic(self::M, $top + 16, $listed ? 500 : 984, $foot - 48 - $top - 16, $dark);
        if (! $listed) {
            return;
        }
        $c->rect(564, $top + 16, 468, $foot - 64 - $top, $l->soft);
        $on = $this->inkOn($l->soft);
        $this->stack($top + 40, $foot - 72, fn (float $s) => [
            $this->rows(594, 408, 1, 28 * $s, $l->soft),
            $this->price(594, 408, 50 * self::ease($s), $on, 'left', 26 * $s),
            $this->button(594, 408, 28 * self::ease($s), $l->accent, 'left', 22 * $s),
        ], 0.5, 1.3);
    }

    /** Photos as gift tags hanging from a cord. */
    protected function giftTag(): void
    {
        $l = $this->look;
        $this->artwork();
        $count = max(1, min(3, count($this->content->photos)));
        $wide = $this->wide();
        [$from, $to, $sag, $height] = match (true) {
            $wide => [-10, 740, 46, 440],
            $this->tall() => [-10, 1090, 80, 560],
            default => [-10, 1090, 66, 430],
        };
        $span = $to - $from;
        $cord = fn (float $x) => 34 + $sag * (1 - (2 * ($x - $from) / $span - 1) ** 2);
        $rope = self::mix($l->paper, $l->ink, 0.6);
        $this->line(array_map(fn (int $i) => [$from + $span * $i / 40, $cord($from + $span * $i / 40)], range(0, 40)), 5, $rope);
        if ($wide) {
            $this->c->circle($to, $cord($to), 9, $this->accentOn($l->paper));
        }
        $width = min($height * ($count === 1 ? 0.95 : 0.74), ($span - 90) / $count - 12);
        foreach ([[0], [-4, 5], [-5, 2, 6]][$count - 1] as $i => $angle) {
            $cx = $from + 45 + ($span - 90) * ($i + 0.5) / $count;
            $this->tag($i, $cx, $cord($cx), $width, $height - ($count === 3 && $i === 1 ? 0 : 34), $angle, $rope);
        }
        $bottom = 34 + $sag + 40 + $height + 14;
        if ($wide) {
            $foot = $this->footer(780, 588, 372, $l->ink, $l->muted, $l->paper);
            $this->stack(48, $foot - 24, $this->tagText(780, 372, 'left'));

            return;
        }
        $foot = $this->footer(self::M, $this->h - 42, $this->w - 96, $l->ink, $l->muted, $l->paper);
        $this->dashes(self::M, $foot - 22, $this->w - 96, $rope);
        $this->stack($bottom, $foot - 40, $this->tagText($this->w / 2, 940, 'center'), from: 1.1);
    }

    /** Scalloped photos on cake stands, icing along the top and a tablecloth that carries the contact details. */
    protected function dessertTable(): void
    {
        $l = $this->look;
        $c = $this->c;
        $this->artwork();
        $wide = $this->wide();
        $cloth = $this->footer(self::M, $this->h - 36, $this->w - 96, $l->ink, $l->muted, $l->soft, measure: true) - 52;
        $this->icing($wide ? 34 : 62);
        $stands = match (true) {
            $wide => [[1040, 142, 30], [810, 168, 60]],
            $this->tall() => [[720, 270, 70], [240, 168, 40]],
            default => [[772, 238, 80], [250, 128, 30]],
        };
        if (! $this->hasPhoto(1)) {
            $stands = [match (true) {
                $wide => [915, 185, 40],
                $this->tall() => [540, 300, 60],
                default => [770, 250, 70],
            }];
        } elseif ($wide) {
            $stands = [[790, min(158, ($cloth - 130) / 2), 60], [1050, 100, 30]];
        }
        [$cx, $r, $stem] = $stands[0];
        $small = $stands[1] ?? null;
        // Where the text goes: x, top, width, bottom.
        $area = match (true) {
            $wide => [self::M, 84, $cx - $r - 60 - self::M, $cloth - 16],
            $this->tall() => [80, 140, 920, $cloth - $stem - $r * 2 - 30],
            default => [self::M, 132, $cx - $r - 26 - self::M, $small === null ? $cloth - 40 : $cloth - $small[2] - $small[1] * 2 - 22],
        };
        $this->sprinkles($cloth, $area);
        foreach ($stands as $i => [$cx, $r, $stem]) {
            $this->cakeStand($i, $cx, $cloth, $r, $stem);
        }
        $edge = [];
        for ($x = 0; $x <= $this->w; $x += 4) {
            $edge[] = [$x, $cloth + 16 * abs(sin(M_PI * $x / ($this->w / 18)))];
        }
        $c->polygon([...$edge, [$this->w, $this->h], [0, $this->h]], $l->soft);
        $this->footer(self::M, $this->h - 36, $this->w - 96, $l->ink, $l->muted, $l->soft);

        $text = fn (float $x, float $width, string $align) => fn (float $s) => [
            $this->caps($this->content->headline === null ? null : $this->content->category, $x, $width, 22 * self::ease($s), $this->accentOn($l->paper, 4.5), $align),
            $this->type($this->title(), $x, $width, 4, 98 * $s, $l->font, $l->ink, $align, 8, 1.05),
            $this->type($this->content->subline, $x, $width, 4, 30 * self::ease($s), CardFont::Sans, $l->muted, $align, 18, 1.25),
            $this->price($x, $width, 48 * self::ease($s), $l->ink, $align, 14),
            $this->button($x, $width, 28 * self::ease($s), $l->accent, $align, 20 * $s),
        ];
        $this->tall()
            ? $this->stack($area[1], $area[3], $text(540, 920, 'center'), from: 1.1)
            : $this->stack($area[1], $area[3], $text(self::M, $area[2], 'left'), from: 1.1);
    }

    /** Dark package sheet with metal lines: a stepped frame, a fan of rays and the price as the centre. */
    protected function luxePackage(): void
    {
        $l = $this->look;
        $c = $this->c;
        $this->artwork();
        $gold = $this->accentOn($l->paper);
        $wide = $this->wide();
        $arch = $l->font === CardFont::Script;
        [$px, $py, $pw, $ph] = match (true) {
            $wide => [0, 0, 440, 630],
            $this->tall() => [0, 0, 1080, 540],
            default => [0, 0, 1080, count($this->content->details) > 4 ? 310 : 390],
        };
        if ($arch) {
            [$ax, $ay, $aw, $ah] = $wide ? [70, 62, 330, 506] : [$this->w / 2 - ($this->tall() ? 250 : 210), 66, $this->tall() ? 500 : 420, $ph - 66];
            $c->polygon(CardCanvas::shape('arch', $ax - 14, $ay - 14, $aw + 28, $ah + 28), $gold);
            $c->polygon(CardCanvas::shape('arch', $ax - 11.5, $ay - 11.5, $aw + 23, $ah + 23), $l->paper);
            $this->photo(0, $ax, $ay, $aw, $ah, 'arch');
            if (! $wide) {
                $this->sprig($ax - 40, $ay + $ah + 6, $ah * 0.8, -1, $gold);
                $this->sprig($ax + $aw + 40, $ay + $ah + 6, $ah * 0.8, 1, $gold);
            }
        } elseif ($this->hasPhoto()) {
            $this->photo(0, $px, $py, $pw, $ph);
            // Past the photo by two pixels, so no edge shows.
            $wide
                ? $c->gradient($pw - 170, 0, 172, $ph, $l->paper, $l->paper, across: true, fromOpacity: 0)
                : $c->gradient(0, $ph - 230, $this->w, 232, $l->paper, $l->paper, fromOpacity: 0);
        } else {
            $this->fan($wide ? 244 : $this->w / 2, $wide ? 400 : $ph, $wide ? 184 : $ph - 60, $gold);
        }
        $crest = ! $wide && ! $arch && $this->hasPhoto();
        if ($crest) {
            $this->fan($this->w / 2, $ph + 4, 130, $gold);
        }
        $this->steps($gold);

        [$x, $width] = $wide ? [796, 620] : [$this->w / 2, 860];
        $foot = $this->footer($x - $width / 2, $this->h - ($wide ? 54 : 72), $width, $l->ink, $l->muted, $l->paper);
        $c->rect($x - $width / 2, $foot - 20, $width, 1.5, $gold);
        $this->stack($wide ? 56 : ($arch ? $ph + 34 : $ph + 24), $foot - 38, fn (float $s) => [
            $crest || ($wide && $this->content->details !== []) ? null : $this->flourish($x, min(300, $width), $gold, 22 * $s),
            $this->caps($this->content->headline === null ? null : $this->content->category, $x, $width, 22 * self::ease($s), $this->accentOn($l->paper, 4.5), 'center', 5),
            $this->type($this->title(), $x, $width, 3, ($arch ? 104 : 82) * $s, $l->font, $l->ink, 'center', 10, 1.08),
            $this->type($this->content->subline, $x, $width - 40, 3, 30 * self::ease($s), CardFont::Sans, $l->muted, 'center', 18, 1.28),
            $this->inclusions($x - $width / 2, $width, 29 * self::ease($s), $gold),
            ...$wide ? [$this->offerBar($x - $width / 2, $width, 44 * self::ease($s), $l->soft)] : [
                $this->price($x, $width, 60 * self::ease($s), $gold, 'center', 24),
                $this->button($x, $width, 28 * self::ease($s), $l->accent, 'center', 22 * $s),
            ],
        ], from: 1.1);
    }

    /** The base helper, with the picture one pixel wider than its shape: the canvas leaves a white line at the edge otherwise. */
    protected function photo(int $index, float $x, float $y, float $w, float $h, string $shape = 'rect', float $radius = 28): void
    {
        $this->hasPhoto($index)
            ? $this->crop($index, CardCanvas::shape($shape, $x, $y, $w, $h, $radius))
            : parent::photo($index, $x, $y, $w, $h, $shape, $radius);
    }

    /** @param list<array{float, float}> $points */
    private function crop(int $index, array $points): void
    {
        [$xs, $ys] = [array_column($points, 0), array_column($points, 1)];
        [$x, $y] = [min($xs), min($ys)];
        $this->c->photo($this->content->photos[$index], $points, $x - 1, $y - 1, max($xs) - $x + 2, max($ys) - $y + 2);
    }

    // Stacks

    /**
     * Draws the items between two heights, at the largest scale that fits. $anchor: 0 top, 0.5 middle, 1 bottom.
     *
     * @param  Closure(float): list<array{float, float, Closure}|null>  $items
     */
    private function stack(float $top, float $bottom, Closure $items, float $anchor = 0.5, float $from = 1): float
    {
        // One or two short texts alone may fill the room a full design would need.
        [$list, $total] = $this->pack($bottom - $top, $items, count(array_filter($items(1))) <= 2 ? 2 : $from);
        $y = $top + max(0, $bottom - $top - $total) * $anchor;
        foreach ($list as $i => [$height, $gap, $draw]) {
            $y += $i === 0 ? 0 : $gap;
            $draw($y);
            $y += $height;
        }

        return $y;
    }

    /** @return array{list<array{float, float, Closure}>, float} the items and their total height */
    private function pack(float $height, Closure $items, float $from = 1): array
    {
        for ($scale = $from; ; $scale -= 0.08) {
            $list = array_values(array_filter($items($scale)));
            $total = array_sum(array_column($list, 0)) + array_sum(array_column(array_slice($list, 1), 1));
            if ($total <= $height || $scale < 0.3) {
                return [$list, $total];
            }
        }
    }

    /** @return array{float, float, Closure}|null */
    private function type(?string $text, float $x, float $width, int $lines, float $size, CardFont $font, string $color, string $align = 'left', float $gap = 0, float $leading = 1.2): ?array
    {
        if ($text === null) {
            return null;
        }
        $font = self::readableFace($font, $text);
        $size = max($this->wide() ? 18 : 20, $size);
        if ($font === CardFont::Poster && $gap > 0) {
            $gap += $size * 0.14; // its capitals rise above the line
        }
        $min = max($this->wide() ? 17 : 18, $size * 0.4);

        $fit = $this->balance($text, $width, $lines, $size, $min, $font);

        return [count($fit['lines']) * $fit['size'] * $leading, $gap, function (float $y) use ($fit, $x, $font, $color, $align, $leading) {
            foreach ($fit['lines'] as $i => $line) {
                $this->c->text($line, $x + $this->nudge($line, $fit['size'], $font, $align), $y + $i * $fit['size'] * $leading, $fit['size'], $font, $color, align: $align);
            }
        }];
    }

    /**
     * Fitted lines of about the same length, so no single word is left on the last one.
     *
     * @return array{lines: list<string>, size: float}
     */
    private function balance(string $text, float $width, int $lines, float $max, float $min, CardFont $font): array
    {
        $fit = $this->c->fit($text, $width, $lines, $max, $min, $font);
        $count = count($fit['lines']);
        if ($count === 1 || str_ends_with(end($fit['lines']), '…')) {
            return $fit;
        }
        for ($narrower = $width * 0.94; $narrower > $width * 0.4; $narrower -= $width * 0.06) {
            $try = $this->c->fit($text, $narrower, $count, $fit['size'], $fit['size'], $font);
            if (implode(' ', $try['lines']) !== implode(' ', $fit['lines'])) {
                break;
            }
            $fit = $try;
        }

        return $fit;
    }

    /** @return array{float, float, Closure}|null */
    private function caps(?string $text, float $x, float $width, float $size, string $color, string $align = 'left', float $tracking = 4, float $gap = 14): ?array
    {
        $size = max(18, $size);

        return $text === null ? null : [$size * 1.3, $gap, fn (float $y) => $this->label($text, $x, $y, $width, $size, $color, $align, $tracking)];
    }

    /** The price; the Source Sans face has the peso sign. */
    private function price(float $x, float $width, float $size, string $color, string $align, float $gap): ?array
    {
        $size = max(22, $size);
        $noted = $this->content->price === null ? null : $this->notedPrice($this->content->price, $width, 2, $size, 18);

        return $noted === null
            ? $this->type($this->content->price, $x, $width, 2, $size, CardFont::SansBold, $color, $align, $gap, 1.12)
            : [$noted['height'], $gap, fn (float $y) => $this->drawPrice($noted, $x, $y, $color, $align)];
    }

    /** The call to action as a pill. */
    private function button(float $x, float $width, float $size, string $fill, string $align, float $gap): ?array
    {
        $text = $this->content->cta;
        if ($text === null) {
            return null;
        }
        $size = max($this->wide() ? 19 : 21, $size);
        $fit = $this->c->fit($text, $width - $size * 1.6, 1, $size, 16, CardFont::SansBold);
        $w = min($width, $this->c->measure($fit['lines'][0], $fit['size'], CardFont::SansBold) + $size * 2.4);
        $h = $size * 2;

        return [$h, $gap, function (float $y) use ($x, $align, $w, $h, $fill, $fit) {
            $left = match ($align) {
                'center' => $x - $w / 2,
                'right' => $x - $w,
                default => $x,
            };
            $this->c->polygon(CardCanvas::shape('rounded', $left, $y, $w, $h, $h / 2), $fill);
            $this->c->text($fit['lines'][0], $left + $w / 2, $y + $h / 2 - $fit['size'] * 0.52, $fit['size'], CardFont::SansBold, PromoLook::on($fill), align: 'center');
        }];
    }

    /** Price and call to action side by side on a coloured bar. */
    private function offerBar(float $x, float $width, float $size, string $fill): ?array
    {
        $on = $this->inkOn($fill);
        $priced = $this->content->price !== null;
        $share = $this->wide() ? 0.53 : 0.46;
        $button = $this->button($x + 24, $priced ? $width * $share : $width - 48, $size * 0.58, $this->look->accent, 'left', 0);
        if (! $priced) {
            return $button === null ? null : [$button[0], 24, fn (float $y) => $button[2]($y)];
        }
        // The price gets all the width the button leaves.
        $taken = $button === null ? 0 : min($width * $share, $this->c->measure($this->content->cta, max(21, $size * 0.58), CardFont::SansBold) + $size * 1.4) + 24;
        $price = $this->price($x + 28, $width - 52 - $taken, $size, $on, 'left', 0);
        $height = max($price[0], $button[0] ?? 0) + ($this->wide() ? 22 : 36);

        return [$height, 26, function (float $y) use ($x, $width, $size, $fill, $height, $price, $share) {
            $this->c->rect($x, $y, $width, $height, $fill);
            $price[2]($y + ($height - $price[0]) / 2);
            // Placed again from the right edge, now that its width is known.
            $button = $this->button($x + $width - 24, $width * $share, $size * 0.58, $this->look->accent, 'right', 0);
            $button === null ?: $button[2]($y + ($height - $button[0]) / 2);
        }];
    }

    /** Hairline with a diamond in the middle. */
    private function flourish(float $cx, float $width, string $color, float $gap): array
    {
        return [14, $gap, function (float $y) use ($cx, $width, $color) {
            $this->c->rect($cx - $width / 2, $y + 6, $width / 2 - 18, 1.5, $color);
            $this->c->rect($cx + 18, $y + 6, $width / 2 - 18, 1.5, $color);
            $this->diamond($cx, $y + 7, 7, $color);
        }];
    }

    /** Menu courses, centred, with a small diamond between two of them. */
    private function courses(float $cx, float $width, int $columns, float $size): ?array
    {
        $dot = $this->accentOn($this->look->paper);
        $gap = $size * 0.95;
        $column = ($width - ($columns - 1) * 44) / $columns;

        return $this->table($columns, $gap, 18, fn (string $text, int $column1, int $of) => $this->type($text, $cx + ($column1 - ($of - 1) / 2) * ($column + 44), $column, 2, $size, CardFont::Roman, $this->look->ink, 'center', 0, 1.16),
            fn (float $y, int $column1, int $of) => $this->diamond($cx + ($column1 - ($of - 1) / 2) * ($column + 44), $y - $gap / 2 - 1, 3.5, $dot));
    }

    /** Numbered rows with hairlines. */
    private function rows(float $x, float $width, int $columns, float $size, string $surface): ?array
    {
        [$accent, $ink] = [$this->accentOn($surface), $this->inkOn($surface)];
        $gap = $size * 0.8;
        $column = ($width - ($columns - 1) * 36) / $columns;
        $number = 0;
        $line = self::mix($surface, $ink, 0.22);

        return $this->table($columns, $gap, 24, function (string $text, int $i) use ($x, $column, $size, $accent, $ink, &$number) {
            $left = $x + $i * ($column + 36);
            $item = $this->type($text, $left + 48, $column - 48, 2, $size, CardFont::SansSemibold, $ink, 'left', 0, 1.18);
            $label = str_pad((string) ++$number, 2, '0', STR_PAD_LEFT);

            return [$item[0], 0, function (float $y) use ($item, $left, $label, $accent, $size) {
                // On the baseline of the item's first line.
                $this->c->text($label, $left, $y + max(0, $size - 24) * 0.82, 24, CardFont::SansBold, $accent);
                $item[2]($y);
            }];
        }, fn (float $y, int $i) => $this->c->rect($x + $i * ($column + 36), $y - $gap / 2 - 1, $column, 1.5, $line));
    }

    /** Package inclusions with a diamond before each; two columns from three lines on. */
    private function inclusions(float $x, float $width, float $size, string $accent): ?array
    {
        $details = $this->content->details;
        if ($details === []) {
            return null;
        }
        $columns = count($details) > 2 ? 2 : 1;
        // As wide as the longest line, so short lines stay in the middle of a centred design.
        $longest = max(array_map(fn (string $text) => $this->c->measure($text, max(20, $size), CardFont::Sans), $details)) + 34;
        $column = min($longest, ($width - ($columns - 1) * 40) / $columns);
        $x += ($width - $column * $columns - ($columns - 1) * 40) / 2;

        return $this->table($columns, $size * 0.5, 22, function (string $text, int $i) use ($x, $column, $size, $accent) {
            $left = $x + $i * ($column + 40);
            $item = $this->type($text, $left + 30, $column - 30, 2, $size, CardFont::Sans, $this->look->ink, 'left', 0, 1.2);

            return [$item[0], 0, function (float $y) use ($item, $left, $accent, $size) {
                $this->diamond($left + 9, $y + max(20, $size) * 0.56, 7, $accent);
                $item[2]($y);
            }];
        });
    }

    /**
     * The details in rows of $columns as one stack item.
     *
     * @param  Closure(string, int, int): array{float, float, Closure}  $cell  text, column, cells in this row
     * @param  Closure(float, int, int): mixed|null  $between  called above every cell but those of the first row
     */
    private function table(int $columns, float $rowGap, float $gap, Closure $cell, ?Closure $between = null): ?array
    {
        if ($this->content->details === []) {
            return null;
        }
        $rows = array_map(fn (array $row) => array_map(fn (string $text, int $i) => $cell($text, $i, count($row)), $row, array_keys($row)), array_chunk($this->content->details, $columns));
        $heights = array_map(fn (array $row) => max(array_column($row, 0)), $rows);

        return [array_sum($heights) + (count($rows) - 1) * $rowGap, $gap, function (float $y) use ($rows, $heights, $rowGap, $between) {
            foreach ($rows as $r => $row) {
                foreach ($row as $i => $item) {
                    if ($r > 0 && $between !== null) {
                        $between($y, $i, count($row));
                    }
                    $item[2]($y);
                }
                $y += $heights[$r] + $rowGap;
            }
        }];
    }

    /** @return Closure(float): list<array{float, float, Closure}|null> */
    private function tagText(float $x, float $width, string $align): Closure
    {
        $l = $this->look;

        return fn (float $s) => [
            $this->caps($this->content->headline === null ? null : $this->content->category, $x, $width, 22 * self::ease($s), $this->accentOn($l->paper, 4.5), $align),
            $this->type($this->title(), $x, $width, $this->wide() ? 4 : 3, 100 * $s, $l->font, $l->ink, $align, 8, 1.06),
            $this->type($this->content->subline, $x, $width, 3, 30 * self::ease($s), CardFont::Sans, $l->muted, $align, 18, 1.25),
            $this->price($x, $width, 48 * self::ease($s), $l->ink, $align, 14),
            $this->button($x, $width, 28 * self::ease($s), $l->accent, $align, 20 * $s),
        ];
    }

    /**
     * Logo, name, place, contacts, QR code and credit in one row that ends at $bottom. Returns its top; with
     * $measure nothing is drawn, for layouts that paint a panel under it first.
     */
    private function footer(float $x, float $bottom, float $width, string $ink, string $muted, string $paper, bool $measure = false): float
    {
        $qr = $this->content->url === null ? 0 : $this->c->qrSize($this->content->url);
        // A narrow column needs its width for the name and contacts.
        $narrow = $width < 500;
        $logo = $this->content->logo === null || $narrow ? 0 : 92;
        // Landscape has no height to spare for a line under the code.
        $under = $qr > 0 && ! $this->wide();
        $right = $qr > 0 ? max($qr, 104) : 128;
        $left = $x + ($logo > 0 ? $logo + 22 : 0);
        $room = $width - ($left - $x) - $right - 24;
        $place = implode('  ·  ', array_filter([$this->content->headline === null ? $this->content->category : null, $this->content->location]));
        $before = fn (float $size) => $place === '' ? 0 : $this->c->measure($place.'  ·', $size, CardFont::Sans) + $size * 0.5;
        $credited = $qr > 0 && ! $under && $before(17) + $this->c->wordmarkWidth(17) <= $room;
        [$items, $total] = $this->pack($this->wide() ? 142 : 166, fn (float $s) => [
            $this->content->headline === null ? null : $this->type($this->content->name, $left, $room, $narrow ? 3 : 2, ($narrow ? 32 : 36) * $s, CardFont::SansBold, $ink, 'left', 0, 1.12),
            $credited ? $this->credited($place, $before, $left, $room, 23 * $s, $muted) : $this->type($place === '' ? null : $place, $left, $room, 1, 23 * $s, CardFont::Sans, $muted, 'left', 4),
            ...array_map(fn (string $line) => $this->type($line, $left, $room, 1, 23 * $s, CardFont::SansSemibold, $ink, 'left', 3), $this->contactLines($room, max(20, 23 * $s))),
        ]);
        $height = max($total, $logo, $under ? $qr + 26 : $qr, 24);
        $top = $bottom - $height;
        if ($measure) {
            return $top;
        }
        if ($logo > 0) {
            $this->logo($x, $top + ($height - $logo) / 2, $logo, $this->accentOn($paper));
        }
        $y = $top + ($height - $total) / 2;
        foreach ($items as $i => [$h, $gap, $draw]) {
            $y += $i === 0 ? 0 : $gap;
            $draw($y);
            $y += $h;
        }
        $edge = $x + $width;
        $this->qr($edge - $qr, $under ? $bottom - 26 - $qr : $top + ($height - $qr) / 2);
        if ($under || $qr === 0) {
            $this->credit($edge - $qr / 2, $bottom - 20, 19, $muted, $qr > 0 ? 'center' : 'right');
        }

        return $top;
    }

    /**
     * The place with the credit after it on one line. The caller checked that it fits at 17.
     *
     * @param  Closure(float): float  $before  width in front of the credit at a size
     * @return array{float, float, Closure}
     */
    private function credited(string $place, Closure $before, float $x, float $room, float $size, string $color): array
    {
        $size = max(18, $size);
        while ($size > 17 && $before($size) + $this->c->wordmarkWidth($size) > $room) {
            $size = max(17, $size - 1);
        }

        return [$size * 1.2, 4, function (float $y) use ($place, $before, $x, $size, $color) {
            if ($place !== '') {
                $this->c->text($place.'  ·', $x, $y, $size, CardFont::Sans, $color);
            }
            $this->credit($x + $before($size), $y, $size, $color);
        }];
    }

    /** @return list<string> contacts, as many on one line as fit; a cut address helps nobody, so it goes when another contact fits */
    private function contactLines(float $width, float $size): array
    {
        $lines = [];
        $whole = array_filter($this->content->contacts, fn (string $contact) => $this->c->measure($contact, 18, CardFont::SansSemibold) <= $width);
        foreach ($whole ?: array_slice($this->content->contacts, 0, 1) as $contact) {
            $joined = $lines === [] ? $contact : end($lines).'   ·   '.$contact;
            if ($lines !== [] && $this->c->measure($joined, $size, CardFont::SansSemibold) <= $width) {
                $lines[array_key_last($lines)] = $joined;
            } else {
                $lines[] = $contact;
            }
        }

        return $lines;
    }

    private function title(): string
    {
        return $this->content->headline ?? $this->content->name;
    }

    // Ornament

    /**
     * A winding path from $start to $end with a numbered stop per text, spread between $top and $bottom.
     *
     * @param  list<string>  $stops
     * @param  Closure(float, int): array{float, float, string}  $side  text x, width and alignment for a stop's x
     */
    private function path(float $cx, float $start, float $end, float $top, float $bottom, array $stops, bool $sharp, Closure $side, string $surface): void
    {
        $accent = $this->accentOn($surface);
        $step = ($bottom - $top) / count($stops);
        // Zero at the stops' half-way points, so every stop sits on a bend.
        $sway = function (float $y) use ($top, $step, $sharp) {
            $t = ($y - $top) / $step;

            return $sharp ? 38 * (2 * abs(2 * ($t / 2 - floor($t / 2 + 0.5))) - 1) : -38 * sin(M_PI * $t);
        };
        $offset = $sharp ? $step / 2 : 0;
        $points = [];
        for ($y = $start; $y < $end; $y += 3) {
            $points[] = [$cx + $sway($y - $offset), $y];
        }
        $points[] = [$cx + $sway($end - $offset), $end];
        $this->line($points, 8, $accent);
        $ink = $this->inkOn($surface);
        $places = [];
        $size = min(40, max(24, $step * 0.42));
        foreach ($stops as $i => $stop) {
            $places[] = [, $width] = $side($cx + $sway($top + $step * ($i + 0.5) - $offset), $i);
            // All stops share the size of the longest one.
            $size = $this->c->fit($stop, $width, 2, $size, 18, CardFont::SansSemibold)['size'];
        }
        foreach ($stops as $i => $stop) {
            $y = $top + $step * ($i + 0.5);
            $x = $cx + $sway($y - $offset);
            $r = min(30, $step * 0.42);
            if ($sharp) {
                $this->diamond($x, $y, $r + 14, $surface);
                $this->diamond($x, $y, $r + 7, $accent);
            } else {
                $this->c->circle($x, $y, $r + 6, $surface);
                $this->c->circle($x, $y, $r, $accent);
            }
            $this->c->text((string) ($i + 1), $x, $y - $r * 0.6, $r * 1.1, CardFont::SansBold, PromoLook::on($accent), align: 'center');
            [$tx, $width, $align] = $places[$i];
            [$height, , $draw] = $this->type($stop, $tx, $width, 2, $size, CardFont::SansSemibold, $ink, $align, 0, 1.16);
            $draw($y - $height / 2);
        }
    }

    /** Neon lettering: dark halo, coloured glow and a nearly white core. */
    private function sign(string $text, float $x, float $width, float $size, string $glow, string $align): array
    {
        $font = self::readableFace($this->look->font, $text);
        $size = max(30, $size);
        $fit = $this->balance($text, $width, 4, $size, max(28, $size * 0.35), $font);

        return [count($fit['lines']) * $fit['size'] * 1.2, 10, function (float $y) use ($fit, $x, $font, $glow, $align) {
            foreach ([[0.07, 0.22], [0.04, 0.45]] as [$part, $strength]) {
                $spread = min(100, $fit['size']) * $part;
                foreach ($fit['lines'] as $i => $line) {
                    for ($angle = 0; $angle < 360; $angle += 45) {
                        $this->c->text($line, $x + cos(deg2rad($angle)) * $spread, $y + $i * $fit['size'] * 1.2 + sin(deg2rad($angle)) * $spread, $fit['size'], $font, self::mix($this->look->paper, $glow, $strength), align: $align);
                    }
                }
            }
            foreach ($fit['lines'] as $i => $line) {
                $this->c->text($line, $x, $y + $i * $fit['size'] * 1.2, $fit['size'], $font, self::mix($glow, '#FFFFFF', 0.82), align: $align);
            }
        }];
    }

    /** @param list<array{float, float}> $points closed outline drawn as a glowing tube */
    private function tube(array $points, string $glow): void
    {
        foreach ([[18, 0.18], [12, 0.38], [7, 1]] as [$width, $strength]) {
            $this->stroke($points, $width, self::mix($this->look->paper, $glow, $strength));
        }
        $this->stroke($points, 2.5, self::mix($glow, '#FFFFFF', 0.8));
    }

    private function equalizer(float $x, float $y, float $w, float $h, string $glow): void
    {
        $bars = (int) floor($w / 34);
        $step = $w / $bars;
        for ($i = 0; $i < $bars; $i++) {
            $height = $h * (0.3 + 0.32 * abs(sin($i * 0.55)) + 0.2 * abs(cos($i * 1.7)));
            for ($at = 0; $at < $height; $at += 18) {
                $this->c->rect($x + $i * $step + 5, $y + $h - $at - 24, $step - 10, 11, self::mix($glow, $this->look->soft, $at / $h));
            }
        }
    }

    /** Theatre curtains along both sides and a valance on top of a stage. */
    private function curtains(array $stage, float $width): void
    {
        [$x, $y, $w, $h] = $stage;
        [$dark, $light] = [self::mix($this->look->paper, '#000000', 0.45), self::mix($this->look->paper, '#FFFFFF', 0.12)];
        $fold = $width / 4;
        foreach ([$x, $x + $w - $width] as $left) {
            for ($i = 0; $i < 4; $i++) {
                $this->c->gradient($left + $i * $fold, $y, $fold / 2, $h, $dark, $light, across: true);
                $this->c->gradient($left + $i * $fold + $fold / 2, $y, $fold / 2, $h, $light, $dark, across: true);
            }
        }
        $count = (int) round($w / 135);
        $swag = $w / $count;
        for ($i = 0; $i < $count; $i++) {
            foreach ([[1, $this->look->accent], [0.93, $dark], [0.72, $light], [0.5, $dark], [0.3, $light]] as [$part, $color]) {
                $points = array_map(fn (int $d) => [$x + ($i + 0.5) * $swag + cos(deg2rad($d)) * $swag / 2, $y + max(0, sin(deg2rad($d))) * 78 * $part], range(0, 180, 6));
                $this->c->polygon($points, $color);
            }
        }
    }

    private function bulbs(float $x, float $y, float $w, float $h): void
    {
        $across = (int) round($w / 42);
        $down = max(2, (int) round($h / 42));
        $spots = [];
        for ($i = 0; $i <= $across; $i++) {
            array_push($spots, [$x + $w * $i / $across, $y], [$x + $w * $i / $across, $y + $h]);
        }
        for ($i = 1; $i < $down; $i++) {
            array_push($spots, [$x, $y + $h * $i / $down], [$x + $w, $y + $h * $i / $down]);
        }
        foreach ($spots as [$bx, $by]) {
            $this->c->circle($bx, $by, 15, '#FFD98A', 0.28);
            $this->c->circle($bx, $by, 9, '#FFE7B0');
            $this->c->circle($bx - 1.5, $by - 1.5, 5, '#FFFFFF');
        }
    }

    /** The category on a small sign that sits on the board's upper edge. */
    private function crown(float $cx, float $y, float $width): void
    {
        $fill = $this->look->accent;
        $text = mb_strtoupper((string) $this->content->category);
        $fit = $this->c->fit($text, $width - 90, 1, 27, 20, CardFont::SansBold);
        $w = $this->c->measure($fit['lines'][0], $fit['size'], CardFont::SansBold, 3) + 90;
        $shape = [[$cx - $w / 2 + 22, $y - 30], [$cx + $w / 2 - 22, $y - 30], [$cx + $w / 2, $y], [$cx + $w / 2 - 22, $y + 30], [$cx - $w / 2 + 22, $y + 30], [$cx - $w / 2, $y]];
        $this->shadow($shape);
        $this->c->polygon($shape, $fill);
        $this->c->text($fit['lines'][0], $cx, $y - $fit['size'] * 0.52, $fit['size'], CardFont::SansBold, PromoLook::on($fill), 3, 'center');
    }

    /** The call to action as an admission ticket centred on a point. */
    private function ticket(float $cx, float $cy, float $width): void
    {
        $fit = $this->c->fit((string) $this->content->cta, $width - 130, 1, 32, 20, CardFont::SansBold);
        $w = $this->c->measure($fit['lines'][0], $fit['size'], CardFont::SansBold) + 130;
        $h = 74;
        $shape = self::plaque($cx - $w / 2, $cy - $h / 2, $w, $h, 14);
        $this->shadow($shape);
        $fill = $this->look->accent;
        $on = PromoLook::on($fill);
        $this->c->polygon($shape, $fill);
        foreach ([$cx - $w / 2 + 36, $cx + $w / 2 - 36] as $x) {
            for ($y = $cy - $h / 2 + 8; $y < $cy + $h / 2 - 8; $y += 11) {
                $this->c->rect($x - 1, $y, 2, 6, $on);
            }
        }
        $this->c->text($fit['lines'][0], $cx, $cy - $fit['size'] * 0.52, $fit['size'], CardFont::SansBold, $on, align: 'center');
    }

    private function rays(float $cx, float $cy, string $color): void
    {
        for ($degrees = 0; $degrees < 360; $degrees += 15) {
            $this->c->polygon([[$cx, $cy], ...array_map(fn (float $d) => [$cx + cos(deg2rad($d)) * 1600, $cy + sin(deg2rad($d)) * 1600], [$degrees, $degrees + 7.5])], $color, 0.1);
        }
    }

    private function star(float $cx, float $cy, float $radius, string $color): void
    {
        $this->c->polygon(array_map(fn (int $i) => [$cx + sin($i * M_PI / 5) * $radius * ($i % 2 === 0 ? 1 : 0.42), $cy - cos($i * M_PI / 5) * $radius * ($i % 2 === 0 ? 1 : 0.42)], range(0, 9)), $color);
    }

    /** The photos there are, as tiles without empty places; the first one is the largest. */
    private function mosaic(float $x, float $y, float $w, float $h, bool $dark): void
    {
        $g = 10;
        $flat = $w > $h * 1.3;
        [$a, $b] = [($w - $g) * 0.6, ($h - $g) * 0.6];
        [$ra, $rb] = [$w - $g - $a, $h - $g - $b];
        $third = ($rb - $g) / 2;
        $tiles = match (max(1, min(4, count($this->content->photos)))) {
            1 => [[0, 0, $w, $h]],
            2 => $flat ? [[0, 0, $a, $h], [$a + $g, 0, $ra, $h]] : [[0, 0, $w, $b], [0, $b + $g, $w, $rb]],
            3 => $flat ? [[0, 0, $a, $h], [$a + $g, 0, $ra, ($h - $g) / 2], [$a + $g, ($h + $g) / 2, $ra, ($h - $g) / 2]]
                : [[0, 0, $w, $b], [0, $b + $g, ($w - $g) / 2, $rb], [($w + $g) / 2, $b + $g, ($w - $g) / 2, $rb]],
            default => $flat ? [[0, 0, $a, $h], [$a + $g, 0, $ra, $rb], [$a + $g, $rb + $g, ($ra - $g) / 2, $b], [$a + $g + ($ra + $g) / 2, $rb + $g, ($ra - $g) / 2, $b]]
                : [[0, 0, $a, $b], [$a + $g, 0, $ra, $rb], [0, $b + $g, $a, $rb], [$a + $g, $rb + $g, $ra, $b]],
        };
        foreach ($tiles as $i => [$tx, $ty, $tw, $th]) {
            $this->photo($i, $x + $tx, $y + $ty, $tw, $th);
            if ($dark) {
                $mark = $this->look->accent;
                foreach ([[0, 0, 1, 1], [1, 0, -1, 1], [0, 1, 1, -1], [1, 1, -1, -1]] as [$fx, $fy, $dx, $dy]) {
                    [$mx, $my] = [$x + $tx + $fx * $tw + $dx * 14, $y + $ty + $fy * $th + $dy * 14];
                    $this->c->rect(min($mx, $mx + $dx * 26), $my - 1.5, 26, 3, $mark);
                    $this->c->rect($mx - 1.5, min($my, $my + $dy * 26), 3, 26, $mark);
                }
            }
        }
    }

    /** One tag with its hole at the cord; the photo is cropped by the turned tag. */
    private function tag(int $index, float $cx, float $cordY, float $w, float $h, float $angle, string $rope): void
    {
        $top = $cordY + 34;
        $x = $cx - $w / 2;
        $cut = $w * 0.2;
        $turn = fn (array $points) => self::turn($points, $cx, $cordY, $angle);
        $shape = $turn([[$x + $cut, $top], [$x + $w - $cut, $top], [$x + $w, $top + $cut], [$x + $w, $top + $h], [$x, $top + $h], [$x, $top + $cut]]);
        $this->shadow($shape, 0.1);
        $card = PromoLook::on($this->look->paper) === '#FFFFFF' ? $this->look->soft : '#FFFDF8';
        $this->c->polygon($shape, $card);
        $photo = $turn([[$x + 16, $top + $cut + 26], [$x + $w - 16, $top + $cut + 26], [$x + $w - 16, $top + $h - 16], [$x + 16, $top + $h - 16]]);
        if ($this->hasPhoto($index)) {
            $this->crop($index, $photo);
        } else {
            $this->c->polygon($photo, $this->look->accent);
            [[$bx, $by]] = $turn([[$cx, $top + ($h + $cut) / 2]]);
            $ribbon = self::mix($this->look->accent, '#000000', 0.35);
            $this->line($turn([[$cx, $top + $cut + 26], [$cx, $top + $h - 30]]), 26, $ribbon);
            $this->line($turn([[$x + 16, $top + ($h + $cut) / 2], [$x + $w - 30, $top + ($h + $cut) / 2]]), 26, $ribbon);
            $this->bow($bx, $by, $w * 0.15, $ribbon);
        }
        [[$hx, $hy]] = $turn([[$cx, $top + $cut * 0.5 + 8]]);
        $this->c->circle($hx, $hy, 17, PromoLook::readable($this->look->accent, $card, $this->look->paper));
        $this->c->circle($hx, $hy, 9, $this->look->paper);
        $this->line([[$cx - 4, $cordY], [$hx - 5, $hy]], 3, $rope);
        $this->line([[$cx + 4, $cordY], [$hx + 5, $hy]], 3, $rope);
        $this->bow($cx, $cordY, 24, $this->accentOn($this->look->paper));
    }

    private function bow(float $cx, float $cy, float $r, string $color): void
    {
        foreach ([-1, 1] as $side) {
            $this->c->polygon(array_map(fn (int $d) => [$cx + $side * $r * 1.25 * sin(deg2rad($d)) ** 0.8, $cy - $r * 0.75 * sin(deg2rad($d * 2)) - $r * 0.12], range(0, 180, 6)), $color);
            $this->line([[$cx, $cy], [$cx + $side * $r * 0.7, $cy + $r * 1.15]], $r * 0.22, $color);
        }
        $this->c->circle($cx, $cy, $r * 0.26, $color);
    }

    private function dashes(float $x, float $y, float $width, string $color): void
    {
        for ($at = 0; $at + 14 <= $width; $at += 24) {
            $this->c->rect($x + $at, $y, 14, 3, $color);
        }
    }

    private function icing(float $depth): void
    {
        $step = 60;
        $drops = [0.55, 1.0, 0.4, 0.8, 0.5, 1.15, 0.6, 0.9];
        $this->c->rect(0, 0, $this->w, 26, $this->look->accent);
        for ($i = 0, $x = 0; $x < $this->w; $i++, $x += $step) {
            $length = 26 + $depth * $drops[$i % 8];
            $this->c->rect($x, 0, $step - 14, $length, $this->look->accent);
            $this->c->circle($x + ($step - 14) / 2, $length, ($step - 14) / 2, $this->look->accent);
            $this->c->rect($x + 9, 14, 5, $length - 18, self::mix($this->look->accent, '#FFFFFF', 0.45));
        }
    }

    /** @param array{float, float, float, float} $text area kept free, so no sprinkle touches a letter */
    private function sprinkles(float $bottom, array $text): void
    {
        $colors = [$this->look->accent, $this->look->soft, self::mix($this->look->accent, $this->look->paper, 0.5), $this->look->muted];
        // A fixed scatter: the same design must look the same every time.
        for ($i = 0; $i < 110; $i++) {
            $x = fmod($i * 0.7549, 1) * $this->w;
            $y = 120 + fmod($i * 0.5698, 1) * ($bottom - 130);
            if ($x > $text[0] - 14 && $x < $text[0] + $text[2] + 14 && $y > $text[1] - 14 && $y < $text[3] + 10) {
                continue;
            }
            $a = deg2rad($i * 47);
            $this->line([[$x - cos($a) * 8, $y - sin($a) * 8], [$x + cos($a) * 8, $y + sin($a) * 8]], 6, self::mix($this->look->paper, $colors[$i % 4], 0.4));
        }
    }

    /** A scalloped photo standing on a footed plate at $floor. */
    private function cakeStand(int $index, float $cx, float $floor, float $r, float $stem): void
    {
        $plate = $this->accentOn($this->look->paper);
        $cy = $floor - $stem - $r;
        $this->c->polygon([[$cx - $r * 0.12, $floor - $stem], [$cx + $r * 0.12, $floor - $stem], [$cx + $r * 0.4, $floor + 18], [$cx - $r * 0.4, $floor + 18]], self::mix($plate, '#000000', 0.18));
        $outer = self::scallop($cx, $cy, $r);
        $this->shadow($outer, 0.08);
        $this->c->polygon($outer, '#FFFFFF');
        $this->stroke(self::scallop($cx, $cy, $r - 9), 2.5, $plate);
        $d = ($r - 24) * 2;
        $this->photo($index, $cx - $d / 2, $cy - $d / 2, $d, $d, 'circle');
        $this->c->polygon(CardCanvas::shape('rounded', $cx - $r * 0.86, $floor - $stem - 12, $r * 1.72, 22, 11), $plate);
        for ($x = $cx - $r * 0.78; $x <= $cx + $r * 0.78; $x += $r * 0.156) {
            $this->c->circle($x, $floor - $stem + 11, $r * 0.066, $plate);
        }
    }

    /** Stepped art-deco corners joined by a hairline. */
    private function steps(string $color): void
    {
        $m = 24;
        [$w, $h] = [$this->w, $this->h];
        $corner = fn (float $s) => [[$m, $m + 3 * $s], [$m + $s, $m + 3 * $s], [$m + $s, $m + 2 * $s], [$m + 2 * $s, $m + 2 * $s], [$m + 2 * $s, $m + $s], [$m + 3 * $s, $m + $s], [$m + 3 * $s, $m]];
        $one = $corner(14);
        $mirror = fn (bool $x, bool $y) => array_map(fn (array $p) => [$x ? $w - $p[0] : $p[0], $y ? $h - $p[1] : $p[1]], $one);
        $this->stroke([...$one, ...array_reverse($mirror(true, false)), ...$mirror(true, true), ...array_reverse($mirror(false, true))], 2, $color);
    }

    private function fan(float $cx, float $cy, float $radius, string $color): void
    {
        for ($degrees = 180; $degrees <= 360; $degrees += 7.5) {
            $tip = $radius * (((int) ($degrees / 7.5)) % 2 === 0 ? 1 : 0.82);
            $this->line([[$cx + cos(deg2rad($degrees)) * $radius * 0.3, $cy + sin(deg2rad($degrees)) * $radius * 0.3], [$cx + cos(deg2rad($degrees)) * $tip, $cy + sin(deg2rad($degrees)) * $tip]], 2, $color);
            $this->c->circle($cx + cos(deg2rad($degrees)) * $tip, $cy + sin(deg2rad($degrees)) * $tip, 4, $color);
        }
        foreach ([0.3, 0.26] as $part) {
            $this->line(array_map(fn (int $d) => [$cx + cos(deg2rad($d)) * $radius * $part, $cy + sin(deg2rad($d)) * $radius * $part], range(180, 360, 4)), 2, $color);
        }
    }

    /** Leafy branch that bends away from the centre; $side is -1 for the left one. */
    private function sprig(float $x, float $bottom, float $height, int $side, string $color): void
    {
        $at = fn (float $t) => [$x + $side * 90 * $t * $t, $bottom - $height * $t];
        $this->line(array_map(fn (int $i) => $at($i / 20), range(0, 20)), 2.5, $color);
        for ($i = 2; $i <= 20; $i++) {
            [$px, $py] = $at($i / 20);
            $length = 46 - $i;
            $leaf = [[0, 0], [$length * 0.35, -$length * 0.17], [$length * 0.7, -$length * 0.13], [$length, 0], [$length * 0.7, $length * 0.13], [$length * 0.35, $length * 0.17]];
            $angle = $i === 20 ? -90 + $side * 35 : ($i % 2 === 0 ? -35 : -145);
            $this->c->polygon(array_map(fn (array $p) => [$p[0] + $px, $p[1] + $py], self::turn($leaf, 0, 0, $angle)), $color, $i % 2 === 0 ? 0.9 : 0.6);
        }
    }

    /** Table setting for a design without photos: quiet plate rings. */
    private function rings(float $cx, float $cy, string $color): void
    {
        foreach ([420, 330, 322, 240] as $r) {
            $this->stroke(CardCanvas::shape('circle', $cx - $r, $cy - $r, $r * 2, $r * 2), 1.5, self::mix($this->look->soft, $color, 0.45));
        }
    }

    private function diamond(float $cx, float $cy, float $r, string $color): void
    {
        $this->c->polygon([[$cx, $cy - $r], [$cx + $r, $cy], [$cx, $cy + $r], [$cx - $r, $cy]], $color);
    }

    /** @param list<array{float, float}> $points */
    private function shadow(array $points, float $strength = 0.07): void
    {
        foreach (range(2, 16, 2) as $drop) {
            $this->c->polygon(array_map(fn (array $p) => [$p[0] + $drop * 0.4, $p[1] + $drop], $points), '#000000', $strength * 0.42);
        }
    }

    /** @param list<array{float, float}> $points */
    private function line(array $points, float $width, string $color): void
    {
        for ($i = 1; $i < count($points); $i++) {
            [[$ax, $ay], [$bx, $by]] = [$points[$i - 1], $points[$i]];
            $length = hypot($bx - $ax, $by - $ay);
            if ($length < 0.01) {
                continue;
            }
            [$nx, $ny] = [($ay - $by) / $length * $width / 2, ($bx - $ax) / $length * $width / 2];
            $this->c->polygon([[$ax + $nx, $ay + $ny], [$bx + $nx, $by + $ny], [$bx - $nx, $by - $ny], [$ax - $nx, $ay - $ny]], $color);
            if ($width > 2) {
                $this->c->circle($bx, $by, $width / 2, $color);
            }
        }
    }

    /** @param list<array{float, float}> $points */
    private function stroke(array $points, float $width, string $color): void
    {
        $this->line([...$points, $points[0], $points[1]], $width, $color);
    }

    // Shapes and colours

    /** Card with concave corners. @return list<array{float, float}> */
    private static function plaque(float $x, float $y, float $w, float $h, float $r): array
    {
        $arc = fn (float $cx, float $cy, int $from) => array_map(fn (int $d) => [$cx + cos(deg2rad($from - $d)) * $r, $cy + sin(deg2rad($from - $d)) * $r], range(0, 90, 6));

        return [...$arc($x, $y, 90), ...$arc($x + $w, $y, 180), ...$arc($x + $w, $y + $h, 270), ...$arc($x, $y + $h, 360)];
    }

    /** @return list<array{float, float}> */
    private static function scallop(float $cx, float $cy, float $r): array
    {
        return array_map(function (int $d) use ($cx, $cy, $r) {
            $edge = $r * (0.93 + 0.07 * abs(sin(deg2rad($d * 9))));

            return [$cx + cos(deg2rad($d)) * $edge, $cy + sin(deg2rad($d)) * $edge];
        }, range(0, 358, 2));
    }

    /** @return list<array{float, float}> */
    private static function turn(array $points, float $cx, float $cy, float $degrees): array
    {
        [$cos, $sin] = [cos(deg2rad($degrees)), sin(deg2rad($degrees))];

        return array_map(fn (array $p) => [$cx + ($p[0] - $cx) * $cos - ($p[1] - $cy) * $sin, $cy + ($p[0] - $cx) * $sin + ($p[1] - $cy) * $cos], $points);
    }

    /** The accent when it shows on the background, else black or white: suppliers may pick any accent. */
    private function accentOn(string $background, float $contrast = 3): string
    {
        return PromoLook::contrast($this->look->accent, $background) >= $contrast ? $this->look->accent : PromoLook::on($background);
    }

    /** The text colour when it is readable on a surface other than the paper, else black or white. */
    private function inkOn(string $surface): string
    {
        return PromoLook::contrast($this->look->ink, $surface) >= 4.5 ? $this->look->ink : PromoLook::on($surface);
    }

    private static function mix(string $a, string $b, float $share): string
    {
        [$from, $to] = [str_split(ltrim($a, '#'), 2), str_split(ltrim($b, '#'), 2)];

        return '#'.implode('', array_map(fn (string $x, string $y) => sprintf('%02X', (int) round(hexdec($x) + (hexdec($y) - hexdec($x)) * $share)), $from, $to));
    }
}
