# Admin UX audit

Date: 2027-01-02. Result after the independent review: **P0 0, P1 1 (A1), P2 0, the rest P3 or P4.** A2, A3 and A4 were claimed as P2 and lowered to P3: the table still scrolls and the button names the state (A4), the log is complete (A3), and the case is rare and the written note holds the truth (A2). A6, A7, A8, A10, A12 and A13 are P4.

A1 was replayed from the start by the lead auditor: a new ticket moved the Overview from "1 waiting" to "Nothing waiting" after an admin only opened it.

**A2, smaller fix:** the server already files "suspend" as Actioned for a supplier that is suspended already (`app/Services/Moderation/ContentReportService.php`). Only the button is missing.

> Screenshot names in `code style` or plain text belong to the full working set (over 400 files), which was not committed. Linked screenshots are in [screenshots/](screenshots/). Paths without a folder are relative to `resources/js/`. All data and photos are synthetic test fixtures.

Viewed at 1440, 1280, 1024, 768 and 390. Queue items were created through the real supplier and customer pages. Source was read only after the browser work.

## Verdict
One admin can run this. The Overview answers "what needs me" first, decisions are explained in plain words, nearly every risky action has a confirmation with its real consequence, and almost everything is in the audit log. Two queue rules break that trust: a support ticket leaves the queue when it is opened rather than when it is answered, and a report handled from the business page can only be closed as "Dismissed".

## Clicks for the three most frequent jobs (from Overview, 1440)
| Job | Clicks | Notes |
|---|---|---|
| Publish a profile | 4 (6 with the two Facebook and Messenger checks the page asks for) | Card, Inspect, Publish, confirm. The next profile opens by itself, so each further one costs 2 (4 with the checks). |
| Approve a verification | 3 (4 with opening the evidence) | Card, Approve, confirm. The only or first submission is already open. Counted up to the confirmation; I did not press the last button. |
| Confirm a payment | 5 plus typing the reference number | Card, View receipt, close, Confirm, confirm. See A5. |

"Most frequent" is my assumption; the fixtures hold no usage data.

## Findings

### A1. Opening a support ticket removes it from the queue, although nobody answered. P1, Defect
- **Route / user:** /admin/support, /admin. Admin; the customer or supplier suffers.
- **Evidence:** I sent tickets as two customers. Each time the Overview showed "Customer support 1 waiting". I opened the ticket, typed nothing and left. The badge went away, Overview said "Nothing waiting", and the default tab said "Nobody is waiting for an answer." The tiles on the same page still showed "Unassigned 1" (then 2). Reproduced twice, with two tickets. Shots: admin-support-390, admin-support-lost, [overview](screenshots/A01-overview-1440.webp).
- **Problem:** "Needs an answer" really means "not opened yet". Reading and answering are treated as the same thing.
- **Impact:** Any interruption loses a ticket. From the code, the customer is at the same moment told "We are looking at your support ticket", and the queue reminder command uses the same rule, so nothing brings it back. It stays only under Unassigned or All.
- **Fix:** Count status Open in "needs an answer". In progress can stay out, because an admin chooses it on purpose. Update the tests that pin this rule.
- **Complexity:** S. **Outcome:** A ticket leaves the queue only when it is answered, put in progress or resolved.
- **Root cause:** app/Models/SupportThread.php:81-85 (scope counts only New, WaitingForAdmin and unread); app/Services/Support/SupportService.php:179-184 (opening marks read and moves New to Open); app/Console/Commands/RemindAdminQueues.php:39.

### A2. A report handled through "Review business" stays open and can then only be dismissed. P3 after review (claimed P2), Defect
- **Route / user:** /admin/reports, then the business review page. Admin.
- **Evidence:** I opened a report, used its "Review business" link, and suspended the business with a reason. Back in Reports the item was still Open, now marked "Supplier suspended", and the only button left was "Dismiss". Its dialog says "Nothing changes for the person reported". I dismissed it with the note "Handled: supplier suspended" and it was filed under Dismissed. The stale open state was seen twice (two separate suspensions); the dismissal was done once. Shots: [report](screenshots/A02-report-1440.webp), admin-report-dismissed.
- **Problem:** The careful path (inspect first, then act) gives a wrong record. The same gap applies when the admin only asked the supplier to correct something: the choices are Dismiss or take the whole business offline.
- **Impact:** Upheld reports are recorded as unfounded, so the history cannot be trusted for repeat offenders, and the item is handled twice.
- **Fix:** Add one decision, "Mark as handled", which stores Actioned with the admin note and changes nothing else. Show it on every open report.
- **Complexity:** S to M. **Outcome:** Actioned means upheld, Dismissed means unfounded.
- **Root cause:** resources/js/pages/admin/reports.tsx:86-93 (buttons offered); app/Services/Moderation/ContentReportService.php:103 and 136 (Actioned only through its own actions).

### A3. The audit log cannot be searched by business, and "opened" entries bury decisions. P3 after review (claimed P2), Defect
- **Route / user:** /admin/audit-logs. Admin.
- **Evidence:** To answer "what happened to Rival Studio?" I found filters for action code, actor and dates, but none for the About column. Typing "Rival" in the first field returned "No audit events match these filters." Of 29 events, 11 were views or searches ("Profile opened for review", "Verification opened for review", "Account opened", "Users searched"). Shot: [audit log](screenshots/A03-audit-1440.webp).
- **Problem:** The commonest question, about one business, needs paging 50 rows at a time. The first filter asks for a code such as supplier.verification. Support ticket rows show "—" under About, so the ticket cannot be identified.
- **Impact:** Slow answers to complaints and disputes. Who, what and why are recorded well, but hard to reach.
- **Fix:** Add one "Business or person" filter; add a "Hide views and searches" option, on by default, without deleting any entry; show the ticket number under About. Rename "Action code" to "Action".
- **Complexity:** M. **Outcome:** One search gives the history of one business.
- **Root cause:** app/Http/Controllers/Api/Admin/AuditLogController.php:54-76 (filters are action, actor, from, to); resources/js/pages/admin/audit-logs.tsx:60 onward.

### A4. Between 768 and about 1024 the action buttons cover the Status column. P3 after review (claimed P2), Defect
- **Route / user:** /admin/taxonomy/categories, /admin/taxonomy/event-types, /admin/suppliers. Admin on a small laptop or tablet.
- **Evidence:** At 1024 the headers Order and Status are visible but the cells below are behind Details / Edit / Deactivate / Delete. Measured overlap: Order 56 px, Status 137 px; on event types 47 and 128 px; on Suppliers the Submitted date is covered by 91 px and reads "2 Jan" at 768. Seen at 768 and 1024; 1280 is fine. Shots: admin-cat-1024, [categories at 768](screenshots/A04-categories-768.webp), admin-sup-768.
- **Problem:** It looks as if the value is missing. Nothing shows that the table scrolls sideways.
- **Impact:** The admin cannot see whether a category is active while choosing Deactivate or Delete.
- **Fix:** Drop the "URL name" column below xl (it is in the Edit dialog) and let the action buttons wrap below xl. Add a left border to the fixed column.
- **Complexity:** S. **Outcome:** Status is readable at every width.
- **Root cause:** resources/js/components/admin/data-table.tsx:60-61 (fixed right column, md:flex-nowrap).

### A5. Payment: the receipt is hidden exactly when its number must be typed. P3, Defect
- **Evidence:** The supplier's reference is optional. Without it, the Confirm dialog requires "Reference number on the receipt", but the receipt opens in another dialog that must be closed first. Shots: admin-receipt, admin-dlg-pay-Confirm.
- **Impact:** The admin memorises a 13-digit number; typing errors weaken the duplicate-receipt check.
- **Fix:** Show the receipt picture inside the Confirm dialog. This removes 2 of 5 clicks and keeps the control.
- **Complexity:** S. **Root cause:** resources/js/pages/admin/payments.tsx:199 and 238-243.

### A6. Automatic publishing turns on with one click and no confirmation. P4 after review (claimed P3), Defect
- **Evidence:** "Turn it on" took effect at once, with no dialog (I turned it off again the same way). Every smaller action I tried, such as deleting a search word, asks first. Shot: admin-nodlg-auto-on.
- **Impact:** A mis-click removes the manual check for new profiles. It is reversible, explained beside the button and logged, hence P3.
- **Fix:** Use the existing confirm dialog for turning it on only. **Complexity:** S. **Root cause:** resources/js/components/admin/system-attention.tsx:64.

### A7. Publication review and Suppliers are the same screen twice. P4 after review (claimed P3), needless workload
- **Evidence:** Both menu items have the same icon, the same seven status filters, the same table and the same review view. Suppliers adds four filters. Shots: admin-pub-1440, adm1-admin_suppliers-1440.
- **Impact:** Two places to look for one business.
- **Fix:** Keep Publication review as the pending queue only, without the other status filters, and link to Suppliers for the rest. **Complexity:** S. **Root cause:** resources/js/pages/admin/suppliers.tsx:5; publication-queue.tsx:44-49 and 381.

### A8. One new business is reviewed in two places. P4 after review (claimed P3), needless workload
- **Evidence:** Sample Studio sent its profile and its evidence together. I got two queue items, each showing the same Facebook link and the same duplicate warning. The only bridge is one link from verification to the profile. Shots: admin-verif-1440, admin-pub-inspect.
- **Fix:** On the profile review, when evidence is pending, show a link "Evidence is waiting too: review it" beside the decision buttons. Keep the two decisions separate. **Complexity:** S. **Root cause:** publication-queue.tsx (SupplierReview, from line 77).

### A9. Keyboard focus is lost after a decision. P3, Defect
- **Evidence:** After requesting information, suspending, confirming a payment, sending a support reply, and publishing the last item, focus was on the page body. When another profile follows, focus correctly moves to its name.
- **Impact:** Keyboard and screen-reader users start again at the top. A message does announce the result.
- **Fix:** Move focus to the page heading whenever the acted-on element disappears. **Complexity:** S. **Root cause:** the dialogs return focus to a button that no longer exists; the good pattern is already used in publication-queue.tsx.

### A10. The publish decision is far below the fold. P4 after review (claimed P3), Preference
- **Evidence:** Publish sits at 1724 px at 1440 and 2523 px at 390 for a nearly empty profile. The Badges block, mostly "Not earned", comes before the decision. Shots: admin-pub-inspect, admin-pubi-390.
- **Fix:** While a profile is pending, hide the Badges block, and show at most three duplicates with "Show all". **Complexity:** S. Keep the Facebook check directly above Publish.

### A11. "Back to list" from a report goes to the wrong list. P3, Defect
- **Evidence:** Reports, Review business, Back to list leads to /admin/publication-review, not to Reports. The browser's Back button works.
- **Fix:** Carry the origin in the link, or use browser history. **Complexity:** S.

### A12. Overlapping names in Promote. P4 after review (claimed P3), Preference
- **Evidence:** "Best of foreventsPh", "Best of the month", "Rankings review" and "Featured (paid)" are four neighbouring items. Supplier spotlight ("Editor's picks") is hidden inside Best of foreventsPh. Best of foreventsPh sends the admin to Publication review to add photos, and its empty state has no button. "Review requests" sounds like customer reviews, but means appeals. "Plans", "Event plans" and "Payments" sit in two groups, and price plans are under "Suppliers and users".
- **Fix, labels only:** "Home picks", "Monthly photo ranking", "Ranking abuse checks", "Appeals", "Price plans". Put Price plans next to Payments. **Complexity:** S. **Root cause:** resources/js/layouts/admin-layout.tsx:10-61.

### A13. The menu is long and its end is not visible. P4 after review (claimed P3), Preference
- **Evidence:** There are 28 menu items in six groups. At 1440x900 the list stops at Users, with no sign that nine more follow (Inquiries to Audit logs). The current item is scrolled into view, which is good.
- **Fix:** Collapse Promote and Lists by default, remembering the choice, or add a fade at the cut edge. **Complexity:** S.

### P4, optional
- **A14.** Support shows nine number tiles below the list; most repeat the filters. Keep Unassigned and the two averages.
- **A15.** Payments shows twelve months of ₱0 before there is income. Start at the first month with income.
- **A16.** "Icon name (optional)" in the category form expects an internal icon name as free text (taxonomy-form-dialog.tsx:165). KPI labels with arrows ("Trial → paid", month "2027-01") read like code.

## Keep
- Overview order: system problem, waiting work, figures. Queues with work become cards; empty ones shrink to a line; menu badges match. When counts fail it says "Count not available", never a false "All done".
- Suspend and reinstate: the reason is required, the admin is told the supplier will read it and must not name the reporter, and the owner sees exactly that reason with "Ask for a review". Reinstating cleared the appeal.
- Dialogs that state real consequences: "12 suppliers lose this category in search. 11 go offline completely until they choose another."
- Delete is offered only for unused categories. Opening a town needs a reason and two ticked confirmations.
- Message suppliers shows "This will email 20 people" before sending.
- Publication review opens the next profile by itself. The duplicate warning and the Facebook check are useful.
- Filters are in the URL and survive reload; on Suppliers they also survived Back.
- A failed payment confirmation keeps the dialog, the typed number and a clear message.
- Figures explain their base ("Shown from 5 inquiries; 2 so far") and say "Not enough data". I found no decorative charts. The four report tabs under one menu item work.
- Tables become labelled cards at 390. Status always has words as well as colour.
- axe found nothing in the 27 dialogs, menus and open views I scanned.
- Admin sign-in names the problem and puts focus in the email field.

## Not tested
- Two-factor setup and the code step: no session or secret for an account that must use it. /admin/two-factor sends this account to Overview.
- Final approval and revocation of a verification; rejecting a payment; refunds; ending a plan; sending the mass email (each opened or reached, not completed).
- Event requests, event plans, guides and content posts with items in them; best of the month with data; ranking flags; market and search reports with data.
- Long queues with many pages, two admins on one item, a plain "admin" role with fewer permissions, real screen readers, real receipts.

