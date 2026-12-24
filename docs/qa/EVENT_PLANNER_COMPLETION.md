# Event planner completion report (WP-6.1)

| | |
|---|---|
| Status | **Done (2026-12-25).** Owner check passed; what the data confirms is in `progress/HANDOFF.md` step 0z |
| Decision record | `docs/adr/ADR-0008-event-planner.md` |
| Audits | `docs/audit/2026-12-25-event-planner-security-audit.md`, `docs/audit/2026-12-25-event-planner-ux-audit.md` |
| API and data | `docs/API_DOCUMENTATION.md` §5.26, `docs/DATABASE_DESIGN.md` §4.8 and §6.12, `docs/BUSINESS_RULES.md` §20 |

## 1. What was built

| Module | What it does | Where |
|---|---|---|
| A Personal planner | Several plans per customer, overview with next steps, settings, delete | `/account/plans`, `/account/plans/{id}` |
| B Checklist | Starter list, groups, due dates that follow the event date, people, order, reminders | tab Checklist, command `event-plans:remind` |
| C Budget | Planned and actual amounts, payments, warning when over | tab Budget |
| D Suppliers | References to real suppliers, private status and notes, comparison, inquiry from the plan | tab Suppliers, **Add to plan** on profiles and photos |
| E Recommendations | Weighted score from recorded facts, with reasons; paid places apart and labelled | tab Suggestions, `PlanRecommendationService` |
| F Inspiration | References to public portfolio photos with the supplier's name, own ideas | tab Inspiration |
| G Timeline | Milestones, payment and follow-up dates | tab Timeline |
| H Collaboration | Invite link for one email address, editor or viewer, activity list | tab People, `/event-plans/invite/{token}` |
| I Discover Event Plans | Public list with search, filters and sort | `/event-plans`, `/event-planner` |
| J Use this plan | Independent copy of the published version, new dates, suppliers checked again | `/event-plans/{slug}`, `CopyEventPlanTemplateService` |
| K Publication | Preview, consent, private, by link or public, fixed versions | tab Publish, `EventPlanPublicationService` |
| L Moderation | Review, reject, hide, restore, stop a person from publishing, reports | `/admin/event-plans` |
| M Analytics | Report and CSV export, recommendation weights | `/admin/event-plan-analytics` |

**Files:** the commits are named `WP-6.1` (`git log --grep=WP-6.1 --stat`). New code is in `app/Services/EventPlans/`, `app/Http/Controllers/Api/EventPlans/`, `app/Models/EventPlan*.php`, `resources/js/components/planner/`, `resources/js/components/event-plans/` and `resources/js/pages/`.

**Migration:** `2026_12_25_200000_create_event_planner_tables.php` adds 12 `event_plan*` tables and three nullable columns. It changes and deletes no existing data. `PlatformSettingSeeder` adds the recommendation weights and never overwrites them.

## 2. Tests

Run on 2026-12-25 on the finished code.

| Check | Command | Result |
|---|---|---|
| All PHP tests, SQLite | PHPUnit in four parts at the same time (197 + 265 + 272 + 227) | 961 passed, 0 failed |
| Planner tests, MariaDB | `php artisan test --filter=EventPlan` with a scratch MySQL database | 145 passed, 0 failed |
| Frontend | `npm test` | 665 passed, 0 failed (after `main` removed the Team page and its tests) |
| Browser, desktop and phone | `CI=1 npm run test:e2e` | 175 passed, 1 skipped (touch only, skipped on desktop), 0 failed |
| Types, lint, style, build | `npm run typecheck`, `npm run lint`, `vendor/bin/pint --test`, `npm run build` | clean |

Two tests failed in an earlier run and are not planner defects:

- `AdminUsersApiTest::test_list_is_searchable_…` searches for "ana" and expects one person. The admin in that test has a random name, which sometimes contains "ana". This is already so on `main` and can fail there too.
- `MonthlyRankingApiTest::test_share_pictures_…` lost its files because the parallel parts shared one test folder. With a folder for each part it passes.

**Workflow verified in a browser** (`tests/e2e/event-planner.pw.ts`, E2E-19, desktop and phone, with test data): make a plan, invite a person, publish, approve as admin, find it in Discover, use it as another customer, change the copy, and check that the original did not change.

## 3. Security

Two reviews by separate reviewers (AI agents) who did not write the code: no critical or high finding, 7 medium and 17 low, and 4 design points. All medium findings are fixed and have tests. Accepted, with reasons in the report: a purged copy can count again (L5), the owner can notice that a member runs a business (RV-5), and published versions are kept as evidence.

A stranger gets 404 for every private plan, admins too. Published versions are built from a list of allowed fields and hold no event date, people, notes, spending, payments or inquiries.

## 4. UX

One audit (1 high, 8 medium, 17 low) and one check of its fixes (no critical or high, 2 medium, 6 low). All high and medium findings are fixed; what stays is in the UX report §3.

## 5. Performance

Measured with made-up volume data on a scratch MariaDB, 4,000 published plans and 32,019 tasks, before the last UX fixes, which did not change these queries:

- Discover Event Plans: 5 to 7 queries, 10 to 77 ms.
- Daily reminder command: 152 ms.
- Opening a plan takes the same number of queries however full it is (covered by a test).
- Requests at the same moment (10 copies, 10 entries, 15 publications): no deadlock and no lost change; six identical copy requests made one plan.

## 6. Conflicts with earlier decisions

Moodboards (ADR-0005), the name "Plan an event", the recommendation score, working rule 10, and suggested tables that would repeat data. How each was settled is in ADR-0008, Context.

## 7. Limits

- Weddings are the only event type. Another one needs its starter lists in `EventPlanStarter`.
- No email is sent for an invite; the owner shares the link.
- The check for contact details in published texts is best effort. An admin reads every public plan; plans shared by link rely on reports.
- Terms and Privacy need the owner's review for published plans before launch (OD-11).

## 8. Not checked

- With real accounts: an inquiry sent from a plan, an invite, and "Use this plan". The owner check left no trace of an inquiry sent from a plan, an invite or a used plan.
- The Google sign-in round trip when opening an invite.
- A real phone, Safari, Firefox, and a real screen reader.
- The reminder at its scheduled time, and the CSV download through a browser. Both are tested on the server.
- A deployed server. Hosting is not approved yet.
