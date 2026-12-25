<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;

/** Refuses the local values of .env.example on a server. Run it in every deploy, after the config is cached. */
class DeployCheck extends Command
{
    protected $signature = 'deploy:check';

    protected $description = 'Fail when a setting is not safe for production';

    public function handle(): int
    {
        $hashKey = (string) config('app.identifier_hash_key');
        $problems = array_keys(array_filter([
            'APP_ENV must be production.' => config('app.env') !== 'production',
            'APP_DEBUG must be false: error pages would show code and settings.' => (bool) config('app.debug'),
            'SESSION_SECURE_COOKIE must be true: the sign-in cookie could travel without HTTPS.' => config('session.secure') !== true,
            'IDENTIFIER_HASH_KEY must be a long random value, not APP_KEY.' => $hashKey === '' || $hashKey === config('app.key'),
            'TRUSTED_PROXIES must list addresses, not *: visitors could choose their own address and pass every limit.' => str_contains((string) config('app.trusted_proxies'), '*'),
        ]));
        foreach ($problems as $problem) {
            $this->error($problem);
        }
        if ($problems === []) {
            $this->info('Production settings are safe.');
        }

        return $problems === [] ? self::SUCCESS : self::FAILURE;
    }
}
