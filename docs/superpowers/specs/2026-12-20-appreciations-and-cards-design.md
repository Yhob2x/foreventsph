# WP-2.3: Appreciations, view counts and Behance-style cards — design

Status: approved by the owner 2026-12-20 ("yes thats it"). Roadmap row: WP-2.3.

## Intent

The owner wants the two Behance cards copied (patterns only, never Behance's name, assets or text):

1. **Work card** (Home, Work tab): the photo with its caption on a dark fade at the bottom; under it
   the supplier's logo and name, then the photo's appreciation count and view count.
2. **Supplier card** (Home, Suppliers tab, and the Saved page): a strip of four of the supplier's
   photos, a large round logo overlapping the strip, name, town, badges, a stats row
   (Appreciations · Saves · Photo views) and a "Message {name}" button.

The counts make good work visible to planners. They must be real (CLAUDE.md: never fabricate
statistics) and must never change ranking (roadmap row WP-2.3).

## Goals

- Signed-in visitors appreciate a photo from the photo viewer; one per account per photo; a second
  click takes it back.
- A view counts when a photo is opened in the photo viewer: at most one per visitor, per photo, per day.
- Work card and supplier card as above, with real counts.

## Non-goals and anti-goals

- No count changes any ordering (feed, supplier search, More Like This). A test pins this.
- No "Featured" badge: paid placement is WP-4.4. No "Looking to hire?" banner: needs curated photos (WP-2.4).
- No per-person lists ("who appreciated this"); suppliers never see who appreciated or viewed.
- No raw IP address or user agent stored for views.
- No counts on the supplier dashboard yet (M20 is later in Phase 2).

## Approaches considered

| Approach | Trade-off | Picked |
|---|---|---|
| A. Rows for each appreciation/view, counted with `COUNT(*)` on every read | Always exact; every feed page and supplier page runs aggregate subqueries | no |
| B. Rows for uniqueness + counter columns on `portfolio_items`, updated in the same transaction when a row is really inserted | One cheap read; counter stays exact because it only moves when the unique insert succeeds | **yes** |
| C. Client-side counting / analytics service | Fakeable, external service needs approval | no |

## Decisions

### Data (API)

- `portfolio_appreciations`: `id`, `user_id` FK cascade, `portfolio_item_id` FK cascade, timestamps;
  unique `(user_id, portfolio_item_id)`; index `(portfolio_item_id)`.
- `portfolio_views`: `id`, `portfolio_item_id` FK cascade, `visitor_hash` char(64), `viewed_on` date,
  `created_at`; unique `(portfolio_item_id, visitor_hash)`; index `(viewed_on)`.
- `portfolio_items` gains `appreciations_count` and `views_count` (unsigned int, default 0).
- `visitor_hash = sha256(app.key | viewed_on | user id, or IP + user agent for guests)`. The date in the
  hash makes it change daily, the app key makes it impractical to reverse. Rows older than 2 days are
  only needed for de-duplication and are pruned (`Prunable` model + `model:prune` in the schedule;
  the schedule only runs once hosting exists — recorded as such).
- Insert with `insertOrIgnore`; when it inserted a row, increment the counter in the same transaction.
  Un-appreciate deletes the row and decrements only when a row was deleted (never below 0).

### Endpoints (API, `/api/v1`)

- `PUT /me/appreciations/{item:ulid}` / `DELETE /me/appreciations/{item:ulid}`: signed-in, idempotent,
  `204`. `404` unless the photo is publicly visible (same rules as the feed). `422 OWN_BUSINESS` for a
  member of the photo's supplier. Throttle `appreciations` 60/min per user.
- `POST /portfolio/{item:ulid}/views`: guests and users, `204`, `404` unless publicly visible.
  Members of the photo's supplier are not counted (still `204`). Throttle `views` 120/min per user/IP.
- `GET /portfolio` items add `supplier.logo_url`, `appreciations`, `views` and `appreciated`
  (true only for the signed-in user who appreciated it; guests get false). The user is read with the
  `sanctum` guard; the route stays public.
- Public supplier list and detail add `appreciations` (sum over public photos), `saves`
  (count of favorites; aggregate only, owner decision 2026-12-20, allowed by DATABASE_DESIGN
  "aggregate counts at most"), `views` (sum over public photos) and `preview_photos`: up to 4
  `{ url }` card images of the newest public photos.

### Frontend

- **Work card** (`FeedCard variant="grid"`): photo `aspect-[4/3]`; caption (when present) on a
  bottom gradient inside the photo; footer row: 24 px round logo (initial when none) + name on the
  left; on the right `ThumbsUpIcon` + appreciations and `EyeIcon` + views, each shown only when > 0,
  with accessible labels "{n} appreciations" / "{n} views". Large numbers compact (`1.2K`).
- **Photo viewer**: an "Appreciate" rail button (`ThumbsUpIcon`, `aria-pressed`, label shows the
  count when > 0), guests go to sign-in like Save. Optimistic update, rolled back on error. Opening a
  photo (including next/previous) posts one view per photo per page session.
- **Supplier card**: four-photo strip (empty slots muted), 80 px round logo overlapping it (initial
  when none), name, pin + town, badges row (Verified when verified; primary category), stats row
  showing only non-zero stats, and a full-width pill "Message {name}" button that opens the existing
  `SupplierInquiryDialog`. The card body links to the profile; the button does not navigate.
  The price line is dropped from the card (sort by price still works).
- Counts are display only; no sort option uses them.

## Left to the builder

- Exact Tailwind spacing, gradient strength and compact-number helper shape.
- Whether to reuse the profile page's data or a new query for `preview_photos` (must not be N+1).

## Docs

HANDOFF, CHANGELOG, API_DOCUMENTATION (new endpoints and fields), roadmap row WP-2.3; UI_UX_GUIDELINES
card lines (owner decision). DATABASE_DESIGN gets the two tables (Phase 2 section).
