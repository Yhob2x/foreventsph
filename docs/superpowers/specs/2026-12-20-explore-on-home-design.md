# WP-2.2b: Explore merged into Home (design)

Status: proposed 2026-12-20; owner approval pending.

## Intent

The owner wants one discovery area, like Behance's Explore: no separate filter page.
Home keeps its photo feed and gains a search pill with a **Work | Suppliers** switch,
a **Filter** button and the existing category chips. `/explore` goes away.
A planner narrows work and suppliers in one place and never has to jump to a second page.

## Goals

- Home searches and filters **photos by default** (Work) and **suppliers** on the Suppliers tab.
- The same filters mean the same thing on both tabs.
- Every filter lives in the address, so links, Back and refresh keep the state.
- Old `/explore` links keep working.

## Non-goals

- No search of photo captions or alt text (owner decision 2026-12-20: match by supplier only).
- No new ranking, sorting or personalization for photos. Work stays newest first.
- No change to the category and location landing pages (`/categories/:slug`, `/locations/:slug`) beyond their back links.
- No appreciations, views or "Best of" (WP-2.3, WP-2.4).

## Anti-goals

- Work and Suppliers must not show contradicting results for the same filters.
- Paid promotion must not enter either tab's order. Nothing paid exists yet, and nothing paid is added.
- No fabricated counts. The Suppliers tab shows the real `meta.total` only.

## Approaches considered

- **A. A photo matches when its supplier matches the filters.** Chosen. Filters mean the same on both tabs, the existing supplier search is reused, and there is one rule to test. Cost: a photo captioned "debut" is not found by "debut" unless its supplier's name, description or services match.
- **B. Supplier match or the photo's caption/alt text.** Rejected for now. More API code and a caption index, and the tabs could disagree. Can be added later if searches miss obvious photos.
- **Photos only** and **supplier cards only** were rejected earlier. Photos only loses price, verified and sort. Cards only loses the Behance look.

## Design

### API (`foreventsph-api`)

- Move the supplier **WHERE** filters out of `SupplierDiscoveryController::results()` into one model scope on `Supplier`, e.g. `scopeMatchingDiscovery(Builder $q, array $filters)`. It covers `category`, `location` (province includes its child towns), `event`, `verified`, `max_price` and the `q` condition. Ranking (`search_score` select, `sort`) stays in the controller.
- `results()` calls the scope. Supplier list behavior must not change; the existing discovery tests prove it.
- `GET /api/v1/portfolio` accepts the same filters with the same rules as `GET /suppliers`: `q` (2–100), `location`, `event`, `max_price`, `verified`, plus the existing `category`, `categories`, `exclude_supplier`, `per_page`, `cursor`. Inside its `whereHas('supplier', …)` it applies `publiclyEligible()` and then `matchingDiscovery($filters)`.
- An unknown `location` slug returns no photos, matching the supplier list.
- Order stays `id` desc with cursor pagination. The response shape is unchanged.
- `categories` (For you) applies only when `category` is absent, as today.

### Frontend (`foreventsph-frontend`)

**Address (URL) state on `/`:**
- `view=suppliers` selects the Suppliers tab. Absent means Work.
- `q`, `category`, `location`, `event`, `max_price`, `verified` apply to both tabs.
- `sort` and `page` apply only to Suppliers. `feed=all` stays as today.

**Layout, top to bottom:**
1. The existing heading.
2. A search pill: a search input and a **Work | Suppliers** switch inside or beside it. Submitting keeps the current tab.
3. A row with a **Filter** button, then the category chips (For you, All, categories with work).
4. The Filter button opens a panel with location, event type, max price, verified and, on Suppliers only, sort. **Apply** writes them to the address, and **Clear** removes them. A count of active filters shows on the button.
5. Work shows the masonry feed and the photo viewer, as today, with the filters passed to `getFeed`. Suppliers shows `SupplierResults` with its total and pages, reusing `listSuppliers`.

**For you:** applies only on Work with no `q` and no filters other than chips. Any search or filter shows matching work from everyone.

**Old links and other pages:**
- The `/explore` route becomes a redirect to `/?view=suppliers` plus the same query string. Old shared links land on the supplier list they meant.
- The header search pill and the phone search icon go to `/` (with `q`, Work tab). The header "Explore" nav link goes to `/`.
- The links on About, Saved (empty state), the category and location pages, the supplier-not-found page and the footer point to `/` or `/?view=suppliers` as their wording fits.
- `DirectoryPage` is removed once nothing uses it. `DiscoveryFilters` is reused in the Filter panel or replaced by it; it is not kept twice.

**Accessibility:** the switch is a radio group or tabs with a visible label, and both options are at least 44 px. The Filter panel is a dialog or disclosure with focus moved into it and returned on close. The result count is announced with `role="status"`. Layout works from 360 px.

## Tests (what must be proven)

- API: the feed filters by `q`, `location` (including a province → town), `event`, `max_price` and `verified`. An unknown location returns an empty list. The supplier list tests stay green unchanged.
- Frontend: a search on Work passes the filters to the feed. The switch shows the supplier list with the same filters. The Filter panel writes to the address. `/explore?q=x` redirects to `/?view=suppliers&q=x`. For you turns off when a search is active.
- E2E-04 is updated: a guest searches on Home, switches to Suppliers, opens a profile. The layout list drops `/explore`.

## Docs (rule 9)

Update `progress/HANDOFF.md`, `docs/CHANGELOG.md`, `docs/API_DOCUMENTATION.md` (new portfolio filters), the roadmap (new row WP-2.2b) and the `docs/UI_UX_GUIDELINES.md` line that names Explore. Updating the guidelines is allowed because this is an owner decision.

## Left to the builder

- Whether the switch sits inside the search pill or beside it at small widths.
- Whether the Filter panel is a popover or a sheet on phones.
- Exact names of the scope and the test methods.
