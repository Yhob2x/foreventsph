# Prioritized redesign plan

Date: 2027-01-02. Status: **wave 1 approved by the owner and done (WP-9.58), without the reminder email of S1. Waves 2 and 3 are proposals.** The owner authorizes each wave.

## Decision in short

Do not redesign. The look is consistent and the main journeys work. Fix 2 major faults and 7 significant ones, most of them small. They share one theme: **the product sometimes says something that is not true for the person reading it** ("no work here", "nobody is waiting").

## How the findings were reviewed
Four reviews (customer, supplier, admin, visual) were written separately. An independent critic then tried to refute them. Claimed: 2 P1 and 19 P2. Final: **P0 0, P1 2, P2 7.** Eleven P2 were lowered to P3, and one (S5) was corrected to P4. The lead auditor then replayed A1 from the start and checked S5, V2 and V9 again.

## Wave 1: say the truth (P1, and its supplier twin)

| ID | User, route | Problem | Change | Effort | Expected outcome | Owner needed |
|---|---|---|---|---|---|---|
| **A1** P1 | Admin, `/admin/support` | Opening a ticket removes it from "Needs an answer", the badge, the Overview and the daily email. Nobody answered it. | Count status Open as needing an answer. `app/Models/SupportThread.php:81` | S | A ticket leaves the queue only when someone acts | No |
| **C1** P1 | Customer, `/`, `/categories/*` | A category or search says "No published work here" although suppliers match. The only button is for suppliers. [Screen](screenshots/C01-empty-category-390.webp), [same search under Suppliers](screenshots/C01-search-suppliers-1440.webp) | When Work is empty, show the matching suppliers. `discovery.tsx:391`, `home.tsx:125`, `category.tsx:40` | S–M | No search hides a supplier that exists | No |
| **S1** P2 | Supplier, dashboard | The same fault as A1: an opened, unanswered inquiry is missing from "What's next" and the badge. | Count viewed inquiries without a reply; "Mark as responded" clears it. `new-counts.ts:14` | S–M | Fewer forgotten customers | Only for the reminder email (BR-384) |

C1 will be most frequent at launch: since 2026-12-30 a supplier can go live without photos of work (BR-001). How many will do so is unknown.

## Wave 2: one clear next step (P2)

| ID | User, route | Change | Effort | Owner needed |
|---|---|---|---|---|
| **S2** | Supplier, inquiry | Customer's message first, empty rows hidden, one filled "Reply" button. Guest inquiries keep their own instructions | S | No |
| **S3** | Supplier, inquiry | Add to the close panel: "After this you can no longer send messages here." | S | No |
| **C5** | Customer, accepted proposal | Call the existing thread "Message {supplier}" and link to it from the banner | S | No |
| **C3** | Customer, search | Keep focus after a search; no cursor in the box on touch screens | S | No |
| **S6** | Supplier with several businesses | Open the first published business, show the switcher on phone tabs, add the status to each name | S–M | No |
| **V2** | Guest, Home on a phone | Less height for pennants and slide controls, so the first work shows at 390×800 | S | Only to change the slides |

## Wave 3: small corrections (P3)
Do these together, or when the page is open anyway.

- **One line each:** C4 (true sentence after a request), S7 (ask before dropping a receipt), S8 (hide the trial while a payment waits), S13 (error text), V5 (About heading), C9 and C8 (plan wording).
- **Focus and messages:** S4, S9, S10, S11, S12, A9.
- **Admin:** A5 (receipt inside the confirm window, saves 2 of 5 clicks), A2 (keep the button, as "Close as handled"), A4 (hide "URL name" below 1280 px), A11 (return to Reports).
- **Customer:** C2 (focus the search box), C6 (Remove under the saved card), C7 (edge fade), C10 (show what was sent), C11 (say why to sign in).
- **Words and dates:** the table in [DESIGN_SYSTEM_AUDIT.md](DESIGN_SYSTEM_AUDIT.md) (V3, C12, S15).
- **A3:** a business filter in the audit log, when the volume asks for it.

## Questions for the owner

| # | Question | Recommendation |
|---|---|---|
| 1 | May work cards on Home show the service under the name (V1)? | Yes |
| 2 | Should suppliers also be reminded of inquiries they opened but did not answer (S1, BR-384)? | Yes, once |
| 3 | May the phone bar use the same names as the pages (V3)? | Yes, if they fit at 360 px |
| 4 | The consent text when accepting a proposal names the mobile number also when none is shared (C13). Change it? | Ask the lawyer together with OD-11 |
| 5 | Update the guidelines to match the built radius, title size and widths? | Yes, text only |

## Rejected on purpose

| Proposal | Why not |
|---|---|
| New visual identity, new hero, new card style | No user failed because of the look |
| Remove the fixed bar at the bottom of Home (V12) | Owner decision of 2026-12-20 |
| Show all supplier tabs before going live (V11) | Intended (WP-9.12) |
| Save button on supplier cards (C6) | The guidelines exclude it; Remove goes under the card |
| A Messenger button on accepted proposals (C5) | A way to write already exists; two would compete |
| Reopening closed inquiries (S3) | Changes BR-115; one sentence prevents the mistake |
| Merging the two admin review lists (A7), a collapsible admin menu (A13) | More change than gain for one admin |
| Showing missing services per town in the request form (C4) | A new lookup for a rare case |
| One width for all pages (V4), rebuilt planner page (G1) | Taste; no failed task behind it |

## How to check each wave
- **Wave 1:** open a ticket and an inquiry without answering; both must still be counted. Visit every category that has suppliers but no work.
- **Wave 2:** at 390 px, a supplier answers an inquiry and a customer accepts a proposal, each without scrolling back to look for the button. The first work card shows at 390×800.
- **All waves:** the existing PHP, Vitest and Playwright checks. Tests that fix the old A1 rule must change with it.
- **Best next evidence:** watch five real people, three customers and two suppliers, on their own phones. This audit cannot replace that.

## Limits of this audit
- Synthetic data and drawn photos. The effect of real photography was not judged.
- Edge only, with simulated phones. No Safari, real phone or screen reader.
- Google sign-in and Messenger were blocked or replaced.
- S1 and S3 were seen by one reviewer and then confirmed in the code, not replayed.
- Not reached: two-factor setup, refunds, mass email, leads with content, long queues, and event plans and guides with content.
