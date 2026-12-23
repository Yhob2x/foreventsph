# Supplier workspace and admin UX pass

2026-12-23. Branch `ux-workspace`. Front end only: no migration, no API or PHP change, no new dependency.

**Scope.** The supplier workspace (profile editor, Manage photos, Services, Verification, Dashboard) and the admin area. The public pages, photo viewer, header, profile tab scroller, account pages and supplier Inquiries and Leads are covered by the parallel `ux-motion` branch (`docs/audit/UX_UI_AUDIT.md`, `MOTION_DESIGN_GUIDELINES.md`) and were not touched here.

**Method.** Full-page screenshots of every supplier and admin page at 1440 and 360 px from the browser-test fixtures (synthetic data), reviewed by independent reviewers against `docs/UI_UX_GUIDELINES.md` and the motion proposal, each finding confirmed in the code. Three rounds: review, fix, screenshots again. The "Rea" evaluator named in the request does not exist in this environment, so it was not used.

## Fixed

Supplier workspace:
- Profile checklist sits in the page flow on phones instead of covering the side buttons; light shadow, 44 px items, focus rings.
- Empty Work tab: "Add photos" is the one primary button.
- Edit profile dialog: sticky title with Close, so opening it at a section (`?edit=`) keeps Close reachable; the target heading stays below the header and shows no focus box.
- Work tiles: grey placeholder before the photo loads, 1.02 hover scale and a light wash (200 ms, off with reduced motion). Share stays visible.
- Manage photos: no cards inside the card; per photo one row for Edit details, Hide and Share, one row for the order arrows and Delete.
- Verification: status as a badge in sentence case; the evidence form only when it can be submitted; evidence items split by lines; 44 px buttons.
- One field style for native selects and textareas (`components/supplier/field-class.ts`), matching `Input`; the "based in" select no longer overflows at 360 px.
- Dashboard sections share one heading style; Services header no longer repeats the business name; the tab divider is hidden on phones.

Admin:
- Deactivating a category, event type or place that suppliers use asks first and says how many suppliers are affected. No reason is sent; the audit entry is unchanged.
- One row saves at a time with "Saving…", and a live notice confirms it.
- Locations: active places first, a total line, the first 20 with "Show all".
- Phone menu shows the number of waiting items; the area badge shows at every width.
- Verification queue: no second empty box; filter above both panes.
- Users list masks emails (`c***@example.test`); the audited View dialog shows the full address.
- Event requests: date fields side by side on phones. KPI tiles two per row on phones.
- Messages: a hint says what is missing while Send is disabled. Audit log: helper text instead of a placeholder.
- Overview: the Manage list only below `lg`, where there is no sidebar. Row buttons share one height.

## Not done, and why

- Email masking is display only: the list API still returns full emails. Masking in the API is a separate change.
- Admin sign-in shows the public header with "For suppliers": the header belongs to the `ux-motion` branch.
- Profile tab scroller on phones gives no sign of more tabs: `profile-layout.tsx` belongs to the `ux-motion` branch.
- Matching limits stay under the event-request queue; locations have no server paging.
- Not checked on screen: filled admin queues (verification, publication and report details), because the fixture queues are empty.
