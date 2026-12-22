<?php

namespace App\Enums;

/** `staff` is modeled but disabled until OD-10 is approved. */
enum SupplierMemberRole: string
{
    case Owner = 'owner';
    case Staff = 'staff';
}
