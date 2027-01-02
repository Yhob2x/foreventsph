<?php

use App\Http\Controllers\BestOfMonthController;
use App\Http\Controllers\PageController;
use App\Http\Controllers\PromoSampleController;
use App\Http\Controllers\RankingController;
use App\Http\Controllers\SearchEngineController;
use App\Http\Controllers\ShareCardController;
use App\Http\Controllers\SharePreviewController;
use App\Http\Controllers\SupplierPhotoController;
use App\Models\ConsentText;
use App\Services\EventRequests\EventRequestService;
use App\Services\Proposals\ContactShareService;
use App\Support\Media\DrivePhotos;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use Laravel\Fortify\Http\Controllers\AuthenticatedSessionController;
use Laravel\Fortify\Http\Controllers\NewPasswordController;
use Laravel\Fortify\Http\Controllers\PasswordResetLinkController;
use Laravel\Fortify\Http\Controllers\TwoFactorAuthenticatedSessionController;

/*
|--------------------------------------------------------------------------
| Web routes (ADR-0007)
|--------------------------------------------------------------------------
|
| Every page is an Inertia page (resources/js/pages). Pages load their data
| from the same-origin JSON endpoints in routes/api.php with the same
| session (hybrid loading). Data endpoints keep their own authorization.
|
*/

// Photos on Google Drive (ADR-0010) and hidden ones; the web server answers when the file is in public storage.
Route::get('/storage/suppliers/{supplier}/{collection}/{asset}/{file}', SupplierPhotoController::class)->withoutMiddleware('web')->middleware('throttle:supplier-photos')
    ->whereIn('collection', array_column(DrivePhotos::COLLECTIONS, 'value'))->whereIn('file', ['thumb.webp', 'card.webp', 'large.webp'])->name('supplier-photo');

// Public pages.
Route::get('/', [PageController::class, 'home'])->name('home');
Route::get('/explore', fn (Request $request) => redirect('/?'.http_build_query(['view' => 'suppliers', ...$request->query()])));
Route::get('/categories/{category:slug}', [PageController::class, 'category'])->name('categories.show');
Route::get('/locations/{location:slug}', [PageController::class, 'location'])->name('locations.show');
Route::get('/locations/{location:slug}/{category:slug}', [PageController::class, 'townService'])->withoutScopedBindings()->name('locations.service');
// Planning guides (WP-5.2), written in the admin area.
Route::get('/guides', [PageController::class, 'guides'])->name('guides.index');
Route::get('/guides/{slug}', [PageController::class, 'guide'])->name('guides.show');
Route::get('/suppliers/{supplier:slug}', [PageController::class, 'supplier'])->name('suppliers.show')->missing(PageController::movedSupplier(...));
Route::get('/about', [PageController::class, 'about'])->name('about');
// Event planner (WP-6.1): what it does, and the plans other people published.
Route::get('/full-packages', [PageController::class, 'fullPackages'])->name('full-packages');
Route::get('/event-planner', [PageController::class, 'eventPlanner'])->name('event-planner');
Route::get('/event-plans', [PageController::class, 'eventPlans'])->name('event-plans.index');
Route::get('/event-plans/{slug}', [PageController::class, 'eventPlan'])->name('event-plans.show');
// Invite links: open to guests; accepting needs the invited account.
Route::get('/event-plans/invite/{token}', fn (Request $request, string $token) => inertia('event-plan-invite', ['token' => $token])->toResponse($request)->withHeaders(['X-Robots-Tag' => 'noindex']))
    ->where('token', '[A-Za-z0-9]{48}')->name('event-plans.invite');
Route::get('/contact', [PageController::class, 'fixed'])->name('contact');
Route::get('/help', [PageController::class, 'fixed'])->name('help');
Route::get('/terms', [PageController::class, 'fixed'])->name('terms');
Route::get('/privacy', [PageController::class, 'fixed'])->name('privacy');
// "Best of the month" (owner request 2026-12-24): published months only; the page carries its own Open Graph tags.
Route::get('/best-of/{month}', [BestOfMonthController::class, 'page'])->where('month', '\d{4}-(0[1-9]|1[0-2])')->name('best-of.month');
// Supplier rankings (owner request 2026-12-24): real activity only, at least 5 suppliers compared, never paid for.
Route::get('/rankings', [RankingController::class, 'hub'])->middleware('throttle:60,1')->name('rankings');
Route::get('/rankings/{list}', [RankingController::class, 'show'])->whereIn('list', ['top', 'rising', 'most-viewed', 'most-engaged'])
    ->middleware('throttle:60,1')->name('rankings.show');
Route::get('/rankings/{list}/share/{slug}', [RankingController::class, 'share'])->whereIn('list', ['top', 'rising', 'most-viewed', 'most-engaged'])
    ->middleware('throttle:60,1')->name('rankings.share');

// Sign-in pages. Suppliers and customers use Google (ADR-0004, ADR-0006); admins use a password.
Route::get('/sign-in', [PageController::class, 'fixed'])->name('sign-in');
Route::get('/supplier/login', [PageController::class, 'fixed'])->name('supplier.login');
Route::get('/supplier/register', [PageController::class, 'fixed'])->name('supplier.register');
// Team invite links (audit R13): open to guests and customers; accepting needs the invited Google account.
Route::get('/supplier/invite/{token}', fn (string $token) => inertia('supplier/invite', ['token' => $token]))
    ->where('token', '[A-Za-z0-9]{48}')->name('supplier.invite');
Route::inertia('/admin/login', 'admin/login')->name('admin.login');
Route::inertia('/forgot-password', 'auth/forgot-password')->name('password.request');
Route::inertia('/reset-password', 'auth/reset-password')->name('password.reset.page');
Route::inertia('/verify-email', 'auth/verify-email')->name('verification.page');

// Laravel Fortify (FortifyServiceProvider): admin password sign-in, sign-out, password reset.
Route::post('/login', [AuthenticatedSessionController::class, 'store'])->middleware('throttle:login')->name('login.store');
// Super admins: the code after the password (BR-313).
Route::post('/two-factor-challenge', [TwoFactorAuthenticatedSessionController::class, 'store'])->middleware('throttle:two-factor')->name('two-factor.login.store');
Route::post('/logout', [AuthenticatedSessionController::class, 'destroy'])->middleware('auth')->name('logout');
Route::post('/forgot-password', [PasswordResetLinkController::class, 'store'])->middleware('throttle:password-reset')->name('password.email');
Route::post('/reset-password', [NewPasswordController::class, 'store'])->middleware('throttle:password-reset')->name('password.update');

// Any signed-in account.
Route::middleware(['auth', 'active'])->group(function () {
    Route::inertia('/account', 'account')->name('account');
    Route::inertia('/account/saved', 'account-saved')->name('account.saved');
    Route::inertia('/account/inquiries', 'account-inquiries')->name('account.inquiries');
    Route::inertia('/account/notifications', 'account-notifications')->name('account.notifications');
    // Support tickets (WP-9.18). The API checks ownership.
    Route::inertia('/account/support', 'account-support')->name('account.support');
    Route::inertia('/account/support/new', 'account-support-new')->name('account.support.new');
    Route::get('/account/support/{ulid}', fn (string $ulid) => inertia('account-support-ticket', ['id' => $ulid]))
        ->where('ulid', '[0-9A-Za-z]{26}')->name('account.support.ticket');
    // Both pages show the consent wording an accept or "Share my contact" is stored with (WP-3.4, BR-171).
    Route::get('/account/event-requests', fn () => inertia('account-event-requests', [
        'contactConsent' => ConsentText::current(ContactShareService::CONSENT_KEY)->value('body'),
    ]))->name('account.event-requests');
    // Proposal notices link here (WP-3.3); the API checks ownership.
    Route::get('/account/proposals/{ulid}', fn (string $ulid) => inertia('account-proposal', [
        'id' => $ulid,
        'contactConsent' => ConsentText::current(ContactShareService::CONSENT_KEY)->value('body'),
    ]))
        ->where('ulid', '[0-9A-Za-z]{26}')->name('account.proposal');
    // The form shows the consent wording the request will be stored with (BR-132).
    Route::get('/account/event-requests/new', fn () => inertia('account-event-request-new', [
        'consent' => ConsentText::current(EventRequestService::CONSENT_KEY)->value('body'),
        'applicationsConsent' => ConsentText::current(EventRequestService::APPLICATIONS_CONSENT_KEY)->value('body'),
    ]))->name('account.event-requests.new');
    // Event planner (WP-6.1). The API decides who may open a plan.
    Route::inertia('/account/plans', 'account-plans')->name('account.plans');
    Route::get('/account/plans/new', [PageController::class, 'newEventPlan'])->name('account.plans.new');
    Route::get('/account/plans/{ulid}/{tab?}', fn (string $ulid, string $tab = 'overview') => inertia('account-plan', [
        'id' => $ulid, 'tab' => $tab,
        // The Proposals tab shares a contact with the same wording as the requests page (BR-171).
        'contactConsent' => $tab === 'proposals' ? ConsentText::current(ContactShareService::CONSENT_KEY)->value('body') : null,
    ]))
        ->where('ulid', '[0-9A-Za-z]{26}')
        ->whereIn('tab', ['checklist', 'budget', 'suppliers', 'proposals', 'recommendations', 'inspiration', 'timeline', 'event-day', 'guests', 'documents', 'people', 'publish', 'settings'])->name('account.plan');
    Route::inertia('/topics', 'topics')->name('topics');
    // Promo Studio library pictures (WP-2.15).
    Route::get('/promo/templates/{template}/sample', PromoSampleController::class)->middleware('throttle:promo-images')->name('promo.sample');
});

// Supplier area: the supplier's sections are tabs of their own profile at /supplier/{slug}.
Route::prefix('supplier')->middleware(['active', 'role.page:supplier,/supplier/login'])->group(function () {
    Route::inertia('/welcome', 'supplier/welcome')->name('supplier.welcome');
    Route::inertia('/profile', 'supplier/profile')->name('supplier.profile');
    Route::get('/', [PageController::class, 'supplierTab'])->defaults('tab', 'dashboard');
    Route::get('/inquiries', [PageController::class, 'supplierTab'])->defaults('tab', 'inquiries');
    // Lead notices link here (WP-3.1).
    Route::get('/leads', [PageController::class, 'supplierTab'])->defaults('tab', 'leads');
    Route::get('/services-packages', [PageController::class, 'supplierTab'])->defaults('tab', 'services');
    Route::get('/calendar', [PageController::class, 'supplierTab'])->defaults('tab', 'calendar');
    Route::get('/portfolio', [PageController::class, 'supplierTab'])->defaults('tab', 'photos');
    Route::get('/verification', [PageController::class, 'supplierTab'])->defaults('tab', 'verification');
    // Premium-ready notices link here with ?template= (WP-2.15).
    Route::get('/promo', [PageController::class, 'supplierTab'])->defaults('tab', 'promo');
    // Plan notices link here (WP-4.2).
    Route::get('/plan', [PageController::class, 'supplierTab'])->defaults('tab', 'plan');
    Route::get('/{slug}/{tab?}', [PageController::class, 'business'])
        ->whereIn('tab', ['photos', 'services', 'calendar', 'inquiries', 'leads', 'promo', 'verification', 'dashboard', 'recognition', 'plan', 'preview'])
        ->name('supplier.business');
});

// Admin area.
Route::prefix('admin')->middleware(['active', 'role.page:admin|super_admin,/admin/login'])->group(function () {
    Route::inertia('/', 'admin/overview')->name('admin.overview');
    Route::get('/two-factor', fn (Request $request) => $request->user()->mustSetUpTwoFactor() ? inertia('admin/two-factor') : redirect('/admin'))->name('admin.two-factor');
    Route::inertia('/taxonomy/categories', 'admin/categories')->name('admin.categories');
    Route::inertia('/taxonomy/event-types', 'admin/event-types')->name('admin.event-types');
    Route::get('/taxonomy/event-types/{slug}/starter', fn (string $slug) => inertia('admin/event-plan-starter', ['slug' => $slug]))->name('admin.event-plan-starter');
    Route::inertia('/taxonomy/locations', 'admin/locations')->name('admin.locations');
    Route::inertia('/verifications', 'admin/verification-queue')->name('admin.verifications');
    Route::inertia('/publication-review', 'admin/publication-queue')->name('admin.publication-review');
    Route::inertia('/suppliers', 'admin/suppliers')->name('admin.suppliers');
    Route::inertia('/inquiries', 'admin/inquiries')->name('admin.inquiries');
    Route::inertia('/home-hero', 'admin/home-hero')->name('admin.home-hero');
    Route::inertia('/best-of', 'admin/best-of')->name('admin.best-of');
    Route::inertia('/best-of-month', 'admin/best-of-month')->name('admin.best-of-month');
    Route::inertia('/rankings', 'admin/rankings')->name('admin.rankings');
    Route::inertia('/messages', 'admin/messages')->name('admin.messages');
    Route::inertia('/reports', 'admin/reports')->name('admin.reports');
    Route::inertia('/review-requests', 'admin/review-requests')->name('admin.review-requests');
    Route::inertia('/event-requests', 'admin/event-requests')->name('admin.event-requests');
    Route::inertia('/event-plans', 'admin/event-plans')->name('admin.event-plans');
    Route::inertia('/event-plan-analytics', 'admin/event-plan-analytics')->name('admin.event-plan-analytics');
    Route::inertia('/users', 'admin/users')->name('admin.users');
    Route::inertia('/support', 'admin/support')->name('admin.support');
    Route::get('/support/{ulid}', fn (string $ulid) => inertia('admin/support-ticket', ['id' => $ulid]))
        ->where('ulid', '[0-9A-Za-z]{26}')->name('admin.support.ticket');
    Route::inertia('/audit-logs', 'admin/audit-logs')->name('admin.audit-logs');
    Route::inertia('/guides', 'admin/guides')->name('admin.guides');
    Route::inertia('/market', 'admin/market')->name('admin.market');
    Route::inertia('/kpis', 'admin/kpis')->name('admin.kpis');
    Route::inertia('/search', 'admin/search')->name('admin.search');
    Route::inertia('/search-words', 'admin/search-words')->name('admin.search-words');
    Route::inertia('/promo-templates', 'admin/promo-templates')->name('admin.promo-templates');
    Route::inertia('/content', 'admin/content')->name('admin.content');
    Route::inertia('/content/new', 'admin/content-new')->name('admin.content.new');
    Route::inertia('/content/library', 'admin/content-library')->name('admin.content.library');
    Route::inertia('/content/templates', 'admin/content-templates')->name('admin.content.templates');
    Route::get('/content/posts/{ulid}', fn (string $ulid) => inertia('admin/content-post', ['id' => $ulid]))
        ->where('ulid', '[0-9A-Za-z]{26}')->name('admin.content.post');
    Route::inertia('/plans', 'admin/plans')->middleware('role.page:super_admin,/admin')->name('admin.plans');
    Route::inertia('/payments', 'admin/payments')->name('admin.payments');
    Route::inertia('/featured', 'admin/featured')->name('admin.featured');
});

// PWA files (vite-plugin-pwa builds them into public/build); served from the root so the worker controls the whole site.
Route::get('/sw.js', fn () => response()->file(public_path('build/sw.js'), [
    'Content-Type' => 'application/javascript; charset=UTF-8',
    'Cache-Control' => 'no-cache',
]))->name('pwa.worker');
Route::get('/manifest.webmanifest', fn () => response()->file(public_path('build/manifest.webmanifest'), [
    'Content-Type' => 'application/manifest+json',
]))->name('pwa.manifest');

// For search engines (WP-9.5). Outside the web group: no session cookie.
Route::get('/robots.txt', [SearchEngineController::class, 'robots'])->withoutMiddleware('web')->name('robots');
Route::get('/sitemap.xml', [SearchEngineController::class, 'sitemap'])->withoutMiddleware('web')->middleware('throttle:60,1')->name('sitemap');

// Link previews for social sharing: Open Graph tags for crawlers, then a redirect to the supplier page.
Route::get('/share/suppliers/{supplier:slug}', [SharePreviewController::class, 'supplier'])
    ->middleware('throttle:60,1')
    ->name('share.supplier')
    ->missing(PageController::movedSupplier(...));

// The share card picture (1200 × 630). Outside the web group: a public, cacheable image must not set a session cookie.
Route::get('/share/suppliers/{slug}/card', ShareCardController::class)
    ->withoutMiddleware('web')
    ->middleware('throttle:120,1')
    ->name('share.supplier.card');

// The "Best of the month" picture. Outside the web group like the share card: no session cookie on a cacheable image.
Route::get('/best-of/{month}/image.png', [BestOfMonthController::class, 'image'])
    ->where('month', '\d{4}-(0[1-9]|1[0-2])')
    ->withoutMiddleware('web')
    ->middleware('throttle:120,1')
    ->name('best-of.month.image');

// A held rank's picture; 404 once the rank is no longer held. Outside the web group like the share card.
Route::get('/rankings/{list}/share/{slug}/image.png', [RankingController::class, 'image'])
    ->whereIn('list', ['top', 'rising', 'most-viewed', 'most-engaged'])
    ->withoutMiddleware('web')
    ->middleware('throttle:120,1')
    ->name('rankings.share.image');

// Website badge of a held rank (owner request 2026-12-24); 404 once the rank is gone. Outside the web group: no cookie.
Route::get('/rankings/badge/{token}.svg', [RankingController::class, 'badge'])
    ->where('token', '[A-Za-z0-9_-]{8,400}')
    ->withoutMiddleware('web')
    ->middleware('throttle:120,1')
    ->name('rankings.badge');
