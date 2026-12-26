<?php

namespace App\Support\Promo;

use App\Support\ShareCards\CardCanvas;
use App\Support\ShareCards\CardFont;

/**
 * Premium layouts led by pictures. Text is set in stacks of rows: a missing text takes its gap with it, and a
 * long one shrinks the whole stack until it fits its space.
 */
final class PremiumGalleryPainter extends PromoPainter
{
    private const MARGIN = 48;

    /** Magazine cover: the business name is the masthead. Dark papers bleed the photo, light ones frame it. */
    protected function editorialCover(): void
    {
        $l = $this->look;
        $t = $this->content;
        $m = self::MARGIN;
        $this->artwork();
        $bare = $t->headline === null && $t->subline === null && $t->details === [];
        $small = $this->small($l->accent, $this->dark() ? $this->veiled() : $l->paper);
        $masthead = [
            $this->row($this->about(), CardFont::SansBold, 21, 17, $l->ink, tracking: 3),
            $this->row($t->name, $l->font, 176, 44, $l->ink, lines: $this->c->measure($t->name, 78, $l->font) > $this->w - $m * 2 ? 2 : 1, gap: 8, leading: 1.02),
        ];
        $lines = fn (string $detail, float $gap) => $this->row($detail, CardFont::SansSemibold, 25, 18, $l->ink, lines: 2, gap: $gap, leading: 1.2);
        $story = fn (float $size) => [
            $this->row($t->headline, $l->font === CardFont::Fashion ? CardFont::SerifItalic : $l->font, $size, 32, $l->ink, lines: 4, leading: 1.08),
            $this->row($t->subline, CardFont::Sans, 30, 21, $l->ink, lines: 4, gap: 30, leading: 1.32, rule: $l->accent),
        ];

        if ($this->dark()) {
            $this->fill(0, CardCanvas::shape('rect', 0, 0, $this->w, $this->h), $bare);
            $top = $this->stack($masthead, $this->w - $m * 2, $this->wide() ? 170 : 270);
            $this->shade(0, $m + $top['height'], 0.8, 0.66);
            $this->shade($m + $top['height'], $m + $top['height'] + 130, 0.66, 0);
            if ($this->wide()) {
                $y = $m + $top['height'] + 26;
                if (! $bare) {
                    $this->c->gradient(0, 0, 640, $this->h, $l->paper, $l->paper, true, 0.88, 0.8);
                    $this->c->gradient(640, 0, 300, $this->h, $l->paper, $l->paper, true, 0.8, 0);
                }
                $foot = $this->footer($m, $this->h - 40, 560, 150, $l->ink, $l->ink, name: false, qrLeft: true);
                $rows = [...$story(62), $this->row($t->details === [] ? null : implode('  /  ', $t->details), CardFont::SansSemibold, 23, 19, $small, lines: 2, gap: 12)];
                $stack = $this->stack($rows, 560, $foot - $y - 20);
                $this->place($stack, $m, $y + ($foot - 20 - $y - $stack['height']) / 2);
                $this->sticker($t->cta, $this->w - 150, $this->h - 146, 102);
            } else {
                $foot = $this->footer($m, $this->h - 44, $this->w - $m * 2, 150, $l->ink, $l->ink, name: false);
                $space = $foot - 40 - ($m + $top['height'] + 250);
                $right = $this->stack(array_map(fn (int $i) => $lines($t->details[$i], $i === 0 ? 0 : 16), array_keys($t->details)), 300, $space);
                $left = $this->stack($story($this->tall() ? 86 : 74), $t->details === [] ? 800 : 610, $space);
                $block = max($left['height'], $right['height']);
                $y = $foot - 40 - $block;
                $fade = $block > 0 ? $y - 30 : $foot - 30;
                $this->shade($fade - 170, $fade, 0, 0.66);
                $this->shade($fade, $this->h, 0.66, 0.9);
                $this->place($left, $m, $foot - 40 - $left['height']);
                if ($right['height'] > 0) {
                    $this->c->rect($this->w - $m - 324, $foot - 40 - $right['height'], 2, $right['height'] - 4, $l->accent);
                    $this->place($right, $this->w - $m - 300, $foot - 40 - $right['height']);
                }
                $this->c->rect($m, $foot - 22, $this->w - $m * 2, 1.5, $l->ink, 0.55);
                $this->footer($m, $this->h - 44, $this->w - $m * 2, 150, $l->ink, $l->ink, name: false);
                $this->sticker($t->cta, $this->w - 158, $m + $top['height'] + 126, 104);
            }
            $this->place($top, $this->w / 2, $m - 4, 'center');

            return;
        }

        if ($this->wide()) {
            $this->fill(0, CardCanvas::shape('rect', 600, 0, 600, $this->h));
            $foot = $this->footer($m, $this->h - 40, 510, 150, $l->ink, $l->muted, name: false, qrLeft: true);
            $rows = [...$masthead, ...$story(50), $this->row($t->details === [] ? null : implode('  /  ', $t->details), CardFont::SansSemibold, 22, 18, $small, lines: 2, gap: 12)];
            $rows[1] = [...$rows[1], 'max' => 104, 'lines' => 3];
            $rows[2]['gap'] = 24;
            $stack = $this->stack($rows, 510, $foot - 40 - 26);
            $this->place($stack, $m, 40 + max(0, ($foot - 66 - $stack['height']) / 2));
            $this->c->frame(624, 24, 552, $this->h - 48, 1.5, '#FFFFFF');
            $this->sticker($t->cta, 1060, 490, 98);

            return;
        }
        $top = $this->stack($masthead, $this->w - $m * 2, 260);
        $photoTop = 40 + $top['height'] + 18;
        $foot = $this->footer($m, $this->h - 40, $this->w - $m * 2, 150, $l->ink, $l->muted, name: false);
        $this->fill(0, CardCanvas::shape('rect', $m, $photoTop, $this->w - $m * 2, $foot - 30 - $photoTop), $bare);
        $this->place($top, $this->w / 2, 40, 'center');
        $rows = $story($this->tall() ? 84 : 66);
        foreach ($t->details as $i => $detail) {
            $rows[] = $lines($detail, $i === 0 ? 20 : 6);
        }
        $card = $this->stack($rows, 520, ($foot - $photoTop) * 0.64);
        if ($card['height'] > 0) {
            // A corner cut out of the photo, so the cover lines sit on paper.
            $y = $foot - 30 - $card['height'] - 34;
            $this->c->rect($m - 1, $y, 580, $foot - 29 - $y, $l->paper);
            $this->c->rect($m, $y + 1, 548, 3, $l->accent);
            $this->place($card, $m, $y + 32);
        }
        $this->sticker($t->cta, $this->w - 168, $photoTop + 122, 104);
    }

    /** Wedding story spread: one photo off the edge, two laid over it. Dark papers turn the page around. */
    protected function storySpread(): void
    {
        $l = $this->look;
        $t = $this->content;
        $this->artwork();
        $flip = $this->dark();
        $x = fn (float $left, float $width) => $flip ? $this->w - $left - $width : $left;
        // [x, y, w, h] of the three photos, then the tone block, the title and the footer (with its bottom for y).
        [$photos, $tone, $title, $foot] = match (true) {
            $this->wide() => [[[0, 0, 520, 630], [424, 240, 226, 330], [540, 0, 660, 150]], [0, 0, 0, 0], [670, 170, 482], [670, 590, 482, 150]],
            $this->tall() => [[[0, 0, 706, 770], [612, 430, 420, 520], [738, 118, 294, 268]], [780, 0, 300, 640], [48, 806, 530], [48, 1306, 984, 170]],
            default => [[[0, 0, 660, 556], [604, 306, 428, 500], [756, 64, 276, 210]], [724, 0, 356, 560], [48, 580, 520], [48, 1036, 984, 170]],
        };
        $this->c->rect($x($tone[0], $tone[2]), $tone[1], $tone[2], $tone[3], $l->soft);
        foreach ([0, 2, 1] as $i) {
            [$px, $py, $pw, $ph] = $photos[$i];
            if ($i !== 0) {
                $this->c->rect($x($px, $pw) - 12, $py - ($py > 0 ? 12 : 0), $pw + 24, $ph + ($py > 0 ? 24 : 12), $l->paper);
            }
            $this->fill($i, CardCanvas::shape('rect', $x($px, $pw), $py, $pw, $ph));
        }
        $rows = [
            $this->row($this->wide() ? null : $this->about(), CardFont::SansBold, 21, 17, $this->small($l->accent, $l->paper), lines: 2, leading: 1.35, tracking: 3),
            $this->row($t->headline ?? $t->name, $l->font, $this->tall() ? 112 : ($this->wide() ? 82 : 92), 30, $l->ink, lines: 3, gap: 12, leading: 1.08),
            $this->row($t->subline, CardFont::Sans, 31, 22, $l->muted, lines: 4, gap: 20, leading: 1.32),
        ];
        [$bx, $by, $bw] = $title;
        $top = $this->footer($x($foot[0], $foot[2]), $foot[1], $foot[2], $foot[3], $l->ink, $l->muted, about: $this->wide());
        $space = ($this->wide() ? $top - 20 : $top - 40) - $by;
        $stack = $this->stack($rows, $bw, $space);
        $this->place($stack, $x($bx, $bw), $by + ($space - $stack['height']) / 2);
        if (! $this->wide()) {
            $this->c->rect(48, $top - 22, 984, 1.5, $l->accent);
        }
    }

    /** Cinema: a wide frame with viewfinder corners, and a strip of film running across it. */
    protected function filmStrip(): void
    {
        $l = $this->look;
        $t = $this->content;
        $this->artwork();
        $rows = fn (float $size) => [
            $this->row($this->about(), CardFont::SansBold, 21, 17, $this->small($l->accent, $this->wide() ? $this->veiled() : $l->paper), tracking: 4),
            $this->row($t->headline ?? $t->name, $l->font, $size, 34, $l->ink, lines: 3, gap: 14, leading: 1.1),
            $this->row($t->subline, CardFont::Sans, 31, 22, $this->wide() ? $l->ink : $l->muted, lines: 3, gap: 20, leading: 1.35),
            $this->row($t->cta, CardFont::SansBold, 28, 18, PromoLook::on($l->accent), gap: 28, fill: $l->accent),
        ];
        if ($this->wide()) {
            $this->fill(0, CardCanvas::shape('rect', 0, 50, $this->w, 530), false);
            $this->c->gradient(0, 50, 700, 530, $l->paper, $l->paper, true, 0.92, 0.8);
            $this->c->gradient(700, 50, 260, 530, $l->paper, $l->paper, true, 0.8, 0);
            $this->corners(24, 74, 1152, 482);
            $this->strip(1190, -60, 98, 760, 200);
            $top = $this->footer(76, 534, 620, 140, $l->ink, $l->ink, about: false, qrLeft: true);
            $stack = $this->stack($rows(72), 620, $top - 24 - 96);
            $this->place($stack, 76, 96 + ($top - 24 - 96 - $stack['height']) / 2);

            return;
        }
        $hero = $this->tall() ? 590 : 400;
        $strip = $this->tall() ? 262 : 206;
        $this->fill(0, CardCanvas::shape('rect', 0, 48, $this->w, $hero), false);
        $this->corners(28, 76, $this->w - 56, $hero - 56);
        $this->strip(-40, 48 + $hero - $strip * 0.42, -4, $this->w + 100, $strip);
        $y = 48 + $hero + $strip * 0.62;
        $top = $this->footer(self::MARGIN, $this->h - 44, $this->w - 96, 160, $l->ink, $l->muted, about: false);
        $this->c->rect(self::MARGIN, $top - 22, $this->w - 96, 1.5, $l->muted, 0.6);
        $space = $top - 46 - $y;
        $stack = $this->stack($rows($this->tall() ? 98 : 78), $this->w - 96, $space);
        $this->place($stack, self::MARGIN, $y + ($space - $stack['height']) / 2);
    }

    /** Panorama of the place with a second view through an arch, drawn with stepped mouldings. */
    protected function grandVenue(): void
    {
        $l = $this->look;
        $t = $this->content;
        $m = self::MARGIN;
        $this->artwork();
        $rows = fn (float $size, bool $about) => [
            $this->row($about ? $this->about() : null, CardFont::SansBold, 21, 17, $this->small($l->accent, $l->paper), tracking: 4),
            $this->row($t->headline ?? $t->name, $l->font, $size, 34, $l->ink, lines: 3, gap: 12, leading: 1.12),
            $this->row($t->subline, CardFont::Sans, 31, 22, $l->muted, lines: 3, gap: 20, leading: 1.35),
            $this->row($t->cta, CardFont::SansBold, 28, 18, PromoLook::on($l->accent), gap: 28, fill: $l->accent),
        ];
        if ($this->wide()) {
            $this->fill(0, CardCanvas::shape('rect', 0, 0, $this->w, 190), false);
            $this->moulding(1, 72, 70, 300, 560);
            $top = $this->footer(440, 604, 712, 165, $l->ink, $l->muted, about: false);
            $stack = $this->stack($rows(68, true), 712, $top - 18 - 212);
            $this->place($stack, 440, 212 + ($top - 18 - 212 - $stack['height']) / 2);

            return;
        }
        [$pano, $archY, $archW, $archH] = $this->tall() ? [560, 250, 400, 560] : [400, 150, 320, 430];
        $this->fill(0, CardCanvas::shape('rect', 0, 0, $this->w, $pano), false);
        $cx = $this->w / 2;
        $this->moulding(1, $cx - $archW / 2, $archY, $archW, $archH);
        $side = $cx - $archW / 2 - 60 - $m;
        $bottom = $archY + $archH;
        foreach ([[$t->category, $m, 'left'], [$t->location, $this->w - $m, 'right']] as [$text, $x, $align]) {
            $label = $this->stack([$this->row($text, CardFont::SansBold, 21, 17, $this->small($l->accent, $l->paper), lines: 3, leading: 1.35, tracking: 3)], $side, 100);
            $this->place($label, $x, ($pano + $bottom - $label['height']) / 2, $align);
        }
        $top = $this->footer($m, $this->h - 44, $this->w - $m * 2, 160, $l->ink, $l->muted, about: false);
        $this->c->rect($m, $top - 22, $this->w - $m * 2, 1.5, $l->accent);
        $y = $bottom + 44;
        $space = $top - 46 - $y;
        $stack = $this->stack($rows($this->tall() ? 84 : 64, false), $this->w - 160, $space);
        $this->place($stack, $cx, $y + ($space - $stack['height']) / 2, 'center');
    }

    /** Two arched windows wrapped in drawn stems; dark papers flower. */
    protected function botanicalArch(): void
    {
        $l = $this->look;
        $t = $this->content;
        $m = self::MARGIN;
        $this->artwork();
        $leaf = $this->mix($l->accent, $l->paper, 0.12);
        $pale = $this->mix($l->accent, $l->paper, 0.6);
        // [x, y, w, h] of the arches, then the text column.
        [$big, $little, $text] = match (true) {
            $this->wide() => [[752, 44, 380, 586], [606, 300, 216, 330], [$m, 44, 520]],
            $this->tall() => [[366, 64, 600, 690], [112, 400, 330, 390], [$m, 826, 984]],
            default => [[568, 72, 420, 700], [446, 486, 250, 326], [$m, 72, 374]],
        };
        [$x, $y, $w, $h] = $big;
        $this->c->polygon(CardCanvas::shape('arch', $x - 14, $y - 14, $w + 28, $h + 14), $l->paper);
        $this->fill(0, CardCanvas::shape('arch', $x, $y, $w, $h));
        $this->branch($x + $w + 6, $y + $h, -86, $h * 0.72, -16, $pale, $w * 0.17);
        $this->branch($x + $w * 0.02, $y + $h * 0.62, -100, $h * 0.62, 64, $leaf, $w * 0.17);
        [$sx, $sy, $sw, $sh] = $little;
        $this->c->polygon(CardCanvas::shape('arch', $sx - 12, $sy - 12, $sw + 24, $sh + ($this->wide() ? 12 : 24)), $l->paper);
        $this->fill(1, CardCanvas::shape('arch', $sx, $sy, $sw, $sh));
        $this->branch($x + $w * 0.52, $y + $h + 8, -14, $w * 0.62, -58, $leaf, $w * 0.17);
        $this->branch($x + $w * 0.62, $y + $h + 4, -4, $w * 0.46, -30, $pale, $w * 0.13);
        if ($this->dark()) {
            $this->bloom($x + $w * 0.56, $y + $h - ($this->wide() ? 46 : 14), $w * 0.12, $l->ink);
            $this->bloom($x + $w * 0.74, $y + $h - ($this->wide() ? 24 : -6), $w * 0.085, $pale);
        }

        $rows = fn (float $size, int $lines) => [
            $this->row($this->about(), CardFont::SansBold, 21, 17, $this->small($l->accent, $l->paper), lines: 2, leading: 1.35, tracking: 3),
            $this->row($t->headline ?? $t->name, $l->font, $size, 36, $l->ink, lines: $lines, gap: 14, leading: 1.08),
            $this->row($t->subline, CardFont::Sans, 31, 22, $l->muted, lines: 5, gap: 20, leading: 1.35),
            $this->row($t->cta, CardFont::SansBold, 28, 18, PromoLook::on($l->accent), gap: 28, fill: $l->accent),
        ];
        [$tx, $ty, $tw] = $text;
        $top = $this->footer($m, $this->h - 44, $this->wide() ? 520 : 984, 160, $l->ink, $l->muted, about: false, qrLeft: $this->wide());
        $space = $top - 36 - $ty;
        $stack = $this->stack($rows($this->tall() ? 96 : ($this->wide() ? 74 : 84), $this->tall() ? 2 : 5), $tw, $space);
        $this->tall()
            ? $this->place($stack, $this->w / 2, $ty + ($space - $stack['height']) / 2, 'center')
            : $this->place($stack, $tx, $ty + ($space - $stack['height']) / 2);
    }

    /** Stylist's board: five pinned prints and paint chips picked from the photos themselves. */
    protected function moodBoard(): void
    {
        $l = $this->look;
        $t = $this->content;
        $m = self::MARGIN;
        $this->artwork();
        // [photo, x, y, w, h, tilt], back to front.
        $prints = match (true) {
            $this->wide() => [[1, 520, -30, 300, 270, 0], [2, 910, -30, 330, 300, 0], [3, 560, 330, 300, 330, 0], [4, 960, 330, 270, 250, 2], [0, 736, 130, 270, 360, -2]],
            $this->tall() => [[1, -30, -30, 440, 420, 0], [2, 700, -30, 420, 360, 0], [3, 660, 480, 372, 340, 2], [4, 60, 460, 330, 360, -2], [0, 306, 130, 440, 560, 0]],
            default => [[1, -30, -30, 400, 340, 0], [2, 730, -30, 390, 300, 0], [3, 680, 350, 352, 290, 2], [4, 60, 360, 300, 270, -2], [0, 316, 90, 420, 490, 0]],
        };
        $wash = $this->tall() ? 640 : 480;
        $this->wide() ? $this->c->rect(620, 0, 580, $this->h, $l->soft) : $this->c->rect(0, 0, $this->w, $wash, $l->soft);
        foreach ($prints as [$i, $x, $y, $w, $h, $tilt]) {
            $this->c->polygon($this->tilted($x - 4, $y + 2, $w + 18, $h + 20, $tilt), $l->ink, 0.14);
            $this->c->polygon($this->tilted($x - 12, $y - 12, $w + 24, $h + 24, $tilt), '#FFFFFF');
            $this->fill($i, $this->tilted($x, $y, $w, $h, $tilt));
        }
        [, $x, $y, $w] = $prints[4];
        $this->c->polygon($this->tilted($x + $w / 2 - 62, $y - 32, 124, 36, -4), $this->mix($l->accent, '#FFFFFF', 0.45), 0.86);

        $rows = fn (float $size, int $lines) => [
            $this->row($this->about(), CardFont::SansBold, 21, 17, $this->small($l->accent, $l->paper), lines: 2, leading: 1.35, tracking: 3),
            $this->row($t->headline ?? $t->name, $l->font, $size, 32, $l->ink, lines: $lines, gap: 12, leading: 1.06),
            $this->row($t->subline, CardFont::Sans, 29, 20, $l->muted, lines: 4, gap: 14, leading: 1.35),
        ];
        $chips = $this->palette();
        if ($this->wide()) {
            $top = $this->footer($m, $this->h - 40, 430, 190, $l->ink, $l->muted, about: false, qrLeft: true);
            foreach ($chips as $i => $chip) {
                $this->c->rect($m + $i * 62, 44, 62, 62, $chip);
            }
            $stack = $this->stack($rows(66, 4), 430, $top - 24 - 134);
            $this->place($stack, $m, 134 + ($top - 24 - 134 - $stack['height']) / 2);

            return;
        }
        [$left, $row, $y, $width] = $this->tall() ? [$m, 840, 974, 984] : [600, 648, 672, 500];
        foreach ($chips as $i => $chip) {
            $this->c->rect($left + $i * 88 - 4, $row - 4, 84, 116, $l->ink, 0.12);
            $this->c->rect($left + $i * 88 - 6, $row - 6, 84, 114, '#FFFFFF');
            $this->c->rect($left + $i * 88, $row, 72, 76, $chip);
        }
        $top = $this->footer($m, $this->h - 44, 984, $this->tall() ? 170 : 150, $l->ink, $l->muted, about: false);
        $space = $top - 24 - $y;
        $stack = $this->stack($rows($this->tall() ? 80 : 60, $this->tall() ? 2 : 3), $width, $space);
        $this->place($stack, $m, $y + ($space - $stack['height']) / 2);
    }

    /** Soft fashion page: an oval mirror, a round close-up over its edge and powder tones behind. */
    protected function beautyPortrait(): void
    {
        $l = $this->look;
        $t = $this->content;
        $m = self::MARGIN;
        $this->artwork();
        // Oval [cx, cy, rx, ry], round close-up [cx, cy, r], tone block [x, y, w, h].
        [$oval, $round, $block] = match (true) {
            $this->wide() => [[930, 315, 216, 270], [724, 456, 112], [880, 0, 320, 630]],
            $this->tall() => [[660, 404, 330, 372], [292, 636, 150], [660, 0, 420, 800]],
            default => [[752, 410, 262, 346], [566, 712, 128], [752, 0, 328, 800]],
        };
        $this->c->rect(...[...$block, $l->soft]);
        [$cx, $cy, $rx, $ry] = $oval;
        $this->c->polygon($this->ellipse($cx + 22, $cy - 14, $rx + 10, $ry + 10), $l->accent);
        $this->c->polygon($this->ellipse($cx + 22, $cy - 14, $rx + 7, $ry + 7), $this->mix($l->soft, $l->paper, 0.5));
        $this->fill(0, $this->ellipse($cx, $cy, $rx, $ry));
        [$ox, $oy, $r] = $round;
        $this->c->circle($ox, $oy, $r + 14, $l->paper);
        $this->c->circle($ox, $oy, $r + 7, $l->accent);
        $this->c->circle($ox, $oy, $r + 4.5, $l->paper);
        $this->fill(1, $this->ellipse($ox, $oy, $r - 2, $r - 2));

        $rows = fn (float $size, int $lines) => [
            $this->row($this->about(), CardFont::SansBold, 21, 17, $this->small($l->accent, $l->paper), lines: 2, leading: 1.35, tracking: 3),
            $this->row($t->headline ?? $t->name, $l->font, $size, 36, $l->ink, lines: $lines, gap: 14, leading: 1.0),
            $this->row($t->subline, CardFont::Sans, 31, 22, $l->muted, lines: 5, gap: 18, leading: 1.35),
            $this->row($t->cta, CardFont::SansBold, 28, 18, PromoLook::on($l->accent), gap: 28, fill: $l->accent),
        ];
        $top = $this->footer($m, $this->h - 44, $this->wide() ? 520 : 984, 160, $l->ink, $l->muted, about: false, qrLeft: $this->wide());
        [$y, $width, $size, $lines] = $this->tall() ? [832, 984, 104, 2] : ($this->wide() ? [44, 530, 88, 4] : [64, 360, 100, 5]);
        $space = ($this->tall() || $this->wide() ? $top - 30 : 800) - $y;
        $stack = $this->stack($rows($size, $lines), $width, $space);
        $this->place($stack, $m, $y + ($space - $stack['height']) / 2);
    }

    /** Season campaign: three photos hung like lanterns under a garland; dark papers sparkle. */
    protected function seasonCampaign(): void
    {
        $l = $this->look;
        $t = $this->content;
        $m = self::MARGIN;
        $this->artwork();
        // Lanterns as [photo, centre x, top, w, h].
        $lanterns = match (true) {
            $this->wide() => [[1, 688, 120, 150, 300], [2, 1088, 90, 150, 330], [0, 888, 150, 190, 420]],
            $this->tall() => [[1, 208, 180, 250, 420], [2, 872, 146, 250, 450], [0, 540, 214, 320, 560]],
            default => [[1, 218, 150, 220, 340], [2, 862, 120, 220, 370], [0, 540, 170, 290, 440]],
        };
        if ($this->dark()) {
            $stars = $this->wide()
                ? [[784, 150, 9], [992, 138, 13], [650, 488, 12], [1140, 500, 12], [1040, 548, 8], [744, 548, 8]]
                : array_map(fn (array $star) => [$star[0] * $this->w, $star[1] * $this->h, $star[2]], [[0.032, 0.36, 11], [0.34, 0.23, 9], [0.66, 0.2, 14], [0.965, 0.44, 11], [0.06, 0.58, 9], [0.72, 0.5, 8]]);
            foreach ($stars as [$x, $y, $r]) {
                $this->sparkle($x, $y, $r, $l->accent);
            }
        }
        foreach ($lanterns as [$i, $cx, $y, $w, $h]) {
            $this->c->rect($cx - 1, 0, 2, $y, $l->accent);
            $this->c->polygon(CardCanvas::shape('rounded', $cx - $w / 2 - 10, $y - 10, $w + 20, $h + 20, $w / 2 + 10), $l->accent);
            $this->c->polygon(CardCanvas::shape('rounded', $cx - $w / 2 - 7, $y - 7, $w + 14, $h + 14, $w / 2 + 7), $l->paper);
            $this->fill($i, CardCanvas::shape('rounded', $cx - $w / 2, $y, $w, $h, $w / 2));
            $this->c->rect($cx - 16, $y - 22, 32, 16, $l->accent);
        }
        $this->garland($this->wide() ? 640 : -20, $this->w + 20);

        $rows = fn (float $size, int $lines) => [
            $this->row($this->about(), CardFont::SansBold, 21, 17, $this->small($l->accent, $l->paper), lines: 2, leading: 1.35, tracking: 3),
            $this->row($t->headline ?? $t->name, $l->font, $size, 36, $l->ink, lines: $lines, gap: 12, leading: 1.04),
            $this->row($t->subline, CardFont::Sans, 31, 22, $l->muted, lines: 4, gap: 20, leading: 1.35),
            $this->row($t->cta, CardFont::SansBold, 28, 18, PromoLook::on($l->accent), gap: 28, fill: $l->accent),
        ];
        if ($this->wide()) {
            $top = $this->footer($m, $this->h - 40, 530, 160, $l->ink, $l->muted, about: false, qrLeft: true);
            $stack = $this->stack($rows(86, 4), 530, $top - 28 - 44);
            $this->place($stack, $m, 44 + ($top - 72 - $stack['height']) / 2);

            return;
        }
        $top = $this->footer($m, $this->h - 44, 984, 160, $l->ink, $l->muted, about: false);
        $y = $this->tall() ? 822 : 640;
        $space = $top - 30 - $y;
        $stack = $this->stack($rows($this->tall() ? 112 : 88, 2), 900, $space);
        $this->place($stack, $this->w / 2, $y + ($space - $stack['height']) / 2, 'center');
    }

    // Text ---------------------------------------------------------------------------------------------------------

    /**
     * One row of a stack. `tracking` sets letter-spaced capitals, `rule` a short line above the row and `fill` a
     * button in that colour.
     *
     * @return array<string, mixed>
     */
    private function row(?string $text, CardFont $font, float $max, float $min, string $color, int $lines = 1, float $gap = 0, float $leading = 1.2, float $tracking = 0, ?string $rule = null, ?string $fill = null): array
    {
        $font = self::readableFace($font, (string) $text);
        if ($font === CardFont::Script) {
            $max *= 1.2; // its small letters are much lower than its capitals
        }

        return compact('text', 'font', 'max', 'min', 'color', 'lines', 'gap', 'leading', 'tracking', 'rule', 'fill');
    }

    /**
     * Sizes rows into a box: all shrink together, then long ones lose lines, then the last ones go (never the name).
     *
     * @param  list<array<string, mixed>>  $rows
     * @return array{rows: list<array<string, mixed>>, height: float}
     */
    private function stack(array $rows, float $width, float $height): array
    {
        $rows = array_values(array_filter($rows, fn (array $row) => $row['text'] !== null));
        $scale = 1.0;
        while (true) {
            $total = 0;
            foreach ($rows as $i => &$row) {
                $size = max($row['min'], $row['max'] * (str_starts_with($row['font']->name, 'Sans') ? self::ease($scale) : $scale));
                $text = $row['tracking'] > 0 ? mb_strtoupper($row['text']) : $row['text'];
                // Room for the letter spacing, taken off before wrapping.
                $room = $row['tracking'] > 0 ? $width / (1 + $row['tracking'] / ($size * 0.6)) : $width - ($row['fill'] === null ? 0 : 28);
                $room *= $row['font'] === CardFont::Script ? 0.97 : 1; // loops reach past both ends of a line
                $row['fit'] = $this->c->fit($text, $room, $row['tracking'] > 0 ? 1 : $row['lines'], $size, $row['min'], $row['font']);
                if ($row['tracking'] > 0 && $row['lines'] > 1 && str_ends_with($row['fit']['lines'][0], '…')) {
                    $row['fit'] = $this->c->fit($text, $room, $row['lines'], $size, $row['min'], $row['font']);
                }
                $row['pad'] = min(56, $width - $this->c->measure($row['fit']['lines'][0], $row['fit']['size'], $row['font']));
                $row['space'] = $i === 0 ? 0 : $row['gap'] * max(0.6, $scale);
                $row['box'] = $row['fill'] === null ? (count($row['fit']['lines']) * $row['leading'] + ($row['font'] === CardFont::Script ? 0.24 : 0)) * $row['fit']['size'] : $row['fit']['size'] * 2.1;
                $total += $row['space'] + $row['box'];
            }
            unset($row);
            if ($total <= $height || $rows === []) {
                return ['rows' => array_map(fn (array $row) => $this->balanced($row, $width), $rows), 'height' => $total];
            }
            if ($scale > 0.3) {
                $scale -= 0.06;

                continue;
            }
            $counts = array_map(fn (array $row) => count($row['fit']['lines']), $rows);
            $longest = array_keys($counts, max($counts))[count(array_keys($counts, max($counts))) - 1];
            if ($counts[$longest] > 1) {
                $rows[$longest]['lines'] = $counts[$longest] - 1;

                continue;
            }
            $spare = array_filter(array_keys($rows), fn (int $i) => $rows[$i]['text'] !== $this->content->name);
            if ($spare === []) {
                return ['rows' => $rows, 'height' => $total];
            }
            array_splice($rows, max($spare), 1);
        }
    }

    /** Evens out the lines of a headline, so no single word is left on the last one. */
    private function balanced(array $row, float $width): array
    {
        ['lines' => $lines, 'size' => $size] = $row['fit'];
        if (count($lines) < 2 || $row['tracking'] > 0 || str_ends_with(end($lines), '…')) {
            return $row;
        }
        for ($room = $width * 0.96; $room > $width * 0.5; $room -= $width * 0.04) {
            $fit = $this->c->fit($row['text'], $room, count($lines), $size, $size, $row['font']);
            if (array_filter($fit['lines'], fn (string $line) => str_ends_with($line, '…')) !== []) {
                break;
            }
            $row['fit'] = $fit;
        }

        return $row;
    }

    /**
     * Draws a stack from its top; `$x` is the left edge, centre or right edge by alignment.
     *
     * @param  array{rows: list<array<string, mixed>>, height: float}  $stack
     */
    private function place(array $stack, float $x, float $y, string $align = 'left'): void
    {
        $from = fn (float $width) => $x - ['left' => 0, 'center' => $width / 2, 'right' => $width][$align];
        foreach ($stack['rows'] as $i => $row) {
            if ($row['rule'] !== null && $i > 0) {
                $this->c->rect($from(72), $y + $row['space'] / 2, 72, 3, $row['rule']);
            }
            $y += $row['space'];
            ['lines' => $lines, 'size' => $size] = $row['fit'];
            if ($row['credit'] ?? false) {
                $this->credit($x, $y, $size, $row['color'], $align);
            } elseif ($row['fill'] !== null) {
                $width = $this->c->measure($lines[0], $size, $row['font']) + $row['pad'];
                $this->c->rect($from($width), $y, $width, $size * 2.1, $row['fill']);
                $this->c->text($lines[0], $from($width) + $row['pad'] / 2, $y + $size * 0.56, $size, $row['font'], $row['color']);
            } else {
                foreach ($lines as $n => $line) {
                    $line = (string) preg_replace('/\s+·$/u', '', $line);
                    $this->c->text($line, $x + $this->nudge($line, $size, $row['font'], $align), $y + $n * $size * $row['leading'], $size, $row['font'], $row['color'], (float) $row['tracking'], $align);
                }
            }
            $y += $row['box'];
        }
    }

    /**
     * Logo, name, trade, place, contacts and QR code on one base line. In a narrow column the name and logo go above
     * the rest, so long names and addresses stay whole. Without a headline the name stands in its place. Returns the top of the block.
     */
    private function footer(float $x, float $bottom, float $width, float $height, string $ink, string $muted, bool $about = true, bool $name = true, bool $qrLeft = false): float
    {
        $gap = 22;
        $qr = $this->content->url === null ? 0 : $this->c->qrSize($this->content->url);
        $narrow = $width < 700;
        // On a cover the masthead already names the business, and a narrow one has no room for the logo too.
        $logo = $this->content->logo === null || ($narrow && ! $name) ? 0 : ($narrow ? 60 : 84);
        $font = $this->look->font === CardFont::Script ? CardFont::Roman : $this->look->font;
        $title = $this->row($name && $this->content->headline !== null ? $this->content->name : null, $font, $narrow ? 34 : 40, 22, $ink, lines: 2, leading: 1.14);
        // A cut-off address helps nobody, so a contact that cannot fit whole is left out.
        $room = $width - ($qr > 0 ? $qr + $gap : 0) - ($narrow || $logo === 0 ? 0 : $logo + $gap);
        $contacts = array_filter($this->content->contacts, fn (string $contact) => $this->c->measure($contact, 17, CardFont::Sans) <= $room);
        $rows = [
            $this->row($about ? $this->about() : null, CardFont::SansSemibold, 22, 18, $ink, lines: 2, gap: 4),
            ...array_map(fn (string $contact) => $this->row($contact, CardFont::Sans, 23, 17, $muted, gap: 4, leading: 1.22), $contacts),
            ['credit' => true] + $this->row('foreventsPh', CardFont::SansSemibold, 19, 17, $muted, gap: 6),
        ];
        $beside = fn (float $size) => $size > 0 ? $size + $gap : 0;
        if ($narrow) {
            $stack = $this->stack($rows, $width - $beside($qr), max($qr, $height - 40));
            $head = $this->stack([$title], $width - $beside($logo), 76);
            $block = max($qr, $stack['height']);
            $headBlock = max($logo, $head['height']);
            $top = $bottom - $block - ($headBlock > 0 ? $headBlock + 12 : 0);
            if ($logo > 0) {
                $this->logo($x, $top + ($headBlock - $logo) / 2, $logo, $this->look->accent);
            }
            $this->place($head, $x + $beside($logo), $top + ($headBlock - $head['height']) / 2);
        } else {
            $stack = $this->stack([$title, ...$rows], $width - $beside($qr) - $beside($logo), $height + ($this->tall() ? 20 : 0));
            $block = max($qr, $logo, $stack['height']);
            $top = $bottom - $block;
        }
        if ($qr > 0) {
            $this->qr($qrLeft ? $x : $x + $width - $qr, $bottom - $block + ($block - $qr) / 2);
        }
        $left = $x + ($qrLeft ? $beside($qr) : 0);
        if (! $narrow) {
            $this->logo($left, $top + ($block - $logo) / 2, $logo, $this->look->accent);
            $left += $beside($logo);
        }
        $this->place($stack, $left, $bottom - $block + ($block - $stack['height']) / 2);

        return $top;
    }

    /** Trade and place on one line. */
    private function about(): ?string
    {
        return implode('  ·  ', array_filter([$this->content->category, $this->content->location])) ?: null;
    }

    /** Round cover sticker for the call to action. */
    private function sticker(?string $text, float $cx, float $cy, float $radius): void
    {
        if ($text === null) {
            return;
        }
        $on = PromoLook::on($this->look->accent);
        $this->c->circle($cx, $cy, $radius, $this->look->accent);
        $this->c->circle($cx, $cy, $radius - 7, $on);
        $this->c->circle($cx, $cy, $radius - 8.5, $this->look->accent);
        $stack = $this->stack([$this->row($text, CardFont::SansBold, 31, 18, $on, lines: 4, leading: 1.14)], $radius * 1.45, $radius * 1.3);
        $this->place($stack, $cx, $cy - $stack['height'] / 2, 'center');
    }

    // Colour -------------------------------------------------------------------------------------------------------

    private function dark(): bool
    {
        return PromoLook::on($this->look->paper) === '#FFFFFF';
    }

    /** The colour for small type when it reads on the background, else black or white. */
    private function small(string $color, string $background): string
    {
        return PromoLook::contrast($color, $background) >= 4.5 ? $color : PromoLook::on($background);
    }

    /** The paper as it looks laid over the worst photo, for type on a shaded picture. */
    private function veiled(): string
    {
        return $this->mix($this->look->paper, $this->dark() ? '#FFFFFF' : '#000000', 0.2);
    }

    private function mix(string $a, string $b, float $share): string
    {
        [$x, $y] = [sscanf($a, '#%02x%02x%02x'), sscanf($b, '#%02x%02x%02x')];

        return sprintf('#%02X%02X%02X', ...array_map(fn (int $i) => (int) round($x[$i] + ($y[$i] - $x[$i]) * $share), [0, 1, 2]));
    }

    /** Paper laid over a photo, so type reads on any picture. */
    private function shade(float $from, float $to, float $a, float $b): void
    {
        $this->c->gradient(0, $from, $this->w, $to - $from, $this->look->paper, $this->look->paper, false, $a, $b);
    }

    /**
     * The strongest colour of each photo; the template's own colours fill the rest.
     *
     * @return list<string> five colours
     */
    private function palette(): array
    {
        $colors = [];
        foreach ($this->content->photos as $photo) {
            $tiny = imagecreatetruecolor(8, 8);
            imagecopyresampled($tiny, $photo, 0, 0, 0, 0, 8, 8, imagesx($photo), imagesy($photo));
            $best = [-1, ''];
            for ($i = 0; $i < 64; $i++) {
                $rgb = imagecolorsforindex($tiny, imagecolorat($tiny, $i % 8, intdiv($i, 8)));
                $strength = max($rgb['red'], $rgb['green'], $rgb['blue']) - min($rgb['red'], $rgb['green'], $rgb['blue']);
                if ($strength > $best[0]) {
                    $best = [$strength, sprintf('#%02X%02X%02X', $rgb['red'], $rgb['green'], $rgb['blue'])];
                }
            }
            // Two photos in the same tone give one chip.
            if (! array_filter($colors, fn (string $color) => $this->distance($color, $best[1]) < 60)) {
                $colors[] = $best[1];
            }
        }

        return array_slice([...$colors, $this->look->accent, $this->look->soft, $this->look->muted, $this->mix($this->look->accent, $this->look->soft, 0.5), $this->look->ink], 0, 5);
    }

    private function distance(string $a, string $b): float
    {
        return array_sum(array_map(fn (int $x, int $y) => abs($x - $y), sscanf($a, '#%02x%02x%02x'), sscanf($b, '#%02x%02x%02x')));
    }

    // Pictures and ornament ----------------------------------------------------------------------------------------

    /**
     * Photo cropped into any outline. Without one, one place shows the initial and the others a plain tone,
     * so a design never repeats the same letter; pass false where type or another picture would cover it.
     *
     * @param  list<array{float, float}>  $points
     */
    private function fill(int $index, array $points, ?bool $initial = null): void
    {
        [$xs, $ys] = [array_column($points, 0), array_column($points, 1)];
        [$x, $y] = [min($xs), min($ys)];
        [$w, $h] = [max($xs) - $x, max($ys) - $y];
        if ($this->hasPhoto($index)) {
            // One pixel larger, or the white behind the photo shows along the edge.
            $this->c->photo($this->content->photos[$index], $points, $x - 1, $y - 1, $w + 2, $h + 2);

            return;
        }
        $tone = $this->mix($this->look->soft, $this->look->accent, 0.1 + 0.1 * $index);
        $this->c->polygon($points, $tone);
        if ($initial ?? $index === 0) {
            $size = min($w, $h) * 0.42;
            $this->c->text(mb_strtoupper(mb_substr($this->content->name, 0, 1)), $x + $w / 2, $y + $h / 2 - $size * 0.52, $size, CardFont::Serif, $this->mix($tone, $this->look->accent, 0.45), align: 'center');
        }
    }

    /** @return list<array{float, float}> a box turned around its centre */
    private function tilted(float $x, float $y, float $w, float $h, float $degrees): array
    {
        [$cx, $cy, $cos, $sin] = [$x + $w / 2, $y + $h / 2, cos(deg2rad($degrees)), sin(deg2rad($degrees))];

        return array_map(fn (array $p) => [$cx + $p[0] * $w / 2 * $cos - $p[1] * $h / 2 * $sin, $cy + $p[0] * $w / 2 * $sin + $p[1] * $h / 2 * $cos], [[-1, -1], [1, -1], [1, 1], [-1, 1]]);
    }

    /** @return list<array{float, float}> */
    private function ellipse(float $cx, float $cy, float $rx, float $ry): array
    {
        return array_map(fn (int $d) => [$cx + cos(deg2rad($d)) * $rx, $cy + sin(deg2rad($d)) * $ry], range(0, 357, 3));
    }

    /** Arched photo inside two stepped lines. */
    private function moulding(int $index, float $x, float $y, float $w, float $h): void
    {
        foreach ([[30, $this->look->paper], [20, $this->look->accent], [17.5, $this->look->paper], [10, $this->look->accent], [7.5, $this->look->paper]] as [$out, $color]) {
            $this->c->polygon(CardCanvas::shape('arch', $x - $out, $y - $out, $w + $out * 2, $h + $out * 2), $color);
        }
        $this->fill($index, CardCanvas::shape('arch', $x, $y, $w, $h), true);
    }

    /** Viewfinder corners. */
    private function corners(float $x, float $y, float $w, float $h): void
    {
        foreach ([[$x, $y, 1, 1], [$x + $w, $y, -1, 1], [$x, $y + $h, 1, -1], [$x + $w, $y + $h, -1, -1]] as [$cx, $cy, $dx, $dy]) {
            $this->c->rect(min($cx, $cx + 44 * $dx), $cy - 1.5, 44, 3, '#FFFFFF', 0.85);
            $this->c->rect($cx - 1.5, min($cy, $cy + 44 * $dy), 3, 44, '#FFFFFF', 0.85);
        }
    }

    /** Film with sprocket holes along a slanted line: the second and third photo, then the countdown leader with a play mark. */
    private function strip(float $x, float $y, float $degrees, float $length, float $width): void
    {
        [$cos, $sin] = [cos(deg2rad($degrees)), sin(deg2rad($degrees))];
        $quad = fn (float $u, float $v, float $w, float $h) => array_map(fn (array $p) => [$x + $p[0] * $cos - $p[1] * $sin, $y + $p[0] * $sin + $p[1] * $cos],
            [[$u, $v], [$u + $w, $v], [$u + $w, $v + $h], [$u, $v + $h]]);
        $film = $this->mix($this->look->paper, '#000000', 0.55);
        $this->c->polygon($quad(-20, -6, $length + 40, $width + 12), '#000000', 0.35);
        $this->c->polygon($quad(0, 0, $length, $width), $film);
        $edge = $width * 0.13;
        for ($u = 10; $u < $length; $u += $edge * 1.5) {
            foreach ([$edge * 0.27, $width - $edge * 0.77] as $v) {
                $this->c->polygon($quad($u, $v, $edge * 0.72, $edge * 0.5), $this->look->ink, 0.8);
            }
        }
        $gap = 12;
        $frame = ($length - 2 * $gap) / 3;
        foreach ([1, 2] as $i => $photo) {
            $this->fill($photo, $quad($i * 2 * ($frame + $gap), $edge, $frame, $width - $edge * 2));
        }
        $leader = $quad($frame + $gap, $edge, $frame, $width - $edge * 2);
        $tone = $this->mix($this->look->ink, $this->look->paper, 0.1);
        $line = $this->mix($tone, $this->look->paper, 0.4);
        $this->c->polygon($leader, $tone);
        $this->c->polygon($quad($frame + $gap, $width / 2 - 1, $frame, 2), $line);
        $this->c->polygon($quad($frame * 1.5 + $gap - 1, $edge, 2, $width - $edge * 2), $line);
        [$cx, $cy] = [array_sum(array_column($leader, 0)) / 4, array_sum(array_column($leader, 1)) / 4];
        $r = $width * 0.28;
        foreach ([[$r, $line], [$r - 2.5, $tone], [$r - 9, $line], [$r - 11, $tone], [$r * 0.62, $this->look->accent]] as [$radius, $color]) {
            $this->c->circle($cx, $cy, $radius, $color);
        }
        $this->c->polygon([[$cx - $r * 0.18, $cy - $r * 0.3], [$cx + $r * 0.34, $cy], [$cx - $r * 0.18, $cy + $r * 0.3]], PromoLook::on($this->look->accent));
    }

    /** One leaf from its stem end, with a vein. */
    private function leaf(float $x, float $y, float $length, float $degrees, string $color): void
    {
        [$cos, $sin] = [cos(deg2rad($degrees)), sin(deg2rad($degrees))];
        $at = fn (float $u, float $v) => [$x + $u * $length * $cos - $v * $length * $sin, $y + $u * $length * $sin + $v * $length * $cos];
        $side = fn (float $t) => 0.19 * sin(M_PI * $t ** 0.8);
        $steps = range(0, 1, 0.1);
        $this->c->polygon([...array_map(fn (float $t) => $at($t, $side($t)), $steps), ...array_map(fn (float $t) => $at($t, -$side($t)), array_reverse($steps))], $color);
        $this->c->polygon([$at(0, 0.012), $at(0.86, 0), $at(0, -0.012)], $this->look->paper, 0.5);
    }

    /** A stem that bends as it grows, with leaves getting smaller towards the tip. */
    private function branch(float $x, float $y, float $degrees, float $length, float $bend, string $color, float $leaf, ?string $berry = null): void
    {
        $steps = max(6, (int) round($length / ($leaf * 0.42)));
        for ($i = 0; $i < $steps; $i++) {
            $angle = $degrees + $bend * $i / $steps;
            [$nx, $ny] = [$x + cos(deg2rad($angle)) * $length / $steps, $y + sin(deg2rad($angle)) * $length / $steps];
            $thick = 1.2 + 2 * (1 - $i / $steps);
            [$ox, $oy] = [-sin(deg2rad($angle)) * $thick, cos(deg2rad($angle)) * $thick];
            $this->c->polygon([[$x + $ox, $y + $oy], [$nx + $ox, $ny + $oy], [$nx - $ox, $ny - $oy], [$x - $ox, $y - $oy]], $color);
            [$x, $y] = [$nx, $ny];
            if ($i > 0) {
                $this->leaf($x, $y, $leaf * (1.05 - 0.5 * $i / $steps), $angle + ($i % 2 === 0 ? 48 : -48), $color);
            }
            if ($berry !== null && $i % 2 === 1) {
                $this->c->circle($x + $ox * 5, $y + $oy * 5, $leaf * 0.13, $berry);
            }
        }
        $this->leaf($x, $y, $leaf * 0.6, $degrees + $bend, $color);
    }

    /** Open flower: two rings of petals around a centre. */
    private function bloom(float $cx, float $cy, float $radius, string $color): void
    {
        foreach ([[0, 1.0, 0.22], [36, 0.68, 0]] as [$turn, $size, $shade]) {
            for ($i = 0; $i < 5; $i++) {
                $a = deg2rad($turn + $i * 72 - 90);
                $petal = $this->mix($color, $this->look->accent, $shade + ($i % 2) * 0.1);
                $this->c->circle($cx + cos($a) * $radius * 0.56 * $size, $cy + sin($a) * $radius * 0.56 * $size, $radius * 0.5 * $size, $petal);
            }
        }
        $this->c->circle($cx, $cy, $radius * 0.17, $this->look->accent);
    }

    /** Greenery along the top edge in shallow swags. */
    private function garland(float $from, float $to): void
    {
        $swags = $this->wide() ? 2 : 3;
        $width = ($to - $from) / $swags;
        $green = $this->dark() ? $this->mix($this->look->accent, $this->look->soft, 0.62) : $this->mix($this->look->accent, $this->look->paper, 0.25);
        for ($i = 0; $i < $swags; $i++) {
            $x = $from + $i * $width;
            $this->branch($x, -6, 32, $width * 0.55, -34, $green, 62, $this->dark() ? $this->look->accent : null);
            $this->branch($x + $width, -6, 148, $width * 0.55, 34, $green, 62, $this->dark() ? $this->look->accent : null);
        }
        for ($i = 0; $i <= $swags && ! $this->dark(); $i++) {
            $this->bloom($from + $i * $width, 14, 40, $this->look->soft);
        }
    }

    /** Four-pointed star. */
    private function sparkle(float $cx, float $cy, float $r, string $color): void
    {
        $this->c->polygon(array_map(function (int $i) use ($cx, $cy, $r): array {
            $a = deg2rad($i * 45);
            $d = $i % 2 === 0 ? $r * 1.7 : $r * 0.34;

            return [$cx + cos($a) * $d, $cy + sin($a) * $d];
        }, range(0, 7)), $color);
    }
}
