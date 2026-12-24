# Motion and interaction standard

2026-12-23. **Status: in use** (built on the owner's instruction to carry out `UXUI_IMPROVEMENT_ROADMAP.md`). `docs/UI_UX_GUIDELINES.md` §14 keeps its short motion and hover lines and points here for the details.

Built with what is already installed: Tailwind CSS transitions and `tw-animate-css` (the `animate-in`, `fade-in-0`, `zoom-in-95`, `slide-in-from-*` classes Radix dialogs already use). **No animation library.**

## 1. Principles

1. **Motion explains, it does not decorate.** Each animation answers one question: what opened, where it came from, what changed, or that the tap was received.
2. **Content is never late.** No animation may delay the moment a photo, a price or a button can be seen and used. Nothing waits for an animation to finish.
3. **Nothing is hover-only.** Every hover effect has an equal state on keyboard focus, and the information it shows is reachable on touch (below the card, in the viewer or on the profile).
4. **Quiet and fast.** Small distances (2 to 8 px), small scales (1.02 to 1.04 for images, 0.95 for presses), short durations.
5. **Reduced motion means no movement.** Only colour and opacity may change, and instantly.

## 2. Durations and easing

| Token | Duration | Use |
|---|---|---|
| `instant` | 0 ms | Filter panel, tab switch, page change, anything that reflows a grid |
| `press` | 100 ms | Press feedback, closing menus and dialogs, fading out |
| `quick` | 150 ms | Opening menus, popovers, dialogs, the photo viewer; colour and border changes |
| `base` | 200 ms | Hover on images and cards; image fade-in after load |
| `slow` | 250 ms | Phone drawers and sheets that slide in (the most any UI element takes) |

Never above 250 ms for interface motion. The skeleton shimmer (the `skeleton` utility in `resources/css/app.css`, 1.6 s loop) is the only repeating animation allowed, and only while something loads. With reduced motion the shapes stand still.

| Easing | CSS | Use |
|---|---|---|
| Enter | `cubic-bezier(0.16, 1, 0.3, 1)` (ease-out) | Things appearing or moving into place |
| Exit | `cubic-bezier(0.7, 0, 0.84, 0)` (ease-in) | Things leaving; always shorter than the entry |
| Standard | `ease-out` (Tailwind default for `transition`) | Hover, colour and border changes |

No bounce, spring overshoot or elastic easing.

## 3. Rules by interaction

| Interaction | Rule | Example in foreventsPh |
|---|---|---|
| **Hover on a photo** | Image `scale-[1.02]` inside an `overflow-hidden` frame over 200 ms, plus a dark wash (black at 10 to 20 %). Caption gradient fades in with it. Same on `focus-visible`. | Feed card, profile Work tile, album cover |
| **Hover on a card without a photo link** | Border from `border-border` to `foreground/30`, 150 ms. No shadow on resting or hovered cards (§6 of the guidelines). | Supplier card |
| **Hover on text links and nav** | Colour change and, for navigation, an underline. The current page keeps a 2 px charcoal underline and `aria-current="page"`. | Header Explore and About |
| **Hover on buttons** | Background colour only, 150 ms. | `components/ui/button.tsx` (already) |
| **Press** | Buttons move 1 px down (already in `Button`); round icon buttons scale to 0.95 for 100 ms. No ripple. | Viewer side rail, Save |
| **Busy action** | Disable, spinner icon plus a verb ("Opening…", "Saving…"). Never a spinner without text. | Message on supplier cards |
| **Menus and popovers** | Open: fade and rise 2 px (or `zoom-in-95`) over 150 ms. Close: instant or 100 ms fade. | Header menus, Sort |
| **Dialogs** | Overlay fades 100 to 150 ms; content fades and zooms from 95 %. Full screen on phones with a fade only. | Inquiry form, Report, Share card (already) |
| **Drawers and sheets** | Slide from their edge over 250 ms in, 200 ms out. | Supplier and admin phone menu (already) |
| **Photo viewer** | Fade in 150 ms; closes at once (like menus). No zoom from the card. Swipe left and right on touch; the photo follows the finger and settles in 200 ms; below a 50 px move it springs back. New photo fades in over 150 ms once loaded; neighbours are preloaded. | `components/public/photo-viewer.tsx` |
| **Tabs and segmented switches** | Content swaps instantly. The indicator may slide over 150 ms; optional. | Profile tabs, Work / Suppliers |
| **Filters and sort** | Results update in place with no animation. Grid reflow is never animated. | Filter panel |
| **Image loading** | Grey `bg-muted` block in the final size (width and height or aspect ratio set), then the image fades from 0 to 1 over 200 ms. An image already in the cache shows at once. A failed image shows the grey block with a muted image icon. | All public images |
| **Content loading** | Skeleton in the final layout (same columns, ratios and spacing) from `components/skeletons.tsx`, text for screen readers in `role="status"`. Text-only loading lines only where the layout is unknown. A new page, sort or filter keeps the earlier results, dimmed (`Updating`), until the next ones arrive; a failed refresh never removes what is already shown. | Home grid, Suppliers tab, profile |
| **Horizontal rows** | Native scroll with snap. From `lg`, an edge fade where more content exists and previous / next buttons that scroll one view. | Category chips, Best of row |
| **Scroll** | Script scrolling uses `behavior: 'smooth'` only when reduced motion is off. | Supplier paging |

## 4. Not allowed

- Scroll-triggered reveals of content (cards fading or sliding in as the page scrolls).
- Page transitions between Inertia pages; the progress bar stays the only signal.
- Parallax, floating or looping decorative elements, animated gradients, 3D tilt.
- Bounce, shake, pulsing buttons and other attention-seeking motion on CTAs.
- Any hover effect that hides or reveals the only way to do something.
- Animating `width`, `height`, `top` or `left` of layout; animate `opacity` and `transform` only.

## 5. Reduced motion

- The global rule in `resources/css/app.css` sets every CSS animation and transition to 0.01 ms when `prefers-reduced-motion: reduce` is on. Keep it.
- Scripts must check it themselves, because the CSS rule does not reach them: smooth scrolling, swipe settling and any `requestAnimationFrame` motion use `window.matchMedia('(prefers-reduced-motion: reduce)').matches`.
- Spinners add `motion-reduce:animate-none` (as `pages/topics.tsx` does); the text next to them carries the meaning.
- Swipe still works under reduced motion: the photo changes without the follow-and-settle movement.

## 6. Touch equivalents

| Pointer behavior | Touch equivalent |
|---|---|
| Caption on hover over a card | Caption and supplier visible in the photo viewer; the supplier line always below the card |
| Hover scale on a photo | None needed; the tap opens the viewer at once |
| Previous / next buttons in the viewer | Swipe, plus the same buttons |
| Edge buttons on horizontal rows | Native swipe with snap points |
| Tooltip | Not used. Labels are visible text, or `aria-label` with the visible label below the icon (viewer rail). |

## 7. Checking a change

- Look at it at 360, 768 and 1440 px, with a mouse, with the keyboard and with touch emulation.
- Turn on reduced motion (Windows: Settings, Accessibility, Visual effects, Animation effects off; or Chrome DevTools rendering emulation) and check that nothing moves and nothing is lost.
- Throttle to "Slow 4G" in DevTools: skeletons appear, nothing waits for an animation, nothing jumps.
- Vitest: assert states and roles, not animation classes. Playwright: hover and swipe checks only where behavior changes (for example, a swipe moves to the next photo).
