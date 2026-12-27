# End-to-end test report

2026-12-27, WP-9.20, on a Windows computer with sample data only. No real supplier or customer data was used, and the owner's database was not touched.

| Check | Command | Result |
|---|---|---|
| PHP tests | `phpunit`, every test file once, in 9 parallel parts | 1,463 passed, 0 failed |
| Frontend tests | `npm test` | 986 passed, 0 failed |
| Browser tests | `CI=1 npm run test:e2e`, in one run, Edge at 1440 and 360 pixels | 219 passed, 0 failed, 1 skipped (a touch gesture, on desktop only) |
| Style, types, lint, build | `pint --test`, `npm run typecheck`, `npm run lint`, `npm run build` | Passed |
| Migration | Up, down and up again on a throwaway SQLite and a throwaway MariaDB 10.11 database | Passed |
| MariaDB | `SelfServiceApiTest`, `RetentionPurgeTest` and `SearchEngineTest` on the throwaway MariaDB | 35 passed, 0 failed |
| New PHP tests on the old code | `app`, `routes` and `bootstrap/app.php` put back for the run | They fail there, as they should: 20 of 21 in `SelfServiceApiTest` and one in each of the five extended files |

## Journeys

| Person | Journey | Test |
|---|---|---|
| Supplier | Go live step by step | E2E-13 |
| Supplier, customer | Mark dates; customers no longer find the business for them; warning in the inquiry form; pause and resume | E2E-31 (new) |
| Admin | "Needs attention" and the automatic publishing state | E2E-32 (new) |
| Customer | New suppliers on Home, page width | E2E-33 (new) |
| Customer | Search, inquiry with the Messenger handoff, saved suppliers, planner, support | Existing tests, all in the run above |
| Admin | Review, suspend and review request, payments, Content Studio | Existing tests, all in the run above |

Tablet (820 pixels) was checked with screenshots of nine pages, not with automated journeys.

## Not tested

- MySQL 8: only MariaDB 10.11 was available, and only the three files above ran on it. The other tests ran on SQLite.
- Real Google sign-in, Messenger, email delivery, other browsers, real phones, a screen reader, and real users.
- Speed under load.
