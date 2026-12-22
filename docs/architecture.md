# foreventsPh — System Architecture

> **Superseded in part by ADR-0007 (2026-12-22).** foreventsPh is now one Laravel app at the repository root with React pages rendered through Inertia, Fortify for sign-in, and no CORS, separate Vite origin or `FRONTEND_URL`. Sections below that describe two apps, `foreventsph-frontend/`, `foreventsph-api/`, port 5173 or CORS are historical. Current layout and commands: `README.md` and `CLAUDE.md`.

| | |
|---|---|
| Date | 2026-12-19 |
| Status | **Phase 0 foundation — draft for owner review** |
| Governed by | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) (§1.3, §12, §13, §15, §16, §18, §21) and [`adr/ADR-0002-…`](./adr/ADR-0002-adopt-laravel-react-mysql-master-prompt.md) |
| Related | [`DEPLOYMENT.md`](./DEPLOYMENT.md), [`TESTING_STRATEGY.md`](./TESTING_STRATEGY.md) |

> **Reading rule.** Decision tags follow the blueprint: **[C]** confirmed by the owner, **[R]** recommended (binding once approved), **[TBD]** open decision with its `OD-xx` id from blueprint §21.
> Every component is also labeled **IMPLEMENTED** (seen in the code on 2026-12-19) or **PLANNED** (with its phase). Nothing labeled PLANNED exists yet.

---

## 1. Summary

foreventsPh is built as **two independent applications** that talk only over HTTP [C]:

| Application | Folder | Stack (installed versions) | Status |
|---|---|---|---|
| REST API | `foreventsph-api/` | Laravel 13.48.0 on PHP 8.4, Sanctum, MySQL 8 | IMPLEMENTED (Phase 0 skeleton) |
| Web client (SPA) | `foreventsph-frontend/` | React 19.3, TypeScript 7.0, Vite 8.4, Tailwind CSS 4.3, shadcn/ui (radix-nova preset), React Router 8.5, TanStack Query 5, Axios 1.22, React Hook Form 7, Zod 4, Lucide | IMPLEMENTED (Phase 0 skeleton) |
| Database | MySQL Server 8.0 (local Windows service `MySQL80`) | InnoDB, `utf8mb4` / `utf8mb4_unicode_ci` | Server installed; **database and user not created yet** (see `DEPLOYMENT.md` §2.3) |

Market scope [C]: Kabankalan City first, then Negros-wide (Negros Occidental and Negros Oriental) after validation. There is no expansion beyond Negros. The architecture is sized for that scale (§10).

The whole workspace is one git repository, `github.com/Yhob2x/foreventsph` (public; ADR-0003). The two applications stay separate apps that share no code.

What Phase 0 actually delivers:
- **API:** one endpoint (`GET /api/v1/health`), a consistent error envelope, request ids, a CORS allowlist, Sanctum SPA (cookie) wiring and the default `api` rate limiter.
- **SPA:** a public layout, a placeholder home page that calls the health endpoint, a 404 page, a typed Axios client and environment validation.

**No marketplace feature (suppliers, search, inquiries, accounts, uploads) exists yet.**

---

## 2. Target architecture (production) — PLANNED

The production topology is **PLANNED**. It needs owner approval of the host, domain and storage provider (OD-01, OD-09). `{domain}` stands for the production domain, which has not been chosen. No real domain is assumed.

```mermaid
flowchart LR
    user["Browser or installed PWA<br/>(mobile-first)"]

    subgraph vps["Linux VPS · Ubuntu LTS · provider TBD (OD-09) · PLANNED"]
        nginx["Nginx<br/>TLS via Let's Encrypt"]
        spa["Static SPA files<br/>foreventsph-frontend dist/<br/>app.{domain}"]
        fpm["PHP-FPM + Laravel 13<br/>foreventsph-api public/index.php<br/>api.{domain}"]
        mysql[("MySQL 8 InnoDB<br/>bound to 127.0.0.1")]
        worker["Queue worker<br/>php artisan queue:work"]
        sched["Scheduler<br/>cron: schedule:run every minute"]
    end

    s3[("S3-compatible object storage<br/>media originals and variants<br/>provider TBD (OD-09)")]
    mail["Transactional mail provider<br/>TBD (OD-16)"]
    backup[("Off-site encrypted backups")]

    user -- "HTTPS" --> nginx
    nginx -- "app.{domain}: static files, history fallback" --> spa
    nginx -- "api.{domain}: FastCGI" --> fpm
    fpm -- "SQL" --> mysql
    worker -- "reads jobs table, writes results" --> mysql
    sched -- "runs commands, queues jobs" --> mysql
    fpm -- "store originals" --> s3
    worker -- "image variants" --> s3
    worker -- "notifications" --> mail
    mysql -. "nightly mysqldump" .-> backup
    user -. "public media variants" .-> s3
```

| Component | Responsibility | Status |
|---|---|---|
| Nginx | TLS termination, two server blocks (`app.` serves the static SPA, `api.` passes to PHP-FPM), security headers, caching of hashed assets | PLANNED (`DEPLOYMENT.md` §4) |
| Static SPA | Pre-built `dist/` files. No Node.js runtime in production unless OD-08 chooses SSR | PLANNED |
| PHP-FPM + Laravel | All business logic, validation (Form Requests), authorization (Policies/Gates), data access and API Resources [C] | Skeleton IMPLEMENTED; business logic PLANNED (Phase 1+) |
| MySQL 8 | System of record. FULLTEXT search in the MVP, no Elasticsearch [C] | Migrations exist for the Laravel/Sanctum default tables: `users`, `password_reset_tokens`, `sessions`, `cache`, `cache_locks`, `jobs`, `job_batches`, `failed_jobs`, `personal_access_tokens`. Not applied to MySQL yet |
| Queue worker | Image processing, matching, notifications, mail (`QUEUE_CONNECTION=database`) | Config IMPLEMENTED; no jobs yet (PLANNED Phase 1+) |
| Scheduler | Expiry of requests and subscriptions, cleanup, rollups | PLANNED. `routes/console.php` holds only the stock `inspire` command |
| Object storage | Portfolio media on the `s3` disk; local disk in development [C] | `s3` disk configured (Laravel default); provider TBD (OD-09) |
| Mail | Verification, password reset, inquiry notifications | `MAIL_MAILER=log` locally; provider TBD (OD-16) |
| Backups / monitoring | Nightly encrypted dumps; uptime and error monitoring | PLANNED; monitoring tool TBD (OD-12) |

**Domain model for cookies [C]/[TBD]:** Sanctum cookie authentication needs the SPA and API to share a registrable domain: `app.{domain}` and `api.{domain}`, with session cookie domain `.{domain}`. The domain itself is OD-01.

---

## 3. Local development topology — IMPLEMENTED

```mermaid
flowchart LR
    browser["Browser<br/>http://localhost:5173"]
    vite["Vite dev server :5173<br/>React SPA with HMR<br/>npm run dev"]
    artisan["Laravel dev server :8000<br/>php artisan serve"]
    db[("MySQL80 Windows service :3306<br/>database foreventsph")]

    browser -- "HTML, JS, CSS" --> vite
    browser -- "XHR with credentials<br/>Origin http://localhost:5173" --> artisan
    artisan -- "pdo_mysql" --> db
```

- The SPA calls the API **directly across origins**, with no Vite proxy. CORS allows exactly `http://localhost:5173` with credentials. Sanctum treats `localhost:5173` and `127.0.0.1:5173` as stateful.
- Use `localhost`, not `127.0.0.1`, for both servers. Cookies are scoped to the host, and `CORS_ALLOWED_ORIGINS` in `.env.example` lists only `http://localhost:5173`.
- Vite is pinned to port 5173 with `strictPort: true`. If the port is busy it fails, instead of moving to another port that CORS would reject.
- Live check on 2026-12-19 with both dev servers running:
  - `GET http://localhost:8000/api/v1/health` with `Origin: http://localhost:5173` returned **503 `degraded`**. This is expected, because the MySQL database and user are not created yet.
  - That response carried `Access-Control-Allow-Origin: http://localhost:5173`, `Access-Control-Allow-Credentials: true` and an `X-Request-Id` header.
  - Preflight returned 204.
  - `/sanctum/csrf-cookie` returned 204 and set the `XSRF-TOKEN` and `foreventsph-session` cookies.
  - An unknown API route returned a 404 JSON envelope.
  - The Vite dev server returned 200.

---

## 4. Repository layout

### 4.1 API — `foreventsph-api/` as it exists now (IMPLEMENTED)

Only project-relevant files are shown. Vendor files, caches and stock config files are left out.

```
foreventsph-api/
├── app/
│   ├── Http/
│   │   ├── Controllers/
│   │   │   ├── Controller.php
│   │   │   └── Api/HealthController.php         GET /api/v1/health (DB check, 200 ok / 503 degraded)
│   │   └── Middleware/AssignRequestId.php        X-Request-Id correlation id + log context
│   ├── Models/User.php                           stock Laravel model
│   ├── Providers/AppServiceProvider.php          Model::shouldBeStrict (non-production), "api" rate limiter
│   └── Support/ApiErrorRenderer.php              { error: { code, message, details, requestId } }
├── bootstrap/
│   ├── app.php                                   routing, prepend AssignRequestId, statefulApi(), JSON error rendering
│   └── providers.php
├── config/
│   ├── app.php                                   + frontend_url, api_rate_limit
│   ├── cors.php                                  allowlist from CORS_ALLOWED_ORIGINS, credentials on
│   ├── sanctum.php                               stateful domains from SANCTUM_STATEFUL_DOMAINS
│   └── auth, cache, database, filesystems, logging, mail, queue, services, session (.php)
├── database/
│   ├── factories/UserFactory.php
│   ├── local/create-local-mysql.sql              local DB + least-privilege user (run once by the owner)
│   ├── migrations/                               users/sessions, cache, jobs, personal_access_tokens
│   └── seeders/DatabaseSeeder.php
├── public/index.php, robots.txt, .htaccess, favicon.ico
├── routes/
│   ├── api.php                                   prefix v1, name api.v1., throttle:api
│   ├── web.php                                   "/" returns JSON service identity (no Blade pages)
│   └── console.php                               stock "inspire" command only
├── tests/
│   ├── Feature/Api/{ConventionsApiTest,CorsApiTest,ErrorRendererApiTest,HealthApiTest}.php
│   ├── Unit/ExampleTest.php
│   └── TestCase.php
├── .env.example, composer.json, phpunit.xml
└── README.md, CLAUDE.md, AGENTS.md               project-specific agent and setup docs
```

The Blade/Vite frontend tooling was removed from the Laravel skeleton. The API serves no HTML UI.

### 4.2 Frontend — `foreventsph-frontend/` as it exists now (IMPLEMENTED)

```
foreventsph-frontend/
├── index.html                    lang en-PH, title foreventsPh, robots noindex,nofollow (Phase 0)
├── public/favicon.svg            provisional (logo pending OD-13)
├── src/
│   ├── app.tsx                   entry: StrictMode → QueryProvider → RouterProvider
│   ├── routes.tsx                route tree: PublicLayout → "/" HomePage, "*" NotFoundPage
│   ├── index.css                 Tailwind 4 + shadcn tokens + foreventsPh brand/status tokens, Geist (provisional)
│   ├── providers/query-provider.tsx   TanStack Query client + defaults
│   ├── layouts/public-layout.tsx      skip link, header, main#main, footer
│   ├── components/
│   │   ├── layout/brand-wordmark.tsx  text wordmark "foreventsPh"
│   │   ├── system/api-status.tsx      Phase 0 connection check card
│   │   └── ui/button.tsx              shadcn Button
│   ├── hooks/use-page-title.ts   document.title with exact brand casing
│   ├── lib/
│   │   ├── api.ts                Axios instance, ensureCsrfCookie(), ApiError, toApiError()
│   │   ├── env.ts                Zod-validated VITE_* config
│   │   ├── system/health.ts      fetchHealth() + Zod schema
│   │   └── utils.ts              cn() helper
│   ├── types/api.ts              ApiErrorEnvelope type
│   └── pages/home.tsx, not-found.tsx
├── tests/
│   ├── frontend/behavior/        api-errors, api-status, env, routing (*.test.ts[x])
│   ├── frontend/fixtures/health.ts
│   ├── frontend/support/setup.ts, render-with-providers.tsx
│   └── e2e/README.md             Playwright *.pw.ts planned
├── .env.example, .oxlintrc.json, components.json
├── package.json, vite.config.ts, tsconfig.json, tsconfig.app.json, tsconfig.node.json
└── README.md, CLAUDE.md, AGENTS.md
```

### 4.3 Planned folder conventions [R]

**Laravel API.** Each layer has one responsibility, and controllers stay thin.

```
app/
├── Http/
│   ├── Controllers/Api/       (URL version stays /api/v1; folders are not versioned until a v2 exists)
│   │   ├── Public/          SupplierController, CategoryController, LocationController, InquiryController (Phase 1)
│   │   ├── Auth/            login, logout, register, me, email verification, password reset (Phase 1–2)
│   │   ├── Customer/        favorites, event requests, proposals received (Phase 2–3)
│   │   ├── Supplier/        profile, services, packages, portfolio, inbox, leads, proposals (Phase 1–3)
│   │   └── Admin/           verification queue, taxonomy, plans, audit log (Phase 1–4)
│   ├── Requests/Api/<Area>/       Form Requests: validation + authorize() delegating to Policies
│   ├── Resources/                 API Resources: the only way models become JSON (no private columns)
│   └── Middleware/
├── Policies/                SupplierPolicy, PortfolioItemPolicy, PackagePolicy, InquiryPolicy, EventRequestPolicy, ProposalPolicy, SubscriptionPolicy
├── Services/                Long-lived domain services, e.g. EntitlementService, MatchingService, SearchService
├── Actions/                 Single use-case classes, e.g. SubmitInquiry, PublishSupplier, UploadPortfolioItem
├── Enums/                   Backed PHP enums stored as VARCHAR(32): SupplierStatus, VerificationStatus, InquiryStatus …
├── Jobs/                    ProcessPortfolioImage, MatchEventRequest, … (queued, idempotent)
├── Notifications/           InquiryReceived, SupplierVerified, …
├── Models/
└── Support/                 cross-cutting helpers (ApiErrorRenderer exists here today)
database/{migrations,factories,seeders}
tests/Feature/Api/<Area>/<Endpoint>ApiTest.php · tests/Unit/<Services|Actions|Enums>/
```

**React SPA.** Folder wording follows the owner's reference repo (kebab-case files, domain sub-folders). Shared code stays domain-neutral.

```
src/
├── app.tsx, routes.tsx      entry and route tree (route guards RequireAuth/RequireRole added in Phase 1)
├── providers/               app-wide providers (query client; auth session later)
├── layouts/                 public-layout (exists), account-, supplier-, admin-layout (planned)
├── pages/                   thin route components, one per route; nested folders per area (e.g. pages/supplier/)
├── components/
│   ├── ui/                  shadcn components (generated; lint exception for only-export-components)
│   ├── layout/              brand-wordmark, header/footer parts, logo (pending OD-13)
│   └── <domain>/            suppliers, search, inquiries, portfolio, event-requests, proposals, admin … (system exists)
├── hooks/                   use-page-title (exists); TanStack Query wrappers such as use-supplier, use-submit-inquiry
├── lib/
│   ├── api.ts, env.ts, utils.ts
│   └── <domain>/            HTTP calls + Zod response schemas + query keys (system/health.ts exists)
├── schemas/                 Zod form schemas mirroring Laravel rules (UX only; server is authoritative) — planned
└── types/                   shared TypeScript types (api.ts exists)
tests/frontend/{behavior,fixtures,support}/ · tests/e2e/*.pw.ts (Playwright, planned)
```

---

## 5. Request lifecycle

### 5.1 What happens on every API request

| # | Step | Where | Status |
|---|---|---|---|
| 1 | The SPA gets a CSRF cookie with `GET {VITE_API_ORIGIN}/sanctum/csrf-cookie`. This sets `XSRF-TOKEN` (readable by JavaScript) and `foreventsph-session` (HttpOnly) | `ensureCsrfCookie()` in `src/lib/api.ts`; Sanctum route | Helper IMPLEMENTED. No feature calls it yet; the first callers are the login and inquiry forms (Phase 1) |
| 2 | Axios sends `withCredentials`, `X-XSRF-TOKEN` (via `withXSRFToken: true`), `Accept: application/json` and `X-Requested-With: XMLHttpRequest`, with a 15 s timeout | `src/lib/api.ts` | IMPLEMENTED |
| 3 | `AssignRequestId` (prepended global middleware) keeps an incoming `X-Request-Id` that matches `^[A-Za-z0-9-]{8,64}$`, otherwise generates a UUID. It adds the id to the log context and to the response | `app/Http/Middleware/AssignRequestId.php` | IMPLEMENTED |
| 4 | CORS checks preflight and actual requests against `CORS_ALLOWED_ORIGINS`. Allowed methods: GET/POST/PUT/PATCH/DELETE/OPTIONS. Credentials are allowed, `X-Request-Id` is exposed, and preflight is cached for 600 s | `config/cors.php` (Laravel `HandleCors`) | IMPLEMENTED |
| 5 | Sanctum stateful API: requests from `SANCTUM_STATEFUL_DOMAINS` get encrypted cookies, a session and CSRF validation. A CSRF failure returns `419 CSRF_TOKEN_MISMATCH` | `$middleware->statefulApi()` in `bootstrap/app.php` | IMPLEMENTED |
| 6 | Rate limit `throttle:api`: 60/min (`API_RATE_LIMIT_PER_MINUTE`) per user id, or per IP for guests. Over the limit: `429 RATE_LIMITED` with `Retry-After` | `routes/api.php`, `AppServiceProvider` | IMPLEMENTED. Stricter named limiters (login, register, inquiries, uploads) PLANNED Phase 1 |
| 7 | Authentication with `auth:sanctum`; failure returns `401 UNAUTHENTICATED` | route groups | PLANNED Phase 1 |
| 8 | Validation by Form Request; failure returns `422 VALIDATION_ERROR` with field errors in `details` | `app/Http/Requests` | PLANNED Phase 1 |
| 9 | Authorization by Policy or Gate; failure returns `403 FORBIDDEN`. Hiding UI is never security [C] | `app/Policies` | PLANNED Phase 1 |
| 10 | Controller → Action/Service → Eloquent. Critical writes (plan limits, lead credits) run in DB transactions with row locks | | PLANNED |
| 11 | An API Resource shapes the response. Lists are paginated (`page`, `per_page` ≤ 50) with `meta` and `links` | `app/Http/Resources` | PLANNED Phase 1 |
| 12 | Any exception on `api/*` or a JSON request becomes the error envelope `{ "error": { "code", "message", "details", "requestId" } }`. Internal messages stay hidden unless `APP_DEBUG=true` | `app/Support/ApiErrorRenderer.php` | IMPLEMENTED |
| 13 | The SPA turns failures into an `ApiError` with `status`, `code`, `details` and `requestId` (`NETWORK_ERROR` when there is no response). TanStack Query never retries 4xx and retries network/5xx once | `toApiError()`, `queryClient.ts` | IMPLEMENTED |

### 5.2 Authenticated, state-changing request (sequence)

The auth, Form Request, Policy and Action steps are PLANNED. The rest is implemented.

```mermaid
sequenceDiagram
    autonumber
    participant SPA as React SPA
    participant API as Laravel API
    participant DB as MySQL
    SPA->>API: GET /sanctum/csrf-cookie (with credentials)
    API-->>SPA: 204, Set-Cookie XSRF-TOKEN and foreventsph-session
    SPA->>API: POST /api/v1/... with cookies and X-XSRF-TOKEN
    Note over API: AssignRequestId, CORS, Sanctum session and CSRF, throttle:api
    Note over API: planned: auth:sanctum, Form Request, Policy, Action
    API->>DB: queries or transaction
    DB-->>API: rows
    API-->>SPA: JSON Resource or error envelope, always with X-Request-Id
```

### 5.3 Error codes (implemented mapping)

| Status | Code |
|---|---|
| 401 | `UNAUTHENTICATED` |
| 403 | `FORBIDDEN` |
| 404 | `NOT_FOUND` |
| 405 | `METHOD_NOT_ALLOWED` |
| 409 | `CONFLICT` |
| 413 | `PAYLOAD_TOO_LARGE` |
| 419 | `CSRF_TOKEN_MISMATCH` |
| 422 | `VALIDATION_ERROR` |
| 429 | `RATE_LIMITED` |
| 503 | `SERVICE_UNAVAILABLE` |
| Other 5xx | `SERVER_ERROR` |
| Any other status, including 400 | `HTTP_ERROR` (400 has no dedicated code yet) |

The `Retry-After`, `X-RateLimit-*` and `Allow` headers are passed through.

The health endpoint is the one exception to the envelope. When the database fails it returns **503 with the normal health body** (`status: "degraded"`, `checks.database: "unavailable"`) and never leaks connection details. Laravel's stock `/up` health route is also enabled.

---

## 6. Frontend state management

| Kind of state | Tool | Status |
|---|---|---|
| Server state (anything that comes from the API) | **TanStack Query**. Defaults: `staleTime` 30 s, no refetch on window focus, no retry on 4xx, one retry on network/5xx. Query keys are arrays `[domain, entity, params]`, e.g. `['system', 'health']` | IMPLEMENTED (only the health query exists) |
| Current user / session | A server-state query, e.g. `['auth', 'me']` → `GET /api/v1/auth/me`, invalidated on login and logout. Never stored in `localStorage`, and no tokens in the browser [R] | PLANNED Phase 1 |
| Forms | **React Hook Form + Zod** (`@hookform/resolvers`). Zod mirrors the server rules for UX only. Server `422` errors are mapped back onto fields from `error.details` | Libraries installed; no forms yet (PLANNED Phase 1) |
| Search and filter state | **URL query parameters** (`?category=photography&location=kabankalan-city&event=wedding&page=2`) through React Router search params, so back/forward and sharing work (blueprint §7.5) | PLANNED Phase 1 |
| Local UI state | `useState` / `useReducer` inside components | As needed |
| Global client store (Redux, Zustand…) | **None until a real need appears** [R]. Adding one requires an ADR | — |
| Runtime configuration | `VITE_*` variables are validated by Zod at startup (`src/lib/env.ts`). Invalid config throws a readable error, and `VITE_APP_NAME` must equal `foreventsPh` | IMPLEMENTED |

---

## 7. Application experiences

One SPA serves four experiences, each with its own layout and route guard [R]. The API mirrors them with route groups. The frontend paths and API prefixes below are **recommendations [R]**. The endpoint catalogue will live in `API_DOCUMENTATION.md`.

| Experience | Users | SPA routes [R] | Layout | API prefix [R] | Phase |
|---|---|---|---|---|---|
| **Public** | Guests and everyone | `/`, `/suppliers` (search, URL filters), `/suppliers/:slug` (FR-02), `/categories/:slug`, `/locations/:slug`, `/about`, `/contact`, `/terms`, `/privacy`, `/login`, `/register` | `PublicLayout`, **IMPLEMENTED** (only `/` and the `*` 404 route exist) | `/api/v1/suppliers`, `/api/v1/categories`, `/api/v1/locations`, `/api/v1/suppliers/{slug}/inquiries` (guest inquiry per OD-03), `/api/v1/auth/*` | 1 |
| **Customer** | Registered customers | `/account`, `/account/favorites`, `/account/event-requests`, `/account/inquiries`, `/account/proposals`, `/account/settings` | `AccountLayout`, PLANNED | `/api/v1/customer/*` (auth:sanctum + customer role) | 2–3 |
| **Supplier** | Supplier owners (staff later, OD-10) | `/supplier` (dashboard), `/supplier/profile`, `/supplier/portfolio`, `/supplier/packages`, `/supplier/inquiries`, `/supplier/leads`, `/supplier/proposals`, `/supplier/subscription` | `SupplierLayout`, PLANNED | `/api/v1/supplier/*` (membership via `supplier_users`, Policies) | 1–4 |
| **Admin** | Admins and super-admins | `/admin`, `/admin/verifications`, `/admin/suppliers`, `/admin/taxonomy`, `/admin/plans`, `/admin/audit-log`, `/admin/settings` | `AdminLayout`, PLANNED | `/api/v1/admin/*` (Gates, audited, TOTP 2FA in production [R]) | 1–4 |

The router file already reserves these areas: *"Customer (/account), supplier (/supplier) and admin (/admin) areas get their own layouts and guards in later phases."*

Guards in the SPA only improve the user experience. Laravel Policies and Gates enforce every permission [C]. Private areas are never indexed (§8).

---

## 8. SEO approach for an SPA — open decision OD-08

A client-rendered SPA sends crawlers and link-preview bots an almost empty `index.html`, which makes supplier pages hard to discover (blueprint §19 risk "SPA weak for SEO"). ADR-0002 carries the SEO and brand governance intent forward; this section adapts it to an SPA.

### 8.1 Current state (IMPLEMENTED)

- `index.html` has `lang="en-PH"`, `<title>foreventsPh</title>`, a static description, `theme-color #FFFFFF` and **`<meta name="robots" content="noindex, nofollow">`**. The `noindex` tag stays until the owner approves public launch.
- `usePageTitle()` sets titles on the client: `foreventsPh — Event suppliers in Kabankalan City` on the home page, `<Page> · foreventsPh` elsewhere.
- No sitemap, web app manifest, Open Graph/Twitter cards or structured data exist yet.
- The API's `public/robots.txt` is the stock Laravel file (`User-agent: *` / `Disallow:`), which allows everything. See §11.

### 8.2 Options

| Option | How it works | Pros | Cons |
|---|---|---|---|
| **A. Prerender public routes** (default until decided) | At build or deploy time, a script fetches published suppliers, categories and locations from the API. It writes a static HTML snapshot for each public URL, with full content, meta tags and JSON-LD. Nginx serves the snapshot and the SPA takes over in the browser. Publishing or unpublishing a supplier triggers a re-render job | No Node.js runtime in production; fast; fits the static `app.{domain}` host | Needs a re-render pipeline. Content can lag until the next re-render, and many pages mean longer builds |
| **B. Server-side rendering** | React Router framework mode (or similar) runs as a Node.js process behind Nginx, for public routes only | Always fresh, per-request metadata | Adds a Node.js service to run and monitor; more moving parts on one VPS |
| C. Dynamic rendering for bots only | Serve different HTML to crawlers | — | Not recommended: a deprecated practice that risks being treated as cloaking |

Every option keeps the rule from blueprint §12: **no React rendered inside Laravel**.

### 8.3 Requirements regardless of the option [R]

- **Brand:** exactly `foreventsPh` in `<title>`, `og:site_name`, social cards, the site's JSON-LD `name`, the PWA manifest `name`/`short_name` and email templates. Lowercase technical identifiers (`foreventsph-api`, cookie names) are fine.
- **Metadata:** every public page gets a unique title and description built from real, approved content, and a self-referencing canonical URL on `https://app.{domain}` (domain OD-01). Open Graph and Twitter card images come from real portfolio variants.
- **Indexability:**
  - Indexable: `published` suppliers, and category and location pages that have real content.
  - `noindex` and left out of the sitemap: draft, unpublished, suspended and rejected suppliers; thin or empty pages; filtered search-result permutations; and all `/account`, `/supplier`, `/admin`, `/login` and `/register` routes.
- **Soft 404s:** the Nginx history fallback answers `200 index.html` for unknown URLs. Prerendered or SSR pages must return a real `404`/`410` for unknown or unpublished suppliers. A slug change returns a `301` to the new slug (FR-02).
- **Sitemap:** generated from the API, listing only published suppliers and approved category and location pages. It is regenerated on publish/unpublish and referenced from `robots.txt` on `app.{domain}`.
- **robots.txt:** on `app.{domain}`, allow public routes and disallow private areas. On `api.{domain}`, disallow everything.
- **Structured data:** `Organization`/`WebSite` for foreventsPh, and `LocalBusiness` (or a more specific type) for each supplier, using only real supplier-provided fields. **No** `AggregateRating` or `Review` markup until real, eligible reviews exist (Phase 5, OD-14). Never fabricate ratings, reviews, statistics or claims.
- **Performance:** public pages meet NFR-03 (LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms at p75). Phase 1 must code-split the current 531 kB (170 kB gzip) bundle.
- **Approval:** removing `noindex`, submitting sitemaps, and enabling Search Console or any external analytics all need owner approval.

---

## 9. Environment configuration

The values below are **placeholders only**. Real secrets live only in each machine's API `.env`. The frontend's `VITE_*` values are public by design. Neither `.env` nor `.env.local` is committed, and this document does not reproduce their values. "Production" values are PLANNED and depend on OD-01 (domain), OD-09 (hosting/storage) and OD-16 (mail).

### 9.1 API — `foreventsph-api/.env.example` (every key)

| Key | Purpose | Local value | Staging/production value (PLANNED) |
|---|---|---|---|
| `APP_NAME` | App name; also the base of the session cookie name (`foreventsph-session`) | `foreventsPh` | `foreventsPh` |
| `APP_ENV` | Environment name | `local` | `staging` / `production` |
| `APP_KEY` | Encryption key for cookies, sessions and encrypted values | generated by `php artisan key:generate` | Unique per environment, generated on the server. Never copied between environments |
| `APP_DEBUG` | Show exception details | `true` | **`false`** (always) |
| `APP_URL` | Base URL of the API | `http://localhost:8000` | `https://api.{domain}` |
| `APP_LOCALE` | Default locale | `en` | `en` |
| `APP_FALLBACK_LOCALE` | Fallback locale | `en` | `en` |
| `APP_FAKER_LOCALE` | Locale for factories/seeders | `en_PH` | `en_PH` (factories are not used in production) |
| `APP_MAINTENANCE_DRIVER` | Where `php artisan down` state is stored | `file` | `file` (single server) |
| `BCRYPT_ROUNDS` | Password hashing cost | `12` | `12` or higher (Argon2id is an option [R]) |
| `LOG_CHANNEL` | Log channel | `stack` | `stack` |
| `LOG_STACK` | Channels in the stack | `single` | `daily` with retention, or `single` + logrotate [R] |
| `LOG_DEPRECATIONS_CHANNEL` | Deprecation warnings | `null` | `null` |
| `LOG_LEVEL` | Minimum log level | `debug` | `warning` (or `info` during stabilization) [R] |
| `FRONTEND_URL` | SPA origin. CORS falls back to it, and email links use it (`config('app.frontend_url')`) | `http://localhost:5173` | `https://app.{domain}` |
| `CORS_ALLOWED_ORIGINS` | Comma-separated browser origins allowed to call the API; no wildcards | `http://localhost:5173` | `https://app.{domain}` |
| `SANCTUM_STATEFUL_DOMAINS` | Hosts (with port) that get cookie/session SPA auth | `localhost:5173,127.0.0.1:5173` | `app.{domain}` |
| `API_RATE_LIMIT_PER_MINUTE` | Budget for the default `api` limiter | `60` | `60` (tune after load tests) |
| `DB_CONNECTION` | Database driver | `mysql` | `mysql` |
| `DB_HOST` | Database host | `127.0.0.1` | `127.0.0.1` (MySQL bound to loopback) |
| `DB_PORT` | Database port | `3306` | `3306` |
| `DB_DATABASE` | Schema name | `foreventsph` | `foreventsph` (staging uses a separate server or schema) |
| `DB_USERNAME` | Least-privilege app user | `foreventsph` | A dedicated user per environment |
| `DB_PASSWORD` | App user password | Chosen by the owner when running `create-local-mysql.sql` | A strong random secret, stored only in the server's `.env` |
| `SESSION_DRIVER` | Session storage | `file` | **`database`** (or `redis`) |
| `SESSION_LIFETIME` | Idle minutes before the session expires | `120` | `120` (shorter idle timeout for admins [R]) |
| `SESSION_ENCRYPT` | Encrypt session payloads at rest | `false` | `true` [R] |
| `SESSION_PATH` | Cookie path | `/` | `/` |
| `SESSION_DOMAIN` | Cookie domain | `null` (cookie limited to the host on localhost) | **`.{domain}`** (shared by `app.` and `api.`) |
| `SESSION_SECURE_COOKIE` | HTTPS-only cookies | `false` | **`true`** |
| `SESSION_SAME_SITE` | SameSite attribute | `lax` | `lax` |
| `CACHE_STORE` | Cache backend (also holds the rate-limiter counters) | `file` | **`database`** or `redis` |
| `QUEUE_CONNECTION` | Queue backend | `database` | `database` (Redis later if needed) |
| `BROADCAST_CONNECTION` | Broadcasting | `log` | `log` (no real-time features planned) |
| `FILESYSTEM_DISK` | Default disk | `local` | `s3` once OD-09 is decided |
| `AWS_ACCESS_KEY_ID` | Object storage access key | empty | A key per environment, scoped to one bucket |
| `AWS_SECRET_ACCESS_KEY` | Object storage secret | empty | Secret, in the server `.env` only |
| `AWS_DEFAULT_REGION` | Bucket region | empty | Depends on the provider |
| `AWS_BUCKET` | Bucket name | empty | One bucket per environment |
| `AWS_ENDPOINT` | S3-compatible endpoint (R2, Wasabi, Spaces…) | empty | Provider endpoint URL |
| `AWS_URL` | Public base URL for media | empty | CDN or bucket public URL for variants |
| `AWS_USE_PATH_STYLE_ENDPOINT` | Path-style addressing | `false` | Depends on the provider |
| `MAIL_MAILER` | Mail transport | `log` (written to `storage/logs`) | `smtp` or a provider API (OD-16) |
| `MAIL_SCHEME` | SMTP scheme | `null` | Depends on the provider |
| `MAIL_HOST` | SMTP host | `127.0.0.1` | Provider host |
| `MAIL_PORT` | SMTP port | `2525` | Provider port |
| `MAIL_USERNAME` | SMTP user | `null` | Secret |
| `MAIL_PASSWORD` | SMTP password | `null` | Secret |
| `MAIL_FROM_ADDRESS` | Sender address | `no-reply@example.com` (placeholder) | An address on the approved domain |
| `MAIL_FROM_NAME` | Sender name | `${APP_NAME}` → `foreventsPh` | `foreventsPh` |

The test suite ignores the `.env` database settings. `phpunit.xml` forces SQLite in memory, array cache, session and mail, and the `sync` queue (see `TESTING_STRATEGY.md`).

### 9.2 Frontend — `foreventsph-frontend/.env.example` (every key)

Everything prefixed `VITE_` is **compiled into the public JavaScript bundle**. Never put secrets, API keys, tokens or credentials here. Local overrides go in `.env.local`, which the `*.local` rule keeps out of git.

| Key | Purpose | Local value | Production value (PLANNED, set in CI at build time) |
|---|---|---|---|
| `VITE_API_BASE_URL` | Base URL of the versioned API used by Axios | `http://localhost:8000/api/v1` | `https://api.{domain}/api/v1` |
| `VITE_API_ORIGIN` | API origin for `/sanctum/csrf-cookie` | `http://localhost:8000` | `https://api.{domain}` |
| `VITE_APP_NAME` | Display name. Validation rejects anything other than `foreventsPh` | `foreventsPh` | `foreventsPh` |

If a variable is missing, `src/lib/env.ts` falls back to the local defaults above. Production builds must set all three explicitly.

---

## 10. Scaling notes [R]

**Sizing assumption.** The marketplace serves Kabankalan City first and then, after validation, Negros Island only: Negros Occidental and Negros Oriental [C]. There is no plan to expand beyond Negros. At this scale, traffic is expected to be a few hundred to a few thousand suppliers and modest concurrent traffic. That is well within one well-tuned VPS running Nginx, PHP-FPM, MySQL, a queue worker and the scheduler. The design must not take on complexity for a national scale that is out of scope.

- **Stay a modular monolith.** One Laravel API, one SPA and one MySQL database. No microservices, no Elasticsearch, and no separate search or notification services [C]. Domain boundaries are folders (`Services/`, `Actions/`, `components/<domain>/`, `lib/<domain>/`), not separately deployed services.
- **Single VPS for Kabankalan and Negros-wide.** Size the VPS after pilot load tests (NFR-04: API p95 ≤ 500 ms for public reads). Expect to scale vertically (more CPU/RAM) when Negros-wide opens, not to add servers.
- **Optimizations, in order:**
  1. Indexes and query review. No N+1 queries; `Model::shouldBeStrict()` is already on outside production.
  2. OPcache, plus Laravel's config, route and event caches.
  3. HTTP caching of public, non-personal API reads (short `Cache-Control`, ETags).
  4. An application cache on Redis, only if measurements show it is needed.
  5. A CDN in front of object storage for media variants. Images are the largest traffic cost on mobile networks.
- **Safety valve, not a plan:** if a single VPS ever falls short, the first steps are moving MySQL to a managed instance, then adding a second API node behind a load balancer. That step requires an ADR. It also requires shared sessions and cache (database or Redis), uploads only to object storage, a configured `TrustProxies`, and the scheduler on one node only (`onOneServer()`). Writing the code this way from the start (no local-disk uploads in production, no in-process state) keeps that option open at no extra cost.
- **Queues:** keep `database` queues. Split them into named queues (`media`, `matching`, `mail`) when one workload starts delaying another. Switch to Redis only if measurements require it.
- **Search:** MySQL FULLTEXT plus category and location filters is sufficient for a Negros-scale catalogue. Revisit only with an ADR if measured relevance or latency fails NFR-04.
- **Locations data:** the taxonomy only needs the cities and municipalities of Negros Occidental and Negros Oriental, with the province as parent (blueprint §7.3 province-wide coverage). Which area opens after Kabankalan is [TBD] (OD-19), and opening one is a data/configuration change, not an architecture change.
- **Frontend:** route-level code splitting, image `srcset` from the `thumb`/`card`/`large` variants, and lazy loading below the fold. Mobile data costs matter for the target users.

---

## 11. Known gaps and inconsistencies (2026-12-19)

| Item | Detail | Suggested action |
|---|---|---|
| Rate limiting | `api`, `login`, `register`, `password-reset` and `verification-resend` exist (WP-1.2). The inquiry and upload limiters are not implemented | Phase 1 (WP-1.6, WP-1.10) |
| `cn()` helper | `src/lib/utils.ts` re-exports `cn` from the npm package `cn` (maintained by shadcn) instead of the usual `clsx` + `tailwind-merge` helper | Check conflicting-class merging in Phase 1; switch if needed |
| Local MySQL | Database and user not created yet, so `/api/v1/health` reports `degraded` | Owner runs `database/local/create-local-mysql.sql` (KNOWN_ISSUES KI-001) |
| PHP extensions | `gd` and `intl` are not enabled locally | Enable before Phase 1 image processing (KNOWN_ISSUES) |
| `/up` | Laravel's built-in liveness route remains and does not check the database | Monitor `/api/v1/health`; optionally remove `/up` in Phase 1 |
| Health check scope | Checks only the database. Reporting image driver (`gd`/`imagick`) availability is planned for Phase 1 (blueprint §19) | Phase 1 |
