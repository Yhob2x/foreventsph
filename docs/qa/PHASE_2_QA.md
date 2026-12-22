# Phase 2 QA record (WP-2.9, partial)

| | |
|---|---|
| Status | **In progress.** Leakage tests and the WP-2.2 deferred fixes are done (2026-12-23). E2E-07 and E2E-08 wait for WP-2.5 and WP-2.7. Not done yet: the exit gate and the privacy sign-off by OD-11 legal review |
| Branch | `wp-2.9-phase2-qa`, merged into `main` |
| Scope rule | Work package WP-2.11 (content reports) and WP-2.12 (category details) were in progress on another branch at the same time. They are not covered here, and none of their files were changed |

## 1. What was done

### 1.1 Leakage tests (TESTING_STRATEGY §6.1 item 5, NFR-07)

`tests/Feature/Api/Phase2LeakageApiTest.php`. One published supplier holds every kind of Phase 2 private data, all created through the real endpoints:

- a customer's save (favorite);
- an appreciation;
- an admin's "Best of" pick;
- an album;
- a signed-in customer's inquiry with name, email, mobile number and message;
- a profile view and a photo view.

The test then checks two things.

1. Every public API endpoint is read as a guest and as another customer. The endpoints are: suppliers list, supplier detail, the feed (also `curated=1` and `exclude_supplier`), category and location listings, and taxonomy. No private value may appear in any response. No private key may appear at any depth, for example `email`, `user_id`, `customer_user_id`, `curated_by_user_id`, `contact_*`, `supplier_id`, `deleted_at` or `ip_hash`. One exception: `contact.email`, the business's own public email, which is shown by design.
2. The public pages `/`, `/suppliers/{slug}`, `/categories/photography`, `/locations/kabankalan-city` and `/about` contain none of the private values. Another customer's Saved list, Inquiries list and data export show none of the first customer's data.

A mutation check showed the test can fail. When the owner's private email was set as the business's public email, the guest test and the other-customer test both failed.

### 1.2 Favorites fixes deferred from the WP-2.2 review

| Defect | Fix | Test |
|---|---|---|
| Two Save taps at once could return a 500 (unique key) | `insertOrIgnore` replaces `syncWithoutDetaching` | `FavoritesApiTest::test_save_and_remove_are_idempotent` |
| A deleted supplier disappeared from Saved without notice, and its row could not be removed | Saved lists it as "No longer available" (slug only). `DELETE /me/favorites/{slug}` binds deleted suppliers. The data export includes it | `FavoritesApiTest::test_deleted_supplier_stays_listed_without_details_and_can_be_removed` |
| Save then quick Unsave made the button flicker back to "Saved" | The list refetches only after the last overlapping save/unsave settles (`mutationKey` + `isMutating`) | `favorites.test.tsx` "does not refetch or flicker while a save and an unsave overlap" |

Not changed, with the reason:

- **Save button reads "Saved" and is also pressed.** Screen readers hear the state twice. This is the house pattern: Appreciate does the same, and E2E-06 asserts it. Changing it means changing both buttons and the E2E file together. Decide this in one place later.
- **`/me/favorites` has no paging.** The Save button needs the whole list to show its state. In a Negros-only market a user saves tens of suppliers, not thousands. The route is throttled at 60/min. Revisit if a list ever passes 200.

## 2. Phase 2 privacy review (code as of 2026-12-23)

| Data | Where | Who sees it | Export | Deletion (`account:purge-deleted`, 30 days after the request) |
|---|---|---|---|---|
| Name, email, Google id | `users` | The user | Name and email yes; the Google id is not exported | Anonymized; the Google id is cleared |
| Mobile number | `user_profiles` | The user; prefilled into their own inquiry form | Yes | Deleted |
| Followed topics | `user_category_interests` | The user | Yes | Deleted |
| Saved suppliers | `favorites` | The user; the public sees only a total per supplier | Yes | Deleted |
| Appreciations | `portfolio_appreciations` | The user (own `appreciated` flag); the public sees only a total per photo | Yes | Deleted, and the photo's count is lowered |
| Photo, profile and Messenger-open views | `portfolio_views`, `supplier_profile_views` | Nobody. Only a keyed daily SHA-256 hash is stored (`VisitorCounter`), with no IP or user agent | No (not linkable to the user) | Rows pruned after 2 days by `model:prune`; daily totals kept 13 months (AUD-4) |
| Inquiry contact and event details | `supplier_inquiries` | The supplier, by the consent captured at submission; the customer in `/account/inquiries` | Yes | The account link is cleared; the supplier keeps the inquiry (Q-05) |
| Who made a "Best of" pick | `portfolio_items.curated_by_user_id` | Admins only | — | — |
| Audit rows | `audit_logs` | Admins | — | IP stored only as an HMAC (`IDENTIFIER_HASH_KEY`, empty locally, KI-010) |

### Findings for the owner and the OD-11 legal review

1. **No inquiry retention job exists.** BR-291 proposes "event details: 12 months after the event date, then anonymized". `supplier_inquiries.anonymized_at` exists, but no code sets it. Inquiry contact and event details stay until someone deletes them. Retention jobs need owner and legal approval (privacy-and-retention §4), so nothing was built.
2. **Q-05 and BR-291 disagree.** BR-291 keeps customer name, email and mobile number for "account lifetime + 30 days after a deletion request". Q-05 lets the supplier keep the inquiry, including those contact details, after the account is purged. The owner decided Q-05 on 2026-12-22, and the OD-11 legal review must confirm it.
3. **`docs/privacy-and-retention.md` §4 is out of date.** It says "Nothing personal is collected yet" and "no retention jobs exist". Since then, account purge, evidence purge and view pruning exist. The doc is a draft owned by the OD-11 review, so it was left as is.
4. **Public business email.** `contact.email` in public supplier responses is `suppliers.public_email`, which the supplier enters for the public. It is never the owner's sign-in email (checked by the leakage test).

## 3. Verification (2026-12-23, worktree `foreventsph-qa`)

| Command | Result |
|---|---|
| `php artisan test` | 264 passed |
| `vendor/bin/pint --test` | passed |
| `npm run lint` / `npm run typecheck` | clean / passed |
| `npx vitest run` | 209 passed (32 files) |
| `npm run build` then `npm run test:e2e` | 50 passed |

Not done: no browser screenshot pass (no UI layout changed) and no real-data run.

## 4. Remaining WP-2.9 work

- E2E-07 (event requests) after WP-2.5, which needs Q-03.
- E2E-08 (inquiry messages and notifications) after WP-2.7, which needs OD-16. Inquiry messages are not built.
- Leakage checks for WP-2.11 reports and WP-2.12 category details, once they are on `main`.
- Privacy sign-off with the OD-11 legal review (findings above).
