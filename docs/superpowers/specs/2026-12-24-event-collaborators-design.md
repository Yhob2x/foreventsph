# Event collaborators (album credits) — design

_Status: approved 2026-12-24. Proposed work package: **WP-2.17**. Not started; needs owner approval per CLAUDE.md working rule 3/8._

## Intent

At a real event several Negros suppliers work together (caterer, florist, photographer, venue). A supplier who posts the event album can credit the other suppliers who worked it. The credited supplier must accept. Accepted credits show on the album (a compact "Owner + N" popover, Behance "Multiple Owners" pattern) and on the credited supplier's profile as "Collaborations". Customers move from one trusted supplier to the next and can assemble a full team.

Suppliers are independent businesses: a credit is an attribution, **not co-ownership**.

## Goals

- Album owner searches published suppliers (category filter), credits several, assigns each a role, sees statuses, removes credits.
- Invitation lifecycle: `pending` → `accepted` | `declined`; any → `removed` (owner removes, or collaborator leaves).
- Collaborator accepts/declines from the in-app notification or the supplier workspace.
- Public: only `accepted` credits whose supplier is publicly eligible appear.
- Credited supplier's profile lists albums they collaborated on, visibly distinct from their own work ("by {owner}").
- Every invite, response, removal and leave is written to the audit log.

## Non-goals

- Co-editing, co-ownership, shared appreciations or view counts.
- Credits on single photos.
- Email notifications (OD-16 open).
- Credits for businesses that are not registered suppliers.
- Feed ranking changes: credits never affect organic order.

## Anti-goals (fail even if it works)

- A supplier appears linked to work without consent.
- A collaborator can change, hide or delete the owner's album or photos.
- Media is copied, or credits count against any plan limit.
- Private data (contact details, member emails) leaks through the popover or invitation payloads.
- Hidden, suspended or unpublished suppliers show up in credits.

## Constraints

- One Laravel app with Inertia (ADR-0007). Authorization is Laravel Policies and route middleware. **No Supabase / RLS** (the request mentioned it; ADR-0002/0007 retired that stack).
- Prices, limits and entitlements stay in the database; this feature adds none.
- Brand spelling foreventsPh; UI per `docs/UI_UX_GUIDELINES.md` (Behance-inspired, blue `#0057FF`, Source Sans 3).
- Routes join the existing `supplier/businesses` group (`auth:sanctum`, `active`, `role:supplier`, routes/api.php:160).
- Run `git status` before starting; build in a separate worktree if another agent is editing the public profile or feed card.

## Approaches considered

| | Model | Trade-off |
|---|---|---|
| **A (chosen)** | Credit on an **album**, one row per album+supplier with a `status` column | Albums already describe one event (event type, town, month). Smallest UI. Feed photos reach credits through their album. |
| B | Credit on single **photos** | Closest to Behance per-item, but owners tag many photos, noisy data, more UI. |
| C | Separate **invitations** + **credits** tables | Cleaner history, but two tables for one lifecycle; the audit log already holds history. |

Rejected outright: free-text credits without invitation (no consent); a general supplier "network" not tied to work (doesn't credit real events).

Chosen: **A** — the owner asked for the best implementation; A fits the existing album model with the least new code.

## Design

### Data

New migration, new model `PortfolioAlbumCollaborator`, new enum `CollaboratorStatus` (`pending`, `accepted`, `declined`, `removed`).

`portfolio_album_collaborators`

| Column | Type | Notes |
|---|---|---|
| id | bigint PK | |
| ulid | ulid, unique | public id |
| portfolio_album_id | FK → portfolio_albums, cascade delete | |
| supplier_id | FK → suppliers, cascade delete | the credited supplier |
| category_id | FK → supplier_categories, nullable, null on delete | role as a category |
| role_label | varchar(60), nullable | free-text role, e.g. "Lights and sound" |
| status | varchar(16) | enum above |
| invited_by_user_id | FK → users, null on delete | |
| responded_at | timestamp nullable | accept/decline/leave time |
| timestamps | | |

- `unique(portfolio_album_id, supplier_id)` — prevents duplicates. Re-inviting a `declined`/`removed` row sets it back to `pending` (same row).
- Index `(supplier_id, status)` for the profile's Collaborations list.
- Owner cannot credit its own supplier (validated).
- Cap: max **10** non-removed credits per album (validation constant; not a plan entitlement — revisit if the owner wants it plan-based).

No media rows are created; credits never touch `portfolio_items`, so `scopeCountsTowardPhotoCap` and storage are unchanged.

### Authorization

- **Owner side** — routes nested under the existing supplier album routes, same middleware and `SupplierPolicy::update` member check as `PortfolioAlbumController`:
  - `GET    /api/v1/supplier/businesses/{supplier}/albums/{album}/collaborators`
  - `POST   /api/v1/supplier/businesses/{supplier}/albums/{album}/collaborators` (supplier ulid, category or role label) → pending + notice
  - `DELETE /api/v1/supplier/businesses/{supplier}/albums/{album}/collaborators/{collaborator}` → removed
  - `GET    /api/v1/supplier/businesses/{supplier}/collaborator-search?q=&category=` → publicly eligible suppliers only, minimal card fields (ulid, name, logo, main category, base town); excludes self.
- **Collaborator side** — checked against membership of the *credited* supplier:
  - `GET   /api/v1/supplier/businesses/{supplier}/collaborations` (pending + accepted)
  - `POST  /api/v1/supplier/businesses/{supplier}/collaborations/{collaborator}/accept|decline|leave`
- Collaborators get no route that writes albums or items; existing album/item routes stay scoped to the owner supplier.
- **Same user in both businesses:** allowed, but never auto-accepted; the invite still needs an explicit Accept (builder call: consent stays a separate act).
- Album must belong to `{supplier}` (404 otherwise), same pattern as `PortfolioAlbumController`.
- State transitions guarded server-side: accept/decline only from `pending`; leave only from `accepted`; owner remove from any non-removed state.

### Audit and notifications

- `AuditLogger::record()` for `collaborator.invited`, `.accepted`, `.declined`, `.removed`, `.left`, auditable = the collaborator row, changes = status from/to.
- `InAppNotice::toSupplier()`:
  - invite → credited supplier: `toSupplier($supplier, 'collaboration.invited', …, 'portfolio', ['tab' => 'collaborations'])`
  - accepted/declined/left → owner supplier: `toSupplier(…, 'portfolio', ['album' => $album->ulid])`
  - `/supplier/portfolio` redirects to `/supplier/{slug}/photos`; the redirect must pass `tab`/`album` through, and `portfolio.tsx` must read them (it does not read `?tab=` today).
  - owner removal → no notice (quiet).
- Writes and notices in one DB transaction (InAppNotice is synchronous by design).

### Supplier workspace (`resources/js/pages/supplier/portfolio.tsx`)

- Album editor gets a **Credits** panel: search box + category select, results list, role field (defaults to the supplier's main category), "Invite". Current credits listed with status chip (Pending / Accepted / Declined) and Remove.
- New **Collaborations** tab on the portfolio page: pending invitations (album cover, title, owner name, role; Accept / Decline) and accepted credits (Leave).

### Public UI

- **Album (builder call):** on the album header in the profile Work tab grid **and** in the photo viewer for photos of that album. Below the title, "{Owner} + N collaborators ▾". Radix Popover on desktop; bottom sheet on mobile (< 640px). Each row: logo, name, role, **View profile** (`/suppliers/{slug}`) and **Contact** (links to `/suppliers/{slug}?inquire=1`, which opens the existing inquiry dialog on that supplier's own profile; `SupplierInquiryDialog` needs the full `PublicSupplier`, which the popover does not carry. Every publicly eligible supplier has a Facebook link, so the profile's Messenger button is always there too). Owner row first, marked "Owner".
- **Feed card** (`feed-card.tsx`): when the photo's album has accepted credits, the supplier line becomes "{Owner} + N ▾" with the same popover.
- **Supplier profile:** on the Work tab, a **Collaborations** section after own work, album cards labelled "by {owner name}" linking to the owner's profile album. Only albums that are publicly visible on the owner's profile (visible album, ≥ 1 public item, owner publicly eligible).
- Data: `PublicSupplierResource` album payload gains `collaborators: [{ulid, name, slug, logo, role}]` (accepted + `publiclyEligible` only), plus a top-level `collaborations: [...]` for the credited supplier. Feed item payload gains `collaborator_count` and the same list on demand (popover fetch) to keep the feed light.

### Tests

- PHP feature: invite several; duplicate invite rejected (422); re-invite after decline resets to pending; self-credit rejected; cap enforced; accept/decline/leave transitions and invalid transitions (422); collaborator member gets 403 on owner album PATCH/DELETE and item routes; non-member 403 on both sides; public payload shows only accepted + eligible; suspended/hidden collaborator disappears; plan photo count and limits unchanged; audit rows written; notices sent; leak test (no emails/phones/member data in public or search payloads).
- Vitest: popover renders rows and actions; Contact opens inquiry dialog; Collaborations section labels "by {owner}".
- Playwright: mobile bottom sheet opens and links work.

## Decided by the owner

- Build the feature (request 2026-12-24); "best implementation" left to the builder → approach A.

## Left to the builder

- Exact component split and copy text (follow UI guidelines).
- Whether the feed popover list is embedded or fetched on open (prefer fetch on open if the feed payload grows noticeably).

## Decided 2026-12-24 (owner said "continue until it done"; builder defaults applied)

- WP-2.17 approved to build.
- Credits are free on every plan; no plan feature. Cap of 10 non-removed credits per album is a code constant (`PortfolioAlbumCollaborator::MAX_PER_ALBUM`).
- Accepted credits stay when the owner edits the album; when the album's title, description, event type, town, month or category change, accepted collaborators get an in-app notice (`collaboration.album_updated`) so they can leave. Adding or removing photos sends no notice.

## Still open

- Real-data check per working rule 10.
