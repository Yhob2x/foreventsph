# foreventsPh — System Integrity and Fairness Report

**Date:** 2026-12-24 · **Branch:** `integrity-audit` (from `main` at `2b7a80f`), worktree `foreventsph-integrity`.
**Requested by:** owner brief "Autonomous product audit, system integrity and fairness team".
**Method:** six parallel read-only audits of the code (security and authorization, discovery and ranking fairness, abuse and loopholes, data integrity, admin governance, team and portfolio ownership), then fixes made and tested in this worktree. No server, production data or external service was used. Tests run on in-memory SQLite.

**Update after merge:** `main` has since merged the rankings work and this branch now includes `main`; see F-14. **Originally not in scope:** the rankings work (`SupplierRankingService`, public `/rankings` pages, rankings exclusion) that is mid-merge on the main checkout and not on `2b7a80f`. It needs its own review before merge, in particular because it reads `views_30d`, which this branch changes (see F-03).

Earlier audits already cover UX (`2026-12-23-functionality-ux-audit.md`, `UX_UI_AUDIT.md`), subscription value (`2026-12-24-subscription-value-audit.md`) and recognition (`2026-12-24-supplier-recognition-audit.md`). This report does not repeat them.

## 1. Initial condition

- Baseline: `php artisan test` → 652 tests, 652 passed.
- Strong points found:
  - Authorization is consistent: every supplier child record is loaded through the business after a policy check, and non-members get 404.
  - Mass assignment is safe: there is no `request->all()`, and status, verification and score fields are set with `forceFill` in services.
  - Every state-changing admin API action writes an audit row: actor, target, changes, reason, IP hash and request id.
  - Payments, lead caps, team seats and photo caps run in transactions with row locks and idempotency keys.
  - Customer contact reaches a supplier only through a consent record.
  - Content reports never auto-hide anything.
  - Customer reviews do not exist yet, so fake reviews are not possible today.
- **No CRITICAL issue was found.**

## 2. Findings and status

Severity: CRITICAL / HIGH / MEDIUM / LOW. Status: **Fixed** (in this branch, tested), **Owner** (needs an owner decision; nothing changed), **Accepted** (left as is, reason given), **Open** (not done yet).

### Fixed in this branch

| ID | Sev. | Module | Issue | Fix |
|---|---|---|---|---|
| F-01 (FAIR-2) | HIGH | Lead matching | Plan tier changed lead order. "Covers the exact town" ranked above completeness. A Free supplier (3 service areas) has to choose the province, while Premium (unlimited) can list every town and so outranked Free in every town. This breaks blueprint §7.4 [R]: "Paid plans do not change organic relevance order". | `covers_town` removed from the ranking (`LeadMatchingService::criteria`). Province-wide coverage now ranks level with exact-town coverage. The test was renamed and its expectation changed. |
| F-02 (FAIR-1, FAIR-3, ABUSE-6) | HIGH | Profile, lead order, search relevance | Saving the profile with no changes refreshed `last_activity_at`, which is a lead-ranking and search-relevance tie-break, the public "Active" badge and the Elite level input. Pressing Save once a day kept a supplier first. | `SupplierProfileService::update` refreshes completeness and activity only when a field really changed. |
| F-03 (ABUSE-1, SEC-2, FAIR-4) | HIGH | View counters | A guest's daily visitor key was IP plus User-Agent. One IP could rotate User-Agents and add about 120 counted views a minute. That feeds `views_30d` (the "Most viewed" sort) and photo `views_count` (the feed's "Most viewed"). Photo views also counted crawlers and admins. Two code comments said "display only, never ranking", which was false. | Guests are keyed by IP only (`VisitorCounter::hash`). Photo views skip bots and admins, like profile views. Comments corrected. Trade-off: guests behind one shared IP (carrier NAT) count once a day. |
| F-04 (DATA-1) | HIGH | Subscriptions | A paid plan lapsed only when the hourly `subscriptions:advance` job ran. With no scheduler (hosting is not set up yet), an expired PRO or Premium plan kept its entitlements forever: photo cap, `featured.eligible`, `leads.matching`. | `SupplierSubscription::grantsPlanNow()` applies the same end date as `advance()` (period end, plus grace for paid, non-cancelling plans). `EntitlementService::planFor` falls back to the default plan once that date has passed. The job still makes the state changes and sends the notices. |
| F-05 (ABUSE-2) | HIGH | Lead matching, response rate | Fake event requests from throwaway customer accounts used up rivals' 20-a-month lead cap and lowered their response rate, even after an admin marked the request spam. | Leads from `rejected_spam` requests no longer count toward the cap or the 7-day fairness count (`leadCounts`), or toward the response-rate sample (`ResponseRate::leads`). |
| F-06 (ABUSE-2, ABUSE-4, SEC-3) | MEDIUM | Lead matching, inquiries | A supplier member could send an inquiry to their own business, or get their own event request as a lead. Either one inflates the response rate and points and takes a lead slot. | A signed-in member's inquiry to their own business gets a 422. A requester's own businesses are left out of matching. |
| F-07 (SEC-1, DATA-3, ABUSE-5, FAIR-9) | MEDIUM | Best of the month | The ranking counted appreciations from suspended accounts and from accounts waiting for deletion. | `MonthlyRankingService::live` counts only appreciations from active accounts with no pending deletion. |
| F-08 (FAIR-6) | MEDIUM | Featured strip | A placement with no category or no place appeared on every search, for example a photographer on a catering search in a town they don't serve. | `FeaturedPlacementService::live` also requires the business itself to match the searched category and place (`matchingDiscovery`). |
| F-09 (SEC-4) | LOW | Verification | Editors could read the owner's verification evidence (links, file names, notes). `SupplierPolicy` documents evidence as owner-only. | Editors still see the status and the admin's feedback, but not the evidence or the owner's note. |
| F-10 (SEC-7) | LOW | Verification | The evidence upload validated up to 10 files of 10 MB each before checking ownership. | The ownership check runs first, and anyone but the owner gets 404 (as before). |
| F-11 (TEAM-2) | MEDIUM | Team | Ownership could be transferred to a suspended or deleting account, leaving the business with no usable owner. | The target must be an active account with no pending deletion. |
| F-12 (FAIR-10) | LOW | Publication | Reinstating a business reset `published_at`, which put it at the top of "Newest" and made it eligible for "new supplier" picks again. | `published_at` is set only on the first publication. |
| F-13 (SEC-8) | LOW | Inquiries | A suspended business could still change inquiry statuses, which feed the response rate. | Refused with `supplierSuspended`, like the other supplier write paths. |
| F-14 | MEDIUM | Rankings (`/rankings`) | After `rankings` merged into `main`: `SupplierRankingService::fair()` (Most appreciated, Most engaged, Rising spike check) counted appreciations and saves from suspended accounts and accounts waiting for deletion. "Most viewed" reads `views_30d`, so F-03 already covers it. | `fair()` also requires an active account with no pending deletion. Test `test_suspended_and_deleting_accounts_are_not_counted` (fails without the fix). |

### Needs an owner decision (nothing changed)

| ID | Sev. | Issue | Options |
|---|---|---|---|
| O-01 (ABUSE-3, TEAM-1) | HIGH, **done 2026-12-24**: (a) BR-029, (b) BR-030, (c) BR-031 | **The Verified badge survives a rename or a Facebook-page change.** Any owner, or any editor, can rename a verified business, change its Facebook link, phone or email, and keep "Verified". An editor can quietly send customer contact to their own phone. Nothing detects duplicate businesses (same Facebook page or phone). | (a) When `name` or `facebook_url` changes on a verified business, send it back to admin review. (b) Make name, slug and public contact fields owner-only. (c) Show an admin warning for a duplicate `facebook_url` or `public_phone`. (d) At least notify the owner and list `supplier.updated` in the team activity feed. |
| O-02 (FAIR-1b) | MEDIUM, **done 2026-12-24**: BR-155 | After F-01 and F-02, lead order still compares completeness to the point (96 loses to 100 every time) and the last-activity date. The "fewest leads in 7 days" rotation (§8.4) almost never applies, so the same top 5 per category take every lead until the cap. | Bucket the scores: completeness ≥ 80 counts as equal, and activity becomes "active in the last 30 days". Rotation would then decide most orders. This changes how §7.4 and §8.4 are read. |
| O-03 (SEC-3) | MEDIUM, **done 2026-12-24**: BR-275, BR-343. The weekly cap (50 points) already existed. All guest inquiries leave the sample, because a guest cannot be answered in Messages. Known gap: a supplier can still leave an ignored inquiry out by closing it as spam | "Marked responded" counts as answered (BR-275, owner-approved) even with no message in the thread. Self-sent guest inquiries with no contact details are still possible (5 an hour per IP) and earn uncapped `inquiry_answered` points. | Count "responded" only when the thread has a supplier message. Give the inquiry point kinds a weekly cap. Leave contact-less guest inquiries out of the sample. |
| O-04 (DATA-2, TEAM-5) | MEDIUM, **done 2026-12-24**: BR-062, BR-032 | A downgrade re-applies only the photo cap. Service areas and team seats over the new limit stay, so one month of Premium gives lasting extra reach in discovery and on leads (now only the location filter, since F-01) and a 5-person team. | Trim, or rank only the first N, service areas after a downgrade, or keep it documented as grandfathering. Editors over the seat limit become read-only, or keep them. |
| O-05 (GOV-1, GOV-4) | HIGH, **done 2026-12-24**: BR-316, BR-317 | Suspension, rejection and unpublishing reasons are kept admin-only, and there is no appeal path. A badge revocation, a ranking exclusion and a user suspension send no notice. | Show the reason (or a separate supplier-facing note), add a "request review" contact, and notify on each penalty. |
| O-06 (GOV-2, GOV-3) | MEDIUM, **done 2026-12-24**: BR-256, BR-310, BR-316 | Featured placements need no reason and no payment reference. Monthly-ranking exclude and unpublish need no reason, and a published ranking can be re-cut without telling the supplier. | Require a reason (and a payment reference for featured), notify affected suppliers, or forbid exclusion after the first publication. |
| O-07 (GOV-5) | MEDIUM, **done 2026-12-24**: BR-237. There is still no second-person check: a super admin acts alone, and an admin can still feature businesses and moderate (both with a written reason). An admin can also still confirm a payment that never arrived, which gives the plan; only the audit log shows it | The plain `admin` role can change plan prices, grant plans, feature businesses and moderate competitors. There is no second-person check. | Move `plans.manage` (and maybe refunds) to `super_admin`. |
| O-08 (FAIR-5) | MEDIUM, **done 2026-12-24**: BR-160. Known gaps: each business still has its own turn and its own monthly cap (20), so an owner of several gets more leads over many requests; and a person who registers businesses under different accounts is not recognised | One person may own up to 5 businesses. Several in the same category can take several of the 5 lead slots of one request. An admin approves every publication, which mitigates this. | Decide whether same-owner businesses in one category are allowed; if so, give them one slot per request. |
| O-09 (DATA-4) | MEDIUM, **done 2026-12-24** with the periods the documents already proposed: BR-291, `retention:purge`. The OD-11 legal review must confirm them. Content reports, audit logs and payment records still have no period | Retention: guest inquiry contact details, the contact details of deleted suppliers, their portfolio originals and the session rows of purged users are kept with no end date (Data Privacy Act, OD-11 / Q-05). | Set retention periods, then add a scheduled purge. |
| O-10 (FAIR-7, FAIR-8) | LOW, **done 2026-12-25**: BR-100, BR-101. Known gap: deep feed pages still belong to the plans with more photos, because a Free supplier has 12 photos and so 12 turns; that follows from the plan limits | Deep feed pages belong to paid plans once Free suppliers' 12 photos run out. The "appreciated" and "viewed" feed sorts have no per-supplier cap. "Best of the month" has no per-category split, so photo-heavy categories will likely dominate. | Apply the per-supplier turns to the popularity sorts (no business impact; can be done without a decision). Per-category Best of. |
| O-11 (TEAM-3, SEC-6) | LOW, **done 2026-12-25**: BR-070, 30 days per album. Known gap: the same supplier can still be asked for another album, because that is another event | A declined album credit can be re-sent without limit (30 a minute), with a notice each time. | A cooldown after a decline; the owner picks the window. |
| O-12 (DATA-8) | LOW, **done 2026-12-25**: BR-161, hourly, only for requests whose matching did not finish (stuck in `matching`, or never run). Needs the scheduler to run on the server | A request whose matching job failed three times stays in `matching` until an admin acts. Scheduling `event-requests:match` would also send late leads for every live request, which is a behaviour change. | Schedule it hourly, or only for requests stuck in `matching`. |
| O-13 (ABUSE-8, DATA-7) | LOW, **done 2026-12-25**: removed, because BR-110 and BR-235 keep direct inquiries open on every plan | The `inquiries.direct` entitlement can be edited but is never enforced. | Enforce it, or remove it from the plan editor. |
| O-14 (GOV-7) | LOW, **prepared 2026-12-25**: BR-312, `database/production/app-user-grants.sql`, tried on MySQL 8. Not in force anywhere yet: it has to be run on the server once hosting is approved (OD-09) | The audit log is append-only by model events, not by database grants. | At hosting time, revoke UPDATE and DELETE on `audit_logs` from the app's database user. |

### Accepted or open

| ID | Sev. | Issue | Status |
|---|---|---|---|
| SEC-5 | LOW | At admin sign-in, a correct password for a supplier or customer account produces a different message ("… sign in with Google."). The sign-in itself is refused, and it is throttled to 5 a minute. Moving the check before the password would instead reveal which emails have accounts, and the current wording is tested as intended. | Accepted. |
| ABUSE-7 | LOW | Duplicate or copied photos are not detected. `checksum_sha256` is stored but never compared. Points and levels are private, and photo caps limit the volume. | Open: reject the same checksum within one business; flag a match across businesses to admins. |
| TEAM-4 | LOW | Photos added to a credited album after the credit was accepted appear on the credited supplier's page without notice. | Open: notify the credited business on photo changes. |
| TEAM-6 | LOW | The 5-business cap counts editor memberships. An editor trying to delete their account is told to "delete the business first" when they should leave the team. | Open. |
| DATA-5 | LOW | Two businesses registering with the same name at the same moment: one gets a 500 on the slug's unique index. | Open: retry the slug once on a unique violation. |
| DATA-6 | LOW (suspected) | Two admins featuring into the last slot at the same time may deadlock (one 500). The cap holds. | Open: lock one row per slot scope. |
| GOV-6, GOV-8, GOV-9 | LOW | Role changes happen only through tinker or SQL, so they are not audited. Some audit entries lack old and new values (payment amount, extension dates, attribute values). `in_review` for content reports is never used. | Open. |

## 3. Ranking and discovery rules as implemented (after this branch)

- **Supplier search, Relevance:** guest fit, name-prefix match, named category, completeness, verified, response rate (none counts as 0.5), last real activity, name. Plan tier is never an input.
- **Newest:** first publication date. **Most viewed:** `views_30d` (guests counted per IP per day). **Price:** lowest package price.
- **Photo feed (default):** one photo per supplier per round, newest first; no counts used. **Appreciated / viewed sorts:** real counts, one photo per supplier per round, photos with a count of 0 last (BR-100).
- **Featured strip:** labeled "Featured" or "Sponsored", at most 3, Premium-eligible, and now only businesses that match the search; organic order is unchanged.
- **Editor's picks:** admin-chosen, labeled "Never paid for", at most 3, audited.
- **Best of the month:** appreciations from active accounts in the month, at most 2 per supplier, top 10, admin exclusions audited. Also the top 3 suppliers of each category (BR-101).
- **Lead matching:** filters for location (a province covers its towns), budget × 1.2, guests, published, verified (setting) and entitlement, excluding the requester's own businesses. Ranking: guest fit, priced within budget, completeness (80 and up equal), verified, active in the last 30 days, then fewest leads in 7 days (spam requests not counted), then a per-request hash. 5 per category; 20 a month per supplier, with spam requests not counted.

## 4. Tests

Commands run from the worktree root.

- Baseline before any change: `php artisan test` → 652 passed.
- After the fixes, before new tests: 648 passed, 4 failed, all because of the intended behaviour changes (exact-town order, User-Agent counting twice, non-owner upload status). Those tests were updated, and 2 view-counting tests were added.
- 13 regression tests added for F-02 and F-04 to F-13, one or two per fix, in the existing test class of each area (`tests/Feature/Api/`). Each was shown to fail with the app changes stashed (13 of 13 failed) and to pass with them.
- Final on `2b7a80f`: `php artisan test` → 667 passed.
- After merging `main` (with rankings, points-fix, engagement perks) into this branch: `vendor/bin/pint --test` → passed; `php artisan test` → 700 passed (11,071 assertions); `npm test` → 466 passed (62 files); `npm run typecheck` and `npm run lint` → no errors. One main test (`EngagementPerksTest`, share visits) assumed a new User-Agent counts again; updated for F-03.
- Not run: `npm run test:e2e`, and no run on MySQL (all PHP tests use SQLite). F-11 is tested for a suspended member, not for one with a pending deletion.

## 5. Remaining risks and next cycle

1. ~~Decide O-01 (verified badge on rename) and O-05 (penalty transparency) before launch.~~ Both done 2026-12-24.
2. Review the mid-merge rankings branch against F-03 and F-07 before it merges. It ranks on `views_30d` and appreciations.
3. A scheduler at hosting time is still needed for notices and state changes. F-04 only removes the entitlement risk.
4. The retention periods (O-09, built 2026-12-24) need the OD-11 legal review.
5. No browser (e2e) run was done in this pass, and the frontend was not changed.
