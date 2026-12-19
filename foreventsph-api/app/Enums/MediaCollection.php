<?php

namespace App\Enums;

enum MediaCollection: string
{
    case Portfolio = 'portfolio';
    case Logo = 'logo';
    case Cover = 'cover';
    case Avatar = 'avatar';
    case VerificationEvidence = 'verification_evidence';
    case PaymentProof = 'payment_proof';
}
