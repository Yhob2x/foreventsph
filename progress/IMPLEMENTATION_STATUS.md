# Implementation status

_Evidence record for Phases 0 and 1, up to WP-1.10 (2026-12-19). **It is no longer updated per work package.** Paths and test counts below are from that time, before the move to one Laravel app (ADR-0007). Current status: `../docs/DEVELOPMENT_ROADMAP.md`; what to do next: `HANDOFF.md`._

Legend: **Done** (implemented and tested) · **Partial** · **Blocked** · **Awaiting review** · **Not started**.

## Phase 0 — Project foundation

| Item | Status | Evidence |
|---|---|---|
| Environment inspection | Done | PHP 8.4.28, Composer 2.11.4, Node 26.13.0, npm 11.20.0, Git 2.56.0. PHP gd and intl enabled and verified 2026-12-19. Local project database standardized on XAMPP MariaDB 10.11.20 at 127.0.0.1:3306; MySQL 8 is separate on 3307 and not used by the app. |
| Workspace structure | Done | `foreventsph/{foreventsph-frontend, foreventsph-api, docs, progress, infrastructure, scripts}` |
| Frontend app (React + TS + Vite + Tailwind + shadcn/ui + Router + Query + Axios + RHF + Zod + Lucide) | Done | typecheck ✓, oxlint ✓, `npm test` 13/13 ✓ (4 files), `npm run build` ✓ |
| API app (Laravel 13 + Sanctum + v1 routing + CORS + errors + rate limit) | Done | Phase 0: `php artisan test` 16/16 ✓ (63 assertions), Pint ✓ |
| Frontend ↔ API communication | Done | Live check: CORS preflight + credentials, CSRF cookie, health JSON |
| Database connection | **Done — XAMPP MariaDB 10.11.20** | `php artisan db:show`: MariaDB 10.11.20, `foreventsph`, 41 tables, 2.33 MB. `php artisan migrate:status`: all 30 migrations Ran, including the WP-1.7 evidence-ULID migration. XAMPP service Running on 3306. MySQL 8 is isolated on 3307 but not selected for local development. |
| Git repository | Done | One repository (ADR-0003), pushed to `github.com/Yhob2x/foreventsph` on `main` |
| CI (GitHub Actions) | Built (WP-0.9, 2026-12-23) | `.github/workflows/ci.yml`: PHP tests and Pint; lint, typecheck, Vitest and build; Playwright |
| Documentation (blueprint, UI/UX guidelines, technical docs, ERD) | Approved 2026-12-19 | `MASTER_BLUEPRINT.md`, `docs/` |
| Design system tokens | Done (provisional font) | `foreventsph-frontend/src/index.css`, `docs/UI_UX_GUIDELINES.md` |

## Phase 1 — MVP marketplace

| Item | Status | Evidence |
|---|---|---|
| WP-1.1 migrations (29, Phase 1 tables per `DATABASE_DESIGN.md` §11.1) | Done on SQLite | `tests/Feature/Database/SchemaTest.php`: tables exist, later-phase tables absent, rollback of all 30 and re-apply |
| WP-1.1 reference seeders (roles/permissions, categories, event types, consent drafts, settings, Free plan) | Done | `ReferenceSeedTest`: idempotent, no users or suppliers, Free plan limits, reseed keeps admin edits |
| WP-1.1 locations (PSGC importer + seeder) | **Partial** | Importer and seeder tested with fake-code fixture (`LocationImportTest`). Real data blocked on the official PSGC file (KI-008) |
| WP-1.1 `EntitlementService` | Done | `EntitlementServiceTest`: typed limits from DB, `unlimited`, per-request cache, fails closed |
| WP-1.1 on MySQL-family server (CHECKs, generated `default_lock`, FULLTEXT) | Done on MariaDB 10.11; MySQL 8 pending | MariaDB verification: 12 CHECK constraints, 2 FULLTEXT indexes, second default plan rejected. MySQL 8 endpoint isolated and TCP reachable on 3307; no authenticated MySQL 8 migration or test run yet (KI-001). |
| WP-1.2 API: supplier registration, login/logout, password reset, email verification, `/me`, `active` middleware, named limiters, audit logger, `app:create-admin` | Done on SQLite | `AuthApiTest` (16), `CreateAdminCommandTest` (3); full suite 62 passed, 350 assertions |
| WP-1.2 SPA: `/supplier/register`, `/supplier/login`, `/forgot-password`, `/reset-password`, `/verify-email`, guarded `/supplier` overview, `/terms` and `/privacy` placeholders | Done | `supplier-auth.test.tsx` (11), `auth-helpers.test.ts` (6); `npm test` 30 passed |
| WP-1.2 real email delivery | **Blocked** | Log mailer until OD-16 |
| WP-1.3 API: public `/categories`, `/categories/{slug}`, `/event-types`, `/locations`, `/locations/{slug}`; admin categories and event types CRUD, location activation; `TAXONOMY_IN_USE` | Done | `TaxonomyApiTest` (12); full suite 75 passed, 441 assertions; live smoke test on local MariaDB |
| WP-1.3 SPA: `/admin/login`, admin shell, `/admin`, `/admin/taxonomy/{categories,event-types,locations}` | Done | `admin-taxonomy.test.tsx` (11); `npm test` 47 passed |
| WP-1.4 API: `/supplier/businesses` list/create/read/update/delete, categories, service areas (Free limit under row lock), event types, entitlements; `SupplierPolicy` (non-members 404); completeness | Done | `SupplierProfileApiTest` (14); full suite 89 passed, 560 assertions |
| WP-1.4 SPA: supplier dashboard shell, `/supplier/profile` editor (details, location and contact, categories with main category, service areas with plan limit, event types, completeness), business switcher | Done | `supplier-profile.test.tsx` (10); `npm test` 57 passed |
| WP-1.4 logo and cover upload | Not included | Dedicated logo/cover endpoints remain separate; WP-1.6 implements portfolio-item uploads only |
| WP-1.5 API: supplier-scoped service/package CRUD, active state, soft delete, category/service links, decimal price validation, exact money comparison, min package price recalculation, audit logging, suspension and ownership rules | **Done** | `SupplierOfferingsApiTest` (12); full API suite 101 passed (634 assertions); Pint passed |
| WP-1.5 SPA: `/supplier/services-packages` catalogue with add/edit dialogs, activate/deactivate, delete confirmation, price display, inclusions and responsive supplier navigation | **Done** | `supplier-services-packages.test.tsx` (3); frontend `npm test` 60 passed (9 files), typecheck/lint/build pass |
| WP-1.5 profile completeness | **Done** | Weights rebalanced to 100; active service 10 points and active package 10 points; full-profile API test verifies 100 |
| WP-1.6 API: supplier-scoped portfolio list/upload/update/reorder/delete; private originals, queued WebP variants, JPEG EXIF orientation and metadata removal, MIME/size/dimension/pixel validation, rights attestation, Free photo limit under row lock, upload rate limiter, audit events | **Done** | `SupplierPortfolioApiTest` (9); full API suite 110 passed (710 assertions); Pint passed |
| WP-1.6 SPA: lazy-loaded `/supplier/portfolio` page with image upload, captions/alt text, status, visibility, reorder and deletion | **Done** | `supplier-portfolio.test.tsx` (3); frontend 63 passed (10 files), typecheck/lint/build passed |
| WP-1.7 API: supplier business-evidence submission (private PDF/JPEG/PNG/WebP or HTTPS link), status lifecycle, protected admin evidence download/removal using public evidence ULIDs, manual approve/request-info/reject/revoke, independent publication workflow, audit events, 90-day evidence purge scheduler | **Done; migration applied** | `SupplierVerificationApiTest` (11 tests); migration applied to XAMPP MariaDB, all 30 migrations Ran; live health/public/protected-route smoke checks passed. Account-level supplier/admin actions remain pending an existing local admin and supplier test login. |
| WP-1.7 SPA: supplier verification evidence form and publication submission; admin verification queue/detail, publication queue/profile review, audit-log viewer | **Done** | `supplier-verification.test.tsx` (3); full frontend suite 66 passed (11 files), typecheck/lint/build passed |
| WP-1.8 API: public supplier search/profile, category and location listings, filters, sorting, pagination and public resource allowlist | **Done** | `PublicSupplierDiscoveryApiTest` (5 tests); full API suite 126 passed (827 assertions); local MariaDB FULLTEXT/query smoke tests return 200. Commit `9100c45`. No real public suppliers or locations exist locally (KI-008). |
| WP-1.9 SPA + SEO prerender: homepage, directory, category/location listings, supplier profile, portfolio lightbox, filterable search, responsive public navigation, route-specific HTML/title/description/Open Graph metadata | **Done** | Frontend 67 tests (12 files), typecheck/lint/build passed; synthetic API fixture generated and headless-browser-verified 5 prerendered routes (home, explore, category, location, supplier); populated SPA browser checks passed on all 5 route types. Final build regenerated against the live local API, which currently has no published suppliers or locations (KI-008). noindex remains until launch approval. |
| WP-1.10 direct inquiry workflow | **Done in code**; passed in the 2026-12-20 real-data run. OD-11 approval of the consent text is open | Implemented: supplier inbox API/SPA; public guest POST; versioned consent capture; active named limiter; spam scoring/flagging; Facebook Page vanity URL → `m.me` conversion; public inquiry dialog; clipboard + Messenger handoff and manual fallback. API full suite: 139 passed (877 assertions); Pint --test passed (208 files). Frontend full suite: 72 passed (14 files); typecheck passed; oxlint 0 warnings/errors; production build + prerender passed. Synthetic Edge browser check passed on mobile (390×844) and desktop (1440×900), including clipboard read/write and simulated popup/clipboard-denied fallbacks. OD-11 DPO/legal review and owner approval of provisional rate limits remain open; OD-11 is a launch blocker. No migration or local data change. |
| WP-1.11 to WP-1.15 | Done; the Terms and Privacy texts are drafts until OD-11. Phase 1 signed off by the owner 2026-12-20 | `../docs/DEVELOPMENT_ROADMAP.md` |

## Phases 2–5
Phases 2 and 3 are code complete and Phase 4 is mostly built (2026-12-25). Status per work package is in `../docs/DEVELOPMENT_ROADMAP.md`.
