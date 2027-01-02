# Implementation log

One work package: **WP-9.55, release candidate**, 2 January 2027, branch `wp-9.55-release-candidate`. Test results are in [REGRESSION_REPORT.md](REGRESSION_REPORT.md).

| Part | What was wrong | What changed | Main files | New or changed tests |
|---|---|---|---|---|
| Unsaved forms | UX-01, UX-02, TE-04 | Forms and the message form use the one Back listener that runs before Inertia | `hooks/use-back-to-close.ts`, `hooks/use-leave-warning.ts`, `supplier-inquiry-dialog.tsx` | E2E-35 |
| Messages and limits | FN-01, FN-02, TE-01, UX-05, UX-06 | One way to write a mobile number, stricter email, index, number checked before Messenger opens | `SupplierInquiryController.php`, migration `2027_01_13_100000` | `SupplierPublicInquiryApiTest`, `public-inquiry.test.tsx` |
| Refunds | FN-03 | The payment and the period use the same moment | `SubscriptionService.php` | `FairBillingApiTest` |
| Personal data | SE-01 | Calendar rows are erased with a deleted business | `PurgeOldPersonalData.php` | `RetentionPurgeTest` |
| Search engines | TE-03 | Own titles and descriptions from the server | `PageController.php`, `app.blade.php` | `SearchEngineTest` |
| Date search and filters | UX-03, UX-04, AC-01 | One button on phones, filters in use are kept, focus goes to the result | `date-search.tsx`, `discovery.tsx`, `filter-sidebar.tsx` | `availability.test.tsx` |
| Supplier calendar | UX-14, AC-02, TE-05 | Right counts, no old error, private note folded away | `availability-calendar.tsx` | `availability.test.tsx`, `self-service.pw.ts` |
| Supplier pages | UX-12, UX-13, UX-15, UI-05, UI-07 | Refused payment at the top, right next step, calmer photo list and profile head | `plan.tsx`, `status.ts`, `portfolio.tsx`, `profile.tsx`, `overview.tsx` | `supplier-plan`, `supplier-next-steps`, `supplier-portfolio` |
| Admin pages | UX-17 to UX-20 | Tickets first, clear message after reinstate, town and price unit shown | `support.tsx`, `publication-queue.tsx`, `SupplierReviewController.php` | `PreLaunchFixesApiTest` |
| Look | UI-01 to UI-04, UI-06, UX-07 to UX-09 | One main button per view, work before suppliers on Home, button row of dialogs stays in view | `site-header.tsx`, `home.tsx`, `ui/dialog.tsx`, `location.tsx` | Browser sweep |
| Messages on forms | AC-03, AC-04 | Group message above the group, badge apart from its label | `lib/field-messages.ts`, `dashboard-shell.tsx` | `field-messages.test.tsx` |

## Independent review

A reviewer who did not write the code read the whole change and used it in a browser. No P0 or P1. It found two P2 faults, both made by this work package:

1. The new number cleaner turned some numbers from abroad into local ones (`+960 771 2345` became `0960 771 2345`), and missed `+63 (0)917…`. **Corrected, with both cases in the test.**
2. The up and down buttons for photos had been removed, against `UI_UX_GUIDELINES.md` §11. **Put back.**

Of its smaller findings, these were corrected: focus that could jump later, no focus after Enter in the guest field, no next step after a refused payment, a misplaced comment. Accepted: TE-07, and a question about unsaved changes on an event request that was emptied again.

## Limits

No change was made to prices, plans, permissions or stored consent texts. No record is changed by the migration.
