<?php

use App\Http\Controllers\Api\AccountController;
use App\Http\Controllers\Api\Admin\AuditLogController as AdminAuditLogController;
use App\Http\Controllers\Api\Admin\CategoryAttributeController as AdminCategoryAttributeController;
use App\Http\Controllers\Api\Admin\CategoryController as AdminCategoryController;
use App\Http\Controllers\Api\Admin\ContentReportController as AdminContentReportController;
use App\Http\Controllers\Api\Admin\ContentStudioController as AdminContentStudioController;
use App\Http\Controllers\Api\Admin\ContentTemplateController as AdminContentTemplateController;
use App\Http\Controllers\Api\Admin\EditorialPickController as AdminEditorialPickController;
use App\Http\Controllers\Api\Admin\EventGuideController as AdminEventGuideController;
use App\Http\Controllers\Api\Admin\EventPlanAnalyticsController as AdminEventPlanAnalyticsController;
use App\Http\Controllers\Api\Admin\EventPlanStarterController;
use App\Http\Controllers\Api\Admin\EventPlanTemplateController as AdminEventPlanTemplateController;
use App\Http\Controllers\Api\Admin\EventRequestController as AdminEventRequestController;
use App\Http\Controllers\Api\Admin\EventTypeController as AdminEventTypeController;
use App\Http\Controllers\Api\Admin\FeaturedPlacementController as AdminFeaturedPlacementController;
use App\Http\Controllers\Api\Admin\GeneratedContentController as AdminGeneratedContentController;
use App\Http\Controllers\Api\Admin\HomeHeroController as AdminHomeHeroController;
use App\Http\Controllers\Api\Admin\InquiryController as AdminInquiryController;
use App\Http\Controllers\Api\Admin\KpiController as AdminKpiController;
use App\Http\Controllers\Api\Admin\LocationController as AdminLocationController;
use App\Http\Controllers\Api\Admin\MarketReportController as AdminMarketReportController;
use App\Http\Controllers\Api\Admin\MatchingSettingsController as AdminMatchingSettingsController;
use App\Http\Controllers\Api\Admin\MonthlyRankingController as AdminMonthlyRankingController;
use App\Http\Controllers\Api\Admin\OfferingModerationController as AdminOfferingModerationController;
use App\Http\Controllers\Api\Admin\PaymentController as AdminPaymentController;
use App\Http\Controllers\Api\Admin\PlanController as AdminPlanController;
use App\Http\Controllers\Api\Admin\PortfolioCurationController as AdminPortfolioCurationController;
use App\Http\Controllers\Api\Admin\PortfolioModerationController as AdminPortfolioModerationController;
use App\Http\Controllers\Api\Admin\PromoCollectionController as AdminPromoCollectionController;
use App\Http\Controllers\Api\Admin\PromoTemplateController as AdminPromoTemplateController;
use App\Http\Controllers\Api\Admin\ReviewRequestController as AdminReviewRequestController;
use App\Http\Controllers\Api\Admin\SearchInsightsController as AdminSearchInsightsController;
use App\Http\Controllers\Api\Admin\SearchTermController as AdminSearchTermController;
use App\Http\Controllers\Api\Admin\SubscriptionController as AdminSubscriptionController;
use App\Http\Controllers\Api\Admin\SupplierMessageController as AdminSupplierMessageController;
use App\Http\Controllers\Api\Admin\SupplierRankingController as AdminSupplierRankingController;
use App\Http\Controllers\Api\Admin\SupplierReviewController as AdminSupplierReviewController;
use App\Http\Controllers\Api\Admin\SupportController as AdminSupportController;
use App\Http\Controllers\Api\Admin\SystemStatusController as AdminSystemStatusController;
use App\Http\Controllers\Api\Admin\TwoFactorController as AdminTwoFactorController;
use App\Http\Controllers\Api\Admin\UserController as AdminUserController;
use App\Http\Controllers\Api\Admin\VerificationController as AdminVerificationController;
use App\Http\Controllers\Api\Auth\AccountReviewController;
use App\Http\Controllers\Api\Auth\EmailVerificationController;
use App\Http\Controllers\Api\Auth\GoogleSignInController;
use App\Http\Controllers\Api\EventPlans\EventPlanController;
use App\Http\Controllers\Api\EventPlans\EventPlanDocumentController;
use App\Http\Controllers\Api\EventPlans\EventPlanGuestController;
use App\Http\Controllers\Api\EventPlans\EventPlanMemberController;
use App\Http\Controllers\Api\EventPlans\EventPlanPublicationController;
use App\Http\Controllers\Api\FavoriteController;
use App\Http\Controllers\Api\HealthController;
use App\Http\Controllers\Api\InterestController;
use App\Http\Controllers\Api\MeController;
use App\Http\Controllers\Api\MyEventRequestController;
use App\Http\Controllers\Api\MyInquiryController;
use App\Http\Controllers\Api\MyNotificationController;
use App\Http\Controllers\Api\MyProposalController;
use App\Http\Controllers\Api\MySupportTicketController;
use App\Http\Controllers\Api\PortfolioAppreciationController;
use App\Http\Controllers\Api\Public\ContentReportController;
use App\Http\Controllers\Api\Public\EventPlanTemplateController;
use App\Http\Controllers\Api\Public\FeaturedController;
use App\Http\Controllers\Api\Public\FullPackageController;
use App\Http\Controllers\Api\Public\HelpController;
use App\Http\Controllers\Api\Public\PortfolioFeedController;
use App\Http\Controllers\Api\Public\PortfolioViewController;
use App\Http\Controllers\Api\Public\SearchController;
use App\Http\Controllers\Api\Public\SpotlightController;
use App\Http\Controllers\Api\Public\SupplierActivityController;
use App\Http\Controllers\Api\Public\SupplierDiscoveryController;
use App\Http\Controllers\Api\Public\SupplierInquiryController;
use App\Http\Controllers\Api\Supplier\AlbumCollaboratorController;
use App\Http\Controllers\Api\Supplier\AttributeController;
use App\Http\Controllers\Api\Supplier\AvailabilityController;
use App\Http\Controllers\Api\Supplier\BillingController;
use App\Http\Controllers\Api\Supplier\BusinessController;
use App\Http\Controllers\Api\Supplier\BusinessImageController;
use App\Http\Controllers\Api\Supplier\BusinessSelectionController;
use App\Http\Controllers\Api\Supplier\CollaborationController;
use App\Http\Controllers\Api\Supplier\EntitlementController;
use App\Http\Controllers\Api\Supplier\FeaturedWeekController;
use App\Http\Controllers\Api\Supplier\InquiryController;
use App\Http\Controllers\Api\Supplier\LeadController;
use App\Http\Controllers\Api\Supplier\OpenJobController;
use App\Http\Controllers\Api\Supplier\PackageController;
use App\Http\Controllers\Api\Supplier\PointsController;
use App\Http\Controllers\Api\Supplier\PortfolioAlbumController;
use App\Http\Controllers\Api\Supplier\PortfolioController;
use App\Http\Controllers\Api\Supplier\PromoConsentController;
use App\Http\Controllers\Api\Supplier\PromoDesignController;
use App\Http\Controllers\Api\Supplier\PromoTemplateController;
use App\Http\Controllers\Api\Supplier\ProposalController;
use App\Http\Controllers\Api\Supplier\QuotationController;
use App\Http\Controllers\Api\Supplier\RecognitionController;
use App\Http\Controllers\Api\Supplier\SavedReplyController;
use App\Http\Controllers\Api\Supplier\ServiceController;
use App\Http\Controllers\Api\Supplier\StatsController;
use App\Http\Controllers\Api\Supplier\SupplierRankingController;
use App\Http\Controllers\Api\Supplier\SupplierVerificationController;
use App\Http\Controllers\Api\Supplier\TeamController;
use App\Http\Controllers\Api\SupplierInviteController;
use App\Http\Controllers\Api\Taxonomy\CategoryController;
use App\Http\Controllers\Api\Taxonomy\EventTypeController;
use App\Http\Controllers\Api\Taxonomy\LocationController;
use App\Services\EventPlans\EventPlanService;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| foreventsPh REST API
|--------------------------------------------------------------------------
|
| Every route is versioned under /api/v1. Breaking changes require a new
| version prefix and an entry in docs/API_DOCUMENTATION.md.
|
*/

Route::prefix('v1')
    ->name('api.v1.')
    ->middleware('throttle:api')
    ->group(function () {
        Route::get('/health', HealthController::class)->name('health');

        Route::prefix('auth')->name('auth.')->group(function () {
            Route::post('/google', GoogleSignInController::class)->middleware('throttle:google-sign-in')->name('google');
            Route::get('/email/verify/{user}/{hash}', [EmailVerificationController::class, 'verify'])
                ->middleware(['signed', 'throttle:verification-resend'])->name('verification.verify');

            Route::middleware(['auth:sanctum', 'active'])->group(function () {
                Route::post('/email/verification-notification', [EmailVerificationController::class, 'resend'])
                    ->middleware('throttle:verification-resend')->name('verification.send');
            });
        });

        // Public supplier discovery (M02-M05). Public resources expose an explicit field allowlist.
        Route::get('/suppliers', [SupplierDiscoveryController::class, 'index'])->name('suppliers.index');
        // Labeled featured businesses (WP-4.4), shown apart from organic results.
        Route::get('/featured', FeaturedController::class)->name('featured');
        // Help around the search box (WP-9.8).
        Route::get('/search/suggestions', [SearchController::class, 'suggestions'])->middleware('throttle:search-suggestions')->name('search.suggestions');
        Route::get('/search/alternatives', [SearchController::class, 'alternatives'])->name('search.alternatives');
        Route::get('/spotlight', SpotlightController::class)->name('spotlight');
        Route::get('/portfolio', PortfolioFeedController::class)->name('portfolio.feed');
        Route::post('/portfolio/{item:ulid}/views', PortfolioViewController::class)->middleware('throttle:views')->name('portfolio.views.store');
        Route::get('/categories/{category:slug}/suppliers', [SupplierDiscoveryController::class, 'byCategory'])->name('categories.suppliers');
        Route::get('/locations/{location:slug}/suppliers', [SupplierDiscoveryController::class, 'byLocation'])->name('locations.suppliers');
        Route::get('/suppliers/{supplier:slug}', [SupplierDiscoveryController::class, 'show'])->name('suppliers.show');
        Route::get('/suppliers/{supplier:slug}/availability', [SupplierDiscoveryController::class, 'availability'])->name('suppliers.availability');
        Route::get('/suppliers/{supplier:slug}/calendar', [SupplierDiscoveryController::class, 'calendar'])->name('suppliers.calendar');
        Route::post('/suppliers/{supplier:slug}/views', [SupplierActivityController::class, 'view'])->middleware('throttle:views')->name('suppliers.views.store');
        Route::post('/suppliers/{supplier:slug}/contact-clicks', [SupplierActivityController::class, 'contact'])->middleware('throttle:contact-clicks')->name('suppliers.contact-clicks.store');
        // Visits through a shared link (?ref=share-…); private count, same de-duplication as profile views.
        Route::post('/suppliers/{supplier:slug}/share-visits', [SupplierActivityController::class, 'share'])->middleware('throttle:views')->name('suppliers.share-visits.store');
        Route::get('/full-packages', [FullPackageController::class, 'index'])->name('full-packages.index');
        Route::post('/suppliers/{supplier:slug}/inquiries', [SupplierInquiryController::class, 'store'])
            ->middleware('throttle:inquiries')->name('suppliers.inquiries.store');
        // Content reports (WP-2.11): guests or signed-in users, publicly visible targets only.
        Route::post('/reports', [ContentReportController::class, 'store'])->middleware('throttle:reports')->name('reports.store');
        // Help chat (WP-9.15): a visitor's own, by this browser's cookie.
        Route::get('/help', [HelpController::class, 'show'])->name('help.show');
        Route::post('/help/messages', [HelpController::class, 'store'])->middleware('throttle:help-messages')->name('help.messages.store');

        // A suspended person has no session; the signed link comes from their Google sign-in attempt (BR-317).
        Route::post('/account-reviews/{action:ulid}', AccountReviewController::class)
            ->middleware(['signed:relative', 'throttle:10,1'])->name('account-reviews.store');

        // Public taxonomy (M03, M04). Inactive rows are never returned.
        Route::get('/categories', [CategoryController::class, 'index'])->name('categories.index');
        Route::get('/categories/{category:slug}', [CategoryController::class, 'show'])->name('categories.show');
        Route::get('/event-types', [EventTypeController::class, 'index'])->name('event-types.index');
        Route::get('/locations', [LocationController::class, 'index'])->name('locations.index');
        Route::get('/locations/{location:slug}', [LocationController::class, 'show'])->name('locations.show');

        Route::middleware(['auth:sanctum', 'active'])->group(function () {
            Route::get('/me', MeController::class)->name('me');
            Route::patch('/me', [AccountController::class, 'update'])->name('me.update');
            Route::get('/me/export', [AccountController::class, 'export'])->name('me.export');
            Route::get('/me/inquiries', [MyInquiryController::class, 'index'])->name('me.inquiries.index');
            // Inquiry messages (WP-2.6): the linked customer only.
            Route::post('/me/inquiries/{inquiry}/plan', [MyInquiryController::class, 'startPlan'])->middleware('throttle:10,1')->name('me.inquiries.plan.store');
            Route::get('/me/inquiries/{inquiry}/messages', [MyInquiryController::class, 'messages'])->name('me.inquiries.messages.index');
            Route::post('/me/inquiries/{inquiry}/messages', [MyInquiryController::class, 'sendMessage'])->middleware('throttle:inquiry-messages')->name('me.inquiries.messages.store');
            Route::get('/me/notifications', [MyNotificationController::class, 'index'])->name('me.notifications.index');
            Route::get('/me/notifications/unread-count', [MyNotificationController::class, 'unreadCount'])->name('me.notifications.unread-count');
            Route::post('/me/notifications/read-all', [MyNotificationController::class, 'readAll'])->name('me.notifications.read-all');
            Route::post('/me/notifications/{id}/read', [MyNotificationController::class, 'read'])->name('me.notifications.read');
            // Support tickets (WP-9.18): the person's own; SupportThreadPolicy.
            Route::get('/me/support-tickets', [MySupportTicketController::class, 'index'])->name('me.support-tickets.index');
            Route::post('/me/support-tickets', [MySupportTicketController::class, 'store'])->middleware('throttle:support-tickets')->name('me.support-tickets.store');
            Route::get('/me/support-tickets/{ticket:ulid}', [MySupportTicketController::class, 'show'])->name('me.support-tickets.show');
            Route::post('/me/support-tickets/{ticket:ulid}/messages', [MySupportTicketController::class, 'reply'])->middleware('throttle:help-messages')->name('me.support-tickets.messages.store');
            Route::get('/me/support-tickets/{ticket:ulid}/attachments/{attachment}', [MySupportTicketController::class, 'download'])->name('me.support-tickets.attachments.show');
            Route::delete('/me', [AccountController::class, 'destroy'])->name('me.destroy');
            Route::put('/me/interests', InterestController::class)->name('me.interests');
            Route::get('/me/favorites', [FavoriteController::class, 'index'])->name('me.favorites.index');
            Route::put('/me/favorites/{supplier:slug}', [FavoriteController::class, 'update'])->middleware('throttle:favorites')->name('me.favorites.update');
            Route::delete('/me/favorites/{supplier:slug}', [FavoriteController::class, 'destroy'])->withTrashed()->middleware('throttle:favorites')->name('me.favorites.destroy');
            Route::put('/me/appreciations/{item:ulid}', [PortfolioAppreciationController::class, 'update'])->middleware('throttle:appreciations')->name('me.appreciations.update');
            Route::delete('/me/appreciations/{item:ulid}', [PortfolioAppreciationController::class, 'destroy'])->middleware('throttle:appreciations')->name('me.appreciations.destroy');
            // Team invite links (audit R13): any signed-in account; the service checks the Google email.
            Route::post('/supplier-invites/{token}/accept', [SupplierInviteController::class, 'accept'])->middleware('throttle:10,1')->name('supplier-invites.accept');
        });
        Route::get('/supplier-invites/{token}', [SupplierInviteController::class, 'show'])->middleware('throttle:30,1')->name('supplier-invites.show');

        // Event requests (WP-2.5): customers only. No supplier sees a request until Phase 3 matching (PRD Q-03).
        Route::prefix('me/event-requests')->name('me.event-requests.')
            ->middleware(['auth:sanctum', 'active', 'role:customer'])
            ->group(function () {
                Route::get('/', [MyEventRequestController::class, 'index'])->name('index');
                Route::post('/', [MyEventRequestController::class, 'store'])->middleware('throttle:event-requests')->name('store');
                Route::get('/{ulid}', [MyEventRequestController::class, 'show'])->name('show');
                Route::post('/{ulid}/cancel', [MyEventRequestController::class, 'cancel'])->name('cancel');
                Route::post('/{ulid}/close-applications', [MyEventRequestController::class, 'closeApplications'])->name('close-applications');
                // Proposals received (WP-3.3); drafts are never listed.
                Route::get('/{ulid}/proposals', [MyProposalController::class, 'index'])->name('proposals');
                // "Share my contact" with one supplier without accepting (WP-3.4, REQ-M24-03).
                Route::post('/{ulid}/share-contact', [MyProposalController::class, 'shareContact'])->name('share-contact');
            });

        // Published event plans (WP-6.1): approved snapshots, and unlisted ones by link.
        Route::prefix('event-plans')->name('event-plans.')->group(function () {
            Route::get('/', [EventPlanTemplateController::class, 'index'])->name('index');
            Route::get('/{slug}', [EventPlanTemplateController::class, 'show'])->name('show');
            Route::post('/{slug}/views', [EventPlanTemplateController::class, 'view'])->middleware('throttle:views')->name('views.store');
            Route::post('/{slug}/copy', [EventPlanTemplateController::class, 'copy'])
                ->middleware(['auth:sanctum', 'active', 'role:customer', 'throttle:event-plan-copies'])->name('copy');
        });
        Route::get('/event-plan-invites/{token}', [EventPlanMemberController::class, 'showInvite'])->middleware('throttle:30,1')->name('event-plan-invites.show');
        Route::post('/event-plan-invites/{token}/accept', [EventPlanMemberController::class, 'accept'])
            ->middleware(['auth:sanctum', 'active', 'throttle:10,1'])->name('event-plan-invites.accept');

        // Private event plans (WP-6.1). Customers make them; anyone invited may open one. EventPlanPolicy decides.
        Route::prefix('me/event-plans')->name('me.event-plans.')
            ->middleware(['auth:sanctum', 'active'])
            ->group(function () {
                Route::get('/', [EventPlanController::class, 'index'])->name('index');
                Route::post('/', [EventPlanController::class, 'store'])->middleware(['role:customer', 'throttle:event-plan-creates'])->name('store');
                Route::get('/{plan:ulid}', [EventPlanController::class, 'show'])->name('show');
                Route::patch('/{plan:ulid}', [EventPlanController::class, 'update'])->name('update');
                Route::delete('/{plan:ulid}', [EventPlanController::class, 'destroy'])->name('destroy');
                Route::get('/{plan:ulid}/recommendations', [EventPlanController::class, 'recommendations'])->name('recommendations');
                Route::post('/{plan:ulid}/suppliers', [EventPlanController::class, 'storeSupplier'])->name('suppliers.store');
                Route::patch('/{plan:ulid}/suppliers/{supplier}', [EventPlanController::class, 'updateSupplier'])->name('suppliers.update');
                Route::delete('/{plan:ulid}/suppliers/{supplier}', [EventPlanController::class, 'destroySupplier'])->name('suppliers.destroy');
                Route::post('/{plan:ulid}/invites', [EventPlanMemberController::class, 'invite'])->middleware('throttle:event-plan-invites')->name('invites.store');
                Route::patch('/{plan:ulid}/members/{member}', [EventPlanMemberController::class, 'update'])->name('members.update');
                Route::delete('/{plan:ulid}/members/{member}', [EventPlanMemberController::class, 'destroy'])->name('members.destroy');
                Route::post('/{plan:ulid}/leave', [EventPlanMemberController::class, 'leave'])->name('leave');
                Route::get('/{plan:ulid}/publication', [EventPlanPublicationController::class, 'show'])->name('publication.show');
                Route::post('/{plan:ulid}/publication/preview', [EventPlanPublicationController::class, 'preview'])->name('publication.preview');
                Route::post('/{plan:ulid}/publication', [EventPlanPublicationController::class, 'store'])->middleware('throttle:event-plan-publish')->name('publication.store');
                Route::delete('/{plan:ulid}/publication', [EventPlanPublicationController::class, 'destroy'])->name('publication.destroy');
                // The guest list (WP-6.4).
                Route::get('/{plan:ulid}/guests', [EventPlanGuestController::class, 'index'])->name('guests.index');
                Route::post('/{plan:ulid}/guests', [EventPlanGuestController::class, 'store'])->name('guests.store');
                Route::delete('/{plan:ulid}/guests', [EventPlanGuestController::class, 'clear'])->name('guests.clear');
                Route::post('/{plan:ulid}/guests/import', [EventPlanGuestController::class, 'import'])->middleware('throttle:uploads')->name('guests.import');
                Route::patch('/{plan:ulid}/guests/{guest}', [EventPlanGuestController::class, 'update'])->name('guests.update');
                Route::delete('/{plan:ulid}/guests/{guest}', [EventPlanGuestController::class, 'destroy'])->name('guests.destroy');
                // Private files (WP-6.5).
                Route::post('/{plan:ulid}/documents', [EventPlanDocumentController::class, 'store'])->middleware('throttle:uploads')->name('documents.store');
                Route::get('/{plan:ulid}/documents/{document}', [EventPlanDocumentController::class, 'download'])->name('documents.download');
                Route::patch('/{plan:ulid}/documents/{document}', [EventPlanDocumentController::class, 'update'])->name('documents.update');
                Route::delete('/{plan:ulid}/documents/{document}', [EventPlanDocumentController::class, 'destroy'])->name('documents.destroy');
                // The checklist, budget, payments, timeline, event day and inspiration board.
                Route::whereIn('list', array_keys(EventPlanService::LISTS))->group(function () {
                    Route::put('/{plan:ulid}/{list}/order', [EventPlanController::class, 'reorder'])->name('items.reorder');
                    Route::post('/{plan:ulid}/{list}', [EventPlanController::class, 'storeItem'])->name('items.store');
                    Route::patch('/{plan:ulid}/{list}/{item}', [EventPlanController::class, 'updateItem'])->name('items.update');
                    Route::delete('/{plan:ulid}/{list}/{item}', [EventPlanController::class, 'destroyItem'])->name('items.destroy');
                });
            });

        // A proposal on the customer's own request (WP-3.3); accepting it shares the contact (WP-3.4).
        Route::prefix('me/proposals')->name('me.proposals.')
            ->middleware(['auth:sanctum', 'active', 'role:customer'])
            ->group(function () {
                Route::get('/{ulid}', [MyProposalController::class, 'show'])->name('show');
                Route::post('/{ulid}/decline', [MyProposalController::class, 'decline'])->name('decline');
                Route::get('/{ulid}/messages', [MyProposalController::class, 'messages'])->name('messages.index');
                Route::post('/{ulid}/messages', [MyProposalController::class, 'sendMessage'])->middleware('throttle:inquiry-messages')->name('messages.store');
                Route::post('/{ulid}/accept', [MyProposalController::class, 'accept'])->name('accept');
            });

        // Supplier business profile (M09). Members only, enforced by SupplierPolicy (non-members get 404).
        Route::prefix('supplier/businesses')->name('supplier.businesses.')
            ->middleware(['auth:sanctum', 'active', 'role:supplier'])
            ->group(function () {
                Route::get('/', [BusinessController::class, 'index'])->name('index');
                Route::post('/', [BusinessController::class, 'store'])->name('store');
                Route::get('/{supplier:ulid}', [BusinessController::class, 'show'])->name('show');
                Route::get('/{supplier:ulid}/preview', [BusinessController::class, 'preview'])->name('preview');
                Route::patch('/{supplier:ulid}', [BusinessController::class, 'update'])->name('update');
                Route::delete('/{supplier:ulid}', [BusinessController::class, 'destroy'])->name('destroy');
                Route::post('/{supplier:ulid}/decisions/{action}/review', [BusinessController::class, 'askReview'])->middleware('throttle:10,1')->name('decisions.review');
                Route::put('/{supplier:ulid}/categories', BusinessSelectionController::class)
                    ->defaults('selection', 'categories')->name('categories');
                Route::put('/{supplier:ulid}/service-areas', BusinessSelectionController::class)
                    ->defaults('selection', 'service_areas')->name('service-areas');
                Route::put('/{supplier:ulid}/event-types', BusinessSelectionController::class)
                    ->defaults('selection', 'event_types')->name('event-types');
                // Category details (WP-2.12).
                Route::get('/{supplier:ulid}/attributes', [AttributeController::class, 'show'])->name('attributes.show');
                Route::put('/{supplier:ulid}/attributes', [AttributeController::class, 'update'])->name('attributes.update');
                Route::get('/{supplier:ulid}/entitlements', EntitlementController::class)->name('entitlements');
                Route::get('/{supplier:ulid}/stats', StatsController::class)->name('stats');
                Route::get('/{supplier:ulid}/stats.csv', [StatsController::class, 'csv'])->name('stats.csv');
                // Level and badges (recognition audit R-1).
                Route::get('/{supplier:ulid}/recognition', RecognitionController::class)->name('recognition');
                // Agreement to be shown in foreventsPh's own posts (WP-9.19), owner only.
                Route::get('/{supplier:ulid}/promo-consent', [PromoConsentController::class, 'show'])->name('promo-consent.show');
                Route::put('/{supplier:ulid}/promo-consent', [PromoConsentController::class, 'update'])->name('promo-consent.update');
                // Private points and weekly streak (owner decision 2026-12-24).
                Route::get('/{supplier:ulid}/points', PointsController::class)->name('points');
                // Public ranks this business holds now (owner request 2026-12-24).
                Route::get('/{supplier:ulid}/rankings', SupplierRankingController::class)->name('rankings');
                // Plan and manual payments (WP-4.2).
                Route::get('/{supplier:ulid}/billing', [BillingController::class, 'show'])->name('billing.show');
                Route::post('/{supplier:ulid}/billing/checkout', [BillingController::class, 'checkout'])->middleware('throttle:10,1')->name('billing.checkout');
                Route::get('/{supplier:ulid}/billing/payment-qr', [BillingController::class, 'qr'])->name('billing.qr');
                Route::get('/{supplier:ulid}/billing/payments/{payment}/receipt', [BillingController::class, 'receipt'])->name('billing.receipt');
                Route::post('/{supplier:ulid}/billing/payments/{payment}/withdraw', [BillingController::class, 'withdraw'])->name('billing.withdraw');
                Route::post('/{supplier:ulid}/billing/trial', [BillingController::class, 'trial'])->middleware('throttle:10,1')->name('billing.trial');
                Route::post('/{supplier:ulid}/billing/pro-window', [BillingController::class, 'proWindow'])->name('billing.pro-window');
                Route::post('/{supplier:ulid}/billing/cancel', [BillingController::class, 'cancel'])->name('billing.cancel');
                Route::post('/{supplier:ulid}/billing/resume', [BillingController::class, 'resume'])->name('billing.resume');
                // Featured weeks (WP-4.9).
                Route::get('/{supplier:ulid}/featured-weeks', [FeaturedWeekController::class, 'index'])->name('featured-weeks.index');
                Route::get('/{supplier:ulid}/featured-weeks/options', [FeaturedWeekController::class, 'options'])->name('featured-weeks.options');
                Route::post('/{supplier:ulid}/featured-weeks', [FeaturedWeekController::class, 'store'])->middleware('throttle:10,1')->name('featured-weeks.store');
                Route::patch('/{supplier:ulid}/featured-weeks/{placement:ulid}', [FeaturedWeekController::class, 'move'])->withoutScopedBindings()->middleware('throttle:10,1')->name('featured-weeks.move');
                Route::post('/{supplier:ulid}/featured-weeks/{placement:ulid}/refund-request', [FeaturedWeekController::class, 'refundRequest'])->withoutScopedBindings()->name('featured-weeks.refund-request');
                Route::get('/{supplier:ulid}/inquiries', [InquiryController::class, 'index'])->name('inquiries.index');
                Route::get('/{supplier:ulid}/inquiries/{inquiry}', [InquiryController::class, 'show'])->name('inquiries.show');
                Route::patch('/{supplier:ulid}/inquiries/{inquiry}', [InquiryController::class, 'update'])->name('inquiries.update');
                Route::post('/{supplier:ulid}/inquiries/{inquiry}/inbox', [InquiryController::class, 'release'])->name('inquiries.release');
                Route::get('/{supplier:ulid}/inquiries/{inquiry}/messages', [InquiryController::class, 'messages'])->name('inquiries.messages.index');
                Route::post('/{supplier:ulid}/inquiries/{inquiry}/messages', [InquiryController::class, 'sendMessage'])->middleware('throttle:inquiry-messages')->name('inquiries.messages.store');
                // Open jobs (WP-8.1): requests whose customer lets other verified suppliers apply.
                Route::get('/{supplier:ulid}/jobs', [OpenJobController::class, 'index'])->name('jobs.index');
                Route::post('/{supplier:ulid}/jobs/{job}/apply', [OpenJobController::class, 'apply'])->middleware('throttle:applications')->name('jobs.apply');
                // Lead inbox (WP-3.2): limited fields, no customer contact (§8.5).
                Route::get('/{supplier:ulid}/leads', [LeadController::class, 'index'])->name('leads.index');
                Route::get('/{supplier:ulid}/leads/{lead}', [LeadController::class, 'show'])->name('leads.show');
                Route::get('/{supplier:ulid}/leads/{lead}/messages', [LeadController::class, 'messages'])->name('leads.messages.index');
                Route::post('/{supplier:ulid}/leads/{lead}/messages', [LeadController::class, 'sendMessage'])->middleware('throttle:inquiry-messages')->name('leads.messages.store');
                Route::post('/{supplier:ulid}/leads/{lead}/decline', [LeadController::class, 'decline'])->name('leads.decline');
                // Proposal for a lead (WP-3.3): save draft, send, withdraw. Still no customer contact (BR-171).
                Route::put('/{supplier:ulid}/leads/{lead}/proposal', [ProposalController::class, 'save'])->name('leads.proposal.save');
                Route::post('/{supplier:ulid}/leads/{lead}/proposal/send', [ProposalController::class, 'send'])->middleware('throttle:proposals')->name('leads.proposal.send');
                Route::post('/{supplier:ulid}/leads/{lead}/proposal/withdraw', [ProposalController::class, 'withdraw'])->name('leads.proposal.withdraw');
                // Promo Studio (WP-2.15). Premium templates are checked against the plan in PromoStudioService.
                Route::prefix('/{supplier:ulid}/promo')->name('promo.')->group(function () {
                    Route::get('/', [PromoTemplateController::class, 'studio'])->name('studio');
                    Route::get('/templates', [PromoTemplateController::class, 'index'])->name('templates.index');
                    Route::get('/templates/{template}', [PromoTemplateController::class, 'show'])->name('templates.show');
                    Route::post('/templates/{template}/preview', [PromoTemplateController::class, 'preview'])->middleware('throttle:promo-renders')->name('templates.preview');
                    Route::post('/templates/{template}/events', [PromoTemplateController::class, 'event'])->name('templates.events');
                    Route::get('/designs', [PromoDesignController::class, 'index'])->name('designs.index');
                    Route::post('/designs', [PromoDesignController::class, 'store'])->name('designs.store');
                    Route::get('/designs/{design}', [PromoDesignController::class, 'show'])->name('designs.show');
                    Route::patch('/designs/{design}', [PromoDesignController::class, 'update'])->name('designs.update');
                    Route::delete('/designs/{design}', [PromoDesignController::class, 'destroy'])->name('designs.destroy');
                    Route::get('/designs/{design}/preview', [PromoDesignController::class, 'preview'])->withoutMiddleware('throttle:api')->middleware('throttle:promo-images')->name('designs.preview');
                    Route::post('/designs/{design}/export', [PromoDesignController::class, 'export'])->middleware('throttle:promo-renders')->name('designs.export');
                });
                // Saved replies and quotations (WP-4.8): the plan is checked on the server.
                Route::prefix('/{supplier:ulid}/replies')->name('replies.')->group(function () {
                    Route::get('/', [SavedReplyController::class, 'index'])->name('index');
                    Route::post('/', [SavedReplyController::class, 'store'])->name('store');
                    Route::patch('/{reply}', [SavedReplyController::class, 'update'])->name('update');
                    Route::delete('/{reply}', [SavedReplyController::class, 'destroy'])->name('destroy');
                });
                Route::prefix('/{supplier:ulid}/quotations')->name('quotations.')->group(function () {
                    Route::get('/', [QuotationController::class, 'index'])->name('index');
                    Route::get('/start', [QuotationController::class, 'start'])->name('start');
                    Route::post('/', [QuotationController::class, 'store'])->name('store');
                    Route::post('/preview', [QuotationController::class, 'draft'])->middleware('throttle:promo-renders')->name('draft');
                    Route::patch('/{quotation}', [QuotationController::class, 'update'])->name('update');
                    Route::delete('/{quotation}', [QuotationController::class, 'destroy'])->name('destroy');
                    Route::get('/{quotation}/preview', [QuotationController::class, 'preview'])->withoutMiddleware('throttle:api')->middleware('throttle:promo-images')->name('preview');
                    Route::post('/{quotation}/export', [QuotationController::class, 'export'])->middleware('throttle:promo-renders')->name('export');
                });
                Route::get('/{supplier:ulid}/services', [ServiceController::class, 'index'])->name('services.index');
                Route::post('/{supplier:ulid}/services', [ServiceController::class, 'store'])->name('services.store');
                Route::patch('/{supplier:ulid}/services/reorder', [ServiceController::class, 'reorder'])->name('services.reorder');
                Route::patch('/{supplier:ulid}/services/{service}', [ServiceController::class, 'update'])->name('services.update');
                Route::delete('/{supplier:ulid}/services/{service}', [ServiceController::class, 'destroy'])->name('services.destroy');
                Route::get('/{supplier:ulid}/packages', [PackageController::class, 'index'])->name('packages.index');
                Route::post('/{supplier:ulid}/packages', [PackageController::class, 'store'])->name('packages.store');
                Route::patch('/{supplier:ulid}/packages/reorder', [PackageController::class, 'reorder'])->name('packages.reorder');
                Route::patch('/{supplier:ulid}/packages/{package}', [PackageController::class, 'update'])->name('packages.update');
                Route::delete('/{supplier:ulid}/packages/{package}', [PackageController::class, 'destroy'])->name('packages.destroy');
                Route::post('/{supplier:ulid}/logo', BusinessImageController::class)->defaults('collection', 'logo')->middleware('throttle:uploads')->name('logo');
                Route::post('/{supplier:ulid}/cover', BusinessImageController::class)->defaults('collection', 'cover')->middleware('throttle:uploads')->name('cover');
                Route::get('/{supplier:ulid}/portfolio', [PortfolioController::class, 'index'])->name('portfolio.index');
                Route::post('/{supplier:ulid}/portfolio', [PortfolioController::class, 'store'])->middleware('throttle:uploads')->name('portfolio.store');
                Route::post('/{supplier:ulid}/portfolio/videos', [PortfolioController::class, 'storeVideo'])->middleware('throttle:uploads')->name('portfolio.videos.store');
                Route::patch('/{supplier:ulid}/portfolio/reorder', [PortfolioController::class, 'reorder'])->name('portfolio.reorder');
                Route::patch('/{supplier:ulid}/portfolio/{item}', [PortfolioController::class, 'update'])->name('portfolio.update');
                Route::delete('/{supplier:ulid}/portfolio/{item}', [PortfolioController::class, 'destroy'])->name('portfolio.destroy');
                Route::get('/{supplier:ulid}/albums', [PortfolioAlbumController::class, 'index'])->name('albums.index');
                Route::post('/{supplier:ulid}/albums', [PortfolioAlbumController::class, 'store'])->name('albums.store');
                Route::patch('/{supplier:ulid}/albums/reorder', [PortfolioAlbumController::class, 'reorder'])->name('albums.reorder');
                Route::patch('/{supplier:ulid}/albums/{album}', [PortfolioAlbumController::class, 'update'])->name('albums.update');
                Route::delete('/{supplier:ulid}/albums/{album}', [PortfolioAlbumController::class, 'destroy'])->name('albums.destroy');
                // Event collaborators (WP-2.17): the album owner's credits, then the credited supplier's side.
                Route::get('/{supplier:ulid}/albums/{album}/collaborators', [AlbumCollaboratorController::class, 'index'])->name('albums.collaborators.index');
                Route::post('/{supplier:ulid}/albums/{album}/collaborators', [AlbumCollaboratorController::class, 'store'])->middleware('throttle:30,1')->name('albums.collaborators.store');
                Route::delete('/{supplier:ulid}/albums/{album}/collaborators/{collaborator}', [AlbumCollaboratorController::class, 'destroy'])->name('albums.collaborators.destroy');
                Route::get('/{supplier:ulid}/collaborator-search', [AlbumCollaboratorController::class, 'search'])->name('collaborators.search');
                // Team members (audit R13): owners manage, editors view and can leave.
                Route::get('/{supplier:ulid}/team', [TeamController::class, 'index'])->name('team.index');
                Route::post('/{supplier:ulid}/team/invites', [TeamController::class, 'invite'])->middleware('throttle:10,60')->name('team.invites.store');
                Route::delete('/{supplier:ulid}/team/invites/{invite}', [TeamController::class, 'revoke'])->name('team.invites.destroy');
                Route::delete('/{supplier:ulid}/team/members/{member}', [TeamController::class, 'remove'])->name('team.members.destroy');
                Route::post('/{supplier:ulid}/team/leave', [TeamController::class, 'leave'])->name('team.leave');
                Route::post('/{supplier:ulid}/team/transfer', [TeamController::class, 'transfer'])->middleware('throttle:10,60')->name('team.transfer');
                Route::get('/{supplier:ulid}/team/activity', [TeamController::class, 'activity'])->name('team.activity');
                Route::get('/{supplier:ulid}/collaborations', [CollaborationController::class, 'index'])->name('collaborations.index');
                Route::post('/{supplier:ulid}/collaborations/{collaborator}/{action}', [CollaborationController::class, 'respond'])
                    ->whereIn('action', ['accept', 'decline', 'leave'])->name('collaborations.respond');
                Route::get('/{supplier:ulid}/verification', [SupplierVerificationController::class, 'show'])->name('verification.show');
                Route::post('/{supplier:ulid}/verification', [SupplierVerificationController::class, 'store'])->middleware('throttle:uploads')->name('verification.store');
                Route::post('/{supplier:ulid}/submit-for-review', [SupplierVerificationController::class, 'submitForReview'])->name('publication.submit');
                // The owner's own controls (WP-9.20): offline for a while, and its calendar (WP-9.50).
                Route::put('/{supplier:ulid}/paused', [SupplierVerificationController::class, 'pause'])->middleware('throttle:10,1')->name('publication.pause');
                Route::get('/{supplier:ulid}/availability', [AvailabilityController::class, 'index'])->name('availability.index');
                Route::put('/{supplier:ulid}/availability', [AvailabilityController::class, 'update'])->middleware('throttle:60,1')->name('availability.update');
                Route::post('/{supplier:ulid}/availability/bookings', [AvailabilityController::class, 'book'])->middleware('throttle:60,1')->name('availability.book');
                Route::put('/{supplier:ulid}/availability/events-per-day', [AvailabilityController::class, 'eventsPerDay'])->middleware('throttle:60,1')->name('availability.events-per-day');
            });

        // The second sign-in step of super admins (BR-313).
        Route::prefix('admin/two-factor')->name('admin.two-factor.')->middleware(['auth:sanctum', 'active', 'role:super_admin', 'throttle:two-factor'])->group(function () {
            Route::post('/', [AdminTwoFactorController::class, 'store'])->name('store');
            Route::post('/confirm', [AdminTwoFactorController::class, 'confirm'])->name('confirm');
        });

        // Admin taxonomy (M13): admin and super_admin via the `taxonomy.manage` permission.
        Route::prefix('admin')->name('admin.')
            ->middleware(['auth:sanctum', 'active', 'can:taxonomy.manage'])
            ->group(function () {
                Route::get('/categories', [AdminCategoryController::class, 'index'])->name('categories.index');
                Route::post('/categories', [AdminCategoryController::class, 'store'])->name('categories.store');
                Route::patch('/categories/{category:slug}', [AdminCategoryController::class, 'update'])->name('categories.update');
                Route::delete('/categories/{category:slug}', [AdminCategoryController::class, 'destroy'])->name('categories.destroy');
                // Category details (WP-2.12): definitions and choices; deactivate, never delete.
                Route::scopeBindings()->group(function () {
                    Route::get('/categories/{category:slug}/attributes', [AdminCategoryAttributeController::class, 'index'])->name('categories.attributes.index');
                    Route::post('/categories/{category:slug}/attributes', [AdminCategoryAttributeController::class, 'store'])->name('categories.attributes.store');
                    Route::patch('/categories/{category:slug}/attributes/{categoryAttribute}', [AdminCategoryAttributeController::class, 'update'])->name('categories.attributes.update');
                    Route::post('/categories/{category:slug}/attributes/{categoryAttribute}/options', [AdminCategoryAttributeController::class, 'storeOption'])->name('categories.attributes.options.store');
                    Route::patch('/categories/{category:slug}/attributes/{categoryAttribute}/options/{option}', [AdminCategoryAttributeController::class, 'updateOption'])->name('categories.attributes.options.update');
                });

                Route::get('/event-types', [AdminEventTypeController::class, 'index'])->name('event-types.index');
                Route::post('/event-types', [AdminEventTypeController::class, 'store'])->name('event-types.store');
                Route::patch('/event-types/{eventType:slug}', [AdminEventTypeController::class, 'update'])->name('event-types.update');
                Route::delete('/event-types/{eventType:slug}', [AdminEventTypeController::class, 'destroy'])->name('event-types.destroy');
                // What a new event plan of this type starts with (WP-6.7).
                Route::get('/event-types/{eventType:slug}/starter', [EventPlanStarterController::class, 'show'])->name('event-types.starter.show');
                Route::put('/event-types/{eventType:slug}/starter', [EventPlanStarterController::class, 'update'])->name('event-types.starter.update');
                Route::delete('/event-types/{eventType:slug}/starter', [EventPlanStarterController::class, 'destroy'])->name('event-types.starter.destroy');

                // The search dictionary (WP-9.8).
                Route::get('/search-terms', [AdminSearchTermController::class, 'index'])->name('search-terms.index');
                Route::post('/search-terms', [AdminSearchTermController::class, 'store'])->name('search-terms.store');
                Route::patch('/search-terms/{searchTerm}', [AdminSearchTermController::class, 'update'])->name('search-terms.update');
                Route::delete('/search-terms/{searchTerm}', [AdminSearchTermController::class, 'destroy'])->name('search-terms.destroy');

                // Planning guides (WP-5.2).
                Route::get('/guides', [AdminEventGuideController::class, 'index'])->name('guides.index');
                Route::post('/guides', [AdminEventGuideController::class, 'store'])->name('guides.store');
                Route::patch('/guides/{guide:slug}', [AdminEventGuideController::class, 'update'])->name('guides.update');
                Route::delete('/guides/{guide:slug}', [AdminEventGuideController::class, 'destroy'])->name('guides.destroy');

                Route::get('/locations', [AdminLocationController::class, 'index'])->name('locations.index');
                Route::get('/locations/readiness', [AdminLocationController::class, 'readiness'])->name('locations.readiness');
                Route::patch('/locations/{location:slug}', [AdminLocationController::class, 'update'])->name('locations.update');
            });

        Route::prefix('admin')->name('admin.')
            ->middleware(['auth:sanctum', 'active', 'can:suppliers.verify'])
            ->group(function () {
                Route::get('/verifications', [AdminVerificationController::class, 'index'])->name('verifications.index');
                Route::get('/verifications/{verification}', [AdminVerificationController::class, 'show'])->name('verifications.show');
                Route::get('/verifications/{verification}/evidence/{evidence}/download', [AdminVerificationController::class, 'downloadEvidence'])->name('verifications.evidence.download');
                Route::delete('/verifications/{verification}/evidence/{evidence}', [AdminVerificationController::class, 'deleteEvidence'])->name('verifications.evidence.delete');
                Route::post('/verifications/{verification}/approve', [AdminVerificationController::class, 'approve'])->name('verifications.approve');
                Route::post('/verifications/{verification}/request-info', [AdminVerificationController::class, 'requestInfo'])->name('verifications.request-info');
                Route::post('/verifications/{verification}/reject', [AdminVerificationController::class, 'reject'])->name('verifications.reject');
                Route::post('/verifications/{verification}/revoke', [AdminVerificationController::class, 'revoke'])->name('verifications.revoke');
            });

        // Monetization (WP-4.1, 4.2, 4.4). An admin checks payments; only a super admin changes plans, gives them or refunds (BR-237).
        Route::prefix('admin')->name('admin.')->middleware(['auth:sanctum', 'active', 'can:plans.manage'])->group(function () {
            Route::get('/plans', [AdminPlanController::class, 'index'])->name('plans.index');
            Route::patch('/plans/{plan:code}', [AdminPlanController::class, 'update'])->name('plans.update');
            Route::patch('/billing-settings', [AdminPlanController::class, 'updateSettings'])->name('billing-settings.update');
            // The QR picture suppliers pay with (WP-4.10).
            Route::get('/billing-settings/payment-qr', [AdminPlanController::class, 'qr'])->name('billing-settings.qr.show');
            Route::post('/billing-settings/payment-qr', [AdminPlanController::class, 'storeQr'])->middleware('throttle:uploads')->name('billing-settings.qr.store');
            Route::delete('/billing-settings/payment-qr', [AdminPlanController::class, 'destroyQr'])->name('billing-settings.qr.destroy');
        });
        Route::prefix('admin')->name('admin.')->middleware(['auth:sanctum', 'active', 'can:payments.manage'])->group(function () {
            Route::get('/payments', [AdminPaymentController::class, 'index'])->name('payments.index');
            Route::get('/payments/summary', [AdminPaymentController::class, 'summary'])->name('payments.summary');
            Route::get('/payments/{payment:ulid}/receipt', [AdminPaymentController::class, 'receipt'])->name('payments.receipt');
            Route::post('/payments/{payment:ulid}/confirm', [AdminPaymentController::class, 'confirm'])->name('payments.confirm');
            Route::post('/payments/{payment:ulid}/reject', [AdminPaymentController::class, 'reject'])->name('payments.reject');
            Route::get('/subscriptions', [AdminSubscriptionController::class, 'index'])->name('subscriptions.index');
        });
        Route::prefix('admin')->name('admin.')->middleware(['auth:sanctum', 'active', 'can:payments.adjust'])->group(function () {
            Route::post('/payments/{payment:ulid}/refund', [AdminPaymentController::class, 'refund'])->name('payments.refund');
            Route::post('/subscriptions/grant', [AdminSubscriptionController::class, 'grant'])->name('subscriptions.grant');
            Route::post('/subscriptions/{subscription:ulid}/extend', [AdminSubscriptionController::class, 'extend'])->name('subscriptions.extend');
            Route::post('/subscriptions/{subscription:ulid}/change', [AdminSubscriptionController::class, 'change'])->name('subscriptions.change');
            Route::post('/subscriptions/{subscription:ulid}/end', [AdminSubscriptionController::class, 'end'])->name('subscriptions.end');
        });
        Route::prefix('admin')->name('admin.')->middleware(['auth:sanctum', 'active', 'can:featured.manage'])->group(function () {
            Route::get('/featured', [AdminFeaturedPlacementController::class, 'index'])->name('featured.index');
            Route::post('/featured', [AdminFeaturedPlacementController::class, 'store'])->name('featured.store');
            Route::post('/featured/{placement:ulid}/end', [AdminFeaturedPlacementController::class, 'end'])->name('featured.end');
        });

        Route::prefix('admin')->name('admin.')
            ->middleware(['auth:sanctum', 'active', 'can:suppliers.moderate'])
            ->group(function () {
                Route::get('/suppliers', [AdminSupplierReviewController::class, 'index'])->name('suppliers.index');
                Route::get('/suppliers/{supplier}', [AdminSupplierReviewController::class, 'show'])->name('suppliers.show');
                Route::put('/suppliers/{supplier}/badges/{badge}', [AdminSupplierReviewController::class, 'badge'])->name('suppliers.badge');
                Route::post('/suppliers/{supplier}/publish', [AdminSupplierReviewController::class, 'publish'])->name('suppliers.publish');
                Route::post('/suppliers/{supplier}/unpublish', [AdminSupplierReviewController::class, 'unpublish'])->name('suppliers.unpublish');
                Route::post('/suppliers/{supplier}/reject', [AdminSupplierReviewController::class, 'reject'])->name('suppliers.reject');
                Route::post('/suppliers/{supplier}/suspend', [AdminSupplierReviewController::class, 'suspend'])->name('suppliers.suspend');
                Route::post('/suppliers/{supplier}/reinstate', [AdminSupplierReviewController::class, 'reinstate'])->name('suppliers.reinstate');
                // Email to suppliers (WP-2.7a).
                Route::get('/supplier-messages/suppliers', [AdminSupplierMessageController::class, 'suppliers'])->name('supplier-messages.suppliers');
                Route::get('/supplier-messages/count', [AdminSupplierMessageController::class, 'count'])->name('supplier-messages.count');
                Route::post('/supplier-messages', [AdminSupplierMessageController::class, 'store'])->middleware('throttle:supplier-messages')->name('supplier-messages.store');
                // "Best of foreventsPh" picks (WP-2.4).
                Route::post('/portfolio/{item:ulid}/curate', [AdminPortfolioCurationController::class, 'store'])->name('portfolio.curate');
                Route::delete('/portfolio/{item:ulid}/curate', [AdminPortfolioCurationController::class, 'destroy'])->name('portfolio.uncurate');
                // "Best of the month" (owner request 2026-12-24).
                Route::get('/monthly-rankings/{month}', [AdminMonthlyRankingController::class, 'show'])->name('monthly-rankings.show');
                Route::get('/monthly-rankings/{month}/recap', [AdminMonthlyRankingController::class, 'recap'])->name('monthly-rankings.recap');
                Route::post('/monthly-rankings/{month}/items/{item:ulid}/exclude', [AdminMonthlyRankingController::class, 'exclude'])->name('monthly-rankings.exclude');
                Route::delete('/monthly-rankings/{month}/items/{item:ulid}/exclude', [AdminMonthlyRankingController::class, 'restore'])->name('monthly-rankings.restore');
                Route::post('/monthly-rankings/{month}/publish', [AdminMonthlyRankingController::class, 'publish'])->name('monthly-rankings.publish');
                Route::post('/monthly-rankings/{month}/unpublish', [AdminMonthlyRankingController::class, 'unpublish'])->name('monthly-rankings.unpublish');
                // Supplier rankings review (owner request 2026-12-24): spike flags and exclusions.
                Route::get('/rankings', [AdminSupplierRankingController::class, 'index'])->name('rankings.index');
                Route::post('/rankings/exclusions', [AdminSupplierRankingController::class, 'exclude'])->name('rankings.exclude');
                Route::delete('/rankings/exclusions/{supplier:ulid}', [AdminSupplierRankingController::class, 'restore'])->name('rankings.restore');
                // Editorial spotlight (recognition audit R-3).
                Route::get('/spotlight', [AdminEditorialPickController::class, 'index'])->name('spotlight.index');
                Route::post('/spotlight', [AdminEditorialPickController::class, 'store'])->name('spotlight.store');
                Route::post('/spotlight/{pick:ulid}/end', [AdminEditorialPickController::class, 'end'])->name('spotlight.end');
                // Take one photo or video down, or undo that (M33).
                Route::post('/portfolio/{item:ulid}/remove', [AdminPortfolioModerationController::class, 'remove'])->name('portfolio.remove');
                Route::post('/portfolio/{item:ulid}/restore', [AdminPortfolioModerationController::class, 'restore'])->name('portfolio.restore');
                // Take one package, service, logo or cover offline (WP-9.33).
                Route::post('/packages/{package:ulid}/remove', [AdminOfferingModerationController::class, 'removePackage'])->name('packages.remove');
                Route::post('/packages/{package:ulid}/restore', [AdminOfferingModerationController::class, 'restorePackage'])->name('packages.restore');
                Route::post('/services/{service:ulid}/remove', [AdminOfferingModerationController::class, 'removeService'])->name('services.remove');
                Route::post('/services/{service:ulid}/restore', [AdminOfferingModerationController::class, 'restoreService'])->name('services.restore');
                Route::post('/suppliers/{supplier:ulid}/images/{image}/remove', [AdminOfferingModerationController::class, 'removeImage'])->name('suppliers.images.remove');
                // Inquiries and spam scores, without the people or the messages (WP-9.33).
                Route::get('/inquiries', [AdminInquiryController::class, 'index'])->name('inquiries.index');
                // Requests to review a decision (O-05, BR-317). Requests about an account also need `users.manage`.
                Route::get('/review-requests', [AdminReviewRequestController::class, 'index'])->name('review-requests.index');
                Route::post('/review-requests/{action:ulid}/refuse', [AdminReviewRequestController::class, 'refuse'])->name('review-requests.refuse');
                // Content reports (WP-2.11).
                Route::get('/reports', [AdminContentReportController::class, 'index'])->name('reports.index');
                Route::get('/reports/{report:ulid}/message', [AdminContentReportController::class, 'message'])->name('reports.message');
                Route::post('/reports/{report:ulid}/dismiss', [AdminContentReportController::class, 'dismiss'])->name('reports.dismiss');
                Route::post('/reports/{report:ulid}/action', [AdminContentReportController::class, 'action'])->name('reports.action');
            });

        // Event request follow-up (WP-2.5).
        Route::prefix('admin')->name('admin.')
            ->middleware(['auth:sanctum', 'active', 'can:event-requests.moderate'])
            ->group(function () {
                Route::get('/event-requests', [AdminEventRequestController::class, 'index'])->name('event-requests.index');
                Route::get('/event-requests/{eventRequest:ulid}', [AdminEventRequestController::class, 'show'])->name('event-requests.show');
                Route::post('/event-requests/{eventRequest:ulid}/close', [AdminEventRequestController::class, 'close'])->name('event-requests.close');
                Route::post('/event-requests/{eventRequest:ulid}/reject-spam', [AdminEventRequestController::class, 'rejectSpam'])->name('event-requests.reject-spam');
                // Matching (WP-3.1).
                Route::post('/event-requests/{eventRequest:ulid}/match', [AdminEventRequestController::class, 'match'])->name('event-requests.match');
            });

        // Background work and signals for the overview (WP-9.20).
        Route::prefix('admin')->name('admin.')->middleware(['auth:sanctum', 'active', 'can:admin.access'])->group(function () {
            Route::get('/system-status', [AdminSystemStatusController::class, 'show'])->name('system-status.show');
            Route::post('/system-status/retry-jobs', [AdminSystemStatusController::class, 'retry'])->middleware(['can:settings.manage', 'throttle:10,1'])->name('system-status.retry');
            Route::put('/publication-settings', [AdminSystemStatusController::class, 'publication'])->middleware('can:settings.manage')->name('publication-settings.update');
        });

        // The hero guests see on Home (WP-9.39).
        Route::prefix('admin/home-hero')->name('admin.home-hero.')
            ->middleware(['auth:sanctum', 'active', 'can:content-studio.manage'])
            ->group(function () {
                Route::get('/', [AdminHomeHeroController::class, 'show'])->name('show');
                Route::put('/', [AdminHomeHeroController::class, 'update'])->name('update');
                Route::post('/photos', [AdminHomeHeroController::class, 'storePhoto'])->middleware('throttle:uploads')->name('photos.store');
                Route::delete('/photos/{photo}', [AdminHomeHeroController::class, 'destroyPhoto'])->name('photos.destroy');
            });

        // OD-15 matching limits (WP-3.1).
        Route::prefix('admin')->name('admin.')
            ->middleware(['auth:sanctum', 'active', 'can:settings.manage'])
            ->group(function () {
                Route::get('/matching-settings', [AdminMatchingSettingsController::class, 'show'])->name('matching-settings.show');
                Route::put('/matching-settings', [AdminMatchingSettingsController::class, 'update'])->name('matching-settings.update');
            });

        // Published event plans (WP-6.1): moderation, numbers and the recommendation points.
        Route::prefix('admin')->name('admin.')->middleware(['auth:sanctum', 'active', 'can:reports.manage'])->group(function () {
            Route::get('/event-plans', [AdminEventPlanTemplateController::class, 'index'])->name('event-plans.index');
            Route::get('/event-plans/{template:ulid}', [AdminEventPlanTemplateController::class, 'show'])->name('event-plans.show');
            foreach (['approve', 'reject', 'hide', 'restore', 'suspend-publishing', 'allow-publishing'] as $action) {
                Route::post("/event-plans/{template:ulid}/{$action}", [AdminEventPlanTemplateController::class, 'decide'])->defaults('action', $action)->name("event-plans.{$action}");
            }
        });
        Route::prefix('admin')->name('admin.')->middleware(['auth:sanctum', 'active', 'can:analytics.platform'])->group(function () {
            Route::get('/event-plan-analytics', [AdminEventPlanAnalyticsController::class, 'show'])->name('event-plan-analytics.show');
            Route::get('/event-plan-analytics.csv', [AdminEventPlanAnalyticsController::class, 'csv'])->middleware('can:data.export')->name('event-plan-analytics.csv');
        });
        Route::prefix('admin')->name('admin.')->middleware(['auth:sanctum', 'active', 'can:settings.manage'])->group(function () {
            Route::get('/event-plan-weights', [AdminEventPlanAnalyticsController::class, 'weights'])->name('event-plan-weights.show');
            Route::put('/event-plan-weights', [AdminEventPlanAnalyticsController::class, 'updateWeights'])->name('event-plan-weights.update');
        });

        // Promo Studio template manager (WP-2.15). Files are on the private disk and never get a public address.
        Route::prefix('admin/promo')->name('admin.promo.')
            ->middleware(['auth:sanctum', 'active', 'can:promo-templates.manage'])
            ->group(function () {
                Route::get('/options', [AdminPromoTemplateController::class, 'options'])->name('options');
                Route::post('/preview', [AdminPromoTemplateController::class, 'preview'])->middleware('throttle:promo-renders')->name('preview');
                Route::get('/templates', [AdminPromoTemplateController::class, 'index'])->name('templates.index');
                Route::post('/templates', [AdminPromoTemplateController::class, 'store'])->name('templates.store');
                Route::patch('/templates/{template:ulid}', [AdminPromoTemplateController::class, 'update'])->name('templates.update');
                Route::post('/templates/{template:ulid}/publish', [AdminPromoTemplateController::class, 'publish'])->name('templates.publish');
                Route::post('/templates/{template:ulid}/unpublish', [AdminPromoTemplateController::class, 'unpublish'])->name('templates.unpublish');
                Route::post('/templates/{template:ulid}/duplicate', [AdminPromoTemplateController::class, 'duplicate'])->name('templates.duplicate');
                Route::post('/templates/{template:ulid}/preview-image', [AdminPromoTemplateController::class, 'upload'])->defaults('file', 'preview')->middleware('throttle:uploads')->name('templates.preview-image.store');
                Route::delete('/templates/{template:ulid}/preview-image', [AdminPromoTemplateController::class, 'removeFile'])->defaults('file', 'preview')->name('templates.preview-image.destroy');
                Route::get('/templates/{template:ulid}/artwork', [AdminPromoTemplateController::class, 'artwork'])->name('templates.artwork');
                Route::post('/templates/{template:ulid}/artwork', [AdminPromoTemplateController::class, 'upload'])->defaults('file', 'artwork')->middleware('throttle:uploads')->name('templates.artwork.store');
                Route::delete('/templates/{template:ulid}/artwork', [AdminPromoTemplateController::class, 'removeFile'])->defaults('file', 'artwork')->name('templates.artwork.destroy');
                Route::get('/collections', [AdminPromoCollectionController::class, 'index'])->name('collections.index');
                Route::post('/collections', [AdminPromoCollectionController::class, 'store'])->name('collections.store');
                Route::patch('/collections/{collection:ulid}', [AdminPromoCollectionController::class, 'update'])->name('collections.update');
                Route::delete('/collections/{collection:ulid}', [AdminPromoCollectionController::class, 'destroy'])->name('collections.destroy');
            });

        // Content Studio (WP-9.19): social media posts from recorded data. Pictures are on the private disk; nothing is posted from here.
        Route::prefix('admin/content')->name('admin.content.')
            ->middleware(['auth:sanctum', 'active', 'can:content-studio.manage'])
            ->group(function () {
                Route::get('/overview', [AdminContentStudioController::class, 'overview'])->name('overview');
                Route::get('/options', [AdminContentStudioController::class, 'options'])->name('options');
                Route::get('/suppliers', [AdminContentStudioController::class, 'suppliers'])->name('suppliers');
                Route::post('/data', [AdminContentStudioController::class, 'data'])->name('data');
                Route::get('/templates', [AdminContentTemplateController::class, 'index'])->name('templates.index');
                Route::get('/templates/{template:ulid}/sample', [AdminContentTemplateController::class, 'sample'])->middleware('throttle:promo-images')->name('templates.sample');
                Route::post('/templates/{template:ulid}/duplicate', [AdminContentTemplateController::class, 'duplicate'])->name('templates.duplicate');
                Route::patch('/templates/{template:ulid}', [AdminContentTemplateController::class, 'update'])->name('templates.update');
                Route::delete('/templates/{template:ulid}', [AdminContentTemplateController::class, 'destroy'])->name('templates.destroy');
                Route::get('/posts', [AdminGeneratedContentController::class, 'index'])->name('posts.index');
                Route::post('/posts', [AdminGeneratedContentController::class, 'store'])->name('posts.store');
                Route::prefix('/posts/{content:ulid}')->name('posts.')->group(function () {
                    Route::get('/', [AdminGeneratedContentController::class, 'show'])->name('show');
                    Route::patch('/', [AdminGeneratedContentController::class, 'update'])->name('update');
                    Route::put('/data', [AdminGeneratedContentController::class, 'refresh'])->name('refresh');
                    Route::get('/photos', [AdminContentStudioController::class, 'photos'])->name('photos');
                    Route::get('/thumbnail', [AdminGeneratedContentController::class, 'thumbnail'])->middleware('throttle:promo-images')->name('thumbnail');
                    Route::get('/images/{ratio}/{slide}', [AdminGeneratedContentController::class, 'image'])->middleware('throttle:promo-images')->name('image');
                    Route::post('/preview', [AdminGeneratedContentController::class, 'preview'])->middleware('throttle:promo-renders')->name('preview');
                    Route::post('/caption', [AdminGeneratedContentController::class, 'caption'])->name('caption');
                    Route::post('/duplicate', [AdminGeneratedContentController::class, 'duplicate'])->name('duplicate');
                    Route::post('/submit', [AdminGeneratedContentController::class, 'submit'])->name('submit');
                    Route::post('/return', [AdminGeneratedContentController::class, 'return'])->name('return');
                    Route::post('/approve', [AdminGeneratedContentController::class, 'approve'])->middleware('throttle:promo-renders')->name('approve');
                    Route::post('/reopen', [AdminGeneratedContentController::class, 'reopen'])->name('reopen');
                    Route::post('/schedule', [AdminGeneratedContentController::class, 'schedule'])->name('schedule');
                    Route::post('/publish', [AdminGeneratedContentController::class, 'publish'])->name('publish');
                    Route::post('/archive', [AdminGeneratedContentController::class, 'archive'])->name('archive');
                    Route::post('/restore', [AdminGeneratedContentController::class, 'restore'])->name('restore');
                });
            });

        // User accounts (M33).
        Route::prefix('admin')->name('admin.')
            ->middleware(['auth:sanctum', 'active', 'can:users.manage'])
            ->group(function () {
                Route::get('/users', [AdminUserController::class, 'index'])->name('users.index');
                Route::get('/users/{user:ulid}', [AdminUserController::class, 'show'])->name('users.show');
                Route::post('/users/{user:ulid}/suspend', [AdminUserController::class, 'suspend'])->name('users.suspend');
                Route::post('/users/{user:ulid}/reinstate', [AdminUserController::class, 'reinstate'])->name('users.reinstate');
            });

        // Support tickets and visitors' help chats (WP-9.15, WP-9.18).
        Route::prefix('admin/support')->name('admin.support.')
            ->middleware(['auth:sanctum', 'active', 'can:support.manage'])
            ->group(function () {
                Route::get('/', [AdminSupportController::class, 'index'])->name('index');
                Route::get('/stats', [AdminSupportController::class, 'stats'])->name('stats');
                Route::get('/{thread:ulid}', [AdminSupportController::class, 'show'])->name('show');
                Route::patch('/{thread:ulid}', [AdminSupportController::class, 'update'])->name('update');
                Route::post('/{thread:ulid}/messages', [AdminSupportController::class, 'reply'])->name('reply');
                Route::post('/{thread:ulid}/notes', [AdminSupportController::class, 'note'])->name('note');
                Route::get('/{thread:ulid}/attachments/{attachment}', [AdminSupportController::class, 'download'])->name('attachments.show');
            });

        // KPI report (WP-3.5, §20): aggregates only.
        Route::prefix('admin')->name('admin.')
            ->middleware(['auth:sanctum', 'active', 'can:analytics.platform'])
            ->group(function () {
                Route::get('/kpis', AdminKpiController::class)->name('kpis');
                Route::get('/search-insights', AdminSearchInsightsController::class)->name('search-insights');
                // Market report (WP-5.4).
                Route::get('/market-report', [AdminMarketReportController::class, 'show'])->name('market-report');
                Route::get('/market-report.csv', [AdminMarketReportController::class, 'csv'])->middleware('can:data.export')->name('market-report.csv');
            });

        Route::prefix('admin')->name('admin.')
            ->middleware(['auth:sanctum', 'active', 'can:audit-logs.view'])
            ->group(function () {
                Route::get('/audit-logs', [AdminAuditLogController::class, 'index'])->name('audit-logs.index');
            });
    });
