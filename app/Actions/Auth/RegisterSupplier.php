<?php

namespace App\Actions\Auth;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Enums\VerificationStatus;
use App\Models\ConsentText;
use App\Models\Supplier;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use App\Support\Suppliers\SupplierSlug;
use Illuminate\Support\Facades\DB;

/**
 * Creates the account, a draft supplier business and the owner membership in one transaction
 * (REQ-M08-05). Accounts come from a verified Google sign-in (ADR-0004), so the email is
 * already verified and no password is set.
 */
class RegisterSupplier
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * Pass $user to add a business to an existing (customer) account (REQ-M15-03).
     *
     * @param  array{name: string, email: string, google_id: string, business_name: string}  $data
     */
    public function handle(array $data, ?User $user = null): User
    {
        return SupplierSlug::retry(fn (bool $again) => DB::transaction(function () use ($data, $user, $again) {
            if ($user === null) {
                $user = new User;
                $user->forceFill([
                    'name' => $data['name'],
                    'email' => $data['email'],
                    'google_id' => $data['google_id'],
                    'email_verified_at' => now(),
                    'status' => UserStatus::Active,
                ])->save();
            }
            $user->assignRole('supplier');

            $supplier = new Supplier;
            $supplier->fill(['name' => $data['business_name']]);
            $supplier->forceFill([
                'slug' => SupplierSlug::generate($data['business_name'], $again),
                'status' => SupplierStatus::Draft,
                'verification_status' => VerificationStatus::NotSubmitted,
                'created_by_user_id' => $user->id,
            ])->save();

            $supplier->members()->attach($user->id, [
                'role' => SupplierMemberRole::Owner->value,
                'accepted_at' => now(),
            ]);

            $consent = ConsentText::current('account.terms_privacy')->first();
            $this->audit->record('account.registered', $user, $user, changes: [
                'account_type' => 'supplier',
                'supplier' => $supplier->ulid,
                'terms_consent_version' => $consent?->version,
            ], actorRole: 'supplier');

            return $user;
        }));
    }
}
