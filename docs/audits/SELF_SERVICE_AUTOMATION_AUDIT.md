# Self-service and automation audit

2026-12-27, WP-9.20. Rule: people do their ordinary work themselves; an admin decides only exceptions. No automated process suspends, rejects or removes a business.

## Ordinary supplier work without an admin

Profile, logo, photos, albums, services, packages, areas, event types, team, quotations, pausing, dates, a further business and deleting the business. Edits of a published profile are visible at once. An admin is still needed for: the first publication (unless the switch is on), the Verified badge, payments, and lifting an admin's decision.

## Automation matrix

"Task failed" means: listed on the admin overview until the task works again.

| Process | Trigger | Conditions and rules | Result | Failure and recovery | Notice | Audit |
|---|---|---|---|---|---|---|
| First publication | Owner submits | Switch on; category, area, Facebook link, 3 ready photos; no lookalike, no earlier refusal, no revoked verification | Published, or waits in the queue with the reason | Missing item is refused with its name; an admin can unpublish | Owner | `supplier.publication.submitted` (`held_for`), then the decision by `system` |
| Pause and resume | Owner | Published, or paused by the owner. Never an admin's decision | Offline, back online | Refused if something required is missing now | Team | `supplier.paused`, `supplier.resumed` |
| Dates | Supplier | From today, at most 730 days ahead | Left out of search, matching and open jobs for that date | Nothing is saved on an error; past dates are deleted | None | `supplier.dates_blocked`, `supplier.dates_freed` |
| Duplicate photo | Upload | Same file in the same business | Refused, says so | Choose another | On screen | None |
| Lookalike check | Submission, review, identity change | Same Page, phone or photo, similar name, suspended business of the same owner | Warning; automatic publication waits | An admin decides; never blocks by itself | Admin queue | In the decision |
| Next-step reminder | Daily 09:00 | Draft or refused profile, or proof asked for, 3 to 30 days old | One reminder per step | A failing row does not stop the others. Task failed | Owner | None: the notice is the record |
| Matching | Event request sent | Category, area, date, budget, guests, monthly cap | Leads to suppliers | Hourly retry of stuck requests | Suppliers | Reason for each candidate |
| Requests and offers end | Daily | End date reached | Closed | Task failed | Both sides | Yes |
| Plans and featured weeks | Hourly | Dates paid for | Started, reminded, ended | Row by row; Task failed | Owner | Yes |
| Photo processing | Upload | Type, size and content checked | Sizes made, location data removed | Failed job is counted; "Run them again" | Shown on the photo | Retry: `system.jobs_retried` |
| Rankings, views, points | Nightly | Paid visits left out; jumps marked | Lists; jumps go to an admin | Task failed; safe to run again | None | Exclusions |
| Erasing old data | Daily | Retention periods (BR-291) | Personal data removed, now also unpublished posts that name the business | Files first, so a failure is tried again; Task failed | None | Counts |
| System watch | Every minute | No run for 10 minutes, or a job waiting 10 minutes | "Needs attention" | Goes away by itself | Admin overview | None |

## Known limits

- If the scheduler stops, the overview says so, but nobody is called. That needs monitoring outside the app (OD-12).
- Reminders are in-app until a mail provider is chosen (OD-16).
- Dates are entered by hand. There is no calendar connection.
