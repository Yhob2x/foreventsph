# Handoff — continue foreventsPh development

_Last updated 2026-12-19, after WP-1.7 implementation. WP-1.5, WP-1.6, WP-1.7 and prior local-environment changes are uncommitted._

Read this first, then `CLAUDE.md`. It says where the work stopped, how to pick it up, and what must not be forgotten. The governing documents are still `MASTER_BLUEPRINT.md`, `docs/UI_UX_GUIDELINES.md`, `docs/adr/` and `docs/DEVELOPMENT_ROADMAP.md`.

## 1. Where we are

| Phase / WP | State | Commit |
|---|---|---|
| Phase 0: foundation | Approved by the owner | `a56b235` |
| WP-1.1: migrations, seeders, `EntitlementService`, PSGC importer | Done | `a487f6a` |
| WP-1.2: supplier accounts (register, login, reset, verify email, `/me`, `app:create-admin`) | Done | `7c8113f` |
| WP-1.3: taxonomy (public endpoints, admin categories, event types, location activation) | Done | `2f901b2` |
| WP-1.4: supplier business profile (API and `/supplier/profile` editor) | Done | `d695654` |
| **WP-1.5: services and packages (M10)** | **Done** | included in `daa1d4c` |
| **WP-1.6: portfolio upload pipeline (M11)** | **Done** | included in `daa1d4c` |
| **WP-1.7: verification and publication review queue (M12)** | **Done in code/tests; XAMPP evidence-ULID migration pending** | uncommitted |
| WP-1.8 … WP-1.12 | Not started | see `docs/DEVELOPMENT_ROADMAP.md` |

Last verified results (2026-12-19):
- API: `php artisan test` **121 passed (781 assertions)**; `vendor/bin/pint --test` passed.
- Frontend: `npm run typecheck` passed; `npm run lint` clean; `npm test` **66 passed (11 files)**; `npm run build` passed. Portfolio lazy chunk 8.31 kB; services/packages 16.16 kB; main JS 719.28 kB (KI-004 warning remains).
- `php artisan schedule:list` confirms the daily `verification:evidence-purge` task is registered.
- `public/storage` is a verified Windows junction to `storage/app/public`. `.env` uses `QUEUE_CONNECTION=database`; start `php artisan queue:listen` for local asynchronous image processing. No worker was left running.
- Added one additive migration for public evidence ULIDs; it is covered by SQLite migration tests but has **not** been applied to XAMPP MariaDB (still 29 migrations applied). No live-browser smoke test, commit, push or deployment. WP-1.5 and WP-1.6 are committed in `daa1d4c`; the working tree contains uncommitted WP-1.7 code/docs only. No WP-1.7 commit or push was made.

Per-WP detail is in `progress/IMPLEMENTATION_STATUS.md`, `progress/DEVELOPMENT_LOG.md` and `docs/CHANGELOG.md`. The implemented API is in `docs/API_DOCUMENTATION.md` §5.5–§5.9.

## 2. How to resume

1. Run `git status` and `git log --oneline -5` at the workspace root. Do not overwrite uncommitted work from another agent.
2. Review KI-016 and the additive WP-1.7 evidence-ULID migration. Apply it to XAMPP only after explicit owner approval; do not use `migrate:fresh`, reset or rollback. Then verify migration status and run a local supplier/admin workflow smoke test.
3. After WP-1.7 live verification, read the WP-1.8 row in `docs/DEVELOPMENT_ROADMAP.md` and its dependencies/owner decisions before starting public supplier discovery. Keep WP-1.7 uncommitted until the owner approves the Git action.
   - WP-1.5/WP-1.6 are included in existing commit `daa1d4c`; no commit or push was made for WP-1.7. Obtain explicit approval before any new commit or remote change.
   - Still confirm before anything listed in §6.

### WP-1.7 delivered

- **OD-02.** Approved: suppliers submit flexible evidence that demonstrates real business activity; an administrator manually reviews and decides; no government ID is required or accepted.
- **Supplier API/UI.** Supplier owners can submit up to 10 evidence items using private PDF/JPEG/PNG/WebP uploads or HTTPS links, view verification status and feedback, and separately submit a business profile for publication review.
- **Admin verification.** Permission-protected queue and detail, private evidence downloads, audited evidence removal, approve/request-info/reject/revoke decisions. Adverse decisions require a reason. Supplier evidence may be resubmitted after needs-info, rejection or revocation.
- **Publication.** Independent from verification: admin reviews supplier profile details and may publish, reject, unpublish, suspend or reinstate. A published supplier can remain unverified.
- **Audit/retention.** Admin audit-log viewer; daily `verification:evidence-purge` deletes evidence 90 days after a decision unless disputed. `schedule:list` confirms registration; production cron is required to execute it.
- **SPA routes.** Supplier `/supplier/verification`; admin `/admin/verifications`, `/admin/publication-review`, `/admin/audit-logs`.
- **Verification.** API suite 121 passed (781 assertions), Pint passed; frontend 66 passed (11 files), typecheck/lint/build passed. New evidence ULID migration is included in SQLite test runs but not applied to the local XAMPP database.

### WP-1.6 delivered

- **API.** Supplier-scoped portfolio list, one-image upload, caption/alt-text/visibility patch, complete-list reorder and soft-delete endpoints. Supplier membership and item scoping enforced through `SupplierPolicy` and parent relationships; suspended businesses cannot upload.
- **Security.** JPEG/PNG/WebP content validation, 10 MB, 8,000 px per side, 24 MP total, required rights/attendee-consent attestation, 10 uploads/minute per authenticated user, server-generated paths and 6-photo Free limit under supplier row lock (all non-deleted items count).
- **Storage/processing.** Private original on `local`; after-commit `ProcessPortfolioImage` job uses GD, auto-orients JPEGs from EXIF orientation, re-encodes public 400/800/1600 px WebP variants and strips source metadata. Job status and processing failures are stored; partial variants are cleaned up.
- **SPA.** Lazy-loaded `/supplier/portfolio` page with upload, caption/alt text editing, usage, status, visibility, reorder and deletion.
- **Local setup.** `public/storage` junction created and verified. `QUEUE_CONNECTION=database`; run `php artisan queue:listen` from `foreventsph-api` to process uploads. This worker is not currently running.
- **Verification.** API 110 passed (710 assertions), Pint passed; frontend 63 passed (10 files), typecheck/lint/build passed. No migration, DB reset or deployment was performed for WP-1.6; WP-1.5/WP-1.6 were later committed together in `daa1d4c`.

### WP-1.5 delivered

- **API.** Eight supplier-scoped endpoints for service/package list, create, patch and soft-delete. Accepted-member policy, 404 cross-business scoping, suspended-business 409, assigned-category checks, service/package relationship integrity, decimal-string price validation and exact decimal comparison.
- **Data integrity.** Package writes recalculate `suppliers.min_package_price` transactionally from active priced packages. Writes are audited with field names only. Category removal is blocked while non-deleted services/packages reference it; service deletion is blocked while non-deleted packages still link to it.
- **SPA.** Lazy-loaded `/supplier/services-packages` page with service and package catalogues, create/edit dialogs, activate/deactivate, delete confirmation, inclusions, guest ranges and honest price labels.
- **Profile completeness.** Rebalanced to 100; active service = 10 points and active package = 10 points.
- **Verification.** API suite 101 passed (634 assertions), Pint passed; frontend suite 60 passed (9 files), typecheck/lint/build passed. See `docs/API_DOCUMENTATION.md` §5.8.

## 3. Local environment (this machine)

- **Database (chosen local development setup).** Use XAMPP **MariaDB 10.11.20** on `127.0.0.1:3306`, database `foreventsph`; Laravel's `.env` is already configured and verified against it. `php artisan db:show` reports MariaDB 10.11.20, 41 tables, and database size 2.31 MB; `php artisan migrate:status` reports 29 migrations Ran and the new WP-1.7 evidence-ULID migration Pending; do not apply it until owner approval. XAMPP's `mysql` service is Running and owns port 3306. The separate MySQL 8.0.46 Windows service was isolated on TCP `3307` / X Protocol `33070` to resolve the port collision, but is not the selected local database for this project. Do not switch `.env` to MySQL 8 or create another database unless the owner changes this decision. MySQL 8 compatibility remains a separate deployment-target check if production is expected to use Oracle MySQL 8.
  - phpMyAdmin is at `http://localhost/phpmyadmin`. The MySQL 8 service endpoint is now port `3307`; update any local phpMyAdmin server entry accordingly if you use it.
- **Running the apps.**
  - API: `php artisan serve` from `foreventsph-api/` (not the workspace root). It runs on http://127.0.0.1:8000, and `/` returns `{"service":"foreventsPh API",…}`.
  - Frontend: `npm run dev` from `foreventsph-frontend/`, on http://localhost:5173.
- **PHP and Composer.** PHP 8.4 is first on PATH. GD and intl are enabled; GD WebP encoding is available. The optional PHP EXIF extension is not installed, but the pipeline parses the JPEG EXIF orientation tag directly. Local CLI php.ini now has `upload_max_filesize=12M`, `post_max_size=16M`, `memory_limit=256M`; backup is `C:\Users\GmarPalma\AppData\Local\Programs\PHP\php.ini.backup-foreventsph-wp16-20261219`. Restart `php artisan serve` if it was already running when these values changed. Composer is only on the PowerShell PATH, not in Git Bash.
- **Portfolio media.** `public/storage` is a junction to `storage/app/public`; private originals remain under `storage/app/private`. `.env` has `QUEUE_CONNECTION=database`; a queue worker must be started for asynchronous processing.
- **No admin account and no locations yet.**
  - Create the admin with `php artisan app:create-admin <email> --super`; it prompts for name and password. The owner does this, not the agent.
  - Locations stay empty until the official PSGC file is imported (KI-008). So the base-location and service-area lists in `/supplier/profile` are empty locally.
- **Gotchas.**
  - `php artisan migrate --database=sqlite` without a path creates a stray file named `foreventsph` in the API folder. Don't.
  - Running Vitest from Git Bash with a `/d/...` cwd once failed with "failed to find the current suite". Run `npm test` from PowerShell, or from Bash inside the frontend folder.
  - The `role` middleware alias (Spatie) is registered in `bootstrap/app.php`.
  - Index names must fit MySQL's 64-character limit; `SchemaTest` guards it.

## 4. Patterns to reuse (established in WP-1.2 … WP-1.7)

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
| MySQL 8 compatibility (only if required by production target) | KI-001 | Local development standardized on XAMPP MariaDB 10.11.20; all 29 migrations verified there |
| OD-02 approved 2026-12-19: flexible evidence that the supplier's business is real; admin manually reviews and accepts/rejects; no government ID required | `MASTER_BLUEPRINT.md` §21, `docs/BUSINESS_RULES.md` BR-022/023 | Implemented in WP-1.7 |
| SEO rendering, final fonts/logo, legal texts | OD-08, OD-13, OD-11 | Block or limit WP-1.9 and WP-1.11 |
| Guest inquiries | OD-03 | Blocks WP-1.10 |

The owner was also offered a user-level setting to run subagents on a cheaper model (`CLAUDE_CODE_SUBAGENT_MODEL`). They did not approve it, so it was not applied. For long drafting work, ask whether a cheaper subagent model is acceptable before spawning one.

## 6. Rules that still apply

- Get explicit owner approval before:
  - deploying;
  - destructive DB changes;
  - creating or changing credentials or accounts;
  - collecting real customer personal data or personal identity documents; OD-02 allows business-activity evidence only, and government IDs are not requested or accepted;
  - paid or external services;
  - pushing anything other than an approved WP.
- The repository is **public** (ADR-0003). Never commit `.env`, credentials, personal data or machine-specific paths. Commit as `Yhob2x <Yhob2x@users.noreply.github.com>` (already set for this repository). End commit messages with the `Co-Authored-By` line given by the session.
- Never fabricate supplier data, reviews, ratings, statistics or testimonials. Exact brand spelling: **foreventsPh**. Market: Kabankalan City first, then Negros only.
- Run the checks and report exact results. Never claim an unrun check passed.
