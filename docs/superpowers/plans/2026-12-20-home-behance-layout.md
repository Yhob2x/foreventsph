# WP-2.2c: Home laid out like Behance's Explore Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Home gets a Filter side panel, a full-width search pill with the switch inside, a sort menu, photo chips, a heading row, a uniform card grid with endless scroll, and a fixed slim footer bar.

**Architecture:** Frontend only. `home.tsx` keeps owning the URL state. Three new focused components: `FilterSidebar`, `CategoryChip`, `useLoadMoreOnScroll`. `FeedCard` gains a `variant="grid"`. `PublicLayout` swaps its footer for a fixed bar on `/`.

**Tech Stack:** React 19, React Router, TanStack Query, Tailwind tokens, Dafyn icons, Vitest, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-20-home-behance-layout-design.md`

## Global Constraints

- Brand **foreventsPh**; tokens only, no hex; Dafyn icons; no counts, no fake ranking; Work stays newest first.
- WCAG 2.2 AA: 44 px targets, visible focus, 360 px+.
- No API change. No new dependency.
- Branch `wp-2-2c-home-behance-layout`; commit subjects `WP-2.2c: …` with the `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` line.
- Run Vitest from PowerShell.

## Review Focus

1. **No `IntersectionObserver` (old browser, jsdom):** a Load more button appears and works. Test in Task 3.
2. **Escape in the Filter panel:** closes it and focus lands on the Filter button. Test in Task 2.
3. **Budget typed as "5k":** ignored, no 422, feed still shows (WP-2.2b sanitiser). Test in Task 2.
4. **Fixed footer bar covering the last row:** Home content has bottom padding equal to the bar. E2E layout check in Task 4.
5. **Category with no photos:** chip shows the name on a plain background, no broken image. Test in Task 3.

---

### Task 1: Search bar row — pill with switch inside, sort menu, Filter button

**Files:** Modify `src/pages/home.tsx`. Test `tests/frontend/behavior/home-explore.test.tsx`.

**Interfaces:**
- Produces in `home.tsx`: the toolbar row `[Filter] [search pill … Work|Suppliers] [Sort]`.
- Sort is a native `<select aria-label="Sort">`. Work: one option `Newest` (value `newest`, select disabled). Suppliers: `relevance` "Recommended", `newest` "Recently published", `price_low`, `price_high`. Changing it writes `sort` (omitted when `relevance`).
- The old Search submit button is removed; Enter submits.

- [ ] **Step 1: Failing tests** (add):
  - `sort on Suppliers writes the address`: `renderRoute('/?view=suppliers')`, `selectOptions(getByLabelText('Sort'), 'price_low')` → location has `sort=price_low`; `listSuppliers` called with `sort: 'price_low'`.
  - `sort on Work offers only Newest`: `renderRoute('/')` → `getByLabelText('Sort')` is disabled and has one option "Newest".
  - Update the existing search tests: submit with `{Enter}` (no Search button). Update `api-status.test.tsx` and E2E-04 the same way in this task.
- [ ] **Step 2:** `npx vitest run home-explore` → new tests FAIL.
- [ ] **Step 3:** Implement. Remove the Filter-panel `sort` field (`showSort={false}` everywhere on Home).
- [ ] **Step 4:** `npx vitest run`, `npm run lint`, `npm run typecheck` → green.
- [ ] **Step 5:** Commit `WP-2.2c: Home toolbar with switch in the search pill and a sort menu`.

### Task 2: Filter side panel

**Files:** Create `src/components/public/filter-sidebar.tsx`. Modify `src/pages/home.tsx`. Test `home-explore.test.tsx`.

**Interfaces:**
- Produces: `FilterSidebar({ values, onChange, onClose }: { values: { category: string; location: string; event: string; max_price: string; verified: string }; onChange: (changes: Partial<typeof values>) => void; onClose: () => void })`.
- Sections as `<details>` with `<summary>` names exactly: "Category", "Location", "Event type", "Budget", "Verified". Category/Location/Event: `<select>` with labels "Category", "Location", "Event type". Budget: input label "Price up to (₱)", applied on blur or Enter. Verified: checkbox "Verified suppliers only". A "Clear filters" button at the top when any is set.
- Each change calls `onChange` at once; `home.tsx` writes it with `withParams` (page reset).
- Escape inside the panel calls `onClose`; `home.tsx` closes and focuses the Filter button.
- Layout: `≥ lg` a 280 px column left of the grid; below `lg` full width above the grid.
- `DiscoveryFilters` is no longer used on Home.

- [ ] **Step 1: Failing tests** (replace the two Apply-based tests):
  - `the Filter panel applies a change at once`: click "Filter", check "Verified suppliers only" → location has `verified=1`; button name "Filter (1)".
  - `Escape closes the Filter panel and returns focus`: open, focus "Location", press Escape → no `#home-filters`; `document.activeElement` is the Filter button.
  - `a budget like 5k is not sent`: open, type "5k" in "Price up to (₱)" + Enter → `lastFeedFilters().max_price` undefined; feed link still shown.
  - `Category in the panel sets the chip`: choose "Photography" in "Category" → location `category=photography`.
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** full checks green.
- [ ] **Step 5:** Commit `WP-2.2c: Filter side panel that applies at once`.

### Task 3: Photo chips, heading row, uniform grid, endless scroll

**Files:** Create `src/components/public/category-chip.tsx`, `src/hooks/use-load-more-on-scroll.ts`. Modify `src/components/public/feed-card.tsx`, `src/pages/home.tsx`. Test `home-explore.test.tsx`.

**Interfaces:**
- `CategoryChip({ category, to, active }: { category: { slug: string; name: string; published_supplier_count: number }; to: string; active: boolean })`: a `Link` (min-h-11, `aria-current` when active) with the first photo of `useQuery(['topic-preview', slug], () => getFeed(slug, null, { perPage: 3 }), { enabled: count > 0, staleTime: 300_000 })` as a decorative background (`alt=""`) under a dark overlay; plain chip when no photo.
- `useLoadMoreOnScroll(onLoad: () => void, enabled: boolean): { ref: RefCallback<HTMLElement>; supported: boolean }`: observes a sentinel with `rootMargin: '600px'`; `supported` false when `typeof IntersectionObserver === 'undefined'`.
- `FeedCard` gains `variant?: 'masonry' | 'grid'` (default `'masonry'`, so the profile is unchanged). Grid: `aspect-[4/3] object-cover` image, then a row with a 24 px initial circle and the supplier name; category name dropped on grid.
- Home: heading row `<h2>` "For you" / "Latest work" (Suppliers: the existing count line becomes this heading) + "Personalize your feed" link to `/topics` when signed in. Grid `grid gap-6 grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5`. Sentinel after the grid; `role="status"` text "Loading more work…" while fetching the next page, "You've seen all the work." when `!hasNextPage` and items > 0. Load more button only when `!supported`.

- [ ] **Step 1: Failing tests:**
  - `loads the next page when the end of the grid comes into view`: stub `globalThis.IntersectionObserver` with a class that stores the callback; feed mock returns `next_cursor: 'c2'` then a second page; trigger the callback with `isIntersecting: true` → `getFeed` called with cursor `'c2'`; the second page's photo shows.
  - `falls back to a Load more button without IntersectionObserver`: delete the stub → "Load more" button exists and loads cursor `'c2'`.
  - `a chip with no photos shows just its name`: category with `published_supplier_count: 0` → link "Photography" exists and contains no `img`.
  - `heading says Latest work for guests and has no Personalize link`; signed-in with interests: heading "For you" and link "Personalize your feed" → `/topics`.
  - Update the existing tests that click "Load more" (`api-status.test.tsx` "loads more with the cursor") to the new behavior (they run without the stub, so the fallback button keeps them valid; adjust only if names changed).
- [ ] **Step 2:** run → FAIL.
- [ ] **Step 3:** Implement.
- [ ] **Step 4:** full checks green.
- [ ] **Step 5:** Commit `WP-2.2c: photo chips, uniform grid and endless scroll on Home`.

### Task 4: Fixed footer bar on Home, E2E, docs

**Files:** Modify `src/layouts/public-layout.tsx`, `src/pages/home.tsx` (remove the "Do you run an event business?" band; add `pb-16` so the bar never covers the last row), `tests/e2e/phase1.pw.ts`, docs.

**Interfaces:**
- `PublicLayout`: when `useLocation().pathname === '/'`, render `<footer>` as `fixed inset-x-0 bottom-0 z-20 border-t bg-white` with one 44 px row: "© {year} foreventsPh", About, Contact, Terms, Privacy, and "List your business" (`/supplier/register`). Other paths keep today's footer.

- [ ] **Step 1: Failing test** (`api-status.test.tsx`): on `/`, `getByRole('contentinfo')` contains a link "List your business" → `/supplier/register` and the heading "Do you run an event business in Kabankalan City?" is gone. Replace the old assertion that found "List your business" in the band.
- [ ] **Step 2:** run → FAIL. **Step 3:** implement.
- [ ] **Step 4:** E2E: `npx playwright test` → all pass (layout checks on `/` already assert no sideways scroll). Add to E2E-04 after the search: `await expect(page.getByRole('contentinfo')).toBeInViewport()`.
- [ ] **Step 5:** Full checks: vitest, lint, typecheck, build, playwright; API untouched (`php artisan test` once for the record).
- [ ] **Step 6:** Docs: roadmap row "WP-2.2c | Home laid out like Behance's Explore (Filter side panel, switch in the search pill, sort, photo chips, uniform grid, endless scroll, fixed footer bar) | — | Done in code <date>; owner check pending | WP-2.2b"; CHANGELOG entry; `UI_UX_GUIDELINES.md` Home row and FeedCard line (grid on Home, endless scroll, fixed footer bar on Home; owner decision 2026-12-20); HANDOFF state + owner-check step 0c.
- [ ] **Step 7:** Commit `WP-2.2c: fixed footer bar on Home, E2E and docs`.
