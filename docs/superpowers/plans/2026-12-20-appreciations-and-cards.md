# WP-2.3 Appreciations, View Counts and Behance-style Cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Signed-in visitors appreciate photos, photo opens are counted once per visitor per day, and the Work and Supplier cards show those real counts in Behance's card layout.

**Architecture:** Two uniqueness tables (`portfolio_appreciations`, `portfolio_views`) plus counter columns on `portfolio_items`, moved only when a unique row is really inserted or deleted, in one transaction. The feed and public supplier payloads expose the counters; the React cards and the photo viewer read them. No ordering reads a counter.

**Tech Stack:** Laravel 13 + MySQL 8 (tests on the project's test DB), React + TypeScript + TanStack Query + Zod + Tailwind, Dafyn icons (`ThumbsUpIcon`, `EyeIcon`), Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-appreciations-and-cards-design.md`

## Global Constraints

- Real counts only; never seed or invent counts outside automated test fixtures.
- Counts never change ordering of the feed, supplier search or More Like This.
- No raw IP or user agent stored; `visitor_hash = sha256(app.key | Y-m-d | user id or IP+UA)`.
- Suppliers never see who appreciated or viewed; no per-person list endpoint.
- Brand spelling **foreventsPh**; Dafyn icons only; design tokens only; 44 px touch targets.
- Vitest runs from PowerShell, not Git Bash. Never `migrate:fresh`/reset the local DB; `php artisan migrate` only.
- Another session works in this folder: commit by path only, never stash its files.
- Commit subjects start `WP-2.3:` and end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A photo that becomes hidden, unapproved or whose supplier is unpublished after it was appreciated: counts stay, but appreciate/view on it returns 404 (Task 1, Task 2 tests).
2. Double click / two tabs appreciating at once: counter moves once (unique insert + `insertOrIgnore` result; Task 1 test calls PUT twice).
3. Un-appreciate when nothing was appreciated: counter never goes below 0 (Task 1 test).
4. Guest viewer opening next/previous quickly: one POST per photo per page session, not per render (Task 5 test).
5. Supplier with fewer than 4 public photos or no logo: strip shows muted slots, logo falls back to the initial (Task 6 test).

---

### Task 1: Appreciations API

**Files:**
- Create: `foreventsph-api/database/migrations/2026_12_22_100000_create_portfolio_appreciations_table.php` (also adds `appreciations_count`, `views_count` unsigned int default 0 to `portfolio_items`)
- Create: `foreventsph-api/app/Http/Controllers/Api/PortfolioAppreciationController.php`
- Modify: `foreventsph-api/app/Models/PortfolioItem.php` (add `scopePubliclyVisible(Builder)`: visible, approved, media ready+public, supplier `publiclyEligible()`; casts for the two counters)
- Modify: `foreventsph-api/app/Http/Controllers/Api/Public/PortfolioFeedController.php` (use `publiclyVisible()` for the first three conditions; behaviour unchanged)
- Modify: `foreventsph-api/routes/api.php` (inside the signed-in group next to favorites), `foreventsph-api/app/Providers/AppServiceProvider.php` (limiter `appreciations` 60/min per user)
- Test: `foreventsph-api/tests/Feature/Api/PortfolioAppreciationsApiTest.php`

**Interfaces:**
- Produces: `PUT|DELETE /api/v1/me/appreciations/{item:ulid}` → 204; route names `me.appreciations.update|destroy`; `PortfolioItem::scopePubliclyVisible`; columns `portfolio_items.appreciations_count`, `views_count`.

- [ ] **Step 1: Write failing tests** — `test_signed_in_user_appreciates_once_and_takes_it_back` (PUT twice → `appreciations_count` 1, one row; DELETE twice → 0, no negative), `test_guest_gets_401`, `test_hidden_or_unpublished_photo_returns_404` (visibility `hidden`; supplier unpublished), `test_member_of_supplier_gets_422_own_business` (error code `OWN_BUSINESS`), `test_feed_order_ignores_appreciations` (older photo with 5 appreciations still after newer photo in `GET /portfolio`).
- [ ] **Step 2: Run** `php artisan test --filter=PortfolioAppreciationsApiTest` — Expected: FAIL (route not defined).
- [ ] **Step 3: Implement** migration, scope, controller (`DB::transaction`: `insertOrIgnore` → if 1, `increment`; delete → if 1, `decrement` where `appreciations_count > 0`), routes, limiter. `php artisan migrate` (no reset).
- [ ] **Step 4: Run** the filter, then `php artisan test` and `vendor/bin/pint --test` — Expected: all pass.
- [ ] **Step 5: Commit** `WP-2.3: appreciate a portfolio photo` (by path).

### Task 2: View counting API

**Files:**
- Create: `foreventsph-api/database/migrations/2026_12_22_100001_create_portfolio_views_table.php`
- Create: `foreventsph-api/app/Models/PortfolioView.php` (`Prunable`: `viewed_on < today - 2 days`; `$timestamps` off except `created_at`)
- Create: `foreventsph-api/app/Http/Controllers/Api/Public/PortfolioViewController.php`
- Modify: `foreventsph-api/routes/api.php` (public group, next to `/portfolio`), `AppServiceProvider` (limiter `views` 120/min by user id or IP), `foreventsph-api/routes/console.php` (`Schedule::command('model:prune')->daily()`)
- Test: `foreventsph-api/tests/Feature/Api/PortfolioViewsApiTest.php`

**Interfaces:**
- Consumes: `PortfolioItem::scopePubliclyVisible`, `views_count` (Task 1).
- Produces: `POST /api/v1/portfolio/{item:ulid}/views` → 204, name `portfolio.views.store`.

- [ ] **Step 1: Write failing tests** — `test_guest_view_counts_once_per_day` (two POSTs same IP+UA → `views_count` 1; `travel(1)->day()` → 2), `test_different_visitors_count_separately` (two user agents → 2), `test_signed_in_user_counts_once_across_ips`, `test_supplier_member_view_is_not_counted` (204, count 0), `test_hidden_photo_returns_404`, `test_no_ip_stored` (assert `portfolio_views` has no column containing the IP string: row's `visitor_hash` ≠ IP and is 64 hex chars), `test_old_rows_are_pruned` (`model:prune` removes a row with `viewed_on` 3 days ago, keeps today's).
- [ ] **Step 2: Run** `php artisan test --filter=PortfolioViewsApiTest` — Expected: FAIL.
- [ ] **Step 3: Implement** hash `hash('sha256', config('app.key').'|'.$today.'|'.($user ? 'u'.$user->id : $ip.'|'.$ua))`; `insertOrIgnore` → increment in one transaction.
- [ ] **Step 4: Run** filter, full `php artisan test`, pint — Expected: pass.
- [ ] **Step 5: Commit** `WP-2.3: count photo views once per visitor per day`.

### Task 3: Counts in feed and supplier payloads

**Files:**
- Modify: `PortfolioFeedController.php` (item adds `appreciations`, `views`, `appreciated`, `supplier.logo_url`; load `supplier.logo`; `appreciated` via one `whereIn` query for `auth('sanctum')->user()`)
- Modify: `foreventsph-api/app/Models/Supplier.php` `scopeWithPublicCard` (add `withCount('favorites as saves_count')`, `withSum` of `appreciations_count` and `views_count` over public photos, eager `previewPhotos`: newest 4 public items with `mediaAsset`, using Laravel's limited eager loading)
- Modify: `PublicSupplierResource.php` (add `appreciations`, `saves`, `views` ints, `preview_photos: [{ url }]` from the `card` variant)
- Test: `PortfolioFeedApiTest.php`, `PublicSupplierDiscoveryApiTest.php`

**Interfaces:**
- Produces feed item: `{ ..., appreciations: int, views: int, appreciated: bool, supplier: { slug, name, logo_url: string|null, category } }`.
- Produces supplier: `{ ..., appreciations: int, saves: int, views: int, preview_photos: { url: string }[] }` on list, by-category, by-location and detail.

- [ ] **Step 1: Write failing tests** — feed: `test_items_carry_counts_logo_and_appreciated_flag` (signed-in appreciator sees `true`, guest `false`); suppliers: `test_cards_carry_real_totals_and_four_preview_photos` (6 public photos + 1 hidden photo with counts: totals ignore hidden; `preview_photos` length 4, newest first), `test_supplier_order_ignores_counts` (relevance order unchanged when the lower supplier has large counts), `test_list_query_count_is_bounded` (`DB::enableQueryLog`; 12 suppliers → query count same as for 2).
- [ ] **Step 2: Run** both filters — Expected: FAIL (missing keys).
- [ ] **Step 3: Implement** as listed.
- [ ] **Step 4: Run** full `php artisan test`, pint — Expected: pass.
- [ ] **Step 5: Commit** `WP-2.3: counts on feed photos and supplier cards`.

### Task 4: Work card

**Files:**
- Modify: `foreventsph-frontend/src/lib/public/feed.ts` (schema: `appreciations`, `views` `z.number().int().nonnegative().default(0)`, `appreciated` `z.boolean().default(false)`, `supplier.logo_url` `z.string().url().nullable().default(null)`)
- Create: `foreventsph-frontend/src/lib/format/count.ts` — `compactCount(n: number): string` (`Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 })`: 403 → "403", 1250 → "1.3K")
- Modify: `foreventsph-frontend/src/components/public/feed-card.tsx` (grid variant per spec)
- Test: `tests/frontend/behavior/feed-card.test.tsx` (create if absent), `tests/frontend/unit/count.test.ts`

**Interfaces:**
- Produces: `FeedItem` fields above; `compactCount`.

- [ ] **Step 1: Write failing tests** — `compactCount(403)==='403'`, `compactCount(1250)==='1.3K'`; card: caption text inside the photo box; logo `img` with the item's `logo_url` (initial when null); `getByLabelText('73 appreciations')`, `getByLabelText('403 views')`; with both 0 neither label exists.
- [ ] **Step 2: Run** `npx vitest run tests/frontend/unit/count.test.ts tests/frontend/behavior/feed-card.test.tsx` (PowerShell) — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, `npm run lint`, `npm run typecheck` — Expected: pass.
- [ ] **Step 5: Commit** `WP-2.3: Behance-style work card with counts`.

### Task 5: Appreciate and views in the photo viewer

**Files:**
- Create: `foreventsph-frontend/src/lib/public/appreciations.ts` — `setAppreciated(itemId: string, on: boolean): Promise<void>` (PUT/DELETE through `@/lib/api`), `recordView(itemId: string): Promise<void>` (POST, errors ignored)
- Modify: `foreventsph-frontend/src/components/public/photo-viewer.tsx` (rail button first after Profile: "Appreciate" / count label, `aria-pressed`, `ThumbsUpIcon` line/solid; guest → `/sign-in?redirect=` current URL; optimistic update of the `public-feed` cache entry, rollback on error; `useEffect` on photo id calling `recordView` once per id using a module-level `Set<string>`)
- Test: `tests/frontend/behavior/photo-viewer.test.tsx`

**Interfaces:**
- Consumes: feed item `appreciated`, `appreciations` (Task 4); endpoints (Tasks 1–2).

- [ ] **Step 1: Write failing tests** — `appreciates a photo and takes it back` (signed in: click → `setAppreciated(id,true)`, `aria-pressed=true`, label count +1; click again → false); `sends guests to sign in to appreciate`; `rolls back when appreciating fails`; `records one view per photo` (open, next, previous → `recordView` called once per distinct id).
- [ ] **Step 2: Run** the file — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, lint, typecheck — Expected: pass.
- [ ] **Step 5: Commit** `WP-2.3: appreciate and view counting in the photo viewer`.

### Task 6: Supplier card

**Files:**
- Modify: `foreventsph-frontend/src/lib/public/discovery.ts` (supplier schema: `appreciations`, `saves`, `views` default 0, `preview_photos: z.array(z.object({ url: z.string() })).default([])`)
- Modify: `foreventsph-frontend/src/components/public/supplier-card.tsx` (layout per spec; `SupplierInquiryDialog` opened from "Message {name}"; button `type="button"` outside the profile `Link`)
- Modify: `foreventsph-frontend/src/components/public/supplier-results.tsx` grid if spacing needs it
- Test: `tests/frontend/behavior/supplier-card.test.tsx` (create)

**Interfaces:**
- Consumes: supplier fields from Task 3.

- [ ] **Step 1: Write failing tests** — four strip images from `preview_photos`; with 2 photos, 2 images + 2 muted slots; logo `img` or initial; "Verified" badge only when verified; stats `395.6K Appreciations` style text only for non-zero stats; `Message Bloom Studio` button opens dialog named "Message Bloom Studio" and does not navigate; no price line.
- [ ] **Step 2: Run** the file — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm test`, lint, typecheck — Expected: pass (fix existing tests that asserted the old price line or cover image).
- [ ] **Step 5: Commit** `WP-2.3: Behance-style supplier card`.

### Task 7: E2E, docs, full checks

**Files:**
- Modify: `foreventsph-frontend/tests/e2e/support/mock-api.ts` (feed and supplier counts; PUT/DELETE appreciations, POST views → 204), `tests/e2e/phase1.pw.ts` (E2E-06 also appreciates the photo)
- Modify: `progress/HANDOFF.md`, `docs/CHANGELOG.md`, `docs/API_DOCUMENTATION.md`, `docs/DEVELOPMENT_ROADMAP.md` (WP-2.3 row), `docs/UI_UX_GUIDELINES.md` (card lines), `docs/DATABASE_DESIGN.md` (two tables, Phase 2)

- [ ] **Step 1: Update** E2E mocks and E2E-06; run `npx playwright test` — Expected: all pass.
- [ ] **Step 2: Run** `npm run build` — Expected: success.
- [ ] **Step 3: Update docs** (note: `model:prune` runs only once hosting has a scheduler).
- [ ] **Step 4: Commit** `WP-2.3: E2E and docs`.

## Final checks

- API: `php artisan test`, `vendor/bin/pint --test` — all pass.
- Frontend (PowerShell): `npm test`, `npm run lint`, `npm run typecheck`, `npm run build`, `npx playwright test` — all pass.
- Screenshot Home (Work and Suppliers tabs) at 1440 and 360 px with the mock API.
