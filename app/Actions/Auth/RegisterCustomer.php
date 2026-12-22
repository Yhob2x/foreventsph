<?php

namespace App\Actions\Auth;

use App\Enums\UserStatus;
use App\Models\ConsentText;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Facades\DB;

/**
 * Creates a customer account from a verified Google sign-in (ADR-0006). No password is set.
 */
class RegisterCustomer
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * @param  array{name: string, email: string, google_id: string}  $data
     */
    public function handle(array $data): User
    {
        return DB::transaction(function () use ($data) {
            $user = new User;
            $user->forceFill([
                'name' => $data['name'],
                'email' => $data['email'],
                'google_id' => $data['google_id'],
                'email_verified_at' => now(),
                'status' => UserStatus::Active,
            ])->save();
            $user->assignRole('customer');

            $consent = ConsentText::current('account.terms_privacy')->first();
            $this->audit->record('account.registered', $user, $user, changes: [
                'account_type' => 'customer',
                'terms_consent_version' => $consent?->version,
            ], actorRole: 'customer');

            return $user;
        });
    }
}
