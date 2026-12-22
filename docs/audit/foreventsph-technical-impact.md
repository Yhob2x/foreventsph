# foreventsPh: technical impact of the recommended features

| | |
|---|---|
| Date | 2026-12-22 |
| Status | **Proposal for owner review.** No migration, route or component below exists yet unless marked "exists". |
| Rules applied | One Laravel app with Inertia (ADR-0007). Form Requests, Policies, Resources with explicit allowlists, services with transactions and supplier row locks, AuditLogger without personal data (HANDOFF §7). Add schema only in the WP that first uses it (CLAUDE.md rule 8). Migrations are additive only: never `migrate:fresh`, reset or rollback on the real DB. |

## 0. Summary

| Feature | New tables | Changed tables | New endpoints | New infrastructure |
|---|---|---|---|---|
| R-1 quick wins | — | — | — (resource fields only) | — |
| R-2 event albums | — (reuse `portfolio_albums`) | — (columns exist). Optional: one `subscription_features` row `albums.max` (seed) | 5 supplier, 0 public (fields added) | — |
| R-3 dashboard analytics | `supplier_profile_views`, `supplier_daily_stats` | — | 2 public (record), 1 supplier (read) | — |
| R-4 customer inquiry history | — | `supplier_inquiries.customer_user_id` | 1 customer | — |
| R-5 Best of (WP-2.4) | — | `portfolio_items.curated_at`, `curated_by_user_id` | 2 admin; feed param | — |
| R-6 content reports | — (reuse frozen `content_reports`) | — | 1 public, 3 admin | — |
| R-7 discovery consistency | — | — | — | — |
| O-1 shortlists (optional) | `collections`, `collection_items` | — | ~6 customer, 1 public | — |
| O-2 video links (optional) | — (reuse `external_video_url`, `item_type`) | — | 1 supplier | CSP `frame-src` for the allowlisted hosts |
| Admin search insights | `search_logs` | — | 1 admin | — |

No feature needs a new external service, paid API, search engine or extra worker. Storage grows only with photos already counted by plan limits.

## 1. R-1 trust and UX quick wins

- **Resources.** The public supplier resource already returns `years_in_business` and `event_types` (`resources/js/lib/public/discovery.ts:14,21`). Frontend only.
- **`srcset`.** The feed already returns `url` (card) and `large_url`. The profile items (public supplier resource) and `SupplierCard` preview strip need `thumb_url`, `card_url` and `large_url` from `media_assets.variants`. This is an additive field change, and needs no API version bump.
- **Admin thumbnails.** `Admin/SupplierReviewController::show` (`:45-75`) adds the supplier's portfolio thumbnails (any visibility, since admins review hidden items too) to its response.
- **Inquiry dialog.** Move it onto `components/ui/dialog.tsx` (Radix). No API change.
- **Tests.** Feature tests on the two resources (fields present, private fields still absent); Vitest on the dialog (focus trap, Escape).

## 2. R-2 event albums (needs ADR amendment)

### Schema (exists, unused)

**`portfolio_albums`** (`2026_12_19_100022`, `…100024`)

| Column | Notes |
|---|---|
| `id`, `ulid` | |
| `supplier_id` | FK cascade |
| `title` | 150 |
| `description` | |
| `event_type_id` | FK null on delete |
| `location_id` | FK null on delete |
| `event_month` | date |
| `cover_portfolio_item_id` | FK null on delete |
| `visibility` | `AlbumVisibility`: visible, hidden |
| `sort_order` | |
| timestamps, soft deletes | |

Index: `(supplier_id, sort_order)`.

**`portfolio_items.portfolio_album_id`:** FK null on delete, index `(portfolio_album_id, sort_order)`.

**Models:** `PortfolioAlbum`, `PortfolioItem::album()`, `Supplier::portfolioAlbums()`.

### New migration (small, additive)

- Index `portfolio_albums(event_type_id)` for the photo-level event filter.
- The plan feature `albums.max` is a seed row in `subscription_features` and a value in `subscription_limits`, added by `SubscriptionCatalogueSeeder` (seed data, not code). Only add it if the owner picks cap option (b).

### Backend

**Service:** `PortfolioAlbumService`, or extend `PortfolioService`, under the supplier row lock.
- Create, update, delete and reorder albums.
- Assign items to an album. The item must belong to the same supplier; this is enforced in the service and covered by a test.
- Set the cover, which must be an item of that album.
- Albums are soft-deleted, so the DB FK does not fire. The service must set `portfolio_album_id = null` on the album's items in the same transaction.

**Endpoints** under `supplier/businesses/{supplier:ulid}` (SupplierPolicy):

| Method and path | Purpose |
|---|---|
| `GET /albums` | List |
| `POST /albums` | Create |
| `PATCH /albums/{album:ulid}` | Update |
| `DELETE /albums/{album:ulid}` | Delete |
| `PATCH /albums/reorder` | Reorder |

`PATCH /portfolio/{item}` accepts `portfolio_album_id` (ulid).

**Public data**
- `GET /api/v1/suppliers/{slug}` returns `albums[]`: ulid, title, description, event type, town, month, cover URLs and item ids. Visible albums only, and only with at least one publicly visible item.
- Feed items gain `album: {title} | null`.

**Feed event filter** (`PortfolioFeedController`)
- When `event` is set, a photo matches if its album's `event_type_id` matches.
- Photos without an album fall back to today's rule (the supplier serves that event type).
- Documented in `docs/API_DOCUMENTATION.md`.

**Audit:** `portfolio.album.created|updated|deleted`, with ids only.

### Frontend

- `pages/supplier/portfolio.tsx`: album list, create dialog, an "Add to album" select per photo.
- `pages/public/supplier.tsx`: album cards on the Work tab, then loose photos. The viewer gets an album title in its header.

### Risks

- Moderation: WP-1.7 rules on edits after publication apply to album titles too. Decide whether they need re-review (OD-21 already lists "re-review of edits to published profiles").
- Plan downgrade: `hidden_by_plan` hides photos, not albums. An album whose photos are all hidden is not shown publicly; this falls out of the "at least one visible item" rule.

## 3. R-3 supplier dashboard analytics

### New tables

**`supplier_profile_views`:** the raw de-dup table, mirroring `portfolio_views`.

| Column | Type |
|---|---|
| `id` | |
| `supplier_id` | FK cascade |
| `visitor_hash` | char(64) |
| `viewed_on` | date |
| `created_at` | |

- Unique `(supplier_id, visitor_hash)`, index `viewed_on`.
- `visitor_hash` = `sha256(app.key | date | 'u'.user_id or ip|user-agent)`, the same as `PortfolioViewController.php:27-28`. No raw IP is stored (BR-276, §14.2).
- Prunable after 2 days (same as `PortfolioView.php:16-19`).

**`supplier_daily_stats`:** the rollup that the dashboard reads.

| Column | Type |
|---|---|
| `id` | |
| `supplier_id` | FK cascade |
| `stat_date` | date |
| `profile_views` | unsigned int, default 0 |
| `photo_views` | unsigned int, default 0 |
| `contact_clicks` | unsigned int, default 0 |
| timestamps | |

- Unique `(supplier_id, stat_date)`.
- Incremented with an upsert (`INSERT … ON DUPLICATE KEY UPDATE x = x + 1`) only when a de-dup row was inserted.
- Rollups hold no personal data and can be kept 13 months. Retention goes to OD-21.

Saves, appreciations and inquiries are **not** copied into the rollup. They are read live:
- `favorites` count.
- `SUM(portfolio_items.appreciations_count)`.
- `supplier_inquiries` grouped by status, created in the period.

### Changed code

- `PortfolioViewController` also increments `supplier_daily_stats.photo_views` in the same branch where it increments `views_count`.
- `suppliers.views_30d` (exists, unused) stays untouched until the Phase 3 "Most viewed" supplier sort needs it. A nightly job can then fill it from `supplier_daily_stats`.

### Endpoints

| Method and path | Purpose |
|---|---|
| `POST /api/v1/suppliers/{slug}/views` | Record a profile view. Throttle `views`. Skip members and admins, as photo views already do (`PortfolioViewController.php:22`). |
| `POST /api/v1/suppliers/{slug}/contact-clicks` | Record a Messenger or contact open from the profile, card or viewer. New limiter `contact-clicks` (e.g. 60/min). De-dup per visitor per day through a `supplier_contact_clicks` table, or by reusing `supplier_profile_views` with a `kind` column. Recommended: add `kind` (`view`, `contact`) to `supplier_profile_views` and change its unique key to `(supplier_id, kind, visitor_hash)`. That is one table instead of two. |
| `GET /api/v1/supplier/businesses/{supplier:ulid}/stats?days=30` | SupplierPolicy. Returns totals for the period and the previous period. Free = 30 days (`analytics.level = basic`, read through `EntitlementService`). Standard and advanced (daily series, per-photo, referrers) are Phase 4. |

**Bots:** skip requests whose user agent matches a short bot list, and SharePreviewController crawler hits (BR-270 "detectable bots excluded").

### Performance

- One extra insert-ignore per profile view, plus one upsert on a row per supplier per day.
- The dashboard reads at most 60 rollup rows. At Kabankalan volume this needs no cache.

### Phase 4 hook (not now)

BR-251 needs featured-slot views tagged with their source. Add a `source` column, or separate `featured_*` counters, in WP-4.4, not before (rule 8).

## 4. R-4 customer inquiry history (WP-2.6)

### Migration

- `supplier_inquiries.customer_user_id`: nullable FK `users`, null on delete.
- Index `(customer_user_id, created_at)`.
- The original migration (`2026_12_19_100025`, line 12) already plans this column.

### Backend

**Storing the customer**
- `SupplierInquiryController::store` sets `customer_user_id` when the session user is a customer. The route is public, so read the user with `auth('sanctum')->user()`.
- Guests keep today's flow.

**`GET /api/v1/me/inquiries`** (auth, active, paginated)

Allowlisted fields:

| Field | Notes |
|---|---|
| inquiry ulid | |
| supplier | name, slug, logo |
| event type | |
| event date | |
| `created_at` | |
| status | Mapped `new → sent`, `viewed → seen`, `responded → replied`, `closed → closed` |

- Never returns `ip_hash`, `spam_score` or the supplier's outcome.
- Spam-flagged inquiries are shown to the customer as "sent", so the spam heuristic is not revealed.

**Policy:** a customer sees only rows where `customer_user_id = auth id`.

**Account export and delete** (`AccountController`)
- The export includes the customer's inquiries.
- On delete, `account:purge-deleted` sets `customer_user_id` to null and anonymizes per BR-291.
- **Q-05 (open):** what happens to inquiries already shared with suppliers. This needs the owner's and OD-11's answer before release.

**Form prefill:** the inquiry dialog reads name and mobile from `/me` (`user_profiles.mobile_number`, in use since WP-2.1).

## 5. R-5 Best of foreventsPh (WP-2.4)

### Migration

- `portfolio_items.curated_at` (nullable timestamp, indexed).
- `portfolio_items.curated_by_user_id` (nullable FK users, null on delete).

Columns are smaller than a picks table. Admins pin and unpin, and the newest pick shows first.

### Backend

| Method and path | Permission | Notes |
|---|---|---|
| `POST /api/v1/admin/portfolio/{item:ulid}/curate` | `can:suppliers.moderate`, `admin.2fa` | Audited |
| `DELETE /api/v1/admin/portfolio/{item:ulid}/curate` | same | Audited |
| `GET /api/v1/portfolio?curated=1` | public | Only items that are `publiclyVisible`. A pick on a supplier that later becomes ineligible disappears automatically. |

### Frontend

A labeled "Best of foreventsPh" row on Home above the grid. It is never called "Featured", because that word is reserved for paid placement (BR-251, BR-253).

## 6. R-6 content reports

### Schema

**`content_reports`** (exists, frozen)

| Column | Notes |
|---|---|
| `target_type` | `ContentReportTarget`: supplier, portfolio_item |
| `supplier_id`, `portfolio_item_id` | |
| `reporter_user_id`, `reporter_email` | |
| `reason` | `ContentReportReason` |
| `details` | |
| `status` | `ContentReportStatus` |
| `resolved_by_user_id`, `resolved_at`, `resolution_note` | |
| `reporter_ip_hash` | |

No migration is needed.

### Backend

**`POST /api/v1/reports`** (public)
- Guests may report, with an optional email. Signed-in users are recorded by id.
- New limiter `reports`, e.g. 5/hour per IP.
- Stores an HMAC IP hash, like inquiries.

**Admin endpoints** (`can:suppliers.moderate`, `admin.2fa`)

| Method and path | Effect |
|---|---|
| `GET /api/v1/admin/reports` | List |
| `POST /api/v1/admin/reports/{report:ulid}/dismiss` | Dismiss |
| `POST /api/v1/admin/reports/{report:ulid}/action` | Act on the report |

**Action** reuses existing transitions:
- A photo gets `moderation_status = removed` (the `ModerationStatus` enum exists, and `publiclyVisible` already requires `approved`).
- A supplier is handled through `SupplierReviewController::suspend` logic.
- Every decision is audited.

**Privacy:** the reporter's email is visible to admins only, never to the supplier.

### Frontend

- A Report link in the photo viewer rail and the profile About tab, opening a small Radix dialog.
- An admin page "Reports" in `layouts/admin-layout.tsx`.

## 7. R-7 discovery consistency

Frontend only.
- Category and location pages reuse Home's toolbar and `FilterSidebar`, with the slug preset.
- The Work tab calls the existing `GET /portfolio?category=` or `?location=` (`PortfolioFeedController` already accepts both through `matchingDiscovery`).
- Delete `discovery-filters.tsx` after its last import goes.

## 8. Optional items (only if approved later)

### O-1 shortlists

**Tables**
- `collections`: `id`, `ulid`, `user_id` FK cascade, `name` 80, `share_token` char(40) nullable unique, timestamps.
- `collection_items`: `id`, `collection_id` FK cascade, `supplier_id` nullable FK cascade, `portfolio_item_id` nullable FK cascade, `created_at`. Unique `(collection_id, supplier_id, portfolio_item_id)`, and a check that exactly one of the two ids is set.

**Keep `favorites`** as the single "Saved" list. Shortlists are an extra grouping, so existing data and endpoints do not change.

**Public share:** `GET /api/v1/shared/collections/{token}` returns public supplier and photo cards only, and only for eligible suppliers. It never returns notes or the owner's name. The token can be revoked.

### O-2 video links

- Reuse `item_type = video_link` and `external_video_url`.
- Validation is an allowlist (YouTube, Vimeo, Facebook; BR-068), with the URL normalized to an embed id.
- UI_UX §19 forbids hotlinking third-party images. A thumbnail must either be fetched once by the queue and stored as a `media_assets` variant (an external call, so it needs owner approval), or shown as a branded placeholder tile.
- Embed with `youtube-nocookie.com`, and add the allowlisted hosts to CSP `frame-src`.
- Decide whether a video counts toward `portfolio.max_photos`.

### Admin search insights

**`search_logs` table**

| Column | Type |
|---|---|
| `id` | |
| `term` | varchar(100), nullable, lowercased, trimmed |
| `category_id` | nullable |
| `location_id` | nullable |
| `event_type_id` | nullable |
| `view` | `work` or `suppliers` |
| `result_count` | |
| `searched_on` | date |
| `created_at` | |

- No user id, no IP.
- Prunable after 90 days (BR-276). Admin reports read the aggregates.
- It is written by `SupplierDiscoveryController::index` and `PortfolioFeedController` only on the first page of a search, not on scroll pages.

## 9. Permissions and access control

| Action | Who | Mechanism |
|---|---|---|
| Manage own albums, read own stats | Supplier members | `role:supplier` + `SupplierPolicy` on `{supplier:ulid}` (non-members get 404, as today) |
| Record a profile view or contact click | Anyone | Throttled public routes; members and admins are skipped |
| Read own inquiry history | The customer | Policy on `customer_user_id` |
| Report content | Anyone | Throttled public route |
| Curate Best of, resolve reports | Admin, super admin | `admin.2fa` + `can:suppliers.moderate` (existing permission) |
| Read a shared shortlist | Anyone with the token | Unguessable token, public card fields only |

## 10. Notifications

- None of R-1 to R-7 needs email or push.
- WP-2.7 (inquiry notifications) stays blocked on OD-16 (mail provider, KI-013).
- The existing `notifications` table (Laravel shape) is the place for in-app notifications when WP-2.7 starts. Do not extend it earlier.

## 11. Performance and storage

- **Albums, Best of, reports, shortlists:** no new files.
- **Video links:** no files, unless thumbnails are stored.
- **Analytics:** two small tables. The raw table is pruned after 2 days; rollups hold 1 row per supplier per day.
- **Feed query:** the event filter adds one join to `portfolio_albums`. Keep it behind the existing cursor pagination and add the `event_type_id` index.
- **Counter rows:** `portfolio_items` and `supplier_daily_stats` take single-row increments. Fine at current volume. Revisit with queued increments only if lock waits appear in the slow log.

## 12. Tests required per feature

- PHPUnit feature tests for every new endpoint: authorization (non-member 404, guest 401 where private), validation, allowlisted resource fields (no leakage of `ip_hash`, email or spam data), audit entries, and limiter behaviour.
- Analytics: de-dup per visitor per day, members not counted, bots skipped.
- Albums: a cross-supplier item cannot be assigned, soft delete detaches items, and the public view hides empty or hidden albums.
- Vitest for new components; Playwright additions in `tests/e2e/phase1.pw.ts`.
