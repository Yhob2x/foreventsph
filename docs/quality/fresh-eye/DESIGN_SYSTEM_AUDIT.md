# Design system audit

Date: 2027-01-02. Read from the rendered pages and from `resources/css/app.css`, `resources/js/components/ui/` and the class names in `resources/js/`.

## Verdict

foreventsPh has a real design system and uses it. No new identity is needed. What needs attention is naming, and the written guidelines, which no longer match what is built.

## What exists

| Part | State |
|---|---|
| Color | All in `app.css`, with the contrast noted beside each value. One hard-coded color in the interface. Three sky-blue classes sit outside the tokens (calendar weekend). |
| Type | Source Sans 3. Rendered sizes: 12, 14, 16, 18, 20, 24, 30, 36, 48 px, and 12.8 px for small admin buttons. |
| Radius | Round for buttons and chips, 8 px for panels and fields, 4 px for photos, 6.4 px for menu items, 11.2 px for larger cards. |
| Shadows | Mainly on floating parts. |
| Buttons | Six variants in `ui/button.tsx`. 626 uses of the component against 108 plain `<button>` elements, which are mostly tiles, tabs and menu rows. |
| Fields | One look from `ui/field-class.ts`, also used by plain selects and text areas. |
| Dialogs | One component for all. No browser `confirm()` box anywhere. |
| Icons | One set, used with text in navigation and lists. |

## Inconsistencies

| ID | Finding | Severity | Recommendation |
|---|---|---|---|
| V3, C12, S15, A12 | One feature, several names | P3 | Use the table below |
| C12 | Three date formats | P3 | Use the guideline's format, `20 Dec 2026` (§16) |
| V4 | About nine page and text widths in use | P4 | Settle on three: wide (1600), standard (1280) and reading (768). Change a page only when working on it |
| V6 | Three looks in the category row | P4 | Leave it, unless the owner wants one look |
| – | Button height is set by hand (`h-11`) in many places because the default is 40 px | P4 | Make 44 px the default when `button.tsx` is next changed |
| – | `dark:` styles exist although there is no dark theme | P4 | Remove them in the same change |

## Guidelines that no longer match the product
This is not a user problem. It can mislead the next developer. The owner decides which side is right; the built version looks consistent, so updating the text is the cheaper choice.

| Topic | `docs/UI_UX_GUIDELINES.md` | Built |
|---|---|---|
| Base radius (§6) | 12 px | 8 px |
| Page title from 768 px (§3) | 36 px | 30 px |
| Page container (§5) | 1280 px | 1600 px on feed and profile pages |
| Button shape (§6) | `rounded-lg` | Round |

## Proposed names

| Feature | Use everywhere | Replaces |
|---|---|---|
| Customer writes to one supplier | **Message** (action), **Inquiries** (list) | Send inquiry, Ask a question |
| Supplier answers | **Reply** | Messages |
| Customer describes an event to many suppliers | **Ask for offers** (action), **Event requests** (list) | Get offers |
| The supplier's answer to that | **Proposal** | Offer, except in "Ask for offers" |
| One organizer for everything | **Full packages** | Packages, Full event packages |
| The planning tool | **Event planner** (page), **My plans** (list) | Planner, Plans |
| Supplier subscription | **Plan** for suppliers, **Price plans** in admin | Plans |
| Request to lift a decision (admin) | **Appeals** | Review requests |

Short names in the phone bar are in the guidelines (§8), so they need the owner.

## Standard for new work
1. One filled button per view. All other actions are outlined or plain text.
2. Money, date or place: show it with the facts, not after the actions.
3. Opened is not answered. A list of waiting work only shrinks when someone acts.
4. When a pressed control disappears, move focus to the heading and show a toast.
5. Say when an action cannot be undone, before the last button.
6. An empty result must say what does exist.
