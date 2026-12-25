# Event organizer completion report (WP-6.2 to WP-6.7)

| | |
|---|---|
| Status | **Built and tested (2026-12-25).** Owner check open: `progress/HANDOFF.md` step 0z2 |
| Decision record | `docs/adr/ADR-0009-event-organizer.md` |
| Audit, gaps and plan | `docs/superpowers/plans/2026-12-25-event-organizer.md` |
| API, data, rules | `docs/API_DOCUMENTATION.md` §5.26, `docs/DATABASE_DESIGN.md` §6.12, `docs/BUSINESS_RULES.md` §20 |
| Builds on | WP-6.1, `docs/qa/EVENT_PLANNER_COMPLETION.md` |

## 1. Status

**Completed**

| WP | What | Where |
|---|---|---|
| 6.2 | Every event type with its own starter lists; venue, style, setting, colors, services; full, short or empty start | `/account/plans/new`, tab Settings |
| 6.3 | Event-day program, task priority, quoted amounts, recorded payments | tabs Event day, Budget, Checklist |
| 6.4 | Private guest list, CSV import, arrivals | tab Guests |
| 6.5 | Private documents | tab Documents |
| 6.6 | Requests and proposals inside the plan; exclusions, availability, photos in a proposal | tab Proposals, supplier Leads |
| 6.7 | Administrator role ("Can manage"), starter lists admins can change, quick actions | tab People, admin Event types → Starter lists |

**In progress:** nothing.

**Waits for the owner**

- **Open board of opportunities** where suppliers browse and apply. It conflicts with OD-15 (five suppliers per category), the fair rotation of leads (BR-155, BR-160) and the consent text customers agree to.
- **How long guest lists and documents stay** after the event (OD-11). Today: as long as the plan.
- **Professional organizers:** designed in ADR-0009, nothing built.

**Not started, on purpose:** another currency than PHP, a separate start date for planning, repeating tasks, export of the guest list as a file of its own (it is in the account export), a virus scan, and budget lines made automatically from an accepted proposal.

## 2. Tests

Run on 2026-12-25 on the finished code.

| Check | Command | Result |
|---|---|---|
| All PHP tests, SQLite | `php artisan test` in five parts at the same time (129 + 163 + 251 + 217 + 257) | 1,017 passed, 0 failed |
| Planner tests, MariaDB 10.11 | `php artisan test --filter=EventPlan…` on a throwaway server | 210 passed (77 + 97 + 36); after the review fixes the 99 tests of the changed parts passed again |
| Migrations, MariaDB 10.11 | `migrate`, `migrate:rollback --step=6`, `migrate` | the schema after both runs is the same |
| Frontend | `npx vitest run` | 682 passed, 0 failed |
| Browser, desktop and phone | `CI=1 npm run test:e2e` | 177 passed, 1 skipped (touch only, skipped on desktop), 0 failed |
| Types, lint, style, build | `npm run typecheck`, `npm run lint`, `vendor/bin/pint --test`, `npm run build` | clean |

The migrations ran on the owner's local database on 2026-12-25: plans and users kept, and both real plans open. The new parts have not been used with real data yet (CLAUDE.md rule 10); that is the owner check.

**Journeys in a browser:** E2E-19 (`event-planner.pw.ts`): plan, invite, publish, approve, copy, change the copy. E2E-20 (`event-organizer.pw.ts`): an admin changes starter lists; a customer runs an event with program, payments, guest import with a wrong row first, and a document; a supplier answers the plan's request with a proposal; a second person joins as administrator; the site admin is kept out.

## 3. Security and privacy

One review by a separate reviewer (an AI agent) who did not write the code: 1 high, 3 medium and 6 lower points. No way was found for a stranger, viewer, removed member or site admin to read guests, documents, payments or proposals of others.

| Finding | Result |
|---|---|
| High: ADR-0009 said the event-day program is never published, but its times and titles are | The sentence was wrong and is corrected. The Share tab already said it before publishing. Places, people and notes stay private |
| Medium: import dropped guests with the same name in one file | Fixed, with a test |
| Medium: "Still to pay" was 0 after a down payment on a quote | Fixed, with a test |
| Medium: a corrected CSV could not be sent again | The page asks to choose the file again; test |
| Links made by an administrator worked after that person was removed | They are cancelled; test |
| Files that could not be deleted were forgotten | Reported, and the plan stays due for the next run; test |
| Three requests for each guest change | Two, and one for an arrival; test |
| Possible deadlock when sending a request while changing the same plan | The transaction is tried again; not reproduced |
| Wrong texts and edge cases | Fixed |

**Known limits**

- Files are not scanned for viruses. The page says so, and files are only ever downloaded, never shown on the site.
- Files are not encrypted by the app. Hosting must protect `storage/app/private` and its backups.
- The Privacy page (draft, OD-11) must cover guest lists and documents before launch.
- Arrivals are limited by the general limit of 60 requests a minute for each person.

## 4. Performance

Opening a plan takes the same number of queries however many suppliers, payments, guests, documents and entries it has (`EventPlanApiTest`). The guest list loads by itself, 50 at a time. No load test was run for the new parts.
