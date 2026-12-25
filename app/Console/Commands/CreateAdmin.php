<?php

namespace App\Console\Commands;

use App\Enums\UserStatus;
use App\Models\User;
use App\Support\Audit\AuditLogger;
use Illuminate\Console\Attributes\Description;
use Illuminate\Console\Attributes\Signature;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Validation\Rules\Password;

/**
 * The only way to create admins in Phase 1 (USER_ROLES_PERMISSIONS §1.3). Run on the server by
 * the operator. The password is typed at the prompt; there are no default passwords.
 */
#[Signature('app:create-admin {email : Email address of the new admin} {--super : Grant super_admin instead of admin}')]
#[Description('Create an admin or super-admin account (prompts for name and password)')]
class CreateAdmin extends Command
{
    public function handle(AuditLogger $audit): int
    {
        $email = mb_strtolower(trim((string) $this->argument('email')));
        $role = $this->option('super') ? 'super_admin' : 'admin';

        $name = (string) $this->ask('Full name');
        $password = (string) $this->secret('Password (min. 12 characters)');
        $confirmation = (string) $this->secret('Repeat the password');

        $validator = Validator::make(
            ['email' => $email, 'name' => $name, 'password' => $password, 'password_confirmation' => $confirmation],
            [
                'email' => ['required', 'email:rfc', 'max:255', 'unique:users,email'],
                'name' => ['required', 'string', 'min:2', 'max:100'],
                'password' => ['required', 'confirmed', Password::defaults()],
            ],
        );

        if ($validator->fails()) {
            foreach ($validator->errors()->all() as $error) {
                $this->error($error);
            }

            return self::FAILURE;
        }

        $user = DB::transaction(function () use ($email, $name, $password, $role, $audit) {
            $user = new User;
            $user->forceFill([
                'name' => $name,
                'email' => $email,
                'password' => $password,
                'status' => UserStatus::Active,
                'email_verified_at' => now(),
            ])->save();
            $user->assignRole($role);

            $audit->record('admin.created', null, $user, changes: ['role' => $role], actorRole: 'system');

            return $user;
        });

        $this->info("Created {$role} {$user->email}.".($role === 'super_admin' ? ' The first sign-in asks to set up an authenticator app.' : ''));

        return self::SUCCESS;
    }
}
