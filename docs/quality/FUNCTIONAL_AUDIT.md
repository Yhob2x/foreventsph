# Functional audit

Scope: does each part do what the blueprint and the business rules say. Proof is an automatic test, a browser run, or both.

| Area | Proof | Result |
|---|---|---|
| Search, filters, categories, towns, date search | PHP, Vitest, browser | Works |
| Supplier profile, albums, photo viewer, calendar | PHP, Vitest, browser | Works |
| Message to a supplier, limits, repeats, Messenger handoff | PHP, browser. Messenger itself is not opened in tests | Works, after FN-01 and FN-02 |
| Event requests, matching, proposals, messages | PHP, browser | Works |
| Event planner, guests, documents, sharing | PHP, browser | Works |
| Supplier sign-up, verification, publication | PHP, browser. Google is replaced by a stand-in | Works |
| Photos, video links, limits of the plan | PHP, browser | Works |
| Plans, manual payments, receipts, refunds, grace days | PHP, browser. No payment gateway exists (OD-06) | Works, after FN-03 |
| Admin: review, moderation, content, reports, settings | PHP, browser | Works |
| Support tickets, Help, notices | PHP, browser. Email goes to the log | Works |
| Erasing old personal data | PHP | Works, after SE-01 |

## Findings

| ID | P | Finding | Status |
|---|---|---|---|
| FN-01 | P2 | The limits on messages (BR-112) and the repeat check (BR-120) counted `0917…`, `+63 917…` and `917-…` as different people | Fixed: one way to write a number before it is saved. Numbers from abroad keep their country code |
| FN-02 | P3 | The form accepted an email such as `ana@gmail`, which no supplier can answer | Fixed |
| FN-03 | P2 | A full refund left one grace period when the confirmation took longer than a second, because two clock readings were compared | Fixed: one clock reading. The test fails without the fix |
| FN-04 | P3 | A date that bookings filled stays blocked after "events per day" is turned off and on again. The supplier can free it by hand | Fixed in WP-9.57: `own_status` keeps what the business said itself |
| FN-05 | P3 | A search with only a date is not counted in the search report | Fixed in WP-9.57 |
| FN-06 | P3 | A reply in Messages does not set the inquiry to "responded" | Fixed in WP-9.56. The response rate (BR-275) counted replies already |

Numbers that were saved before this change keep their old form. They only matter for the limits of the last 24 hours, so nothing has to be converted.
