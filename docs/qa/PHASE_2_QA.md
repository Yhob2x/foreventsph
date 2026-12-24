# Phase 2 QA record (WP-2.9)

| | |
|---|---|
| Status | **Done in code (2026-12-23).** Owner real-data check and the OD-11 privacy sign-off are pending (owner override of CLAUDE.md rule 10). Phase 2 exit gate: code complete; owner real-data check + OD-11 privacy sign-off pending |
| Branch | Part 1 on `wp-2.9-phase2-qa`, merged into `main`. Part 2 (this update) on `wp-2.11-content-reports`, which holds WP-2.5, WP-2.7 and WP-2.10–WP-2.13 |
| Scope rule | QA only: tests, leakage checks and the narrowest fix for each real defect. No new features. Inquiry messages (WP-2.6 second half) are not built, so E2E-08 covers the inquiry status loop and in-app notifications instead |

## 1. What was done

### 1.1 Leakage tests (TESTING_STRATEGY §6.1 item 5, NFR-07)

`tests/Feature/Api/Phase2LeakageApiTest.php`. One published supplier holds every kind of Phase 2 private data, all created through the real endpoints:

- a customer's save (favorite) and an appreciation;
- an admin's "Best of" pick;
- an album with a styling tag (`theme:rustic`, WP-2.13), a video link (WP-2.10), photography category details (`style`, `drone`, WP-2.12) and a rentals service with specs (WP-2.13);
- a signed-in customer's inquiry with name, email, mobile number and message, which the supplier then marks seen (customer notification);
- an event request with notes, which an admin closes with an admin-only note (customer notification);
- a guest's profile report with details and a reporter email, which an admin dismisses with a resolution note; and a signed-in customer's photo report (WP-2.11);
- a profile view, a Messenger open (contact click) and a photo view.

The test checks:

1. Every public API endpoint read as a guest and as another customer: suppliers list, supplier detail (albums, videos, details, specs, tags), the feed (also `curated=1`, `exclude_supplier`, and `category` + `attr` album tags), category and location listings (also `guests` + `attr` filters), category detail and taxonomy. No private value may appear, and no private key at any depth, for example `email`, `user_id`, `customer_user_id`, `curated_by_user_id`, `contact_*`, `supplier_id`, `ip_hash`, `visitor_hash`, `reporter_email`, `reporter_ip_hash`, `resolution_note`, `admin_note`, `spam_score`, `is_spam_flagged`, `outcome`, `budget`, `budget_total`. One exception: `contact.email`, the business's own public email, shown by design.
2. The public write endpoints (`POST /reports`, `/suppliers/{slug}/views`, `/contact-clicks`, `/portfolio/{ulid}/views`) answer with no private data.
3. The customer's own `/me`, `/me/inquiries`, `/me/event-requests`, `/me/notifications`, `/me/favorites` and `/me/export` carry no internal keys (IP and visitor hashes, spam fields, the supplier's outcome, admin and resolution notes, internal ids) and none of the admin's notes or the supplier owner's or admin's emails.
4. Another customer's Saved, Inquiries, Event requests, Notifications and export show none of the first customer's data; a supplier never sees event requests; supplier notifications carry no inquiry or request details.
5. The public pages `/`, `/suppliers/{slug}`, `/categories/photography`, `/locations/kabankalan-city` and `/about` contain none of the private values.

A fixture guard test makes sure the tags, specs, video, attribute filter, reports and notifications really reach the responses, so the checks cannot pass on empty data. Part 1 showed the test can fail (owner email set as the public email). Part 2 mutation check: with the purge fix below removed, the purge test fails.

### 1.2 Favorites fixes deferred from the WP-2.2 review (part 1)

| Defect | Fix | Test |
|---|---|---|
| Two Save taps at once could return a 500 (unique key) | `insertOrIgnore` replaces `syncWithoutDetaching` | `FavoritesApiTest::test_save_and_remove_are_idempotent` |
| A deleted supplier disappeared from Saved without notice, and its row could not be removed | Saved lists it as "No longer available" (slug only). `DELETE /me/favorites/{slug}` binds deleted suppliers. The data export includes it | `FavoritesApiTest::test_deleted_supplier_stays_listed_without_details_and_can_be_removed` |
| Save then quick Unsave made the button flicker back to "Saved" | The list refetches only after the last overlapping save/unsave settles (`mutationKey` + `isMutating`) | `favorites.test.tsx` "does not refetch or flicker while a save and an unsave overlap" |

Not changed, with the reason:

- **Save button reads "Saved" and is also pressed.** Screen readers hear the state twice. This is the house pattern: Appreciate does the same, and E2E-06 asserts it. Decide this in one place later.
- **`/me/favorites` has no paging.** The Save button needs the whole list. In a Negros-only market a user saves tens of suppliers. Throttled at 60/min. Revisit if a list ever passes 200.

### 1.3 Defects found and fixed in part 2

| Defect | Fix | Test |
|---|---|---|
| The data export left out in-app notifications (WP-2.7) and the content reports the user filed (WP-2.11) | `/me/export` adds `notifications` (type, title, body, read and created times) and `content_reports` (target, reason, details, reporter email, status, time; never the admin's resolution note) | `Phase2LeakageApiTest::test_export_holds_every_kind_of_personal_data_the_account_has` |
| `account:purge-deleted` kept the account's email on reports it filed (`content_reports.reporter_email`, copied at submission) and the reporter link, after the account itself was anonymized | The purge clears `reporter_user_id` and `reporter_email` on the account's reports; the reports stay for moderation history. A guest's report (no account) is unchanged | `Phase2LeakageApiTest::test_purge_removes_the_customer_from_reports_they_filed` |

### 1.4 Browser checks (E2E, Playwright, Edge at 1440 and 360 px)

| Flow | Covered by | Notes |
|---|---|---|
| E2E-06 customer: save, appreciate, Saved, Inquiries | `phase1.pw.ts` E2E-06 (WP-2.2, WP-2.3) | |
| E2E-06 customer: edit settings, download data, delete account | `phase1.pw.ts` E2E-06 (WP-2.1) | Uses a separate fixture customer per project (`leaver-*`), because the test deletes it. Checks the downloaded JSON has every section. Google registration and sign-in are proven by `php artisan test` (Google is stubbed in the browser) |
| E2E-07 event request | `phase1.pw.ts` E2E-07 | Expiry after the event date is proven by `EventRequestsApiTest` |
| E2E-08 inquiry status and notifications | `phase1.pw.ts` E2E-08 | Signed-in customer sends an inquiry through the dialog (the Messenger tab is stubbed and closed), the supplier marks it viewed then responded, the customer sees "Supplier marked as replied", the bell's unread count and both notices. Inquiry messages are not built |
| Layout (one h1, no sideways scroll, images have alt) | `phase1.pw.ts` layout list | Added: `/account/notifications`, `/categories/photography`, `/locations/kabankalan-city`, `/supplier/sample-studio/dashboard`, `/admin/messages`, `/admin/taxonomy/categories`. Already listed: account inquiries, event requests (list and new), admin reports, best-of, event requests |

## 2. Phase 2 privacy review (code as of 2026-12-23, branch `wp-2.11-content-reports`)

| Data | Where | Who sees it | Export | Deletion (`account:purge-deleted`, 30 days after the request) |
|---|---|---|---|---|
| Name, email, Google id | `users` | The user | Name and email yes; the Google id is not exported | Anonymized; the Google id is cleared |
| Mobile number | `user_profiles` | The user; prefilled into their own inquiry form | Yes | Deleted |
| Followed topics | `user_category_interests` | The user | Yes | Deleted |
| Saved suppliers | `favorites` | The user; the public sees only a total per supplier | Yes | Deleted |
| Appreciations | `portfolio_appreciations` | The user (own `appreciated` flag); the public sees only a total per photo | Yes | Deleted, and the photo's count is lowered |
| Photo, profile and Messenger-open views | `portfolio_views`, `supplier_profile_views` | Nobody. Only a keyed daily SHA-256 hash is stored (`VisitorCounter`), with no IP or user agent | No (not linkable to the user) | Rows pruned after 2 days by `model:prune`; daily totals kept 13 months (AUD-4) |
| Inquiry contact and event details | `supplier_inquiries` | The supplier, by the consent captured at submission; the customer in `/account/inquiries` (status only) | Yes | The account link is cleared; the supplier keeps the inquiry (Q-05) |
| Event requests | `event_requests` | The customer; admins (contact views audited). No supplier in Phase 2 | Yes | Deleted |
| In-app notifications | `notifications` | The user. Display text only, no contact details, messages, budgets or admin reasons | Yes (part 2) | Deleted; read notices pruned after 90 days, all after 180 |
| Content reports filed | `content_reports` | Admins. The reporter email is never in a public or supplier response | Yes, the user's own signed-in reports (part 2). A guest report is not linkable to an account | Reporter link and email cleared (part 2); the report stays |
| Who made a "Best of" pick | `portfolio_items.curated_by_user_id` | Admins only | — | — |
| Audit rows | `audit_logs` | Admins | — | IP stored only as an HMAC (`IDENTIFIER_HASH_KEY`, empty locally, KI-010) |

### Findings for the owner and the OD-11 legal review

Each was re-checked on `wp-2.11-content-reports` on 2026-12-23.

1. **Closed 2026-12-24 (O-09, `retention:purge`; legal review of the periods pending).** Was: no inquiry retention job exists. BR-291 proposes "event details: 12 months after the event date, then anonymized". `supplier_inquiries.anonymized_at` exists, but no code sets it. Event requests of live accounts have the same gap (`shortcut:` in `PurgeDeletedAccounts`). Retention jobs need owner and legal approval (privacy-and-retention §4), so nothing was built.
2. **Open. Q-05 and BR-291 disagree.** BR-291 keeps customer name, email and mobile number for "account lifetime + 30 days after a deletion request". Q-05 lets the supplier keep the inquiry, including those contact details, after the account is purged. The owner decided Q-05 on 2026-12-22; the OD-11 legal review must confirm it.
3. **Closed 2026-12-24 (O-09).** Was: `docs/privacy-and-retention.md` §4 is out of date. It still says "Nothing personal is collected yet" and "no retention jobs exist". Account purge, evidence purge, view pruning, notification pruning and event-request expiry exist now. The doc is a draft owned by the OD-11 review, so it was left as is.
4. **Closed (by design).** `contact.email` in public supplier responses is `suppliers.public_email`, entered by the supplier for the public, never the owner's sign-in email (checked by the leakage test).
5. **Fixed (part 2).** Export lacked notifications and filed reports; purge kept the reporter email. See §1.3.
6. **Open, new. Content reports have no retention rule.** A guest's optional reporter email and the report details stay until someone deletes them. Needs an owner/legal retention period (OD-11).
7. **Open (OD-11 item from WP-2.13).** The upload rights checkbox now also states consent from the people shown; a lawyer must confirm the wording.

## 3. Verification

### Part 2 (2026-12-23, worktree `foreventsph-wp`, branch `wp-2.11-content-reports`)

| Command | Result |
|---|---|
| `php artisan test` | 325 passed (5281 assertions) |
| `vendor/bin/pint --test` | passed |
| `npm run lint` / `npm run typecheck` | clean / passed |
| `npx vitest run` | 237 passed (37 files) |
| `npm run build` then `npm run test:e2e` | 76 passed (desktop and phone) |

### Part 1 (2026-12-23, worktree `foreventsph-qa`)

`php artisan test` 264 passed; pint passed; lint clean; typecheck passed; vitest 209 passed (32 files); e2e 50 passed.

Not done: no browser screenshot pass and no real-data run.

## 4. Remaining for the Phase 2 exit gate

- Owner real-data check of the Phase 2 flows (HANDOFF §5).
- Privacy sign-off with the OD-11 legal review (findings 1–3, 6, 7 above).
- Inquiry messages (WP-2.6 second half) and email notifications (WP-2.7, OD-16) are not built; E2E-08 will need the message exchange once they are.
