<?php

/**
 * Browser-test fixtures (tests/e2e). Rebuilds the throwaway SQLite database named in DB_DATABASE
 * with reference data plus clearly synthetic users and suppliers, then prints one signed-in
 * session cookie per role as JSON. Run by tests/e2e/support/global-setup.ts; never against MySQL.
 */

use App\Enums\FeaturedLabel;
use App\Enums\SupplierMemberRole;
use App\Models\ConsentText;
use App\Models\FeaturedPlacement;
use App\Models\Location;
use App\Models\MediaAsset;
use App\Models\PlatformSetting;
use App\Models\PortfolioItem;
use App\Models\PromoTemplate;
use App\Models\SubscriptionPayment;
use App\Models\SubscriptionPlan;
use App\Models\Supplier;
use App\Models\SupplierCategory;
use App\Models\SupplierInquiry;
use App\Models\User;
use App\Services\Billing\FeaturedWeekService;
use App\Services\Billing\PaymentFiles;
use App\Services\Billing\SubscriptionService;
use App\Services\Promo\PromoStudioService;
use App\Support\LocalDate;
use Carbon\CarbonInterface;
use Illuminate\Auth\SessionGuard;
use Illuminate\Contracts\Console\Kernel;
use Illuminate\Cookie\CookieValuePrefix;
use Illuminate\Http\UploadedFile;
use Illuminate\Session\Store;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

$root = dirname(__DIR__, 3);
require $root.'/vendor/autoload.php';
$app = require $root.'/bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

// Refuse to wipe anything but the browser-test database.
if (config('database.default') !== 'sqlite' || ! str_ends_with((string) config('database.connections.sqlite.database'), 'e2e.sqlite')) {
    fwrite(STDERR, "fixtures.php only runs against database/e2e.sqlite\n");
    exit(1);
}
touch(config('database.connections.sqlite.database'));
Artisan::call('migrate:fresh', ['--force' => true, '--seed' => true]);

$photography = SupplierCategory::where('slug', 'photography')->firstOrFail();
$city = Location::where('slug', 'kabankalan-city')->firstOrFail();

$supplier = function (array $attributes, bool $published) use ($photography, $city): Supplier {
    $factory = Supplier::factory();
    $supplier = ($published ? $factory->published() : $factory)->create($attributes + ['base_location_id' => $city->id]);
    $supplier->categories()->attach($photography->id, ['is_primary' => true, 'sort_order' => 0]);
    $supplier->serviceAreas()->attach($city->id);

    return $supplier;
};
$photo = function (Supplier $supplier, int $n): void {
    $ulid = (string) Str::ulid();
    $variant = fn (string $name, int $w) => ['disk' => 'public', 'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/{$name}.webp", 'width' => $w, 'height' => (int) ($w * [1.25, 0.75, 1][$n % 3]), 'mime_type' => 'image/webp'];
    $asset = MediaAsset::forceCreate([
        'ulid' => $ulid, 'supplier_id' => $supplier->id, 'collection' => 'portfolio', 'disk' => 'local',
        'path' => "suppliers/{$supplier->ulid}/portfolio/{$ulid}/original.jpg", 'visibility' => 'public',
        'mime_type' => 'image/jpeg', 'size_bytes' => 120000, 'checksum_sha256' => str_repeat('a', 64),
        'variants' => ['thumb' => $variant('thumb', 400), 'card' => $variant('card', 800), 'large' => $variant('large', 1600)],
        'processing_status' => 'ready',
    ]);
    PortfolioItem::forceCreate([
        'ulid' => (string) Str::ulid(), 'supplier_id' => $supplier->id, 'media_asset_id' => $asset->id,
        'item_type' => 'image', 'caption' => 'Sample event photo '.($n + 1), 'alt_text' => 'Sample photo',
        'visibility' => 'visible', 'moderation_status' => 'approved', 'rights_attested_at' => now(), 'sort_order' => $n,
    ]);
};

// The owner's draft business comes first, so it is the one /supplier/profile opens.
$draft = $supplier(['slug' => 'sample-studio', 'name' => 'Sample Studio', 'tagline' => 'Wedding and debut photography'], false);
$public = $supplier([
    'slug' => 'sample-studio-0', 'name' => 'Sample Studio', 'tagline' => 'Wedding and debut photographer (sample data)',
    'description' => 'Synthetic description for browser tests only.', 'verification_status' => 'verified',
    'facebook_url' => 'https://www.facebook.com/example',
], true);
$supplier(['slug' => 'hidden-draft', 'name' => 'Hidden Draft'], false);
// A second matched supplier with its own owner (E2E-10): it must never see a contact shared with Sample Studio.
$rival = $supplier([
    'slug' => 'rival-studio', 'name' => 'Rival Studio', 'tagline' => 'Second sample photographer (sample data)',
    'verification_status' => 'verified', 'facebook_url' => 'https://www.facebook.com/example.rival',
], true);
// WP-2.17: the crediting businesses' photos come before Sample Studio's, so its photo stays first in the feed (E2E-06).
$crediters = [];
$organizers = [];
foreach (['desktop', 'phone'] as $project) {
    $crediters[$project] = $supplier(['slug' => "collab-{$project}", 'name' => $project === 'desktop' ? 'Sample Events Desktop' : 'Sample Events Phone', 'facebook_url' => "https://www.facebook.com/example.collab.{$project}"], true);
    foreach ([0, 1] as $n) {
        $photo($crediters[$project], $n);
    }
}
foreach (['desktop', 'phone'] as $project) {
    $organizers[$project] = $supplier(['slug' => "whole-event-{$project}", 'name' => "Sample Organizer {$project}", 'facebook_url' => "https://www.facebook.com/example.organizer.{$project}", 'verification_status' => 'verified'], true);
    // Not photographers: they must not take a place in the event requests of other tests.
    $organizers[$project]->categories()->sync([SupplierCategory::where('slug', 'event-coordinators')->value('id') => ['is_primary' => true, 'sort_order' => 0]]);
    // Enough photos for the album page to have four columns and to scroll (albums.pw.ts).
    foreach (range(0, 11) as $n) {
        $photo($organizers[$project], $n);
    }
    $album = $organizers[$project]->portfolioAlbums()->make()->forceFill(['title' => "Whole event {$project}", 'visibility' => 'visible']);
    $album->save();
    $organizers[$project]->portfolioItems()->update(['portfolio_album_id' => $album->id]);
}
foreach ([0, 1, 2] as $n) {
    $photo($draft, $n);
}
foreach (range(0, 7) as $n) {
    $photo($public, $n);
}

$user = function (string $email, string $name, string $role): User {
    $user = User::factory()->withTwoFactor()->create(['email' => $email, 'name' => $name]);
    $user->assignRole($role);

    return $user;
};
$owner = $user('owner@example.test', 'Test Owner', 'supplier');
foreach ([$draft, $public] as $business) {
    $business->members()->attach($owner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
}
$rivalOwner = $user('rival@example.test', 'Test Rival', 'supplier');
$rival->members()->attach($rivalOwner->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
// Drawn once and kept on the disk between runs: 40 first drawings would hold up the one server process.
foreach (PromoTemplate::all() as $template) {
    app(PromoStudioService::class)->sample($template);
}
$admin = $user('admin@example.test', 'Test Admin', 'super_admin');
// Rival Studio has Pro with the premium promo templates, Sample Studio stays on Free (E2E-14, E2E-15).
$pro = SubscriptionPlan::where('code', 'pro')->sole();
app(SubscriptionService::class)->grant($rival, $pro, $admin, 365, 'Browser tests');
$users = ['supplier' => $owner, 'rival' => $rivalOwner, 'admin' => $admin];
// One customer per browser project, so parallel runs do not share saved suppliers or appreciations.
foreach (['desktop', 'phone'] as $project) {
    $users["customer-{$project}"] = $user("customer-{$project}@example.test", 'Test Customer', 'customer');
    $users["customer-{$project}"]->interests()->attach($photography->id);
    // E2E-06 deletes this account, so no other test signs in with it.
    $users["leaver-{$project}"] = $user("leaver-{$project}@example.test", 'Test Leaver', 'customer');
    // A supplier straight after sign-up: a named business and 3 photos, because uploads are not part of the browser tests (E2E-13).
    $newcomer = Supplier::factory()->create(['slug' => "newcomer-{$project}", 'name' => $project === 'desktop' ? 'Sample Kitchen' : 'Sample Pavilion', 'tagline' => null, 'description' => null, 'base_location_id' => null]);
    foreach (range(0, 1) as $n) { // the third is uploaded in the Go live form (E2E-13)
        $photo($newcomer, $n);
    }
    $users["newcomer-{$project}"] = $user("newcomer-{$project}@example.test", "Test Newcomer {$project}", 'supplier');
    $newcomer->members()->attach($users["newcomer-{$project}"]->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
    // E2E-11/12: a published business that buys Pro and gets featured; one per project.
    $payer = $supplier(['slug' => "billing-{$project}", 'name' => $project === 'desktop' ? 'Sample Lights Desktop' : 'Sample Lights Phone'], true);
    $users["payer-{$project}"] = $user("payer-{$project}@example.test", "Test Payer {$project}", 'supplier');
    $payer->members()->attach($users["payer-{$project}"]->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
    // E2E-18: a published business the admin suspends; its owner asks for a review.
    $reviewed = $supplier(['slug' => "reviewed-{$project}", 'name' => $project === 'desktop' ? 'Sample Florals Desktop' : 'Sample Florals Phone', 'facebook_url' => "https://www.facebook.com/example.reviewed.{$project}"], true);
    $users["reviewed-{$project}"] = $user("reviewed-{$project}@example.test", "Test Florist {$project}", 'supplier');
    $reviewed->members()->attach($users["reviewed-{$project}"]->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
    // WP-2.17: a published business that credits Rival Studio on an event album; one per project.
    $users["crediter-{$project}"] = $user("crediter-{$project}@example.test", "Test Crediter {$project}", 'supplier');
    $crediters[$project]->members()->attach($users["crediter-{$project}"]->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
    // E2E-21: a verified organizer with one album of a whole event, and their client.
    $users["organizer-{$project}"] = $user("organizer-{$project}@example.test", "Test Organizer {$project}", 'supplier');
    $users["client-{$project}"] = $user("client-{$project}@example.test", "Test Client {$project}", 'customer');
    $organizers[$project]->members()->attach($users["organizer-{$project}"]->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
    // E2E-22: a verified business that matching never picks for a small budget, so it has to apply.
    $jobs = $supplier(['slug' => "jobs-{$project}", 'name' => "Sample Rides {$project}", 'verification_status' => 'verified', 'facebook_url' => "https://www.facebook.com/example.jobs.{$project}"], true);
    $jobs->categories()->sync([SupplierCategory::where('slug', 'transportation')->value('id') => ['is_primary' => true, 'sort_order' => 0]]);
    $jobs->packages()->make()->forceFill(['name' => 'Bridal car fleet', 'price_type' => 'fixed', 'price_from' => 90000, 'is_active' => true])->save();
    $users["applicant-{$project}"] = $user("applicant-{$project}@example.test", "Test Applicant {$project}", 'supplier');
    $jobs->members()->attach($users["applicant-{$project}"]->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
    // E2E-25: a published business on Free with one inquiry, so the window about Pro opens and a trial can start.
    $trying = $supplier(['slug' => "trial-{$project}", 'name' => "Sample Trial {$project}", 'facebook_url' => "https://www.facebook.com/example.trial.{$project}"], true);
    $users["trier-{$project}"] = $user("trier-{$project}@example.test", "Test Trier {$project}", 'supplier');
    $trying->members()->attach($users["trier-{$project}"]->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
    SupplierInquiry::query()->forceCreate([
        'supplier_id' => $trying->id, 'customer_user_id' => $users["customer-{$project}"]->id, 'contact_name' => 'Ana Sample', 'contact_email' => "customer-{$project}@example.test",
        'message' => 'How much is full coverage?', 'status' => 'viewed', 'event_date' => now()->addMonths(6)->toDateString(),
        'consent_given_at' => now(), 'consent_text_id' => ConsentText::query()->first()->id,
    ]);
    // E2E-26: a business on Pro with a featured week that runs now, in a category of its own, so no other test sees it.
    $featured = $supplier(['slug' => "weeks-{$project}", 'name' => "Sample Weeks {$project}"], true);
    $weekCategory = SupplierCategory::where('slug', $project === 'desktop' ? 'rentals' : 'souvenirs')->sole();
    $featured->categories()->sync([$weekCategory->id => ['is_primary' => true, 'sort_order' => 0]]);
    $users["featurer-{$project}"] = $user("featurer-{$project}@example.test", "Test Featurer {$project}", 'supplier');
    $featured->members()->attach($users["featurer-{$project}"]->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
    app(SubscriptionService::class)->grant($featured, $pro, $admin, 365, 'Browser tests');
    $monday = LocalDate::now()->startOfWeek(CarbonInterface::MONDAY);
    $weekPayment = SubscriptionPayment::query()->forceCreate([
        'supplier_id' => $featured->id, 'purpose' => SubscriptionPayment::PURPOSE_WEEK, 'amount' => 199, 'status' => 'confirmed', 'method' => 'gcash_manual',
        'payer_reference' => "E2E-{$project}-WEEK", 'period_start' => $monday->toDateString(), 'period_end' => $monday->copy()->addDays(6)->toDateString(),
        'submitted_by_user_id' => $users["featurer-{$project}"]->id, 'idempotency_key' => (string) Str::uuid(), 'confirmed_at' => now(), 'confirmed_by_user_id' => $admin->id,
    ]);
    FeaturedPlacement::query()->forceCreate([
        'supplier_id' => $featured->id, 'slot' => FeaturedPlacement::SLOT, 'supplier_category_id' => $weekCategory->id, 'location_id' => $city->id,
        'starts_at' => $monday->copy()->utc(), 'ends_at' => $monday->copy()->addWeek()->utc(), 'label' => FeaturedLabel::Featured,
        'subscription_payment_id' => $weekPayment->id, 'booked_at' => now(), 'created_by_user_id' => $users["featurer-{$project}"]->id,
    ]);
    // E2E-31: a business that marks dates and pauses its profile, in a category no other test looks at.
    $breaks = $supplier(['slug' => "breaks-{$project}", 'name' => "Sample Breaks {$project}", 'facebook_url' => "https://www.facebook.com/example.breaks.{$project}"], true);
    $breaks->categories()->sync([SupplierCategory::where('slug', 'hair-makeup')->value('id') => ['is_primary' => true, 'sort_order' => 0]]);
    $users["pauser-{$project}"] = $user("pauser-{$project}@example.test", "Test Pauser {$project}", 'supplier');
    $breaks->members()->attach($users["pauser-{$project}"]->id, ['role' => SupplierMemberRole::Owner->value, 'accepted_at' => now()]);
    // E2E-19: one person plans and publishes, one helps, one copies the published plan.
    foreach (['planner' => 'Test Planner', 'helper' => 'Test Helper', 'copier' => 'Test Copier'] as $role => $name) {
        $users["{$role}-{$project}"] = $user("{$role}-{$project}@example.test", $name, 'customer');
    }
    // E2E-23: a new super admin sets up the second sign-in step, so this one has none yet.
    User::factory()->create(['email' => "root-{$project}@example.test", 'name' => "Test Root {$project}"])->assignRole('super_admin');
    // The admin suspends this account, so no other test signs in with it.
    $users["suspended-{$project}"] = $user("suspended-{$project}@example.test", "Test Suspended {$project}", 'customer');
}

// Pro offered and payment instructions entered (E2E-11). Clearly synthetic, never a real account.
SubscriptionPlan::where('code', 'pro')->update(['is_public' => true]);
PlatformSetting::query()->updateOrCreate(['setting_key' => 'payment_instructions'], ['value' => 'Test only: send to GCash 0000 000 0000 (not a real account).', 'value_type' => 'string']);
// The QR picture to pay with (WP-4.10): a plain picture, no real account.
Storage::disk('local')->put('payment-qr/e2e.png', UploadedFile::fake()->image('qr.png', 200, 260)->getContent());
PlatformSetting::query()->updateOrCreate(['setting_key' => PaymentFiles::QR_KEY], ['value' => 'payment-qr/e2e.png', 'value_type' => 'string']);
// Weeks open with one listed business here, so the test needs no eight sample businesses (E2E-26).
PlatformSetting::query()->updateOrCreate(['setting_key' => FeaturedWeekService::MIN_BUSINESSES_KEY], ['value' => '1', 'value_type' => 'integer']);

// E2E-30: the published businesses agreed to be shown in posts, except the trial ones, whose owners do it in the test.
// Their views are 40 days old, so the public rankings of the last 30 days stay as the other tests expect.
Supplier::query()->publiclyEligible()->where('slug', 'not like', 'trial-%')->update(['promo_consent_at' => now()]);
foreach (Supplier::query()->promotable()->orderBy('id')->pluck('id') as $i => $id) {
    DB::table('supplier_daily_stats')->insert(['supplier_id' => $id, 'stat_date' => LocalDate::now()->subDays(40)->toDateString(), 'profile_views' => 40 - $i, 'created_at' => now(), 'updated_at' => now()]);
}

// A signed-in session per role, stored like a real sign-in, and its cookie as the browser would hold it.
$cookie = config('session.cookie');
$sessions = [];
$handler = app('session')->driver()->getHandler();
foreach ($users as $role => $account) {
    // A fresh handler each time: the database handler only inserts a row on its first write.
    $session = new Store($cookie, clone $handler, serialization: config('session.serialization', 'php'));
    $session->start();
    $session->put('login_web_'.sha1(SessionGuard::class), $account->id);
    $session->save();
    $sessions[$role] = Crypt::encrypt(CookieValuePrefix::create($cookie, Crypt::getKey()).$session->getId(), false);
}
echo json_encode(['cookie' => $cookie, 'sessions' => $sessions]);
