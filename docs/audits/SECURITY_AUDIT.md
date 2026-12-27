# Security audit

2026-12-27, WP-9.20. Code review of routes, policies, uploads, consent, erasure and shared page data, plus tests. No penetration test and no check of a live server (none exists). Earlier work: `docs/security/`.

**Critical: 0. High: 0. Medium: 1. Low: 5.**

| ID | Severity | Finding | Fix | Test |
|---|---|---|---|---|
| F1 | Medium | One account could fill the disk with support files | 100 MB per person, counted under a lock | `SupportTicketsApiTest` |
| F2 | Low | The preview picture of an approved post still opened after the business withdrew its consent | Consent is checked for every picture | `ContentStudioApiTest` |
| F3 | Low | Unpublished Content Studio posts kept the name and photos of an erased business | Deleted with their files. Published ones: owner decision | `RetentionPurgeTest` |
| F4 | Low | Visitor chats could fill the admins' notices | One unread notice for all visitor questions | `HelpChatApiTest` |
| F5 | Low | A new owner inherited the former owner's consent to posts | Withdrawn at the transfer, and logged | `SelfServiceApiTest` |
| F6 | Low | Opening a support ticket is not logged | On purpose since WP-9.18; owner decision | None |

Each test in the table was also run against the old code and failed there.

**Checked and sound:** sign-in and roles on every admin and supplier route, access to other people's records, CSRF, escaping of user text, queries, upload checks by content, private files, rate limits, and what pages send to the browser.

**New endpoints:** pausing is for the owner only; dates for the team; the system status needs admin access, and its actions `settings.manage`. The public availability answer says only yes or no for one date of a public business. A curious person could ask date by date, which is what customers may know anyway.

**Before launch:** HTTPS and server settings, monitoring (OD-12), backups with a restore test, legal texts (OD-11).
