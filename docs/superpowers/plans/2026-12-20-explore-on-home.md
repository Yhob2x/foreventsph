# WP-2.2b: Explore merged into Home Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Home becomes the one discovery page. It gets search, a Work | Suppliers switch and a Filter button. `/explore` redirects to Home's Suppliers tab.

**Architecture:**
- The supplier WHERE filters move into one `Supplier` scope. The supplier list and the photo feed both use it, so a photo matches when its supplier matches.
- Home reads every filter from the address. Work renders the masonry feed; Suppliers renders the existing `SupplierResults`.
- `/explore` becomes a redirect.

**Tech Stack:** Laravel 12 + PHPUnit (SQLite in memory); React 19, React Router, TanStack Query, Zod, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-explore-on-home-design.md`

## Global Constraints

- Brand spelling **foreventsPh**. Design tokens only, no hard-coded hex. Dafyn icons, not Lucide.
- WCAG 2.2 AA: 44 px targets, visible focus, mobile from 360 px.
- No fabricated counts. No paid placement. The feed stays `id` desc.
- Match by supplier only: no caption or alt-text search.
- Feed filters validate exactly like `GET /suppliers`:
  - `q`: string, min 2, max 100
  - `location`, `event`: string, max 160
  - `max_price`: numeric, 0 to 9999999999.99
  - `verified`: boolean
- Never use `migrate:fresh`, reset or rollback on the local DB. No push without owner approval.
- Commit subjects start `WP-2.2b:` and end with the `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` line.
- Work on branch `wp-2-2b-explore-on-home`, not `main`.

## Review Focus

1. **`q` of 1 character on Home.** The API rejects it with 422. Home must not send `q` shorter than 2 characters. Expected: it is ignored, and the feed still shows. Test in Task 3.
2. **Unknown `location` slug in the address.** Expected: the feed shows the empty state, not an error. Test in Task 1 (API) and covered by Home's existing empty state.
3. **`/explore` with no query.** Expected: redirect to `/?view=suppliers` with no stray `?` or `&`. Test in Task 4.
4. **For you with a search active.** Expected: a signed-in user with topics sees matching work from everyone, and the For you chip is not selected. Test in Task 3.
5. **Province location on the feed.** Expected: picking "Negros Occidental" includes photos from suppliers who serve its towns. Test in Task 1.

---

### Task 1: API — shared supplier filter and feed filters

**Files:**
- Modify: `foreventsph-api/app/Models/Supplier.php`
- Modify: `foreventsph-api/app/Http/Controllers/Api/Public/SupplierDiscoveryController.php`
- Modify: `foreventsph-api/app/Http/Controllers/Api/Public/PortfolioFeedController.php`
- Test: `foreventsph-api/tests/Feature/Api/PortfolioFeedApiTest.php`

**Interfaces:**
- Produces: `Supplier::scopeMatchingDiscovery(Builder $query, array $filters): void`. It applies the `category`, `location`, `event`, `verified`, `max_price` and `q` WHERE conditions, moved verbatim from `SupplierDiscoveryController::results()`. That includes the unknown location giving `whereRaw('1 = 0')`, the province including its child towns, and the MySQL full-text versus LIKE branch.
- The `search_score` select and the sorting stay in `results()`.
- Produces: `GET /api/v1/portfolio` accepts `q`, `location`, `event`, `max_price`, `verified` (rules in Global Constraints).

- [ ] **Step 1: Write failing tests in `PortfolioFeedApiTest`.** Extend the existing `supplier()` / `photo()` helpers as needed for service areas, event types, `verification_status`, `min_package_price`, name.
  - `test_feed_filters_by_supplier_search_words`: suppliers "Bloom Studio" and "Lechon House" each have a photo. `?q=Bloom` returns only Bloom's photo.
  - `test_feed_filters_by_location_including_province_towns`: one supplier serves Kabankalan City, a child of the province. `?location=kabankalan-city` and `?location=<province slug>` both return its photo. `?location=nowhere` returns `data: []` with status 200.
  - `test_feed_filters_by_event_price_and_verified`: `?event=wedding`, `?max_price=5000` and `?verified=1` each keep only the matching supplier's photo.
  - `test_feed_rejects_a_one_character_search`: `?q=a` returns 422.

- [ ] **Step 2: Run them and confirm they fail.**
  - Run: `cd foreventsph-api && php artisan test --filter=PortfolioFeedApiTest`
  - Expected: the new tests FAIL, because the filters are ignored or not validated.

- [ ] **Step 3: Add the scope and call it from both places.**
  - Add `scopeMatchingDiscovery` to `Supplier`.
  - In `results()`, keep `publiclyEligible()->withPublicCard()`, then call `->matchingDiscovery($filters)`, then keep the ranking code.
  - In `PortfolioFeedController`:
    - Add the 5 validation rules.
    - Inside `whereHas('supplier')`, call `$q->publiclyEligible()->matchingDiscovery(Arr::only($filters, ['q','location','event','max_price','verified']))`.
    - Keep the existing `category` / `categories` / `exclude_supplier` block. It must not apply `category` twice.

- [ ] **Step 4: Run the API suite.**
  - Run: `php artisan test` and `vendor/bin/pint --test`
  - Expected: all pass, including the unchanged `PublicSupplierDiscoveryApiTest` (proof the move changed no supplier-list behavior). Pint passes.

- [ ] **Step 5: Commit.** `WP-2.2b: portfolio feed filters by the supplier search filters`

### Task 2: Frontend feed client takes the filters

**Files:**
- Modify: `foreventsph-frontend/src/lib/public/feed.ts`

**Interfaces:**
- Produces: `export type FeedFilters = { q?: string; location?: string; event?: string; max_price?: string; verified?: string }`.
- Produces: `getFeed(category, cursor, { followed?, perPage?, excludeSupplier?, filters?: FeedFilters })`. It sends each non-empty filter as its query param, and sends `q` only when `q.trim().length >= 2`.
- Produces: `feedKey(category: string, followed: string[] = [], filters: FeedFilters = {})`, which returns `['public-feed', category, followed.join(','), filters]`.
- Existing callers (`more-like-this.tsx`, `home.tsx`) keep working without changes.

- [ ] **Step 1: No separate test.** Task 3's Home tests assert the `getFeed` arguments. This task is folded into Task 3's commit.

### Task 3: Home search, Work | Suppliers switch, Filter panel

**Files:**
- Modify: `foreventsph-frontend/src/pages/home.tsx`
- Modify: `foreventsph-frontend/src/components/public/discovery-filters.tsx`
- Test (new): `foreventsph-frontend/tests/frontend/behavior/home-explore.test.tsx`

**Interfaces:**
- Consumes: `getFeed`, `feedKey`, `FeedFilters` (Task 2); `listSuppliers`, `discoveryKeys.list` from `@/lib/public/discovery`; `SupplierResults`.
- `DiscoveryFilters` gains `showKeyword = true` and `showSort = true` props. Defaults keep the category and location pages unchanged.

**Address rules:**
- `view=suppliers` selects the Suppliers tab.
- Filters: `q`, `category`, `location`, `event`, `max_price`, `verified`.
- Suppliers only: `sort`, `page`.
- `feed=all` stays as today.
- Switching tabs keeps the filters and drops `page` and `sort`.
- `forYou` is true only when interests exist, there is no `category`, no `feed=all`, no `view=suppliers`, and none of `q`, `location`, `event`, `max_price`, `verified` is set.

**UI:**
1. **Search pill.** It replaces the old What + Where form.
   - `form role="search" aria-label="Search foreventsPh"`.
   - Input labelled "Search work and suppliers", name `q`.
   - A `role="radiogroup" aria-label="Show"` with two 44 px radio-style buttons, "Work" and "Suppliers".
   - Submitting writes `q` and keeps the view.
   - The old location `<select>` moves into the Filter panel.
2. **Filter button.** Label "Filter", plus " (N)" when N > 0, where N counts the active `location`, `event`, `max_price` and `verified` filters. It has `aria-expanded` and `aria-controls="home-filters"`. It sits at the start of the chip row.
3. **Filter panel.** `<div id="home-filters">` (a disclosure, not a dialog), opened by the button. It renders `DiscoveryFilters` with `showKeyword={false} showCategory={false} showSort={view==='suppliers'}`. Its "Apply filters" writes the values to the address and closes the panel. A "Clear filters" link removes them. Focus moves into the panel on open.
4. **Work tab.** The existing feed, with `filters` passed to `getFeed` and `feedKey`.
5. **Suppliers tab.**
   - `useQuery({ queryKey: discoveryKeys.list(filters), queryFn: () => listSuppliers(filters) })`.
   - Above `SupplierResults`: `<p role="status">{total} suppliers found</p>`.
   - Paging writes `page`.
   - The category chips stay and link with the current view kept.

- [ ] **Step 1: Write failing tests** in `home-explore.test.tsx`. Mock `@/lib/public/feed` (`getFeed`), `@/lib/public/discovery` (`listSuppliers`) and taxonomy, as `public-discovery.test.tsx` does.
  - `searching on Work filters the photo feed`: `renderRoute('/')`, type "bloom" into "Search work and suppliers", submit. Expect the router location `/?q=bloom`. Expect `getFeed` last called with `filters` containing `{ q: 'bloom' }`.
  - `a one-letter search is not sent`: `renderRoute('/?q=a')`. Expect `getFeed` called with no `q` in `filters`, and the feed still renders.
  - `the Suppliers switch shows the supplier list with the same filters`: `renderRoute('/?q=bloom&location=kabankalan-city')`, click radio "Suppliers". Expect the location to include `view=suppliers&q=bloom&location=kabankalan-city`, `listSuppliers` called with `q: 'bloom', location: 'kabankalan-city'`, the link `/Bloom Studio/`, and the status "1 suppliers found".
  - `the Filter panel writes filters to the address`: click "Filter", tick "Verified suppliers", click "Apply filters". Expect `verified=1` in the location and the button named "Filter (1)". Sort is absent on Work (`queryByLabelText('Sort by')` is null).
  - `For you turns off while searching`: me with `interests: ['photography']`, `renderRoute('/?q=bloom')`. Expect `getFeed` called with `followed: []`, and the "For you" chip has no `aria-current`.

- [ ] **Step 2: Run them and confirm they fail.**
  - Run: `cd foreventsph-frontend && npx vitest run tests/frontend/behavior/home-explore.test.tsx`
  - Expected: FAIL (no "Search work and suppliers" label).

- [ ] **Step 3: Implement Task 2 and the Home UI above.**

- [ ] **Step 4: Run the full checks.**
  - Run: `npx vitest run`, `npm run lint`, `npm run typecheck`
  - Expected: the new tests pass. Existing Home tests that used "What do you need?" are updated in this step to the new labels. Everything else is green.

- [ ] **Step 5: Commit.** `WP-2.2b: Home search with Work | Suppliers switch and Filter panel`

### Task 4: Retire /explore, fix links, E2E and docs

**Files:**
- Modify: `foreventsph-frontend/src/routes.tsx` (`explore` becomes a redirect)
- Delete: `foreventsph-frontend/src/pages/public/directory.tsx`
- Modify the links in:
  - `src/components/layout/site-header.tsx`
  - `src/pages/about.tsx`
  - `src/pages/account-saved.tsx`
  - `src/pages/public/category.tsx`
  - `src/pages/public/location.tsx`
  - `src/pages/public/supplier.tsx`
  - `src/layouts/public-layout.tsx`
  - `src/components/public/supplier-results.tsx`
- Modify tests:
  - `tests/frontend/behavior/public-discovery.test.tsx`
  - `save-placement.test.tsx`
  - `saved-page.test.tsx`
  - `api-status.test.tsx`
  - `tests/e2e/phase1.pw.ts`
- Docs:
  - `progress/HANDOFF.md`
  - `docs/CHANGELOG.md`
  - `docs/API_DOCUMENTATION.md`
  - `docs/DEVELOPMENT_ROADMAP.md`
  - `docs/UI_UX_GUIDELINES.md` (lines 137, 138, 149, 165, 169 name Explore)

**Link targets:**
- "Explore suppliers" / "Back to suppliers" links go to `/?view=suppliers`.
- The header "Explore" nav link goes to `/`.
- The header search submits to `/?q=…`, or `/` when empty.
- The phone search icon goes to `/`, with label "Search".

- [ ] **Step 1: Write the failing test** in `public-discovery.test.tsx`. Replace the old test with:
  - `/explore redirects to the Suppliers tab and keeps its filters`: `renderRoute('/explore?q=bloom')`. Expect the router location to become `/?view=suppliers&q=bloom`, and the "Sample Photo Studio" link to be shown.
  - `/explore with no query redirects cleanly`: expect exactly `/?view=suppliers`.

- [ ] **Step 2: Run it and confirm it fails.**
  - Run: `npx vitest run tests/frontend/behavior/public-discovery.test.tsx`
  - Expected: FAIL (still the directory page).

- [ ] **Step 3: Implement the redirect, delete `DirectoryPage` and change the links.**
  - The redirect is a small component in `routes.tsx` that renders `<Navigate replace to={'/?' + new URLSearchParams([['view','suppliers'], ...searchParams])} />`. No other new file.
  - Update the other tests' `/explore` uses: `save-placement` renders `/?view=suppliers`. `saved-page` and `api-status` expect `/?view=suppliers`.

- [ ] **Step 4: Update E2E.**
  - E2E-04: on `/`, fill "Search work and suppliers" with "photographer" and submit. Expect the URL `/?q=photographer`. Click radio "Suppliers". Expect `view=suppliers`. Then open the Sample Studio profile as today.
  - In the layout list, replace `['guest', '/explore']` with `['guest', '/?view=suppliers']`.
  - Run: `npx playwright test`
  - Expected: all pass.

- [ ] **Step 5: Run the full checks.**
  - Frontend: `npx vitest run`, `npm run lint`, `npm run typecheck`, `npm run build`
  - API: `php artisan test`
  - Expected: all green. Record the exact counts.

- [ ] **Step 6: Update the docs.**
  - Roadmap: add a row "WP-2.2b | Explore merged into Home (Work \| Suppliers switch, Filter panel, feed filters by supplier) | — | Done in code <date>; owner check pending | WP-2.2", placed after WP-2.2.
  - API docs: list the 5 new `/portfolio` params and note that `/explore` is a frontend redirect.
  - CHANGELOG: add an entry.
  - HANDOFF: describe the state and set the owner check as step 0.
  - UI guidelines: Home is the Explore surface; the header and mobile bar say "Home"/"Search" where they said Explore.

- [ ] **Step 7: Commit.** `WP-2.2b: retire /explore, redirect to Home suppliers tab; docs`
