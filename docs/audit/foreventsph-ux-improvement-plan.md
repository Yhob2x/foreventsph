# foreventsPh: UX/UI improvement plan

| | |
|---|---|
| Date | 2026-12-22 |
| Status | **Proposal for owner review.** Mostly built since; open UX/UI work moved to `UXUI_IMPROVEMENT_ROADMAP.md` (2026-12-23). |
| Governs | Must follow `docs/UI_UX_GUIDELINES.md` (v1.1.0+) and ADR-0005. Where this plan differs from the guidelines, the guidelines win until the owner amends them. |

## 1. Assessment of Behance patterns for foreventsPh

| Pattern | Current state | Verdict |
|---|---|---|
| Visual portfolio grid | Home: uniform 4:3 grid (`feed-card.tsx:36`). Profile: CSS-columns masonry at natural ratio (`profile-layout.tsx:70-72`). | Keep. A uniform grid on Home and natural ratio on the profile is a good split: Home compares, the profile shows the work as shot. |
| Large project covers | Business cover banner exists. No album covers (no albums). | Add with albums (R-2): album cards use the 4:3 card variant, title and event type below, never text over the photo. |
| Clean profile layout | Banner, overlapping logo, left info column, tabs (`pages/public/supplier.tsx`) | Keep. Add years in business, event types served and Share (§2.1). |
| Consistent image ratios | 4:3 on Home cards, natural on the profile, fixed `h-24/h-28` in More Like This (`more-like-this.tsx:31`) | Keep. Add `width`/`height` on the viewer image and `srcset` everywhere (§2.3). |
| Category navigation | Photo chips on Home; category pages use the older filter form | Unify (§2.4) |
| Search and filters | Search pill with Work \| Suppliers, side Filter panel on Home | Keep. Retire `discovery-filters.tsx`. |
| Mobile first | Fixed footer bar, filter panel full width below `lg`, search icon on phones | Fix the small targets and menus (§2.2) |
| Clear inquiry action | "Message supplier" pill, Message on supplier cards and in the viewer | Keep. Fix the dialog's accessibility (§2.2). |
| Minimalism | No metric cards, no fake numbers | Keep. When stats arrive (R-3), show them only on the supplier's own Dashboard, never as public leaderboards. |

**Brand note:** "Appreciate" and "Appreciations" are Behance's own feature names. ADR-0005 forbids copying Behance text. The owner approved the feature in WP-2.3, so this is not a defect. A foreventsPh word ("Like", "Love this work") would further separate the brand from Behance. **Owner decision.**

## 2. Improvements

Each line names the file. All changes are frontend unless marked "API".

### 2.1 Trust on the supplier profile (`resources/js/pages/public/supplier.tsx`)

1. Show **"N years in business"** in the info list when `years_in_business` is set (`lib/public/discovery.ts:14`).
2. Show **"Events: Weddings · Debuts · Corporate"** from `event_types` (`discovery.ts:21`).
3. Add a **Share** pill next to Save. Reuse the viewer's Web Share + clipboard logic (`photo-viewer.tsx:103-113,143-146`) with `/share/suppliers/{slug}`.
4. Use the item id as the tile key (`supplier.tsx:147`).
5. Albums (only if R-2 is approved):
   - The Work tab shows album cards first, then "More work" for loose photos.
   - An album opens in the existing `PhotoViewer` with the album title in the header.

### 2.2 Accessibility and mobile

| # | Fix | File |
|---|---|---|
| A-1 | The inquiry dialog moves to the Radix `Dialog` already used elsewhere (`components/ui/dialog.tsx`). This adds a focus trap, Escape and initial focus, and gives a full-screen sheet below `sm` per UI_UX §9. Close button ≥ 44 px. | `components/public/supplier-inquiry-dialog.tsx:111,117` |
| A-2 | Header account menus: replace `<details>` with an accessible menu that closes on Escape and outside click | `components/layout/site-header.tsx:65-94,111-132` |
| A-3 | Raise below-44 px targets: checklist icons, viewer header link, header search, portfolio "sm" buttons | `profile-checklist.tsx:28-33`, `photo-viewer.tsx:165`, `site-header.tsx:30`, `pages/supplier/portfolio.tsx:163-167` |
| A-4 | Nested heading order in the inquiry inbox (`h2` under `h2`) | `pages/supplier/inquiries.tsx:70` |
| A-5 | Admins get sign-out from the public header | `site-header.tsx:169-170` |

### 2.3 Image performance (UI_UX §19)

- Add `srcSet` (`thumb 400w, card 800w, large 1600w`) and `sizes` to feed cards, supplier-card strips, profile tiles and the viewer. The API needs to expose the three variant URLs on every public image. The feed already has `url`/`large_url`; profile items need the same. **API (small).**
- Give the viewer image explicit `width`/`height` and `decoding="async"` (`photo-viewer.tsx:183`). Mark the logo `img` in feed cards lazy (`feed-card.tsx:47`).
- Expected effect: phones at 360 px load the 400 or 800 variant instead of 1600 on the profile.

### 2.4 Discovery consistency

- Category and location pages use Home's toolbar: Work | Suppliers switch, `FilterSidebar` and sort. The category or location is preset and locked. Delete `components/public/discovery-filters.tsx`, and move the `FilterValues` type into `filter-sidebar.tsx`.
- Location empty state: "No suppliers serve {town} yet." with a link to Home, instead of "Location not available" (`pages/public/location.tsx:16`).
- Rewrite the minified one-liner files (`category.tsx`, `location.tsx`, `discovery-filters.tsx`, `supplier-results.tsx`) in the house style while touching them.
- The Home heading hard-codes "Kabankalan City" (`home.tsx:132,262`). Read the active location from the locations API so it stays right when Negros towns open (WP-5.5).

### 2.5 Supplier workspace

| # | Fix | File |
|---|---|---|
| S-1 | The inbox empty state says "When a customer sends an inquiry, it appears here." Remove "completes contact verification". | `pages/supplier/inquiries.tsx:59` |
| S-2 | Inbox status filter chips (New · Viewed · Responded · Closed), paging, and a per-card pending state instead of one shared mutation | `pages/supplier/inquiries.tsx:96-97` |
| S-3 | Multi-file upload with per-file progress (the server stays one request per file; the client queues them) | `pages/supplier/portfolio.tsx:71-82` |
| S-4 | Inline caption editing instead of `window.prompt`; delete through the existing `Dialog` instead of `window.confirm` | `pages/supplier/portfolio.tsx:92-98,167` |
| S-5 | Drag-to-reorder, keeping the ↑/↓ buttons as the keyboard path (UI_UX §11) | `pages/supplier/portfolio.tsx:100-107` |
| S-6 | Dashboard uses the active business, not `me.suppliers[0]` | `pages/supplier/overview.tsx:24` |
| S-7 | Dashboard stats cards (after R-3): numbers only when real, each card hidden at 0 for new suppliers, "Last 30 days" label | `pages/supplier/overview.tsx` |
| S-8 | Links point to slug URLs instead of redirecting paths (`/supplier/verification`, `/supplier/services-packages`, `/supplier/portfolio`) | `pages/supplier/profile.tsx:170,255`, `site-header.tsx:64,84` |
| S-9 | Tagline row icon shows Plus only when empty | `pages/supplier/profile.tsx:133` |

### 2.6 Admin

- Publication review shows the supplier's photos (thumbnails) and the profile fields being approved. Reasons go in an inline `Dialog` with a textarea, not `window.prompt` (`pages/admin/publication-queue.tsx:24-26,95`). **API:** the admin supplier detail returns thumbnail URLs.
- The admin overview links to the verification and publication queues and shows real queue counts (`pages/admin/overview.tsx`).

### 2.7 Cleanup

- Delete `components/system/api-status.tsx` (unused).
- Remove the unused `masonry` variant of `FeedCard`, unless the album view reuses it.

## 3. Customer journey after the changes

1. **Home.** The customer sees photos for their town. They open Filter → Event type: Debut. The grid shows debut work (photo-level once albums exist).
2. **Photo viewer.** The customer opens a photo, sees the supplier and album title, uses More Like This, and taps Save.
3. **Profile.** Banner, logo, Verified, "8 years in business", "Events: Debuts, Weddings", album covers, packages from ₱. The customer taps Share to send the profile to a parent.
4. **Message.** An accessible dialog opens. Signed-in customers get a prefilled form (R-4). Consent is given. Messenger opens with the summary copied.
5. **Account → My inquiries.** The customer sees "Seen by supplier" after the supplier opens it.

## 4. Verification for each UX item

- Vitest component tests for each changed component (existing pattern in `tests/frontend`).
- Playwright: extend `tests/e2e/phase1.pw.ts` at 1440 and 360 px. Do not add per-WP scripts (HANDOFF §5).
- Manual keyboard pass on the inquiry dialog and header menus (Tab, Shift+Tab, Escape).
- Lighthouse mobile run on a profile before and after `srcset`; record the image bytes.
