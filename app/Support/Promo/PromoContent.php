<?php

namespace App\Support\Promo;

use GdImage;

/** Everything one design shows. Texts are already cleaned to what the fonts can draw; null means leave it out. */
final readonly class PromoContent
{
    /**
     * @param  list<string>  $details
     * @param  list<string>  $contacts  phone, Facebook link or email, as people read them
     * @param  list<GdImage>  $photos
     */
    public function __construct(
        public ?string $headline,
        public ?string $subline,
        public ?string $body,
        public ?string $price,
        public array $details,
        public ?string $cta,
        /** Business name, always shown. */
        public string $name,
        public ?string $category,
        public ?string $location,
        public array $contacts,
        /** Public profile address for the QR code; null while the profile is not public or the supplier left it out. */
        public ?string $url,
        public array $photos,
        public ?GdImage $logo,
        /** Admin-uploaded background picture of the template. */
        public ?GdImage $artwork = null,
        /** The second arrangement: sides swapped. */
        public bool $mirrored = false,
    ) {}
}
