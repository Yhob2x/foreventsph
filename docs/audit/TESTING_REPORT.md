# Testing report

2026-12-23, release round: the code of `main` after the second fresh-eyes round plus findings 79 to 81. Windows, from a copy on an SSD.

| Check | Command | Result |
|---|---|---|
| PHP | `php artisan test` (run in parallel parts) | 486 passed, 7548 assertions |
| Frontend | `npx vitest run` in three parts | 319 passed |
| Browser, desktop and phone | `npm run build`, `npm run test:e2e` in four parts, each with its own server and database | 102 passed |
| PHP style, lint, types | `vendor/bin/pint --test`, `npm run lint`, `npm run typecheck` | Pass |
| Production build | `npm run build` | Pass |
| Search, feed, matching, lead rules and proposals on MariaDB 10.11 | Throwaway server, 5 test classes | 55 passed |
| Home feed speed on MariaDB | 12,000 visible photos of 300 suppliers, one request at a time | About 175 ms, 24 different suppliers on page 1 |
| Known vulnerabilities | `composer audit`, `npm audit --omit=dev` | None |

## New tests

- Release round: suppliers take turns across pages, all 12 categories reach the first 12 photos after bulk uploads, no supplier follows itself while others have photos left, a page link from another sort order is refused, a price in another category gives no head start, and the limit for signed-in accounts.

- Second round: `SearchIntentTest` (what about 40 searches must find), `LeadRulesTest` (proposals, budget and guests, publishing, old links, closed categories, spam), and screen tests for unsaved text, saving, errors and filters.

- E2E-13: an empty supplier account to a customer inquiry, as a caterer (desktop) and a venue (phone).
- Every admin API route refuses guests, customers and suppliers.
- Search by everyday words, events and places; audit entries name their subject after deletion; prices and links as people type them; review requirements; menu wording.

E2E-13 found two mistakes in this round's own changes before they were committed: a dialog row 6 px too wide, and an audit log that did not load when it contained a lead.

## Earlier fixes

Findings 1 to 42 were retested through the full suites above, which include their regression tests. They were not all repeated by hand.

## Slow disk

The browser tests need a fast disk. On a hard disk, single requests stalled for up to 16 seconds and 4 to 9 tests failed on 5-second waits, different ones each time. The same files on an SSD: 102 of 102 in 1.6 minutes.

## Not tested

- Real Google sign-in, Messenger, email delivery and photos from real phones.
- iPhone Safari and Android browsers. "Phone" here is Edge at 360 px.
- Many visitors at once, and any production server.
- One Vitest worker crashed now and then on this computer (Windows code 3221226505). The affected files passed when rerun, and the final run had no crash.
