<?php

namespace App\Support\Promo;

use App\Support\ShareCards\CardFont;

/** Editorial, Pro: layouts from magazines, catalogues, film posters and programmes. */
final class EditorialPainter extends PromoPainter
{
    /** A magazine cover: the business name is the masthead. */
    protected function editorialCover(): void
    {
        $wide = $this->wide();
        $this->pic(0, 0, 0, $this->w, $this->h);
        $this->shade(0.16, 0.55, 0.55, true);
        $this->shade(0, 0.85, 0.35);
        $this->onPhoto();
        $room = $this->w - 2 * $this->m;
        $below = $this->stack([$this->head($this->content->name, $this->by(200, 210, 110), 40, 1, color: '#FFFFFF', leading: 1.0)], $this->m, $this->by(44, 56, 28), $room, $this->by(210, 220, 120), 'center');
        $this->c->rect($this->m, $below + 12, $room, 1.5, '#FFFFFF', 0.7);
        $this->label($this->who() ?? '', $this->w / 2, $below + 26, $room, $this->small - 2, '#FFFFFF', 'center', 4);
        $end = $this->foot($this->m, $this->h - $this->m, $room);
        $listed = $this->content->details !== [];
        $top = $below + 90;
        $this->stack([
            $this->head($this->content->headline, $this->by(88, 110, 56), 34, 3, CardFont::Editorial, mixed: true, leading: 0.98),
            $this->body($this->content->subline, $this->by(26, 29, 20), 2, '#FFFFFF', gap: 14),
            $listed ? null : $this->cta('box', '#FFFFFF'),
        ], $this->m, $top, $listed ? $room * 0.58 : $room * 0.8, $end - $top - 30, valign: 'bottom');
        if ($listed) {
            $this->stack([$this->items('plain', $this->by(25, 28, 19), '#FFFFFF', CardFont::SansSemibold), $this->cta($wide ? 'line' : 'box', '#FFFFFF')],
                $this->m + $room * 0.64, $top, $room * 0.36, $end - $top - 30, 'right', 'bottom');
        }
    }

    /** One tall picture with the headline cut by its upper and lower edge. */
    protected function debutIssue(): void
    {
        $wide = $this->wide();
        [$first, $second] = $this->halves($this->content->headline ?? $this->content->name);
        [$pw, $ph] = [$this->by(400, 500, 290), $this->by(480, 670, 360)];
        $cx = $wide ? 400 : $this->w / 2;
        $y = $this->by(200, 240, 110);
        $this->pic(0, $cx - $pw / 2, $y, $pw, $ph);
        $this->rect($cx - $pw / 2, $y, $pw, $ph, '#0B0B0B', 0.16);
        $zone = $wide ? 704 : $this->w - 2 * $this->m;
        $left = $cx - $zone / 2;
        $over = $this->by(42, 50, 26);
        $size = $this->by(150, 168, 88);
        $this->across(function (string $color) use ($first, $second, $size, $left, $zone, $y, $ph, $over): void {
            $top = $this->by(56, 76, 26);
            $this->stack([$this->head($first, $size, 40, 1, caps: true, leading: 1, color: $color)], $left, $top, $zone, $y + $over - $top, 'center', 'bottom');
            $this->stack([$this->head($second, $size, 40, 1, caps: true, leading: 1, color: $color)], $left, $y + $ph - $over, $zone, $this->by(160, 180, 100), 'center');
        }, $this->ink, $cx - $pw / 2, $y, $pw, $ph);
        if ($wide) {
            $this->panel([$this->caps($this->who()), $this->body($this->content->subline, 24, 4, $this->ink), $this->items('plain', 20), $this->cta('line')], 790, 48, 362, $this->h - 48, 'column');

            return;
        }
        $side = ($this->w - $pw) / 2 - $this->m - 32;
        $this->stack([$this->body($this->content->subline, 24, 7)], $this->m, $y + 90, $side, $ph - 200);
        $this->stack([$this->items('plain', 24, font: CardFont::SansSemibold)], $this->w - $this->m - $side, $y + 90, $side, $ph - 200, 'right');
        $top = $y + $ph + $this->by(112, 130, 0);
        $end = $this->foot($this->m, $this->h - $this->by(48, 64, 0), $this->w - 2 * $this->m, 'center', false, true);
        $this->stack([$this->cta('line')], $this->m, $top, $this->w - 2 * $this->m, $end - $top - 10, 'center', 'middle');
    }

    /** A night spread: one photo bleeds, two small ones keep time beside it. */
    protected function nightEdit(): void
    {
        $wide = $this->wide();
        [$w, $h] = [$this->by(650, 650, 560), $this->by(800, 1070, $this->h)];
        $this->pic(0, 0, 0, $w, $h);
        $x = $w + $this->by(40, 40, 44);
        $room = $this->w - $x - $this->m;
        $headline = $this->content->headline ?? $this->content->name;
        if ($wide) {
            $half = ($room - 16) / 2;
            $this->pic(1, $x, 48, $half, 190);
            $this->pic(2, $x + $half + 16, 48, $half, 190);
            $this->panel([$this->head($headline, 54, 30, 2, mixed: true), $this->body($this->content->subline, 20, 2, gap: 8)], $x, 262, $room, $this->h - 48, who: true);

            return;
        }
        $this->pic(1, $x, $this->m, $room, $this->by(200, 280, 0));
        $this->stack([
            $this->head($headline, $this->by(70, 80, 0), 32, 6, mixed: true, color: $this->accent, leading: 1.0),
            $this->body($this->content->subline, 23, 6),
        ], $x, $this->m + $this->by(232, 320, 0), $room, $h - $this->m - $this->by(472, 670, 0), valign: 'middle');
        $this->pic(2, $x, $h - $this->by(200, 280, 0), $room, $this->by(200, 280, 0));
        $this->foot($this->m, $this->h - $this->m, $this->w - 2 * $this->m, rule: false, who: true);
    }

    /** A letterboxed still over the credits of a film poster. */
    protected function filmStrip(): void
    {
        $wide = $this->wide();
        $headline = $this->content->headline ?? $this->content->name;
        if ($wide) {
            $this->pic(0, 0, 0, 760, 420, focus: [0.5, 0.45]);
            $this->pic(1, 0, 432, 374, 198);
            $this->pic(2, 386, 432, 374, 198);
            $this->panel([$this->caps($this->who(), tracking: 5), $this->head($headline, 62, 30, 3), $this->body($this->content->subline, 21, 3), $this->cta('line')], 800, 48, $this->w - 848, $this->h - 48, 'column');

            return;
        }
        $y = $this->by(238, 290, 0);
        $h = $this->by(400, 540, 0);
        $this->stack([$this->caps($this->who(), tracking: 8), $this->head($headline, $this->by(76, 92, 0), 36, 2, gap: 16)], $this->m, $this->by(52, 64, 0), $this->w - 2 * $this->m, $y - $this->by(76, 96, 0), 'center', 'middle');
        $this->pic(0, 0, $y, $this->w, $h, focus: [0.5, 0.45]);
        [$sw, $sh] = [$this->by(236, 270, 0), $this->by(142, 190, 0)];
        $top = $y + $h + 14;
        $this->pic(1, 0, $top, $sw, $sh);
        $this->pic(2, $this->w - $sw, $top, $sw, $sh);
        $this->stack([$this->body($this->content->subline, $this->by(25, 29, 0), 3, $this->ink), $this->cta('line', gap: 14)], $sw + 30, $top, $this->w - 2 * $sw - 60, $sh + 20, 'center', 'middle');
        $this->foot($this->m, $this->h - $this->by(56, 72, 0), $this->w - 2 * $this->m, 'center', false);
    }

    /** The programme of the day beside one tall photo. */
    protected function runOfShow(): void
    {
        $photo = $this->by(400, 420, 400);
        $this->pic(0, 0, 0, $photo, $this->h);
        $x = $photo + $this->by(64, 68, 52);
        $listed = $this->content->details !== [];
        $this->panel([
            $this->caps($this->who(), $this->accent),
            $this->head($this->content->headline ?? $this->content->name, $this->by($listed ? 76 : 104, $listed ? 92 : 120, 52), 32, $listed ? 3 : 5, mixed: true),
            $this->body($this->content->subline, $this->by(25, 28, 20), 3),
            $this->items('timeline', $this->by(28, 32, 20), font: CardFont::Editorial, columns: 1),
            $this->cta('arrow'),
        ], $x, $this->m, $this->w - $x - $this->m, $this->h - $this->m);
    }

    /** Big numerals, one step each. */
    protected function bookingSteps(): void
    {
        $wide = $this->wide();
        $details = $this->content->details;
        $photo = $this->by(330, 350, 300);
        $top = $this->by(330, 430, 176);
        $this->pic(0, $this->w - $photo, 0, $photo, $details === [] ? $this->by(700, 940, 400) : $top);
        $room = $this->w - 2 * $this->m;
        $this->stack([$this->caps($this->who()), $this->head($this->content->headline ?? $this->content->name, $this->by(150, 190, 84), 40, $details === [] ? 5 : 3, caps: true, leading: 1.08, gap: 14)],
            $this->m, $this->m, $this->w - $photo - 2 * $this->m, ($details === [] ? $this->by(560, 780, 330) : $top) - $this->m - 10);
        $end = $this->foot($this->m, $this->h - $this->m, $room);
        $notes = [$this->body($this->content->subline, $this->by(27, 30, 20), $wide ? 1 : 2, $this->ink), $this->cta('arrow', gap: 12)];
        $noteH = $this->by(112, 130, 56);
        $this->stack($notes, $this->m, $end - $noteH - 24, $details === [] ? $this->w - $photo - 2 * $this->m : $room, $noteH, valign: 'bottom');
        if ($details === []) {
            return;
        }
        $columns = count($details) === 4 ? ($wide ? 4 : 2) : min($wide ? 6 : 3, count($details));
        $rows = (int) ceil(count($details) / $columns);
        $areaTop = $top + $this->by(30, 44, 14);
        $each = ($end - $noteH - 48 - $areaTop) / $rows;
        $cell = ($room - ($columns - 1) * 28) / $columns;
        foreach ($details as $i => $line) {
            // Steps read from left to right, also when the rest of the layout is mirrored.
            $column = $this->content->mirrored ? $columns - 1 - $i % $columns : $i % $columns;
            $x = $this->m + $column * ($cell + 28);
            $y = $areaTop + intdiv($i, $columns) * $each;
            $size = min($each * (count($details) > 4 ? 0.4 : 0.56), $this->by(170, 230, 90));
            $this->rect($x, $y, $cell, 2, $this->accent);
            $this->c->text((string) ($i + 1), $this->at($x, $cell), $y + 14, $size, CardFont::Poster, $this->accent);
            $this->stack([$this->body($line, $this->by(25, 29, 20), 2, $this->ink, CardFont::SansSemibold, leading: 1.18)], $x, $y + 22 + $size * 1.06, $cell, $each - $size * 1.06 - 30);
        }
    }

    /** A product page: numbered pictures in strict columns. */
    protected function catalogueSheet(): void
    {
        $wide = $this->wide();
        $room = $this->w - 2 * $this->m;
        $top = $this->by(290, 340, 176);
        $priced = $this->content->price !== null;
        $this->stack([$this->caps($this->who()), $this->head($this->content->headline ?? $this->content->name, $this->by(80, 96, 54), 34, $wide ? 1 : 2, gap: 14)], $this->m, $this->m, $room * ($priced ? 0.66 : 1), $top - $this->m - 24);
        if ($priced) {
            $this->stack([$this->price($this->by(46, 52, 34))], $this->m + $room * 0.68, $this->m + 38, $room * 0.32, $top - $this->m - 60, 'right');
        }
        $gap = 16;
        $cell = ($room - 3 * $gap) / 4;
        $photo = $this->by(290, 440, 166);
        $details = $this->content->details;
        $caption = $this->by(23, 25, 18);
        for ($i = 0; $i < 4; $i++) {
            $x = $this->m + $i * ($cell + $gap);
            $this->pic($i, $x, $top, $cell, $photo);
            $this->c->text(sprintf('%02d', $i + 1), $x, $top + $photo + 14, $caption, CardFont::Mono, $this->accent);
            if (isset($details[$i])) {
                $this->stack([$this->body($details[$i], $caption, 2, $this->ink, CardFont::SansSemibold, leading: 1.2)], $x, $top + $photo + 14 + $caption * 1.4, $cell, $caption * 2.6);
            }
        }
        $below = $top + $photo + $caption * 4.6 + 10;
        $end = $this->foot($this->m, $this->h - $this->m + ($wide ? 22 : 0), $wide ? 520 : $room, rule: ! $wide);
        $more = array_slice($details, 4);
        $this->stack([
            $this->body($more === [] ? null : 'Also included: '.implode(', ', $more), $this->by(23, 25, 18), 2, $this->ink),
            $this->body($this->content->subline, $this->by(26, 29, 19), $wide ? 1 : 3, gap: 8), $this->cta('line', gap: 14),
        ], $wide ? 620 : $this->m, $wide ? $end : $below, $wide ? $this->w - 668 : $room, $wide ? $this->h - 26 - $end : $end - $below - 24, valign: 'middle');
    }

    /** An equipment list in typewriter type beside a strip of contact prints. */
    protected function gearList(): void
    {
        $strip = $this->by(270, 290, 400);
        $x = $this->w - $strip;
        $gap = 10;
        if ($this->wide()) {
            [$pw, $ph] = [($strip - $gap) / 2, ($this->h - $gap) / 2];
            for ($i = 0; $i < 4; $i++) {
                $this->pic($i, $x + ($i % 2) * ($pw + $gap), intdiv($i, 2) * ($ph + $gap), $pw, $ph);
            }
        } else {
            $ph = ($this->h - 3 * $gap) / 4;
            for ($i = 0; $i < 4; $i++) {
                $this->pic($i, $x, $i * ($ph + $gap), $strip, $ph);
            }
        }
        $this->panel([
            $this->caps($this->who(), font: CardFont::Mono, tracking: 0),
            $this->head($this->content->headline ?? $this->content->name, $this->by(124, 148, 76), 44, 3, caps: true, color: $this->accent, leading: 1.08, gap: 16),
            $this->body($this->content->subline, $this->by(25, 28, 19), 3),
            $this->items('dashed', $this->by(25, 29, 18), font: CardFont::Mono, columns: $this->wide() ? 2 : 1),
            $this->price($this->by(50, 58, 34), $this->ink),
            $this->cta('arrow', gap: 16),
        ], $this->m, $this->m, $x - 2 * $this->m, $this->h - $this->m);
    }

    /** A brochure spread: the lead photo, three details under it, the facts below. */
    protected function fleetSheet(): void
    {
        $wide = $this->wide();
        $gap = 10;
        $area = $wide ? 660 : $this->w;
        $lead = $this->by(360, 540, 420);
        $row = $this->by(150, 190, $this->h - 430);
        $this->pic(0, 0, 0, $area, $lead, focus: [0.5, 0.6]);
        $each = ($area - 2 * $gap) / 3;
        for ($i = 0; $i < 3; $i++) {
            $this->pic($i + 1, $i * ($each + $gap), $lead + $gap, $each, $row);
        }
        $intro = [
            $this->caps($this->who()),
            $this->head($this->content->headline ?? $this->content->name, $this->by(92, 112, 62), 38, 3, caps: true, leading: 1.08, gap: 12),
            $this->body($this->content->subline, $this->by(24, 27, 19), 3, gap: 10),
        ];
        $facts = [$this->items('ruled', $this->by(24, 27, 18)), $this->price($this->by(44, 52, 32), gap: 16), $this->cta('arrow', gap: 12)];
        if ($wide) {
            $this->panel([...$intro, ...$facts], $area + 44, 40, $this->w - $area - 88, $this->h - 40);

            return;
        }
        $top = $lead + $gap + $row + 40;
        $end = $this->foot($this->m, $this->h - $this->by(50, 64, 0), $this->w - 2 * $this->m) - 22;
        $this->stack($intro, $this->m, $top, 470, $end - $top);
        $this->stack($facts, 590, $top, $this->w - 590 - $this->m, $end - $top);
    }

    /** A beauty campaign: the face, one thin line of type and a small detail. */
    protected function beautyPortrait(): void
    {
        $wide = $this->wide();
        $this->pic(0, 0, 0, $this->w, $this->h, focus: [0.5, 0.3]);
        $this->shade(0.1, 0.78, 0.35);
        $this->onPhoto();
        $inset = $this->by(30, 34, 22);
        $this->frame($inset, $inset, $this->w - 2 * $inset, $this->h - 2 * $inset, 1.5, '#FFFFFF');
        [$dw, $dh] = [$this->by(200, 250, 180), $this->by(250, 320, 220)];
        $x = $this->w - $dw - $inset - 30;
        $this->rect($x - 8, $inset + 22, $dw + 16, $dh + 16, '#FFFFFF');
        $this->pic(1, $x, $inset + 30, $dw, $dh);
        $pad = $inset + $this->by(36, 40, 30);
        $this->panel([
            $this->caps($this->who(), '#FFFFFF', tracking: 6),
            $this->head($this->content->headline ?? $this->content->name, $this->by(128, 150, 80), 44, $wide ? 2 : 3, color: '#FFFFFF', leading: 1.0),
            $this->body($this->content->subline, $this->by(28, 31, 21), 2, '#FFFFFF'),
            $this->cta('box', '#FFFFFF', gap: 22),
        ], $pad, $wide ? $pad : $inset + $dh + 60, $this->w - 2 * $pad - ($wide ? $dw + 20 : 0), $this->h - $pad, valign: 'bottom');
    }

    /** Three photos meet around the title, like the contents page of a wedding issue. */
    protected function seasonCampaign(): void
    {
        $wide = $this->wide();
        $gap = 14;
        $area = $wide ? 760 : $this->w;
        $h = $this->by(810, 1070, $this->h);
        $left = $area * 0.44;
        $this->pic(0, 0, 0, $left, $h);
        $this->pic(1, $left + $gap, 0, $area - $left - $gap, $h * 0.52);
        $this->pic(2, $left + $gap, $h * 0.52 + $gap, $area - $left - $gap, $h * 0.48 - $gap);
        [$w, $box] = [$this->by(620, 660, 470), $this->by(330, 400, 270)];
        $x = ($area - $w) / 2;
        $y = ($h - $box) / 2;
        $this->rect($x, $y, $w, $box, $this->look->paper);
        $this->frame($x + 12, $y + 12, $w - 24, $box - 24, 1, $this->accent);
        $this->stack([
            $this->caps($wide ? null : $this->who(), $this->accent),
            $this->head($this->content->headline ?? $this->content->name, $this->by(84, 98, 62), 34, 3, leading: 1.02, gap: 14),
            $wide ? null : $this->body($this->content->subline, $this->by(25, 28, 0), 2, gap: 12),
        ], $x + 44, $y + 36, $w - 88, $box - 72, 'center', 'middle');
        if ($wide) {
            $this->panel([$this->caps($this->who()), $this->body($this->content->subline, 24, 5, $this->ink), $this->cta('line')], $area + 44, 48, $this->w - $area - 92, $this->h - 48, 'column');

            return;
        }
        $end = $this->foot($this->m, $this->h - $this->by(40, 48, 0), $this->w - 2 * $this->m, 'center', false);
        $this->stack([$this->cta('line', gap: 0)], $this->m, $h + 14, $this->w - 2 * $this->m, max(40, $end - $h - 24), 'center', 'middle');
    }

    /** A gallery wall of five numbered pictures; the title takes the empty place. */
    protected function moodBoard(): void
    {
        $wide = $this->wide();
        $area = $wide ? 760 : $this->w - 2 * $this->m;
        $left = $wide ? 392 : $this->m;
        $h = $this->by(740, 980, 534);
        $top = $this->by(60, 72, 48);
        $cap = $this->small + 8;
        foreach ($wide
            ? [[0, 0, 0.36, 0.62], [0.4, 0, 0.27, 0.4], [0.4, 0.5, 0.27, 0.5], [0.71, 0, 0.29, 0.56], [0, 0.72, 0.36, 0.28]]
            : [[0.36, 0, 0.35, 0.56], [0, 0.34, 0.31, 0.3], [0.76, 0.06, 0.24, 0.38], [0.36, 0.635, 0.35, 0.365], [0.76, 0.525, 0.24, 0.3]] as $i => [$x, $y, $w, $tall]) {
            [$x, $y, $w, $tall] = [$left + $x * $area, $top + $y * $h, $w * $area, $tall * $h - $cap];
            $this->pic($i, $x, $y, $w, $tall);
            $this->c->text(sprintf('%02d', $i + 1), $this->at($x, $w), $y + $tall + 7, $this->small - 2, CardFont::Sans, $this->muted);
        }
        $items = [
            $this->head($this->content->headline ?? $this->content->name, $this->by(66, 80, 50), 30, 4, mixed: true, leading: 1.0),
            $wide ? $this->body($this->content->subline, 20, 5) : null,
        ];
        if ($wide) {
            $this->panel([$this->caps($this->who()), ...$items], 48, 48, 300, $this->h - 48, 'column');

            return;
        }
        $this->stack($items, $left, $top - 6, $area * 0.33, $h * 0.31);
        $this->stack([$this->body($this->content->subline, 23, 8)], $left, $top + $h * 0.67, $area * 0.31, $h * 0.31);
        $this->foot($this->m, $this->h - $this->by(52, 64, 0), $this->w - 2 * $this->m, who: true);
    }

    /** Courses on fine paper, with two plates down the side. */
    protected function tastingMenu(): void
    {
        $split = $this->by(660, 650, 720);
        $gap = 12;
        $w = $this->w - $split;
        $this->pic(0, $split, 0, $w, $this->h * 0.62 - $gap);
        $this->pic(1, $split, $this->h * 0.62, $w, $this->h * 0.38);
        $this->panel([
            $this->caps($this->who(), $this->accent, tracking: 4),
            $this->head($this->content->headline ?? $this->content->name, $this->by(92, 108, 60), 36, 3, leading: 1.0),
            $this->body($this->content->subline, $this->by(25, 28, 20), 3),
            $this->rule(72, 1.5),
            $this->items('plain', $this->by(36, 42, 24), font: CardFont::EditorialItalic),
            $this->price($this->by(42, 50, 32)),
            $this->cta('line', gap: 16),
        ], $this->m, $this->m, $split - 2 * $this->m, $this->h - $this->m, align: 'center', valign: 'middle');
    }
}
