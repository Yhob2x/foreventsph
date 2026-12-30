<?php

namespace App\Console\Commands;

use App\Models\ConsentText;
use App\Models\EventType;
use App\Models\Location;
use App\Models\SubscriptionPlan;
use App\Models\SupplierCategory;
use App\Models\User;
use App\Services\Billing\PaymentFiles;
use App\Services\Billing\SubscriptionService;
use Illuminate\Console\Command;
use Spatie\Permission\Models\Role;

/** Refuses the local values of .env.example on a server. Run it in every deploy, after the config is cached. */
class DeployCheck extends Command
{
    protected $signature = 'deploy:check';

    protected $description = 'Fail when a setting is not safe for production';

    public function handle(): int
    {
        $hashKey = (string) config('app.identifier_hash_key');
        $mailer = (string) config('mail.default');
        $problems = array_keys(array_filter([
            'APP_ENV must be production.' => config('app.env') !== 'production',
            'APP_DEBUG must be false: error pages would show code and settings.' => (bool) config('app.debug'),
            'SESSION_SECURE_COOKIE must be true: the sign-in cookie could travel without HTTPS.' => config('session.secure') !== true,
            'IDENTIFIER_HASH_KEY must be a long random value, not APP_KEY.' => strlen($hashKey) < 32 || $hashKey === config('app.key'),
            'TRUSTED_PROXIES must list addresses, not *, /0 or REMOTE_ADDR: visitors could choose their own address and pass every limit.' => preg_match('~\*|REMOTE_ADDR|/0+\s*(,|$)~i', (string) config('app.trusted_proxies')) === 1,
            'APP_URL must start with https://.' => ! str_starts_with((string) config('app.url'), 'https://'),
            'CORS_ALLOWED_ORIGINS must list full addresses, not *: another site could read a signed-in visitor\'s data.' => str_contains(implode(',', config('cors.allowed_origins')), '*'),
            'SESSION_HTTP_ONLY must be true: scripts could read the sign-in cookie.' => config('session.http_only') !== true,
            'MAIL_MAILER must send real mail, not log: password reset links would be written to the log file.' => array_intersect([$mailer, ...config("mail.mailers.{$mailer}.mailers", [])], ['log', 'array']) !== [],
            'GOOGLE_CLIENT_ID is missing: suppliers and customers could not sign in.' => blank(config('services.google.client_id')),
            'The starting data is missing: run php artisan db:seed --force.' => ! rescue(fn () => ConsentText::query()->exists() && SupplierCategory::query()->exists() && Location::active()->exists()
                && EventType::query()->exists() && SubscriptionPlan::query()->exists() && Role::query()->exists(), false, false),
            'QUEUE_CONNECTION must not be sync: password reset would show which emails have an account.' => config('queue.default') === 'sync',
        ]));
        foreach ($problems as $problem) {
            $this->error($problem);
        }
        // Not a failure: a first deploy runs this before the texts are approved and the admin exists.
        foreach (array_keys(array_filter([
            'Consent texts are still drafts. Have them reviewed before real users sign up (OD-11).' => rescue(fn () => ConsentText::query()->where('version', 'like', 'draft%')->exists(), false, false),
            'No paid plan is on offer, or payments are closed. This is right while Pro is not for sale.' => rescue(fn () => SubscriptionService::offeredPlan() === null, false, false),
            'Payments are open, but there is no QR code to pay with. Add it on the Plans page.' => rescue(fn () => SubscriptionService::offeredPlan() !== null && PaymentFiles::qrPath() === null, false, false),
            'There is no super admin. Run php artisan app:create-admin with your email and --super.' => rescue(fn () => ! User::role('super_admin')->exists(), true, false),
        ])) as $warning) {
            $this->warn($warning);
        }
        if ($problems === []) {
            $this->info('Production settings are safe.');
        }

        return $problems === [] ? self::SUCCESS : self::FAILURE;
    }
}
