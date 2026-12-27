# foreventsPh baseline audit

2026-12-27, at commit `bac0b6d`. Work package WP-9.20. Method: reading of code, routes, migrations and tests, and the full test suites, in three passes (admin and automation, supplier journey, discovery with fairness and security). Earlier audits in `docs/audit/`, `docs/audits/` and `docs/security/` were used as background; every finding below was checked in the current code.

**Before any change:** style, types, lint and build passed; 977 of 977 frontend tests and 1,438 of 1,439 PHP tests passed. The one failure was an unreliable existing test (B-28).

**What was already sound:** role checks on the server, private contact details, consent records, versioned approvals, organic order without influence of a plan, guest inquiry with the Messenger handoff, search with spelling help, and audit logs. None of that was changed.

Status: **Fixed** = in code with a test. **Owner** = needs a decision, see the end.

| ID | Module | Problem and evidence | Who | Severity | Impact | Solution | Status | Verified by |
|---|---|---|---|---|---|---|---|---|
| B-01 | Payments | A refund asked for a featured week showed in no queue (`PaymentController`) | Supplier, admin | High | Money owed could be forgotten | Count and link on the admin overview, filter "refund asked" | Fixed | `SelfServiceApiTest`, `admin-shell.test` |
| B-02 | Publication | Publish did not check that the admin saw the current name and Page | Customer | High | A changed profile could be approved unseen | The page sends what it showed; the server refuses a difference | Fixed | same |
| B-03 | Billing | One failing row stopped the hourly billing run (`SubscriptionService`) | All paying suppliers | High | Plans of others not ended or reminded | Each row on its own; the command reports failure | Fixed | `SelfServiceApiTest` |
| B-04 | Publication | Photos could be deleted after submitting; publish did not count again | Customer | Medium | Empty profiles online | 3 photos checked again at publish | Fixed | same |
| B-05 | Operations | A stopped worker or scheduler, failed jobs and failed tasks showed nowhere | Admin | High | Photos and notices stop silently | "Needs attention" on the overview, with retry | Fixed | same, E2E-32 |
| B-06 | Publication | Every first profile waits for an admin | Supplier, admin | Medium | Work grows with each sign-up | Optional automatic publishing; risky ones still wait | Fixed, off by default | same |
| B-07 | Supplier | No way to go offline for a while except deleting | Supplier | Medium | Inquiries nobody answers | Pause and resume by the owner | Fixed | same, E2E-31 |
| B-08 | Availability | BR-097 promised unavailable dates; no table existed | Customer, supplier | High | Leads for dates already taken | Dates, search filter, matching and a warning in the inquiry form | Fixed | same, E2E-31 |
| B-09 | Supplier | The API allows 5 businesses; no screen adds a second | Supplier | Medium | Needs help from an admin | "Add another business" in the profile editor | Fixed | Screenshots; the existing test of the endpoint |
| B-10 | Portfolio | Deleting an album could make a hidden whole-event package visible | Partner suppliers | High | Breaks BR-380 | Refused while a package shows the album | Fixed | `SelfServiceApiTest` |
| B-11 | Forms | Typed text was lost on reload, a link or Back | Supplier | Medium | Repeated work | The page asks first, once | Fixed | `supplier-profile.test` |
| B-12 | Profile | Saving areas or event types dropped those an admin had closed | Supplier | Medium | Breaks BR-042 | Closed ones are kept | Fixed | `SelfServiceApiTest` |
| B-13 | Verification | A suspended owner got a form the server always refuses | Supplier | Low | Dead end | Form hidden; the banner says what to do | Fixed | Code review only |
| B-14 | Portfolio | More than 100 albums could not be put in order | Supplier | Low | Blocked | Limit follows the plan | Fixed | `SelfServiceApiTest` |
| B-15 | Portfolio | Deleting a video asked about a "photo" | Supplier | Low | Doubt | Right word | Fixed | Code review only |
| B-16 | Portfolio | The same photo could be added many times | Customer | Medium | Repeated pictures | Refused with a clear message | Fixed | `SelfServiceApiTest` |
| B-17 | Duplicates | The same photo at two businesses was not noticed | Customer | Medium | Copied portfolios | Part of the "possible duplicate" warning | Fixed | same |
| B-18 | Services | A second, similar package had to be typed again | Supplier | Low | Slow | Copy | Fixed | `supplier-services-packages.test` |
| B-19 | Onboarding | Nobody told a supplier that a draft or a proof request was waiting | Supplier, admin | Medium | Lost suppliers | One reminder per step, after 3 days | Fixed | `SelfServiceApiTest` |
| B-20 | Search | "No results" suggestions ignored category details | Customer | Medium | A suggestion led to nothing | Details are relaxed too | Fixed | same |
| B-21 | Search | Price sorting mixed prices per person and per event | Customer, supplier | Medium | Wrong "cheapest" | Multiplied by the guest number, or listed after the others | Fixed | same |
| B-22 | Fairness | Equal suppliers did not all get the same share of first places | Supplier | Medium | Unequal exposure | Even daily rotation | Fixed | same |
| B-23 | Featured | Paid places ignored the filters of the search | Customer | Medium | Unrelated results | Same filters as the results | Fixed | same |
| B-24 | Featured | "Paid placement" also stood above free places | Customer | Low | Untrue label | Text covers both | Fixed | Code review only |
| B-25 | Home | No place for recently added suppliers | New supplier | Medium | New businesses are hard to find | "New on foreventsPh" row | Fixed | `PageRoutesTest`, E2E-33 |
| B-26 | Security | Five points, see `SECURITY_AUDIT.md` | All | Medium, Low | Storage, consent, erasure | See there | Fixed | See there |
| B-27 | Documents | BR-050 listed old weights | Team | Low | Confusion | Text follows the code | Fixed | Compared with `ProfileCompleteness` |
| B-28 | Tests | `EventPlanPublishingApiTest` failed when a random hash ended in the searched digit | Team | Low | False alarms | Exact match | Fixed | PHP suite |

## Decisions for the owner

| Question | Why it is not decided here | Recommendation |
|---|---|---|
| Turn on automatic publishing? | It changes who sees a profile first. The switch is in Publication review, for the super admin | Review the first 20 to 30 real profiles by hand, then turn it on |
| May an inquiry closed as spam still leave the response rate? (BR-275) | A supplier can improve its rate by marking real customers as spam | Count spam marks above a normal share in the rate |
| Verified status in the default order (BR-091) | A complete but unverified newcomer always stands behind verified ones of equal completeness | Keep it; watch the numbers in `MARKETPLACE_FAIRNESS_AUDIT.md` first |
| Published social media posts of an erased business | Unpublished ones are now deleted; published ones are a record of what was public | Delete them too, after legal advice (OD-11) |
| Log every opening of a support ticket by an admin? | Left out on purpose in WP-9.18 | Only if a lawyer asks for it |
| Package variations (small, medium, large) | New data and screens; Copy covers most cases | Wait for real requests |

## Left out

Recovery of unsaved text after a browser crash. Steps are saved at each Next and the page now asks before text is lost, so storing personal text in the browser is not worth its privacy cost yet.
