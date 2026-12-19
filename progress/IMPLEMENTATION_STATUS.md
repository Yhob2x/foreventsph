# Implementation status

_Last updated 2026-12-19._ Legend: **Done** (implemented and tested) · **Partial** · **Blocked** · **Awaiting review** · **Not started**.

## Phase 0 — Project foundation

| Item | Status | Evidence |
|---|---|---|
| Environment inspection | Done | PHP 8.4.28, Composer 2.11.4, Node 26.13.0, npm 11.20.0, Git 2.56.0, MySQL 8.0.46 (service running) |
| Workspace structure | Done | `foreventsph/{foreventsph-frontend, foreventsph-api, docs, progress, infrastructure, scripts}` |
| Frontend app (React + TS + Vite + Tailwind + shadcn/ui + Router + Query + Axios + RHF + Zod + Lucide) | Done | typecheck ✓, oxlint ✓, `npm test` 13/13 ✓ (4 files), `npm run build` ✓ |
| API app (Laravel 13 + Sanctum + v1 routing + CORS + errors + rate limit) | Done | Phase 0: `php artisan test` 16/16 ✓ (63 assertions), Pint ✓ |
| Frontend ↔ API communication | Done | Live check: CORS preflight + credentials, CSRF cookie, health JSON |
| Database connection | Done on MariaDB 10.11 (XAMPP, port 3306) | `php artisan db:show`; all 29 migrations, rollback and re-run, seeders; MySQL 8 itself still unverified (KI-001) |
| Git repository | Done | One repository (ADR-0003), pushed to `github.com/Yhob2x/foreventsph` on `main` |
| CI (GitHub Actions) | Not started | Planned per app (path-filtered) |
| Documentation (blueprint, UI/UX guidelines, technical docs, ERD) | Approved 2026-12-19 | `MASTER_BLUEPRINT.md`, `docs/` |
| Design system tokens | Done (provisional font) | `foreventsph-frontend/src/index.css`, `docs/UI_UX_GUIDELINES.md` |

## Phase 1 — MVP marketplace

| Item | Status | Evidence |
|---|---|---|
| WP-1.1 migrations (29, Phase 1 tables per `DATABASE_DESIGN.md` §11.1) | Done on SQLite | `tests/Feature/Database/SchemaTest.php`: tables exist, later-phase tables absent, rollback of all 29 and re-apply |
| WP-1.1 reference seeders (roles/permissions, categories, event types, consent drafts, settings, Free plan) | Done | `ReferenceSeedTest`: idempotent, no users or suppliers, Free plan limits, reseed keeps admin edits |
| WP-1.1 locations (PSGC importer + seeder) | **Partial** | Importer and seeder tested with fake-code fixture (`LocationImportTest`). Real data blocked on the official PSGC file (KI-008) |
| WP-1.1 `EntitlementService` | Done | `EntitlementServiceTest`: typed limits from DB, `unlimited`, per-request cache, fails closed |
| WP-1.1 on MySQL-family server (CHECKs, generated `default_lock`, FULLTEXT) | Done on MariaDB 10.11; MySQL 8 pending | Verified 2026-12-19: 12 CHECK constraints, 2 FULLTEXT indexes, second default plan rejected; KI-001 |
| WP-1.2 API: supplier registration, login/logout, password reset, email verification, `/me`, `active` middleware, named limiters, audit logger, `app:create-admin` | Done on SQLite | `AuthApiTest` (16), `CreateAdminCommandTest` (3); full suite 62 passed, 350 assertions |
| WP-1.2 SPA: `/supplier/register`, `/supplier/login`, `/forgot-password`, `/reset-password`, `/verify-email`, guarded `/supplier` overview, `/terms` and `/privacy` placeholders | Done | `supplier-auth.test.tsx` (11), `auth-helpers.test.ts` (6); `npm test` 30 passed |
| WP-1.2 real email delivery | **Blocked** | Log mailer until OD-16 |
| WP-1.3 API: public `/categories`, `/categories/{slug}`, `/event-types`, `/locations`, `/locations/{slug}`; admin categories and event types CRUD, location activation; `TAXONOMY_IN_USE` | Done | `TaxonomyApiTest` (12); full suite 75 passed, 441 assertions; live smoke test on local MariaDB |
| WP-1.3 SPA: `/admin/login`, admin shell, `/admin`, `/admin/taxonomy/{categories,event-types,locations}` | Done | `admin-taxonomy.test.tsx` (11); `npm test` 47 passed |
| WP-1.4 API: `/supplier/businesses` list/create/read/update/delete, categories, service areas (Free limit under row lock), event types, entitlements; `SupplierPolicy` (non-members 404); completeness | Done | `SupplierProfileApiTest` (14); full suite 89 passed, 560 assertions |
| WP-1.4 SPA: supplier dashboard shell, `/supplier/profile` editor (details, location and contact, categories with main category, service areas with plan limit, event types, completeness), business switcher | Done | `supplier-profile.test.tsx` (10); `npm test` 57 passed |
| WP-1.4 logo and cover upload | Moved | Ships with the media pipeline (portfolio work package) |
| WP-1.5 … WP-1.12 | Not started | `../docs/DEVELOPMENT_ROADMAP.md` |

## Phases 2–5
Not started. Work packages and gates are in `../docs/DEVELOPMENT_ROADMAP.md`.
