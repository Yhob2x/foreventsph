# Regression report

2 January 2027, branch `wp-9.55-release-candidate`, one Windows computer, throwaway databases. The owner's database was not touched.

| Check | Command | Before | After |
|---|---|---|---|
| PHP on SQLite | `php artisan test`, run in eight parts | 1,657 of 1,657 | 1,661 of 1,661 |
| PHP on MySQL 8.0.46 | The same tests, eight parts | Not run | 1,661 of 1,661 (see note 1) |
| Frontend | `npm test` | 1,075 of 1,075 | 1,082 of 1,082 |
| PHP style, lint, types, build | `vendor/bin/pint --test`, `npm run lint`, `npm run typecheck`, `npm run build` | Passed | Passed |
| Browser, desktop and phone, in one run as in CI | `npm run test:e2e` | 240 passed, 2 skipped (in parts) | 242 passed, 2 skipped |
| Packages | `composer audit`, `npm audit` | 3 low, development only | The same |
| Page sweep: errors, sideways scrolling, axe | Own script, 93 page views, 375 and 1440 px | No fault | No open fault (see note 2) |

The two skipped browser tests are skipped by design: each belongs to one screen size only.

**Notes**

1. MySQL ran before the corrections of the independent review. Those changed how a mobile number is written, some screens and two assertions, and no query. They ran on SQLite. CI runs MySQL again at the next push.
2. Pages that redirect or answer 404 on purpose are not faults. The sweep found labels that did not match their visible text on four kinds of links; they were corrected and those pages checked again.

## Failures on the way

| What failed | Cause | Done |
|---|---|---|
| E2E-35, new | The test opened an address that does not exist | Test corrected, passes in both sizes |
| E2E-11 and 12, payments | Time limit, while MySQL, a second browser suite and a reviewer used the same computer | Nothing changed. Passed alone in 11 seconds, and in both full runs after that |
| Five frontend tests | A space added to every tab, also those without a count | Code corrected; one test helper now ignores the space |

## New tests

Limits for every way to write a number, full email address, refund after a slow confirmation (fails without the fix), erased calendar notes, titles from the server, unit of a price in the admin review, filters kept while a list fails, focus after the date search, refused payment on Plan, next step for more proof, and E2E-35 for the Back button.

Not every new test was run against the old code. Proved that way: the refund test and, by hand in the browser, the Back button.

## Not tested

Real email, Google sign-in, Messenger, Google Drive, payment, a real server, a real phone, iOS, a screen reader, many visitors at once.
