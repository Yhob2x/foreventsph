# Phase 3 QA record (WP-3.6)

| | |
|---|---|
| Status | **Done in code (2026-12-23).** Owner real-data check and lead-quality review pending (owner override of CLAUDE.md rule 10). Phase 3 exit gate: code complete; owner real-data check + lead-quality review pending |
| Branch | `wp-2.11-content-reports` (worktree `foreventsph-wp`), which holds WP-3.1–WP-3.5 |
| Scope rule | QA only: tests, leakage checks and the narrowest fix for each real defect. No new features |

## 1. What was done

### 1.1 Matching correctness and fairness (MASTER_BLUEPRINT §8.3/§8.4, BR-150..BR-159)

Every rule was checked against a test. Tests added in this WP are marked **new**.

| Rule | Test |
|---|---|
| BR-150 each §8.3 criterion excludes on its own (category, location, budget, guests, published, verified, entitlement) | `LeadMatchingApiTest::test_every_eligibility_criterion_excludes_on_its_own`, `LeadInboxApiTest::test_lead_matches_record_every_candidate_with_its_reason_and_reruns_are_idempotent` |
| BR-151 budget tolerance 1.2; missing price data keeps the supplier, ranked after | `test_budget_and_guest_data_are_kept_when_missing_but_ranked_after_matches` |
| BR-152 never a lead to an ineligible supplier | the two above, plus `test_matching_skips_requests_that_are_no_longer_live` |
| BR-153 monthly cap (OD-15: 20) across categories and requests | `test_monthly_cap_holds_across_categories_and_requests_and_resets_next_month` |
| BR-153 monthly cap resets at the **Manila** month change, not UTC | **new** `test_monthly_cap_resets_at_the_manila_month_change_not_utc` |
| BR-153 daily cap | Not built: OD-15 set only the monthly cap. Open item §3 |
| BR-154 at most N per category (OD-15: 5), setting changes take effect | `test_at_most_n_suppliers_per_category_and_setting_changes_take_effect` |
| BR-155 §7.4 order; ties to fewest leads in 7 days, then a stable hash | `test_relevance_order_follows_completeness_then_recent_activity`, `test_province_wide_coverage_…`, `test_ties_go_to_the_fewest_leads_in_the_last_7_days_then_a_stable_hash` |
| BR-155 fairness over many requests: 20 requests, 8 equal suppliers, 5 per category → 100 leads, every supplier 12 or 13 | **new** `test_ties_spread_leads_evenly_over_many_requests` |
| BR-155 / BR-092 the paid plan never changes the order | `test_paid_plans_never_change_the_order_only_the_leads_matching_gate` |
| BR-156 one `lead_matches` row per candidate with its reason; one `lead_distributions` row per recipient | `LeadInboxApiTest::test_lead_matches_record_…`, `test_monthly_cap_already_holding_and_entitlement_reasons` |
| BR-157 idempotent under re-run; unique (request, supplier) key | `test_rerunning_never_duplicates_or_exceeds_and_the_unique_key_backs_it` |
| BR-158 no-match honesty; request stays in the admins' Submitted list; notice not repeated | `test_entitlement_off_excludes_and_the_customer_is_told_honestly`, `test_submit_matches_each_requested_category_and_opens_the_request` |
| BR-159 no matching without consent or for a request no longer live | `test_matching_skips_requests_that_are_no_longer_live` |
| Customers never learn which suppliers got the lead | `test_customer_endpoints_never_reveal_which_suppliers_got_the_lead` |

The matching service (`LeadMatchingService`) does not use the response rate, so the ranking fix below does not touch it.

### 1.2 Contact-harvesting matrix (BR-170, BR-171, §8.5, NFR-07)

| Case | Test |
|---|---|
| Before any customer action: no name, email, mobile, exact budget, customer ids, other recipients or `lead_matches` data in any supplier lead endpoint or notice | `Phase3LeakageApiTest::test_supplier_lead_endpoints_leak_no_contact_or_other_suppliers` |
| A proposal alone, and a refused accept (no consent), reveal nothing | `test_contact_reaches_only_the_supplier_the_customer_chose` |
| After accept: that supplier only; the rival on the same request never | same, and `ContactShareApiTest::test_accepting_needs_consent_then_records_the_share_and_reveals_contact_to_that_supplier_only` |
| "Share my contact" without accepting: that supplier only | `ContactShareApiTest::test_share_my_contact_without_accepting` |
| Declined and expired leads cannot receive a share | `Phase3LeakageApiTest::test_declined_and_expired_leads_never_reveal`, `ContactShareApiTest::test_share_refused_for_unknown_declined_or_expired_leads_and_other_customers` |
| Account deletion request hides the contact; the purge removes the share | `ContactShareApiTest::test_deletion_hides_the_contact_and_the_purge_removes_the_share` |
| Deletion request ends live requests at once (leads and pending proposals expire) | **new** `LeadInboxApiTest::test_account_deletion_request_cancels_live_requests_and_expires_their_leads_and_proposals` |
| Suspended customer: contact hidden again | **new** `Phase3LeakageApiTest::test_after_a_share_notices_and_exports_carry_no_contact_and_suspension_hides_it` |
| Notices and exports after a share: the supplier's notices and `/me/export` hold no customer contact or notes; the customer's export holds no supplier-private data or other recipients | same **new** test; `ContactShareApiTest::test_export_lists_contact_shares` |
| Notes and decline reasons mask emails and phone numbers for suppliers | `ProposalsApiTest::test_lead_notes_mask_contact_details_but_keep_the_stored_text`, `Phase3LeakageApiTest::test_proposal_endpoints_leak_…` (decline reason with an email), `ContactMaskTest` |
| Proposal endpoints: customer side shows the supplier as a public card only; other customers and suppliers get 404 | `test_proposal_endpoints_leak_no_customer_contact_or_supplier_private_data` |
| `lead_matches` admin-only | `LeadInboxApiTest::test_admin_detail_shows_lead_matches_and_suppliers_cannot_reach_it` |

### 1.3 Defects found and fixed

| Defect | Fix | Test |
|---|---|---|
| Supplier relevance put any measured response rate, even 0%, above a supplier with no data, so a new supplier ranked below one that never answers (WP-3.5 risk) | `SupplierDiscoveryController` orders by `COALESCE(response_rate, 0.5) DESC` at the same position. **Provisional default, owner to confirm 2026-12-23** | **new** `AnalyticsApiTest::test_no_response_data_ranks_as_neutral_between_low_and_high_measured_rates` (fails with the old order) |
| `supplier_daily_stats.stat_date` and `search_logs.searched_on` were written as UTC dates, while the nightly refresh and the cap month used Asia/Manila; dashboard and KPI periods used UTC days. Between 00:00 and 08:00 Manila the numbers fell on the wrong day (WP-3.5 risk) | New `App\Support\LocalDate` (Asia/Manila). Used for stat and search-log dates, the view-row dates and their prunes, the dashboard and KPI periods (timestamps still compared in UTC), KPI months, the nightly window and the monthly lead cap | **new** `AnalyticsApiTest::test_stat_dates_and_periods_use_manila_calendar_days` (17:00 UTC on 31 December = 1 January in Manila; fails without the fix), **new** cap boundary test above; `SupplierStatsApiTest` fixtures now write Manila dates |
| A customer's leads stayed live and visible to suppliers for 30 days after an account deletion request, until the purge (WP-3.2/3.3 risk) | `AccountController::destroy` cancels the customer's live event requests in the same transaction; the existing `EventRequest` hook expires their leads and pending proposals, and matching never runs again for them | **new** `LeadInboxApiTest::test_account_deletion_request_cancels_…` |
| `/account/event-requests` scrolled sideways once a request had proposals (desktop and phone): the comparison table's width pushed the flex and grid items wider than the page | `min-w-0` on the proposals wrapper (`account-event-requests.tsx`) and on each comparison section (`proposal-comparison.tsx`); the table now scrolls inside its own box | **new** E2E-10 (WP-3.6) asserts no page-level sideways scroll with proposals present (failed before the fix) |

Accepted as is, with the reason:

- **Stale `lead_matches` rows.** A row is the snapshot of the last matching run for that request. If a supplier changes later (unverified, suspended, new area), the row is not updated until the request is matched again. Admins read it as "why at that run", which is what BR-156 asks for. Rows go with the request.

### 1.4 Browser checks (E2E, Playwright, Edge desktop 1440 and phone 360)

| Flow | Covered by |
|---|---|
| E2E-09 matching distributes to eligible suppliers (2 matched, honest no-match for Catering); supplier notice without contact; Leads tab limited fields; decline at no cost | `phase1.pw.ts` E2E-07/E2E-09. Caps, N per category and fairness are proven by `php artisan test` (§1.1) |
| E2E-10 proposal sent with contact hidden and masked notes; customer opens and declines | `phase1.pw.ts` E2E-10 (WP-3.3, part) |
| E2E-10 customer compares two proposals and accepts; "not a booking" copy; contact card for that supplier only; no withdraw after accept | `phase1.pw.ts` E2E-10 (WP-3.4) |
| E2E-10 "Share my contact" without accepting: consent needed, "You are not accepting a proposal", that supplier only, both proposals still acceptable | **new** `phase1.pw.ts` E2E-10 (WP-3.6) |
| Layout (one h1, no sideways scroll, images have alt) | Layout list: `/account/event-requests`, `/account/event-requests/new`, `/supplier/sample-studio[-0]/leads`, `/supplier/sample-studio/dashboard`, `/admin/event-requests`, `/admin/kpis`, `/account/notifications`. **New:** `/account/event-requests` with two proposals, `/account/proposals/{ulid}`, the Leads tab with a proposal and a contact card (inside E2E-10 WP-3.6) |

## 2. Lead-quality metrics (for the owner review)

The admin KPI report (`/admin/kpis`, WP-3.5) shows the Phase 3 lead-quality figures from recorded data only: matched suppliers per request, response rate (with numerator, denominator and the minimum sample), median first response hours, proposal acceptance, self-reported bookings, spam rate, and unmatched categories per request on the event-request list. Only synthetic fixtures exist locally, so **no lead-quality review has happened**. It needs real requests and suppliers (HANDOFF §5 step 0v).

## 3. Open items for the owner

**Update 2026-12-23:** the owner approved items 2 to 6 as built (no daily lead cap; placeholder budget bands kept, review after the first real requests).

1. **Lead-quality review (Phase 3 exit gate).** Review the KPI report figures with real data; decide whether N = 5 and the cap of 20 (OD-15) still fit.
2. **Ranking default (new, provisional default, owner to confirm 2026-12-23):** a supplier without a response rate ranks as 50% in relevance.
3. **BR-275** response rate over 90 days, minimum sample 5 inquiries + leads; **BR-276** search logs kept 90 days (provisional defaults, WP-3.5).
4. **BR-187** no withdraw after acceptance; **BR-188** one accepted proposal per service per request, no undo (provisional defaults, WP-3.4).
5. **BR-172 budget bands** shown to suppliers are placeholders (WP-3.2); band boundaries are TBD.
6. **BR-153 daily lead cap** is not built; OD-15 set only the monthly cap. Decide whether a daily cap is needed.
7. **OD-11 consent wordings:** `proposal.share_contact_with_supplier` (draft-v1) and the event-request consent need legal review.
8. **Masking limits.** `ContactMask` removes emails and phone numbers written in common forms in notes, decline reasons and search terms. It cannot catch everything (spelled-out numbers, social handles, "gmail dot com"). The stored text is unchanged; only the output is masked.
9. **Deletion request cancels live requests (WP-3.6).** There is no account-restore flow, so a cancelled request stays cancelled; the customer would send a new one.
10. **Calendar checks on the Manila day (fixed 2026-12-23).** Event-request date validation and expiry, inquiry event dates, and proposal `valid_until` validation, expiry, accept and "still valid" now compare against `LocalDate::today()` (Asia/Manila), not the UTC day; the proposal editor's date minimum uses the Manila day too. Test: `EventRequestsApiTest::test_event_dates_follow_the_manila_calendar_day`.
11. **No availability data.** §8.3 "not marked unavailable" has no data yet (`supplier_unavailable_dates` not built); every supplier is "unknown".

## 4. Verification (2026-12-23, worktree `foreventsph-wp`, branch `wp-2.11-content-reports`)

| Command | Result |
|---|---|
| `php artisan test` | 393 passed (6229 assertions) |
| `vendor/bin/pint --test` | passed |
| `npm run lint` / `npm run typecheck` | clean / passed |
| `npx vitest run` | 256 passed (40 files) |
| `npm run build` then `npm run test:e2e` | 88 passed (desktop and phone) |

Not done: no real-data run, no lead-quality review with the owner.
