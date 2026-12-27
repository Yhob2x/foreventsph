# Implementation changelog of the audit (WP-9.20)

2026-12-27, branch `self-service-audit`, from `bac0b6d`. The user-facing summary is in `docs/CHANGELOG.md`. Finding numbers are those of `FOREVENTSPH_BASELINE_AUDIT.md`.

| Part | Where | Findings |
|---|---|---|
| Database | `2027_01_05_100000_add_supplier_self_service`: table `supplier_unavailable_dates`, column `suppliers.paused_at`. Only adds; can be rolled back | B-07, B-08 |
| Publication | `SupplierVerificationService`: automatic publishing, pause, checks at publish, same-photo match | B-02, B-04, B-06, B-07, B-17 |
| Dates | `UnavailableDateController`, `SupplierUnavailableDate`, discovery filter, matching, open jobs, inquiry form | B-08 |
| Reminders | `RemindStuckSuppliers`, daily at 09:00 | B-19 |
| Operations | `SystemStatus`, `SystemStatusController`, `system-attention.tsx` | B-01, B-05 |
| Billing | `SubscriptionService`, `FeaturedWeekService`, `AdvanceSubscriptions` | B-03 |
| Portfolio and profile | `PortfolioAlbumService`, `PortfolioService`, `SupplierProfileService` | B-10, B-12, B-14, B-16 |
| Discovery | Price sort, rotation, suggestions, featured filters, "New on foreventsPh" | B-20 to B-25 |
| Security | Support storage limit, consent, erasure, visitor notices | B-26 |
| Supplier screens | `business-controls.tsx`, `unavailable-dates.tsx`, Copy, leave warning, verification page | B-07 to B-09, B-11, B-13, B-15, B-18 |

**To install:** back up the database, `php artisan migrate`, `npm run build`. No new package, service, key or permission. Automatic publishing stays off.

**To undo:** `php artisan migrate:rollback --step=1` when it is the last migration run, then the previous commit. This deletes the entered dates. Profiles paused at that time stay offline and then need an admin, so put them back online first.
