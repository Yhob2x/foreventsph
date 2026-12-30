# 08. Database and API audit

> **Update, 30 December 2026 (WP-9.33):** the remaining findings that code can fix were handled. See [document 15](15_REMEDIATION_REPORT_2.md) for each one, and for what was left and why.

**Result:** sound. The full PHP suite passes on a real MySQL 8.0.46 server, not only on the SQLite database used by continuous integration. No missing foreign key or unsafe money operation was found.

## What was run

| Check | Result |
|---|---|
| All 104 migrations and the seeders on an empty MySQL 8.0.46 database | Pass, 63 seconds |
| Migrations up and down (`SchemaTest`) on MySQL | Pass |
| 1,519 PHP tests on SQLite | Pass. Six failed when four groups ran at the same time and shared a folder; all six passed alone |
| 1,519 PHP tests on MySQL 8.0.46 | Pass |

## Database

| Topic | Assessment |
|---|---|
| Money | `DECIMAL(12,2)`, never floating point |
| Relationships | Foreign keys throughout |
| Allowed values | PHP enums and MySQL checks |
| Critical operations | Transactions and row locks for payments, proposals, publication and verification |
| Images | Only paths are stored |
| Seed data | 13 categories, 60 locations, 8 event types, 6 consent texts, 2 plans, 9 settings, 51 promo templates, and no users |
| Unused indexes | The full-text indexes are not used by the present search |

## API

| Topic | Assessment |
|---|---|
| Structure | One API at `/api/v1`, on the same origin, with session cookies |
| Errors | Consistent codes; the user never sees a stack trace with debug off |
| Repeated requests | Safe for payments. Not safe for inquiries and event requests: see M-01 in document 04 |
| Limits | Every sensitive action has its own limit. The inquiry limit is the wrong shape: see H-06 |
| Unknown addresses | 404 with a helpful page |

## Findings

All are low severity. None blocks a launch.

| ID | Finding | Evidence | Expected | Recommended solution | Complexity |
|---|---|---|---|---|---|
| L-09 | The job that erases deleted accounts stops at the first row that fails, so later accounts wait | `PurgeDeletedAccounts` (code review) | One failure is reported and the rest continue | Catch and report each account | Small |
| L-10 | Hourly jobs use a lock that lasts 24 hours. If the server stops during a run, that job can stay blocked for a day | `withoutOverlapping()` in `routes/console.php` | The lock ends soon after a normal run | Give a time, for example 60 minutes | Small |
| L-11 | `deploy:check` does not warn when no plan is on offer or the payment QR code is missing | `DeployCheck.php` | A warning | Add both checks | Small |
| L-12 | Category counts and the sitemap are calculated on every request | Code review; timings in document 09 | Short caching | Cache for some minutes when traffic grows | Small |
| L-13 | Two visitors can rebuild the rankings at the same moment | Code review | One rebuild | Use a cache lock | Small |
| L-14 | The job that moves photos to Google Drive is not covered by the scheduler warning | Code review | A warning when it stops | Include it if Drive is switched on | Small |
| L-16 | Two businesses with the same name created at the same moment can give one of them a server error | Unique slug without a retry (code review, not reproduced) | The second gets another address | Try again on a duplicate | Small |
| L-24 | Some migration file names carry dates in January 2027 | `database/migrations` | Dates not later than today | Leave them, because renaming applied migrations is risky. Keep the order when adding new ones | None |

**Continuous integration:** the tests run on SQLite only. Production will use MySQL. Add one MySQL job, so that this audit's manual run does not have to be repeated by hand.
