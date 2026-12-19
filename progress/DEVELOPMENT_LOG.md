# Development log

Newest first. Each entry states what changed, what was verified (exact results) and what remains. Formal decisions are recorded in `../docs/adr/` and summarized in `../docs/CHANGELOG.md`.

**2026-12-19 — Phase 0 approved; single repository.** The owner approved Phase 0 and asked for commits to `github.com/Yhob2x/foreventsph`. Per the owner's choice the workspace became one repository (ADR-0003); the two empty inner `.git` folders were removed (0 commits in each). Commit identity `Yhob2x <Yhob2x@users.noreply.github.com>` set for this repository only. A scan for secrets and personal paths ran before the first push (one machine path in KNOWN_ISSUES was made generic).

**2026-12-19 — Folder naming follows the owner's cpsu-student-marketplace repo.** At the owner's request, the workspace copies the folder and file *wording* of `Yhob2x/cpsu-student-marketplace` while keeping foreventsPh's two separate repositories. Changes: `documentation/` → `docs/` with UPPERCASE core document names; `MASTER_BLUEPRINT.md` moved to the workspace root; `progress/`, `infrastructure/` and `scripts/` added. In the frontend: kebab-case files, plus `layouts/`, `providers/`, `hooks/`, `types/`, `components/<domain>/`, `lib/<domain>/`, `routes.tsx`, and tests moved to `tests/frontend/{behavior,fixtures,support}` and `tests/e2e/`. In the API: controllers in `app/Http/Controllers/Api` and tests named `tests/Feature/Api/*ApiTest.php`. URLs are unchanged (`/api/v1`). Verified after the move: frontend typecheck passed, oxlint clean, `npm test` 9/9 passed (13/13 after `api-errors.test.ts` was added), build OK. API `php artisan test` 16/16 passed (63 assertions), Pint passed.

**2026-12-19 — Error-renderer hardening.** A documentation review found two problems in `ApiErrorRenderer`. A pre-built `HttpResponseException` response (e.g. a custom rate-limit response thrown from middleware) became a 500, and HTTP 400 had no dedicated code. Fixed both and added `tests/Feature/Api/ErrorRendererApiTest.php` with 5 tests: pass-through response, `BAD_REQUEST`, `RATE_LIMITED` with `Retry-After`, internal messages hidden when debug is off, and the `api` limiter enforced end-to-end.

**2026-12-19 — Market scope.** Owner decision: Kabankalan City first, then Negros-wide. No expansion beyond Negros. Blueprint §1.3 updated and OD-19 added.

**2026-12-19 — Phase 0 foundation.** Both applications created and connected:
- **API:** Laravel 13.48 with Sanctum, `/api/v1/health`, error envelope, request ids, CORS allowlist and `api` rate limiter. Blade/Vite tooling removed.
- **Frontend:** React 19.3, Vite 8.4, TypeScript 7.0, Tailwind 4.3, shadcn/ui radix-nova, Router, TanStack Query, Axios, RHF and Zod. Brand tokens with computed WCAG contrast. Live API status panel.
- **Live cross-origin check** (both dev servers running): preflight 204 with credentials, `/sanctum/csrf-cookie` sets the XSRF and session cookies, unknown route returns the 404 envelope, and health returns 503 `degraded` because the local MySQL database and user are not created yet.
- **Not committed:** no git identity is configured on this machine, so both repositories are initialized and staged without commits.
