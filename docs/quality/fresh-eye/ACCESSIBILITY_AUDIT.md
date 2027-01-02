# Accessibility audit

Date: 2027-01-02. Target: WCAG 2.2 AA. This is a second look; the earlier one is [../ACCESSIBILITY_AUDIT.md](../ACCESSIBILITY_AUDIT.md).

## Method
- axe-core 4.14.1 on 80 page views at 1440 px, on 7 pages at 390 px, and with windows, menus and panels open during the three journeys.
- The detector was tested: a planted picture without text and a planted low-contrast line were both reported.
- Keyboard: about 45 stops on each of three pages, plus every window that was opened.
- No screen reader was used. Automatic checks find only part of all problems.

## Results

| Topic | Result |
|---|---|
| axe violations | 0 at rest and 0 in the open windows that were scanned |
| Text contrast | No failure. Lowest checked by hand: white on a category photo, 5.7:1 on a pure white photo |
| Visible focus | Present on every stop checked. Some fields show it on their frame |
| Focus hidden under fixed bars | Not seen at the stops checked |
| Labels and errors | Fields have labels; errors use words and a sign, not only color |
| Headings | One `h1` per page. On About it is on the wrong line (V5) |
| Windows | Focus moves in, Esc closes, focus returns. One exception: the packages window opened from a `?tab=services` link (C14) |
| Reduced motion | Respected in the code for the slides and transitions; the slides never start by themselves |
| Target size | Passes the 24 px rule |

## Findings

### C3. Focus is lost after a search (P2, defect)
After Enter, focus is on the page body, in all 14 runs by the reviewer and 4 of 4 by the critic. A keyboard user starts again at "Skip to content". The box is rebuilt because of `key={rawQ}` in `resources/js/components/public/discovery.tsx:139`. Keep it mounted. On touch screens, do not put the cursor back, because the keyboard would cover the results. Effort S. Related: WCAG 2.4.3.

### Focus is lost when a button disappears (P3, defect, one shared fault)
S4 (inquiry status), S11 (profile and photo edits), S12 (submit for review) and A9 (admin decisions). After the action the button is gone, and focus falls to the body. Use the pattern that already exists in `publication-queue.tsx`: move focus to the heading of the card or page. Effort S for each place. Do not build a new system for it.

### S9, S10. An error stands away from its field (P3, defect)
The album name on upload and the proof link in verification show their error near the button. The field is not marked. Mark and focus the field, as the other forms do. Effort S. Related: WCAG 3.3.1.

### S4. Some status changes are not announced (P3, defect)
"Marked as responded" and "Inquiry closed" give no message. Use the existing toast. Effort S. Related: WCAG 4.1.3.

### V5. The About headline is not a heading (P3, defect)
See [VISUAL_DESIGN_AUDIT.md](VISUAL_DESIGN_AUDIT.md).

## Checked and rejected
- **Missing focus ring:** a first scan reported fields without a ring. Screenshots show the ring on their frame.
- **White text on category photos:** a first scan reported 1:1. A dark layer lies between them; the real value is 5.7:1.
- **S5, error without text:** the browser shows the text in its own bubble.

## Not tested
NVDA, VoiceOver and TalkBack, browser zoom by the user, forced colors, voice control and the two-factor pages.
