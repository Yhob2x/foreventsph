# Visual design audit

Date: 2027-01-02. Every page listed in [RESPONSIVE_AUDIT.md](RESPONSIVE_AUDIT.md) was captured; styles were read from the rendered pages at 1440 px. Severities are the final ones, after the independent review.

## Verdict

The visual design is consistent and calm. One accent color, one button shape and one type family are used on every page. The remaining problems are about order and wording, not decoration.

## By area

| Area | Result |
|---|---|
| Hierarchy | One filled button per page section in almost every view. Exceptions: the open supplier inquiry has five equal buttons (S2). |
| Typography | 9 sizes on public pages, 6 in admin, 4 weights. 14 px is the most common size, 16 px in every field. Page titles are 30 px on public pages and 24 px in admin, each consistent. |
| Spacing | Regular. The hero and its controls use 417 px of an 800 px phone screen (V2). |
| Color | 8 text colors in use on public pages, all with a job. Status always has words as well as color. No contrast failure was found (see [ACCESSIBILITY_AUDIT.md](ACCESSIBILITY_AUDIT.md)). |
| Components | Dialogs, fields, chips, empty states and toasts come from shared code and look the same across roles. |
| Empty states | Say what is missing and offer a next step. Exception: C1. |
| Loading | Placeholder shapes instead of spinners. Seen in admin, not measured elsewhere. |

## Findings

### V1. A work card does not say what the supplier does (P3, design decision)
- **Page / user:** Home and category pages, Work view. Customer.
- **Evidence:** the card shows a photo and a business name. The caption appears only on hover and is hidden from screen readers. [Phone](screenshots/home-390-work-cards.webp).
- **Why it matters:** a name such as "Sample Studio" does not tell a photographer from a coordinator. That customers are confused is the auditor's judgement, not a measurement.
- **Recommendation:** add the main service under the name. The feed already has it. Leave the town out: it is not in the feed data.
- **Complexity:** S. **Expected outcome:** scanning by service without opening photos.
- **Cause:** `resources/js/components/public/feed-card.tsx:73`. The card is specified this way in `docs/UI_UX_GUIDELINES.md` §9, so **the owner decides**.

### V2. On a phone, no work is visible on the first screen (P2)
- **Page / user:** Home, guests.
- **Evidence:** the first work card starts at y=778 at 390×800, behind the bottom bar, and at y=773 at 1440×900. [Phone](screenshots/home-390-first-screen.webp), [laptop](screenshots/home-1440-first-screen.webp).
- **Why it matters:** the page promises real work and shows pennants. The code's own comment in `resources/js/pages/home.tsx` aims for photos on the first screen.
- **Recommendation:** first reduce spacing: less height for the pennants on phones, and slide controls on one tighter line. Adding the owner's own photos to the hero, which admins can already do, also helps. Changing the slides needs the owner (decision of 2026-12-31).
- **Complexity:** S. **Expected outcome:** the first row of work shows at 390×800.

### V3. Names differ for the same feature (P3, merged with C12, S15 and A12)
- **Evidence:** "Get offers" (phone bar), "Ask for offers" (menu, page), "Event requests" (account); "Packages", "Full packages", "Full event packages"; "Planner", "Event planner", "My plans".
- **Recommendation:** one name per feature. Suggested set in [DESIGN_SYSTEM_AUDIT.md](DESIGN_SYSTEM_AUDIT.md).
- **Complexity:** S. The phone bar names are in the guidelines, so **the owner decides** on those.

### V5. The About headline is not a heading (P3, defect)
- **Evidence:** the `h1` is the 16 px line "About foreventsPh". The large three-line headline has no heading tag.
- **Recommendation:** put the tag on the headline. **Complexity:** S. **Cause:** `resources/js/pages/about.tsx:61`.

### Minor points (P4)
- **V4.** Page titles start at 32, 105, 225, 233 or 353 px from the left at 1440 px, because page widths differ. Reading pages are narrower on purpose. Use fewer widths when a page is touched anyway; do not run a project for it.
- **V6.** The category row mixes a round button, photo tiles and white boxes. The photo tile is an accepted pattern (ADR-0005).
- **V7.** On the supplier profile, "Price on request" stands below Save, Share and Add to plan, away from the other facts. [Profile](screenshots/supplier-profile-1440.webp).
- **V9.** The phone profile shows its first photo at y=646 of 800. It is on the first screen, but only just. [Profile on a phone](screenshots/supplier-profile-390.webp).

## Keep
- White page, teal accent, charcoal text and the single round button.
- Flat cards with a thin line; shadows mainly on things that float.
- Photos as the loudest element.
- The calm grey empty panels with one action.
