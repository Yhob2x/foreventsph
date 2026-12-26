# Security remediation log

2026-12-26, WP-9.10, branch `security-audit`. The full findings are in `SECURITY_AUDIT_REPORT.md`.

## Round 1: findings of the six auditors

| ID | Changed files |
|---|---|
| SEC-01, SEC-02, SEC-12 | `app/Providers/AppServiceProvider.php` |
| SEC-03 | `app/Http/Middleware/EnsureUserIsActive.php`, `app/Providers/AppServiceProvider.php` (sign-out listener) |
| SEC-05 | `resources/views/app.blade.php` |
| SEC-06 | `app/Services/EventPlans/EventPlanGuestService.php` |
| SEC-07 | `app/Services/EventPlans/EventPlanMemberService.php`, `app/Services/Suppliers/SupplierTeamService.php` |
| SEC-08 | `app/Services/Suppliers/SupplierVerificationService.php` |
| SEC-09, SEC-21 | `app/Http/Controllers/Api/Admin/PaymentController.php` |
| SEC-10 | `app/Support/Auth/KnownAdminDevice.php`, `app/Actions/Fortify/ResetUserPassword.php` |
| SEC-11 | `app/Notifications/ResetAdminPassword.php` (new), `app/Models/User.php` |
| SEC-13 | `app/Http/Middleware/RefuseMalformedInput.php` (new), `bootstrap/app.php`, date and link rules in the Form Requests, `RankingController`, `PortfolioFeedController`, `PortfolioController` |
| SEC-14 | `config/database.php` |
| SEC-15 | `app/Support/Discovery/SearchIntent.php` |
| SEC-16 | `app/Services/Suppliers/SupplierOfferingService.php`, `PortfolioAlbumService.php` |
| SEC-17 | `SupplierProfileRules`, `SupplierVerificationController`, `SaveEventPlanItemRequest` |
| SEC-18 | `resources/js/lib/utils.ts` and four pages |
| SEC-19 | `authorize()` in five Form Requests |
| SEC-20 | `app/Console/Commands/DeployCheck.php` |
| SEC-22 | `app/Http/Resources/Public/PublicSupplierResource.php` |
| SEC-23 | `resources/js/lib/auth/session.ts` |
| SEC-24 | `app/Http/Controllers/Api/Auth/GoogleSignInController.php` |
| Hardening | `SubscriptionService::confirm()` and `refund()` read the business before the transaction, so MySQL cannot answer from before the lock |

## Round 2: gaps found by the independent reviewer

| Gap | Correction |
|---|---|
| New finding SEC-04, User-Agent | `app/Support/Audit/AuditLogger.php` |
| SEC-01: visitors without a pending sign-in shared one count | They now have the address limit only |
| SEC-07: links of a suspended or closed account still worked | The inviter is checked again when a link is used |
| SEC-08: a new name and Page hid the connection | A suspended business of the same owner is always shown |
| SEC-09: other separators and look-alike characters | Refused at checkout and when booking a featured week |
| SEC-20: `REMOTE_ADDR`, mail failover to the log, sync queue | Refused |

## Round 3: variants found when the reviewer checked round 2

| Variant | Correction |
|---|---|
| SEC-08: give the suspended business to a friend first, then start again | A suspended business cannot get a new owner (`SupplierTeamService::transfer`) |
| SEC-09: "GCash 1234567890123" against "1234567890123", and references of hyphens only | A long number is compared without the words around it; at least 4 letters or digits are needed. Tabs and special spaces from a copied receipt become plain spaces |

The reviewer found nothing Critical or High in the last look. The round 3 corrections were checked with tests, not by the reviewer again.

## Behaviour that changed on purpose

- An admin sign-out ends the sessions of that admin on all devices. `API_DOCUMENTATION.md` already promised this.
- Open invites of a plan administrator end when the role is taken away. One line of `EventPlanApiTest` expected the opposite and was changed.
- A suspended business cannot be transferred to a new owner.
- Text that is not valid UTF-8 gets `400` instead of `500`.

No migration. Run `npm run build`.

## Final verification

After round 3 the full PHP suite (1,371 passed) and the full browser suite (207 passed, 1 skipped) ran on the final code. The figures of every check are in section 5 of `SECURITY_AUDIT_REPORT.md`.

The hardening of `SubscriptionService` was checked by reading only. Its effect shows only with parallel requests on MySQL (R-01).
