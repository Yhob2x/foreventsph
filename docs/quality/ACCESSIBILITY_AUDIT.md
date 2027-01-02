# Accessibility audit

Goal: WCAG 2.2 AA. Tools: axe in the browser on every page type at 1440 and 375 px, keyboard checks in the browser, and reading the code. axe finds only part of all problems.

**Before the changes:** 93 pages, no axe violation at 1440 and 375 px.

| ID | P | Finding | Status |
|---|---|---|---|
| AC-01 | P2 | After "Check date", removing a filter, or Enter in the Filter panel, the keyboard focus was lost to the top of the page | Fixed: to the answer, the next filter or back to the field |
| AC-02 | P2 | The − and + buttons of the calendar lost the focus at their limit | Fixed: they stay reachable and say that they are off |
| AC-03 | P2 | The message for a group of checkboxes appeared below the group, out of view | Fixed: above it, and read with the group |
| AC-04 | P2 | Count badges: the visible text "Inquiries4" did not match the spoken name "Inquiries, 4 new", which breaks voice control | Fixed in the supplier tabs, the inbox and the admin menu, and for "Add word" in the search report |
| AC-05 | P3 | The message form had no visible close button at the top | Fixed |
| AC-06 | P3 | The service row of a town made the phone page 744 px wide. Caused by a change in this work package, found by the sweep | Fixed before commit |
| AC-07 | P3 | The hint for arranging photos named only dragging, not the arrow keys | Fixed |

**Photo order without dragging** (WCAG 2.5.7): the up, down and "Move to first" buttons stay. They were removed for a moment in this work and put back after the independent review, because `docs/UI_UX_GUIDELINES.md` §11 asks for them.

## Not checked

No screen reader (NVDA, VoiceOver, TalkBack), no real phone, no Windows high contrast. One round with NVDA and one with TalkBack is recommended before the public launch.
