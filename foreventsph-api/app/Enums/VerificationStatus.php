<?php

namespace App\Enums;

/**
 * Verification states. `not_submitted` is the implicit supplier state when no
 * supplier_verifications row exists; it is stored on suppliers.verification_status only.
 */
enum VerificationStatus: string
{
    case NotSubmitted = 'not_submitted';
    case Pending = 'pending';
    case NeedsInfo = 'needs_info';
    case Verified = 'verified';
    case Rejected = 'rejected';
    case Revoked = 'revoked';
}
