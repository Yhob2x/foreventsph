# Functionality audit

2026-12-23. Each workflow was run in a browser against the real app and a throwaway database, at 1440 and 360 px. Google sign-in and Messenger were stubbed. Numbers refer to `AUDIT_REPORT.md`.

| Scenario | Steps run | Result |
|---|---|---|
| A. Customer finds a birthday photographer in Kabankalan | Search "birthday photographer in kabankalan" → supplier → photos, services, about → inquiry | Works. Searching only an event or place found nothing (48, fixed) |
| B. Caterer joins | Category step → profile, links, area, details → service per head → package → 6 photos → review → admin publishes → search → inquiry → supplier inbox | Works. Fields are cuisine, service style and menu, none about photography. 43, 45, 46, 47, 51 fixed |
| C. Venue joins | Same path on a phone, with setting, facilities, venue type and guests | Works. "Up to 200 guests" shows on card and profile. 44, 49 fixed |
| D. Supplier manages portfolio and plan | Six photos uploaded and plan limits shown, by hand; captions, order, hide and delete by automated tests | Works. **Changing to a paid plan does not exist yet** (Phase 4) |
| E. Admin reviews and moderates | Queue → inspect → publish; remove a photo with a reason; audit log | Works. The log did not name its subject (50, fixed) |

## Second round: failures and edge cases

About 20 browser scenarios with lost connections, slow answers, two tabs, two businesses, and items changed elsewhere, plus about 125 searches run against the API. Broken and fixed: 59 to 72, 74, 76, 77. Sound: double clicks, retry after a failed upload, album and cover handling, switching between businesses, verification and publication with a rejection in between, reports, account settings, sign-out in another tab.

## Also opened

All 13 admin pages behind sign-in, the supplier tabs, and the customer's account, saved, inquiries, event request and notification pages. No sideways scroll and no console errors.

## Permissions

Each of the admin API routes was called as a guest (401), a customer (403) and a supplier (403). Requests that need no account are sign-in, password reset, inquiries, reports, and view or contact counts.

## Limits

- Registration itself needs a real Google account; its server side is covered by PHP tests. The browser journey starts right after sign-up.
- The permanent browser test leaves out the photo upload, because it would leave files behind. The upload was run by hand in this audit and is covered by PHP tests.
