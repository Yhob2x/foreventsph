# Audit report

Fresh-eyes audit, 2026-12-23. This is the index; the other files hold the detail.

- `FUNCTIONALITY_AUDIT.md`: workflows run through the real screens, and what broke.
- `UX_UI_AUDIT.md`: design and wording findings, per supplier type.
- `TESTING_REPORT.md`: commands, results and what was not tested.
- `2026-12-23-functionality-ux-audit.md`: findings 1 to 42 from the two earlier rounds.

## Result

The five scenarios (customer finds a supplier, caterer joins, venue joins, supplier manages a portfolio, admin moderates) work from start to finish on desktop and phone. No critical (P0) or major (P1) defect was found in this round. Eleven moderate (P2) and four minor (P3) defects were found and fixed.

| # | Severity | Problem | Root cause | Correction |
|---|---|---|---|---|
| 43 | P2 | A price typed as "25,000" was refused with "Please match the requested format" | Price boxes took digits only | Commas and ₱ are accepted, also in proposals |
| 44 | P2 | On a phone, the Edit profile info dialog was wider than the screen and cut off text | The dialog's grid column grew with its widest field | Columns may shrink; "Saved." wraps |
| 45 | P2 | A supplier learned what was missing for review one failed attempt at a time; on a phone the page had no way to the editor | Only the server knew the requirements | The review page lists what is missing, each a link that opens the right section |
| 46 | P2 | "facebook.com/mypage" was refused | The form demanded `https://` | It is added automatically |
| 47 | P2 | A caterer's "What's included" list was shown to customers as "Menu" | Two names for one field | "Menu and inclusions" on both sides |
| 48 | P2 | "birthday", "Kabankalan", "food", "flowers", "event planner" or "kasal" found nobody | Search ignored event types, places and everyday words | They match what suppliers declared. A named category still decides |
| 49 | P2 | A venue was never told where its capacity comes from | It is read from the package's maximum guests | Explained in the package form and the venue details |
| 50 | P2 | The audit log did not say which supplier, photo or account an entry was about | The name was not sent to the page | "About" column, also for deleted records |
| 51 | P2 | After an upload, a second copy of every photo stayed above the gallery | Finished uploads were never cleared | Count and a link to Your photos |
| 52 | P2 | The dashboard's "Next: …" step opened the profile, not the field | No address for a section | Opens the section (`?edit=`) |
| 53 | P2 | No test proved that every admin address refuses other roles (they all do) | Tests covered single endpoints | One test covers all current and future admin routes |
| 54 | P3 | Large empty boxes above catalog services without a photo | Placeholder always drawn | Drawn only beside services that have a photo |
| 55 | P3 | A blank gap in supplier cards without numbers | Space was reserved | Removed |
| 56 | P3 | A support reference under errors people can fix themselves | Shown for every error | Hidden for form errors |
| 57 | P3 | Upload examples were about photographing a couple | Written for photographers | Examples fit any supplier |

## Decided by the owner

- **Home feed order (58, P2).** One supplier uploading 12 photos filled the first screen. The owner chose a diversified chronological feed on 2026-12-23: newest first, with suppliers taking turns within each page. Built and tested. Limit: a page can still belong to one supplier when that supplier has more than 24 of the newest photos in a row; the free plan allows 12.

## Needs the owner

- Paid plans and admin subscription management (Phase 4, OD-04 to OD-07), legal text and privacy contact (OD-11), email (OD-16), domain and hosting (OD-01, OD-09), logo (OD-13).
- Proof with real suppliers and customers. Every result here comes from synthetic data.
