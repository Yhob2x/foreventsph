# 10. End-to-end test report

> **Update, 30 December 2026 (WP-9.32):** L-26 is fixed and the limit of E2E-19 is 180 seconds. The repeated run is in document 14. The original finding stays below as it was written. See [document 14](14_REMEDIATION_REPORT.md).

**Result:** every automated check passes, with one real but small defect found (L-26). Eleven browser tests failed in the first run. Each one was investigated and is accounted for below.

All tests ran on a separate copy of commit `815aaf9` with its own databases. The project's files, database and running servers were not used.

## Summary

| Suite | Total | Passed | Failed at the end | Skipped |
|---|---|---|---|---|
| PHP on SQLite | 1,519 | 1,519 | 0 | 0 |
| PHP on MySQL 8.0.46 | 1,519 | 1,519 | 0 | 0 |
| Frontend unit tests (Vitest) | 1,014 | 1,014 | 0 | 0 |
| Browser tests (Playwright), desktop and phone | 224 | 223, see below | 0 | 1 |
| Page probe (widths and accessibility) | 45 pages | 45 completed | 0 | 0 |
| Type check, production build, PHP style | 3 | 3 | 0 | 0 |
| Lint | 1 | Warnings only | 0 | 0 |

The skipped test is a phone swipe test, which skips itself on desktop.

## Browser tests in detail

First run: 212 passed, 11 failed, 1 skipped. Three test servers ran at once on a busy computer, and ten of the eleven failed because the whole journey reached its time limit.

| Test | First run | Next step | Conclusion |
|---|---|---|---|
| E2E-10 accept a proposal | Failed on both | Passed alone, unchanged | Slow computer |
| E2E-11 and 12 pay for Pro, confirm, feature | Failed on both | Passed alone, unchanged | Slow computer |
| E2E-13 new supplier to first inquiry | Failed on both | Passed alone, unchanged | Slow computer |
| E2E-17 collaborators | Failed on both | Passed alone, unchanged | Slow computer |
| E2E-19 event planner | Failed on both | Reached the last steps alone, then hit 120 seconds. Passed on both in a little over a minute with a longer limit | Limit too tight for a slow computer |
| E2E-20 event organizer | Passed on desktop, failed on phone | Failed on both alone. Traced to the form being sent before its lists had loaded. Passed on both once the test waited for the lists | Real defect L-26, and a race in the test |

E2E-19 and E2E-20 therefore passed only in changed copies of the test, not in their committed form. Eight of the eleven passed unchanged.

**Recommended:** fix L-26, which also makes E2E-20 stable, and raise the limit of E2E-19 to 180 seconds.

## Journeys covered

| Journey | Covered by |
|---|---|
| Guest browses, searches, filters, sends an inquiry | Browser and PHP |
| Customer asks for offers, compares, accepts, withdraws | Browser and PHP |
| Customer plans, shares and copies an event plan | Browser and PHP |
| Supplier starts from nothing and gets a first inquiry | Browser and PHP |
| Supplier answers a lead, sends a proposal, is told the result | Browser and PHP |
| Supplier pays, admin confirms, business is featured | Browser and PHP |
| Admin reviews, hides, approves, moderates | Browser and PHP |
| A failed request shows a message and can be retried | Browser |

## Extra checks by hand

| Check | Result |
|---|---|
| Same inquiry sent twice | Two inquiries were saved: M-01 |
| Six people behind one address | The sixth was refused: H-06 |
| Form without a CSRF token | 419, correct |
| Missing name, no contact, past date | 422, correct |
| Guest opens account, supplier or admin page | Sent to sign in, correct |
| Keyboard use of the profile and inquiry window | Correct |

## Blocked: could not be tested

| Item | Reason |
|---|---|
| Google sign-in with a real account | No Google client in the test copy |
| Real email delivery | No real mail was sent, by rule |
| Google Drive photos | Needs real credentials |
| A real Messenger conversation | External service |
| A real GCash payment | Not allowed in this audit |
| Production server: HTTPS, backups, monitoring, many visitors at once | It does not exist yet |

## Dependency checks

`composer audit`: no advisories. `npm audit`: one moderate advisory in a build tool (L-17).
