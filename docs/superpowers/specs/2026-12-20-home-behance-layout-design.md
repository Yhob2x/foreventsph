# WP-2.2c: Home laid out like Behance's Explore (design)

Status: approved by the owner 2026-12-20 (screenshot of behance.net home as the reference).

## Intent

The owner wants Home to look and load like Behance's Explore page: a Filter side panel, a full-width search pill with the Work | Suppliers switch inside it, a sort menu, photo category chips, a heading row with "Personalize your feed", a uniform card grid, and endless scroll with a slim footer bar. Copy Behance's patterns only, never its name, logo, assets or text (ADR-0005).

## Goals

1. **Filter button** at the far left opens a **left side panel** that pushes the grid right (≥ `lg`). Collapsible sections: **Category, Location, Event type, Budget, Verified**. A change applies at once (no Apply button). On phones and tablets the panel opens full width above the grid.
2. **Full-width search pill** with the **Work | Suppliers** switch inside it on the right.
3. **Sort menu** on the right of the pill. Work: "Newest" only (no fake ranking). Suppliers: Recommended, Recently published, Price low→high, Price high→low.
4. **Photo category chips**: a real portfolio photo from that category behind a dark overlay, with the name on top. No photo yet: the name on a plain chip. "For you" stays first and blue. The row scrolls sideways with a next arrow on wide screens.
5. **Heading row**: "For you" or "Latest work" (Suppliers: "{N} suppliers found"), and a **Personalize your feed** button to `/topics` for signed-in users only.
6. **Uniform grid** of 4:3 cards: 5 columns ≥ 1536 px, 4 ≥ 1280, 3 ≥ 1024, 2 below. Under each card: the supplier's initial in a circle, then the name. Click opens the photo viewer (unchanged). No counts until WP-2.3. No ad or "Pro" tiles.
7. **Endless scroll**: the next page loads when the last row nears the screen. "Load more" goes away; a "Loading more work…" status shows while it loads, and "You've seen all the work." at the end. A **Load more** button stays as the fallback when the browser lacks `IntersectionObserver`.
8. **Slim footer bar fixed at the bottom of Home** (other pages keep their normal footer): © foreventsPh · About · Contact · Terms · Privacy · **List your business**. The "Do you run an event business?" band leaves Home.

## Non-goals

- No API change. The supplier logo is not in the feed payload, so cards show the initial (like the viewer).
- No Tools or Color filters (no such data). No "Following" chip (no follow feature). "Best of foreventsPh" joins the chip row in WP-2.4.
- The supplier profile Work tab keeps its masonry; only Home changes.
- Category and location landing pages keep their current filter form.

## Anti-goals

- No fabricated counts, badges or "recommended" order on Work: it stays newest first.
- Endless scroll must never trap the footer links: they live in the fixed bar.
- Keyboard and screen-reader users must reach every card and know when more loaded.

## Approaches considered

- **Uniform grid + endless scroll + fixed footer bar (chosen).** Matches the reference; the fixed bar answers the old "footer unreachable" reason for Load more.
- **Keep masonry and Load more, restyle the controls only.** Rejected by the owner: "it will load same with Behance".
- **Side panel as a modal sheet on phones.** Not chosen: the project has no Sheet component and the inline full-width panel needs no new dependency. Builder may revisit.

## Decisions changed (owner, 2026-12-20)

`UI_UX_GUIDELINES.md`: Home feed is a uniform 4:3 grid (not masonry) with endless scroll and a fixed slim footer bar on Home (not "Load more"). Record both in the guidelines and CHANGELOG.

## Design notes

- URL params stay as in WP-2.2b (`view`, `q`, `category`, `location`, `event`, `max_price`, `verified`, `sort`, `page`, `feed`), plus the panel's open state is **not** in the URL.
- The panel's Category section and the chips both set `category`.
- Budget is a number input applied on blur or Enter; invalid values are ignored (WP-2.2b rule).
- Chip photos reuse the onboarding topic query: key `['topic-preview', slug]`, `getFeed(slug, null, { perPage: 3 })`, `staleTime` 5 min; the chip uses the first photo.
- Suppliers tab keeps `SupplierResults` with its numbered pages (no endless scroll there).
- Accessibility: Filter button `aria-expanded`/`aria-controls`; sections are `<details>`/`<summary>`; Escape closes the panel and returns focus to the Filter button; new items announced through a `role="status"` line; 44 px targets; works from 360 px.

## Left to the builder

- Exact chip size and overlay strength (keep text contrast ≥ 4.5:1).
- The scroll trigger margin.
