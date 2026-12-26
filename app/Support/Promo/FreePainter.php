<?php

namespace App\Support\Promo;

use App\Support\ShareCards\CardCanvas;
use App\Support\ShareCards\CardFont;
use Closure;

/**
 * The free layouts. Text columns are lists of items stacked by flow(): an item whose text is missing is null and
 * takes no space, and a column that is too full shrinks as a whole, so nothing overlaps.
 */
final class FreePainter extends PromoPainter
{
    /** Set once the category is drawn as a label, so the signature does not repeat it. */
    private bool $categoryShown = false;

    /** Hello post: large type beside a photo in an arch, with echoes of the arch behind it. */
    protected function introCard(): void
    {
        $l = $this->look;
        $this->artwork();
        [$ax, $ay, $aw, $ah] = match (true) {
            $this->wide() => [760, 56, 376, 574],
            $this->tall() => [400, 72, 616, 640],
            default => [616, 72, 400, array_filter([$this->content->subline, $this->content->body, $this->content->cta]) === [] ? 756 : 560],
        };
        $step = $this->tall() ? 72 : 28;
        $this->c->polygon(CardCanvas::shape('arch', $ax - $step * 2, $ay + $step * 1.2, $aw, $ah - $step * 1.2), $l->soft);
        $this->c->polygon(CardCanvas::shape('arch', $ax - $step, $ay + $step * 0.6, $aw, $ah - $step * 0.6), $l->accent);
        $this->photo(0, $ax, $ay, $aw, $ah, 'arch');

        $label = $this->category(24, $this->small($l->accent, $l->paper));
        $title = $this->title($this->wide() || $this->tall() ? 80 : 70, 40, $this->tall() ? 3 : 5, $l->ink, 14);
        $about = [
            $this->copy($this->content->subline, 34, 24, 2, CardFont::SansSemibold, $l->ink, 20, 1.25),
            $this->copy($this->content->body, 28, 23, 4, CardFont::Sans, $l->muted, 14, 1.35),
            $this->button($this->content->cta, 28, $l->accent, 22),
        ];
        if ($this->wide()) {
            $this->flow([$label, $title, ...$about], 64, 48, 570, 376);
            $this->identity(64, 444, 590, 160, $l->ink, $l->muted);

            return;
        }
        if ($this->tall()) {
            $this->flow([$label, $title, ...$about], 64, 744, 952, 400, valign: 0.4);
        } else {
            $this->flow([$label, $title], 64, 72, 480, $ah - 20);
            $this->flow($about, 64, 664, 952, 220);
        }
        $this->c->rect(0, $this->h - 180, $this->w, 180, $l->soft);
        $this->identity(64, $this->h - 168, 952, 156, PromoLook::on($l->soft), PromoLook::on($l->soft));
    }

    /** One photo in a mat, like a print on a gallery wall, with a small placard. */
    protected function photoFrame(): void
    {
        $l = $this->look;
        $this->artwork();
        [$x, $y, $w, $h] = match (true) {
            $this->wide() => [72, 72, 660, 486],
            $this->tall() => [84, 84, 912, 850],
            default => [84, 84, 912, 610],
        };
        $this->c->rect($x - 26, $y - 18, $w + 52, $h + 52, '#000000', 0.07);
        $this->c->rect($x - 26, $y - 26, $w + 52, $h + 52, $l->soft);
        $this->c->frame($x - 26, $y - 26, $w + 52, $h + 52, 3, $l->accent);
        $this->photo(0, $x, $y, $w, $h);

        $caption = [
            $this->title(64, $this->wide() ? 30 : 34, 4, $l->ink),
            $this->copy($this->content->subline, 28, 22, 4, CardFont::Sans, $l->muted, 14, 1.3),
        ];
        if ($this->wide()) {
            $bottom = $this->flow($caption, 802, 48, 334, 210, valign: 0);
            $this->c->rect(802, $bottom + 22, 64, 4, $l->accent);
            $this->placard(802, $bottom + 48, 334, 582 - $bottom - 48, $l->ink, $l->muted);

            return;
        }
        $top = $y + $h + 66;
        $space = $this->h - 56 - $top;
        $this->flow($caption, 60, $top, 500, $space, valign: 0);
        $this->c->rect(592, $top + 6, 3, $space - 12, $l->accent);
        $this->placard(624, $top, 396, $space, $l->ink, $l->muted);
    }

    /** Edge-to-edge tiles; the text sits in a tile of its own, never on the photos. */
    protected function photoGrid(): void
    {
        $l = $this->look;
        $this->artwork();
        $gap = 12;
        $photos = max(1, min(4, count($this->content->photos)));
        if ($this->wide()) {
            [$x, $y, $w, $h] = [0, 0, 452, 630];
            $this->mosaic(array_keys(array_fill(0, $photos, 0)), $w + $gap, 0, $this->w - $w - $gap, $h, $gap);
        } else {
            $y = $this->tall() ? 700 : 520;
            $h = $this->h - $y;
            // Three or four photos wrap around the text tile; one or two leave it the full width.
            [$x, $w] = [0, $photos > 2 ? 668 : $this->w];
            $this->mosaic($photos > 1 ? [0, 1] : [0], 0, 0, $this->w, $y - $gap, $gap);
            if ($photos > 2) {
                $rest = $this->w - $w - $gap;
                $each = $photos === 4 ? ($h - $gap) / 2 : $h;
                foreach (range(2, $photos - 1) as $i => $photo) {
                    $this->photo($photo, $w + $gap, $y + $i * ($each + $gap), $rest, $each);
                }
            }
        }
        $on = PromoLook::on($l->accent);
        $this->c->rect($x, $y, $w, $h, $l->accent);
        $pad = $this->wide() ? 44 : 56;
        $foot = $this->wide() ? 290 : 168;
        $this->flow([
            $this->title($this->wide() ? 64 : 84, 36, 4, $on),
            $this->copy($this->content->subline, 30, 22, 4, CardFont::Sans, $on, 16, 1.3),
        ], $x + $pad, $y + $pad, $w - $pad * 2, $h - $pad * 2 - $foot + ($this->wide() ? 12 : 0), valign: 0);
        if ($this->wide()) {
            $this->placard($x + $pad, $y + $h - $pad - $foot + 12, $w - $pad * 2, $foot, $on, $on, valign: 1);
        } else {
            $this->identity($x + $pad, $y + $h - $foot - 36, $w - $pad * 2, $foot, $on, $on);
        }
    }

    /** A service as an offer: photo cut on a slant, price tag on the edge, details below. */
    protected function serviceSpotlight(): void
    {
        $l = $this->look;
        $this->artwork();
        $c = $this->content;
        $text = [
            $this->category(24, $this->small($l->accent, $l->paper)),
            $this->title($this->wide() ? 68 : 80, 36, $this->wide() ? 4 : 2, $l->ink, 10),
            $this->copy($c->subline, 32, 23, 2, CardFont::SansSemibold, $l->ink, 18, 1.25),
            $this->copy($c->body, 27, 22, $this->tall() ? 5 : 3, CardFont::Sans, $l->muted, 12, 1.33),
            $this->button($c->cta, 28, $l->ink, 20, 12),
        ];
        if ($this->wide()) {
            $this->c->polygon([[640, 0], [690, 0], [580, 630], [530, 630]], $l->accent);
            $this->cut([[690, 0], [1200, 0], [1200, 630], [580, 630]], 580, 0, 620, 630);
            $this->flow($text, 64, 48, 500, 376);
            $this->identity(64, 444, 440, 160, $l->ink, $l->muted, logo: false);
            $this->price(1200, 500, 460);

            return;
        }
        $deep = $this->tall() ? 690 : 500;
        $this->c->polygon([[0, $deep], [1080, $deep - 130], [1080, $deep - 90], [0, $deep + 40]], $l->accent);
        $this->cut([[0, 0], [1080, 0], [1080, $deep - 130], [0, $deep]], 0, 0, 1080, $deep);
        $this->price(1080, $deep - 96, 620);
        $top = $deep + ($c->price === null ? 60 : 76);
        $this->flow($text, 64, $top, 952, $this->h - 214 - $top);
        $this->c->rect(64, $this->h - 190, 952, 2, $l->muted, 0.35);
        $this->identity(64, $this->h - 180, 952, 156, $l->ink, $l->muted);
    }

    /** Wall calendar: picture page above, date page below, rings on top. */
    protected function bookingNotice(): void
    {
        $l = $this->look;
        $on = PromoLook::on($l->accent);
        $this->c->rect(0, 0, $this->w, $this->h, $l->accent);
        $this->artwork();
        [$x, $y, $w, $h] = $this->wide() ? [56, 52, 1088, 390] : [72, 80, 936, $this->h - 288];
        $this->c->rect($x + 10, $y + 14, $w, $h, '#000000', 0.16);
        $this->c->rect($x, $y, $w, $h, $l->paper);
        if ($this->wide()) {
            $this->photo(0, $x, $y, 420, $h);
            [$sx, $sy, $sw, $sh] = [$x + 420, $y, $w - 420, $h];
        } else {
            $photo = $this->tall() ? 470 : 330;
            $this->photo(0, $x, $y, $w, $photo);
            [$sx, $sy, $sw, $sh] = [$x, $y + $photo, $w, $h - $photo];
        }
        $this->c->rect($sx, $sy, $this->wide() ? 8 : $sw, $this->wide() ? $sh : 8, $l->soft);
        for ($i = 0, $rings = $this->wide() ? 14 : 12; $i < $rings; $i++) {
            $cx = $x + 44 + $i * ($w - 88) / ($rings - 1);
            $this->c->circle($cx, $y + 20, 10, $l->ink);
            $this->c->polygon(CardCanvas::shape('rounded', $cx - 5, $y - 24, 10, 48, 5), $l->ink);
            $this->c->polygon(CardCanvas::shape('rounded', $cx - 3, $y - 21, 3, 40, 1.5), '#FFFFFF', 0.55);
        }
        $rows = $this->tall() ? 3 : 2;
        $this->flow([
            $this->title($this->wide() ? 68 : 92, 38, 2, $l->ink),
            $this->copy($this->content->subline, 30, 23, 2, CardFont::Sans, $l->muted, 16, 1.28),
            $this->days($rows, $this->wide() ? 34 : 46),
            $this->button($this->content->cta, 28, $l->accent, 24),
        ], $sx + 48, $sy + 44, $sw - 96, $sh - 68, 'center');
        $this->identity($x, $this->h - ($this->wide() ? 174 : 188), $w, 160, $on, $on, split: true);
    }

    /** A package as an admission ticket: name and price on top, inclusions under the tear line. */
    protected function packageList(): void
    {
        $l = $this->look;
        $c = $this->content;
        $this->c->rect(0, 0, $this->w, $this->h, $l->soft);
        $this->artwork();
        [$x, $w, $bottom, $most] = match (true) {
            $this->wide() => [330, 814, 442, 418],
            $this->tall() => [64, 952, 1130, 830],
            default => [64, 952, 868, 780],
        };
        $inner = $w - 112;
        $price = $c->price === null ? null : $this->offer($this->wide() ? 44 : 60, $this->wide() ? 20 : 30, $this->wide() ? 2 : 1, $this->on3($l->accent, $l->paper), 16);
        $head = [
            $this->title($this->wide() ? 54 : 76, $this->wide() ? 30 : 34, 2, $l->ink),
            $this->copy($c->subline, 28, 22, 2, CardFont::Sans, $l->muted, 14, 1.28),
            $this->wide() ? null : $price,
        ];
        $button = $this->button($c->cta, $this->wide() ? 24 : 28, $l->accent, $this->wide() ? 16 : 28, 10);
        $body = array_filter([
            $this->checks($c->details, $this->wide() ? 28 : 34, $this->wide() ? 18 : 23),
            $this->wide() ? $this->beside($button, $price) : $button,
        ]);
        [$pad, $stub] = $this->wide() ? [28, 24] : [38, 32];
        $edges = $pad * 2 + ($body === [] ? 0 : $stub * 2);
        $room = $most - $edges;
        [$headHeight] = $this->lay($head, $inner, $room * ($body === [] ? 1 : ($this->wide() ? 0.36 : 0.5)), 'left');
        [$bodyHeight] = $this->lay($body, $inner, $room - $headHeight, 'left');
        $height = $headHeight + $bodyHeight + $edges;
        $top = $bottom - $height;
        // The ticket is only as tall as its text, so the photo takes the space that is left.
        $this->wide() ? $this->photo(0, 0, 0, 480, 630) : $this->photo(0, 0, 0, 1080, max(300, $top + 150));
        $tear = $body === [] ? null : $top + $pad + $headHeight + $stub;
        $this->c->polygon($this->ticket($x + 6, $top + 10, $w, $height, $tear === null ? null : $tear + 10), '#000000', 0.14);
        $this->c->polygon($this->ticket($x, $top, $w, $height, $tear), $l->paper);
        $this->flow($head, $x + 56, $top + $pad, $inner, $headHeight + 1, valign: 0);
        if ($tear !== null) {
            for ($dash = $x + 44; $dash < $x + $w - 50; $dash += 22) {
                $this->c->rect($dash, $tear - 1.5, 12, 3, $l->muted, 0.6);
            }
            $this->flow($body, $x + 56, $tear + $stub, $inner, $bodyHeight + 1, valign: 0);
        }
        $on = PromoLook::on($l->soft);
        $this->wide()
            ? $this->identity(516, 460, 628, 156, $on, $on)
            : $this->identity(64, $this->h - 186, 952, 160, $on, $on);
    }

    /** Oversized business card: every way to reach the supplier in large rows. */
    protected function contactCard(): void
    {
        $l = $this->look;
        $c = $this->content;
        $this->artwork();
        $rows = [...array_map(fn (string $line) => [$this->channel($line), $line], $c->contacts)];
        if ($c->location !== null) {
            $rows[] = ['pin', $c->location];
        }
        $bare = $rows === [] && $c->url === null;
        $on = PromoLook::on($l->accent);
        if ($this->wide()) {
            $block = [0, 0, 520, 420];
            $picture = $bare ? [520, 0, 680, 630] : [0, 420, 520, 210];
            $area = [576, 24, 568, 582];
            $bare && $block[3] = 630;
        } else {
            $height = $bare ? $this->h * 0.5 : ($this->tall() ? 600 : 420);
            $block = [0, 0, $bare ? $this->w : 620, $height];
            $picture = $bare ? [0, $height, $this->w, $this->h - $height] : [620, 0, 460, $height];
            $area = [64, $height + 16, 952, $this->h - $height - 40];
        }
        $this->c->rect(...[...$block, $l->accent]);
        $this->photo(0, ...$picture);
        [$bx, $by, $bw, $bh] = $block;
        $logo = $c->logo === null ? 0 : ($this->wide() ? 72 : 92);
        $this->logo($bx + 56, $by + 48, $logo, $on);
        $this->flow([
            mb_strlen((string) $c->headline) > 30 ? $this->copy($c->headline, 28, 22, 2, CardFont::SansBold, $on) : $this->tag($c->headline, 26, $on),
            $this->copy($c->name, $bare ? 130 : ($this->wide() ? 60 : 76), 34, 3, $this->face($c->name), $on, 10, 1.1),
            $this->copy($c->subline, 28, 22, 3, CardFont::Sans, $on, 12, 1.28),
            $this->copy($c->category, 26, 22, 1, CardFont::SansSemibold, $on, 24),
        ], $bx + 56, $by + 48 + ($logo ? $logo + 20 : 0), $bw - 104, $bh - 92 - ($logo ? $logo + 20 : 0), valign: $logo ? 1 : 0.5);
        if ($bare) {
            $this->credit($bx + 56, $by + $bh - 72, 20, $on);

            return;
        }

        [$x, $y, $w, $h] = $area;
        $foot = $c->url === null ? 48 : 172;
        $edge = $this->h - $foot - 12;
        $space = $edge - $y - 16;
        $each = min(136, $space / max(1, count($rows)));
        $y += max(0, ($space - $each * count($rows)) / 2);
        foreach ($rows as $i => [$icon, $line]) {
            $this->icon($icon, $x + 32, $y + $each / 2, 32);
            $fit = $this->c->fit($line, $w - 92, 1, 44, 28, CardFont::SansSemibold);
            if (str_ends_with($fit['lines'][0], '…')) {
                // Addresses have no spaces, so they break before the page or mail name.
                $fit = $this->c->fit(str_replace(['/', '@'], ['/ ', ' @'], $line), $w - 92, 2, min(34, $each * 0.4), 16, CardFont::SansSemibold);
            }
            $this->flow([$this->copy(implode(' ', $fit['lines']), $fit['size'], $fit['size'], 2, CardFont::SansSemibold, $l->ink)], $x + 92, $y, $w - 92, $each);
            if ($i < count($rows) - 1) {
                $this->c->rect($x, $y + $each - 1, $w, 2, $l->muted, 0.28);
            }
            $y += $each;
        }
        $soft = PromoLook::on($l->soft);
        $this->c->rect($bx + ($this->wide() ? $bw : 0), $edge, $this->w, $this->h - $edge, $l->soft);
        if ($c->url === null) {
            $this->credit($x, $edge + 18, 22, $soft);

            return;
        }
        $qr = $this->c->qrSize($c->url);
        $this->qr($x, $edge + ($this->h - $edge - $qr) / 2);
        $this->flow([$this->copy('Scan to see our profile', 34, 24, 1, CardFont::SansBold, $soft)], $x + $qr + 28, $this->h - 142, $w - $qr - 28, 60, valign: 1);
        $this->credit($x + $qr + 28, $this->h - 74, 24, $soft);
    }

    /** Large photo off the edge with a second one laid over its corner. */
    protected function newWork(): void
    {
        $l = $this->look;
        $this->artwork();
        $inset = $this->hasPhoto(1);
        $text = [
            $this->category(24, $this->small($l->accent, $l->paper)),
            $this->title($this->wide() ? 64 : 76, 34, 4, $l->ink, 10),
            $this->copy($this->content->subline, 28, 22, 4, CardFont::Sans, $l->muted, 16, 1.3),
        ];
        if ($this->wide()) {
            $this->c->rect(0, 0, 40, 630, $l->accent);
            $this->photo(0, 40, 0, 610, 630);
            if ($inset) {
                $this->overlay(1, 540, 356, 224, 224);
            }
            $this->flow($text, 706, 48, 430, 270, valign: 0.4);
            $x = $inset ? 802 : 706;
            $this->placard($x, 340, 1136 - $x, 254, $l->ink, $l->muted);

            return;
        }
        $main = $this->tall() ? 800 : 590;
        $this->c->rect(0, 0, 176, $main * 0.72, $l->accent);
        $this->photo(0, 176, 0, 904, $main);
        $this->logo(48, 48, 80, PromoLook::on($l->accent));
        $size = $this->tall() ? 400 : 340;
        if ($inset) {
            $this->overlay(1, 64, $main - 130, $size, $size);
        }
        $x = $inset ? 64 + $size + 52 : 64;
        $foot = $this->h - 186;
        $this->flow($text, $x, $main + 34, 1016 - $x, $foot - $main - 60);
        $this->identity(64, $foot, 952, 160, $l->ink, $l->muted, logo: false, split: ! $inset);
    }

    /** Greeting with a wreath around the photo: string lights on dark paper, fiesta flags on light paper. */
    protected function seasonGreeting(): void
    {
        $l = $this->look;
        $this->artwork();
        $dark = PromoLook::on($l->paper) === '#FFFFFF';
        $dark ? $this->lights() : $this->flags();
        [$cx, $cy, $r] = match (true) {
            $this->wide() => [300, 372, 176],
            $this->tall() => [540, 430, 236],
            default => [540, 356, 178],
        };
        $this->wreath($cx, $cy, $r);
        $this->photo(0, $cx - $r, $cy - $r, $r * 2, $r * 2, 'circle');
        $text = [
            $this->title($this->tall() ? 116 : 84, $this->wide() ? 34 : 40, $this->wide() ? 3 : 2, $l->ink, leading: 1.1),
            $this->copy($this->content->subline, 30, 23, 3, CardFont::Sans, $l->muted, 16, 1.28),
            $this->button($this->content->cta, 27, $l->accent, 20),
        ];
        if ($this->wide()) {
            $this->flow($text, 576, 130, 560, 300);
            $this->identity(576, 446, 560, 160, $l->ink, $l->muted, logo: false);

            return;
        }
        $top = $cy + $r + 74;
        $this->flow($text, 90, $top, 900, $this->h - 206 - $top, 'center');
        $this->c->rect(0, $this->h - 184, $this->w, 184, $l->soft);
        $on = PromoLook::on($l->soft);
        $this->identity(64, $this->h - 172, 952, 160, $on, $on, split: true);
    }

    /** Printed menu with a ruled border beside the photo on a plate. */
    protected function menuBoard(): void
    {
        $l = $this->look;
        $c = $this->content;
        $this->artwork();
        $intro = [
            $this->title($this->wide() ? 56 : 80, 32, 4, $l->ink, leading: 1.12),
            $this->ornament(),
            $this->copy($c->subline, 27, 22, 4, CardFont::Sans, $l->muted, 14, 1.3),
        ];
        $list = array_map(fn (string $line, int $i) => $this->copy($line, 32, 21, 2, CardFont::SansSemibold, $l->ink, $i === 0 ? 32 : 16, 1.2), $c->details, array_keys($c->details));
        $offer = [
            $this->offer(48, 26, 2, $this->on3($l->accent, $l->paper), 32),
            $this->button($c->cta, 26, $l->accent, 20),
        ];
        if ($this->wide()) {
            $this->plate(180, 290, 230);
            $this->border(476, 36, 676, 396);
            if ($list === []) {
                $this->flow([...$intro, ...$offer], 520, 64, 588, 340, 'center');
            } else {
                $this->flow([...$intro, ...$offer], 496, 64, 300, 340, 'center');
                $this->c->rect(805, 78, 2, 312, $l->accent);
                $this->flow($list, 820, 64, 304, 340, 'center');
            }
            $this->identity(476, 450, 676, 156, $l->ink, $l->muted);

            return;
        }
        if ($this->tall()) {
            $this->plate(540, 214, 250);
            $this->border(64, 516, 952, 630);
            $this->flow([...$intro, ...$list, ...$offer], 130, 552, 820, 558, 'center');
            $this->identity(64, 1168, 952, 156, $l->ink, $l->muted);

            return;
        }
        $this->border(48, 48, 560, 984);
        $this->flow([...$intro, ...$list, ...$offer], 92, 92, 472, 896, 'center');
        $this->plate(886, 324, 230);
        $this->logo(656, 640, 80, $l->accent);
        $this->placard(656, $c->logo === null ? 690 : 742, 368, $c->logo === null ? 342 : 290, $l->ink, $l->muted, valign: 1);
    }

    /** Gig poster: huge capitals under stage beams, with a level meter along the edge. */
    protected function stagePoster(): void
    {
        $l = $this->look;
        $c = $this->content;
        $this->artwork();
        $strip = $this->wide() ? 176 : 190;
        $stage = $this->h - $strip;
        $upper = $c->headline === null ? null : mb_strtoupper($c->headline);
        $text = [
            $this->category(26, $this->small($l->accent, $l->paper)),
            $this->copy($upper ?? mb_strtoupper($c->name), $this->wide() ? 118 : 176, 40, 4, $this->face($upper), $l->ink, 14 + $this->rise($upper) * 1.5, 1.16),
            $this->copy($c->subline, 32, 24, 3, CardFont::SansSemibold, $l->ink, 18, 1.25),
            $this->button($c->cta, 30, $l->accent, 22, 0),
        ];
        if ($this->hasPhoto()) {
            $this->c->photo($c->photos[0], CardCanvas::shape('rect', 0, 0, $this->w, $stage), 0, 0, $this->w, $stage);
            $this->c->rect(0, 0, $this->w, $stage, $l->paper, 0.2);
        }
        foreach ([[0.1, -0.12, 0.24], [0.36, 0.2, 0.5], [0.64, 0.5, 0.8], [0.9, 0.76, 1.12]] as $i => [$from, $left, $right]) {
            $this->c->polygon([[$this->w * $from - 10, 0], [$this->w * $from + 10, 0], [$this->w * $right, $stage], [$this->w * $left, $stage]], $i % 2 ? $l->ink : $l->accent, 0.17);
        }
        // Solid enough behind the type that any photo stays readable.
        if ($this->wide()) {
            $this->c->gradient(0, 0, 640, $stage, $l->paper, $l->paper, across: true, fromOpacity: 0.86, toOpacity: 0.8);
            $this->c->gradient(640, 0, 420, $stage, $l->paper, $l->paper, across: true, fromOpacity: 0.8, toOpacity: 0);
        } else {
            $solid = $this->lay($text, 952, 520, 'left')[0] + 84;
            $this->c->gradient(0, $stage - $solid - 240, $this->w, 240, $l->paper, $l->paper, fromOpacity: 0, toOpacity: 0.8);
            $this->c->rect(0, $stage - $solid, $this->w, $solid, $l->paper, 0.8);
        }
        $this->c->rect(0, $stage, $this->w, $strip, $l->paper);
        for ($i = 0, $bars = (int) ($this->w / 20); $i < $bars; $i++) {
            $height = 8 + 26 * abs(sin($i * 0.9) * cos($i * 0.37));
            $this->c->rect($i * 20 + 3, $stage - $height, 14, $height, $l->accent);
        }
        $this->wide()
            ? $this->flow($text, 64, 40, 640, $stage - 92)
            : $this->flow($text, 64, $stage - 580, 952, 520, valign: 1);
        $this->identity(64, $stage + 12, $this->w - 128, $strip - 24, $l->ink, $l->muted, split: true);
    }

    // Type and small parts.

    /** The display font, or another one when it lacks a sign in the text. */
    private function face(?string $text): CardFont
    {
        return self::readableFace($this->look->font, (string) $text);
    }

    /** Small type needs 4.5:1, which an accent picked by the supplier may not have. */
    private function small(string $color, string $background): string
    {
        return PromoLook::contrast($color, $background) >= 4.5 ? $color : PromoLook::on($background);
    }

    private function on3(string $color, string $background): string
    {
        return PromoLook::readable($color, $background, PromoLook::on($background));
    }

    /** Fill for buttons and ticks on paper; an accent that would vanish there gives way to the ink. */
    private function solid(string $fill): string
    {
        return PromoLook::contrast($fill, $this->look->paper) < 1.3 ? $this->look->ink : $fill;
    }

    /**
     * Draws items below each other inside a box and returns the y below the last one.
     *
     * @param  array<array{float, Closure}|null>  $items
     * @param  float  $valign  where the column sits when there is room left: 0 top, 1 bottom
     */
    private function flow(array $items, float $x, float $y, float $w, float $h, string $align = 'left', float $valign = 0.5): float
    {
        [$height, $parts] = $this->lay($items, $w, $h, $align);
        $y += max(0, $h - $height) * $valign;
        foreach ($parts as [$offset, $draw]) {
            $draw($x, $y + $offset);
        }

        return $y + $height;
    }

    /**
     * Shrinks everything together first; when that is not enough, running text loses lines and contacts drop out.
     *
     * @param  array<array{float, Closure}|null>  $items  gap above, then fn (width, align, scale, cut) giving height and drawing
     * @return array{float, list<array{float, Closure}>} total height, then each part's offset and drawing
     */
    private function lay(array $items, float $w, float $h, string $align): array
    {
        $items = array_filter($items);
        [$scale, $cut] = [1.0, 0];
        while (true) {
            [$y, $parts] = [0, []];
            foreach ($items as [$gap, $make]) {
                $made = $make($w, $align, $scale, $cut);
                if ($made === null) {
                    continue;
                }
                $y += $parts === [] ? 0 : $gap * $scale;
                $parts[] = [$y, $made[1]];
                $y += $made[0];
            }
            if ($y <= $h || $cut === 4) {
                return [$y, $parts];
            }
            $scale > 0.4 ? $scale -= 0.05 : $cut++;
        }
    }

    /** @return array{float, Closure}|null */
    private function copy(?string $text, float $max, float $min, int $lines, CardFont $font, string $color, float $gap = 0, float $leading = 1.2): ?array
    {
        return $text === null ? null : [$gap, function (float $w, string $align, float $scale, int $cut) use ($text, $max, $min, $lines, $font, $color, $leading): array {
            $lines = in_array($font, [CardFont::Sans, CardFont::SansSemibold], true) ? max(1, $lines - $cut) : $lines;
            $fit = $this->balanced($text, $w, $lines, max($min, $max * (in_array($font, [CardFont::Sans, CardFont::SansSemibold], true) ? self::ease($scale) : $scale)), $min, $font);
            $size = $fit['size'];

            return [$size * (1.06 + (count($fit['lines']) - 1) * $leading), function (float $x, float $y) use ($fit, $size, $w, $align, $font, $color, $leading): void {
                foreach ($fit['lines'] as $i => $line) {
                    $this->c->text($line, match ($align) {
                        'center' => $x + $w / 2, 'right' => $x + $w, default => $x + $this->nudge($line, $size, $font, $align)
                    }, $y + $i * $size * $leading, $size, $font, $color, align: $align);
                }
            }];
        }];
    }

    /** The headline in the display font; the business name stands in when there is none. */
    private function title(float $max, float $min, int $lines, string $color, float $gap = 0, float $leading = 1.14): array
    {
        $text = $this->content->headline ?? $this->content->name;
        // A name alone has to carry the space of the missing lines.
        $max *= $this->content->headline === null ? 1.7 : 1;

        return $this->copy($text, $max, $min, $lines, $this->face($text), $color, $gap + $this->rise($text), $leading);
    }

    /** Anton's capitals rise above the line, so the space over them has to be larger. */
    private function rise(?string $text): float
    {
        return $this->face($text) === CardFont::Poster ? 16 : 0;
    }

    /** The price, with an old price in brackets set smaller. */
    private function offer(float $max, float $min, int $lines, string $color, float $gap): ?array
    {
        $price = $this->content->price;

        return $price === null ? null : [$gap, function (float $w, string $align, float $scale, int $cut) use ($price, $max, $min, $lines, $color): array {
            $noted = $this->notedPrice($price, $w, $lines, max($min, $max * $scale), $min);
            if ($noted === null) {
                return $this->copy($price, $max, $min, $lines, CardFont::SansBold, $color)[1]($w, $align, $scale, $cut);
            }

            return [$noted['height'], fn (float $x, float $y) => $this->drawPrice($noted, $x + $w * ['left' => 0, 'center' => 0.5, 'right' => 1][$align], $y, $color, $align)];
        }];
    }

    /** Lines of about equal length, so no single word is left on the last line. */
    private function balanced(string $text, float $width, int $lines, float $max, float $min, CardFont $font): array
    {
        $fit = $this->c->fit($text, $width, $lines, $max, $min, $font);
        foreach (count($fit['lines']) > 1 ? [0.92, 0.84, 0.76, 0.68, 0.6, 0.52] : [] as $share) {
            $try = $this->c->fit($text, $width * $share, count($fit['lines']), $fit['size'], $fit['size'], $font);
            if (implode(' ', $try['lines']) !== $text) {
                break;
            }
            $fit = $try;
        }

        return $fit;
    }

    /** @return array{float, Closure}|null */
    private function tag(?string $text, float $size, string $color, float $gap = 0): ?array
    {
        return $text === null ? null : [$gap, fn (float $w, string $align) => [$size * 1.15,
            fn (float $x, float $y) => $this->label($text, $align === 'center' ? $x + $w / 2 : $x, $y, $w, $size, $color, $align)]];
    }

    /** @return array{float, Closure}|null */
    private function category(float $size, string $color): ?array
    {
        $this->categoryShown = true;

        return $this->tag($this->content->category, $size, $color);
    }

    /** @return array{float, Closure}|null */
    private function button(?string $text, float $max, string $fill, float $gap, ?float $radius = null): ?array
    {
        return $text === null ? null : [$gap, function (float $w, string $align, float $scale) use ($text, $max, $fill, $radius): array {
            $fill = $this->solid($fill);
            $pad = $w < 360 ? 20 : 32;
            $fit = $this->c->fit($text, $w - $pad * 2, 1, max(22, $max * $scale), 15, CardFont::SansBold);
            $height = $fit['size'] * 2.1;
            $width = $this->c->measure($fit['lines'][0], $fit['size'], CardFont::SansBold) + $pad * 2;

            return [$height, function (float $x, float $y) use ($fit, $height, $width, $w, $align, $fill, $radius, $pad): void {
                $left = $align === 'center' ? $x + ($w - $width) / 2 : $x;
                $this->c->polygon(CardCanvas::shape($radius === 0.0 ? 'rect' : 'rounded', $left, $y, $width, $height, $radius ?? $height / 2), $fill);
                $this->c->text($fit['lines'][0], $left + $pad, $y + $height / 2 - $fit['size'] * 0.52, $fit['size'], CardFont::SansBold, PromoLook::on($fill));
            }];
        }];
    }

    /** Two items on one row, the second at the right edge. */
    private function beside(?array $first, ?array $second): ?array
    {
        if ($first === null || $second === null) {
            return $first ?? $second;
        }

        return [$first[0], function (float $w, string $align, float $scale, int $cut) use ($first, $second): array {
            $half = ($w - 24) / 2;
            [[$a, $drawFirst], [$b, $drawSecond]] = [$first[1]($half, 'left', $scale, $cut), $second[1]($half, 'right', $scale, $cut)];
            $height = max($a, $b);

            return [$height, function (float $x, float $y) use ($a, $b, $height, $half, $drawFirst, $drawSecond): void {
                $drawFirst($x, $y + ($height - $a) / 2);
                $drawSecond($x + $half + 24, $y + ($height - $b) / 2);
            }];
        }];
    }

    /**
     * Inclusions with ticks, in two columns from the fourth on.
     *
     * @param  list<string>  $details
     * @return array{float, Closure}|null
     */
    private function checks(array $details, float $max, float $min): ?array
    {
        return $details === [] ? null : [0, function (float $w, string $align, float $scale, int $cut) use ($details, $max, $min): array {
            $columns = count($details) > 3 || $this->wide() && count($details) > 1 ? 2 : 1;
            $space = ($w - ($columns - 1) * 36) / $columns;
            $fits = fn (float $size) => array_map(fn (string $line) => $this->c->fit($line, $space - 48, $cut > 1 ? 1 : 2, $size, $min, CardFont::SansSemibold), $details);
            $size = min(array_column($fits(max($min, $max * $scale)), 'size'));
            $rows = array_chunk($fits($size), $columns);
            $gap = $size * 0.62;
            $tops = [];
            $y = 0;
            foreach ($rows as $row) {
                $tops[] = $y;
                $y += max(array_map(fn (array $fit) => count($fit['lines']), $row)) * $size * 1.18 + $gap;
            }

            return [$y - $gap, function (float $x, float $top) use ($rows, $tops, $size, $space): void {
                foreach ($rows as $r => $row) {
                    foreach ($row as $column => $fit) {
                        [$left, $y] = [$x + $column * ($space + 36), $top + $tops[$r]];
                        $this->tick($left + 15, $y + $size * 0.56, 15);
                        foreach ($fit['lines'] as $i => $line) {
                            $this->c->text($line, $left + 46, $y + $i * $size * 1.18, $size, CardFont::SansSemibold, $this->look->ink);
                        }
                    }
                }
            }];
        }];
    }

    private function tick(float $cx, float $cy, float $r): void
    {
        $fill = $this->solid($this->look->accent);
        $this->c->circle($cx, $cy, $r, $fill);
        $this->c->polygon(array_map(fn (array $p) => [$cx + $p[0] * $r, $cy + $p[1] * $r], [[-0.52, 0.02], [-0.34, -0.17], [-0.1, 0.09], [0.36, -0.38], [0.54, -0.2], [-0.1, 0.46]]), PromoLook::on($fill));
    }

    /**
     * Name, category, place and contacts as a column. The name is left out where it already is the
     * headline, unless nothing else would be left.
     *
     * @return list<array{float, Closure}|null>
     */
    private function details(string $ink, string $muted): array
    {
        $c = $this->content;
        $meta = implode("\u{A0}· ", array_filter([$this->categoryShown ? null : $c->category, $c->location]));

        return [
            $c->headline === null && ($meta !== '' || $c->contacts !== []) ? null : $this->copy($c->name, 36, 22, 3, CardFont::SansBold, $ink, 0, 1.12),
            $this->copy($meta === '' ? null : $meta, 25, 19, 2, CardFont::Sans, $muted, 5),
            ...array_map(fn (string $line, int $i) => $this->contact($line, $ink, count($c->contacts) - $i), $c->contacts, array_keys($c->contacts)),
        ];
    }

    /** One whole contact line, or nothing: a cut-off address or number is of no use. */
    private function contact(string $line, string $ink, int $order): array
    {
        [$gap, $make] = $this->copy($line, 27, 18, 1, CardFont::SansSemibold, $ink, 5);

        return [$gap, fn (float $w, string $align, float $scale, int $cut) => $cut >= $order || $this->c->measure($line, 18, CardFont::SansSemibold) > $w
            ? null : $make($w, $align, $scale, $cut)];
    }

    /** Signature across the picture: logo, details, QR code with the foreventsPh credit under it. Split sets the contacts beside the name. */
    private function identity(float $x, float $y, float $w, float $h, string $ink, string $muted, bool $logo = true, bool $split = false): void
    {
        $qr = $this->content->url === null ? 0 : $this->c->qrSize($this->content->url);
        if ($qr > 0) {
            $top = $y + max(0, ($h - $qr - 24) / 2);
            $this->qr($x + $w - $qr, $top);
            $this->credit($x + $w - $qr / 2, $top + $qr + 4, 18, $ink, 'center');
        } else {
            $this->credit($x + $w, $y + $h / 2 - 10, 20, $muted, 'right');
        }
        $left = 0;
        $mark = $w < 700 ? 72 : 96;
        if ($logo && $this->logo($x + 2, $y + ($h - $mark) / 2, $mark, $this->look->accent)) {
            $left = $mark + 26;
        }
        $details = $this->details($ink, $muted);
        $space = $w - $left - ($qr > 0 ? $qr : 132) - 24;
        $half = ($space - 44) / 2;
        $longest = max([0, ...array_map(fn (string $line) => $this->c->measure($line, 18, CardFont::SansSemibold), $this->content->contacts)]);
        if ($split && $longest > 0 && $longest <= $half && $this->content->headline !== null) {
            $this->flow(array_slice($details, 0, 2), $x + $left, $y, $half, $h);
            $this->flow(array_slice($details, 2), $x + $left + $half + 44, $y, $half, $h);
            $this->c->rect($x + $left + $half + 20, $y + $h * 0.2, 2, $h * 0.6, $ink, 0.35);

            return;
        }
        $this->flow($details, $x + $left, $y, $space, $h);
    }

    /** Signature for a narrow column: details above, QR code and credit below. */
    private function placard(float $x, float $y, float $w, float $h, string $ink, string $muted, float $valign = 0): void
    {
        $qr = $this->content->url === null ? 0 : $this->c->qrSize($this->content->url);
        $foot = $qr > 0 ? $qr : 24;
        $bottom = $this->flow($this->details($ink, $muted), $x, $y, $w, $h - $foot - 16, valign: $valign);
        $top = $valign > 0 ? $y + $h - $foot : min($y + $h - $foot, $bottom + 18);
        if ($qr > 0) {
            $this->qr($x, $top);
            $this->credit($x + $qr + 16, $top + $qr - 26, 20, $ink);
        } else {
            $this->credit($x, $top, 20, $muted);
        }
    }

    // Pictures and ornaments.

    /** @param list<array{float, float}> $points photo 0 cut to a free shape */
    private function cut(array $points, float $x, float $y, float $w, float $h): void
    {
        if ($this->hasPhoto()) {
            $this->c->photo($this->content->photos[0], $points, $x, $y, $w, $h);

            return;
        }
        $this->c->polygon($points, $this->look->soft);
        $size = min($w, $h) * 0.5;
        $this->c->text(mb_strtoupper(mb_substr($this->content->name, 0, 1)), $x + $w / 2, $y + $h / 2 - $size * 0.6, $size, CardFont::Serif, $this->on3($this->look->accent, $this->look->soft), align: 'center');
    }

    /** @param list<int> $photos one to four photo numbers */
    private function mosaic(array $photos, float $x, float $y, float $w, float $h, float $gap): void
    {
        $first = count($photos) === 1 ? $w : round(($w - $gap) * 0.58);
        $second = $w - $first - $gap;
        $half = ($h - $gap) / 2;
        $boxes = match (count($photos)) {
            1 => [[$x, $y, $w, $h]],
            2 => [[$x, $y, $first, $h], [$x + $first + $gap, $y, $second, $h]],
            3 => [[$x, $y, $first, $h], [$x + $first + $gap, $y, $second, $half], [$x + $first + $gap, $y + $half + $gap, $second, $half]],
            default => [[$x, $y, $first, $half], [$x + $first + $gap, $y, $second, $half], [$x, $y + $half + $gap, $second, $half], [$x + $second + $gap, $y + $half + $gap, $first, $half]],
        };
        foreach ($photos as $i => $photo) {
            $this->photo($photo, ...$boxes[$i]);
        }
    }

    /** A photo with a paper edge and a highlight block behind its corner. */
    private function overlay(int $index, float $x, float $y, float $w, float $h): void
    {
        $this->c->rect($x - 26, $y + $h - 70, 96, 96, $this->look->accent);
        $this->c->rect($x - 12, $y - 12, $w + 24, $h + 24, $this->look->paper);
        $this->photo($index, $x, $y, $w, $h);
    }

    /** Price tag that runs off the right edge, with a notched left side. */
    private function price(float $right, float $cy, float $width): void
    {
        if ($this->content->price === null) {
            return;
        }
        $noted = $this->notedPrice($this->content->price, $width - 120, 2, 54, 30);
        if ($noted !== null) {
            $height = $noted['height'] + 44;
            [$x, $y] = [$right - $noted['width'] - 120, $cy - $height / 2];
            $this->tagShape($x, $y, $right, $height);
            $this->drawPrice($noted, $x + 64, $y + 20, PromoLook::on($this->look->ink), 'left');

            return;
        }
        $fit = $this->balanced($this->content->price, $width - 120, 2, 54, 30, CardFont::SansBold);
        $lines = $fit['lines'];
        $wide = max(array_map(fn (string $line) => $this->c->measure($line, $fit['size'], CardFont::SansBold), $lines));
        $height = count($lines) * $fit['size'] * 1.14 + 44;
        [$x, $y] = [$right - $wide - 120, $cy - $height / 2];
        $this->tagShape($x, $y, $right, $height);
        foreach ($lines as $i => $line) {
            $this->c->text($line, $x + 64, $y + 20 + $i * $fit['size'] * 1.14, $fit['size'], CardFont::SansBold, PromoLook::on($this->look->ink));
        }
    }

    private function tagShape(float $x, float $y, float $right, float $height): void
    {
        $this->c->polygon([[$x, $y + $height / 2], [$x + 40, $y], [$right, $y], [$right, $y + $height], [$x + 40, $y + $height]], $this->look->ink);
        $this->c->circle($x + 38, $y + $height / 2, 8, $this->look->paper);
    }

    /** Rows of blank calendar days with one marked. No numbers: the design does not know a date. */
    private function days(int $rows, float $size): array
    {
        return [22, function (float $w, string $align, float $scale) use ($rows, $size): array {
            $rows = $scale < 0.7 ? 1 : $rows;
            $size = max(28, $size * $scale);
            $gap = $size * 0.3;

            return [$rows * ($size + $gap) - $gap, function (float $x, float $y) use ($rows, $size, $gap, $w): void {
                $left = $x + ($w - 7 * $size - 6 * $gap) / 2;
                for ($i = 0; $i < $rows * 7; $i++) {
                    [$dx, $dy] = [$left + $i % 7 * ($size + $gap), $y + intdiv($i, 7) * ($size + $gap)];
                    $i === ($rows - 1) * 7 + 4
                        ? $this->tick($dx + $size / 2, $dy + $size / 2, $size * 0.6)
                        : $this->c->polygon(CardCanvas::shape('rounded', $dx, $dy, $size, $size, $size * 0.2), $this->look->soft);
                }
            }];
        }];
    }

    /** @return list<array{float, float}> a card with a half-round bite on both sides at the tear line */
    private function ticket(float $x, float $y, float $w, float $h, ?float $tear): array
    {
        if ($tear === null) {
            return CardCanvas::shape('rounded', $x, $y, $w, $h, 20);
        }
        $bite = fn (float $cx, int $from) => array_map(fn (int $d) => [$cx + cos(deg2rad($d)) * 22, $tear + sin(deg2rad($d)) * 22], range($from, $from - 180, -6));

        return [[$x, $y], [$x + $w, $y], ...$bite($x + $w, 270), [$x + $w, $y + $h], [$x, $y + $h], ...$bite($x, 90)];
    }

    private function channel(string $line): string
    {
        return match (true) {
            str_contains($line, '@') => 'mail',
            (bool) preg_match('~/|facebook|\.com~i', $line) => 'page',
            default => 'phone',
        };
    }

    private function icon(string $kind, float $cx, float $cy, float $r): void
    {
        $fill = $this->look->accent;
        $on = PromoLook::on($fill);
        $this->c->circle($cx, $cy, $r, $fill);
        if ($kind === 'mail') {
            $this->c->rect($cx - 15, $cy - 10, 30, 21, $on);
            $this->c->polygon([[$cx - 15, $cy - 10], [$cx + 15, $cy - 10], [$cx + 15, $cy - 7], [$cx, $cy + 5], [$cx - 15, $cy - 7]], $fill);
            $this->c->polygon([[$cx - 12, $cy - 10], [$cx + 12, $cy - 10], [$cx, $cy + 1]], $on);
        } elseif ($kind === 'phone') {
            $this->c->polygon(CardCanvas::shape('rounded', $cx - 10, $cy - 17, 20, 34, 4), $on);
            $this->c->rect($cx - 7, $cy - 12, 14, 21, $fill);
            $this->c->circle($cx, $cy + 13, 2, $fill);
        } elseif ($kind === 'pin') {
            $this->c->circle($cx, $cy - 4, 11, $on);
            $this->c->polygon([[$cx - 10, $cy], [$cx + 10, $cy], [$cx, $cy + 17]], $on);
            $this->c->circle($cx, $cy - 4, 4.5, $fill);
        } else {
            $this->c->text('f', $cx, $cy - 23, 42, CardFont::SansBold, $on, align: 'center');
        }
    }

    /** Leaves and berries in a ring of radius $r. */
    private function wreath(float $cx, float $cy, float $r): void
    {
        $l = $this->look;
        $this->c->circle($cx, $cy, $r + 12, $l->accent);
        $this->c->circle($cx, $cy, $r + 8, $l->paper);
        $count = 2 * (int) round($r / 9);
        for ($i = 0; $i < $count; $i++) {
            $angle = 2 * M_PI * $i / $count;
            foreach ([[1, $l->soft, 0.24], [-1, $l->accent, 0.18]] as [$side, $color, $length]) {
                $this->leaf($cx + cos($angle) * ($r + 16), $cy + sin($angle) * ($r + 16), $angle + $side * 0.75, $r * $length, $color);
            }
            if ($i % 4 === 0) {
                $this->c->circle($cx + cos($angle) * ($r + 20), $cy + sin($angle) * ($r + 20), 7, $l->ink);
            }
        }
    }

    private function leaf(float $x, float $y, float $angle, float $length, string $color): void
    {
        [$ux, $uy] = [cos($angle), sin($angle)];
        $points = [];
        foreach ([1, -1] as $side) {
            for ($i = 0; $i <= 8; $i++) {
                $t = $side === 1 ? $i / 8 : 1 - $i / 8;
                $bulge = $side * sin($t * M_PI) * $length * 0.2;
                $points[] = [$x + $ux * $length * $t - $uy * $bulge, $y + $uy * $length * $t + $ux * $bulge];
            }
        }
        $this->c->polygon($points, $color);
    }

    /** Points along cords that sag between the given number of hooks at the top edge. */
    private function cord(int $spans, float $top, float $sag, int $perSpan): array
    {
        $points = [];
        for ($i = 0; $i <= $spans * $perSpan; $i++) {
            $t = fmod($i / $perSpan, 1);
            $points[] = [$this->w * $i / ($spans * $perSpan), $top + 4 * $sag * $t * (1 - $t)];
        }

        return $points;
    }

    private function wire(array $points): void
    {
        for ($i = 1; $i < count($points); $i++) {
            [[$ax, $ay], [$bx, $by]] = [$points[$i - 1], $points[$i]];
            $this->c->polygon([[$ax, $ay - 1.5], [$bx, $by - 1.5], [$bx, $by + 1.5], [$ax, $ay + 1.5]], $this->look->muted);
        }
    }

    private function lights(): void
    {
        $this->wire($this->cord(3, 14, 62, 16));
        foreach ($this->cord(3, 14, 62, 6) as $i => [$x, $y]) {
            $color = $i % 2 ? $this->look->ink : $this->look->accent;
            $this->c->circle($x, $y + 18, 26, $color, 0.14);
            $this->c->rect($x - 4, $y, 8, 9, $this->look->muted);
            $this->c->circle($x, $y + 18, 11, $color);
        }
    }

    private function flags(): void
    {
        $colors = [$this->look->accent, $this->look->soft, $this->look->muted];
        $cord = $this->cord(2, 12, 56, 9);
        for ($i = 1; $i < count($cord); $i++) {
            [[$ax, $ay], [$bx, $by]] = [$cord[$i - 1], $cord[$i]];
            $this->c->polygon([[$ax + 5, $ay], [$bx - 5, $by], [($ax + $bx) / 2, ($ay + $by) / 2 + 62]], $colors[$i % 3]);
        }
        $this->wire($cord);
    }

    private function plate(float $cx, float $cy, float $r): void
    {
        $this->c->circle($cx + 6, $cy + 12, $r + 44, '#000000', 0.1);
        $this->c->circle($cx, $cy, $r + 44, $this->look->soft);
        $this->c->circle($cx, $cy, $r + 34, $this->look->accent);
        $this->c->circle($cx, $cy, $r + 31, $this->look->soft);
        $this->photo(0, $cx - $r, $cy - $r, $r * 2, $r * 2, 'circle');
    }

    private function border(float $x, float $y, float $w, float $h): void
    {
        $this->c->rect($x, $y, $w, $h, $this->look->paper);
        $this->c->frame($x, $y, $w, $h, 4, $this->look->accent);
        $this->c->frame($x + 12, $y + 12, $w - 24, $h - 24, 1.5, $this->look->accent);
    }

    /** Short rule with a diamond in the middle. */
    private function ornament(): array
    {
        return [20, fn (float $w) => [14, function (float $x, float $y) use ($w): void {
            [$cx, $cy, $color] = [$x + $w / 2, $y + 7, $this->look->accent];
            $this->c->rect($cx - 84, $cy - 1, 66, 2, $color);
            $this->c->rect($cx + 18, $cy - 1, 66, 2, $color);
            $this->c->polygon([[$cx, $cy - 8], [$cx + 8, $cy], [$cx, $cy + 8], [$cx - 8, $cy]], $color);
        }]];
    }
}
