<?php

namespace App\Enums;

/** How the supplier paid (OD-06: manual first; a gateway needs its own approval, WP-4.3). */
enum PaymentMethod: string
{
    case GcashManual = 'gcash_manual';
    case BankTransferManual = 'bank_transfer_manual';
}
