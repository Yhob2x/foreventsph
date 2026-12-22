<?php

namespace App\Actions\Fortify;

use App\Models\User;
use App\Support\Audit\AuditLogger;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;
use Laravel\Fortify\Contracts\ResetsUserPasswords;

/** Fortify password reset (admins; suppliers and customers have no password). */
class ResetUserPassword implements ResetsUserPasswords
{
    public function __construct(private readonly AuditLogger $audit) {}

    /** @param  array<string, mixed>  $input */
    public function reset(User $user, array $input): void
    {
        Validator::make($input, [
            'password' => ['required', 'string', 'confirmed', Password::defaults()],
        ])->validate();

        $user->forceFill(['password' => $input['password']])->save();
        $this->audit->record('account.password_reset', $user, $user);
    }
}
