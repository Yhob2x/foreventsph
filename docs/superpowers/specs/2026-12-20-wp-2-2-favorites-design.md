# WP-2.2 Favorites and "More Like This" — design

_Status: approved by the owner in conversation, 2026-12-20. Module M16 (REQ-M16-01, US-M16-01) plus a Behance-style "More Like This" panel added to this WP by the owner._

## Intent

Event planners shortlist suppliers for one event and compare them before they message on Messenger. Saving must be as easy as on Behance: from the profile sidebar, from a supplier card and while browsing photos. "More Like This" keeps a planner browsing work in the same category without leaving the photo viewer.

## Goals

- Any signed-in user (customer, or supplier owner "as customer") saves and removes published suppliers.
- One **Saved** list at `/account/saved`, newest saved first.
- A saved supplier that later becomes unpublished shows as "No longer available" with no profile details, and can be removed (US-M16-01).
- "More Like This" in the supplier profile photo viewer: photos from **other** publicly eligible suppliers in this supplier's main category.

## Non-goals

- Lists, folders or moodboards; notes on saved suppliers; sharing a list.
- Any count or notification of who saved a supplier. Suppliers never see saves.
- "More Like This" on the Home feed (feed photos open the profile, which has the viewer).
- Similarity scores. Order stays organic: newest first, same as the feed.

## Anti-goals

- Saves must not change ranking for anyone (organic ranking rule).
- No profile details of an unpublished supplier leak through the Saved list.
- No sequential ids in URLs or JSON (slugs only on public routes).

## Approaches considered

Favorites had one sensible build: the `favorites` table and `/me/favorites` endpoints already in `docs/DATABASE_DESIGN.md` and `docs/API_DOCUMENTATION.md`.

For "More Like This":
- **A. Panel inside the viewer (chosen).** Reuses `GET /portfolio?category=` with one new optional `exclude_supplier` filter. The visitor stays in the viewer, like Behance.
- B. Jump to the Home feed with the category chip. No API change, but it leaves the profile and mixes in the current supplier's photos.
- A separate "similar suppliers" endpoint was dropped: more code, same result as A.

## Design

### API (Laravel)

- Migration `create_favorites_table`: `id`, `user_id` FK cascade, `supplier_id` FK cascade, timestamps, unique (`user_id`, `supplier_id`), index (`user_id`, `created_at`).
- `User::favoriteSuppliers()` belongsToMany via `favorites`, with timestamps.
- `GET /api/v1/me/favorites` (auth:sanctum, active user): newest first. Each row has `slug`, `saved_at`, `available`. Available rows add the public card fields the discovery list already returns (name, cover/logo, category, location, verification, min price). Unavailable rows (not `publiclyEligible`) carry only `slug`, `saved_at` and `available: false`. No pagination (shortcut: no cap; paginate if a user ever passes ~200 saves).
- `PUT /api/v1/me/favorites/{supplier:slug}`: idempotent save. Only publicly eligible suppliers (404 otherwise). A user who is a member of that supplier gets 422 "You cannot save your own business." Returns 204.
- `DELETE /api/v1/me/favorites/{supplier:slug}`: idempotent remove, works for unavailable suppliers too. Returns 204.
- Rate limit save/remove with a named limiter (60/min per user).
- Data export (`/me/export`) adds `favorites`: name and slug of each saved supplier with `saved_at`.
- `account:purge-deleted` detaches favorites.
- No audit log entries for saves (not an admin action, no personal data change worth auditing).
- `GET /api/v1/portfolio` gains optional `exclude_supplier` (slug): drops that supplier's photos.

### SPA (React)

- `useFavorites()`: one TanStack Query (`['me','favorites']`) enabled only when signed in; components check membership by slug. Save/remove mutations update this cache optimistically.
- `SaveButton` (Dafyn heart/bookmark icon, `aria-pressed`, label "Save" / "Saved"):
  - **Profile sidebar:** full-width outline button directly under **Send inquiry**, like Behance's Follow / Message / Save Candidate stack.
  - **Photo viewer:** a **Save** button next to Close, plus **More Like This**.
  - **Supplier cards** (Explore, category, location): small heart icon button over the image corner, outside the card link.
  - Hidden on the user's own business.
- Guests: Save sends them to `/sign-in?redirect=/suppliers/{slug}?save=1`. Back on the profile with `save=1` and signed in, the page saves once and removes the param.
- `/account/saved`: grid of the same `SupplierCard`s; unavailable rows show a plain "No longer available" tile with **Remove**. Empty state links to Explore. Avatar menu gets **Saved**.
- "More Like This" panel: a horizontal strip under the open photo, loaded from `GET /portfolio?category={main category}&exclude_supplier={slug}&per_page=12`, with **Load more**. Each photo links to `/suppliers/{slug}#photo-{id}`. Hidden when the supplier has no category; empty state "No similar work yet."

## Tests

- API feature test `FavoritesApiTest`: save/list/remove, idempotency, guest 401, unpublished supplier 404 on save, own business 422, unavailable row shape (no details), isolation between users, export contains favorites, purge removes them. `PortfolioFeedApiTest`: `exclude_supplier`.
- Vitest: SaveButton states and guest redirect, Saved page (available + unavailable rows), More Like This panel.
- Playwright: extend `tests/e2e/phase1.pw.ts`-style spec with a customer saving a supplier and seeing it in Saved (E2E-06 part).

## Left to the builder

Exact icon names in Dafyn, card heart placement styling, panel height on phones (must stay usable at 360 px with 44 px targets).
