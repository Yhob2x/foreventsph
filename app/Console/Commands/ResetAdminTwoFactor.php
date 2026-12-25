<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Support\Audit\AuditLogger;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

/** For an admin who lost the phone and the recovery codes, or has a new phone. Run on the server by the operator. */
#[Signature('app:reset-admin-two-factor {email : Email address of the admin}')]
#[Description('Turn off the second sign-in step of an admin, who sets it up again at the next sign-in')]
class ResetAdminTwoFactor extends Command
{
    public function handle(AuditLogger $audit): int
    {
        $user = User::where('email', mb_strtolower(trim((string) $this->argument('email'))))->first();
        if (! $user?->isAdmin()) {
            $this->error('No admin account has that email address.');

            return self::FAILURE;
        }

        $user->forceFill(['two_factor_secret' => null, 'two_factor_recovery_codes' => null, 'two_factor_confirmed_at' => null])->save();
        $audit->record('admin.two_factor.reset', null, $user, actorRole: 'system');
        $this->info("The second sign-in step of {$user->email} is off, and the account is signed out everywhere. A super admin sets it up again at the next sign-in.");

        return self::SUCCESS;
    }
}
