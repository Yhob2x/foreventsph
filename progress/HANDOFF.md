# Handoff — continue foreventsPh development

_Last updated 2026-12-19, after WP-1.4 (commit `d695654` on `main`)._

Read this first, then `CLAUDE.md`. It says where the work stopped, how to pick it up, and what must not be forgotten. The governing documents are still `MASTER_BLUEPRINT.md`, `docs/UI_UX_GUIDELINES.md`, `docs/adr/` and `docs/DEVELOPMENT_ROADMAP.md`.

## 1. Where we are

| Phase / WP | State | Commit |
|---|---|---|
| Phase 0: foundation | Approved by the owner | `a56b235` |
| WP-1.1: migrations, seeders, `EntitlementService`, PSGC importer | Done | `a487f6a` |
| WP-1.2: supplier accounts (register, login, reset, verify email, `/me`, `app:create-admin`) | Done | `7c8113f` |
| WP-1.3: taxonomy (public endpoints, admin categories, event types, location activation) | Done | `2f901b2` |
| WP-1.4: supplier business profile (API and `/supplier/profile` editor) | Done | `d695654` |
| **WP-1.5: services and packages (M10)** | **Next, not started** | — |
| WP-1.6 … WP-1.12 | Not started | see `docs/DEVELOPMENT_ROADMAP.md` |

Last verified results (2026-12-19):
- API: `php artisan test` 89 passed (560 assertions); `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` exit 0; `npm run typecheck` exit 0; `npm test` 57 passed (8 files); `npm run build` OK with a 683 kB chunk warning (KI-004).
- The working tree was clean and pushed.

Per-WP detail is in `progress/IMPLEMENTATION_STATUS.md`, `progress/DEVELOPMENT_LOG.md` and `docs/CHANGELOG.md`. The implemented API is in `docs/API_DOCUMENTATION.md` §5.5–§5.7.

## 2. How to resume

1. Run `git status` and `git log --oneline -5` at the workspace root. Do not overwrite uncommitted work from another agent.
2. Read the WP-1.5 row in `docs/DEVELOPMENT_ROADMAP.md`, `docs/API_DOCUMENTATION.md` §6.5 (services and packages rows), `docs/BUSINESS_RULES.md` §5 (packages and pricing display) and the `supplier_services` / `supplier_packages` sections of `docs/DATABASE_DESIGN.md`.
3. Plan, build, test, update the docs, commit, then push.
   - The owner has approved "go ahead and push when done" for each WP so far.
   - Still confirm before anything listed in §6.

### Suggested WP-1.5 shape
Follow the WP-1.4 patterns (§4).

- **API.** `GET/POST /supplier/businesses/{supplier}/services` and `PATCH/DELETE …/services/{service}`, and the same for `/packages`.
  - Both tables already have a `ulid` column: route by `{service:ulid}` / `{package:ulid}`, scoped to the supplier, so another business's item returns 404.
  - Validate prices as decimal strings in PHP (₱). Respect the existing CHECK constraints (`supplier_services_prices_check`, `supplier_packages_values_check`).
  - Keep `suppliers.min_package_price` denormalised on every package change; search will use it.
  - Audit every write. Add packages and services to `ProfileCompleteness`, rebalancing the weights so the total stays 100, and update BR-050.
- **SPA.** A "Services and packages" page in the supplier sidebar: list, add and edit in a dialog, delete with confirmation, honest price wording ("from ₱…", never booking claims).
- **Tests.** API feature tests (ownership 404, validation, price rules, `min_package_price`, audit) and Vitest behaviour tests with mocked API modules.

## 3. Local environment (this machine)

- **Database.** XAMPP **MariaDB 10.11** on `127.0.0.1:3306`, database and user `foreventsph`; credentials are in `foreventsph-api/.env` (never commit it).
  - Migrated and seeded. MySQL 8 itself is not tested yet (KI-001): the `MySQL80` service no longer answers on 3306.
  - phpMyAdmin is at `http://localhost/phpmyadmin`. Its server list also has a "MySQL 8.0 (port 3306)" entry.
- **Running the apps.**
  - API: `php artisan serve` from `foreventsph-api/` (not the workspace root). It runs on http://127.0.0.1:8000, and `/` returns `{"service":"foreventsPh API",…}`.
  - Frontend: `npm run dev` from `foreventsph-frontend/`, on http://localhost:5173.
- **PHP and Composer.** PHP 8.4 is first on PATH. Composer is only on the PowerShell PATH, not in Git Bash.
- **No admin account and no locations yet.**
  - Create the admin with `php artisan app:create-admin <email> --super`; it prompts for name and password. The owner does this, not the agent.
  - Locations stay empty until the official PSGC file is imported (KI-008). So the base-location and service-area lists in `/supplier/profile` are empty locally.
- **Gotchas.**
  - `php artisan migrate --database=sqlite` without a path creates a stray file named `foreventsph` in the API folder. Don't.
  - Running Vitest from Git Bash with a `/d/...` cwd once failed with "failed to find the current suite". Run `npm test` from PowerShell, or from Bash inside the frontend folder.
  - The `role` middleware alias (Spatie) is registered in `bootstrap/app.php`.
  - Index names must fit MySQL's 64-character limit; `SchemaTest` guards it.

## 4. Patterns to reuse (established in WP-1.2 … WP-1.4)

- **API.**
  - Thin controllers in `app/Http/Controllers/Api/...`, Form Requests, Resources, domain services in `app/Services/...`, `DB::transaction` for writes.
  - Audit with `App\Support\Audit\AuditLogger::record()`. Keep personal data such as contact values out of `changes`; field names only.
  - Errors go through `ApiException` (code, message, details) and render via `ApiErrorRenderer`. Codes in use: `ACCOUNT_SUSPENDED`, `TAXONOMY_IN_USE`, `EMAIL_NOT_VERIFIED`, `SUPPLIER_SUSPENDED`, `BUSINESS_LIMIT_REACHED`. Document new ones in API_DOCUMENTATION §4.1.
  - Supplier-scoped routes: `{supplier:ulid}` plus `Gate::authorize(...)` with `SupplierPolicy`. Non-members get 404.
  - Plan limits come only from `EntitlementService`, checked under `lockForUpdate()`.
  - Public taxonomy uses slugs; slugs are fixed after creation.
- **SPA.**
  - All HTTP goes through `@/lib/api`. Responses are parsed with Zod in `src/lib/<domain>/api.ts`.
  - TanStack Query for server state. React Hook Form and Zod for forms. `applyServerErrors()` maps 422 details onto fields.
  - `FormField`, `FormAlert`, `SectionCard` and `SavedNote` are the form building blocks.
  - Dashboard pages render inside `DashboardShell` via `SupplierLayout` or `AdminLayout`. The active business comes from `useActiveBusiness()` (`?business=` URL parameter).
  - Copy follows UI_UX_GUIDELINES §16: sentence case, honest, errors say how to fix. Use 44 px targets (`h-11`), and text plus colour for status.
- **Tests.**
  - API feature tests send `Origin`/`Referer: http://localhost:5173` and seed only what they need.
  - Locations in tests use fake `99…` PSGC codes.
  - Frontend tests mock the `src/lib/*/api.ts` modules with `vi.mock` and use fixtures in `tests/frontend/fixtures/`. Test data is synthetic; never real suppliers.

## 5. Waiting on the owner

| Item | Where | Effect until decided |
|---|---|---|
| Confirm proposals BR-047 … BR-050 (max 5 categories, max 5 businesses per account, no edits while suspended, completeness weights) | `docs/BUSINESS_RULES.md` | Implemented as proposed |
| HIBP breached-password check (external call) | KI-009 | Off (`AUTH_CHECK_BREACHED_PASSWORDS=false`) |
| `IDENTIFIER_HASH_KEY` in local `.env` | KI-010 | Audit logs store no IP hash |
| Official PSGC datafile | KI-008, DB-05 | No locations; supplier service areas cannot be chosen locally |
| Mail provider | OD-16 | Log mailer; no real emails |
| MySQL 8 verification | KI-001 | Verified on MariaDB only |
| Evidence types for verification, no government ID | OD-02 | Blocks WP-1.7 |
| SEO rendering, final fonts/logo, legal texts | OD-08, OD-13, OD-11 | Block or limit WP-1.9 and WP-1.11 |
| Guest inquiries | OD-03 | Blocks WP-1.10 |

The owner was also offered a user-level setting to run subagents on a cheaper model (`CLAUDE_CODE_SUBAGENT_MODEL`). They did not approve it, so it was not applied. For long drafting work, ask whether a cheaper subagent model is acceptable before spawning one.

## 6. Rules that still apply

- Get explicit owner approval before:
  - deploying;
  - destructive DB changes;
  - creating or changing credentials or accounts;
  - collecting ID or documents;
  - paid or external services;
  - pushing anything other than an approved WP.
- The repository is **public** (ADR-0003). Never commit `.env`, credentials, personal data or machine-specific paths. Commit as `Yhob2x <Yhob2x@users.noreply.github.com>` (already set for this repository). End commit messages with the `Co-Authored-By` line given by the session.
- Never fabricate supplier data, reviews, ratings, statistics or testimonials. Exact brand spelling: **foreventsPh**. Market: Kabankalan City first, then Negros only.
- Run the checks and report exact results. Never claim an unrun check passed.
