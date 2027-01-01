<?php

namespace App\Support\Promo;

use App\Support\ShareCards\CardCanvas;
use App\Support\ShareCards\CardFont;

/** Signature, Pro: one strong idea per design, from stationery, theatre and gift wrapping. */
final class SignaturePainter extends PromoPainter
{
    /** Three photos in a row; the last word of the title is written by hand across the middle one. */
    protected function storySpread(): void
    {
        $wide = $this->wide();
        [$first, $last] = $this->lastWord($this->content->headline ?? $this->content->name);
        $area = $wide ? 720 : $this->w;
        [$pw, $ph] = [$this->by(400, 500, 260), $this->by(440, 640, 330)];
        $y = $this->by(222, 260, 130);
        $x = ($area - $pw) / 2;
        $side = $this->by(210, 200, 150);
        $this->stack([$this->head($first, $this->by(104, 122, 70), 40, $wide ? 1 : 2, caps: true, leading: 0.98)], $wide ? 40 : $this->m, $this->by(50, 64, 30), $area - ($wide ? 80 : 2 * $this->m), $y - $this->by(76, 96, 50), 'center', 'bottom');
        $this->pic(1, 0, $y + $ph * 0.16, $side, $ph * 0.62);
        $this->pic(0, $x, $y, $pw, $ph);
        $this->pic(2, $area - $side, $y + $ph * 0.16, $side, $ph * 0.62);
        $this->across(fn (string $color) => $this->script($last, $area * 0.14, $y + $ph + $this->by(4, 20, 30), $area * 0.72, $this->by(250, 320, 220), $color, tilt: 6),
            $this->ink, $x, $y, $pw, $ph);
        if ($wide) {
            $this->panel([$this->caps($this->who()), $this->body($this->content->subline, 25, 5, $this->ink, CardFont::Editorial, leading: 1.25)], 764, 48, $this->w - 812, $this->h - 48, 'column');

            return;
        }
        $end = $this->foot($this->m, $this->h - $this->by(48, 60, 0), $this->w - 2 * $this->m, 'center', false, true);
        $top = $y + $ph + $this->by(146, 196, 0);
        $this->stack([$this->body($this->content->subline, 25, 2)], $this->by(110, 110, 0), $top, $this->w - 220, max(34, $end - $top - 8), 'center', 'middle');
    }

    /** A paper arch standing in the hall, like the front of an invitation. */
    protected function grandVenue(): void
    {
        $this->pic(0, 0, 0, $this->w, $this->h);
        [$w, $top] = [$this->by(740, 780, 640), $this->by(70, 120, 26)];
        $x = ($this->w - $w) / 2;
        foreach ([[0, $this->look->paper], [14, $this->look->accent], [16, $this->look->paper]] as [$in, $color]) {
            $this->c->polygon(CardCanvas::shape('arch', $x + $in, $top + $in, $w - 2 * $in, $this->h - $top - $in), $color);
        }
        [$pw, $ph] = [$this->by(300, 380, 210), $this->by(250, 400, 150)];
        $this->pic(1, ($this->w - $pw) / 2, $top + $this->by(64, 76, 36), $pw, $ph, 'arch');
        $start = $top + $this->by(64, 76, 36) + $ph + $this->by(26, 40, 14);
        $this->panel([
            $this->caps($this->who(), $this->accent),
            $this->head($this->content->headline ?? $this->content->name, $this->by(68, 84, 42), 30, 3, gap: 12),
            $this->body($this->content->subline, $this->by(25, 28, 19), 2, gap: 12),
            $this->cta('line', gap: 16),
        ], $x + 52, $start, $w - 104, $this->h - $this->by(40, 52, 22), 'center', 'center', 'middle');
    }

    /** A tall garden arch that leaves the page, with a small print at its foot. */
    protected function botanicalArch(): void
    {
        $wide = $this->wide();
        [$x, $y] = [$this->by(470, 430, 700), $this->by(64, 76, 40)];
        [$w, $h] = [$this->w - $x + ($wide ? -48 : 40), $this->by(730, 980, $this->h - 40)];
        foreach ([[0, $this->look->accent], [2, $this->look->paper], [16, $this->look->accent], [18, $this->look->paper]] as [$in, $color]) {
            $this->c->polygon(CardCanvas::shape('arch', $this->at($x + $in, $w - 2 * $in), $y + $in, $w - 2 * $in, $h - $in), $color);
        }
        $this->pic(0, $x + 34, $y + 34, $w - 68, $h - 34, 'arch');
        [$pw, $ph] = [$this->by(210, 260, 170), $this->by(250, 310, 200)];
        $this->printed(1, $x - $pw * 0.55, $y + $h - $ph - $this->by(36, 60, 90), $pw, $ph, 5, 12, 36);
        $items = [
            $this->caps($this->who()),
            $this->head($this->content->headline ?? $this->content->name, $this->by(88, 108, 62), 36, 5, leading: 1.0),
            $this->body($this->content->subline, $this->by(26, 29, 21), 5),
            $this->cta('arrow', gap: 22),
        ];
        if ($wide) {
            $this->panel($items, 48, 48, 500, $this->h - 48);

            return;
        }
        $this->foot($this->m, $this->h - $this->m, $this->w - 2 * $this->m);
        $this->stack($items, $this->m, $this->by(84, 110, 0), $x - $this->m - 24, $h - $ph - $this->by(70, 130, 0));
    }

    /** A title in two halves around two loose prints. */
    protected function velvetLetter(): void
    {
        $wide = $this->wide();
        [$first, $second] = $this->halves($this->content->headline ?? $this->content->name);
        if ($wide) {
            $this->printed(1, 880, 60, 260, 330, -7);
            $this->printed(0, 680, 110, 290, 370, 5);
            $this->panel([$this->caps($this->who()), $this->head($this->content->headline ?? $this->content->name, 104, 44, 3, color: $this->accent), $this->body($this->content->subline, 22, 3), $this->cta('line')],
                48, 48, 560, $this->h - 48);

            return;
        }
        $y = $this->by(222, 300, 0);
        [$pw, $ph] = [$this->by(360, 430, 0), $this->by(390, 540, 0)];
        $this->printed(1, 560, $y + 16, $pw, $ph, -7);
        $this->printed(0, $this->by(150, 90, 0), $y, $pw, $ph, 6);
        $this->stack([$this->head($first, $this->by(150, 180, 0), 54, 1, color: $this->accent, leading: 1.1)], $this->m, $this->by(44, 76, 0), $this->w - 2 * $this->m, $this->by(150, 190, 0), 'left');
        $top = $y + $ph + $this->by(28, 44, 0);
        $this->stack([$this->head($second, $this->by(150, 180, 0), 54, 1, color: $this->accent, leading: 1.1)], $this->m, $top, $this->w - 2 * $this->m, $this->by(150, 190, 0), 'right');
        $end = $this->foot($this->m, $this->h - $this->by(44, 64, 0), $this->w - 2 * $this->m, rule: false);
        // Beside a short second half; below a long one.
        $beside = $second === null || $this->c->measure($second, $this->by(150, 180, 0), $this->look->font) < 480;
        $notes = $top + ($beside ? $this->by(30, 50, 0) : $this->by(92, 110, 0));
        $this->stack([$this->body($this->content->subline, 25, $beside ? 3 : 2), $this->cta('line', gap: 10)], $this->m, $notes, $beside ? 380 : $this->w - 2 * $this->m, $end - $notes - 16);
    }

    /** A parol with a photo in its heart. */
    protected function paskongPinoy(): void
    {
        $wide = $this->wide();
        [$cx, $cy, $radius] = [$wide ? 330 : $this->w / 2, $this->by(292, 380, 280), $this->by(270, 330, 250)];
        $sideW = $this->by(250, 196, 0);
        $sideH = $this->by(330, 470, 0);
        if (! $wide) {
            $this->pic(1, 0, $cy - $sideH / 2, $sideW, $sideH);
            $this->pic(2, $this->w - $sideW, $cy - $sideH / 2, $sideW, $sideH);
        }
        $point = fn (float $degrees, float $r) => [$cx + cos(deg2rad($degrees)) * $r, $cy + sin(deg2rad($degrees)) * $r];
        foreach ([[-26, $radius * 0.78], [26, $radius * 0.78]] as [$dx, $down]) {
            for ($i = -2; $i <= 2; $i++) {
                $this->c->line($cx + $dx * 4.6, $cy + $down * 0.9, $cx + $dx * 4.6 + $i * 9, $cy + $down * 0.9 + $radius * 0.34, 4, $i % 2 === 0 ? $this->look->accent : '#C8352B');
            }
        }
        for ($i = 0; $i < 5; $i++) {
            $tip = $point(-90 + $i * 72, $radius);
            [$left, $right] = [$point(-90 + $i * 72 - 36, $radius * 0.46), $point(-90 + $i * 72 + 36, $radius * 0.46)];
            $this->c->polygon([$tip, $left, [$cx, $cy]], $this->look->accent);
            $this->c->polygon([$tip, $right, [$cx, $cy]], self::mix($this->look->accent, '#8A1F1A', 0.35));
        }
        foreach ([[0.5, $this->look->paper], [0.475, $this->look->accent], [0.455, $this->look->paper]] as [$share, $color]) {
            $this->c->circle($cx, $cy, $radius * $share, $color);
        }
        $r = $radius * 0.43;
        $this->pic(0, $this->at($cx - $r, 2 * $r), $cy - $r, 2 * $r, 2 * $r, 'circle');
        $items = [
            $this->head($this->content->headline ?? $this->content->name, $this->by(118, 150, 92), 46, $wide ? 3 : 2, color: $this->accent, leading: 1.1),
            $this->body($this->content->subline, $this->by(27, 31, 21), 3, gap: 10),
            $this->cta('line', gap: 18),
        ];
        $wide ? $this->panel($items, 640, 48, 512, $this->h - 48, valign: 'middle')
            : $this->panel($items, $this->m, $cy + $radius + 24, $this->w - 2 * $this->m, $this->h - $this->m + 10, 'center', 'center', 'middle', who: true);
    }

    /** The holiday menu hung in front of the set table. */
    protected function holidayTable(): void
    {
        $wide = $this->wide();
        $this->pic(0, 0, 0, $this->w, $this->h);
        $w = $this->by(590, 640, 640);
        $x = $this->w - $w - $this->by(64, 70, 56);
        $this->sheet($x, 0, $w, $this->h, $this->look->paper);
        $this->frame($x + 18, -10, $w - 36, $this->h - 12, 1.5, $this->accent);
        $photo = $this->by(200, 350, 0);
        if (! $wide) {
            $this->pic(1, $x + 18, 0, $w - 36, $photo);
        }
        $this->panel([
            $this->head($this->content->headline ?? $this->content->name, $this->by(100, 124, 74), 44, 2, color: $this->accent, leading: 1.1),
            $this->body($this->content->subline, $this->by(24, 27, 19), 2, gap: 8),
            $this->rule(60, 1.5, gap: 16),
            $this->items('plain', $this->by(32, 38, 23), font: CardFont::Editorial, gap: 16),
            $this->price($this->by(42, 50, 32), $this->ink, gap: 16),
            $this->cta('line', gap: 12),
        ], $x + 48, $photo + $this->by(28, 40, 30), $w - 96, $this->h - 48, align: 'center', valign: 'middle');
    }

    /** Neon tubes over a dark stage. */
    protected function neonStage(): void
    {
        $wide = $this->wide();
        $this->pic(0, 0, 0, $this->w, $this->h);
        $ground = $this->dark();
        $this->c->rect(0, 0, $this->w, $this->h, $ground, 0.5);
        $this->c->gradient(0, 0, $this->w, $this->h, $this->look->accent, $ground, false, 0.34, 0.9);
        $this->onPhoto();
        $x = $this->m;
        $room = $this->w - 2 * $this->m;
        $end = $this->foot($x, $this->h - $this->m, $room, rule: false, who: true);
        $h = $end - $this->m - $this->by(30, 40, 18);
        foreach ([[10, 0.1], [6, 0.18], [3, 0.3]] as [$grow, $opacity]) {
            foreach ([[$x - $grow, $this->m - $grow, $room + 2 * $grow, 4 + 2 * $grow], [$x - $grow, $this->m + $h - 4 - $grow, $room + 2 * $grow, 4 + 2 * $grow],
                [$x - $grow, $this->m - $grow, 4 + 2 * $grow, $h + 2 * $grow], [$x + $room - 4 - $grow, $this->m - $grow, 4 + 2 * $grow, $h + 2 * $grow]] as [$a, $b, $c, $d]) {
                $this->c->rect($a, $b, $c, $d, $this->look->accent, $opacity);
            }
        }
        $this->c->frame($x, $this->m, $room, $h, 4, '#FFFFFF');
        $this->stack([
            $this->head($this->content->headline ?? $this->content->name, $this->by(128, 150, 88), 48, $wide ? 2 : 4, caps: true, color: '#FFFFFF', leading: 1.16),
            $this->body($this->content->subline, $this->by(30, 34, 22), 2, '#FFFFFF', CardFont::SansSemibold),
            $this->cta('bar', $this->look->accent),
        ], $x + 48, $this->m + 36, $room - 96, $h - 72, 'center', 'middle');
    }

    /** The lit letter board above a theatre door. */
    protected function marqueeAct(): void
    {
        $wide = $this->wide();
        [$x, $y] = [$this->m, $this->by(230, 340, 60)];
        [$w, $h] = [$wide ? 700 : $this->w - 2 * $this->m, $this->by(400, 500, 350)];
        $photo = $wide ? $this->h : $y + $h * 0.5;
        $this->pic(0, 0, 0, $this->w, $photo);
        if ($wide) {
            $this->c->rect(0, 0, $this->w, $this->h, $this->dark(), 0.6);
        }
        $left = $this->at($x, $w);
        $this->c->rect($left, $y, $w, $h, $this->look->accent);
        $step = 31;
        foreach ([$y + 15, $y + $h - 15] as $row) {
            for ($i = 0, $n = (int) round(($w - 30) / $step); $i <= $n; $i++) {
                $this->c->circle($left + 15 + $i * ($w - 30) / $n, $row, 8, '#FFF9E3');
            }
        }
        foreach ([$left + 15, $left + $w - 15] as $column) {
            for ($i = 1, $n = (int) round(($h - 30) / $step); $i < $n; $i++) {
                $this->c->circle($column, $y + 15 + $i * ($h - 30) / $n, 8, '#FFF9E3');
            }
        }
        [$bx, $by, $bw, $bh] = [$left + 30, $y + 30, $w - 60, $h - 60];
        $this->c->rect($bx, $by, $bw, $bh, '#FDFBF2');
        $headline = mb_strtoupper($this->content->headline ?? $this->content->name);
        $font = self::readableFace(CardFont::Poster, $headline);
        // As many rails as give the largest letters.
        $best = null;
        foreach ([2, 3, 4] as $rails) {
            $fit = $this->c->fit($headline, $bw - 60, $rails, $bh / $rails * 0.86, 24, $font);
            if ($best === null || $fit['size'] > $best['size'] + 4) {
                $best = $fit;
            }
        }
        $rows = count($best['lines']);
        foreach ($best['lines'] as $i => $line) {
            $rail = $by + ($i + 1) * $bh / $rows;
            $this->c->text($line, $bx + $bw / 2, $rail - $bh / $rows / 2 - $best['size'] * 0.42, $best['size'], $font, '#1B1713', 1.5, 'center');
            if ($i < $rows - 1) {
                $this->c->rect($bx, $rail - 1.5, $bw, 3, '#1B1713', 0.28);
            }
        }
        $items = [$this->body($this->content->subline, $this->by(32, 36, 23), 3, $this->ink, CardFont::SansSemibold), $this->cta('box', gap: 24)];
        if ($wide) {
            $this->onPhoto();
            $this->foot(48, $this->h - 36, 700, rule: false, who: true);
            $this->on($this->look->paper);
            $this->rect(800, 60, 352, 350, $this->look->paper);
            $this->stack([$this->caps($this->who(), $this->accent), ...$items], 828, 92, 296, 290, valign: 'middle');

            return;
        }
        $this->panel($items, $this->m, $y + $h + 32, $this->w - 2 * $this->m, $this->h - $this->m, 'center', 'center', 'middle', who: true);
    }

    /** Three swing tags on strings. */
    protected function giftTag(): void
    {
        $wide = $this->wide();
        $area = $wide ? 620 : $this->w;
        [$w, $h] = [$this->by(276, 290, 180), $this->by(400, 560, 320)];
        $gap = ($area - 3 * $w) / 4;
        foreach ([$this->by(110, 130, 90), $this->by(170, 220, 190), $this->by(70, 90, 50)] as $i => $y) {
            $x = $gap + $i * ($w + $gap);
            $left = $this->at($x, $w);
            $cut = $w * 0.2;
            $tag = [[$left + $cut, $y], [$left + $w - $cut, $y], [$left + $w, $y + $cut], [$left + $w, $y + $h], [$left, $y + $h], [$left, $y + $cut]];
            for ($s = 5; $s >= 1; $s--) {
                $this->c->polygon(array_map(fn (array $p) => [$p[0] + ($p[0] < $left + $w / 2 ? -$s * 2 : $s * 2), $p[1] + $s * 2.4], $tag), '#000000', 0.035);
            }
            $this->c->polygon($tag, '#FFFEFB');
            $hole = [$left + $w / 2, $y + $cut * 0.55];
            $this->c->line($hole[0] - 2, 0, $hole[0], $hole[1], 2.5, $this->look->accent);
            $this->c->line($hole[0] + 6, 0, $hole[0] + 1, $hole[1], 2.5, $this->look->accent);
            $this->c->circle($hole[0], $hole[1], 10, $this->look->accent);
            $this->c->circle($hole[0], $hole[1], 5, $this->look->paper);
            $this->pic($i, $x + 16, $y + $cut + 10, $w - 32, $h - $cut - 26);
        }
        $items = [
            $wide ? $this->caps($this->who()) : null,
            $this->head($this->content->headline ?? $this->content->name, $this->by(80, 104, 60), 34, $wide ? 3 : 2),
            $this->body($this->content->subline, $this->by(25, 28, 20), 2, gap: 8),
            $this->price($this->by(40, 50, 32), gap: 12),
            $this->cta('line', gap: 12),
        ];
        $wide ? $this->panel($items, 664, 48, $this->w - 712, $this->h - 48)
            : $this->panel($items, $this->m, $this->by(590, 800, 0), $this->w - 2 * $this->m, $this->h - $this->by(44, 60, 0), 'center', 'center', 'middle', who: true);
    }

    /** A present seen from above: the ribbon divides the paper into pictures and a card. */
    protected function giftBox(): void
    {
        $wide = $this->wide();
        [$rx, $ry, $band] = [$this->by(400, 380, 470), $this->by(310, 480, 150), $this->by(56, 62, 44)];
        $this->pic(0, $rx + $band, 0, $this->w - $rx - $band, $ry);
        $this->pic(1, 0, 0, $rx, $ry);
        $this->pic(2, 0, $ry + $band, $rx, $this->h - $ry - $band);
        foreach ([[$rx, 0, $band, $this->h], [0, $ry, $this->w, $band]] as [$x, $y, $w, $h]) {
            $this->rect($x, $y, $w, $h, $this->look->accent);
            $fine = self::mix($this->look->accent, '#FFFFFF', 0.6);
            $w < $h ? array_map(fn (float $at) => $this->rect($x + $at, $y, 2, $h, $fine), [8, $w - 10]) : array_map(fn (float $at) => $this->rect($x, $y + $at, $w, 2, $fine), [8, $h - 10]);
        }
        // The flat knot where the ribbons cross.
        $this->sheet($rx - 10, $ry - 10, $band + 20, $band + 20, $this->look->accent, 45);
        $x = $rx + $band + $this->by(44, 48, 40);
        $this->panel([
            $this->caps($this->who()),
            $this->head($this->content->headline ?? $this->content->name, $this->by(92, 112, 62), 36, 3, color: $this->accent, leading: 1.06, gap: 12),
            $this->body($this->content->subline, $this->by(25, 28, 19), 3, gap: 10),
            $this->price($this->by(46, 54, 32), $this->ink, gap: 16),
            $this->cta('line', gap: 14),
        ], $x, $ry + $band + $this->by(32, 48, 20), $this->w - $x - $this->by(52, 56, 48), $this->h - $this->by(48, 60, 30), $wide ? 'row' : 'column');
    }

    /** Round cake boards, seen from above and larger than the page. */
    protected function dessertTable(): void
    {
        $wide = $this->wide();
        [$d, $x, $y] = [$this->by(700, 800, 620), $this->by(460, 400, 640), $this->by(-70, -60, -60)];
        foreach ([[26, $this->look->soft], [0, null]] as [$ring, $color]) {
            $color === null ? $this->pic(0, $x, $y, $d, $d, 'circle') : $this->c->circle($this->at($x, $d) + $d / 2, $y + $d / 2, $d / 2 + $ring, $color);
        }
        [$s, $sx, $sy] = [$this->by(300, 400, 220), $this->by(700, 620, 940), $this->by(540, 690, 390)];
        $this->c->circle($this->at($sx, $s) + $s / 2, $sy + $s / 2, $s / 2 + 16, $this->look->paper);
        $this->pic(1, $sx, $sy, $s, $s, 'circle');
        $items = [
            $this->caps($this->who()),
            $this->head($this->content->headline ?? $this->content->name, $this->by(88, 112, 64), 36, 5, leading: 1.0),
            $this->body($this->content->subline, $this->by(26, 30, 21), 4),
            $this->price($this->by(50, 60, 36)),
            $this->cta('bar'),
        ];
        if ($wide) {
            $this->panel($items, 48, 48, 540, $this->h - 48);

            return;
        }
        $end = $this->foot($this->m, $this->h - $this->m, $this->w - 2 * $this->m, rule: false);
        $top = $this->by($this->m, 800, 0);
        $this->stack($items, $this->m, $top, $this->by(370, 520, 0), $end - $top - 30);
    }

    /** A bottle label: two fine lines, wide capitals, nothing else. */
    protected function luxePackage(): void
    {
        $wide = $this->wide();
        $this->pic(0, 0, 0, $this->w, $this->h);
        $this->c->rect(0, 0, $this->w, $this->h, $this->dark(), 0.5);
        [$w, $top] = [$this->by(680, 760, 820), $this->by(48, 72, 14)];
        $x = ($this->w - $w) / 2;
        $h = $this->h - 2 * $top;
        $this->c->rect($x, $top, $w, $h, $this->look->paper);
        $this->c->frame($x + 14, $top + 14, $w - 28, $h - 28, 2.5, $this->accent);
        $this->c->frame($x + 24, $top + 24, $w - 48, $h - 48, 1, $this->accent);
        $this->panel([
            $this->caps($this->who(), $this->accent, tracking: 5),
            $this->head($this->content->headline ?? $this->content->name, $this->by(74, 92, 46), 32, 3, caps: true, leading: 1.08),
            $this->rule(90, 1.5),
            $this->body($this->content->subline, $this->by(25, 28, 19), 2),
            $this->items('plain', $this->by(25, 29, 19)),
            $this->price($this->by(50, 62, 34)),
            $this->cta('line', gap: 16),
        ], $x + 58, $top + $this->by(56, 76, 36), $w - 116, $this->h - $top - $this->by(50, 60, 34), 'center', 'center', 'middle');
    }

    /** An invitation suite laid out on the table: the card, a photo and the enclosure. */
    protected function weddingSuite(): void
    {
        $wide = $this->wide();
        $card = '#FBF7F0';
        $extras = $this->content->details !== [] || $this->content->price !== null;
        [$w, $h] = [$this->by(540, 560, 420), $this->by(740, 920, 540)];
        [$x, $y] = [$this->m - 4, $this->by(60, 72, 45)];
        $px = $x + $w - 50;
        $this->printed(0, $px + $this->by(90, 90, 70), $this->by(56, 76, 44), $this->by(370, 360, 300), $extras ? $this->by(420, 500, 300) : $this->by(640, 800, 470), -4);
        $this->sheet($x, $y, $w, $h, $card);
        $this->on($card);
        $this->frame($x + 18, $y + 18, $w - 36, $h - 36, 1.5, $this->accent);
        $this->stack([
            $this->caps($this->who(), $this->accent),
            $this->head($this->content->headline ?? $this->content->name, $this->by(112, 124, 78), 44, 4, leading: 1.08, color: $this->ink, gap: 26),
            $this->rule(64, 1.5),
            $this->body($this->content->subline, $this->by(28, 31, 21), 4, font: CardFont::Editorial, leading: 1.25),
            $this->cta('line', gap: 24),
        ], $x + 54, $y + 54, $w - 108, $h - 108, 'center', 'middle');
        if ($extras) {
            [$ex, $ey] = [$this->by(560, 570, 420), $this->by(450, 560, 300)];
            [$ew, $eh] = [$this->by(460, 450, 350), $this->by(360, 440, 300)];
            $this->sheet($ex, $ey, $ew, $eh, $card);
            $this->stack([$this->items('plain', $this->by(25, 28, 19), font: CardFont::Editorial), $this->price($this->by(42, 48, 30))], $ex + 36, $ey + 30, $ew - 72, $eh - 60, 'center', 'middle');
        }
        $this->on($this->look->paper);
        $wide ? $this->foot(820, $this->h - 48, 332, 'column', false)
            : $this->foot($this->m, $this->h - $this->by(44, 56, 0), $this->w - 2 * $this->m, rule: false);
    }
}
