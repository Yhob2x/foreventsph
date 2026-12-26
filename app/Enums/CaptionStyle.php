<?php

namespace App\Enums;

enum CaptionStyle: string
{
    case Professional = 'professional';
    case Friendly = 'friendly';
    case Promotional = 'promotional';
    case Informative = 'informative';
    case Short = 'short';

    public function label(): string
    {
        return $this === self::Short ? 'Short and engaging' : ucfirst($this->value);
    }
}
