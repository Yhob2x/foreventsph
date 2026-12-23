<?php

namespace App\Support\ShareCards;

use App\Enums\ShareCardTemplate;

/** What one share card shows. Public data only; built by ShareCardService. */
final readonly class ShareCard
{
    public function __construct(
        public ShareCardTemplate $template,
        public ShareCardStyle $style,
        /** A card for one portfolio photo; otherwise for the whole profile. */
        public bool $work,
        public string $title,
        /** Business name under the title of a work card; null when the title is already the name. */
        public ?string $byline,
        public ?string $category,
        public ?string $text,
        public ?string $location,
        /** Address inside the QR code. */
        public string $url,
        public ?string $photoPath,
        public ?string $logoPath,
    ) {}

    /** The address as people read it, without the scheme. */
    public function displayUrl(): string
    {
        return (string) preg_replace('~^https?://(www\.)?|#.*$~', '', $this->url);
    }

    /** Changes whenever anything visible on the card changes. */
    public function hash(): string
    {
        return substr(hash('sha256', json_encode([ShareCardRenderer::VERSION, get_object_vars($this)], JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE)), 0, 32);
    }
}
