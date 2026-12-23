# UX/UI improvement roadmap

2026-12-23. **Status: built** (owner: "build until the goal is done"); G-18 decided by the owner. Results at the end. Order of work for the gaps in `UX_UI_AUDIT.md` §B (G-n), following `MOTION_DESIGN_GUIDELINES.md`. The older `foreventsph-ux-improvement-plan.md` (2026-12-22) is mostly built; this file replaces it for open UX/UI work.

Scope for every phase:
- Front end only (`resources/js`, `resources/css`). No migration, no API change, no new dependency.
- Existing behavior and business rules stay as they are. Nothing is removed.
- Every changed page is checked at 360, 768 and 1440 px, with keyboard, touch emulation and reduced motion (`MOTION_DESIGN_GUIDELINES.md` §7), and with `npm test`, `npm run lint`, `npm run typecheck`, `npm run build` and `npm run test:e2e`.

## Phase 1: essential UX (High)

| Item | Gap | Files | Done when |
|---|---|---|---|
| Swipe in the photo viewer | G-1 | `components/public/photo-viewer.tsx` | A left or right swipe of 50 px or more on a touch screen moves one photo (or pair); vertical scrolling of the viewer still works; buttons and arrow keys unchanged. Playwright phone test swipes once. |
| Skeletons on Home, Suppliers tab and profile | G-6 | `components/public/discovery.tsx`, `pages/public/supplier.tsx`, new small `components/public/skeletons.tsx` | First paint shows the grid or profile shape; text stays in `role="status"`; no layout jump when data arrives. |
| Work first on phones | G-17 | `pages/home.tsx`, `components/public/discovery.tsx` | At 360 x 800 the first photo starts in the top half of the screen; all controls remain reachable and 44 px. Desktop unchanged. |
| Reduced motion for script scrolling | G-14 | `components/public/discovery.tsx` | With reduced motion on, paging jumps without smooth scroll. |
| Current page in the header | G-15 | `components/layout/site-header.tsx` | Explore (on Home) and About carry `aria-current="page"` and a 2 px underline. |

## Phase 2: visual refinement (Medium)

| Item | Gap | Files | Done when |
|---|---|---|---|
| Viewer tools below the photo on phones | G-5 | `photo-viewer.tsx` | Below `lg`, More Like This and Copy link sit in a row under the photo; overlay unchanged on desktop. |
| Image fade-in and broken-image placeholder | G-7, G-8 | one shared image component or hook, used by `feed-card.tsx`, `supplier-card.tsx`, `category-chip.tsx`, `pages/public/supplier.tsx`, `profile-layout.tsx`, `more-like-this.tsx` | Images fade in over 200 ms; cached images show at once; a failed image shows the grey block with an icon. |
| Scroll cue on chip and Best of rows | G-12 | `pages/home.tsx`, `discovery.tsx` `BestOfRow` | From `lg`, an edge fade and previous / next buttons appear only when the row has more to show. |
| Owner decision on the place name | G-18 | none until decided | Owner picks "City of Kabankalan" or "Kabankalan City" for display. A display-name column would be its own work package. |

## Phase 3: motion and interactions (Medium and Low)

| Item | Gap | Files | Done when |
|---|---|---|---|
| One hover rule for photo cards | G-9 | `feed-card.tsx`, `pages/public/supplier.tsx` (Work tiles, album covers) | 1.02 scale and light wash on hover and focus, 200 ms; caption behavior unchanged. |
| Supplier card hover and busy Message | G-10 | `supplier-card.tsx` | Border darkens on hover; Message shows a spinner and "Opening…" while the profile loads. |
| Viewer fade, preload, position | G-2, G-3, G-4 | `photo-viewer.tsx` | Fade in 150 ms and out 100 ms; neighbours preloaded; "4 of 18" in the header. |
| Chip hover, press feedback, menu entry | G-11, G-13, G-16 | `category-chip.tsx`, `photo-viewer.tsx`, `save-button.tsx`, `site-header.tsx` | As in `MOTION_DESIGN_GUIDELINES.md` §3. |

## Phase 4: final polish

- Replace text-only loading lines with `LoadingRows` (`components/admin/list-states.tsx`) on supplier and account list pages where the layout is a list (about 49 places use text today; change only list pages).
- Pass over every changed component with the guidelines §20.1 checklist and the motion checks.
- axe-core on Home, a profile and the viewer at 360 and 1440 px.
- Lighthouse mobile on Home and one profile before and after Phases 1 to 3; record layout shift (CLS) and Largest Contentful Paint. Target: CLS below 0.1, no worse LCP.
- On approval, move the motion rules into `docs/UI_UX_GUIDELINES.md` §14 (owner decision, rule 9) and add a changelog entry.

## Not planned

Scroll reveals, page transitions, parallax, masonry on Home, hover-only actions, an animation library and toasts. Reasons: `INTERACTION_INVENTORY.md`, last table.

## Size

Phase 1: about one day. Phase 2: about one day. Phase 3: half a day. Phase 4: half a day. Phases 1 and 3 touch `photo-viewer.tsx` both; do them in one branch, or Phase 1 first.

## Results (2026-12-23)

Built in `resources/js` only. New shared parts: `components/public/fade-image.tsx` (fade-in and failure block), `components/public/skeletons.tsx`, `components/public/scroll-row.tsx`, `lib/motion/reduced-motion.ts`. No migration, API change or dependency.

| Gap | Done |
|---|---|
| G-1 | Swipe in the photo viewer; the photo follows the finger and steps at 50 px; vertical moves scroll |
| G-2, G-3, G-4 | Neighbours preloaded once per URL; viewer fades in over 150 ms; "1 of 8" beside the supplier name |
| G-5 | More Like This and Copy link below the photo under `lg` |
| G-6 | Skeletons on the Home grid, Suppliers tab, profile and More Like This; `LoadingRows` on six account and supplier list pages |
| G-7, G-8 | `FadeImage` on feed cards, supplier card strips, chips, profile banner and avatar, Work tiles, album and service covers, More Like This and the viewer |
| G-9, G-10, G-11 | 1.02 scale and wash on photo cards; supplier card border on hover and "Opening…" on Message; chip photo 1.04 |
| G-12 | `ScrollRow` on the category chips and Best of row: edge fade and buttons from `lg` |
| G-13, G-16 | Rail and Save press at 95 %; header menus fade and rise over 150 ms |
| G-14 | Supplier paging scrolls without animation under reduced motion |
| G-15 | Explore and About carry `aria-current="page"` and an underline |
| G-17 | Phone Home: shorter heading, no subtitle, the switch on the Filter and Sort row, Sort as an icon |
| G-18 | Owner decision 2026-12-23: **"City of Kabankalan"** (the official name) everywhere: page titles, descriptions, About, Terms and Privacy drafts, sign-in card, empty texts and share cards (`ShareCardService` no longer rewrites it; `ShareCardRenderer::VERSION` 3 redraws cached cards) |

Measured on the browser test server (synthetic data; the fixture photos fail to load there, which also exercised the failure block):
- Phone 360 x 800: first photo at 389 px (before: about 530 px).
- Layout shift (CLS), before → after: phone profile 0.135 → 0.001; phone Home 0.009 → 0.000; every page at 1440, 768 and 360 px is now at or under 0.053 (a few rose by up to 0.017, all below the 0.1 target). Lighthouse was not run: it is not installed; the browser's layout-shift API was used instead.
- axe-core (WCAG 2.2 AA and best practice) on Home, a profile and the open viewer at 1440 and 360 px: no violations, after one fix (a failed photo in the viewer collapsed the frame so its tools overlapped).
- Hover scale applies only on devices that can hover (Tailwind's `hover:` media query); touch emulation shows none, as intended.
- Reduced motion: the viewer's animation drops to 0.01 ms.

Tests: Vitest 46 files, 333 tests (9 new); Playwright 103 (102 before + the phone swipe test); `npm run typecheck`, `npm run lint` (one earlier warning in `share-card-dialog.tsx`), `npm run build`.
