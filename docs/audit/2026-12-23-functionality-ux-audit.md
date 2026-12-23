# Functionality and UX audit, 2026-12-23

Owner request: audit every module, fix the highest-value gaps, test, repeat. Behance is a visual reference only. Checked against the code, 66 screenshots at 1440 and 360 px (synthetic data) and the test suites. The older files in this folder remain the background for decisions already built.

## Fixed

| # | Area | Finding | Change |
|---|---|---|---|
| 1 | Admin | No way to find, suspend or reinstate a user, although planned for Phase 1 (M33) | `/admin/users` with search, role and status filters, account details, suspend and reinstate with a reason |
| 2 | Security | A suspended user still got the signed-in pages (data was already refused) | Pages end the session and lead to sign-in |
| 3 | Supplier | A business waiting for review, rejected or suspended was shown as "Draft" | One label per status |
| 4 | Supplier dashboard | "What's next" was fixed text; no plan or limits | Real next steps (new inquiries, new leads, photos, profile, publication, verification), plan name and used limits |
| 5 | Supplier tabs | The floating checklist covered forms and buttons; a 310 px banner pushed the tools below the fold; on phones the open tab could be out of view | Checklist only on the profile; low banner on work tabs; the tab bar starts at the open tab |
| 6 | Home | Two search boxes on one screen | The header search is hidden on Home |
| 7 | Discovery | Previous and Next shown for a single page | Shown only when there is more than one page |
| 8 | Profile | "Packages from Price on request" | "Price on request" |
| 9 | Inquiry | The consent text on screen was a copy in the code, while the server stored the database version | The form shows the database text and closes when there is none |
| 10 | Categories | No category for souvenir suppliers | **Souvenirs & Giveaways** with its own details and the catalog layout |
| 11 | Portfolio moderation | A photo could be removed only after a report, and never restored | Remove and restore with a reason in Publication review |
| 12 | Supplier, category and location pages | A lost connection or server error read "Supplier not found" | "Not found" only on a 404; otherwise the error and Try again |
| 13 | Packages on the public profile | The guest range suppliers enter was never shown | Shown under the price when given |
| 14 | Portfolio upload | Only file names before uploading; no way to drop one photo or retry a failed one; more than 10 fast uploads failed one by one | Previews, Remove, retry, and a clear stop at the 10-a-minute limit |
| 15 | Search | "photographer" or "caterer" found nobody unless the supplier wrote that word; the search box suggests exactly these words | Search also matches the category the words name and the details a supplier declared ("DJ", "emcee"), on Work and Suppliers |
| 16 | Discovery address | A sort from the other tab, or a wrong page or number in a link, showed an error | Wrong values are ignored |
| 17 | Search on phones | The Work and Suppliers switch left about 10 visible characters | The search has its own row; the switch sits below it |
| 18 | Filters on phones | The open panel filled the screen with no way on to the results | Show results button |
| 19 | Sign-up | Choosing "I run an event business" by mistake could not be undone | Back button |
| 20 | Photo viewer on phones | Profile and Report were cut off at 360 px and could not be reached | Two rows of three actions |

## Checked, no change needed

- Menu, venue, catalog, performer and gallery layouts, category details and filters exist (WP-2.12, WP-2.13), so suppliers are not forced into photography fields.
- Photo limits are enforced on the server from the plan. Feed, card and profile photos use responsive sources.
- Inquiries flagged as spam are not lost silently: the filter needs two strong signals, and the sender is told and asked to revise the message. No admin page was added.
- Accessibility (axe-core 4.14.1, WCAG 2.2 AA and best practices): 27 pages plus the main dialogs, desktop and phone. One finding, a missing main landmark on the supplier category step, is fixed.
- The main script is 215 kB compressed, almost all shared libraries (React, Inertia, Zod, axios). Making it much smaller means replacing working libraries, so it stays (KI-004).
- Planned admin pages left unbuilt on purpose: admin accounts (the `app:create-admin` command does it) and inquiry oversight (no confirmed need; reports cover abuse).

## Blocked: needs the owner or an outside party

| Item | Waits for |
|---|---|
| Paid plans, payments, admin subscription management | Phase 4 validation gate, OD-04 to OD-07 |
| Final Terms and Privacy, support and privacy contact on `/contact` | OD-11 |
| Real email delivery | OD-16 |
| Domain, hosting, deployment | OD-01, OD-09 |
| Log of data-subject requests (planned admin page) | OD-11 |
| Final logo | OD-13 |
| Proof with real suppliers and customers | Owner real-data checks (`progress/HANDOFF.md` §5) |
