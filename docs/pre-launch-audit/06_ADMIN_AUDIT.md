# 06. Admin audit

> **Update, 30 December 2026 (WP-9.33):** the remaining findings that code can fix were handled. See [document 15](15_REMEDIATION_REPORT_2.md) for each one, and for what was left and why.

**Result:** an admin can run the platform day to day. Every queue that needs a decision has a page, a count on the overview and an audit record. The gaps are moderation of single items, alerts outside the admin area, and business figures for Pro.

## Coverage

| Area | State | Note |
|---|---|---|
| Overview | Working | Counts for eight queues, 30-day figures, warnings when the scheduler or queue is down |
| Users | Working | Emails masked in lists; searches and opened accounts are recorded |
| Suppliers | Partial | The full list exists only as a filter under Publication review (L-04) |
| Publication | Working | Six states; automatic publishing is off by default |
| Verification | Working | Reason required for every decision except approval; evidence deleted after 90 days |
| Photo moderation | Working | |
| Text, package, logo and cover moderation | Missing | M-12 |
| Reports | Working | |
| Inquiries and spam | Missing | No page for looking into abuse (L-03) |
| Event requests, leads | Working | |
| Payments and subscriptions | Working | Confirm, reject, refund record, give, extend, end |
| Duplicate businesses | Partial | Warning at review; no merge |
| Categories, event types, towns | Working | |
| Featured (paid) | Working | |
| Support | Working | |
| KPI report | Partial | L-07 |
| Audit log | Working | |

Access was checked by the automated tests (role refused, super-admin-only actions refused) and with requests from guests, which are sent to sign in.

## Findings

### M-11. Admins learn about new work only when they open the admin area

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | Admin, and every supplier waiting for a decision |
| Page or component | Payments, verification, publication, reports |
| Evidence | No email or other outside alert is sent for a new payment, verification, submission or report. The email list in `app/Notifications/InAppNotice.php:20` has no admin type |
| Reproduction | Submit a business for review and check outgoing mail |
| Expected | A paying supplier or a serious report reaches an admin the same day |
| Actual | It waits until someone opens the site |
| Recommended solution | One daily summary email ("3 payments, 2 reviews waiting"), sent only when something waits |
| Launch impact | Not a blocker if an admin checks the overview twice a day |
| Complexity | Small |

### M-12. An admin cannot hide one bad item

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | Admin, customers, the supplier |
| Page or component | Reports; `ContentReportService` |
| Evidence | Photos can be hidden one by one. A package, service, text, logo or cover cannot; the only action is on the whole business |
| Reproduction | Report a package, then try to remove only that package as an admin |
| Expected | The offending item is hidden and the business stays online |
| Actual | The admin must take the whole business offline or ask the supplier |
| Recommended solution | Add "Hide" for packages and services, and "Remove" for logo and cover, with a reason and an audit record |
| Launch impact | Acceptable for a small beta |
| Complexity | Medium |

### Low

| ID | Finding | Evidence | Recommended solution | Complexity |
|---|---|---|---|---|
| L-03 | No admin view of inquiries or spam scores | Spam is scored in `SupplierInquiryController` but there is no admin page | A list with date, supplier, score and no message text by default | Medium |
| L-04 | The supplier directory is hidden under "Publication review" and can be searched by name only | Admin menu; `publication-queue.tsx` | A "Suppliers" menu entry with filters for town, category, plan and verification | Medium |
| L-07 | The KPI report has no Pro subscribers, trial conversion, churn, sign-ups or funnel | KPI page and `KpiController` | Add these before Pro is sold | Medium |
| L-08 | Suspending a user leaves their business online | The admin is warned, so this is known behaviour | Offer "also unpublish the business" in the same dialog | Small |
| L-15 | Two settings named `inquiry_rate_limit_*` are stored but not used | Seeded settings; limits are constants in the code | Remove them, or use them when H-06 is fixed | Small |
| L-21 | On a 320 px wide phone the bell covers the end of the logo in the admin header | Screenshots of `/admin/payments` and `/admin/users` at 320 px; `dashboard-shell.tsx:111-126` | Show only the logo mark below 360 px, or move Sign out into the menu | Small |
| L-22 | "End now" buttons are announced as "End plan of X now", so voice control users who say "End now" may not reach them. The wide-screen admin pages report the same rule once each, probably for the logo link | axe rule `label-content-name-mismatch`; `payments.tsx:383` | Start the label with the visible words: "End now: plan of X" | Small |

## Admin routine for a controlled beta

Open the overview each morning and evening. Decide payments first, then publication, verification and reports. Confirm a payment only after the money is seen in the GCash account, never from the receipt picture alone.
