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

### Second round: five independent read-only reviews

Supplier, customer, UX/UI, functionality and technical reviewers. Each finding was checked in the code before it was changed; duplicates are merged.

| # | Area | Finding | Change |
|---|---|---|---|
| 21 | Admin | A supplier taken offline or reinstated could never be published again from the screen | Publish button for offline suppliers; the supplier's dashboard says what to do |
| 22 | Admin | Admins were told the supplier sees their reason; it is never shown | The text says only admins see it and points to Message suppliers |
| 23 | Admin | Deleting a category or event type that a customer request or a deleted business still uses gave a server error | `409 TAXONOMY_IN_USE` |
| 24 | Admin | One deleted business broke the verification queue; the audit log failed after a category edit (outside production) | Both open |
| 25 | Admin | A cancelled category edit came back the next time | Fresh form each time |
| 26 | Privacy | Verification evidence of a business deleted before a decision was never purged | Purged 90 days after the deletion (BR-292's period) |
| 27 | Privacy | Photo links of a deleted business kept working; a photo or business deleted while an image was processed left public files | Files leave the public disk, and an admin cannot restore them |
| 28 | Uploads | A stopped image job stayed on "Processing" | Ends as failed, so it can be retried; the queue waits longer than the slowest job |
| 29 | Supplier forms | Errors read "The submitted data is invalid" without saying what | The first field message is shown |
| 30 | Supplier forms | A deactivated service, closed place, category or event type blocked every later save | An existing service link may stay; choices that are no longer offered are left out |
| 31 | Supplier leads | Opening the only new lead under "New" made it disappear | The open lead stays |
| 32 | Supplier contact | Facebook photo, people and script links became broken Messenger links | Refused with an explanation; `web.facebook.com` is accepted |
| 33 | Supplier review page | The action needed first (publication) was last on the page; status text did not fit each status | Publication first, one clear text per status |
| 34 | Topics | Topics could not be saved after a followed category was deactivated | Only active topics are returned |
| 35 | Inquiry | Closing the form or a spam warning lost everything typed; mistyped forms used up the hourly limit | The text is kept in memory; Edit message; only saved inquiries count (limits unchanged) |
| 36 | Inquiry | "Messenger opened" also showed when the browser had blocked it; long notes cut off the contact details | Text follows what happened; only the notes are shortened |
| 37 | Photo viewer | The phone's Back button left the page | Back closes the viewer |
| 38 | Appreciate | A guest's tap was lost after sign-in | Finished on return, in the same browser tab only |
| 39 | Profile links | A link to a photo opened the menu or catalog tab on some suppliers | Opens on Work |
| 40 | Endless scroll, Saved | A failed page replaced all loaded work; a failed load read "You haven't saved any suppliers yet" | Loaded work stays; Try again |
| 41 | Prices | Menu prices per head were unmarked beside the profile and in the inquiry form | "per head" shown there too |
| 42 | Visual | Blue gradient banner, floating checklist open over the work, filled "Close inquiry", tall dialogs cut off on small screens, wide comparison columns, crowded phone cards and footer | Flat low banner, closed checklist, quieter buttons, scrolling dialogs, narrower columns, view counts from tablet size up, main footer actions first |

A separate reviewer then read the finished changes and found seven gaps, all fixed: a business deleted while a photo is processed, restoring a photo of a deleted business, an extra Back press after following a link in the viewer, closed album tags, categories closed by an admin (they now stay with the business), search on filler words and numbers, and files left by a stopped image job.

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
