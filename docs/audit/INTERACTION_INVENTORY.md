# Interaction inventory

2026-12-23. What every interactive part of foreventsPh does today, and what is missing. Read from the code on `main` at `a2075f3` and checked in the running app (browser test server, synthetic data) at 1440, 768 and 360 px. Gap numbers (G-n) refer to `UX_UI_AUDIT.md` §B; phases refer to `UXUI_IMPROVEMENT_ROADMAP.md`. Motion values follow `MOTION_DESIGN_GUIDELINES.md`.

**Status: built** on branch `ux-motion` (2026-12-23), except G-18. What was done per gap: `UXUI_IMPROVEMENT_ROADMAP.md`, Results.

Priority: High, Medium, Low, or **Keep** (works; do not change).

## Public discovery (Home, category and location pages)

| Component | File | Current behavior | Missing or improvement | Priority |
|---|---|---|---|---|
| Feed card (photo) | `components/public/feed-card.tsx` | 4:3 crop. Click opens the photo viewer in place; Ctrl/Cmd-click opens the profile in a new tab. The caption fades in on hover and keyboard focus, only when the photo has a caption. Measured: image transform `none` before and after hover. | Cards without a caption give no hover response at all. Add a 1.02 image scale over 200 ms inside the clipped frame, and a light dark wash. Fade the photo in when it has loaded (G-7, G-9). | Medium |
| Feed card: supplier line | same | Logo or initial, name with underline on hover, counts hidden at 0 | None | Keep |
| Feed grid | `components/public/discovery.tsx` `WorkGrid` | Uniform grid, 2 to 5 columns. Loading shows one line of text, "Loading work…". | Skeleton tiles in the same grid while the first page loads (G-6) | High |
| Endless scroll | `WorkGrid`, `useLoadMoreOnScroll` | Loads the next page near the end of the page. Status text "Loading more work…"; "Load more" button when IntersectionObserver is missing; Try again after an error. | One row of skeleton tiles while the next page loads, instead of text only | Low |
| Best of row | `discovery.tsx` `BestOfRow` | Horizontal scroll with snap points | No sign that the row scrolls on desktop: add edge fade and previous/next buttons from `lg` (G-12) | Low |
| Category chips | `components/public/category-chip.tsx`, `pages/home.tsx` | Photo behind the name under a 60 % dark layer; the active chip gets a ring. Chips without a photo get a border on hover. The row scrolls sideways. | Photo chips do not react to hover. Scale the photo slightly; keep the 60 % layer for contrast. The row has no scroll cue once more categories have work (G-11, G-12). | Medium |
| All / For you chips | `pages/home.tsx` `chipClass` | Filled charcoal when active, border on hover | None | Keep |
| Search pill | `discovery.tsx` `DiscoveryLayout` | The border turns blue while the field has focus. Submit with Enter. | None. Do not add live suggestions (no data to suggest from yet). | Keep |
| Work / Suppliers switch | same | Radio group; the active option gets a white pill | The pill jumps between options. A 150 ms slide is optional. | Low |
| Filter button | same | `aria-expanded`; shows "Filter (n)" when filters are set | None | Keep |
| Filter panel | `components/public/filter-sidebar.tsx` | Opens instantly beside the grid (desktop) or above it (phones). Sections are `<details>` with a chevron that turns over 150 ms. "Show results" on phones. | Keep the panel instant: animating it reflows the whole grid (see guidelines §3) | Keep |
| Sort select | `components/ui/select.tsx` | Radix select with fade and zoom in and out | None | Keep |
| Supplier card | `components/public/supplier-card.tsx` | Four-photo strip (a link, hidden from keyboard), logo, name link, badges, real counts, Message or View button. No hover state on the card. | Hover: border darkens, strip photos brighten. Message button: busy state while the profile loads (exists as `aria-busy` with no visible sign) (G-10). | Medium |
| Supplier paging | `discovery.tsx` `SupplierSection` | Previous / Next; jumps to the top with smooth scroll | Smooth scroll ignores reduced motion (G-14) | Medium |
| Empty states | `discovery.tsx` `EmptyPanel`, `pages/home.tsx` | Separate texts for no work yet, no match and no work in your topics, each with one action | None | Keep |

## Photo viewer

| Component | File | Current behavior | Missing or improvement | Priority |
|---|---|---|---|---|
| Open and close | `components/public/photo-viewer.tsx` | Full black screen, appears and disappears at once (measured: opacity 1 and no animation 50 ms after the click). Escape and the phone's Back button close it; focus returns to the opening photo. | 150 ms fade in, 100 ms fade out (G-3) | Medium |
| Previous / Next | same | 44 px round buttons over the photo; arrow keys. | **No swipe on touch screens** (G-1). The next photo is not preloaded, so the frame shows black until it arrives (G-2). No position ("4 of 18") (G-4). | High |
| Photo toolbar (More Like This, Copy link) | same | Pills placed over the top-left of the photo at every width | On phones they cover the photo, and on narrow photos they break into one word per line (screenshot at 360 px). Below `lg`, place them in a row under the photo (G-5). | Medium |
| Side rail (Profile, Appreciate, Message, Save, Share, Report) | same, `save-button.tsx` | 48 px white round buttons with labels; Appreciate and Save are filled when on. Three columns on phones. | No press feedback. Add `active:scale-95` (100 ms) (G-13). | Low |
| Copy link status | same | Status pill "Link copied", announced to screen readers | None | Keep |
| More Like This | `components/public/more-like-this.tsx` | Opens under the photo, which shrinks to 48 % of the screen height | Loading is text only; a row of three skeleton tiles fits better | Low |

## Supplier profile (public and owner)

| Component | File | Current behavior | Missing or improvement | Priority |
|---|---|---|---|---|
| Page load | `pages/public/supplier.tsx` | Text "Loading supplier profile…" in an empty page, then the full layout | Skeleton of banner, avatar, name lines and three tiles (G-6) | High |
| Banner and avatar | `components/profile/profile-layout.tsx` | Banner with `fetchPriority="high"`; grey when absent | Fade the banner in when loaded (G-7) | Low |
| Profile tabs | `components/profile/tab-class.ts`, `ProfileTabs` | Underline under the active tab, colour change on hover, the bar starts at the open tab on phones | Switch at once; no sliding indicator needed | Keep |
| Work tiles (masonry) | `pages/public/supplier.tsx` | Natural ratio; opacity 90 % and caption gradient on hover and focus; click opens the viewer | Same scale as feed cards, for one consistent rule (G-9) | Low |
| Album covers | same | Opacity 90 % on hover | Same as Work tiles | Low |
| Message supplier, Save, Share | same, `save-button.tsx`, `components/supplier/share-card-dialog.tsx` | Blue primary pill; outline pills; the button component moves down 1 px when pressed | None | Keep |
| Inquiry form | `components/public/supplier-inquiry-dialog.tsx` | Full screen on phones, centred dialog from `sm`; 100 ms fade and zoom; focus trap; text kept when closed | None | Keep |
| Report dialog | `components/public/report-dialog.tsx` | Radix dialog | None | Keep |
| Profile checklist (owner) | `components/profile/profile-checklist.tsx` | Floating, closed by default, opens on click | None | Keep |

## Header, navigation and footer

| Component | File | Current behavior | Missing or improvement | Priority |
|---|---|---|---|---|
| Explore and About links | `components/layout/site-header.tsx` | Turn blue on hover. No sign of the current page, no `aria-current`. | Mark the current page: charcoal underline (2 px) and `aria-current="page"` (G-15) | Medium |
| Account, notifications and phone menus | same, `HeaderMenu` | Panel appears at once; closes on Escape, outside click and item click; focus returns | 100 ms fade and 2 px rise on open (G-16) | Low |
| Search icon (phones) | same | Goes to Home's search box, or focuses it on Home | None | Keep |
| For suppliers / Share work pill | same | Blue pill, darker on hover | None | Keep |
| Page change | `app.tsx` | Inertia's progress bar in brand blue on slow visits | No page transitions. Keep it this way. | Keep |
| Home footer bar | `layouts/public-layout.tsx` | Fixed slim bar; links scroll sideways on phones | None | Keep |
| Skip link | same | Visible on focus | None | Keep |

## Supplier workspace and admin

| Component | File | Current behavior | Missing or improvement | Priority |
|---|---|---|---|---|
| Sidebar navigation | `components/layout/dashboard-shell.tsx` | Left border and colour on the active item, `aria-current`, colour transition | None | Keep |
| Phone drawer | same | Slides in and out from the left (Radix with animation classes) | None | Keep |
| Admin tables | `components/admin/data-table.tsx` | Row background on hover; stacked cards below `md` | None | Keep |
| Admin loading | `components/admin/list-states.tsx` | Pulsing skeleton rows (`LoadingRows`) | Reuse the same pattern on public and supplier pages (G-6) | Keep |
| Supplier pages loading | `pages/supplier/*.tsx`, `pages/account-*.tsx` | Text lines "Loading…" (49 places across the app) | `LoadingRows` where the layout is a list | Medium |
| Photo upload | `pages/supplier/portfolio.tsx` | Previews, per-file state, retry, remove | None | Keep |
| Topics tiles | `pages/topics.tsx` | Border colour transition on hover and when chosen; "Building your feed" overlay with a spinner that stops under reduced motion | None | Keep |

## Not present, and not recommended

| Interaction | Why not |
|---|---|
| Scroll-triggered reveal of feed cards | The feed has no end. Cards that fade in as they scroll delay the content people came for. |
| Page transition animations | Inertia replaces the page; animating it slows every click. The progress bar is enough. |
| Parallax banner | Moves the work, adds no information, and costs frames on low-end phones. |
| Hover-only actions on cards (Save or Message on the photo) | Touch users would lose them, and the guidelines forbid hover-only actions (§20.2). The actions already sit in the viewer and on the profile. |
| Toast notifications | Results already show inline; a toast library would be a new dependency with no gap to fill. |
