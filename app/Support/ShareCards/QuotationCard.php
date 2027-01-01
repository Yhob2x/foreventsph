<?php

namespace App\Support\ShareCards;

use App\Models\Supplier;
use App\Models\SupplierQuotation;
use App\Support\LocalDate;
use GdImage;

/**
 * Quotation picture (WP-4.8): 1080 wide and as tall as its content, so nothing is cut off. It carries the business's
 * own name, logo and public contacts, with a small foreventsPh logo at the end. It never shows the customer's contact
 * details and never calls itself an invoice or a receipt.
 */
class QuotationCard
{
    private const W = 1080;

    private const MARGIN = 72;

    private const INK = '#20231D';

    private const MUTED = '#5B6057';

    private const TEAL = '#0F766E';

    private const LINE = '#DADDD6';

    private CardCanvas $canvas;

    private float $y;

    public function render(Supplier $supplier, SupplierQuotation $quotation, ?GdImage $logo, bool $watermark): string
    {
        // Drawn twice: the first time only to learn the height, on a canvas of one row. At the same scale as the
        // picture, because text breaks into other lines at another scale. Twice the size smooths the text; a very
        // long one is drawn at its own size to stay within memory.
        foreach ([2, 1] as $scale) {
            $this->canvas = new CardCanvas('#FFFFFF', self::W, 1, $scale);
            $height = (int) max(self::W, ceil($this->paint($supplier, $quotation, $logo) + self::MARGIN));
            if ($height <= 4000) {
                break;
            }
        }
        $this->canvas = new CardCanvas('#FFFFFF', self::W, $height, $scale);
        $this->paint($supplier, $quotation, $logo);
        if ($watermark) {
            $this->canvas->watermark('PREVIEW');
        }

        return $this->canvas->encode('png');
    }

    /** Draws everything from the top and returns where it ends. */
    private function paint(Supplier $supplier, SupplierQuotation $quotation, ?GdImage $logo): float
    {
        $name = CardCanvas::clean($supplier->name) ?? 'Event supplier';
        $right = self::W - self::MARGIN;
        $this->canvas->rect(0, 0, self::W, 12, self::TEAL);
        $this->y = 64;

        $x = self::MARGIN;
        if ($logo !== null) {
            $this->canvas->photo($logo, CardCanvas::shape('circle', $x, $this->y, 112, 112), $x, $this->y, 112, 112);
            $x += 112 + 28;
        }
        $this->block($name, $x, $right - $x, 44, CardFont::SansBold, self::INK);
        $this->block($this->contacts($supplier), $x, $right - $x, 26, CardFont::Sans, self::MUTED);
        $this->y = max($this->y, $logo === null ? 0 : 176) + 40;

        $this->canvas->rect(self::MARGIN, $this->y, $right - self::MARGIN, 2, self::LINE);
        $this->y += 36;
        // The day it was last changed, so downloading it again later does not make it look new.
        $this->text(self::date($quotation->updated_at?->timezone('Asia/Manila')->toDateString() ?? LocalDate::today()), $right, 26, CardFont::Sans, self::MUTED, 'right');
        $this->block('Quotation', self::MARGIN, 600, 52, CardFont::Serif, self::TEAL);
        $for = implode(' · ', array_filter([
            CardCanvas::clean($quotation->customer_name),
            implode(', ', array_filter([CardCanvas::clean($quotation->event_name), $quotation->event_date === null ? null : self::date($quotation->event_date->toDateString()), $quotation->event_time === null ? null : date('g:i A', (int) strtotime($quotation->event_time))])),
        ]));
        $this->block($for === '' ? null : (CardCanvas::clean($quotation->customer_name) === null ? '' : 'For ').$for, self::MARGIN, $right - self::MARGIN, 30, CardFont::SansSemibold, self::INK);
        $this->y += 28;

        foreach ($quotation->lines as $line) {
            $quantity = rtrim(rtrim(number_format((float) $line['quantity'], 2), '0'), '.');
            $description = (CardCanvas::clean($line['description']) ?? 'Item').($quantity === '1' ? '' : " × {$quantity}");
            $this->text(self::peso($line['line_total']), $right, 30, CardFont::SansSemibold, self::INK, 'right');
            $this->block($description, self::MARGIN, $right - self::MARGIN - 270, 30, CardFont::Sans, self::INK);
            $this->y += 16;
        }
        $this->canvas->rect(self::MARGIN, $this->y + 6, $right - self::MARGIN, 2, self::INK);
        $this->y += 34;
        $this->text(self::peso($quotation->total_amount), $right, 42, CardFont::SansBold, self::INK, 'right');
        $this->block('Total', self::MARGIN, 300, 42, CardFont::SansBold, self::INK);
        $this->y += 32;

        foreach (['Includes: ' => $quotation->inclusions, '' => $quotation->note] as $label => $value) {
            foreach (preg_split('/\R/u', (string) $value) ?: [] as $i => $row) {
                $clean = CardCanvas::clean($row);
                $this->block($clean === null ? null : ($i === 0 ? $label : '').$clean, self::MARGIN, $right - self::MARGIN, 28, CardFont::Sans, self::INK);
            }
            $this->y += trim((string) $value) === '' ? 0 : 20;
        }
        if ($quotation->valid_until !== null) {
            $this->block('Valid until '.self::date($quotation->valid_until->toDateString()), self::MARGIN, $right - self::MARGIN, 28, CardFont::SansSemibold, self::INK);
        }
        $this->y += 24;
        $this->canvas->wordmark($right, $this->y, 24, self::MUTED, self::MUTED, 'right');
        $this->block("Prepared by {$name}", self::MARGIN, $right - self::MARGIN - $this->canvas->wordmarkWidth(24) - 28, 24, CardFont::Sans, self::MUTED);

        return $this->y;
    }

    private function contacts(Supplier $supplier): ?string
    {
        // Facebook as people type it: facebook.com/name.
        $facebook = $supplier->facebook_url === null ? null : rtrim(preg_replace('#^https?://(www\.|m\.)?#i', '', $supplier->facebook_url) ?? '', '/');

        return CardCanvas::clean(implode(' · ', array_filter([$supplier->baseLocation?->name, $supplier->public_phone, $supplier->public_email, $facebook])));
    }

    /** Text over as many lines as it needs; moves down by its height. */
    private function block(?string $text, float $x, float $width, float $size, CardFont $font, string $color): void
    {
        foreach ($text === null ? [] : $this->canvas->lines($text, $width, $size, $font) as $line) {
            $this->text($line, $x, $size, $font, $color);
            $this->y += $size * 1.35;
        }
    }

    /** One line at the current height. Every word of the picture goes through here. */
    protected function text(string $text, float $x, float $size, CardFont $font, string $color, string $align = 'left'): void
    {
        $this->canvas->text($text, $x, $this->y, $size, $font, $color, align: $align);
    }

    private static function date(string $date): string
    {
        return date('M j, Y', (int) strtotime($date));
    }

    private static function peso(string $amount): string
    {
        return '₱'.number_format((float) $amount, str_ends_with($amount, '.00') ? 0 : 2);
    }
}
