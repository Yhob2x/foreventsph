<?php

namespace App\Actions\Auth;

use App\Enums\SupplierMemberRole;
use App\Enums\SupplierStatus;
use App\Enums\UserStatus;
use App\Enums\VerificationStatus;
use App\Models\ConsentText;
use App\Models\Supplier;
use App\Models\SupplierSlugRedirect;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use Illuminate\Auth\Events\Registered;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Creates the account, a draft supplier business and the owner membership in one transaction
 * (REQ-M08-05), then sends the verification email.
 */
class RegisterSupplier
{
    public function __construct(private readonly AuditLogger $audit) {}

    /**
     * @param  array{name: string, email: string, password: string, business_name: string}  $data
     */
    public function handle(array $data): User
    {
        $user = DB::transaction(function () use ($data) {
            $user = new User;
            $user->forceFill([
                'name' => $data['name'],
                'email' => $data['email'],
                'password' => $data['password'],
                'status' => UserStatus::Active,
            ])->save();
            $user->assignRole('supplier');

            $supplier = new Supplier;
            $supplier->fill(['name' => $data['business_name']]);
            $supplier->forceFill([
                'slug' => $this->uniqueSlug($data['business_name']),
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
        });

        event(new Registered($user));

        return $user;
    }

    /**
     * Lowercase, stable slug unique across suppliers (including soft-deleted) and old-slug redirects.
     */
    private function uniqueSlug(string $name): string
    {
        $base = Str::limit(Str::slug($name), 150, '') ?: 'supplier';
        $slug = $base;

        for ($n = 2; $this->slugTaken($slug); $n++) {
            $slug = "{$base}-{$n}";
        }

        return $slug;
    }

    private function slugTaken(string $slug): bool
    {
        return Supplier::withTrashed()->where('slug', $slug)->exists()
            || SupplierSlugRedirect::where('old_slug', $slug)->exists();
    }
}
