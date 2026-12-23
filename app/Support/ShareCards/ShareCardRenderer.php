<?php

namespace App\Support\ShareCards;

use App\Enums\ShareCardTemplate;
use GdImage;

/**
 * Draws a share card (1200 × 630) with GD, which photo processing already needs, so no browser or paid
 * service is involved. Each template sets the background, the photo and the type; the category style changes
 * the photo's size, shape, side and accent.
 */
final class ShareCardRenderer
{
    /** Raise when a design changes, so cached cards are drawn again. */
    public const VERSION = 3;

    private const INK = '#20231D';

    private const MUTED = '#5B6057';

    private const GOLD = '#CDA95F';

    private const W = CardCanvas::WIDTH;

    private const H = CardCanvas::HEIGHT;

    private CardCanvas $canvas;

    private ShareCard $card;

    private ?GdImage $photo;

    private ?GdImage $logo;

    public function render(ShareCard $card, ?GdImage $photo, ?GdImage $logo, string $format): string
    {
        [$this->card, $this->photo, $this->logo] = [$card, $photo, $logo];
        match ($card->template) {
            ShareCardTemplate::Editorial => $this->editorial(),
            ShareCardTemplate::Minimalist => $this->minimalist(),
            ShareCardTemplate::Modern => $this->modern(),
            ShareCardTemplate::Luxury => $this->luxury(),
            ShareCardTemplate::Bold => $this->bold(),
        };

        return $this->canvas->encode($format);
    }

    /** Magazine page: warm paper, a photo running off the edge, a display serif and a short rule. */
    private function editorial(): void
    {
        $style = $this->card->style;
        $this->canvas = new CardCanvas('#F8F5EF');
        $w = $this->photoWidth();
        $x = $style->photoLeft ? 0 : self::W - $w;
        // An arch stands on the bottom edge with paper around it; the other shapes run off the card.
        $style->shape === 'arch'
            ? $this->picture('arch', $x + 24, 44, $w - 72, self::H - 44)
            : $this->picture('rect', $x, 0, $w, self::H);
        [$left, $width] = $this->column($w, 56);
        $this->wordmark($left, 48, 24, self::INK, '#0047D1');
        $this->cornerLogo($left + $width, 32, $style->accent);
        $this->body($left, 104, 440, $width, $style->italic ? CardFont::SerifItalic : CardFont::Serif, 68, self::INK, self::MUTED, $style->accent, rule: $style->accent, withLogo: false);
        $this->footer($left, 478, $width, self::INK, self::MUTED, $style->accent);
    }

    /** White page, a framed photo and plain type. */
    private function minimalist(): void
    {
        $style = $this->card->style;
        $this->canvas = new CardCanvas('#FFFFFF');
        $w = $this->photoWidth();
        $x = $style->photoLeft ? 40 : self::W - $w;
        $this->picture($style->shape === 'slant' ? 'rect' : $style->shape, $x, 40, $w - 40, self::H - 80);
        [$left, $width] = $this->column($w, 48);
        $top = 44;
        if ($this->logo !== null) {
            $this->badge($left, 40, 72, '#E3E5E0');
            $top = 130;
        }
        $this->body($left, $top, 442, $width, CardFont::SansBold, 56, self::INK, self::MUTED, $style->accent, withLogo: false);
        $this->footer($left, 480, $width, self::INK, self::MUTED, $style->accent);
        $this->wordmark($left + $width, $this->logo !== null ? 62 : 44, 22, self::INK, '#0047D1', 'right');
    }

    /** Soft gradient, geometric shapes behind a cut photo, geometric type and a button. */
    private function modern(): void
    {
        $style = $this->card->style;
        $this->canvas = new CardCanvas('#FFFFFF');
        [$ink, $muted, $accent] = $style->dark ? ['#FFFFFF', '#C3CBDB', '#5CD6EA'] : [self::INK, self::MUTED, $style->accent];
        $this->canvas->gradient(0, 0, self::W, self::H, $style->dark ? '#0C1222' : self::tint($style->accent, 0.86), $style->dark ? '#1D3352' : '#FFFFFF', across: true);
        $w = $this->photoWidth();
        $x = $style->photoLeft ? 0 : self::W - $w;
        $outer = $style->photoLeft ? 0 : self::W;
        $inner = $style->photoLeft ? $w : $x;
        $this->canvas->circle($outer, 0, 330, $accent, 0.16);
        $this->canvas->circle($inner + ($style->photoLeft ? -150 : 150), self::H - 30, 140, $accent, 0.9);
        $this->canvas->polygon([[$inner - 70, 0], [$inner + 20, 0], [$inner - 60, 150], [$inner - 150, 150]], $accent, 0.12);
        $this->picture($style->shape === 'rect' ? 'rounded' : $style->shape, $x + 44, 52, $w - 88, self::H - 104);
        [$left, $width] = $this->column($w, 52);
        $this->wordmark($left, 52, 24, $ink, $style->dark ? $accent : '#0047D1');
        $this->cornerLogo($left + $width, 36, $accent);
        $this->body($left, 110, 440, $width, CardFont::Geometric, 52, $ink, $muted, $accent, pill: true, withLogo: false);
        $this->footer($left, 474, $width, $ink, $muted, $accent, button: true);
    }

    /** Near-black with a hairline frame, Roman capitals and gold used only for lines and labels. */
    private function luxury(): void
    {
        $style = $this->card->style;
        $this->canvas = new CardCanvas('#141310');
        $w = $this->photoWidth();
        $x = $style->photoLeft ? 48 : self::W - $w;
        $shape = $style->shape === 'arch' ? 'arch' : 'rect';
        $box = [$x, 48, $w - 48, self::H - 96];
        // A gold edge just outside the photo.
        $this->canvas->polygon(CardCanvas::shape($shape, $box[0] - 7, $box[1] - 7, $box[2] + 14, $box[3] + 14), self::GOLD);
        $this->canvas->polygon(CardCanvas::shape($shape, $box[0] - 5.5, $box[1] - 5.5, $box[2] + 11, $box[3] + 11), '#141310');
        $this->picture($shape, ...[...$box, '#29251D', self::GOLD]);
        $this->canvas->frame(20, 20, self::W - 40, self::H - 40, 1.5, self::GOLD);
        [$left, $width] = $this->column($w, 60);
        $this->wordmark($left + $width / 2, 56, 22, '#F4EFE4', self::GOLD, 'center');
        $this->body($left, 106, 440, $width, CardFont::Roman, 54, '#F9F5EC', '#C9C3B6', self::GOLD, rule: self::GOLD, centered: true);
        $this->footer($left, 468, $width, '#F9F5EC', '#C9C3B6', self::GOLD);
    }

    /** Poster: the photo fills the card under very large capitals, with a colour bar for the call to action. */
    private function bold(): void
    {
        $style = $this->card->style;
        $this->canvas = new CardCanvas('#15171A');
        $bar = 92;
        $height = self::H - $bar;
        $tall = $this->photo !== null && $this->aspect() < 1.15;
        // A tall photo would be cut to a strip across the card, and on a work card no type may cover the work:
        // either way the photo gets its own side, wider for a wide work photo.
        $side = $this->photo !== null && ($tall || $this->card->work);
        $split = $tall ? 550 : 460;
        if ($side) {
            $this->canvas->polygon([[$split + 10, 0], [$split + 100, 0], [$split + 10, $height], [$split - 80, $height]], $style->accent);
            $this->canvas->photo($this->photo, [[$split + 90, 0], [self::W, 0], [self::W, $height], [$split, $height]], $split, 0, self::W - $split, $height);
        } elseif ($this->photo !== null) {
            $this->canvas->photo($this->photo, CardCanvas::shape('rect', 0, 0, self::W, $height), 0, 0, self::W, $height);
            $this->canvas->gradient(0, 0, 900, $height, '#0B0C0E', '#0B0C0E', across: true, fromOpacity: 0.86, toOpacity: 0);
            $this->canvas->gradient(0, $height - 300, self::W, 300, '#0B0C0E', '#0B0C0E', fromOpacity: 0, toOpacity: 0.72);
        } else {
            $this->canvas->polygon([[760, 0], [self::W, 0], [self::W, $height], [640, $height]], $style->accent);
            $this->initial(960, $height / 2, 300, '#FFFFFF');
        }

        $width = $side ? $split - 110 : 700;
        $this->wordmark(52, 40, 26, '#FFFFFF', '#FFFFFF');
        if ($this->photo !== null) {
            $this->cornerLogo(self::W - 40, 36, '#FFFFFF');
        }
        $sub = $this->card->work ? $this->card->byline : $this->card->text;
        $subLines = $sub === null ? ['lines' => [], 'size' => 26.0] : $this->canvas->fit($sub, $width, 2, 28, 22, CardFont::SansSemibold);
        $subHeight = count($subLines['lines']) * $subLines['size'] * 1.3;
        // From the category label (below the wordmark) down to the bar.
        $space = $height - 34 - $subHeight - 156;
        $size = $this->card->work ? 76 : 112;
        do {
            $title = $this->canvas->fit(mb_strtoupper($this->card->title), $width, $this->card->work && ! $side ? 2 : 4, $size, 38, CardFont::Poster);
            $line = $title['size'] * 1.2;
            $size = $title['size'] - 4;
        } while (count($title['lines']) * $line > $space && $size >= 38);
        $y = $height - 34 - $subHeight - count($title['lines']) * $line;
        $labelTop = $y - 48 - $title['size'] * 0.2;
        if ($this->card->category !== null) {
            $label = mb_strtoupper($this->card->category);
            $labelWidth = $this->canvas->measure($label, 21, CardFont::SansBold, 1.5);
            $this->canvas->rect(52, $labelTop, $labelWidth + 28, 38, $style->accent);
            $this->canvas->text($label, 66, $labelTop + 9, 21, CardFont::SansBold, '#FFFFFF', 1.5);
        }
        $y = $this->lines($title, 52, $y, $line, CardFont::Poster, '#FFFFFF');
        $this->lines($subLines, 52, $y + 6, $subLines['size'] * 1.3, CardFont::SansSemibold, '#FFFFFF');

        $this->canvas->rect(0, $height, self::W, $bar, $style->accent);
        $cta = mb_strtoupper($this->cta());
        $this->canvas->text($cta, 52, $height + 28, 34, CardFont::Poster, '#FFFFFF');
        $from = 52 + $this->canvas->measure($cta, 34, CardFont::Poster) + 36;
        $space = self::W - 176 - $from;
        $details = array_values(array_filter([$this->card->location, $this->address($space, 22)[0] ?? null]));
        foreach ($details as $i => $detail) {
            $fit = $this->canvas->fit($detail, $space, 1, 22, 16, CardFont::SansSemibold);
            $this->lines($fit, $from, $height + (count($details) === 1 ? 34 : 18 + $i * 28), 28, CardFont::SansSemibold, '#FFFFFF');
        }
        $qr = $this->canvas->qrSize($this->card->url);
        $this->canvas->qr($this->card->url, self::W - 24 - $qr, self::H - 20 - $qr, $qr);
    }

    /** Category, title, text and location, centred vertically between two lines. */
    private function body(float $x, float $top, float $bottom, float $width, CardFont $font, float $size, string $ink, string $muted, string $accent, ?string $rule = null, bool $pill = false, bool $centered = false, bool $withLogo = true): void
    {
        $card = $this->card;
        $c = $this->canvas;
        $align = $centered ? 'center' : 'left';
        $at = $centered ? $x + $width / 2 : $x;
        $space = $bottom - $top;

        $logo = $withLogo && $this->logo !== null && ! $card->work ? 64 : 0;
        $category = $card->category === null ? null : $this->label($card->category, $width - ($pill ? 32 : 0));
        $categoryHeight = $category === null ? 0 : ($pill ? 54 : 36);
        $byline = $card->byline === null ? null : $c->fit('by '.$card->byline, $width, 2, 26, 20, CardFont::SansSemibold);
        $location = $card->location === null ? null : $c->fit($card->location, $width, 2, 22, 18, CardFont::Sans);
        $heightOf = fn (?array $fit, float $leading, float $gap) => $fit === null ? 0 : count($fit['lines']) * $fit['size'] * $leading + $gap;
        $fixed = ($logo > 0 ? $logo + 18 : 0) + $categoryHeight + ($rule === null ? 0 : 26) + $heightOf($byline, 1.3, 10) + $heightOf($location, 1.3, 12);

        // The title gives way first when the column is full; the text only takes what is left.
        $title = $c->fit($card->title, $width, $card->work ? 4 : 3, $size, 28, $font);
        while ($title['size'] > 28 && $fixed + $heightOf($title, 1.14, 0) > $space - ($card->text === null ? 0 : 80)) {
            $title = $c->fit($card->title, $width, 4, $title['size'] - 2, 28, $font);
        }
        $left = $space - $fixed - $heightOf($title, 1.14, 0) - 12;
        $textLines = min(3, (int) floor($left / 32));
        $text = $card->text === null || $textLines < 1 ? null : $c->fit($card->text, $width, $textLines, 24, 22, CardFont::Sans);

        $y = $top + max(0, ($space - $fixed - $heightOf($title, 1.14, 0) - $heightOf($text, 1.32, 12)) / 2);
        if ($logo > 0) {
            $this->badge($centered ? $at - $logo / 2 : $x, $y, $logo, $accent);
            $y += $logo + 18;
        }
        if ($category !== null) {
            [$label, $labelSize, $tracking] = $category;
            if ($pill) {
                $c->polygon(CardCanvas::shape('rounded', $x, $y, $c->measure($label, $labelSize, CardFont::SansBold, $tracking) + 32, 36, 18), $accent);
                $c->text($label, $x + 16, $y + 18 - $labelSize * 0.52, $labelSize, CardFont::SansBold, $card->style->dark ? '#0C1222' : '#FFFFFF', $tracking);
            } else {
                $c->text($label, $at, $y, $labelSize, CardFont::SansBold, $accent, $tracking, $align);
            }
            $y += $categoryHeight;
        }
        $y = $this->lines($title, $at, $y, $title['size'] * 1.14, $font, $ink, $align);
        if ($rule !== null) {
            $c->rect($centered ? $at - 32 : $x, $y + 13, 64, $centered ? 1.5 : 3, $rule);
            $y += 26;
        }
        foreach ([[$byline, 10, 1.3, CardFont::SansSemibold, $ink], [$text, 12, 1.32, CardFont::Sans, $muted], [$location, 12, 1.3, CardFont::Sans, $muted]] as [$fit, $gap, $leading, $type, $color]) {
            if ($fit !== null) {
                $y = $this->lines($fit, $at, $y + $gap, $fit['size'] * $leading, $type, $color, $align);
            }
        }
    }

    /** QR code with the call to action and the readable address beside it. */
    private function footer(float $x, float $y, float $width, string $ink, string $muted, string $accent, bool $button = false): void
    {
        $qr = $this->canvas->qrSize($this->card->url);
        $y += 108 - $qr; // grows upwards for long addresses
        $this->canvas->qr($this->card->url, $x, $y, $qr);
        $left = $x + $qr + 18;
        $space = $width - $qr - 18;
        $cta = $this->canvas->fit($this->cta(), $space - ($button ? 40 : 0), $button ? 1 : 2, 26, 17, CardFont::SansBold);
        $address = $this->address($space, 18, 2);
        $height = $button ? 46 : count($cta['lines']) * $cta['size'] * 1.2;
        $top = $y + ($qr - $height - ($address === [] ? 0 : 8 + 22 * count($address))) / 2;
        if ($button) {
            $this->canvas->polygon(CardCanvas::shape('rounded', $left, $top, $this->canvas->measure($cta['lines'][0], $cta['size'], CardFont::SansBold) + 40, 46, 23), $accent);
            $this->canvas->text($cta['lines'][0], $left + 20, $top + 23 - $cta['size'] * 0.52, $cta['size'], CardFont::SansBold, $this->card->style->dark ? '#0C1222' : '#FFFFFF');
        } else {
            $this->lines($cta, $left, $top, $cta['size'] * 1.2, CardFont::SansBold, $accent === self::GOLD ? $accent : $ink);
        }
        foreach ($address as $i => $line) {
            $fit = $this->canvas->fit($line, $space, 1, 18, 14, CardFont::Sans);
            $this->lines($fit, $left, $top + $height + 8 + $i * 22, 22, CardFont::Sans, $muted);
        }
    }

    private function cta(): string
    {
        return $this->card->work ? 'View portfolio' : $this->card->style->cta;
    }

    /**
     * The full address on one line, else (with room for two) the site over the profile path, else the site
     * alone; the QR code always has the full one.
     *
     * @return list<string>
     */
    private function address(float $width, float $size, int $maxLines = 1): array
    {
        $address = $this->card->displayUrl();
        $site = strtok($address, '/') ?: '';
        $options = [[$address]];
        if ($maxLines > 1 && $site !== $address) {
            $options[] = [$site, mb_substr($address, mb_strlen($site))];
        }
        $options[] = [$site];
        foreach ($options as $lines) {
            if ($lines[0] !== '' && collect($lines)->every(fn (string $line) => $this->canvas->measure($line, $size * 0.8, CardFont::SansSemibold) <= $width)) {
                return $lines;
            }
        }

        return [];
    }

    /** The photo in its shape, or a tinted panel with the business's initial when there is none. */
    private function picture(string $shape, float $x, float $y, float $w, float $h, ?string $panel = null, string $letter = '#FFFFFF'): void
    {
        $points = CardCanvas::shape($shape, $x, $y, $w, $h);
        if ($this->photo !== null) {
            $this->canvas->photo($this->photo, $points, $x, $y, $w, $h);

            return;
        }
        $this->canvas->polygon($points, $panel ?? $this->card->style->accent);
        $this->initial($x + $w / 2, $y + $h / 2, 220, $letter);
    }

    /** The logo when there is one, else the first letter of the name. */
    private function initial(float $cx, float $cy, float $size, string $color): void
    {
        if ($this->logo !== null) {
            $this->badge($cx - $size / 2, $cy - $size / 2, $size, $color);

            return;
        }
        $letter = mb_strtoupper(mb_substr($this->card->byline ?? $this->card->title, 0, 1));
        $this->canvas->text($letter, $cx, $cy - $size * 0.5, $size, CardFont::Serif, $color, align: 'center');
    }

    private function cornerLogo(float $right, float $y, string $ring): void
    {
        if ($this->logo !== null && ! $this->card->work) {
            $this->badge($right - 56, $y, 56, $ring);
        }
    }

    private function badge(float $x, float $y, float $size, string $ring): void
    {
        $this->canvas->circle($x + $size / 2, $y + $size / 2, $size / 2 + 2, $ring);
        $this->canvas->photo($this->logo, CardCanvas::shape('circle', $x, $y, $size, $size), $x, $y, $size, $size);
    }

    /** Text wordmark with the exact brand casing, as BrandWordmark (final logo pending, OD-13). */
    private function wordmark(float $x, float $y, float $size, string $ink, string $accent, string $align = 'left'): void
    {
        $first = $this->canvas->measure('forevents', $size, CardFont::SansSemibold);
        $total = $first + $this->canvas->measure('Ph', $size, CardFont::SansSemibold);
        $x -= match ($align) {
            'right' => $total, 'center' => $total / 2, default => 0
        };
        $this->canvas->text('forevents', $x, $y, $size, CardFont::SansSemibold, $ink);
        $this->canvas->text('Ph', $x + $first + 1, $y, $size, CardFont::SansSemibold, $accent);
    }

    /**
     * Letter-spaced capitals on one line, smaller for long category names.
     *
     * @return array{string, float, float}
     */
    private function label(string $category, float $width): array
    {
        $label = mb_strtoupper($category);
        foreach ([[19, 2.5], [18, 1.5], [16, 1.0], [14, 0.5]] as [$size, $tracking]) {
            if ($this->canvas->measure($label, $size, CardFont::SansBold, $tracking) <= $width) {
                return [$label, $size, $tracking];
            }
        }

        return [$this->canvas->fit($label, $width, 1, 14, 14, CardFont::SansBold)['lines'][0], 14, 0];
    }

    /** @param array{lines: list<string>, size: float} $fit */
    private function lines(array $fit, float $x, float $y, float $leading, CardFont $font, string $color, string $align = 'left'): float
    {
        foreach ($fit['lines'] as $line) {
            $this->canvas->text($line, $x, $y, $fit['size'], $font, $color, align: $align);
            $y += $leading;
        }

        return $y;
    }

    /** @return array{float, float} left edge and width of the text column beside the photo */
    private function column(float $photoWidth, float $margin): array
    {
        return [$this->card->style->photoLeft ? $photoWidth + $margin : $margin, self::W - $photoWidth - $margin * 2];
    }

    /** Wider for a single work, narrower for tall photos so they are not cropped to a strip. */
    private function photoWidth(): float
    {
        $width = self::W * ($this->card->style->photoShare + ($this->card->work ? 0.08 : 0));

        return round(min($width, 780, max(480, self::H * $this->aspect() * 1.12)));
    }

    private function aspect(): float
    {
        return $this->photo === null ? 1 : imagesx($this->photo) / imagesy($this->photo);
    }

    private static function tint(string $hex, float $white): string
    {
        return '#'.implode('', array_map(fn (string $part) => sprintf('%02X', (int) round(hexdec($part) + (255 - hexdec($part)) * $white)), str_split(ltrim($hex, '#'), 2)));
    }
}
