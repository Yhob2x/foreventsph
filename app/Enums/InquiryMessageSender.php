<?php

namespace App\Enums;

/** The side of an inquiry a message came from (WP-2.6). */
enum InquiryMessageSender: string
{
    case Customer = 'customer';
    case Supplier = 'supplier';

    public function other(): self
    {
        return $this === self::Customer ? self::Supplier : self::Customer;
    }
}
