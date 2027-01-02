# UX and UI audit

Scope: customer, supplier and admin journeys, and the look of every page type at 1440, 768 and 375 px. Status: **Fixed** in WP-9.55, or **Open** (see the backlog for the decision).

## Customer journey

| ID | P | Finding | Status |
|---|---|---|---|
| UX-01 | P1 | Back in a form with unsaved changes asked "leave?", but "stay" had already opened the page before it, and the text was lost | Fixed |
| UX-02 | P2 | Back on the message form left the supplier's page instead of closing the form | Fixed |
| UX-03 | P2 | On phones the date search filled the first screen, so no supplier was visible | Fixed: one button until it is needed |
| UX-04 | P2 | "Check date" dropped the category, town or event in use when its list was still loading or had failed | Fixed |
| UX-05 | P2 | A draft of the same offer lost its event type, and a message the customer had emptied came back | Fixed |
| UX-06 | P3 | A wrong mobile number was only refused after Messenger had been opened | Fixed: checked first |
| UX-07 | P3 | A profile without packages or services said nothing about prices | Fixed: "Price on request" |
| UX-08 | P3 | Customers without a business were offered support topics for suppliers | Fixed: four topics |
| UX-09 | P3 | Sign-in did not say why it was needed after "Ask for offers" | Fixed |
| UX-10 | P3 | Errors of the message form can come in two rounds: the browser's first, then the server's | Fixed in WP-9.57, except what only the server can know |
| UX-11 | P3 | A full page reload empties the message form. Keeping it would store personal data in the browser | Open, on purpose |

## Supplier journey

| ID | P | Finding | Status |
|---|---|---|---|
| UX-12 | P2 | A refused payment was only visible far down in the history | Fixed: reason and next step at the top for 30 days |
| UX-13 | P2 | The next step for "needs more proof" was not first, and was missing for a refused profile | Fixed |
| UX-14 | P2 | The calendar kept an old error after the next success and counted the chosen dates wrongly | Fixed |
| UX-15 | P3 | The Pro notice stood below the whole quotation form | Fixed: first |
| UX-16 | P3 | Image errors use technical words; upload warnings show one at a time; an old receipt error stays; a reversed calendar range is not explained; services and packages cannot be reordered; long forms can hide an error behind the fixed Save bar on a phone | Fixed in WP-9.57 |

## Admin journey

| ID | P | Finding | Status |
|---|---|---|---|
| UX-17 | P2 | After "reinstate" the business stays offline, but the message did not say so | Fixed: the message says it. "Reinstate and publish" in one step was added in WP-9.56 |
| UX-18 | P2 | The support page began with nine figures, the tickets came below | Fixed: tickets first |
| UX-19 | P3 | The review page of a business showed a package price without its unit | Fixed |
| UX-20 | P3 | Verification showed an empty second column with no requests waiting | Fixed |

## Visual design

Each change answers a problem that could be pointed at. The Behance-style layout, colors and type of ADR-0005 stay.

| ID | P | Finding | Status |
|---|---|---|---|
| UI-01 | P2 | Two filled buttons in the site header competed with the main action | Fixed: "For suppliers" is outlined for guests |
| UI-02 | P2 | "New on foreventsPh" stood between the filters and the work on Home | Fixed: below the work |
| UI-03 | P2 | Long forms in dialogs lost their Save button while scrolling | Fixed: the button row stays in view |
| UI-04 | P2 | Services of a town filled the first phone screen | Fixed: one row that scrolls |
| UI-05 | P3 | Photo manager: "Ready · 240 KB" on every photo | Fixed: only a photo that is not ready says so |
| UI-06 | P3 | Page titles had three sizes | Fixed on the guide and ranking pages |
| UI-07 | P3 | Edit buttons repeated on every tab of the supplier's own profile; the profile status was shown twice on wide screens; content tabs looked unlike other tabs; the footer broke into two rows on tablets | Fixed |
| UI-08 | P3 | The Filter panel repeats the fields of the date search | Fixed in WP-9.57 for the date. Category, town and event stay in both: the date search needs a date, the panel does not |
| UI-09 | P3 | Empty states and main buttons on the account pages do not share one placement | Fixed in WP-9.57 |
| UI-10 | P4 | Admin rows show all their buttons instead of a ⋯ menu | Not taken: visible buttons are easier to find |

**Not reached in this review:** sending a proposal, closing an inquiry, handling a report, suspending a user and editing categories were not walked through by hand. The automatic tests cover them.
