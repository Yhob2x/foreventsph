# WP-2.2 Favorites and More Like This Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Signed-in users save published suppliers (profile sidebar, photo viewer, supplier cards) and see them at `/account/saved`; the profile photo viewer gets a More Like This panel.

**Architecture:** A `favorites` pivot (user ↔ supplier) behind three `/me/favorites` endpoints, plus one `exclude_supplier` filter on the existing `GET /portfolio` feed. The SPA keeps the saved set in one TanStack Query and renders a shared `SaveButton`.

**Tech Stack:** Laravel 12 / PHP 8.4 / MariaDB (local) · React + TypeScript + Vite, TanStack Query, Zod, Dafyn icons, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-wp-2-2-favorites-design.md`

## Global Constraints

- Brand spelling **foreventsPh** in every user-facing string.
- Slugs only in public URLs and JSON; never numeric ids (MeResource rule).
- Saves never change organic ranking; no save counts anywhere; suppliers are never told who saved them.
- Unavailable (not `publiclyEligible`) saved suppliers expose only `slug`, `saved_at`, `available: false`.
- Laravel: thin controllers, validation in the request/route, `{supplier:slug}` binding on public-facing routes.
- React: HTTP through `@/lib/api`, Zod parsing, TanStack Query; icons from `dafyn` only; tap targets ≥ 44 px.
- Tests use synthetic fixtures only. Never `migrate:fresh`/rollback the local DB; `php artisan migrate` only.
- Commit subjects start with `WP-2.2:`; end messages with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## Review Focus

1. A guest taps Save, signs in for the first time and goes through onboarding: they must still land back on the profile and the supplier must be saved exactly once (Task 4 test `saves after sign-in when save=1`).
2. A saved supplier is unpublished: `/account/saved` shows the "No longer available" tile with no name/photo, and Remove works (Task 1 `test_unavailable_rows_show_no_details`, Task 5 test).
3. A supplier owner viewing their own profile: no Save button, and the API refuses with 422 (Task 1 `test_cannot_save_own_business`, Task 4 test).
4. Double taps / repeated PUT or DELETE: no duplicate rows, no error (Task 1 `test_save_and_remove_are_idempotent`).
5. More Like This for a supplier with no active category or no other suppliers: panel shows "No similar work yet." and never the current supplier's photos (Task 2 `test_feed_excludes_a_supplier`, Task 6 test).

---

### Task 1: Favorites API

**Files:**
- Create: `foreventsph-api/database/migrations/2026_12_21_100000_create_favorites_table.php`
- Create: `foreventsph-api/app/Http/Controllers/Api/FavoriteController.php`
- Modify: `foreventsph-api/app/Models/User.php`, `foreventsph-api/app/Models/Supplier.php`, `foreventsph-api/app/Http/Controllers/Api/Public/SupplierDiscoveryController.php`, `foreventsph-api/app/Http/Controllers/Api/AccountController.php`, `foreventsph-api/app/Console/Commands/PurgeDeletedAccounts.php`, `foreventsph-api/app/Providers/AppServiceProvider.php`, `foreventsph-api/routes/api.php`
- Test: `foreventsph-api/tests/Feature/Api/FavoritesApiTest.php`, extend `tests/Feature/Api/CustomerAccountApiTest.php`

**Interfaces:**
- Produces: `GET /api/v1/me/favorites` → `{ data: Array<{ slug, saved_at, available: true, supplier: PublicSupplierResource } | { slug, saved_at, available: false }> }`, newest `saved_at` first. `PUT /api/v1/me/favorites/{slug}` → 204. `DELETE /api/v1/me/favorites/{slug}` → 204. Error 422 code `OWN_BUSINESS`, message "You cannot save your own business."
- Produces: `User::favoriteSuppliers(): BelongsToMany` (table `favorites`, `withTimestamps()`); `Supplier::scopeWithPublicCard(Builder $query): void` (the `with([...])` + `withCount(public_portfolio_count)` block now inline in `SupplierDiscoveryController::results()`).

- [ ] **Step 1: Write the failing tests** in `FavoritesApiTest` (reuse the `supplier()` fixture pattern from `PortfolioFeedApiTest`; customers via the factory used in `CustomerAccountApiTest`):
  - `test_guest_gets_401` — GET/PUT/DELETE unauthenticated → 401.
  - `test_customer_saves_lists_and_removes` — PUT 204; GET has one row `available: true`, `supplier.slug` and `supplier.name` set, no `id` key holding an integer; DELETE 204; GET empty.
  - `test_save_and_remove_are_idempotent` — PUT twice → one `favorites` row; DELETE twice → both 204.
  - `test_cannot_save_unpublished_supplier` — PUT on a non-published supplier → 404.
  - `test_cannot_save_own_business` — member of the supplier (via `supplier_users`) → 422 `OWN_BUSINESS`.
  - `test_unavailable_rows_show_no_details` — save, then set status to non-published; GET row equals exactly `['slug','saved_at','available']` keys with `available === false`; DELETE still 204.
  - `test_list_is_newest_first_and_isolated` — two users; each sees only their own rows; order by save time desc.
  - In `CustomerAccountApiTest`: export JSON has `data.favorites[0]` with `name`, `slug`, `saved_at`; purge test asserts `favorites` rows for the purged user are gone.
- [ ] **Step 2: Run** `php artisan test --filter="FavoritesApiTest|CustomerAccountApiTest"` — Expected: FAIL (route not defined / missing keys).
- [ ] **Step 3: Implement.**
  - Migration: `id`, `user_id` FK cascadeOnDelete, `supplier_id` FK cascadeOnDelete, timestamps, `unique(['user_id','supplier_id'])`, `index(['user_id','created_at'])`.
  - `Supplier::scopeWithPublicCard` holds the eager loads; `SupplierDiscoveryController::results()` calls `->withPublicCard()` (no behaviour change; `PublicSupplierDiscoveryApiTest` guards it).
  - `FavoriteController@index|update|destroy`. `update`: `abort_unless(Supplier::publiclyEligible()->whereKey($supplier->id)->exists(), 404)`; own business → `ApiException(422, 'OWN_BUSINESS', …)`; `syncWithoutDetaching`. `destroy`: `detach`. `index`: favorites ordered by pivot `created_at` desc; load eligible ids with `withPublicCard()` in one query and map rows.
  - Routes inside the existing auth `/me` group: `Route::get('/me/favorites', …)`, `Route::put('/me/favorites/{supplier:slug}', …)->middleware('throttle:favorites')`, same for delete.
  - `RateLimiter::for('favorites', fn (Request $r) => Limit::perMinute(60)->by($r->user()?->id ?: $r->ip()))`.
  - Export adds `'favorites' => [{ name, slug, saved_at }]`; purge adds `$user->favoriteSuppliers()->detach();` next to `interests()->detach()`.
- [ ] **Step 4: Run** `php artisan migrate` then `php artisan test` — Expected: all pass (165 + new). `vendor/bin/pint --test` — Expected: pass.
- [ ] **Step 5: Commit** `WP-2.2: favorites API (save, list, remove, export, purge)`.

### Task 2: More Like This feed filter

**Files:**
- Modify: `foreventsph-api/app/Http/Controllers/Api/Public/PortfolioFeedController.php`
- Test: `foreventsph-api/tests/Feature/Api/PortfolioFeedApiTest.php`

**Interfaces:**
- Produces: `GET /api/v1/portfolio?category={slug}&exclude_supplier={slug}` — same response shape, without the excluded supplier's photos.

- [ ] **Step 1: Write the failing test** `test_feed_excludes_a_supplier`: two photography suppliers A and B with one photo each; `GET /api/v1/portfolio?category=photography&exclude_supplier={A.slug}` → `data` slugs equal `[B.slug]`. Unknown slug → still 200 with both.
- [ ] **Step 2: Run** `php artisan test --filter=test_feed_excludes_a_supplier` — Expected: FAIL (2 items).
- [ ] **Step 3: Implement:** validate `'exclude_supplier' => ['sometimes','string','max:160']`; inside the `whereHas('supplier')` closure add `->where('slug', '!=', $filters['exclude_supplier'])` when present.
- [ ] **Step 4: Run** `php artisan test --filter=PortfolioFeedApiTest` — Expected: PASS.
- [ ] **Step 5: Commit** `WP-2.2: exclude_supplier filter on the portfolio feed`; add the param and the three `/me/favorites` rows' status to `docs/API_DOCUMENTATION.md` in the same commit.

### Task 3: SPA favorites client and SaveButton

**Files:**
- Create: `foreventsph-frontend/src/lib/public/favorites.ts`, `foreventsph-frontend/src/hooks/use-favorites.ts`, `foreventsph-frontend/src/components/public/save-button.tsx`
- Test: `foreventsph-frontend/tests/frontend/behavior/favorites.test.tsx`

**Interfaces:**
- Consumes: Task 1 endpoints; `useMe()`; `supplierSchema` from `@/lib/public/discovery`.
- Produces:
  - `favoritesKey = ['me','favorites'] as const`
  - `listFavorites(): Promise<Favorite[]>`, `saveFavorite(slug: string): Promise<void>`, `removeFavorite(slug: string): Promise<void>`; `type Favorite = { slug: string; saved_at: string } & ({ available: true; supplier: PublicSupplier } | { available: false })`
  - `useFavorites(): { favorites: Favorite[]; isSaved(slug: string): boolean; toggle(slug: string): void; isPending: boolean }` — query enabled only when `useMe().data` is a user; `toggle` updates the cache optimistically and rolls back on error.
  - `<SaveButton slug={string} variant="block" | "icon" | "viewer" />` — returns `null` when the signed-in user's `me.suppliers` contains `slug`. Guest click → `navigate('/sign-in?redirect=' + encodeURIComponent('/suppliers/' + slug + '?save=1'))`. Label "Save" / "Saved", `aria-pressed`, Dafyn heart icon (filled when saved).

- [ ] **Step 1: Write failing tests** (mock `@/lib/api` the way `customer-account.test.tsx` does):
  - `shows Saved and aria-pressed when the slug is in favorites`
  - `toggles save and calls PUT then DELETE`
  - `guest click goes to sign-in with redirect back and save=1`
  - `renders nothing on the user's own business`
- [ ] **Step 2: Run** `npx vitest run tests/frontend/behavior/favorites.test.tsx` (PowerShell) — Expected: FAIL (module not found).
- [ ] **Step 3: Implement** the three files per Interfaces.
- [ ] **Step 4: Run** the same command — Expected: PASS. `npm run lint` and `npm run typecheck` — clean.
- [ ] **Step 5: Commit** `WP-2.2: favorites client and Save button`.

### Task 4: Save on profile sidebar, cards and photo viewer

**Files:**
- Modify: `foreventsph-frontend/src/pages/public/supplier.tsx`, `foreventsph-frontend/src/components/public/supplier-card.tsx`
- Test: extend `foreventsph-frontend/tests/frontend/behavior/public-discovery.test.tsx`

**Interfaces:**
- Consumes: `SaveButton`, `useFavorites().toggle`, `useMe()`.

- [ ] **Step 1: Write failing tests:**
  - `profile shows a Save button under Send inquiry` (block variant, after the inquiry button in DOM order).
  - `photo viewer shows Save` (open a photo; viewer dialog contains a "Save" button).
  - `supplier card has a Save icon button outside the link` (button is not a descendant of the card `<a>`).
  - `saves after sign-in when save=1` — signed-in user, URL `/suppliers/x?save=1` → one PUT, and `save` param removed (replace navigation).
- [ ] **Step 2: Run** `npx vitest run tests/frontend/behavior/public-discovery.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement:**
  - Profile: `<SaveButton slug={supplier.slug} variant="block" />` directly under the Send inquiry button (`mt-3 w-full`, outline pill).
  - Viewer: `<SaveButton variant="viewer" />` beside Close (top-right group).
  - Card: wrap the card in a `relative` div; the existing `<Link>` stays; `SaveButton variant="icon"` absolutely positioned top-right over the image (44 px target, white circle).
  - `save=1` effect in `supplier.tsx`: when `me` loaded and supplier loaded and not already saved → `toggle(slug)` once (ref guard), then `setSearchParams` without `save`, `{ replace: true }`.
- [ ] **Step 4: Run** the test file and `npx vitest run` — Expected: all pass.
- [ ] **Step 5: Commit** `WP-2.2: Save on profile, cards and photo viewer`.

### Task 5: Saved page and menu link

**Files:**
- Create: `foreventsph-frontend/src/pages/account-saved.tsx`
- Modify: `foreventsph-frontend/src/routes.tsx`, `foreventsph-frontend/src/components/layout/site-header.tsx`, `foreventsph-frontend/src/pages/account.tsx`
- Test: extend `foreventsph-frontend/tests/frontend/behavior/customer-account.test.tsx`; `routing.test.tsx` if it lists routes

**Interfaces:**
- Consumes: `useFavorites()`, `SupplierCard`.
- Produces: route `account/saved` → `AccountSavedPage` (lazy, same `page()` helper as `account`); guests redirected to `/sign-in?redirect=/account/saved` the same way `/account` does it.

- [ ] **Step 1: Write failing tests:**
  - `saved page lists available suppliers as cards` (title "Saved", card with supplier name).
  - `unavailable supplier shows No longer available without name and can be removed` (text "No longer available", supplier name absent, Remove → DELETE).
  - `empty state links to Explore` (text "You haven't saved any suppliers yet." and link to `/explore`).
  - `avatar menu has Saved` linking to `/account/saved`.
- [ ] **Step 2: Run** `npx vitest run tests/frontend/behavior/customer-account.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement** the page (same grid classes as `supplier-results.tsx`, page title "Saved suppliers · foreventsPh" via `usePageTitle`), route, both menu variants in `site-header.tsx` (desktop line 87 and mobile line 125 lists), and a "Saved suppliers" link card on `/account`.
- [ ] **Step 4: Run** the test file — Expected: PASS.
- [ ] **Step 5: Commit** `WP-2.2: Saved suppliers page`.

### Task 6: More Like This panel

**Files:**
- Create: `foreventsph-frontend/src/components/public/more-like-this.tsx`
- Modify: `foreventsph-frontend/src/lib/public/feed.ts`, `foreventsph-frontend/src/pages/public/supplier.tsx`
- Test: `foreventsph-frontend/tests/frontend/behavior/more-like-this.test.tsx`

**Interfaces:**
- Consumes: Task 2 filter.
- Produces: `getFeed(category, cursor, { followed?, perPage?, excludeSupplier?: string })` sends `exclude_supplier`; `<MoreLikeThis category={string} excludeSlug={string} />` uses `useInfiniteQuery` with key `['more-like-this', category, excludeSlug]`, `perPage: 12`.

- [ ] **Step 1: Write failing tests:**
  - `requests the category feed without this supplier` (asserts params `category`, `exclude_supplier`, `per_page: 12`).
  - `each photo links to its supplier profile at the photo` (`href="/suppliers/b#photo-<id>"`).
  - `shows No similar work yet. when empty`.
  - `Load more fetches the next cursor`.
- [ ] **Step 2: Run** `npx vitest run tests/frontend/behavior/more-like-this.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement:** viewer gets a **More Like This** toggle button (beside Save); when open, a horizontally scrolling strip of `MoreLikeThis` thumbnails under the figure (dark background, ≥ 44 px targets, usable at 360 px). Button hidden when `supplier.categories[0]` is missing. Links close the viewer on navigation.
- [ ] **Step 4: Run** `npx vitest run` — Expected: all pass.
- [ ] **Step 5: Commit** `WP-2.2: More Like This panel in the photo viewer`.

### Task 7: E2E, full verification and handoff

**Files:**
- Modify: `foreventsph-frontend/tests/e2e/phase1.pw.ts` (or the Phase 2 spec next to it if WP-2.1 added one), `progress/HANDOFF.md`, `docs/CHANGELOG.md`, `docs/DEVELOPMENT_ROADMAP.md` (WP-2.2 row)

- [ ] **Step 1: Add E2E** `customer saves a supplier and sees it in Saved` (mocked API, 1440 and 360 px): open profile → Save → Saved state → avatar menu Saved → card visible; open photo → More Like This strip visible.
- [ ] **Step 2: Run** API `php artisan test`, `vendor/bin/pint --test`; frontend `npm run lint`, `npm run typecheck`, `npx vitest run`, `npm run build`, `npx playwright test` — Expected: all pass; record exact counts.
- [ ] **Step 3: Update docs:** roadmap WP-2.2 row "Done in code; owner check pending"; CHANGELOG entry; HANDOFF §1 Phase 2 table row, §3 verification counts, §5 step 0 becomes the WP-2.2 owner check (save a real published supplier, unpublish-free check of Saved, More Like This), next WP-2.3 appreciations and views.
- [ ] **Step 4: Commit** `WP-2.2: E2E, verification and handoff`.
