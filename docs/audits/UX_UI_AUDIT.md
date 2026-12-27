# UX and UI audit

2026-12-27, WP-9.20. Continues `UX_UI_FRESH_EYE_AUDIT.md`; only new points are here. Looked at in Edge with sample data at 1440, 820 and 360 pixels: Home, supplier search, public profile, supplier Services, Edit profile, Verification, admin Overview and Publication review.

| Point | Before | Now |
|---|---|---|
| Closing time | Deleting was the only way to go offline | "Pause your profile", with what happens in the text and a confirm step. A calm banner has the way back |
| Dates | No place to say "I am booked" | "Dates you cannot take" under Services. Days in a row are one line |
| Customer with a taken date | Found out in the chat | Told under the date field, and can still send |
| Losing typed text | Silent | One question before a reload, a link or Back |
| Second package | Typed again | Copy, opened as a new item named "(copy)" |
| Review texts | Promised that an admin checks every profile | "We check your profile", which is true in both settings |
| Proof already sent | Not shown | Listed on the Verification tab |
| Admin overview | Queues only | What needs a person comes first, in plain words; nothing is shown when all is well |
| Home | New businesses only in a sort order | A row of new suppliers above the work, shown from 4 new businesses |

**Defect found by looking:** the new Home row made the page wider than the screen, because hidden text for screen readers was placed outside the row. Fixed in the shared `ScrollRow`; E2E-33 checks the page width on desktop and phone.

**Accessibility (WCAG 2.2 AA):** new controls use native date fields, visible labels, 44-pixel targets, named buttons ("Copy Gold", "Open June 10 again") and polite announcements. They were checked in code and tests. A test with a real screen reader and with real first-time users was **not** done.

**Kept on purpose:** the Behance profile layout and the 4:3 album grid.
