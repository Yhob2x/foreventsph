<?php

namespace App\Enums;

/** Recorded template use. The browser reports the first three; the server records the last two itself. */
enum PromoEventType: string
{
    case View = 'view';
    case Select = 'select';
    case Upgrade = 'upgrade';
    case Create = 'create';
    case Export = 'export';

    public const FROM_BROWSER = [self::View, self::Select, self::Upgrade];
}
