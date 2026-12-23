# Testing report

2026-12-23, local branch `ux-audit`, Windows, final code of the fresh-eyes round.

| Check | Command | Result |
|---|---|---|
| PHP | `php artisan test` (run in parallel parts) | 464 passed, 7182 assertions |
| Frontend | `npx vitest run` in two parts | 302 passed |
| Browser, desktop and phone | `npm run build`, `npm run test:e2e` | 102 passed |
| PHP style, lint, types | `vendor/bin/pint --test`, `npm run lint`, `npm run typecheck` | Pass |
| Production build | `npm run build` | Pass |
| Search, feed and audit log on MariaDB | Throwaway server, 3 test classes | 28 passed |
| Known vulnerabilities | `composer audit`, `npm audit --omit=dev` | None |

## New tests

- E2E-13: an empty supplier account to a customer inquiry, as a caterer (desktop) and a venue (phone).
- Every admin API route refuses guests, customers and suppliers.
- Search by everyday words, events and places; audit entries name their subject after deletion; prices and links as people type them; review requirements; menu wording.

E2E-13 found two mistakes in this round's own changes before they were committed: a dialog row 6 px too wide, and an audit log that did not load when it contained a lead.

## Earlier fixes

Findings 1 to 42 were retested through the full suites above, which include their regression tests. They were not all repeated by hand.

## Not tested

- Real Google sign-in, Messenger, email delivery and photos from real phones.
- iPhone Safari and Android browsers. "Phone" here is Edge at 360 px.
- Many visitors at once, and any production server.
- One Vitest worker crashed now and then on this computer (Windows code 3221226505). The affected files passed when rerun, and the final run had no crash.
