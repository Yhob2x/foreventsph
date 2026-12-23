# UX and UI audit

2026-12-23. Based on screenshots of real screens at 1440 and 360 px. Behance is the quality reference for its patterns only. Numbers refer to `AUDIT_REPORT.md`.

## Kept

White canvas, one blue accent, photos first, one header, profile column with tabs, few cards and no shadows on content. First-time visitors see what the site is, a search field, categories and real work without scrolling on desktop.

## Supplier types

One synthetic supplier per category, with details, a service and a package.

| Category | Opens on | Specific information | Result |
|---|---|---|---|
| Photography, Videography | Work | Specialty, style, drone | Good |
| Catering, Cakes & Desserts | Menus & packages | Cuisine, service style, guests, price per head (catering) | Heading fixed (47) |
| Venues | Work | Setting, facilities, venue type, guests | Hint added (49) |
| Event Styling & Florists, Hair & Makeup | Work | Specialty; theme or look on albums | Good |
| Event Coordinators | Work | Scope, team size | Good |
| Sounds & Lights, Rentals, Souvenirs | Catalog | Item type, quantity, power, minimum order, days to make | Empty boxes removed (54) |
| Hosts & Entertainment | Work | Act type, language | Good |

Fields come from the database and admins can edit them. No category needs its own page or code.

## Found and fixed

Phone dialog (44), review page guidance (45), upload page (51), direct links to a field (52), empty space in cards (55), error references (56), example text (57).

Second round: error position and phone lead details (73), unsaved text (74), honest load errors (75), visible keyboard focus, 44 px fields and close buttons, Clear filters keeps the category or place you are on, and wording (78).

## Accessibility

axe-core on the changed screens (review page, edit dialog, photos, audit log, supplier list), both sizes: no findings except the admin home link, whose spoken name contains the visible text and more. Left as it is.

## Decided

Suppliers now take turns in the Home feed (58), see `AUDIT_REPORT.md`.

---

# Behance-quality gap and interaction audit (2026-12-23, second part)

Owner request: compare foreventsPh with the quality of strong creative platforms on Behance, with attention to motion, hover and touch behavior. Behance is used for patterns only (ADR-0005). Companion files in this folder: `INTERACTION_INVENTORY.md` (every component, current and missing), `MOTION_DESIGN_GUIDELINES.md` (the proposed standard) and `UXUI_IMPROVEMENT_ROADMAP.md` (order of work).

**Status: built** on branch `ux-motion` (2026-12-23), except G-18 (owner decision). Results and measurements: `UXUI_IMPROVEMENT_ROADMAP.md`, Results.

## A. Method and limits

- Code read on `main` at `a2075f3`: every file in `resources/js/components` and the public, account, supplier and admin pages, plus `resources/css/app.css`.
- The app was run on the browser test server (synthetic fixtures, `tests/e2e/support/fixtures.php`) at 1440, 768 and 360 px. A script measured horizontal overflow, the image transform on hover and the viewer's opacity 50 ms after opening.
- Limit: the fixture photos are not on disk, so every photo appeared broken. Photo cropping, colour and gallery rhythm were therefore judged from the code and the earlier screenshots with photos (first part of this file), not from this run. Layout, controls, overflow, states and motion were checked live.
- Behance pages were not fetched in this run. The comparison uses the patterns already recorded from the owner's Behance screenshots (`progress/HANDOFF.md`, `docs/UI_UX_GUIDELINES.md` §9).

Live results: no horizontal scrolling on any page at any of the three widths. Feed card image transform: `none` before and after hover. Photo viewer 50 ms after opening: opacity 1, no animation.

## B. Gaps

Priority: Critical breaks a workflow; High clearly weakens the experience; Medium improves usability or quality; Low is optional polish. Complexity: Low (under an hour, one file), Medium (a few files or a small hook), High (new structure).

No Critical gap was found: every workflow (discover, view work, compare, message, save, share) works on all three widths.

| # | Page or component | Current | Problem | Recommendation | Benefit | Priority | Complexity |
|---|---|---|---|---|---|---|---|
| G-1 | Photo viewer, `components/public/photo-viewer.tsx` | Previous and Next are 44 px buttons over the photo; arrow keys on desktop | Phones are the main device in the market, and they cannot swipe between photos. The buttons cover the photo's edges. | Horizontal swipe with pointer events (threshold 50 px, ignore mostly vertical moves). Keep the buttons for keyboard and mouse. No new dependency. | Browsing a supplier's work on a phone feels natural and fast | High | Medium |
| G-6 | Home feed, Suppliers tab, public profile (`discovery.tsx`, `pages/public/supplier.tsx`) | One line of text ("Loading work…", "Loading supplier profile…"), then the full layout appears | The page jumps when content arrives, and on slow mobile data the first screen looks empty. The guidelines already ask for skeletons where the layout is known (§7, §14). | Skeleton tiles in the real grid (same aspect ratio and columns); a profile skeleton of banner, avatar, two text lines and three tiles. Reuse `animate-pulse bg-muted` from `components/admin/list-states.tsx`. Keep the text for screen readers. | The page looks ready at once and does not jump | High | Low |
| G-17 | Home on phones, `pages/home.tsx`, `discovery.tsx` | At 360 x 800 the first photo starts about 530 px down: a three-line heading, a subtitle, then three rows of controls (Filter and Sort, search, Work and Suppliers) and the chips | A visitor sees almost no work on the first screen; strong portfolio platforms lead with the work | Below `sm`: heading `text-2xl` (two lines), subtitle hidden, Work and Suppliers switch on the same row as Filter and Sort (icons with labels for screen readers). Target: first photo in the top half of the screen. | Work is visible at once; the site reads as a portfolio, not a form | High | Medium |
| G-2 | Photo viewer | The next photo is requested only after the step | On mobile data the frame is black for a moment after each step | Preload the previous and next photo (`new Image()` with the same `srcset` and `sizes`); fade the new photo in | Stepping feels instant | Medium | Low |
| G-3 | Photo viewer | Appears and disappears at once | The jump from the grid to a black screen is abrupt and loses the sense of place | Fade in over 150 ms, out over 100 ms (`tw-animate-css` is already installed). No zoom from the card: it needs measuring and adds little. | Calmer change of context | Medium | Low |
| G-5 | Photo viewer on phones | More Like This and Copy link sit over the top-left of the photo | They cover the photo; on narrow photos they break into one word per line (seen at 360 px) | Below `lg`, show them as a row under the photo; keep the overlay on desktop | The photo is seen whole on phones | Medium | Low |
| G-7 | All public images (feed cards, profile tiles, banner, supplier card strips, chips) | Images appear over a grey block whenever they arrive | Photos pop in one by one, which looks unfinished next to platforms that fade them in | Start at opacity 0, fade to 1 over 200 ms on `load`; if the image is already complete when mounted, show it at once. One small shared component or hook. | Smoother first impression of the work | Medium | Low |
| G-9 | Feed card, profile tiles, album covers | Feed card: caption on hover only when a caption exists; profile tiles: opacity 90 % | Most cards give no hover response, and the two grids behave differently | One rule: image scales to 1.02 over 200 ms inside its clipped frame, with a light dark wash; caption overlay as today. Nothing hover-only: the supplier line stays below the card. | Clear "this opens" signal; one consistent behavior | Medium | Low |
| G-10 | Supplier card, `components/public/supplier-card.tsx` | No hover state; the Message button sets `aria-busy` while the profile loads but shows nothing | Mouse users get no signal the card is live; after a click on Message nothing visible happens until the form opens | Card border darkens on hover; strip photos brighten. Message shows a spinner with "Opening…" while busy. | Clearer feedback on the main contact action | Medium | Low |
| G-12 | Category chip row (Home), Best of row | Rows scroll sideways with no cue | Once more categories have work (12 exist; together about 2,100 px of chips against a 1,376 px row at 1440), the later chips are hidden on desktop with no sign they exist | From `lg`: edge fade on the side that has more, and round previous and next buttons; phones keep the swipe | Every category stays discoverable | Medium | Medium |
| G-14 | Supplier paging, `components/public/discovery.tsx:130` | `window.scrollTo({ behavior: 'smooth' })` | The global reduced-motion CSS does not stop a script's smooth scroll, so people who asked for less motion still get it | Use `'auto'` when `matchMedia('(prefers-reduced-motion: reduce)')` matches | Respects the accessibility setting | Medium | Low |
| G-15 | Header, `components/layout/site-header.tsx` | Explore and About turn blue on hover; the current page is not marked | Visitors and screen readers cannot tell where they are; the supplier and admin sidebars already mark it | `aria-current="page"` and a 2 px charcoal underline on the current section | Orientation | Medium | Low |
| G-8 | All public images | A failed image shows the browser's broken icon and the alt text (seen live) | Looks broken; guidelines §19 ask for a neutral placeholder | On `error`, swap to the grey block with a muted image icon; the alt text stays for screen readers | Graceful failure | Low | Low |
| G-4 | Photo viewer | No position shown | Visitors do not know how many photos remain | "4 of 18" in the header, `aria-live="polite"` | Orientation | Low | Low |
| G-11 | Category chips with a photo | No hover response | Inconsistent with plain chips, which get a border | Photo scales to 1.04 under the same 60 % dark layer (contrast unchanged) | Consistent feedback | Low | Low |
| G-13 | Viewer side rail, Save and Appreciate | No press feedback beyond the icon change | A tap on a phone feels unconfirmed until the icon swaps | `active:scale-95` over 100 ms on rail buttons (the shared `Button` already moves 1 px) | Tactile confirmation | Low | Low |
| G-16 | Header menus (`HeaderMenu`) | Panel appears at once | Slight jolt next to the animated sort menu and dialogs | 100 ms fade and 2 px rise on open; close at once | Consistency with other overlays | Low | Low |
| G-18 | Home subtitle, profile info | The place reads "City of Kabankalan" (the official name stored for the location); titles and other copy say "Kabankalan City" | Two names for one place | Owner decision: keep the official name everywhere, or add a display name for places (a database change, its own work package) | Consistent wording | Low | — |

## C. What is already good (keep)

- **Visual base:** white canvas, one blue accent, Source Sans 3, flat cards without shadows, one header on every page. This already reads as a portfolio site, not a template.
- **Feed fairness and diversity:** suppliers take turns through the whole Home feed (rows 58 and 79 in `AUDIT_REPORT.md`), so one supplier's batch upload does not fill a screen. Nothing more is needed here.
- **Home grid versus profile grid:** uniform 4:3 on Home (comparing many suppliers), natural-ratio masonry on the profile (showing one supplier's work as shot). Do not switch Home to masonry.
- **Supplier types:** the profile opens on Work, Menus and packages, or Catalog depending on the category, with category details from the database (first part of this file). Photographers, caterers, venues, rentals and the rest are not forced into one photography layout. No new per-category page is needed.
- **Overlays:** dialogs, the sort menu and the supplier drawer already animate (100 ms fade and zoom, slide) and trap focus; the inquiry form is full screen on phones.
- **Accessibility base:** visible focus everywhere, 44 px targets, reduced-motion rule in `resources/css/app.css`, skip link, honest empty and error states with Try again.
- **No horizontal scroll** at 360, 768 or 1440 px on the pages checked.

## D. What should not change

- No scroll-reveal animations, parallax, floating decorations or page transitions (reasons in `INTERACTION_INVENTORY.md`, last table).
- No hover-only actions on cards; actions stay in the viewer and on the profile.
- The Filter panel stays instant: animating its width would reflow the grid on every frame.
- No animation library: CSS transitions and the already installed `tw-animate-css` cover every recommendation here.

## E. Responsive notes

- **Desktop (1440):** layout is balanced; the gaps are hover feedback (G-9, G-10, G-11), the chip row cue (G-12) and current-page marking (G-15).
- **Tablet (768):** two-column feed and the phone-style search rows; no overflow. The filter panel opens above the grid, which is right at this width. Swipe (G-1) matters here too.
- **Phone (360):** controls are 44 px and nothing overflows. The problems are how far down the work starts (G-17), the viewer's overlay pills (G-5) and the lack of swipe (G-1).

## F. Answer to the evaluation question

Does foreventsPh feel as polished and engaging as strong Behance-inspired platforms, while staying practical for customers and every kind of supplier?

**Practical: yes. Polished: close, not yet.** The structure, visual restraint, supplier-type handling and fairness rules are already at that level, and the core workflows are sound. What separates it from top portfolio platforms is mostly feel: content that pops in instead of arriving smoothly, a photo viewer that cannot be swiped on the phones most customers use, cards that barely react to the pointer, and a phone Home page that shows controls before work. All of it is front-end only, needs no new dependency and no database change (except G-18, which is optional), and fits in the four phases of `UXUI_IMPROVEMENT_ROADMAP.md`.
