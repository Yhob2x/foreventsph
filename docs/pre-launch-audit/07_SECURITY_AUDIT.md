# 07. Security audit

> **Update, 30 December 2026 (WP-9.33):** the remaining findings that code can fix were handled. See [document 15](15_REMEDIATION_REPORT_2.md) for each one, and for what was left and why.

> This document describes weaknesses, a few of them still open (document 15). Read it before pushing this folder to a repository that other people can see.

**Result:** no critical or high code weakness was found. The application is careful about ownership, private files and money. The largest security risk is that no production server exists yet, so HTTPS, backups, server headers and monitoring cannot be proved.

**Method:** code review of sign-in, authorization, uploads, payments, private files and external requests; the existing automated security tests; harmless requests to a private local copy. No attack was run against a real server, user or outside service.

## What was checked

| Area | Result | Evidence |
|---|---|---|
| Access to other people's records | Pass | Policies and scoped queries; ownership tests in the PHP suite |
| Role checks | Pass | Enforced by the server; guests are redirected from account, supplier and admin pages |
| CSRF | Pass | A form without a token gets 419 |
| Input validation | Pass | Missing fields, no contact and a past date get 422 |
| SQL injection | None found | Query builder with bound values |
| Cross-site scripting | None found | React escaping; a content security policy is sent |
| Security headers | Pass in the application | Seen in responses. HSTS needs the production HTTPS server |
| Secrets in the repository | None found in the files reviewed | No `.env` file is tracked |
| `.env` over the web | Pass | 404 |
| Private files (receipts, evidence, plan documents) | Pass | Private disk, checks on each request |
| Payments | Pass | Row locks, idempotency key, and one decision per payment |
| Uploads | Pass | Type, size and count limits; photos are re-encoded and location data removed |
| Redirects and outside requests | Pass | Guarded redirects; no request to an address chosen by a user was found |
| Admin sign-in | Pass | Rate limits; second factor for super admins |
| PHP packages | Pass | `composer audit`: no advisories |
| JavaScript packages | 1 moderate | L-17 |
| Production server | UNVERIFIED | H-04 |
| Live Google sign-in | UNVERIFIED | No Google client was configured in the test copy |

## Findings

### H-04. There is no production environment to verify

| Field | Detail |
|---|---|
| Severity | High |
| Affected user | Everyone |
| Page or component | Hosting, domain, HTTPS, backups, monitoring (OD-01, OD-09, OD-12) |
| Evidence | `progress/HANDOFF.md` lists all three as open owner decisions; the infrastructure folders are empty |
| Reproduction | Not applicable |
| Expected | A server with HTTPS, a queue worker, a scheduler, daily backups with one tested restore, and an alert when the site is down |
| Actual | None exists |
| Recommended solution | Choose hosting and domain, set up staging first, run `php artisan deploy:check`, restore one backup as a test, then repeat the short checks in document 13 |
| Launch impact | Blocks every kind of launch, including a beta with real users |
| Complexity | Medium |

### M-02. Withdrawn payments keep their receipt file

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | The platform (disk space) |
| Page or component | Supplier plan page; `app/Services/Billing/SubscriptionService.php:186-200` |
| Evidence | Submitting stores the receipt; `withdraw()` changes the status and leaves the file. Checkout allows 10 requests a minute with files up to 10 MB |
| Reproduction | Code review only. The disk-filling loop was not run |
| Expected | Withdrawing removes the unneeded receipt, and a daily limit applies |
| Actual | One signed-in supplier could repeat submit and withdraw and fill the disk |
| Recommended solution | Delete the receipt when a payment is withdrawn, and allow a small number of submissions a day. Apply the same to featured weeks |
| Launch impact | Matters only once payments are open |
| Complexity | Small |

### M-05. Photos on Google Drive have no request limit and are always fetched again

| Field | Detail |
|---|---|
| Severity | Medium, only if Google Drive is switched on |
| Affected user | Visitors and suppliers |
| Page or component | `app/Http/Controllers/SupplierPhotoController.php:28-46`, `routes/web.php:34` |
| Evidence | When a photo has a Drive ID, the controller downloads it even if a local copy exists. The route has no limiter. Normally the web server answers for local copies first, so this happens for missing copies or a request that reaches PHP directly |
| Reproduction | Not run: Drive needs real credentials |
| Expected | Use the local copy first; limit requests |
| Actual | Repeated requests can use up the Drive quota and PHP workers |
| Recommended solution | Check local storage before downloading, and add a limiter to the route |
| Launch impact | None while Drive is off |
| Complexity | Small |

### Low

| ID | Finding | Evidence | Recommended solution | Complexity |
|---|---|---|---|---|
| L-01 | Photos of a paused, unpublished or rejected business still open by direct link. Only suspension makes the files private | `makeAllFilesPrivate` is called from the suspension paths only (`SupplierProfileService.php:282`, `SupplierVerificationService.php:543`). Code review; not tried against a running copy | Make files private on every unpublish, or state in the pause text that existing links keep working | Medium |
| L-17 | `minimatch` 11.0.22 has a moderate advisory (GHSA-p9q2-3w37-w9wr). It is used by build tools and never sent to visitors | `npm audit` | Run `npm audit fix`; move the `shadcn` command-line tool to development packages | Small |
| L-25 | `X-Powered-By` shows the PHP version on the development server | Response header | Confirm the production server hides it | Small |

## Other notes

- E-05 (enhancement): admins who are not super admins sign in with a password only. Requiring the second factor for every admin is cheap and recommended before launch.
- There is no CAPTCHA, which the owner accepted. Rate limits and spam scoring do this work today.
- Create new mail and Google credentials for production. Do not copy the ones used for development.
