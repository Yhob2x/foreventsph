# Security audit report

| | |
|---|---|
| Date | 2026-12-26 |
| Work package | WP-9.10 |
| Audited | Commit `09f06f7`, 430 routes |
| Fixes | Branch `security-audit` |
| Where | A separate worktree with throwaway SQLite databases and synthetic data. No external system, production server or real data was touched |

## 1. Executive summary

- No Critical finding. One High finding: the limit on wrong passwords and codes for one admin could be skipped. It is fixed.
- No way was found to read or change records of another customer or supplier, to get admin rights, to change a price, or to switch on a paid plan without an admin.
- 24 findings: 1 High, 5 Medium, 18 Low. All are fixed, each with an automated test.
- The fixes were attacked by a separate reviewer who did not write them. That review found one more Medium (SEC-04) and gaps in five fixes, which were then closed.
- Not proven here: behaviour on real MySQL under parallel requests, and everything that depends on the production server, which does not exist yet. See `SECURITY_RISK_REGISTER.md`.

## 2. Scope and method

Six auditors worked apart on authentication, authorization, API and database, business logic, files and infrastructure, and the frontend. Each wrote attacks as tests that fail while the hole exists. The holes were fixed, the attacks were run again, and a seventh reviewer tried to break the fixes and ran the new tests against the old code to see them fail.

Architecture reviewed: Laravel 13, React 19 through Inertia, Fortify (admins), Google sign-in (customers and suppliers), Sanctum session cookies, MySQL 8.

## 3. The 14 attack scenarios

| # | Scenario | Result | Notes |
|---|---|---|---|
| 1 | Admin address access | PASS | Every admin endpoint names a right on the server; guests, customers and suppliers are refused |
| 2 | ID manipulation | PASS | A test walks every signed-in route that has an id. SEC-07 and SEC-19 were side findings, FIXED |
| 3 | API keys in the browser | PASS | The build holds only the app name and the public Google client id; no source maps |
| 4 | Price manipulation | PASS | Prices come from the database; sent amounts are ignored |
| 5 | Negative and invalid values | FIXED | SEC-13, SEC-16, SEC-21 |
| 6 | Fake payment | PASS | There is no online payment and no callback. An admin confirms by hand. SEC-09 FIXED |
| 7 | Replay and multiple redemption | PASS | Idempotency keys, row locks and unique constraints. Repeats were run one after another; parallel requests on MySQL NOT TESTED. There are no redeemable tokens or credits |
| 8 | Admin rights at sign-up | PASS | Role, status and email in a sign-up or profile form change nothing |
| 9 | Login and code attacks | FIXED | SEC-01, SEC-02, SEC-03, SEC-10, SEC-11, SEC-12 |
| 10 | AI prompt injection | NOT APPLICABLE | No AI integration in the code or packages |
| 11 | Stored XSS | PASS | No script ran. SEC-05 blanked pages and SEC-18 changed mail links, both FIXED |
| 12 | Malicious uploads | PASS | Real image check, new WebP files, no metadata, server-made names. SEC-06 FIXED |
| 13 | `.env` and Git secrets | PASS | All 453 commits searched for known key patterns: none found. Settings: SEC-20 FIXED. Production server NOT TESTED |
| 14 | Unauthorized database access | PASS | No SQL injection. SEC-15 FIXED |

## 4. Findings

Severity follows realistic impact for this site. "Verification: Pass" means the attack was run again after the fix and failed.

| ID | Vulnerability | Severity | Affected component | Attack scenario | Evidence | Root cause | Remediation | Regression test | Verification |
|---|---|---|---|---|---|---|---|---|---|
| SEC-01 | Account limit on wrong passwords and codes skipped | High | `AppServiceProvider` limiters `login` and `two-factor` | Send `/login` or `/two-factor-challenge` as a plain form. A wrong try answers with a redirect, not 422, so the limit of 10 per account never counted. Passwords of a plain admin, or codes of a super admin whose password is known, can be guessed from many addresses. | Old code checked 12 passwords and 15 codes with a limit of 10 | The limiter counted only status 422 | Every refused answer counts, except 409 (expired sign-in, nothing checked) | `SignInAttacksTest`: `test_wrong_passwords_sent_as_a_plain_form…`, `test_wrong_codes_sent_as_a_plain_form…`; `SignInVariantsTest` | Pass |
| SEC-02 | Wrong codes counted for another account | Medium | `two-factor` limiter | Stay signed in as a throwaway customer while guessing the code of a super admin. The tries count for the customer. | 12 wrong codes, then the right one was accepted | The limiter preferred the signed-in user over the account being signed in to | At `/two-factor-challenge` the pending account is counted | `SignInAttacksTest::test_wrong_codes_count_for_the_admin_also_when…` | Pass |
| SEC-03 | An admin sign-out left stolen sessions open | Medium | `EnsureUserIsActive`, `User::getRememberToken` | A copied admin session keeps working after the admin signs out, and comes back after a suspension is lifted. | Old code answered 200 to the stolen session | The session check read a token that is always null for admins, and Laravel did not change it at sign-out | The check reads the stored column; sign-out changes it for admins | `SignInAttacksTest::test_signing_out_ends_the_other_sessions…`, `test_a_session_from_before_a_suspension…` | Pass |
| SEC-04 | Invalid User-Agent avoided the audit log | Medium | `AuditLogger` | Send bytes that are not UTF-8 as User-Agent. MySQL in strict mode should refuse the row: a wrong password gives 500 for an admin and 422 for others, no failure is recorded, and a right password gives a session without a sign-in row. MySQL was imitated in the test, not run. | Probe with an imitated MySQL refusal | The header was stored unchecked | The header is cleaned before it is stored | `SignInVariantsTest::test_a_bad_user_agent_…` (2), `test_a_user_agent_that_is_not_utf_8…` | Pass |
| SEC-05 | A business name could blank public pages | Medium | `resources/views/app.blade.php` | Name a business `Bloom <!--<script>`. Every page that lists it, such as a ranking or a guide, stays empty for all visitors. No script runs. | Served HTML loaded in Edge: the page container was missing | Inertia writes page data into HTML without escaping `<` | Page data is written with `JSON_HEX_TAG` | `HostileTextInPagesTest` | Pass |
| SEC-06 | A small guest list file could keep the server busy | Medium | `EventPlanGuestService::rows` | A signed-in customer imports a CSV with thousands of empty columns and rows. | 24 KB took about 2.1 s, now 0.02 s | Each row looped over all columns | Only the known columns are read | `HostilePlanFilesTest::test_a_small_csv…` | Pass |
| SEC-07 | Invite links survived the loss of the right to invite | Low | `EventPlanMemberService`, `SupplierTeamService::transfer` | A plan administrator makes a link for a friend, then is demoted, suspended or closes the account. The friend still gets in and reads guests and documents. The same for team links of a former business owner. | Accept answered 200 | Links were removed only when a member left | Demotion removes them; accepting checks the inviter again; an ownership transfer revokes open links | `EveryRouteOwnershipTest::test_links_made_by_an_administrator…`, `RightsVariantsTest`, `SupplierTeamApiTest` | Pass |
| SEC-08 | A suspended business could start again unnoticed | Low | `SupplierVerificationService::sharedContacts` | Delete the suspended business and create a new one. The reviewing admin saw no link between them. | The review page listed nothing | Deleted businesses were left out of the hints | Suspended businesses with the same owner, name, Page or phone are shown, deleted ones too | `SuspensionEvasionTest`, `RightsVariantsTest` | Pass |
| SEC-09 | A reused payment reference gave no warning when written differently | Low | `Admin/PaymentController`, checkout, featured weeks | Pay for one business, then type the same receipt number with other spacing for a second one. | `same_reference` was empty | Only case and outer spaces were ignored | Separators are ignored, and look-alike characters are refused at checkout | `BillingAbuseTest` | Pass |
| SEC-10 | Reset links gave new code tries | Low | `KnownAdminDevice`, `ResetUserPassword` | Somebody with the mailbox of a super admin gets 10 more code tries with each reset. | 16 codes checked with a limit of 10 | The device cookie of a reset counted as a trusted browser for the code step | That cookie opens the password step only | `SignInAttacksTest::test_new_reset_links…` | Pass |
| SEC-11 | Forgotten password showed which emails are accounts | Low | `/forgot-password` | With the mail server down, a known email gave 500 and an unknown one 202. A slow mail server would show it by time. | 500 against 202 | The mail was sent inside the request | `ResetAdminPassword` is sent by the queue worker, encrypted in the queue | `SignInAttacksTest::test_a_mail_server…`, `SignInVariantsTest::test_reset_mail_works…` | Pass |
| SEC-12 | Look-alike letter gave a second password limit | Low | `AppServiceProvider::emailKey` | Type the Kelvin sign for "k" in the email. | The right password was accepted while the account was locked | The limit removed the letter, sign-in read it as "k" | Lower case first, as sign-in does | `SignInAttacksTest::test_look_alike_letters…` | Pass |
| SEC-13 | Invalid text and wrong types gave server errors | Low | New `RefuseMalformedInput`, date rules, rankings, feed cursor, links, images | Send invalid UTF-8, NUL bytes, lists or numbers where text is expected. On SQLite a stored inquiry with invalid text also broke the inbox of the supplier. | 500 on about 20 inputs | The `string` rule does not check encoding, and some rules ran after a failed one | Such text is refused with 400; rules stop at the first failure | `InputFuzzTest`, `DataExposureTest`, `HostileUploadsTest` | Pass |
| SEC-14 | Contact details in the error log | Low | `config/database.php` | A failing query writes its values, for example the email of a customer, to the log. | The error text held the test email | Laravel includes values unless told not to | `mask_bindings_in_exception_messages` is on | `DataExposureTest::test_a_database_error…` | Pass |
| SEC-15 | One search text became about 200 text searches | Low | `SearchIntent` | Search for 25 unknown words, again and again. | 208 `LIKE` conditions in one query | No limit on words | The first 8 unknown words are used | `DataExposureTest::test_one_search_box_text…` | Pass |
| SEC-16 | No ceiling on services, packages and albums | Low | `SupplierOfferingService`, `PortfolioAlbumService` | A free business adds rows without end. | Number 501 was accepted | No limit | Technical ceilings: 200 services, 200 packages, 500 albums. They are not plan limits | `OfferingAbuseTest` | Pass |
| SEC-17 | Links that pretend to be another site | Low | `website_url`, evidence links, plan links | `https://www.facebook.com@evil.example/` shows as Facebook and opens another site. | 200, now 422 | No check for a name before the host | Such links are refused | `HostileTextInPagesTest` | Pass |
| SEC-18 | An email address could add a recipient | Low | `mailto:` links in four pages | A guest sends an inquiry from `x?bcc=…@example.test`; the reply of the supplier gets a hidden recipient. | The link held `?bcc=` | The address was not escaped | `mailto()` in `lib/utils.ts` | `links-and-redirects.test.tsx` | Pass |
| SEC-19 | Existence of a business shown before the permission check | Low | Nine supplier addresses | Send an invalid form for a business of somebody else: 422 if it exists, 404 if not. | 422 on nine addresses | Validation ran first | The permission is checked first | `EveryRouteOwnershipTest::test_an_invalid_request…` | Pass |
| SEC-20 | `deploy:check` accepted unsafe settings | Low | `DeployCheck` | An operator sets `CORS_ALLOWED_ORIGINS=*`, trusts every proxy, uses http, a short key, readable cookies, mail to the log or a sync queue. The check said "safe". | Exit code 0 for each | The settings were not checked | All of them are refused | `ProductionHardeningTest` | Pass |
| SEC-21 | Refund amount accepted `1e2` | Low | `Admin/PaymentController::refund` | A super admin mistypes an amount. | 200, now 422 | `decimal:0,2` was missing | Added | `BillingAbuseTest::test_odd_refund_amounts…` | Pass |
| SEC-22 | Name of a closed service shown | Low | `PublicSupplierResource` | A package names a service the business switched off. | The name was in the public answer | No check | Hidden when closed | `DataExposureTest::test_a_closed_service…` | Pass |
| SEC-23 | Recent searches stayed after sign-out | Low | `lib/auth/session.ts` | The next person on a shared device sees them. | Code reading, then a test | Not cleared | Cleared at sign-out | `sign-out.test.ts` | Pass |
| SEC-24 | Google sign-in without a session made an account, then failed | Low | `GoogleSignInController` | Call the endpoint from outside a browser with a valid Google token. | 500 with one account made | No check | Refused before anything is saved (403 `SESSION_REQUIRED`) | `PrivilegeTest::test_google_sign_in_without…` | Pass |

## 5. Test results

| Check | Command | Result |
|---|---|---|
| PHP suite before the fixes (`09f06f7`) | `php artisan test`, split into parts | 1,238 passed |
| PHP suite, final code | `php artisan test`, split into parts | 1,371 passed, 0 failed |
| Frontend tests | `npm test`, in two parts | 884 passed, 0 failed. Run before round 3, which changed no frontend file |
| Browser tests, final code, one run | `npm run test:e2e` | 207 passed, 1 skipped (a touch gesture, skipped on desktop) |
| Style, types, lint | `vendor/bin/pint --test`, `npm run typecheck`, `npm run lint` | Passed. Lint gives warnings only, in files this work did not change |
| New PHP security tests against the old code | Temporary copy, before round 3 | 32 of 112 failed, as intended. The others cover attacks the old code already stopped |

All PHP and browser tests use SQLite. Real MySQL 8, real Google tokens, a real mail server and S3 storage: NOT TESTED.

## 6. Before going live

1. Run `php artisan deploy:check` on the server with the config cached. It must pass.
2. The queue worker must run: the password reset mail now goes through it.
3. Point the web server at `public/` only, and block PHP under `/storage`.
4. Apply `database/production/app-user-grants.sql`, so the app cannot change audit rows.
5. Run the PHP suite once against MySQL 8, and try two confirmations, two trials and two accepted offers at the same moment.
6. After this update every signed-in admin may have to sign in once more.
