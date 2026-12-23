<?php

namespace App\Enums;

/**
 * What a template is for. There is no testimonial purpose: genuine customer reviews do not exist before
 * Phase 5 (BR-260), and foreventsPh never shows made-up ones.
 */
enum PromoPurpose: string
{
    case Introduction = 'introduction';
    case Portfolio = 'portfolio';
    case Service = 'service';
    case Booking = 'booking';
    case Package = 'package';
    case Contact = 'contact';
    case NewWork = 'new_work';
    case Seasonal = 'seasonal';

    public function label(): string
    {
        return match ($this) {
            self::Introduction => 'Business introduction',
            self::Portfolio => 'Portfolio showcase',
            self::Service => 'Service promotion',
            self::Booking => 'Booking announcement',
            self::Package => 'Package promotion',
            self::Contact => 'Contact information',
            self::NewWork => 'New work',
            self::Seasonal => 'Seasonal promotion',
        };
    }
}
