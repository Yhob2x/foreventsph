<?php

namespace App\Support\Promo;

use App\Support\ShareCards\CardCanvas;
use App\Support\ShareCards\CardFont;

/** The free layouts: one clear idea each, easy to fill. */
final class EssentialsPainter extends PromoPainter
{
    /** A plain introduction beside one tall photo. */
    protected function introCard(): void
    {
        $split = $this->by(600, 590, 700);
        $this->pic(0, $split, 0, $this->w - $split, $this->h);
        $this->panel([
            $this->caps($this->who()),
            $this->head($this->content->headline ?? $this->content->name, $this->by(84, 92, 62), 34, 4),
            $this->body($this->content->subline, $this->by(30, 32, 24), 2, $this->ink, CardFont::SansSemibold, gap: 28),
            $this->body($this->content->body, $this->by(25, 27, 20), $this->wide() ? 2 : 5),
            $this->cta('arrow'),
        ], $this->m, $this->m, $split - 2 * $this->m, $this->h - $this->m, $this->wide() ? 'row' : 'column');
    }

    /** One photo, matted and framed on a gallery wall, with its label below. */
    protected function photoFrame(): void
    {
        $wide = $this->wide();
        [$fw, $fh] = [$this->by(660, 760, 560), $this->by(560, 800, 534)];
        [$x, $y] = [$wide ? 48 : ($this->w - $fw) / 2, $wide ? 48 : 64];
        $this->sheet($x, $y, $fw, $fh, '#FFFFFF');
        $this->frame($x, $y, $fw, $fh, 9, $this->look->ink);
        $mat = $wide ? 52 : 66;
        $this->pic(0, $x + $mat, $y + $mat, $fw - 2 * $mat, $fh - 2 * $mat);
        $items = [
            $this->head($this->content->headline ?? $this->content->name, $this->by(64, 76, 56), 32, 2, mixed: true),
            $this->body($this->content->subline, $this->by(25, 28, 21), 2, gap: 12),
        ];
        if ($wide) {
            $this->panel([$this->caps($this->who()), ...$items], 656, 48, $this->w - 704, $this->h - 48, valign: 'middle');

            return;
        }
        $this->panel($items, $this->m, $y + $fh + 40, $this->w - 2 * $this->m, $this->h - $this->m, 'center', 'center', 'middle', who: true);
    }

    /** Photos edge to edge in three uneven columns around one block of colour. */
    protected function photoGrid(): void
    {
        $wide = $this->wide();
        $gap = 14;
        $gridW = $wide ? 800 : $this->w;
        $gridH = $wide ? $this->h : $this->h - 272;
        $side = $gridW * 0.27;
        $middle = $gridW - 2 * $side - 2 * $gap;
        $tile = $gridH * $this->by(0.47, 0.4, 0.5);
        $this->pic(0, 0, 0, $side, $gridH);
        $this->pic(1, $side + $gap, $tile + $gap, $middle, $gridH - $tile - $gap);
        $this->pic(2, $side + $middle + 2 * $gap, 0, $side, $gridH * 0.58);
        $this->pic(3, $side + $middle + 2 * $gap, $gridH * 0.58 + $gap, $side, $gridH * 0.42 - $gap);
        $this->rect($side + $gap, 0, $middle, $tile, $this->look->accent);
        $this->on($this->look->accent);
        $pad = $wide ? 28 : 40;
        $this->stack([
            $this->head($this->content->headline ?? $this->content->name, $this->by(68, 76, 50), 28, 4),
            $wide ? null : $this->body($this->content->subline, 24, 4),
        ], $side + $gap + $pad, $pad, $middle - 2 * $pad, $tile - 2 * $pad, valign: 'bottom');
        $this->on($this->look->paper);
        if ($wide) {
            $this->panel([$this->caps($this->who()), $this->body($this->content->subline, 26, 6, $this->ink)], $gridW + 40, 48, $this->w - $gridW - 88, $this->h - 48, 'column');

            return;
        }
        $this->foot($this->m, $this->h - $this->m + 8, $this->w - 2 * $this->m, rule: false, who: true);
    }

    /** A wide photo above; what it is on the left, what it costs on the right. */
    protected function serviceSpotlight(): void
    {
        if ($this->wide()) {
            $this->pic(0, 0, 0, 520, $this->h);
            $this->panel([
                $this->caps($this->who()), $this->head($this->content->headline ?? $this->content->name, 54, 30, 2, mixed: true),
                $this->body($this->content->subline, 23, 1, $this->ink, CardFont::SansSemibold), $this->body($this->content->body, 20, 3, gap: 8),
                $this->price(38, gap: 16), $this->cta('line', gap: 12),
            ], 568, 48, $this->w - 616, $this->h - 48);

            return;
        }
        $photo = $this->by(440, 660, 0);
        $this->pic(0, 0, 0, $this->w, $photo);
        $top = $photo + 48;
        $end = $this->foot($this->m, $this->h - $this->m, $this->w - 2 * $this->m) - 32;
        $this->stack([
            $this->caps($this->who()), $this->head($this->content->headline ?? $this->content->name, $this->by(72, 84, 0), 34, 4, mixed: true), $this->price($this->by(50, 58, 0), gap: 28),
        ], $this->m, $top, 480, $end - $top);
        $this->rect(584, $top, 1.5, $end - $top, $this->muted, 0.5);
        $this->stack([
            $this->body($this->content->subline, 29, 3, $this->ink, CardFont::SansSemibold), $this->body($this->content->body, 25, 6), $this->cta('arrow'),
        ], 624, $top, $this->w - 624 - $this->m, $end - $top);
    }

    /** A poster of almost only type on one flat colour. */
    protected function bookingNotice(): void
    {
        $ground = $this->look->accent;
        $this->c->rect(0, 0, $this->w, $this->h, $ground);
        $this->on($ground);
        $ink = $this->ink;
        $room = $this->w - 2 * $this->m;
        $this->label($this->who() ?? $this->content->name, $this->at($this->m, $room), $this->m, $room, $this->small, $ink);
        $this->rect($this->m, $this->m + 38, $room, 3, $ink);
        $end = $this->foot($this->m, $this->h - $this->m, $room, font: CardFont::SansBold);
        $top = $this->m + 64;
        $headline = $this->content->headline ?? $this->content->name;
        $notes = [$this->body($this->content->subline, $this->by(30, 34, 22), 4, $ink), $this->cta('arrow', $ink)];
        if ($this->wide()) {
            $this->stack([$this->head($headline, 190, 50, 3, leading: 1.06, color: $ink)], $this->m, $top, 690, $end - $top - 16);
            $this->pic(0, 800, $top, 352, 130);
            $this->stack($notes, 800, $top + 148, 352, $end - $top - 164);

            return;
        }
        $size = $this->by(190, 280, 0);
        $row = $end - 36 - $size;
        $this->stack([$this->head($headline, $this->by(270, 330, 0), 70, 4, leading: 1.06, color: $ink)], $this->m, $top, $room, $row - $top - 30);
        $this->pic(0, $this->m, $row, $size, $size);
        $this->stack($notes, $this->m + $size + 40, $row, $room - $size - 40, $size, valign: 'top');
    }

    /** A printed price list with a strip of photo down one side. */
    protected function packageList(): void
    {
        $strip = $this->by(250, 270, 330);
        $this->pic(0, 0, 0, $strip, $this->h);
        $x = $strip + $this->by(56, 60, 48);
        $this->panel([
            $this->caps($this->who()),
            $this->head($this->content->headline ?? $this->content->name, $this->by(74, 86, 50), 32, 3),
            $this->body($this->content->subline, $this->by(25, 27, 20), 3),
            $this->items('ruled', $this->by(27, 30, 20), columns: $this->wide() ? 2 : 1),
            $this->price($this->by(64, 76, 42)),
            $this->cta('arrow', gap: 16),
        ], $x, $this->m, $this->w - $x - $this->m, $this->h - $this->m);
    }

    /** The details people need to reach the business, in large ruled rows. */
    protected function contactCard(): void
    {
        $wide = $this->wide();
        $band = $this->by(450, 620, $this->h);
        $bandW = $wide ? 540 : $this->w;
        $this->rect(0, 0, $bandW, $band, $this->look->accent);
        $this->on($this->look->accent);
        $photo = $this->by(340, 380, 0);
        if ($wide) {
            $this->pic(0, 0, 0, $bandW, 210);
        } else {
            $this->pic(0, $this->w - $photo, 0, $photo, $band);
        }
        $top = $wide ? 246 : $this->m;
        $this->stack([
            $this->caps($this->content->headline ?? 'Contact us', $this->ink),
            $this->head($this->content->name, $this->by(84, 100, 54), 32, 4),
            $this->body($this->content->subline, $this->by(25, 28, 20), 4),
        ], $this->m, $top, $bandW - 2 * $this->m - $photo, $band - $top - $this->m, valign: $wide ? 'top' : 'bottom');
        $this->on($this->look->paper);
        $x = $wide ? $bandW + 48 : $this->m;
        $w = $this->w - $x - $this->m;
        $top = $wide ? 48 : $band + 44;
        $bottom = $this->h - $this->m;
        $code = $this->content->url === null ? 0 : $this->c->qrSize($this->content->url, 4);
        $rows = array_map(fn (string $line) => [match (true) {
            str_contains($line, '@') => 'Email', stripos($line, 'facebook') !== false || str_starts_with($line, 'fb.') => 'Facebook', default => 'Phone'
        }, $line], $this->content->contacts);
        foreach (['Based in' => $this->content->location, 'Services' => $this->content->category] as $name => $value) {
            if ($value !== null && count($rows) < 5) {
                $rows[] = [$name, $value];
            }
        }
        $left = $this->at($x, $w);
        $each = min($this->by(84, 96, 72), ($bottom - $code - 28 - $top) / max(1, count($rows)));
        foreach ($rows as $i => [$name, $value]) {
            $y = $top + $i * $each;
            $this->c->rect($left, $y, $w, 1.5, $this->muted, 0.45);
            $size = min($this->by(32, 36, 25), $each * 0.5);
            $this->one($name, $left, $y + ($each - $this->small) / 2, 150, $this->small, $this->muted);
            $this->one($value, $left + 160, $y + ($each - $size) / 2, $w - 160, $size, $this->ink, font: CardFont::SansSemibold);
        }
        if ($code > 0) {
            $this->qr($left, $bottom - $code);
            $this->one('Scan to see our profile', $left + $code + 24, $bottom - $code + 8, $w - $code - 24, $this->small + 4, $this->ink, font: CardFont::SansSemibold);
        }
        $this->c->wordmark($left + ($code > 0 ? $code + 24 : 0), $bottom - 26, 19, $this->ink, $this->ink);
    }

    /** A large photo that leaves the page, with a second one laid over its corner. */
    protected function newWork(): void
    {
        $headline = $this->content->headline ?? $this->content->name;
        if ($this->wide()) {
            $this->pic(0, 690, 0, 510, $this->h);
            $this->rect(536, 268, 284, 314, $this->look->paper);
            $this->pic(1, 548, 280, 260, 290);
            $this->panel([$this->caps($this->who()), $this->head($headline, 62, 32, 3, mixed: true), $this->body($this->content->subline, 21, 3)], 48, 48, 460, $this->h - 48);

            return;
        }
        $big = $this->by(560, 790, 0);
        [$sw, $sh] = [$this->by(300, 340, 0), $this->by(360, 430, 0)];
        $top = $big - $this->by(130, 170, 0);
        $this->pic(0, 200, 0, $this->w - 200, $big);
        $this->sideline($this->who(), 112, $top / 2, $top - 60, $this->muted);
        $this->rect($this->m - 14, $top - 14, $sw + 28, $sh + 28, $this->look->paper);
        $this->pic(1, $this->m, $top, $sw, $sh);
        $end = $this->foot($this->m, $this->h - $this->m, $this->w - 2 * $this->m, rule: false);
        $x = $this->m + $sw + 44;
        $this->stack([$this->head($headline, $this->by(76, 92, 0), 34, 3, mixed: true), $this->body($this->content->subline, 26, 3)],
            $x, $big + 36, $this->w - $x - $this->m, $end - $big - 60);
    }

    /** A letter: a greeting, a few lines and the business name signed by hand. */
    protected function letterIntro(): void
    {
        $margin = $this->by(150, 150, 110);
        $this->rect($margin - 36, 0, 2, $this->h, $this->accent, 0.55);
        [$pw, $ph] = [$this->by(270, 330, 330), $this->by(330, 430, 262)];
        $this->pic(0, $this->w - $pw, 0, $pw, $ph);
        $room = $this->w - $margin - $pw - 48;
        $this->stack([
            $this->caps($this->who()),
            $this->head($this->content->headline ?? $this->content->name, $this->by(84, 100, 58), 34, 4, mixed: true),
        ], $margin, $this->m, $room, $ph - $this->m, valign: 'top');
        $end = $this->foot($margin, $this->h - $this->m, $this->w - $margin - $this->m, rule: false);
        $top = $ph + $this->by(28, 44, 12);
        $w = $this->wide() ? $this->w - $margin - $this->m : 780;
        $signature = $this->by(200, 240, 0);
        $this->stack([
            $this->body($this->content->subline, $this->by(38, 44, 24), 2, $this->ink, CardFont::Editorial, leading: 1.25),
            $this->body($this->content->body, $this->by(34, 40, 21), 5, $this->muted, CardFont::Editorial, leading: 1.3, gap: 14),
            $this->cta('line', gap: 20),
        ], $margin, $top, $w, $end - $top - $signature - 12);
        if (! $this->wide()) {
            $this->script($this->content->name, $margin + 10, $end - $this->by(84, 100, 0), 620, $this->by(150, 180, 0), $this->accent, 'left', 3);
        }
    }

    /** A printed menu inside a double line, with the dishes in the middle. */
    protected function menuBoard(): void
    {
        $inset = $this->by(30, 34, 24);
        $this->frame($inset, $inset, $this->w - 2 * $inset, $this->h - 2 * $inset, 3, $this->accent);
        $this->frame($inset + 10, $inset + 10, $this->w - 2 * $inset - 20, $this->h - 2 * $inset - 20, 1, $this->accent);
        $pad = $inset + 30;
        $items = [
            $this->caps($this->content->category, $this->accent),
            $this->head($this->content->headline ?? $this->content->name, $this->by(70, 88, 50), 32, 2, mixed: true, gap: 12),
            $this->body($this->content->subline, $this->by(24, 27, 19), 2, gap: 8),
            $this->rule(56),
            $this->items('plain', $this->by(34, 42, 24), font: CardFont::Editorial, gap: 18),
            $this->price($this->by(40, 50, 30), gap: 18),
            $this->cta('line', gap: 14),
        ];
        if ($this->wide()) {
            $this->pic(0, $pad, $pad, 470, $this->h - 2 * $pad);
            $this->panel($items, $pad + 510, $pad, $this->w - 2 * $pad - 524, $this->h - $pad - 8, 'center', 'center', 'middle');

            return;
        }
        $photo = $this->by(215, 400, 0);
        $this->pic(0, $pad, $pad, $this->w - 2 * $pad, $photo);
        $this->panel($items, $pad + 20, $pad + $photo + 30, $this->w - 2 * $pad - 40, $this->h - $pad - 14, 'center', 'center', 'middle');
    }

    /** A bakery box: a photo with a scalloped edge over a soft colour. */
    protected function sweetMenu(): void
    {
        $this->c->rect(0, 0, $this->w, $this->h, $this->look->soft);
        $this->on($this->look->soft);
        $headline = $this->content->headline ?? $this->content->name;
        $intro = [$this->caps($this->who()), $this->head($headline, $this->by(74, 88, 50), 32, 3), $this->body($this->content->subline, $this->by(25, 28, 20), 3)];
        $offer = [$this->items('dashed', $this->by(27, 31, 20)), $this->price($this->by(52, 62, 38), gap: 22), $this->cta('bar', gap: 20)];
        if ($this->wide()) {
            $this->pic(0, 0, 0, 450, $this->h);
            for ($y = 0; $y <= $this->h; $y += 42) {
                $this->c->circle($this->at(450), $y, 21, $this->look->soft);
            }
            $this->panel([...$intro, ...$offer], 510, 40, $this->w - 558, $this->h - 48);

            return;
        }
        $photo = $this->by(390, 600, 0);
        $this->pic(0, 0, 0, $this->w, $photo);
        for ($x = 0; $x <= $this->w; $x += 60) {
            $this->c->circle($x, $photo, 30, $this->look->soft);
        }
        $top = $photo + 54;
        $end = $this->foot($this->m, $this->h - $this->m, $this->w - 2 * $this->m, rule: false) - 20;
        $listed = $this->content->details !== [] || $this->content->price !== null;
        $this->stack($listed ? $intro : [...$intro, $this->cta('bar')], $this->m, $top, $listed ? 450 : 800, $end - $top);
        if ($listed) {
            $this->stack($offer, 574, $top, $this->w - 574 - $this->m, $end - $top);
        }
    }

    /** A gig poster: the act fills the sheet, the title stands on it. */
    protected function stagePoster(): void
    {
        $this->pic(0, 0, 0, $this->w, $this->h);
        $this->shade(0.22, 0.85, 0.3);
        $this->onPhoto();
        $room = $this->w - 2 * $this->m;
        $this->c->rect($this->m, $this->m, $room, 3, '#FFFFFF');
        $this->label($this->who() ?? $this->content->name, $this->m, $this->m + 18, $room, $this->small, '#FFFFFF');
        $this->panel([
            $this->head($this->content->headline ?? $this->content->name, $this->by(210, 260, 128), 54, 3, caps: true, leading: 1.06, color: $this->accent),
            $this->body($this->content->subline, $this->by(29, 32, 22), 2, '#FFFFFF', gap: 14),
            $this->cta('arrow', gap: 16),
        ], $this->m, $this->m + 80, $room, $this->h - $this->m, valign: 'bottom');
    }

    /** The host in black and white, half out of the page, with the title laid across. */
    protected function micOn(): void
    {
        [$x, $h] = [$this->by(440, 400, 640), $this->by(660, 900, $this->h)];
        // The headline crosses from the ground onto the photo, so both are dark in every palette.
        $ground = $this->dark();
        $this->c->rect(0, 0, $this->w, $this->h, $ground);
        $this->pic(0, $x, 0, $this->w - $x, $h);
        $this->rect($x, 0, $this->w - $x, $h, $ground, 0.3);
        $this->on($ground);
        $wide = $this->wide();
        $this->rect($this->m, $this->m, $wide ? 540 : $x - 2 * $this->m, 3, $this->accent);
        $this->stack([$this->caps($this->who(), $this->ink)], $this->m, $this->m + 22, $wide ? 540 : $x - 2 * $this->m, 60);
        $end = $this->foot($this->m, $this->h - $this->m, $wide ? 544 : $this->w - 2 * $this->m);
        $top = $this->by(230, 420, 110);
        $this->stack([
            $this->head($this->content->headline ?? $this->content->name, $this->by(132, 156, 88), 44, 4, color: $this->accent, leading: 1.0),
            $this->body($this->content->subline, $this->by(30, 33, 22), 2, $this->ink, gap: 30),
            $this->cta('box', gap: 24),
        ], $this->m, $top, $wide ? 660 : 800, $end - $top - 28, valign: 'bottom');
    }

    /** A till receipt hanging over the photo. */
    protected function rentalTicket(): void
    {
        $this->pic(0, 0, 0, $this->w, $this->h);
        $this->c->rect(0, 0, $this->w, $this->h, '#000000', 0.12);
        [$x, $w, $bottom] = [$this->by(72, 90, 56), $this->by(600, 650, 620), $this->h - $this->by(70, 90, 34)];
        $this->sheet($x, -20, $w, $bottom + 20, '#FFFFFF');
        $left = $this->at($x, $w);
        $teeth = 20;
        for ($i = 0; $i < $teeth; $i++) {
            $a = $left + $i * $w / $teeth;
            $this->c->polygon([[$a, $bottom], [$a + $w / $teeth, $bottom], [$a + $w / $teeth / 2, $bottom + 14]], '#FFFFFF');
        }
        $this->on('#FFFFFF');
        $this->panel([
            $this->caps($this->who(), font: CardFont::Mono, tracking: 0),
            $this->head($this->content->headline ?? $this->content->name, $this->by(78, 92, 52), 34, 3),
            $this->body($this->content->subline, $this->by(23, 25, 18), 3),
            $this->items('dashed', $this->by(24, 27, 19), font: CardFont::Mono, columns: $this->wide() ? 2 : 1),
            $this->price($this->by(56, 66, 40), $this->ink),
            $this->cta('line', $this->ink, gap: 14),
        ], $x + 44, $this->by(48, 60, 34), $w - 88, $bottom - 34, $this->wide() ? 'row' : 'column');
    }

    /** Small prints in a loose row that runs off both sides. */
    protected function littleThanks(): void
    {
        $wide = $this->wide();
        [$w, $h] = [$this->by(262, 300, 200), $this->by(330, 440, 220)];
        $y = $this->by(92, 120, 40);
        $step = ($this->w + 130 - $w) / 3;
        foreach ([[5, 10], [-4, 44], [3, 0], [-6, 36]] as $i => [$tilt, $drop]) {
            $this->printed($i, -65 + $i * $step, $y + $drop, $w, $h, $tilt, 14, 50);
        }
        $top = $y + $h + $this->by(140, 150, 100);
        $this->panel([
            $this->head($this->content->headline ?? $this->content->name, $this->by(84, 104, 46), $this->by(32, 32, 26), 2, $wide ? CardFont::SerifItalic : null),
            $this->body($this->content->subline, $this->by(27, 30, 20), 2, gap: 12),
        ], $this->m, $top, $this->w - 2 * $this->m, $this->h - $this->by(48, 64, 24), 'center', 'center', 'middle', who: true);
    }

    /** One photo as large as the page allows; the words keep to the margin. */
    protected function throughLens(): void
    {
        $strip = $this->by(120, 130, 0);
        if ($this->wide()) {
            $this->pic(0, 0, 0, 780, $this->h);
            $this->panel([$this->caps($this->who()), $this->head($this->content->headline ?? $this->content->name, 52, 28, 4, mixed: true), $this->body($this->content->subline, 20, 4)],
                820, 48, $this->w - 868, $this->h - 48, 'column');

            return;
        }
        $h = $this->by(690, 940, 0);
        $this->pic(0, $strip, 0, $this->w - $strip, $h);
        $this->sideline($this->who(), 72, $h / 2, $h - 120, $this->muted);
        $end = $this->foot($strip, $this->h - $this->m, $this->w - $strip - $this->m);
        $top = $h + 36;
        $this->stack([$this->head($this->content->headline ?? $this->content->name, $this->by(66, 78, 0), 32, 2, mixed: true)], $strip, $top, 490, $end - $top - 24);
        $this->stack([$this->body($this->content->subline, 25, 4)], $strip + 530, $top + 10, $this->w - $strip - 530 - $this->m, $end - $top - 34);
    }

    /** Two frames cut together, joined by one bold band. */
    protected function freshCut(): void
    {
        $h = $this->by(752, 1020, $this->h);
        $gridW = $this->wide() ? 760 : $this->w;
        $half = ($gridW - 10) / 2;
        $this->pic(0, 0, 0, $half, $h, focus: [0.35, 0.4]);
        $this->pic(1, $half + 10, 0, $half, $h, focus: [0.65, 0.4]);
        $bandH = $this->by(250, 300, 190);
        $y = $this->by(380, 560, 220);
        $this->rect(0, $y, $gridW - $this->by(110, 110, 70), $bandH, $this->look->accent);
        $this->on($this->look->accent);
        $this->stack([$this->head($this->content->headline ?? $this->content->name, $this->by(128, 150, 82), 44, 2, caps: true, color: $this->ink)],
            $this->m, $y + $this->by(24, 34, 24), $gridW - 2 * $this->m - $this->by(110, 110, 70), $bandH - 48, valign: 'middle');
        $this->on($this->look->paper);
        if ($this->wide()) {
            $this->panel([$this->caps($this->who()), $this->body($this->content->subline, 27, 6, $this->ink)], $gridW + 40, 48, $this->w - $gridW - 88, $this->h - 48, 'column');

            return;
        }
        $this->panel([$this->body($this->content->subline, 28, 1, $this->ink)], $this->m, $h + $this->by(20, 28, 0), $this->w - 2 * $this->m, $this->h - $this->m + 16);
    }

    /** A reply coupon with the three things a supplier needs to know first. */
    protected function openDates(): void
    {
        $wide = $this->wide();
        [$pw, $ph] = [$this->by(360, 420, 330), $this->by(400, 560, 300)];
        $this->pic(0, $this->w - $pw, 0, $pw, $ph);
        $this->stack([
            $this->caps($this->who()),
            $this->head($this->content->headline ?? $this->content->name, $this->by(88, 104, 60), 36, 3),
            $this->body($this->content->subline, $this->by(27, 30, 21), 4),
        ], $this->m, $this->m, $this->w - $pw - 2 * $this->m, $ph - $this->m);
        $end = $this->foot($this->m, $this->h - $this->m, $this->w - 2 * $this->m, rule: false);
        $top = $ph + $this->by(44, 64, 18);
        [$w, $h] = [$this->w - 2 * $this->m, $end - $top - $this->by(36, 56, 16)];
        for ($i = 0; $i < $w; $i += 16) {
            $this->rect($this->m + $i, $top, min(9, $w - $i), 2, $this->muted);
            $this->rect($this->m + $i, $top + $h, min(9, $w - $i), 2, $this->muted);
        }
        for ($i = 0; $i < $h; $i += 16) {
            $this->rect($this->m, $top + $i, 2, min(9, $h - $i), $this->muted);
            $this->rect($this->m + $w, $top + $i, 2, min(9, $h - $i), $this->muted);
        }
        $asks = ['Your date', 'Your venue', 'Number of guests'];
        $left = $this->at($this->m, $w) + 36;
        if ($wide) {
            $each = ($w - 72) / 3;
            foreach ($asks as $i => $ask) {
                $this->one($ask, $left + $i * $each, $top + 20, $each - 24, 19, $this->muted);
                $this->c->rect($left + $i * $each, $top + $h - 24, $each - 24, 1.5, $this->ink);
            }

            return;
        }
        $foot = $this->content->cta === null ? 0 : 62;
        $each = ($h - 40 - $foot) / 3;
        foreach ($asks as $i => $ask) {
            $y = $top + 16 + $i * $each;
            $this->one($ask, $left, $y + $each - 34, 230, 24, $this->muted);
            $this->c->rect($left + 250, $y + $each - 8, $w - 322, 1.5, $this->ink);
        }
        $this->stack([$this->cta('arrow')], $this->m + 36, $top + $h - 56, $w - 72, 44);
    }

    /** Close-ups in tall slices of different lengths. */
    protected function styledDetails(): void
    {
        $wide = $this->wide();
        $area = $wide ? 690 : $this->w;
        $h = $this->by(650, 890, $this->h);
        $slice = ($area - 3 * 12) / 4;
        foreach ([1, 0.86, 0.94, 0.78] as $i => $share) {
            $this->pic($i, $i * ($slice + 12), 0, $slice, $h * $share);
        }
        $items = [
            $this->head($this->content->headline ?? $this->content->name, $this->by(84, 102, 56), 34, $wide ? 3 : 2),
            $this->body($this->content->subline, $this->by(26, 29, 21), $wide ? 4 : 2, gap: 12),
        ];
        $wide ? $this->panel([$this->caps($this->who()), ...$items], $area + 44, 48, $this->w - $area - 92, $this->h - 48)
            : $this->panel($items, $this->m, $h + 28, $this->w - 2 * $this->m, $this->h - $this->m, who: true);
    }

    /** A beauty photo with the offer on a clean card over its corner. */
    protected function glamCall(): void
    {
        $wide = $this->wide();
        $photo = $this->by(200, 200, 430);
        $this->pic(0, $photo, 0, $this->w - $photo, $wide ? $this->h : $this->h - $this->by(190, 220, 0), focus: [0.5, 0.25]);
        [$top, $w] = [$this->by(400, 590, 0), $this->by(640, 680, 590)];
        $this->rect(0, $top, $w, $this->h - $top, $this->look->paper);
        $this->sideline($wide ? null : $this->who(), 110, $top / 2, $top - 80, $this->muted);
        $items = [
            $wide ? $this->caps($this->who()) : null,
            $this->head($this->content->headline ?? $this->content->name, $this->by(80, 96, 54), 34, 3),
            $this->body($this->content->subline, $this->by(27, 30, 21), 2, $this->ink, CardFont::SansSemibold),
            $this->body($this->content->body, $this->by(24, 26, 19), 3, gap: 8),
            $this->price($this->by(46, 54, 34), gap: 18),
            $this->cta('line', gap: 16),
        ];
        if ($wide) {
            $this->panel($items, 48, 48, $w - 88, $this->h - 48);

            return;
        }
        $end = $this->foot($this->m, $this->h - $this->by(48, 56, 0), $this->w - 2 * $this->m, rule: false);
        $this->rect($w, $this->h - $this->by(190, 220, 0), $this->w - $w, 1, $this->look->paper);
        $this->stack($items, $this->m, $top + 48, $w - 2 * $this->m + 24, $end - $top - 72);
    }

    /** The vehicle across the full width, a clear line of type above and the facts below. */
    protected function rideReady(): void
    {
        $wide = $this->wide();
        $room = $this->w - 2 * $this->m;
        $photoY = $this->by(310, 380, 190);
        $photoH = $this->by(330, 480, 220);
        $this->stack([$this->caps($this->who()), $this->head($this->content->headline ?? $this->content->name, $this->by(86, 104, 60), 36, $wide ? 2 : 3)],
            $this->m, $this->m, $room, $photoY - $this->m - 30, valign: 'bottom');
        $this->pic(0, 0, $photoY, $this->w, $photoH, focus: [0.5, 0.6]);
        $this->rect(0, $photoY + $photoH, $this->w * 0.62, 12, $this->look->accent);
        $top = $photoY + $photoH + $this->by(44, 56, 24);
        $end = $this->foot($this->m, $this->h - $this->m + ($wide ? 20 : 0), $wide ? 560 : $room, rule: ! $wide);
        if ($wide) {
            $this->stack([$this->body($this->content->subline, 20, 2, $this->ink, CardFont::SansSemibold), $this->price(34, gap: 8), $this->cta('line', gap: 8)], 660, $top, $this->w - 708, $this->h - $top - 28);

            return;
        }
        $this->stack([$this->body($this->content->subline, 27, 2, $this->ink, CardFont::SansSemibold), $this->body($this->content->body, 23, 4, gap: 8)], $this->m, $top, 520, $end - $top - 24);
        $this->stack([$this->price($this->by(46, 56, 0)), $this->cta('arrow', gap: 16)], 640, $top, $this->w - 640 - $this->m, $end - $top - 24);
    }

    /** String lights over a party photo. */
    protected function seasonGreeting(): void
    {
        $wide = $this->wide();
        [$x, $y] = [$wide ? 640 : $this->m, $this->by(64, 76, 48)];
        [$w, $h] = [$wide ? 512 : $this->w - 2 * $this->m, $this->by(420, 620, 534)];
        $this->pic(0, $x, $y, $w, $h);
        foreach ($wide ? [[-14, 60], [20, 74]] : [[$y - 20, 90], [$y + 40, 130]] as [$from, $drop]) {
            $previous = null;
            for ($i = 0; $i <= 48; $i++) {
                $t = $i / 48;
                $point = [-20 + $t * ($this->w + 40), $from + $drop * 4 * fmod($t * 2, 1) * (1 - fmod($t * 2, 1)) * 0.75];
                if ($previous !== null) {
                    $this->c->line(...[...$previous, ...$point], width: 2.5, color: '#14110C');
                }
                if ($i % 4 === 2) {
                    foreach ([[26, 0.12], [18, 0.2], [9, 1]] as [$radius, $opacity]) {
                        $this->c->circle($point[0], $point[1] + 14, $radius, $opacity === 1 ? '#FFF3CF' : '#FFD98A', $opacity);
                    }
                }
                $previous = $point;
            }
        }
        $items = [
            $this->head($this->content->headline ?? $this->content->name, $this->by(92, 116, 66), 38, $wide ? 4 : 2, mixed: true, color: $this->accent),
            $this->body($this->content->subline, $this->by(28, 32, 22), 3),
            $this->cta('line', gap: 20),
        ];
        $wide ? $this->panel($items, 48, 140, 544, $this->h - 48, valign: 'middle')
            : $this->panel($items, $this->m, $y + $h + 36, $this->w - 2 * $this->m, $this->h - $this->m, 'center', 'center', 'middle', who: true);
    }

    /** A love letter half out of its envelope. */
    protected function valentineNote(): void
    {
        $this->pic(0, 0, 0, $this->w, $this->h);
        [$w, $top] = [$this->by(560, 600, 560), $this->by(120, 200, 36)];
        $x = $this->w - $w - $this->by(70, 80, 60);
        $this->sheet($x - 10, $top + 10, $w + 20, $this->h - $top - $this->by(80, 100, 46), $this->look->accent, -5);
        $this->sheet($x, $top, $w, $this->h - $top - $this->by(60, 80, 30), $this->look->paper);
        $this->panel([
            $this->caps($this->who()),
            $this->head($this->content->headline ?? $this->content->name, $this->by(92, 108, 58), 36, 4, color: $this->accent),
            $this->body($this->content->subline, $this->by(29, 32, 21), 4),
            $this->cta('line', gap: 24),
        ], $x + 48, $top + $this->by(56, 64, 32), $w - 96, $this->h - $this->by(104, 130, 56), $this->wide() ? 'row' : 'column');
    }

    /** Banderitas over the plaza. */
    protected function fiestaFlags(): void
    {
        $wide = $this->wide();
        $colors = [$this->look->accent, $this->look->ink, '#F2A900', self::mix($this->look->accent, '#FFFFFF', 0.55), '#1D7A6B'];
        $width = $wide ? 50 : 60;
        foreach ([[0, 46], [$wide ? 46 : 84, 62]] as $line => [$from, $sag]) {
            $curve = fn (float $x): float => $from + $sag * 4 * ($x / $this->w) * (1 - $x / $this->w);
            for ($i = 0, $x = $line * -24; $x < $this->w; $i++, $x += $width + 8) {
                $this->c->polygon([[$x, $curve($x)], [$x + $width, $curve($x + $width)], [$x + $width / 2, $curve($x + $width / 2) + $width * 1.2]], $colors[($i + $line * 2) % 5]);
            }
            for ($x = 0; $x < $this->w; $x += 20) {
                $this->c->line($x, $curve($x), $x + 20, $curve($x + 20), 3, $this->look->ink);
            }
        }
        $top = $this->by(236, 250, 190);
        $items = [
            $this->head($this->content->headline ?? $this->content->name, $this->by(150, 180, 92), 48, 2, caps: true, color: $this->accent, leading: 1.08),
            $this->body($this->content->subline, $this->by(29, 32, 22), 2, $this->ink, gap: 12),
            $this->cta('bar', gap: 18),
        ];
        if ($wide) {
            $this->pic(0, 720, $top, 480, $this->h - $top);
            $this->panel($items, 48, $top, 630, $this->h - 40);

            return;
        }
        $end = $this->foot($this->m, $this->h - $this->m + 12, $this->w - 2 * $this->m, 'center', false, true);
        $photo = $this->by(240, 440, 0);
        $this->pic(0, 0, $end - $photo - 28, $this->w, $photo, focus: [0.5, 0.5]);
        $this->stack($items, $this->m, $top, $this->w - 2 * $this->m, $end - $photo - $top - 56, 'center', 'middle');
    }

    /** A yearbook page with an oval portrait. */
    protected function graduation(): void
    {
        $inset = $this->by(34, 38, 26);
        $this->frame($inset, $inset, $this->w - 2 * $inset, $this->h - 2 * $inset, 2, $this->accent);
        $tall = $this->tall();
        [$ow, $oh] = [$this->by(400, 480, 320), $this->by(540, 600, 430)];
        [$x, $y] = [$tall ? ($this->w - $ow) / 2 : $this->by(96, 0, 80), $this->by(110, 110, 64)];
        $this->c->polygon(CardCanvas::shape('oval', $this->at($x - 12, $ow + 24), $y - 12, $ow + 24, $oh + 24), $this->accent);
        $this->c->polygon(CardCanvas::shape('oval', $this->at($x - 9, $ow + 18), $y - 9, $ow + 18, $oh + 18), $this->look->paper);
        $this->pic(0, $x, $y, $ow, $oh, 'oval');
        $items = [
            $this->caps($this->who(), $this->accent),
            $this->head($this->content->headline ?? $this->content->name, $this->by(84, 84, 58), 34, $tall ? 2 : 4),
            $this->rule(64),
            $this->body($this->content->subline, $this->by(28, 28, 21), 4),
        ];
        if ($tall) {
            $this->panel($items, 100, $y + $oh + 40, $this->w - 200, $this->h - 84, 'center', 'center', 'middle');

            return;
        }
        $left = $x + $ow + $this->by(64, 0, 60);
        if ($this->wide()) {
            $this->panel($items, $left, 64, $this->w - $left - 70, $this->h - 64, valign: 'middle');

            return;
        }
        $end = $this->foot(80, $this->h - 76, $this->w - 160);
        $this->stack($items, $left, $y, $this->w - $left - 80, $end - $y - 30, valign: 'middle');
    }
}
