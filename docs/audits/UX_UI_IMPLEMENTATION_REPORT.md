# UX/UI implementation report

_2026-12-25, work package WP-9.1, branch `ux-fresh-eye`. Findings: [audit](UX_UI_FRESH_EYE_AUDIT.md). Checks: [test report](END_TO_END_UX_TEST_REPORT.md)._

## 1. In short

The core journeys already worked. This work makes them say what happened, what is waiting and what comes next, and makes phones a first-class way to use the site. It fixes every problem rated High in the audit and most of the smaller ones.

No database change, no new package, no new route, no change to permissions, prices, ranking or matching. The API gained three read-only values (section 6). Nothing was pushed, merged into `main` or deployed.

## 2. Before and after

Synthetic test data; the pictures inside the pages are drawings.

**A supplier's profile on a phone: the work starts on the first screen**

![Supplier profile on a phone, before and after](images/supplier-profile-phone.png)

**Supplier dashboard on a phone: unread messages come first**

![Supplier dashboard on a phone, before and after](images/supplier-dashboard-phone.png)

**Customer account: a menu, what needs attention, the next event**

![Customer account, before and after](images/customer-account.png)

**Admin overview: work first, empty queues in one line, recorded figures**

![Admin overview, before and after](images/admin-overview.png)

## 3. What changed for each person

**Visitors and customers**
- Account pages share one menu and open with new offers, messages, notices and the next event.
- "Ask for offers" replaces "Plan an event" for the request form. The form has service tiles, three groups, errors at the field and an end screen with next steps.
- Search and filters stay in reach. Filters in use show as chips that can be removed.
- Two suppliers or offers fit side by side on a phone.
- An inquiry's messages start with what the customer wrote. The inquiry dialog says that the supplier gets it on foreventsPh.
- Checklist tasks no longer need a group. Rankings start with suppliers, not rules.

**Suppliers**
- Photos can be put in order by mouse, touch or arrow keys. A failed save puts the order back.
- Uploads show progress; each failed file has its own reason and "Try again".
- An open inquiry and the reply being typed stay when the list refreshes.
- Unread messages show in the tab badges and in "What's next".
- A suspended business sees why, what it can do, and that it should not send money.
- The checklist is honest about optional details. Leads is in the menu.

**Administrators**
- The overview shows waiting work first. After a decision the next item opens.
- A suspended business, or one with a removed photo, can be opened in Publication review again.
- Confirmations for actions with real effect; a message after each save.
- Filters stay after Back. Audit changes are readable. Row actions stay in view in wide tables.

## 4. Shared parts

| Part | Use |
|---|---|
| `lib/toast.ts`, `components/ui/toaster.tsx` | One place for short messages. Read aloud, kept while pointed at or focused, moved to the top while a dialog is open |
| `components/ui/chip.ts` | One look for filter buttons |
| `components/public/account-layout.tsx`, `account-overview.tsx` | Customer account menu and start page |
| `components/supplier/photo-order.tsx` | Ordering by mouse, touch and keyboard |
| `components/supplier/offline-banner.tsx` | Explains a suspended business on every tab |
| `components/admin/stat-tile.tsx`, `status-chips.tsx`, `lib/admin/use-list-params.ts` | Figures, filters and filters-in-address for admin lists |
| `ActiveFilters` in `components/public/discovery.tsx` | Removable filters in use |
| `PhoneLabel` in `components/public/supplier-comparison.tsx` | Labels inside comparison cells on phones |
| `lib/admin/format.ts` | One date format on every page, "20 Dec 2026" |

In `resources/css/app.css` a grid child can no longer widen its page; this removes a whole class of sideways scrolling on phones.

## 5. Loading, motion and feedback

- The profile skeleton matches the new phone layout, so nothing jumps.
- Motion stays between 100 and 250 ms and only explains a change. No scroll effects, bouncing, page transitions or animation library were added, following the project's motion guide.
- Saving or sending while offline fails at once with a clear message, and keeps what was typed.

## 6. API additions

All are read-only values in existing answers, limited to people who could already open the data:

- `GET /me/inquiries`: `message`, the customer's own text. An earlier test kept this field out of the list; it was changed on purpose, because the text belongs to the reader and their data export already contains it.
- `GET /supplier/businesses/{supplier}/inquiries` and `…/leads`: `meta.unread_messages`.

## 7. Not done, and why

Owner decisions are in section 8 of the audit. In addition:

- The account overview looks for offers in the five newest open requests only (marked `shortcut:` in the code).
- A duplicate category name is refused in the admin form, not in the API.
- Table headers do not stay in view while scrolling, because wide tables scroll sideways.
- A new supplier still sees several "next step" places at once.
- A date inside a promo design ("Until December 31, 2026") keeps its long form, because it is part of the picture.

## 8. Commits

Branch `ux-fresh-eye`, based on `main` at `b54ddf9` (WP-8.5). Every commit starts with `WP-9.1:`. List them with `git log --no-merges main..ux-fresh-eye`; see the files with `git diff --stat main..ux-fresh-eye`.

| Commit | Subject |
|---|---|
| `3c842f0` | shared feedback messages and one filter button style |
| `46be117` | a supplier's work starts on the first phone screen |
| `eb59747` | the profile's loading shape matches its new phone layout |
| `5f66494` | one menu and an overview for customer accounts |
| `13f6d1a` | "Ask for offers" says what the request form does |
| `e485c94` | filters stay in reach and long lists start sooner |
| `6b1aceb` | larger touch targets, one date format, clearer next links |
| `469b27b` | drag photos into order, clearer uploads and albums |
| `10d0d19` | honest profile checklist, suspended banner and quieter actions |
| `61d597f` | supplier pages easier to use on phones |
| `c9e9d08` | phone filters lead back to the results, tasks need no group |
| `cdb765b` | keep a reply being typed, and show a chosen lead on phones |
| `f2d04cc` | album photos, deep links and plan message land in the right place |
| `75a5312` | account pages no longer scroll sideways on phones |
| `ed6ea79` | "Ask for offers" in the footer, account link in the menu |
| `828af4c` | open a business in review when its photos are offline |
| `5bf2f5b` | admin review queues go on with the next waiting item |
| `d6cc349` | admin overview shows waiting work and real figures first |
| `94243f2` | clear confirmation and feedback on admin lists, plans and rankings |
| `03b8218` | no next steps on a suspended dashboard |
| `c81e969` | a message stays clear of an open dialog and does not close it |
| `a2cbdc5` | opening Leads keeps new messages marked new |
| `2f77429` | one date format everywhere |
| `b397ac9` | fixes from a fresh look at the finished pages |
