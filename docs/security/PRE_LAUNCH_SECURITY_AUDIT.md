# Pre-launch security audit

| | |
|---|---|
| Date | 2026-12-27 to 2026-12-28 |
| Work package | WP-9.23 |
| Audited | Commit `e02c27b`, 491 routes |
| Where | Local machine only, with throwaway SQLite and MySQL 8.0.46 databases and synthetic data. No production system, real customer data, real payment or external account was used |
| Earlier audit | `SECURITY_AUDIT_REPORT.md` (WP-9.10, 24 findings, all fixed). This audit covers all 20 requirements again, with most attention on the code written since |

This report says what was checked and what was found. It does not promise that no other weakness exists.

## 1. Executive summary

- **No Critical, High or Medium vulnerability was found in the code.**
- **One Low finding was fixed:** on a server slower than the test machine, the answer time of the admin sign-in and password reset showed which emails have an account (PLS-01).
- **The largest open point of the last audit is now tested.** Parallel requests on real MySQL 8 gave no double payment, no refund above the amount paid, no second free trial, no sixth offer for five places and no fourth featured business for three places (R-01).
- **The production database rights were tested on MySQL 8.** The app's user cannot change or delete audit log rows, and cannot change tables.
- **Not provable yet:** everything that depends on the production server (HTTPS, certificates, file access, backups, alerts). No hosting is approved, so this stays NEEDS REVIEW. Section 12 is the checklist.

## 2. Architecture reviewed

One Laravel 13 application with React 19 pages through Inertia, MySQL 8, and no separate API server. Supabase is not used.

| Part | How it works |
|---|---|
| Sign-in | Admins: email and password (Laravel Fortify), super admins also a code from their phone. Suppliers and customers: Google |
| Session | Session cookie on the same origin (Sanctum). No tokens in the browser's storage |
| Rights | Route middleware (`auth`, `active`, `can:`, `role:`) first, then policies. Records of others answer 404 |
| Payments | The supplier sends a reference, an admin confirms by hand. There is no payment gateway, webhook or spendable credit |
| Files | Public photos are re-encoded to WebP. Evidence, plan documents and support files are on a private disk |
| Outgoing requests | One: Google's token check, at a fixed address |

Read by hand: all routes, middleware, providers, policies and sign-in code; billing, verification, team, support, Content Studio, event plan and upload services; admin controllers; configuration; the deployment guide and the CI workflow.

## 3. The 20 requirements

| Requirement | Status | Severity | Evidence |
|---|---|---|---|
| API secrets | PASS | - | No secret in `VITE_*` (app name and public Google client ID only). No source maps. The local app key is not in the build. `env()` is used only in config files |
| Git secrets | PASS | - | Pattern scan of every line added in 505 commits: no key, token or private key. `.env` was never committed; the local app key is not in the history. The scan finds known patterns, not every possible secret |
| Database credentials | NEEDS REVIEW | Medium | Separate least-privilege users are prepared, and the app user's rights were tested on MySQL 8. The production users do not exist yet |
| Access controls | PASS | - | `EveryRouteOwnershipTest` reads all routes from the app and tries each with guests, wrong roles and outsiders. Every admin API route has a role or permission check |
| Sensitive data | NEEDS REVIEW | Low | Phone secrets and queued reset mails are encrypted, addresses and tokens are stored as hashes, old personal data is deleted by a schedule. Contact details are readable text in the database (PLS-03) |
| Authentication | PASS | - | Pages and API check on the server. Suspended accounts are stopped on every request. Anonymous calls gave 401 or the sign-in page |
| Record ownership | PASS | - | `EveryRouteOwnershipTest`, `RightsVariantsTest`: records of another business or plan give 404, also when named in a body or address |
| Field tampering | PASS | - | `test_extra_fields_never_reach_protected_columns`, `BillingAbuseTest`: price, status, owner and role sent by a browser are ignored |
| Session cookies | PASS | - | Real response in production mode: `secure; httponly; samesite=lax`, 2 hours. New session ID at sign-in. Admins are never remembered. `deploy:check` refuses unsafe settings |
| Password hashing | PASS | - | bcrypt, cost 12, at least 12 characters. Only admins use passwords |
| Login rate limits | FIXED | Low | 5 a minute per email and address, 20 per address, 10 in 15 minutes per account. The sixth real request got 429. The time difference is fixed (PLS-01) |
| Bot protection | PASS | Low | Limits on every public form, daily limits per contact, spam flags, bots left out of the counters. No CAPTCHA (PLS-05) |
| SQL injection | PASS | - | All raw SQL was traced: values are bound, inserted parts are fixed names or whole numbers. `InputFuzzTest` |
| Input validation | PASS | - | Every write validates on the server. `InputFuzzTest`, `OfferingAbuseTest`, `LeadAbuseTest` |
| XSS prevention | PASS | - | No raw HTML in React; the few raw Blade outputs are escaped. Links accept only `http` or `https`. `HostileTextInPagesTest`, `links-and-redirects.test.tsx` |
| File uploads | PASS | Low | Content, size and pixel count are checked, pictures are rebuilt, private files need rights or a signed link. Documents are not scanned for viruses (R-10) |
| API responses | PASS | - | Fixed lists of fields, no internal IDs or stack traces. `DataExposureTest`, and error answers read in production mode |
| Security headers | PASS | - | Real page and API answers had CSP, HSTS (HTTPS only), `nosniff`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` |
| HTTPS | NEEDS REVIEW | Medium | The redirect and certificate are written in `DEPLOYMENT.md` §4.4 and §4.10 but no server exists (PLS-02) |
| Dependencies | PASS | - | `composer audit` and `npm audit`: 0 advisories. 685 npm packages have verified signatures. CI repeats both checks |

### The six scenarios

| Scenario | Result |
|---|---|
| A. Supplier ownership | PASS. A supplier cannot read or change another business, its photos, packages, leads or payments. Editors cannot pay, manage the team or verify |
| B. Customer inquiries | PASS. Only the sender, the addressed business and admins can read them. An admin's view of a customer's contact is written to the audit log |
| C. Business verification | PASS. Evidence is private, admins only, each view and download is logged. No government ID is asked for |
| D. Subscriptions and payments | PASS, now also with parallel requests (section 9). Prices come from the database and every decision is logged. There are no spendable credits |
| E. Administrator protection | PASS. Super admins need a code, normal admins cannot change plans, refunds or other admins, and nobody changes their own account status. R-04 stays |
| F. Portfolio and media | PASS. Disguised files, code inside pictures and oversized pictures are refused or cleaned |

## 4. Findings

**PLS-01. The answer time showed which emails have an account.** Laravel makes a refused sign-in take at least 200 ms so that all answers look alike. One password check also takes about 200 ms on the test machine. On a slower server the check takes longer than that minimum, so an existing email answers later than an unknown one. An attacker could find the admin addresses and aim guesses or false emails at them. The attacker would still need the password and, for a super admin, the code.

**PLS-02. HTTPS depends on a server that does not exist yet.** The app sends HSTS and safe cookies, but does not itself send visitors from `http` to `https`. Nginx must do it.

**PLS-03. Contact details are readable text in the database.** Names, emails, phone numbers and messages are protected by access rules, not by encryption. Someone with a copy of the database or a backup could read them.

**PLS-04. The help chat accepts any email address from a visitor.** An admin's answer goes to the address that was typed, so a visitor could enter the address of somebody else. One message at a time, written by an admin, and the form has a limit.

**PLS-05. No CAPTCHA.** Limits and spam flags stop simple bots. Many addresses at once could still send unwanted inquiries.

**PLS-06. Seven tests failed on MySQL because of how they were written.** Four compared the order of JSON keys, which MySQL does not keep. Two wrote test rows that a MySQL constraint rightly refuses. One renamed a column that a constraint uses; it also left rows behind that broke the tests after it. This could hide real problems when the suite runs on MySQL.

## 5. Severity

| Finding | Severity | Status |
|---|---|---|
| PLS-01 Answer time | Low | FIXED |
| PLS-02 HTTPS redirect | Medium until the server is set up | NEEDS REVIEW |
| PLS-03 Readable contact details | Low | Open, owner decision |
| PLS-04 Help chat address | Low | Open |
| PLS-05 No CAPTCHA | Low | Open, owner decision |
| PLS-06 Tests on MySQL | Informational | FIXED |

Critical: 0. High: 0.

## 6. Affected files

| Finding | Files |
|---|---|
| PLS-01 | `config/auth.php`; used by Fortify's sign-in and Laravel's password reset |
| PLS-02 | None. Server configuration |
| PLS-03 | Tables `users`, `user_profiles`, `supplier_inquiries`, `inquiry_messages`, `support_threads` |
| PLS-04 | `app/Http/Controllers/Api/Public/HelpController.php` |
| PLS-05 | Public forms |
| PLS-06 | In `tests/Feature`: `Api/EventPlanOrganizerApiTest.php`, `Api/SupplierOfferingsApiTest.php`, `Api/EventPlanPublishingApiTest.php` (2), `Api/QuotationsApiTest.php` (2), `Security/DataExposureTest.php` |

## 7. Fixes

**PLS-01:** `auth.timebox_duration` is now 500 ms. One setting covers the sign-in and the password reset. A correct sign-in is not delayed by it. To undo it, remove the setting.

| Email | Sign-in before | Sign-in after | Reset before | Reset after |
|---|---|---|---|---|
| Admin | 403 ms | 505 ms | 411 ms | 507 ms |
| Unknown | 200 ms | 508 ms | 216 ms | 505 ms |

Middle value of 9 requests each. "Before" is a slower server, simulated with bcrypt cost 13; "after" was measured with the same cost.

**PLS-06:** only the tests changed. Stored JSON is compared without the order of its keys, the test rows have the consent text a real share has, and the database error comes from a column that does not exist. That test still fails when personal data could reach the log.

No other application code was changed. There is no migration.

## 8. Tests executed

| Check | Command |
|---|---|
| PHP suite, before and after the fix | `vendor/bin/phpunit`, split into parallel parts |
| PHP suite on MySQL 8.0.46 | The same with `DB_CONNECTION=mysql` on a throwaway server |
| New regression test | `SignInVariantsTest::test_an_unknown_email_gets_its_answer_as_late_as_a_known_one` |
| Parallel requests on MySQL 8 | Temporary script: 4 to 8 separate PHP processes send real HTTP requests to the app at the same moment |
| Rights of the production database user | `database/production/app-user-grants.sql` applied on MySQL 8, then forbidden statements tried |
| App in production mode | PHP server with `APP_ENV=production`, requests with `curl` |
| Frontend tests | `npm test` |
| Browser tests | `npm run test:e2e`, one run |
| Types, lint, style, build | `npm run typecheck`, `npm run lint`, `vendor/bin/pint --test`, `npm run build` |
| Packages | `composer audit --locked`, `npm audit`, `npm audit signatures` |

## 9. Results and evidence

| Check | Result |
|---|---|
| PHP suite before the fix | 1,464 passed |
| PHP suite after the fix | 1,466 passed, 0 failed |
| PHP suite on MySQL 8 | 1,466 passed, 0 failed, after the fix of PLS-06. Before it, 7 tests failed because of how they were written |
| New regression test | Failed on the old setting, passes on the new one |
| Frontend tests | 987 passed |
| Browser tests | 219 passed, 1 skipped (a touch gesture, skipped on desktop) |
| Types, lint, style, build | Passed |
| Packages | 0 known vulnerabilities in PHP and npm packages |

**Parallel requests on MySQL 8**

| At the same moment | Result |
|---|---|
| 8 times the same checkout | 1 payment |
| 8 different checkouts of one business | 1 waiting payment, 7 refused |
| 8 confirmations of one payment | 1 charge, 1 audit entry, 1 month of time |
| 8 times the same refund of ₱50 | ₱50 refunded once |
| 8 refunds of ₱100 with ₱349 left | 3 accepted, 5 refused |
| 8 starts of the free trial | 1 trial, 7 refused |
| 4 confirmations against 4 withdrawals | 1 decision, 7 refused, records agree |
| 8 applications of one business to one job | 1 application |
| 8 offers for 5 places | 5 sent, 3 refused |
| A customer accepts 5 offers for one service | 1 accepted, 4 refused |
| 8 businesses book the same featured week, 3 places | 3 booked, 5 refused |

**Production mode, real answers**

| Request | Answer |
|---|---|
| Admin and account API without sign-in | 401 |
| Admin and supplier pages without sign-in | Redirect to the sign-in page |
| Sign-in without the CSRF token | 419 |
| Request from another site (CORS) | No permission header |
| `/.env`, `/.git/config`, log file, `/telescope` | 404 |
| Sixth wrong password in a minute | 429 |

**Production database user:** reading and adding audit rows works. `UPDATE` and `DELETE` on `audit_logs`, and `DROP`, `ALTER` and `CREATE`, were refused by MySQL.

## 10. Remaining risks

The full list is in `SECURITY_RISK_REGISTER.md`. The ones that matter most before launch:

- **R-02 / PLS-02 (Medium):** the production server is untested.
- **R-03 (Medium):** an admin could confirm a payment that never arrived. Look in GCash or the bank, not only at the reference.
- **R-04 (Medium, accepted by the owner):** normal admins sign in with a password only, and can read contact details and confirm payments.
- **R-10 (Low):** uploaded documents are not scanned for viruses.
- **PLS-03, PLS-04, PLS-05 (Low):** see section 4.

Not tested: a real Google sign-in, a real mail server, S3 storage, a load or denial-of-service attack, and an attack by an outside tester.

## 11. Items that need a person

| Item | Who | Why |
|---|---|---|
| Hosting, domain and certificate (OD-09, OD-01) | Owner | PLS-02 and R-02 can only be checked on the real server |
| Production passwords, `APP_KEY`, `IDENTIFIER_HASH_KEY` and database users | Owner | New credentials need approval. Never reuse a local password |
| A code step for all admins (R-04) | Owner | Recommended before real payments and customers. It changes a business rule |
| Encrypted server disk and encrypted backups (PLS-03) | Owner, with hosting | Recommended instead of encrypting columns, which would break admin search |
| CAPTCHA (PLS-05) | Owner | An external service. Recommended only if spam appears |
| Legal texts and privacy contact (OD-11) | Owner, lawyer | The consent texts are still drafts |
| Mail provider (OD-16) | Owner | Without it an admin cannot reset a password |
| Minor package updates | Developer | None closes a known vulnerability. Do them as a normal change |

## 12. Production deployment security checklist

- [ ] `APP_ENV=production`, `APP_DEBUG=false`, and every other value of `DEPLOYMENT.md` §4.11
- [ ] `php artisan deploy:check` passes on the server after `php artisan config:cache`
- [ ] The web server points at `public/` only, and PHP does not run under `/storage`
- [ ] `http://` goes to `https://`, the certificate renews (`certbot renew --dry-run`), and answers have `Strict-Transport-Security`
- [ ] One password check on the server takes clearly less than 500 ms. If not, raise `auth.timebox_duration`: `php -r '$h=password_hash("x",PASSWORD_BCRYPT,["cost"=>12]);$s=hrtime(true);password_verify("y",$h);echo (hrtime(true)-$s)/1e6," ms\n";'`
- [ ] Separate MySQL users for the app, migrations and backups; MySQL listens on `127.0.0.1` only
- [ ] `app-user-grants.sql` is applied, and again after each migration that adds a table. `UPDATE audit_logs` is refused for the app's user
- [ ] `.env` can be read only by the deploy user and the web server group
- [ ] Queue worker and scheduler run. Without the scheduler, old personal data is not deleted
- [ ] `TRUSTED_PROXIES` is empty, or lists only the real proxy
- [ ] Google's allowed origins contain only the production address
- [ ] Every super admin has the code step on, with recovery codes kept offline
- [ ] The disk is encrypted, backups are encrypted, and one restore was tried
- [ ] Error and uptime alerts reach a person
- [ ] `/.env`, `/.git/config` and `/storage/logs/laravel.log` give 404 from outside
- [ ] `composer audit` and `npm audit` were run on the release
