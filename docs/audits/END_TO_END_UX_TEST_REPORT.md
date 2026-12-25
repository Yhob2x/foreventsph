# End-to-end UX test report

_2026-12-25, work package WP-9.1, branch `ux-fresh-eye`. Related: [audit](UX_UI_FRESH_EYE_AUDIT.md) and [implementation report](UX_UI_IMPLEMENTATION_REPORT.md)._

All tests used synthetic data in throwaway databases on one Windows computer with Microsoft Edge. No real person, supplier or production system was involved.

## 1. Final results

Run on the final code of this branch.

| Check | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | No errors |
| Lint | `npm run lint` | No errors |
| PHP style | `vendor/bin/pint --test` | Passed |
| Build | `npm run build` | Passed |
| PHP tests | PHPUnit, all files, in 8 parallel parts | **1,101 passed** |
| Unit and component tests | `npx vitest run` | **784 passed** in 80 files |
| Browser tests | `CI=1 npm run test:e2e`, whole suite in one run, desktop and phone | **185 passed, 1 skipped** |

The skipped test is a touch swipe, which does not apply to the desktop size.

Before the work, on the starting version: 1,088 PHP tests and 742 unit tests passed.

## 2. Failures on the way, and what they were

| Failure | Cause | Result |
|---|---|---|
| Open jobs test: the supplier saw no new message (desktop) | Two causes. The app opened the first lead by itself and so marked the message read; and the test looked at the text box instead of the sent message | App and test fixed |
| Accepting an offer (desktop and phone), in the first full run | The table cell now also holds a label for phones, so the exact text lookup failed. The app showed "Accepted" correctly | Test fixed, whole suite run again |
| 17 component tests after joining the branches | The message area was mounted twice in tests | Tests fixed |
| "Server error 500" in some parallel runs | Several PHP servers shared one folder for compiled pages, or one SQLite file was locked. Not seen with one server | Test setup changed; nothing to fix in the app |

## 3. Workflows done by hand in a browser

Done with short scripts that click and type like a person, plus the independent reviewer. "Sizes" are screen widths in pixels.

### Customer

| Workflow | Sizes | Result |
|---|---|---|
| Discover, filter, no results, clear, open a profile, Back keeps filters and place | 390, 1440 | Works |
| Save a supplier; remove it and undo | 390, 1440 (undo at 1440) | Works |
| Compare two saved suppliers | 360 | Works; both columns fit |
| Send an inquiry, find it again, see own text, write a message | 390, 1440 | Works |
| Send a message without a connection | 390 | Clear error at once, text kept |
| Ask for offers: empty form, lost connection, send, open and accept an offer | 390, 1440 | Works |
| Plan: create, checklist, budget, guest, program, invite link, publish, open as guest | 390, 1440 | Works |

### Supplier

| Workflow | Sizes | Result |
|---|---|---|
| New business: category, area, Facebook Page, service, photo, submit for review | 390 | Works |
| Edit profile, unsaved-changes question, reload, logo | 390 | Works |
| Upload with one failure and a retry; too large; wrong type | 390 | Works |
| Photo order by mouse, touch and keys, kept after reload; failed save restores it | 390, 1440 | Works |
| Album: create, add photos, cover, delete | 390 | Works |
| Answer an inquiry; open a lead; choose photos and send an offer | 390, 1440 | Works |
| Ask for a paid plan | 390 | Works; payment is confirmed by an admin |

### Administrator

| Workflow | Sizes | Result |
|---|---|---|
| Verification: approve, reject, ask for information, revoke | 390, 1440 (approve on desktop; reject and revoke on phone) | Works |
| Publication: publish, reject, remove and restore a photo, suspend | 390, 1440 | Works |
| Reinstate a suspended business | 390, 1440 | Sent; the script did not confirm the message. Covered by automated tests |
| Reports: dismiss, remove a photo | 390, 1440 | Works |
| Payments: confirm and reject | 390, 1024, 1440 | Works |
| Price change, then seen on the supplier's plan page | 390, 1440 | Works |
| Categories, places, starter lists, featured, monthly best, rankings | 390, 1440 | Works |
| Find, suspend and reinstate a user; email a supplier | 390, 1024, 1440 | Works |

## 4. Pages, sizes and accessibility

All 85 pages were opened at 360, 1024 and 1440 px on the final build, and at 390 and 768 px one round earlier.

- No page scrolls sideways. No script error.
- One server error appeared twice in total, from the locked test file described in section 2.
- Contrast: nothing under the WCAG AA ratio that the script can measure. Text on photos cannot be measured.
- Focus: 12 Tab steps on every page at 390 and 1440 px. Every reported missing ring was checked and is drawn on the surrounding box or the date part.
- One remark is left as it is: on a suspended business the warning heading comes before the page title, because it is the first thing to know.

## 5. Not tested

- Google sign-in and real Messenger. Neither works on a local test computer.
- A real phone, a real screen reader, iPhone photo files (HEIC), Safari and Firefox.
- In a browser by hand: refund, supplier spotlight, category details, matching limits, editing and deleting a package, and asking for a review of a suspension. Several of these have automated tests.
- Speed under real load. Only page loading with a 3-second delay was tried.
- Real data. The project's rule is to prove each loop with real, owner-approved data; that is still open for the owner.
