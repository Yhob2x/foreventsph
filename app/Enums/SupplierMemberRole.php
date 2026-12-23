<?php

namespace App\Enums;

/**
 * Supplier team roles (audit R13). Owners manage everything; editors manage content, inquiries
 * and leads but not billing, deletion, the team or verification (see SupplierPolicy).
 */
enum SupplierMemberRole: string
{
    case Owner = 'owner';
    case Editor = 'editor';
    /** Legacy value, migrated to `editor`; still read as an editor so old rows never crash. */
    case Staff = 'staff';
}
