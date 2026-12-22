<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;

/**
 * ADR-0007: two-factor sign-in moves to Laravel Fortify, which stores the secret and recovery codes
 * with encrypt() (serialized) instead of the `encrypted` cast (encryptString). Existing admins keep
 * their authenticator: values are decrypted and stored again in Fortify's format. No data is lost.
 */
return new class extends Migration
{
    public function up(): void
    {
        $this->convert(fn (string $value) => encrypt(Crypt::decryptString($value)));
    }

    public function down(): void
    {
        $this->convert(fn (string $value) => Crypt::encryptString(decrypt($value)));
    }

    private function convert(callable $reEncrypt): void
    {
        DB::table('users')->whereNotNull('two_factor_secret')->orderBy('id')
            ->each(function (object $user) use ($reEncrypt) {
                DB::table('users')->where('id', $user->id)->update([
                    'two_factor_secret' => $reEncrypt($user->two_factor_secret),
                    'two_factor_recovery_codes' => $user->two_factor_recovery_codes === null ? null : $reEncrypt($user->two_factor_recovery_codes),
                ]);
            });
    }
};
