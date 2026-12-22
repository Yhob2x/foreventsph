<?php

namespace App\Console\Commands;

use App\Models\User;
use App\Services\Auth\AdminTwoFactor;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;

#[Signature('app:reset-admin-two-factor {email : Email address of the admin who lost their authenticator}')]
#[Description('Turn off two-factor sign-in for an admin so they can set it up again (audited)')]
class ResetAdminTwoFactor extends Command
{
    public function handle(AdminTwoFactor $twoFactor): int
    {
        $user = User::where('email', mb_strtolower(trim((string) $this->argument('email'))))->first();

        if ($user === null || ! AdminTwoFactor::isAdmin($user)) {
            $this->error('No admin account has that email address.');

            return self::FAILURE;
        }

        $twoFactor->reset($user);
        $this->info("Two-factor sign-in was turned off for {$user->email}. They must set it up again at the next admin sign-in.");

        return self::SUCCESS;
    }
}
