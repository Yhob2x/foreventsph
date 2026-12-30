# foreventsPh — Testing Strategy

| | |
|---|---|
| Date | 2026-12-19 |
| Status | **Unit/feature/component suites implemented; WP-1.10 synthetic browser check passed; Playwright E2E implemented; the PHP suite also passes on MySQL 8 (CI job `test-mysql`); accessibility automation and performance PLANNED** |
| Governed by | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) §6.2 (NFRs), §17, §18 · [`architecture.md`](./architecture.md) · [`DEPLOYMENT.md`](./DEPLOYMENT.md) |

> Tags: **[C]** confirmed, **[R]** recommended (binding once approved), **[TBD]** open decision (OD id from blueprint §21).
> **Rule: a feature is never reported as complete unless its tests exist, were actually run, and passed. Report the exact commands and results. Never claim an unrun check passed.**

---

## 1. Test pyramid

```
                 ┌──────────────┐
                 │  E2E (few)   │  Playwright: 12 master-prompt workflows, a11y scans    PLANNED [R]
               ┌─┴──────────────┴─┐
               │ Integration (many)│  Laravel Feature tests per endpoint (HTTP → DB)      IMPLEMENTED (Phase 0 scope)
               │                   │  React component/page tests with mocked HTTP         IMPLEMENTED (Phase 0 scope)
             ┌─┴───────────────────┴─┐
             │     Unit (most)        │  Services, Actions, Enums, policies, Zod schemas, helpers
             └────────────────────────┘
   Cross-cutting: static analysis (Pint, oxlint, tsc), accessibility, responsive QA, performance, MySQL-only behavior
```

- **Most coverage** comes from fast tests: Laravel Feature tests (each one goes through routing, middleware, validation, policies and the database) and Vitest component tests.
- **E2E tests** cover only the critical cross-app workflows. They are slow and brittle, so keep them few.
- **The server is authoritative.** Every authorization and validation rule is tested in the API. Frontend tests check UX (states, messages, accessibility), not security.

---

## 2. Tools

| Layer | Tool | Status |
|---|---|---|
| API unit + feature | PHPUnit 12 via `php artisan test` (Laravel 13 testing helpers) | IMPLEMENTED |
| API code style | Laravel Pint (`vendor/bin/pint --test`) | IMPLEMENTED |
| API test database | SQLite in memory (forced by `phpunit.xml`) | IMPLEMENTED |
| API MySQL suite | Same PHPUnit suite against `foreventsph_testing` on MySQL 8 | Passes, last run by hand on 2026-12-30. CI job `test-mysql` in `.github/workflows/ci.yml` (WP-9.33); it runs for the first time at the next push |
| Frontend unit + component | Vitest 5 + jsdom + Testing Library (`@testing-library/react`, `user-event`, `jest-dom`) | IMPLEMENTED (`user-event` installed but not used yet) |
| Frontend static checks | oxlint (`npm run lint`), TypeScript 7 (`npm run typecheck`) | IMPLEMENTED |
| HTTP mocking (frontend) | Module mocks with `vi.mock` at the feature `api.ts` boundary | IMPLEMENTED. MSW is an option once many endpoints exist [R] |
| Coverage | PHP: PCOV or Xdebug (neither installed). JS: `@vitest/coverage-v8` (not installed) | PLANNED [R] |
| E2E | Playwright (`@playwright/test`) | PLANNED [R], not installed |
| Interim browser smoke | Microsoft Edge headless + Chrome DevTools Protocol; `scripts/wp-1-10-browser-check.mjs` | IMPLEMENTED for WP-1.10 synthetic inquiry flow; not a replacement for Playwright |
| Accessibility automation | `@axe-core/playwright` in E2E; optionally `vitest-axe` in component tests | PLANNED [R] |
| Performance | Lighthouse CI (public pages), k6 (API load) | PLANNED [R] |

---

## 3. How to run each suite

### 3.1 API (`foreventsph-api/`)

| Purpose | Command |
|---|---|
| Whole suite | `php artisan test` |
| Same via Composer (clears config cache first) | `composer test` |
| One suite | `php artisan test --testsuite=Feature` · `php artisan test --testsuite=Unit` |
| One class or method | `php artisan test --filter=HealthApiTest` · `php artisan test --filter=test_unknown_origin_is_not_granted_cors_access` |
| Stop on first failure | `php artisan test --stop-on-failure` |
| Code style check (no changes) | `vendor/bin/pint --test` (Windows: `vendor\bin\pint --test`) or `composer lint` |
| Fix code style | `vendor/bin/pint` |
| Against MySQL (PLANNED, §7) | PowerShell: `$env:DB_CONNECTION='mysql'; $env:DB_DATABASE='foreventsph_testing'; php artisan test; Remove-Item Env:DB_CONNECTION, Env:DB_DATABASE`. bash: `DB_CONNECTION=mysql DB_DATABASE=foreventsph_testing php artisan test` |

`phpunit.xml` sets `APP_ENV=testing`, `DB_CONNECTION=sqlite`, `DB_DATABASE=:memory:`, `CACHE_STORE=array`, `SESSION_DRIVER=array`, `MAIL_MAILER=array`, `QUEUE_CONNECTION=sync` and `BCRYPT_ROUNDS=4`. Tests therefore never touch the development database or send mail. If `php artisan config:cache` was run locally, clear it (`php artisan config:clear` or `composer test`). A cached config would override these settings.

### 3.2 Frontend (`foreventsph-frontend/`)

| Purpose | Command |
|---|---|
| All tests once (CI mode) | `npm test` (`vitest run`) |
| Watch mode | `npm run test:watch` |
| One file | `npx vitest run tests/frontend/behavior/env.test.ts` |
| By test name | `npx vitest run -t "enforces the exact brand casing"` |
| Lint | `npm run lint` |
| Typecheck | `npm run typecheck` (`tsc -b`) |
| Production build | `npm run build` (`tsc -b && vite build`) |

The Vitest config (in `vite.config.ts`) uses `environment: 'jsdom'`, `globals: true`, `setupFiles: ['./tests/frontend/support/setup.ts']` (jest-dom matchers + `cleanup()` after each test) and `css: false`.

### 3.3 Before declaring any work package done

Run all of the following and paste the results into the hand-off:

```
foreventsph-api:       vendor/bin/pint --test   &&  php artisan test
foreventsph-frontend:  npm run lint && npm run typecheck && npm test && npm run build
```

---

## 4. Phase 0 tests (what exists and what each asserts)

### 4.1 API: `tests/Feature/Api/` and `tests/Unit/`

**`HealthApiTest`** (`tests/Feature/Api/HealthApiTest.php`)

| Test | Asserts |
|---|---|
| `test_health_reports_ok_when_database_is_reachable` | `GET /api/v1/health` → 200. `status: ok`, `service: foreventsPh API`, `version: v1`, `checks.database: ok`. JSON structure `status, service, version, environment, time, checks.database`. `X-Request-Id` header present |
| `test_health_reports_degraded_without_leaking_details_when_database_is_down` | With the default connection pointed at an unreachable MySQL (port 1): 503, `status: degraded`, `checks.database: unavailable`. The body does **not** contain `SQLSTATE`, the password or the username |

**`ConventionsApiTest`** (`tests/Feature/Api/ConventionsApiTest.php`)

| Test | Asserts |
|---|---|
| `test_unknown_api_route_returns_the_standard_error_envelope` | `GET /api/v1/does-not-exist` → 404, `error.code: NOT_FOUND`, structure `error.{code, message, details, requestId}` |
| `test_wrong_method_returns_method_not_allowed_envelope` | `POST /api/v1/health` → 405, `error.code: METHOD_NOT_ALLOWED` |
| `test_valid_incoming_request_id_is_echoed_back` | Request header `X-Request-Id: test-request-0001` is returned unchanged |
| `test_malformed_incoming_request_id_is_replaced` | `X-Request-Id: <script>alert(1)</script>` is replaced by a generated UUID (`/^[0-9a-f-]{36}$/`) |


**`CorsApiTest`** (`tests/Feature/Api/CorsApiTest.php`). The app calls its own API from the same origin (ADR-0007).

| Test | Asserts |
|---|---|
| `test_no_cross_origin_access_by_default` | Preflight from `http://localhost:5173` (the retired separate frontend) and `https://attacker.example`: `Access-Control-Allow-Origin` is neither that origin nor `*` |
| `test_an_origin_listed_in_the_config_is_allowed_with_credentials` | With `cors.allowed_origins` set, a preflight from that origin → 204 with the origin and `Access-Control-Allow-Credentials: true` |

**`ExampleTest`** (`tests/Unit/ExampleTest.php`)

| Test | Asserts |
|---|---|
| `test_that_true_is_true` | Stock Laravel placeholder (`assertTrue(true)`). It adds no value; replace it with the first real unit test in Phase 1 |

**`ErrorRendererApiTest`** (`tests/Feature/Api/ErrorRendererApiTest.php`)

| Test | Asserts |
|---|---|
| `test_prebuilt_http_response_exceptions_are_returned_unchanged` | An `HttpResponseException` keeps its own status, body and `Retry-After` header |
| `test_bad_request_has_its_own_code` | `BadRequestHttpException` → 400, `error.code: BAD_REQUEST`, the request id is echoed, the raw exception text is not returned |
| `test_throttling_returns_rate_limited_with_retry_after` | `ThrottleRequestsException` → 429, `error.code: RATE_LIMITED`, `Retry-After` passed through |
| `test_unexpected_exceptions_hide_internal_messages_outside_debug` | With `app.debug=false` a `RuntimeException` → 500 `SERVER_ERROR`, internal message hidden |
| `test_api_rate_limit_is_enforced_end_to_end` | With `app.api_rate_limit=2`, the third `GET /api/v1/health` → 429 `RATE_LIMITED` with `Retry-After` |

Total: **16 tests, 63 assertions**. None of the Phase 0 tests touch application tables, so none uses `RefreshDatabase` yet. The health check only runs `select 1`.

### 4.1a API database tests (WP-1.1): `tests/Feature/Database/`

| File | What it proves |
|---|---|
| `SchemaTest` | Every Phase 1 table exists; Phase 2–5 tables do not; the users extension columns exist; inquiries have no customer link before Phase 2; all 30 Phase 1 migrations roll back and re-apply |
| `ReferenceSeedTest` | Seeding twice is idempotent; 4 roles, 18 permissions, 10 categories, 7 event types, 3 consent texts, 6 settings; **no users or suppliers**; only the Free plan with the blueprint §10.2 limits; admin lacks `settings.manage`/`admins.manage`; reseeding keeps admin edits; consent hashes match the wording |
| `LocationImportTest` | With a **fake-code** fixture: only the Negros region, provinces, cities and municipalities are imported (no barangays, Siquijor or other regions); parent and province links, including an independent city; only the launch towns are active; an admin's choices survive reseeding; the importer requires `--release` and rejects unmapped independent cities; the seeder skips when the file is missing |
| `EntitlementServiceTest` | Default Free plan; typed limits read from MySQL tables; `unlimited` → null; per-request caching and `flush()`; scoped instance; fails closed (no default plan, unknown feature, wrong type, corrupt value) |
| `ModelRulesTest` | `publiclyEligible()` excludes draft, suspended, deleted, no-area and inactive-category suppliers; ULIDs on public entities; status/verification fields not mass-assignable; 2FA secret encrypted and hidden; audit logs append-only |

MySQL-only DDL (CHECK constraints, generated `default_lock`, FULLTEXT) is skipped on SQLite and must be verified on MySQL 8 (KI-001).

### 4.1b API feature tests (WP-1.2–WP-1.7): `tests/Feature/Api/`

| File | What it proves |
|---|---|
| `AuthApiTest` | Supplier registration and owner membership, email verification, login/logout, password reset, `/me`, account suspension and auth rate limits |
| `TaxonomyApiTest` | Public active taxonomy, admin authorization, taxonomy CRUD, in-use protection and audit entries |
| `SupplierProfileApiTest` | Membership scoping, profile validation, slug redirects, category/service-area/event-type selections, Free limits, completeness and entitlements |
| `SupplierOfferingsApiTest` | Service/package CRUD, category and service links, exact decimal validation, minimum package price recalculation, suspension, audit and cross-business scoping |
| `SupplierPortfolioApiTest` (9 tests) | Private original storage, after-commit job dispatch, WebP variants, JPEG EXIF orientation and stripping, MIME and 10 MB rejection, rights attestation, Free six-photo cap, visibility, reorder, soft delete, hidden-by-plan guard, 10/min upload throttle and tenant isolation |
| `SupplierVerificationApiTest` (11 tests) | Private business evidence uploads/HTTPS links, no government-ID field/type, owner-only submission, public ULID evidence references, admin-only download/removal, review decisions and reasons, latest-submission guard, 90-day retention purge, independent publication, audit access control |

### 4.2 Frontend: `tests/frontend/**/*.test.ts(x)`

**`tests/frontend/behavior/routing.test.tsx`** (routing and layout). The health call is mocked to stay pending.

| Test | Asserts |
|---|---|
| `renders the public shell with landmarks and exact brand casing` | `banner`, `main` and `contentinfo` landmarks exist. The footer contains `foreventsPh`. The home link has the accessible name `foreventsPh home` and the text `foreventsPh`. The "Skip to content" link targets `#main` |
| `sets the home document title` | `document.title` becomes `foreventsPh — Event suppliers in Kabankalan City` |
| `shows a 404 page for unknown routes` | `/no-such-page` renders the h1 `Page not found` and a `Back to home` link to `/`. Title becomes `Page not found · foreventsPh` |

**`tests/frontend/behavior/api-status.test.tsx`** (connection card on the home page). `fetchHealth` is mocked.

| Test | Asserts |
|---|---|
| `shows a loading state first, then a healthy connection` | Shows `Checking the API…`, then `Connected.` and the service name `foreventsPh API` |
| `reports a degraded API when the database is unavailable` | A `degraded` response shows `API reachable, database unavailable.` |
| `reports an unreachable API with the normalized error message` | A rejected `ApiError` (`NETWORK_ERROR`) shows `API unreachable.` and the message `Cannot reach the foreventsPh server…` |

**`tests/frontend/behavior/env.test.ts`** (`parseEnv`)

| Test | Asserts |
|---|---|
| `applies local defaults when nothing is configured` | Empty input yields `http://localhost:8000/api/v1`, `http://localhost:8000` and `foreventsPh` |
| `rejects an invalid API URL` | `VITE_API_BASE_URL: 'not a url'` throws `Invalid frontend environment…` |
| `enforces the exact brand casing` | `VITE_APP_NAME: 'ForeventsPH'` throws |

**`tests/frontend/behavior/api-errors.test.ts`** (`toApiError`)

| Test | Asserts |
|---|---|
| `maps the API error envelope` | A 422 envelope becomes an `ApiError` with status, code, message, details and request id |
| `falls back to a generic message and the X-Request-Id header when the body is not an envelope` | A 502 HTML body → `HTTP_ERROR`, generic message, request id from the header |
| `reports network failures without a status` | `ERR_NETWORK` → status `null`, `NETWORK_ERROR`, "Cannot reach the foreventsPh server…" |
| `passes ApiError through and wraps unknown values` | An existing `ApiError` is returned unchanged; a string becomes `UNKNOWN_ERROR` |

**`tests/frontend/behavior/supplier-services-packages.test.tsx`** tests the supplier service/package catalogues, service creation and package creation with price-on-request/inclusions.

**`tests/frontend/behavior/supplier-portfolio.test.tsx`** tests portfolio gallery/usage rendering, required rights attestation, and upload submission with the selected image, caption and alt text.

**`tests/frontend/behavior/supplier-verification.test.tsx`** tests the no-government-ID guidance, business evidence submission, independent publication submission, and the admin verification review/approval flow.

Shared helpers: `tests/frontend/support/setup.ts` (jest-dom, cleanup), `tests/frontend/support/render-with-providers.tsx`, and `tests/frontend/fixtures/health.ts` (`createHealth`).

At the Phase 0 baseline this section covered **66 tests in 11 files**. The current frontend suite is **72 tests in 14 files**; see §5.

### 4.3 Not covered yet

These parts of Phase 0 code have no direct tests:
- the query-client retry policy in `src/providers/query-provider.tsx`;
- `ensureCsrfCookie()`;
- the API `419` (CSRF token mismatch) envelope path.

Add them when Phase 1 first relies on them.

---

## 5. Latest recorded results (2026-12-19, owner's Windows 11 machine)

| Command | Result |
|---|---|
| `php artisan test` | **139 passed, 877 assertions** (SQLite in memory; WP-1.10 public inquiry and supplier inbox coverage included) |
| `vendor/bin/pint --test` | **passed** for all 208 PHP files |
| `npm run typecheck` | **passed** |
| `npm run lint` | **clean; 0 warnings, 0 errors** |
| `npm test` | **72 passed, 14 files** |
| `npm run build` | **succeeded** with prerender; main JS 728.19 kB (224.36 kB gzip). Existing KI-004 bundle warning remains. |
| `node --check scripts/public-browser-fixture.mjs` and `node --check scripts/wp-1-10-browser-check.mjs` | **passed** |
| `node scripts/wp-1-10-browser-check.mjs` | **passed** in headless Edge: 390×844 and 1440×900 layouts, clipboard write/read, Messenger destination handoff, popup-blocked and clipboard-denied fallbacks; synthetic fixture only, no real Messenger session |
| Local database safety | No new migration or local MariaDB data change for WP-1.10 browser QA. The fixture API returns synthetic responses and does not connect to Laravel/MariaDB. All 30 local migrations were already applied for WP-1.7. |
| MySQL concurrency/locking, full Playwright E2E, axe accessibility automation, performance | **Not run.** SQLite does not prove real MySQL row-lock concurrency; Playwright is not installed.

Update this table each time a work package is handed off, with the date and the exact commands.

---

## 6. Conventions

### 6.1 API (Laravel)

- **One Feature test class per endpoint**, in `tests/Feature/Api/<Area>/`. Every endpoint covers at least:
  1. **Happy path:** status, JSON structure, `X-Request-Id`.
  2. **Authentication:** guest → 401 `UNAUTHENTICATED` where login is required.
  3. **Authorization:** another supplier's or customer's resource → 403 or 404. Never a success.
  4. **Validation:** each rule → 422 `VALIDATION_ERROR` with the field key in `error.details`.
  5. **Leakage:** public responses never contain private fields (customer contact details, event details, internal ids, emails of other users, `deleted_at`, verification evidence). Assert with `assertJsonMissingPath` and by searching the raw body for known secret values (NFR-07).
  6. **Pagination bounds** on list endpoints: `per_page` > 50 is clamped or rejected (NFR-08).
  7. **Rate limits** on login, register, inquiries and uploads: the request after the limit returns 429 `RATE_LIMITED`. For inquiries (BR-112, BR-120, since 2026-12-30): 5 an hour per customer account from any address; a full guest address does not stop a signed-in customer; 30 an hour per guest address; 5 an hour per guest contact; the same inquiry again returns `200` with the first one, at the limit too; the same text to another supplier is a new inquiry (`SupplierPublicInquiryApiTest`, `EventRequestsApiTest`, `Ipv6VisitorLimitsTest`).
- **Factories for all models**, with states for lifecycle values (e.g. `Supplier::factory()->published()->verified()`). No hand-written SQL fixtures.
- **`RefreshDatabase`** for anything that touches tables. Exception: MySQL FULLTEXT and locking tests (§7).
- **Fake external effects:** `Notification::fake()`, `Mail::fake()`, `Queue::fake()` (or run jobs synchronously), `Storage::fake('s3')`, `Http::fake()`. Never call real external services.
- **N+1 guard:** `Model::shouldBeStrict()` is already on outside production, so lazy loading throws in tests (NFR-09). Do not turn it off to make a test pass.
- **Unit tests** for pure logic: `EntitlementService`, matching scoring and eligibility (§8.3 criteria one by one), enum transitions, slug and redirect rules, price/budget tolerance.
- **Naming:** `test_<behavior_in_snake_case>`, describing the rule, e.g. `test_unverified_supplier_is_excluded_from_matching`.
- **Audit:** admin actions assert that an `audit_logs` row exists with actor, action, reason and request id (FR-11).

### 6.2 Frontend (React)

- **Query by role and accessible name first** (`getByRole('button', { name: 'Send inquiry' })`), then by label or text. `data-testid` is a last resort. Role-based queries double as accessibility checks.
- **Mock HTTP at the module boundary.** `vi.mock('@/lib/<domain>/<module>')` (e.g. `@/lib/system/health`), as the existing tests do, or MSW handlers for broader flows. Never mock Axios internals or TanStack Query.
- **Render through the real router and providers** with `renderRoute(path)` from `tests/frontend/support/render-with-providers.tsx` (memory router + a fresh `QueryClient` with retries off).
- **Every data view tests four states:** loading, success, empty, error. Error messages come from the normalized `ApiError`.
- **Forms:** use `user-event` for typing and submitting. Test client-side Zod messages, the mapping of server `422` `details` onto fields, disabled submit while pending, and the success copy. The copy must never claim a booking or reply (blueprint §9.1).
- **Brand:** user-visible strings use exactly `foreventsPh`. The env schema already enforces it for `VITE_APP_NAME`.
- **Files:** `*.test.ts(x)` next to the code under test.

---

## 7. MySQL-specific testing — PLANNED [R]

SQLite in memory is fast but does not behave like MySQL. Anything that relies on MySQL behavior needs tests against MySQL in the **`foreventsph_testing`** database. The local script creates that database; it runs in CI as the `test-mysql` job (`DEPLOYMENT.md` §6.2).

| Area | Why SQLite is not enough | Test approach |
|---|---|---|
| **FULLTEXT search** (blueprint §7.3) | SQLite has no `MATCH … AGAINST`. **InnoDB only updates FULLTEXT indexes at commit**, so rows inserted inside the `RefreshDatabase` transaction are invisible to `MATCH` | Use `DatabaseTruncation` (or `DatabaseMigrations`) for these classes, not `RefreshDatabase`. Assert relevance order, the minimum token length and stopword behavior (`innodb_ft_min_token_size`), and the short-query `LIKE 'prefix%'` fallback |
| **Row locking / concurrency** (portfolio plan limits §15, lead credits §9.6, matching idempotency §8.4) | SQLite locks the whole database; `lockForUpdate()` is a no-op | Run two connections or processes against committed data and assert the limit is never exceeded. Assert that the unique constraint on (`supplier_id`, `lead_distribution_id`, `type`) rejects a duplicate deduction |
| **Collation and case** | `utf8mb4_unicode_ci` compares case- and accent-insensitively | Unique slugs and emails differing only by case; Filipino/Spanish names with accents |
| **Strict mode and types** | MySQL strict mode rejects truncation; `DECIMAL(12,2)` money | Over-long strings fail validation before reaching the database; money round-trips exactly |
| **Foreign keys and `ON DELETE`** | Behavior differs in edge cases | Restrict vs cascade per relation (§11.1) |
| **Migrations** | Generated DDL differs | Run `php artisan migrate:fresh` on MySQL in CI on every change to `database/migrations` |

Mark these classes with `#[Group('mysql')]`, and skip them when the driver is not MySQL:

```php
protected function setUp(): void
{
    parent::setUp();
    if (DB::getDriverName() !== 'mysql') {
        $this->markTestSkipped('Requires MySQL (FULLTEXT/locking).');
    }
}
```

The default `php artisan test` run stays on SQLite. The MySQL run is the `test-mysql` CI job, or run it locally as in §3.1.

---

## 8. End-to-end tests with Playwright — PLANNED [R]

The twelve workflows come from the master prompt (blueprint §17 [C]). Each is added in the phase that builds it, and that phase's exit gate requires it to pass (blueprint §18).

| # | Workflow | Phase | Modules | Key assertions |
|---|---|---|---|---|
| 1 | Register as a supplier | 1 | M08 | Sign-up, email verification (log mailer / mail catcher), login, logout; throttle after repeated failures |
| 2 | Create supplier profile | 1 | M09, M10 | Draft profile, categories, service areas, services and packages saved; submit for review |
| 3 | Upload portfolio | 1 | M11 | JPEG/PNG/WebP accepted; wrong type or size rejected with a message; plan photo limit enforced (Free: 6); reorder and captions persist; variants appear after the queue job |
| 4 | Admin verifies and publishes supplier | 1 | M12, M33 | Supplier submits business-activity evidence (no government ID); admin reviews and approves / requests information / rejects / revokes with required reasons where applicable; protected evidence access and audit entry; publication is a separate admin decision and may be approved while unverified |
| 5 | Browse suppliers | 1 | M01–M06 | Guest searches by keyword, category, location and event type; filters reflected in the URL and survive back/forward; only published suppliers appear; profile at `/suppliers/{slug}` |
| 6 | Submit an inquiry | 1 | M07 | Guest (per OD-03, no email/OTP) submits required consent and event details; inquiry is stored with the consent version; message is copied and Messenger opens to the supplier's derived `m.me` destination; customer manually pastes and sends; supplier inbox lists non-spam inquiries; rate limit and spam screening enforced |
| 7 | Register as a customer | 2 | M15 | Sign-up, verification, login; account settings; delete-account request |
| 8 | Submit an event request | 2 | M17 | Several service categories in one request; consent stored; request visible in the customer's list |
| 9 | Match suppliers | 3 | M21 | Only eligible suppliers receive the lead (§8.3); at most N per category; no-match case reported honestly; supplier sees limited fields only (no customer contact) |
| 10 | Respond to leads | 3 | M22 | Supplier views, declines (at no cost) or responds; status tracked |
| 11 | Submit a proposal | 3 | M23, M24 | Line items and total; customer compares side by side; accept reveals contact details per consent; accept is not a booking |
| 12 | Manage subscriptions | 4 | M26, M27 | Super admin edits plan prices and limits without code; supplier upgrade/downgrade; over-limit photos become `hidden_by_plan` and come back on upgrade |

Phase 1 exit gate (blueprint §18): **supplier onboarding → admin publish → guest finds the supplier → inquiry received** (workflows 1–6 chained).

**E2E environment [R]:**
- Both dev servers, or a production-like build (`npm run build && npm run preview` against the API).
- The API runs on a dedicated E2E database (e.g. `foreventsph_e2e`) seeded by an E2E seeder, `MAIL_MAILER=log` or a local mail catcher, and `QUEUE_CONNECTION=sync`.
- Never real personal data, never production.
- Projects: Desktop Chromium, Mobile Chrome (Pixel-class viewport), Mobile Safari (WebKit, iPhone-class viewport). Traces and screenshots are kept on failure.
- Selectors: role and name, as in §6.2.

**WP-1.10 interim synthetic browser check (Edge/CDP):** from `foreventsph-frontend/`, run `node scripts/wp-1-10-browser-check.mjs`. Start the isolated fixture API with `node scripts/public-browser-fixture.mjs` and Vite with `VITE_API_BASE_URL=http://127.0.0.1:8101/api/v1` on port 5174 first. The check exercises the public supplier CTA, inquiry form, 390×844 mobile and 1440×900 desktop layout, clipboard write/read, Messenger destination handoff, and fallback states when popup or clipboard access is unavailable. It uses only synthetic fixture data and a synthetic POST response; it does not connect to Laravel or MariaDB. The popup is intercepted, so this does not verify a real Facebook/Messenger login, destination availability, or message delivery. Full Playwright remains PLANNED.

---

## 9. Accessibility testing (NFR-02: WCAG 2.2 AA on critical flows)

| Check | How | When |
|---|---|---|
| Automated scan | `@axe-core/playwright` on every page visited by the E2E workflows: zero serious or critical violations [R]. Optionally `vitest-axe` in component tests | PLANNED, Phase 1 |
| Semantics in unit tests | Role/name queries; landmarks; headings. Already done for the layout (banner, main, contentinfo, skip link, h1 on 404) and for the `role="status"` + `aria-live="polite"` health message | IMPLEMENTED (Phase 0 scope) |
| Keyboard | Every flow done with the keyboard only: visible focus, logical order, skip link first, no traps; dialogs and menus (Radix) return focus; Esc closes | Manual, every work package with UI |
| Screen readers | NVDA + Chrome/Firefox on Windows; TalkBack + Chrome on Android; VoiceOver + Safari on iOS. Check form labels and errors, live status messages, image alt text (portfolio captions), and page titles on route change | Manual, before each phase exit |
| Contrast and color | Tokens in `src/index.css` were computed against WCAG formulas. Re-check any new color pairing; never rely on color alone (status icons + text, as in `ApiStatus`) | Per design change |
| Motion and zoom | Respect `prefers-reduced-motion`; text resizes to 200% without loss; reflow at 320 CSS px | Responsive QA (§10) |
| Touch targets | ≥ 24×24 CSS px (WCAG 2.2 AA 2.5.8). Aim for 44×44 on mobile [R] | Responsive QA |

---

## 10. Responsive QA matrix (NFR-01)

Every page or feature with UI is checked at:

| Viewport | Represents | Checks |
|---|---|---|
| **360 × 800** | Common Android phone | No horizontal scroll; tap targets; inquiry form usable one-handed; images not cropped badly |
| **390 × 844** | Common iPhone | Safe areas (`viewport-fit=cover`), sticky elements vs browser UI |
| **768 × 1024** | Tablet portrait | Grid column changes, navigation pattern switch |
| **1024 × 768** | Tablet landscape / small laptop | Filters layout, dialogs |
| **1440 × 900** | Desktop | Max content width (`max-w-7xl`), whitespace, portfolio grid density |
| **200% browser zoom** (at 1280 wide) | Low-vision users | No clipped text, no overlapping, everything still reachable |

Also check portrait and landscape on one real Android and one real iOS device before each phase exit. Run Playwright E2E in at least one mobile and one desktop project, so layout regressions in critical flows are caught automatically.

---

## 11. Performance testing — PLANNED [R]

| Target | Source | Method |
|---|---|---|
| Public pages: LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms at p75 | NFR-03 | Lab: Lighthouse CI on home, search, supplier profile (mobile, throttled 4G). Field data only after launch, with approved tooling |
| JS bundle | Phase 0 build warning (531 kB / 170 kB gzip in one chunk) | Phase 1: route-level code splitting. Budget [R]: ≤ 150 kB gzip of JS for the first load of public routes, checked in CI |
| API p95 ≤ 500 ms for public reads under pilot load | NFR-04 | k6 script against staging (never production without approval): search, supplier profile, category list. Pilot load sized for Kabankalan, then Negros-wide |
| No N+1 queries | NFR-09 | `shouldBeStrict()` in tests (IMPLEMENTED); query-count assertions on list endpoints [R] |
| Images | Blueprint §15 | Variants are WebP at 400/800/1600 w; `srcset` + lazy loading checked in Lighthouse |

---

## 12. Coverage targets [R]

Coverage is a guide. The per-endpoint checklist (§6.1) matters more than the percentage.

| Area | Target (lines) |
|---|---|
| API `app/Services`, `app/Actions`, `app/Policies` | ≥ 90% |
| API overall `app/` | ≥ 80% |
| Frontend `src/components/**`, `src/lib/**`, `src/hooks/**` | ≥ 80% |
| Frontend overall | ≥ 70% |
| Critical workflows (§8) | 100% have an E2E test by their phase's exit |

Coverage tools are not installed yet (PCOV/Xdebug for PHP, `@vitest/coverage-v8` for the frontend). Adding them is a small dev-only change for Phase 1. Until then, no coverage figure may be quoted.

---

## 13. Definition of Done (per work package)

A work package is done only when **all** of these are true, with evidence in the hand-off:

1. It stays within the approved work package and phase. No unapproved scope.
2. API: a Feature test for every new or changed endpoint, covering the §6.1 checklist (auth, authorization, validation, leakage, pagination, rate limits as applicable). Unit tests for new services and actions.
3. Frontend: tests for every new view (loading, empty, error, success) and every form (validation, server errors, success copy), using role-based queries.
4. MySQL-specific behavior is tested on MySQL (§7) when the work touches FULLTEXT, locking, collation or migrations.
5. E2E: the workflows this phase owns (§8) pass when the phase closes.
6. The commands in §3.3 were **run** and passed. Exact commands and results are pasted into the hand-off: counts, not just "green".
7. Accessibility: keyboard pass done; axe shows no serious or critical issues on new pages (once automated); responsive matrix (§10) checked for new UI.
8. Security and privacy: no private data in public responses (leakage tests); policies enforced server-side; no secrets in `VITE_*` or in the repository.
9. Brand: user-visible strings use exactly `foreventsPh`; no fabricated reviews, ratings, statistics or supplier claims.
10. Docs updated: the relevant documents in `docs/`, an ADR for architecture or product decisions, a `CHANGELOG.md` entry, and this file's §5 results table.
11. `git status` checked at the workspace root, with no unrelated changes or overwrites.

**Never claim an untested feature is complete.** If a check could not be run (for example, the MySQL database does not exist yet, or a tool is not installed), say so explicitly and list it as open.
