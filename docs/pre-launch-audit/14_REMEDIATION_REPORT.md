# 14. Remediation report

> **Update, 30 December 2026 (WP-9.33):** the remaining findings that code can fix were handled. See [document 15](15_REMEDIATION_REPORT_2.md) for each one, and for what was left and why.

**Work package:** WP-9.32, 30 December 2026. **Based on:** commit `815aaf9` plus uncommitted changes. **Authorized by:** the owner's post-audit authorization of the same day.

## Result

| Finding | Status | What remains |
|---|---|---|
| H-06 inquiry limit | Fixed | Watch refused inquiries during the beta |
| M-01 duplicate inquiries and event requests | Fixed | Nothing |
| L-26 "Ask for offers" before its lists loaded | Fixed | Nothing |
| H-03 privacy notice | Corrected in the draft | A lawyer must approve it, with H-01 |

Nothing was deployed or published. Pro, payments, the Terms and the stored consent texts were not touched. There is no migration, and no new data is collected.

## What changed

**Inquiry limits (BR-112, ADR-0011)**

| Sender | Before | Now |
|---|---|---|
| Signed-in customer | 5 an hour per address, shared with everybody there | 5 an hour per account, from any address |
| Guest | The same 5 | 30 an hour per address, all guests together |
| One guest email or mobile number | No hourly limit of its own | 5 an hour over all suppliers |
| One contact to one supplier | 3 a day | 3 a day, unchanged |
| Tries, refused forms included | Only the general limit of 300 a minute | 20 a minute per account, or 60 a minute per address for guests |

The owner set the first two. The hourly limit per guest contact and the 20 tries a minute were added as the requested abuse protection. A refusal says when to try again.

**Duplicates (BR-120).** The server compares a new inquiry with those of the last 24 hours from the same sender to the same supplier. When everything is equal, it answers with the first one and saves nothing. A changed text or another supplier makes a new inquiry. Event requests work the same way while the first one is live.

**Ask for offers.** The form stays disabled, with the button saying "Loading…", until services, event types and towns have loaded. If any list fails, a message and one Try again button appear.

**Privacy Notice, sections 2 to 4.** It now says that an event request goes to several suppliers, what they see, and when they get the contact details. The text was checked against the code that shares the data. The page is still marked as a draft.

## Changed files

| Area | Files |
|---|---|
| Server | `app/Http/Controllers/Api/Public/SupplierInquiryController.php`, `app/Http/Controllers/Api/MyEventRequestController.php`, `app/Services/EventRequests/EventRequestService.php`, `app/Providers/AppServiceProvider.php`, `database/seeders/PlatformSettingSeeder.php` |
| Pages | `resources/js/pages/account-event-request-new.tsx`, `resources/js/pages/legal.tsx` |
| PHP tests | `SupplierPublicInquiryApiTest`, `EventRequestsApiTest`, `Ipv6VisitorLimitsTest`, `DataExposureTest`, `InquiryMessagesApiTest`, `LeadRulesTest`, `NotificationsApiTest`, `tests/Concerns/MatchingFixtures.php` |
| Frontend and browser tests | `tests/frontend/behavior/event-requests.test.tsx`, `tests/e2e/loading.pw.ts`, `tests/e2e/event-planner.pw.ts` |
| Rules and decisions | `docs/BUSINESS_RULES.md`, `docs/adr/ADR-0011-inquiry-limits-and-repeats.md` (new), `docs/adr/README.md`, `docs/FUNCTIONAL_REQUIREMENTS.md` |
| Technical documents | `docs/API_DOCUMENTATION.md`, `docs/SECURITY_GUIDELINES.md`, `docs/TESTING_STRATEGY.md`, `docs/privacy-and-retention.md` |
| Status | `docs/CHANGELOG.md`, `docs/DEVELOPMENT_ROADMAP.md`, `progress/HANDOFF.md`, documents 01, 03, 04, 10, 11, 12 and 13 of this audit |

## Test results

All suites ran on a separate copy with throwaway databases.

| Suite | Result |
|---|---|
| PHP on SQLite | 1,525 of 1,525 passed |
| PHP on MySQL 8 | 1,525 of 1,525 passed |
| Frontend (Vitest) | 1,016 of 1,016 passed |
| Type check, lint, Pint, production build | Passed |
| Browser, desktop size | 112 passed, 1 skipped by design |
| Browser, phone size | 113 of 113 passed |

The browser tests passed at the first try, in their committed form. E2E-19 and E2E-20, which needed changed copies in the audit, are among them.

The first repeat of the PHP suite failed in 24 places. In 21, a test sent identical content twice and expected two rows, and one test expected the old limit of 5. Those tests or their shared helpers were changed. The last two showed a real side effect of the fix: service names appeared in another order in customer notices. The code was corrected, and both assertions pass as they were.

| Asked to verify | Evidence |
|---|---|
| Limit for signed-in customers | PHP tests. On MySQL, 8 different inquiries from one account and 8 addresses at the same instant: 5 saved, 3 refused |
| Limit for guests | PHP tests: the 31st from one address is refused; the sixth with one contact is refused |
| Shared address | PHP tests: with the guest limit full, a signed-in customer on that address still gets through |
| Duplicates | PHP tests. On MySQL, 6 identical inquiries at the same instant from 6 processes: one saved. The same for event requests |
| Different suppliers | PHP tests: the same text to another supplier is saved |
| Ask for offers while loading | Frontend tests, and browser test E2E-20 |
| Errors | Frontend and browser tests: failed lists show a message and load after Try again |
| Requests without permission | Not signed in: 401. Wrong role: 403. No CSRF token: 419 |

## Remaining risks

1. **Launch blockers outside this work are unchanged:** hosting (H-04), mail (H-05), legal review and privacy contact (H-01), paid-plan terms (H-02).
2. **Guests at the same instant.** Guests writing to different suppliers at the same moment from one address can pass the limit of 30 by a few. The per-minute brake still holds.
3. **Someone else's number.** A guest who types another person's number can use up its hourly limit. Signing in avoids it.
4. **Thirty may still be too low** for a large mobile network. Watch the refusals (429) in the beta.
5. **The proxy setting must be right on the server.** If the visitor's real address does not reach the application, all guests share one limit.

## Launch readiness after this work

**Decision: still CONDITIONALLY READY.** Condition 4 in document 01 is met. Conditions 1, 2, 3 and 5 are open.

| Area | Weight | Before | Now | Why |
|---|---|---|---|---|
| Core functionality | 20 | 18 | 19 | No duplicates; the limit no longer refuses the wrong people |
| End-to-end workflows | 15 | 13 | 14 | Every journey passes without a changed test copy. Live Google and mail are still untested |
| Business logic and trust | 10 | 5.5 | 6 | The notice matches the real sharing, but is still a draft |
| Other areas | 55 | 43 | 43 | Unchanged |
| **Total** | **100** | **79.5** | **82** | |

| Open findings | Before | Now |
|---|---|---|
| Critical | 0 | 0 |
| High | 6 | 5, of which H-03 waits only for the lawyer |
| Medium | 14 | 13 |
| Low | 26 | 25 |

| Launch | Now |
|---|---|
| Invited beta, Free plan | No-go until conditions 1, 2, 3 and 5 are met |
| Selling Pro | No-go |
| Public launch | No-go |
