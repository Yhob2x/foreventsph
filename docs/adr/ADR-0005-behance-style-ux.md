# ADR-0005 — Behance-style look and supplier experience

| | |
|---|---|
| Status | **Accepted** (owner, 2026-12-20) |
| Amends | `UI_UX_GUIDELINES.md` §1–3, §9, §11, §19, §20 (v1.1.0); CLAUDE.md/AGENTS.md product rule on colors |
| Replaces | The "inspiration, not imitation" rule and the Bright Olive accent |

## Context

The owner wants foreventsPh to look and behave like Behance, a portfolio platform suppliers and customers already understand. Owner answers on 2026-12-20: **full Behance look** (layout, blue accent, typography) and a **masonry project feed** for discovery. Behance onboarding was already copied as a pattern (commit `cff4dc7`). The owner also asked to copy Behance's own-profile editing for suppliers, as far as it applies to us.

## Decision

1. **Copy Behance's UX patterns and visual style**: image-first masonry grid, top navigation, pill buttons, profile page with banner, overlapping avatar, left info column and tabs, edit-in-place on the supplier's own profile, onboarding modal, profile checklist.
2. **Accent color: blue `#0057FF`** (5.52:1 on white, usable for text and white-on-blue buttons), hover `#0046CC` (7.64:1). Bright Olive `#829B27` is retired.
3. **Typography: Source Sans 3** (Adobe's open-source family, SIL OFL, self-hosted via `@fontsource-variable/source-sans-3`) as the closest free match to Behance's Adobe Clean. Provisional until OD-13.
4. **Never copied:** the Behance or Adobe name, logo, icons, illustrations, images, marketing text, proprietary fonts (Adobe Clean) or code. The brand stays **foreventsPh** with its own wordmark. Paid Adobe/Behance upsells (Pro, Adobe Portfolio, Adobe Stock) are not copied.
5. **Only what applies to event suppliers is copied.** Behance social features (follow, appreciate, comments, view counts, moodboards) are not built in Phase 1: they need customer accounts (Phase 2) or would show numbers we cannot back. No fabricated counts, ever (blueprint rule). **Amended 2026-12-20 (owner):** Phase 2 adds Behance-style **appreciations** and **view counts** on portfolio photos (WP-2.3) and **saving suppliers** plus **More Like This** in the photo viewer (WP-2.2). Counts are real, start at 0, are display only and never change organic order.
6. **Discovery feed:** Home and Explore show a masonry feed of portfolio photos from published suppliers. Each card links to the supplier profile and shows the supplier name and main category. Order is organic (newest first, with suppliers taking turns within each page of 24 (owner decision 2026-12-23; never random, never by counts or payment)); paid promotion, when it exists, is labeled and does not change organic order.

## Consequences

- New work packages WP-1.13 (visual refresh), WP-1.14 (Behance-style supplier profile and editor), WP-1.15 (masonry feed) in `DEVELOPMENT_ROADMAP.md`.
- WP-1.15 needs one new public endpoint (`GET /api/v1/portfolio`) over existing tables; no new tables.
- ~~Project pages (grouping photos into events) were offered and not chosen; photos stay single portfolio items.~~ Superseded by the 2026-12-22 amendment below.
- The site will look close to Behance. The brand, wordmark and content must stay clearly foreventsPh to avoid confusion with Behance.

## Amended 2026-12-22 (owner)

- **Event albums approved** (AUD-1, WP-2.10): a supplier may group portfolio items into albums (event type, town, month, category, service, cover). The public profile's Work tab shows album cards first, then loose items under "More work"; the photo viewer opens scoped to an album with its title. Loose photos stay allowed. This supersedes the "project pages not chosen" line above.
- **Free plan seed raised to 12 portfolio items** (AUD-2; was 6). A data migration changes the stored value only where it is still the old seed; an admin's own value is kept.
- **Video links are portfolio items** (CAT-3, BR-068): YouTube, Vimeo and Facebook links only, no uploads. They count toward `portfolio.max_photos`, show on the profile as a branded play tile (no third-party thumbnail, UI_UX §19), play in an embed only when opened, and stay out of the photo feed.

## Amended 2026-12-25 (owner)

- **Accent color is teal `#0F766E`** (5.47:1 on white), hover and text `#115E59` (7.58:1), wash `#E7F3F1`. This replaces the blue in Decision 2, so the site no longer shares Behance's accent. Layout, components, spacing and typography do not change.

## Rollback

Restore `UI_UX_GUIDELINES.md` v1.0.0 from git history and the `--brand*` tokens in `src/index.css`; the feed and profile layout can stay with the old colors.
