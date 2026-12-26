<?php

namespace Database\Seeders;

use App\Models\ConsentText;
use Illuminate\Database\Seeder;

/**
 * DRAFT consent wording, version `draft-v1`. Legal review is required before real users (OD-11).
 * Versions are immutable: changed wording must be added as a new version, never edited here.
 */
class ConsentTextSeeder extends Seeder
{
    public const VERSION = 'draft-v1';

    public const TEXTS = [
        'inquiry.share_with_supplier' => 'I agree that foreventsPh will send my name, the contact details I entered and my event details to {supplier_name} so they can reply to this inquiry. foreventsPh handles my personal data as described in its Privacy Notice.',
        'event_request.share_with_matched_suppliers' => 'I agree that foreventsPh will share my event details, but not my contact details, with a limited number of matching suppliers for each service I need. My contact details are shared only with a supplier whose proposal I accept or with whom I choose to share them.',
        // WP-8.1: an extra choice on the event request form, off by default.
        'event_request.open_to_applications' => 'Also let other verified suppliers apply. foreventsPh shows my event details to suppliers who offer the services I need, but not my name, my contact details or my notes. A verified supplier who applies also sees my notes.',
        // WP-3.4: shown when a customer accepts a proposal or chooses "Share my contact" (BR-171).
        'proposal.share_contact_with_supplier' => 'I agree that foreventsPh will share my name, email address and mobile number from my foreventsPh account with {supplier_name} so they can contact me about this event. Only {supplier_name} will see them.',
        // WP-9.19: an extra choice of the business owner, off by default.
        'supplier.promotional_use' => 'I agree that foreventsPh may show my business in its own social media posts, with my public business name, logo, category, town, profile text, services and public portfolio photos, and may name my business in rankings it posts. I have permission to let these photos be used this way. I can turn this off at any time; foreventsPh then stops using my business in new posts.',
        'account.terms_privacy' => 'I have read and agree to the foreventsPh Terms of Use and Privacy Notice.',
    ];

    public function run(): void
    {
        foreach (self::TEXTS as $key => $body) {
            ConsentText::firstOrCreate(
                ['consent_key' => $key, 'version' => self::VERSION],
                ['body' => $body, 'body_sha256' => hash('sha256', $body), 'effective_at' => now()],
            );
        }
    }
}
