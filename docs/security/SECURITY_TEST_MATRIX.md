# Security test matrix

PHP tests are in `tests/Feature/Security` unless another name is given. Frontend tests are in `tests/frontend/security`.

## Permission matrix

| Area | Guest | Customer | Supplier | Supplier editor | Admin | Super admin | Proof |
|---|---|---|---|---|---|---|---|
| Public pages and search | Yes | Yes | Yes | Yes | Yes | Yes | `PageRoutesTest` |
| Own account, saved suppliers, notifications | 401 | Own only | Own only | Own only | Own only | Own only | `EveryRouteOwnershipTest` |
| Event requests, proposals (customer side) | 401 | Own only | 403 without the customer role | same | 403 | 403 | `EveryRouteOwnershipTest` |
| Event plans | 401 | Own, or by plan role | By plan role | By plan role | By plan role | By plan role | `EventPlanApiTest`, `EveryRouteOwnershipTest` |
| Business profile, portfolio, leads, inquiries | 401 | 403 | Own only, else 404 | Own only, else 404 | 403 | 403 | `EveryRouteOwnershipTest` |
| Billing, team, verification, deletion | 401 | 403 | Owner only | Refused | 403 | 403 | `EveryRouteOwnershipTest` |
| Moderation, verification decisions, payment confirmation, report downloads | 401 | 403 | 403 | 403 | Yes | Yes, after the code step | `AdminApiAccessTest`, `PrivilegeTest` |
| Plans, prices, refunds, settings | 401 | 403 | 403 | 403 | 403 | Yes, after the code step | `PrivilegeTest` |

## Required tests

| Requirement | Test |
|---|---|
| Guest cannot reach admin routes | `AdminApiAccessTest`, `PrivilegeTest` |
| Customer cannot reach supplier management | `EveryRouteOwnershipTest::test_guests_and_the_wrong_role…` |
| Supplier cannot reach another business | `EveryRouteOwnershipTest::test_an_outsider_gets_a_404…`, `test_a_record_of_another_business…` |
| Customer cannot reach inquiries of another | `EveryRouteOwnershipTest` |
| Sign-up cannot create admins | `PrivilegeTest::test_the_profile_form_changes_no_rights`, `AuthApiTest` |
| Modified prices are ignored | `BillingAbuseTest::test_price_status_and_owner…` |
| Negative values are refused | `OfferingAbuseTest`, `LeadAbuseTest` |
| No duplicate redemption | `BillingApiTest`, `ProTrialApiTest` (no credits exist) |
| Invalid payment callbacks | NOT APPLICABLE: no callback exists. Self-confirmation gives 403, `BillingAbuseTest` |
| Expired and used codes | `SuperAdminTwoFactorTest`, `SignInAttacksTest::test_an_expired_reset_link…` |
| Malicious HTML | `HostileTextInPagesTest`, `links-and-redirects.test.tsx` |
| Invalid uploads | `HostileUploadsTest`, `HostilePlanFilesTest` |
| Private files stay private | `HostileUploadsTest::test_private_files_need…` |
| SQL injection | `InputFuzzTest` |
| Sensitive fields | `DataExposureTest`, `Phase3LeakageApiTest` |
| CSRF | `DataExposureTest::test_writes_need_the_csrf_token…` |

`EveryRouteOwnershipTest` reads the routes from the app. A route added later is tested too, or the test fails and asks for an example record.

## Other checks

| Check | Result |
|---|---|
| Known key patterns in all 453 commits | None |
| `composer audit`, `npm audit` | No advisories |
| Source maps in the build | None |
| npm packages `cn` and `dafyn` | No install scripts, no network or storage calls in the code the site loads |
