# foreventsPh — REST API documentation

| | |
|---|---|
| Document | FEPH-API-001 |
| Version | 0.1.0 |
| Date | 2026-12-19 |
| Governed by | `MASTER_BLUEPRINT.md` §12 (API), §3 (roles), §8–§9 (requests, leads, inquiries), §13–§15 (security, privacy, storage) |
| API repository | `foreventsph-api` (Laravel 13, Sanctum 4) |
| Client | React 19 pages in the same Laravel app, `resources/js` (Inertia, TanStack Query, Zod; ADR-0007) |

> **Status banner — read first.**
> **Implemented (Phase 0 and WP-1.1–WP-1.9, plus WP-1.10 supplier inbox foundation):** the API foundation, supplier authentication/profile, taxonomy, services/packages, portfolio, verification/publication review, public supplier discovery and the initial supplier inquiry inbox/status API. WP-1.10 remains **in progress**: public inquiry submission, consent capture, contact verification, inquiry limiter, spam heuristic and supplier notifications are not yet implemented. Section 5 documents verified endpoints; section 6 remains planned except where explicitly marked implemented.
> Tags follow the blueprint: **[C]** confirmed, **[R]** recommended, **[TBD]** open decision (with its `OD-xx` id from blueprint §21).

---

## Contents

1. Conventions
2. Authentication (Sanctum SPA cookies)
3. CORS, rate limiting and request ids
4. Error envelope
5. Implemented endpoints
6. Planned endpoint catalogue (PLANNED — not implemented)
7. Versioning, breaking changes and contract synchronisation
8. Open items

---

## 1. Conventions

### 1.1 Base URLs

| Environment | API base | Origin (for `/sanctum/*`, `/up`, `/`) |
|---|---|---|
| Local (implemented) | `http://localhost:8000/api/v1` | `http://localhost:8000` |
| Staging / production | `https://api.<domain>/api/v1` [TBD OD-01] | `https://api.<domain>` [TBD OD-01] |

The React pages are served by the same Laravel app (ADR-0007) and call `/api/v1` on their own origin (`API_BASE` in `resources/js/lib/api.ts`). Never invent a production domain; it is pending OD-01.

### 1.2 Format [C]

- Requests and responses are JSON (`Content-Type: application/json`), UTF-8. Portfolio image uploads use `multipart/form-data`.
- Clients send `Accept: application/json`. The API renders JSON errors for every `api/*` path and for any request that expects JSON (`bootstrap/app.php`). The frontend client (`resources/js/lib/http.ts`) always sends `Accept: application/json` and `X-Requested-With: XMLHttpRequest`.
- **Resource responses (planned) [C]:** every business response is shaped by a Laravel API Resource, wrapped in `data`:
  ```json
  { "data": { "id": "01JFG8Z0Q5T7N4W3K2H1M9P6RX", "...": "..." } }
  ```
  Operational endpoints (`/api/v1/health`, `/`, `/up`) are **not** wrapped.
- Field names are `snake_case` in resources [R]. Exception: the error envelope uses `requestId` (implemented as such; see §4).

### 1.3 Identifiers [C]/[R]

- Sequential database ids are **never** exposed in URLs or payloads (blueprint §11.1).
- Public supplier pages and taxonomy use **slugs**: `/suppliers/{slug}`, `/categories/{slug}`, `/locations/{slug}`, `/event-types/{slug}`. Slugs are unique, lowercase and stable; a supplier slug change creates a redirect (FR-02) [R].
- Every other entity exposed through the API uses a **ULID** (26 characters, Crockford base32, e.g. `01JFG8Z0Q5T7N4W3K2H1M9P6RX`) stored in a `ulid CHAR(26)` column and used as the route key. The JSON field is `id` and holds the ULID [R].
- [R] Unknown or unauthorised ULIDs for private resources should return `404 NOT_FOUND` (policy `denyAsNotFound()`), so the existence of other users' records is not disclosed.

### 1.4 Dates, times and money

- Timestamps are stored in UTC (`config/app.php` `timezone = UTC`, implemented) and returned as ISO-8601 with offset, e.g. `2026-12-19T08:30:00+00:00` (as `now()->toIso8601String()` produces in the health endpoint).
- Date-only fields (event date, availability dates) are `YYYY-MM-DD` [R]. They are calendar dates in Philippine time (Asia/Manila) and carry no time zone [R].
- Money is stored as `DECIMAL(12,2)` in PHP (Philippine peso, implicit currency) and returned as a **decimal string**, e.g. `"price_from": "15000.00"`, never as a float [R]. Clients format it for display (`₱15,000`).

### 1.5 Pagination [R] (planned; NFR-08)

- Every list endpoint is paginated: `?page=1&per_page=24`. `per_page` defaults to 12–24 depending on the endpoint and is capped at **50**; larger values are clamped or rejected with `422` [R].
- Response format (Laravel paginator through a ResourceCollection):
  ```json
  {
    "data": [ { "id": "01JFG8Z0Q5T7N4W3K2H1M9P6RX", "name": "Sample Studio" } ],
    "links": { "first": "…?page=1", "last": "…?page=4", "prev": null, "next": "…?page=2" },
    "meta": { "current_page": 1, "from": 1, "last_page": 4, "path": "…/api/v1/suppliers", "per_page": 24, "to": 24, "total": 90, "links": [] }
  }
  ```
- Cursor pagination may be introduced for large feeds (notifications, audit logs) later; it would use `meta.next_cursor` / `meta.prev_cursor`.
- Filters are plain query parameters that mirror the SPA URL (`?category=photography&location=kabankalan-city&event=wedding&page=2`, blueprint §7.5).

---

## 2. Authentication — Sanctum SPA cookies [C]

**Implemented:** Sanctum is installed; `$middleware->statefulApi()` adds Sanctum's `EnsureFrontendRequestsAreStateful` to the `api` group; the `/sanctum/csrf-cookie` route exists; `config/sanctum.php` uses the `web` guard. **Not implemented:** login, logout, registration, current-user, password reset and email verification endpoints (planned in §6.2).

### 2.1 Flow

1. The page calls `GET /sanctum/csrf-cookie` on its own origin (`ensureCsrfCookie()` in `resources/js/lib/api.ts`). The response is `204` and sets two cookies:
   - `XSRF-TOKEN` — readable by JavaScript (not `HttpOnly`, by design).
   - `foreventsph-session` — the session cookie (`HttpOnly`; name derived from `APP_NAME`).
2. The frontend client (`resources/js/lib/http.ts`) reads `XSRF-TOKEN` and sends it back as the `X-XSRF-TOKEN` header on every request.
3. The page posts credentials to Fortify's `POST /login` (§6.2). Laravel authenticates against the `web` session guard and **regenerates the session id** [R, required].
4. Subsequent requests from a stateful origin are authenticated by the session cookie; state-changing requests are CSRF-checked.
5. `POST /logout` invalidates the session and regenerates the CSRF token.

No tokens are stored in `localStorage` or `sessionStorage` (stated in `client.ts`). Sanctum personal access tokens are reserved for future native apps (blueprint §12) and are not issued to the SPA.

### 2.2 Requirements

- **Same origin.** Session cookies are `SameSite=Lax` (`SESSION_SAME_SITE=lax`). Pages and API share one origin (ADR-0007); locally `http://localhost:8000`. Do **not** mix `localhost` and `127.0.0.1`.
- **Stateful domains.** The app's host:port must be listed in `SANCTUM_STATEFUL_DOMAINS` (local default: `localhost:8000`). Requests from other origins are treated as stateless (no session, no cookie auth).
- **Session domain.** Local: `SESSION_DOMAIN=null` (host-only). Production: the shared parent domain, e.g. `.<domain>` [TBD OD-01].
- **Secure cookies.** `SESSION_SECURE_COOKIE=true` in staging/production (HTTPS only). `.env.example` uses `false` for local HTTP.
- **CSRF failure** returns `419 CSRF_TOKEN_MISMATCH`; the SPA should re-fetch `/sanctum/csrf-cookie` once and retry, then ask the user to refresh.
- **Unauthenticated** requests to protected endpoints return `401 UNAUTHENTICATED` JSON (never a redirect).

---

## 3. CORS, rate limiting and request ids

### 3.1 CORS [C] — implemented (`config/cors.php`)

| Setting | Value |
|---|---|
| Paths | `api/*`, `sanctum/csrf-cookie` |
| Allowed origins | None by default: the app calls its own API from the same origin (ADR-0007). Only origins listed in `CORS_ALLOWED_ORIGINS` (comma-separated) are allowed. No wildcard, no patterns. The file stays so Laravel's `*` default never applies. |
| Allowed methods | `GET, POST, PUT, PATCH, DELETE, OPTIONS` |
| Allowed headers | `Accept, Authorization, Content-Type, X-Requested-With, X-XSRF-TOKEN, X-Request-Id` |
| Exposed headers | `X-Request-Id` |
| Credentials | `true` |
| Preflight cache | `max_age` 600 s |

Behaviour note (verified in `CorsApiTest`): with exactly one allowed origin, the CORS middleware answers every preflight with that configured origin, even when a foreign origin asks. Browsers still block the foreign origin because the header does not match it. The tests assert that a foreign origin is never echoed and `*` is never returned. Details in `SECURITY_GUIDELINES.md` §3.2.

Planned additions: an `Idempotency-Key` request header (Phase 4 payment/credit actions) must be added to `allowed_headers` when introduced; `X-RateLimit-*` and `Retry-After` may be added to `exposed_headers` if the SPA needs to read them.

### 3.2 Rate limiting

**Implemented:** the `api` limiter (`AppServiceProvider`) allows `API_RATE_LIMIT_PER_MINUTE` requests per minute (default **300**, WP-7.1) per signed-in user id. Guests share `API_GUEST_RATE_LIMIT_PER_MINUTE` (default **300**) per IP address, because mobile carriers put many visitors behind one address. It is applied to the whole `/api/v1` group (`routes/api.php`, `throttle:api`). It does **not** apply to `/`, `/up` or `/sanctum/csrf-cookie`. Successful responses carry `X-RateLimit-Limit` and `X-RateLimit-Remaining`; a `429` carries `Retry-After`, `X-RateLimit-Limit` and `X-RateLimit-Remaining`.

**Implemented named limiters (WP-1.2 and WP-1.6, `AppServiceProvider`).** Keys are SHA-256 hashes, so raw emails and IPs are never cache keys. In every limit, "IP" means the whole IPv4 address, or the /64 block of an IPv6 address (`VisitorAddress`), because one IPv6 connection can use every address in its block.

| Limiter | Key | Limit | Routes |
|---|---|---|---|
| `login` | email + IP; also IP alone; also email alone | 5/min; 20/min per IP; 10 refused sign-ins (`422`)/15 min per email, from all addresses together, counted apart for each browser that admin signed in from before (cookie `admin_device`) | `POST /login` |
| `two-factor` | IP; also the account | 20/min per IP; 10 wrong codes (`422`)/15 min per account, counted apart for each known browser as in `login` | `POST /two-factor-challenge`, `POST /admin/two-factor`, `POST /admin/two-factor/confirm` (WP-9.6) |
| `google-sign-in` | IP | 10/min | `POST /auth/google` |
| `password-reset` | email + IP; also IP alone | 3/15 min; 20/15 min per IP | `POST /forgot-password`, `POST /reset-password` |
| `verification-resend` | user id (IP for guests) | 6/hour | `POST /auth/email/verification-notification`, `GET /auth/email/verify/…` |
| `uploads` | authenticated user id (IP fallback) | 10/min | `POST /supplier/businesses/{supplier}/portfolio` |
| `contact-clicks` | user id (IP for guests) | 60/min | `POST /suppliers/{slug}/contact-clicks` (WP-2.8) |
| `event-plan-creates` | user id | 20/hour, new plans only | `POST /me/event-plans` (WP-6.1) |
| `event-plan-copies` | user id | 10/hour, successful copies only | `POST /event-plans/{slug}/copy` (WP-6.1) |
| `event-plan-invites` | user id | 20/hour, successful invites only | `POST /me/event-plans/{plan}/invites` (WP-6.1) |
| `event-plan-publish` | user id | 10/hour, successful submissions only | `POST /me/event-plans/{plan}/publication` (WP-6.1) |

**Named limiter status [R].** `login`, `google-sign-in`, `password-reset`, `verification-resend` and `uploads` are active on their routes. The `inquiries` limiter is now configured with the proposed IP/contact buckets, but is not attached until the public inquiry submission route is implemented. `reports` remains planned:

| Limiter | Key | Proposed limit | Phase |
|---|---|---|---|
| `login` | email + IP | 5/min [C] (blueprint §13) | 1 |
| `google-sign-in` | IP | 10/min (ADR-0004) | 1 |
| `password-reset` | email + IP | 3/15 min | 1 |
| `verification-resend` | user | 6/hour | 1 |
| `inquiries` | signed-in user id, else IP | A brake on bursts: 20/min per account, 60/min per IP, refused forms included. The limits on **saved** inquiries (BR-112) are counted in the database under a lock: 5/hour per customer account; for guests 30/hour per IP and 5/hour per contact; 3/day per contact per supplier. Over one of these: `429 RATE_LIMITED` with the waiting time in the message and `details.retry_after_seconds` [implemented WP-9.32, ADR-0011] | 1 |
| `uploads` | authenticated user id (IP fallback) | 10/min [implemented WP-1.6] | 1 |
| `reports` | IP **and** signed-in user | 5/hour each [implemented WP-2.11] | 2 |
| `contact` (site contact form) | IP | 5/hour | 1 |
| `inquiry-messages` | user | 30/hour; only saved messages count, removed ones too, again in the database under a lock [implemented WP-2.6; provisional default, owner to confirm] | 2 |
| `event-requests` | user | 20 tries/min; 5 saved/day are counted in the database | 2 |
| `proposals` | supplier | 60/day | 3 |
| `applications` | user | 20/day [implemented WP-8.1] | 8 |
| `payments` / `credits` | supplier | 10/min | 4 |

### 3.3 Request ids — implemented (`AssignRequestId`)

- Global middleware (prepended to every web and API request).
- If the client sends `X-Request-Id` matching `^[A-Za-z0-9-]{8,64}$`, it is reused; otherwise a new UUID v4 is generated (malformed values such as `<script>…` are replaced — tested).
- The id is added to the log context (`request_id`), returned in the `X-Request-Id` response header and included in error bodies as `error.requestId`.
- Request ids are for **correlation only**; they are client-influenced and must never be used for authorisation or idempotency.

---

## 4. Error envelope — implemented (`app/Support/ApiErrorRenderer.php`)

Every error for a path under `api/*`, or for any request that expects JSON, is rendered as:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The submitted data is invalid.",
    "details": { "email": ["The email field is required."] },
    "requestId": "9b2f6f0e-2c1d-4a63-9a57-3c1f0f5b2e11"
  }
}
```

- `details` is the field → messages map for validation errors and an empty object `{}` for every other error.
- `message` is a fixed, user-safe string. Exception messages are **never** returned, except the `500` case when `APP_DEBUG=true` (local only).
- Headers copied from the underlying HTTP exception (when present): `Retry-After`, `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `Allow`.

### 4.1 Every code the renderer can produce

| HTTP | `code` | `message` | Typical cause |
|---|---|---|---|
| 400 | `BAD_REQUEST` | The request is malformed. | HTTP 400; also text that is not valid UTF-8 or holds a NUL byte |
| 403 | `SESSION_REQUIRED` | Sign in from the foreventsPh website. | `POST /auth/google` sent from outside the site |
| 401 | `UNAUTHENTICATED` | Please sign in to continue. | `AuthenticationException` or HTTP 401 |
| 403 | `FORBIDDEN` | You are not allowed to perform this action. | Policy/Gate denial, `AuthorizationException`, Sanctum origin mismatch, HTTP 403 |
| 404 | `NOT_FOUND` | The requested resource was not found. | Unknown route, `ModelNotFoundException`, `denyAsNotFound()` (tested: unknown `/api/v1/*` route) |
| 405 | `METHOD_NOT_ALLOWED` | This method is not supported for this endpoint. | Wrong verb; `Allow` header included (tested: `POST /api/v1/health`) |
| 409 | `CONFLICT` | The request conflicts with the current state. | HTTP 409 (planned for state transitions, duplicates) |
| 413 | `PAYLOAD_TOO_LARGE` | The submitted data is too large. | `PostTooLargeException` / HTTP 413 |
| 419 | `CSRF_TOKEN_MISMATCH` | Your session expired. Refresh and try again. | Missing/invalid `X-XSRF-TOKEN` or expired session |
| 422 | `VALIDATION_ERROR` | The submitted data is invalid. | `ValidationException` (Form Requests); `details` holds field errors |
| 403 | `ACCOUNT_SUSPENDED` | This account is suspended. … (a refused Google sign-in can add the reason and a review link in `details`, §5.25) | Login or any `active`-guarded route for a user whose status is not `active` (`ApiException::accountSuspended`); the session is ended |
| 429 | `RATE_LIMITED` | Too many requests. Please wait and try again. | `ThrottleRequestsException`; `Retry-After` included |
| 409 | `SUPPLIER_DELETED` | This business was deleted, so its photos stay offline. | `POST /admin/portfolio/{item}/restore` for a photo of a deleted business |
| 409 | `ALREADY_REMOVED`, `NOT_REMOVED`, `BADGE_UNCHANGED`, `RANKING_UNCHANGED` | … Reload the page. | Another admin already removed or restored the photo or badge, or changed the ranking exclusion |
| 409 | `REVIEW_NOT_AVAILABLE` | A review of this decision was already asked for, or the decision no longer applies. Reload the page. | Asking for a review twice, or of a decision that ended (§5.25) |
| 409 | `REVIEW_NOT_WAITING` | This request is no longer waiting for an answer. Reload the page. | Refusing a review request that was answered or closed (§5.25) |
| 409 | `TAXONOMY_IN_USE` | This item is used by suppliers or customer requests, so it cannot be deleted. Deactivate it instead. | `DELETE /admin/categories/{slug}` or `/admin/event-types/{slug}` while anything references it; `details.supplier_count` (0 when only requests, inquiries or deleted businesses do) |
| 403 | `EMAIL_NOT_VERIFIED` | Verify your email address first. … | `POST /supplier/businesses` by an unverified account |
| 409 | `SUPPLIER_SUSPENDED` | This business is suspended, so it cannot be changed. … | Profile edits to a suspended business (BR-049); saving or sending a proposal while suspended |
| 409 | `SUPPLIER_UNAVAILABLE` | This supplier is not available right now, … | Customer accepts a proposal from, or shares contact with, a suspended supplier. The wording does not say it was suspended |
| 409 | `BUSINESS_LIMIT_REACHED` | You can manage up to 5 businesses from one account. | Sixth business (BR-048); `details.max` |
| 503 | `GOOGLE_UNAVAILABLE` | Google sign-in is not answering right now. … | Google could not be reached or answered with a 5xx during `POST /auth/google` |
| 503 | `SERVICE_UNAVAILABLE` | The service is temporarily unavailable. | HTTP 503, e.g. maintenance mode |
| 500 / other 5xx | `SERVER_ERROR` | Something went wrong on our side. (exception message if `APP_DEBUG=true` for non-HTTP exceptions) | Any unhandled exception or other 5xx HTTP exception |
| other 4xx (incl. **400**) | `HTTP_ERROR` | The request could not be completed. | e.g. Symfony `BadRequestHttpException` (malformed request/host) |

Notes:
- `GET /api/v1/health` returns `503` with its own **health body**, not this envelope (§5.1).
- Clients must branch on `status` + `code`, never on `message` text. The frontend's `toApiError()` adds two client-only codes: `NETWORK_ERROR` (no response) and `UNKNOWN_ERROR`.

---

## 5. Implemented endpoints

### 5.1 `GET /api/v1/health`

Liveness and dependency check for the frontend connection test, uptime monitoring and deploy smoke tests (`HealthController`). Public, no auth, throttled by `api`. Runs `select 1` on the default DB connection.

**Response 200 — healthy**

```http
HTTP/1.1 200 OK
Content-Type: application/json
X-Request-Id: 1d5d0c3e-7b1a-4d8e-9f5e-0b6f4c2a9e71
X-RateLimit-Limit: 60
X-RateLimit-Remaining: 59
```
```json
{
  "status": "ok",
  "service": "foreventsPh API",
  "version": "v1",
  "time": "2026-12-19T08:30:00+00:00",
  "checks": { "database": "ok", "storage": "ok", "queue": "ok" }
}
```

**Response 503 — degraded** (database unreachable)

```json
{
  "status": "degraded",
  "service": "foreventsPh API",
  "version": "v1",
  "time": "2026-12-19T08:30:00+00:00",
  "checks": { "database": "unavailable" }
}
```

| Field | Type | Values |
|---|---|---|
| `status` | string | `ok` \| `degraded` |
| `service` | string | always `foreventsPh API` |
| `version` | string | `v1` |
| `time` | string | ISO-8601 server time (UTC) |
| `checks.database` | string | `ok` \| `unavailable` |
| `checks.storage` | string | `ok` \| `unavailable`: a test file can be written to and deleted from the private disk (2026-12-23). `unavailable` makes the status `degraded` (503) |
| `checks.queue` | string | `ok` \| `delayed` \| `unknown`: `delayed` when a database-queue job has waited over 10 minutes (worker likely stopped); informational, the status stays `ok` |

Guarantees (tested in `HealthApiTest`): no `SQLSTATE`, host, username or password appears in the body; only the exception **class** is logged (`Log::warning`), never its message. The frontend accepts both 200 and 503 and validates the body with `healthSchema` (`resources/js/lib/system/health.ts`).

### 5.2 `GET /` — service identity (`routes/web.php`)

Public, `web` middleware group, not throttled by `api`. No HTML.

```json
{ "service": "foreventsPh API", "api": "http://localhost:8000/api/v1" }
```

`api` is built with `url('/api/v1')` from `APP_URL`/request host. Because it is a `web` route, the response also sets the session and `XSRF-TOKEN` cookies.

### 5.2a `GET /share/suppliers/{slug}?photo={ulid}` — share link preview (`routes/web.php`)

Public, `web` group, `throttle:60,1`. The only HTML the API returns: a page without a UI for link crawlers (Facebook, Messenger, X). Crawlers do not run the SPA, so this page carries Open Graph tags (`og:title`, `og:description`, `og:image`, `og:image:alt`, `og:url`, `twitter:card`) and then uses JavaScript to send people to `APP_URL/suppliers/{slug}#photo-{ulid}`. Data comes from the public supplier detail (§5.10), so only publicly visible fields and photos appear. A `photo` that is not public falls back to the profile card. `og:image` is the share card (§5.2b), never a raw upload. 404 when the supplier is not publicly visible. The SPA's Share button sends this URL.

Previews only work when crawlers can reach the API, never on `localhost`. Production needs:
- `.env`: `APP_URL` = the public HTTPS origin (`og:url`, photo URLs and the redirect target are built from it; the Share button uses the page's own origin).
- `php artisan storage:link` (or a public S3-compatible disk), so `og:image` loads without signing in.
- nginx sends every path that is not a file to Laravel's `public/index.php`, `/share/` included.
- After deploy, check a link in Facebook's Sharing Debugger (developers.facebook.com/tools/debug) and use **Scrape Again** after changes.

### 5.2b `GET /share/suppliers/{slug}/card` — share card image (WP-2.14, `routes/web.php`)

Public, **outside** the `web` group (no session, no cookies), `throttle:120,1`. Returns the 1200 × 630 share card: `image/jpeg` by default, `image/png` with `format=png` (the supplier's download). Query: `template` = `editorial` | `minimalist` | `modern` | `luxury` | `bold` (default: the one suggested for the main category, `share_template` in §5.10); `photo={ulid}` = a card for that work; `feature={ulid}` = a profile card showing that photo (default: the photo with the most appreciations); `v` = content hash, ignored by the server, so link previews refetch when the card changes. An id that is not a public photo of this supplier is ignored. 404 unless the supplier is publicly visible (§5.10). `Cache-Control: public, max-age=3600` with an `ETag` (`304` on `If-None-Match`). Drawn with GD and FreeType from public profile data only; files are kept in `storage/app/private/share-cards/{supplier ulid}/` and `php artisan share-cards:prune` (daily) deletes those older than 30 days. `/share/suppliers/{slug}` (§5.2a) and the profile page use it as `og:image` (with `og:image:width`/`height`), and §5.2a also accepts `template` and `feature`. Tests: `tests/Feature/ShareCardTest.php`, `tests/Feature/SharePreviewTest.php`.

### 5.3 `GET /up` — Laravel liveness (framework `HealthCheck`)

Registered by `withRouting(health: '/up')`; excluded from maintenance mode. It dispatches the `DiagnosingHealth` event; no listeners are registered, so **it does not check the database** — use `/api/v1/health` for dependency checks.

| Request | Response |
|---|---|
| `Accept: application/json` | `200 {"status":"up"}` or `500 {"status":"down"}` |
| Browser (HTML) | `200` framework "Application up" HTML page (or `500` "experiencing problems") |

### 5.4 `GET /sanctum/csrf-cookie` — Sanctum

Public, `web` middleware, same origin. Returns `204 No Content` (empty body) and sets `XSRF-TOKEN` and the session cookie. Call it before the first state-changing request and after logout.

```http
GET /sanctum/csrf-cookie HTTP/1.1
Accept: application/json

HTTP/1.1 204 No Content
Set-Cookie: XSRF-TOKEN=eyJpdiI6…; path=/; samesite=lax
Set-Cookie: foreventsph-session=eyJpdiI6…; path=/; httponly; samesite=lax
X-Request-Id: 7c0b…
```

(`secure` is added to both cookies when `SESSION_SECURE_COOKIE=true`; expiry follows `SESSION_LIFETIME`, default 120 minutes.)

### 5.5 Authentication — implemented (WP-1.2)

JSON, Sanctum cookie session. `/auth/google` and the email routes are under `/api/v1`; sign-in, logout and password reset are **Laravel Fortify** routes at the site root (ADR-0007), with the same messages and limits as before. Call `GET /sanctum/csrf-cookie` before the first `POST`. Tested in `tests/Feature/Api/AuthApiTest.php`.

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| POST | `/auth/google` | `credential` (Google ID token); `account_type?: "supplier" (default) \| "customer"` (ADR-0006). Supplier sign-up also needs `business_name`, `accept_terms: true`; customer sign-up needs `accept_terms: true` | `200` `{ data: Me }` for an existing account; `201` when a new account is created (supplier: plus a draft supplier and the `owner` membership; customer: the `customer` role only). Email verified, no password. An existing supplier signing in as customer gets the `customer` role; an existing customer signing in as supplier is asked for a business and gets the `supplier` role (REQ-M15-03). Session id regenerated | `401 GOOGLE_TOKEN_INVALID`; `422 REGISTRATION_REQUIRED` with `details: { name, email }` when the sign-up fields are missing; `422` on `details.credential` for an admin email, an email linked to another Google account, or an email that differs from an existing account's only by accents; `403 ACCOUNT_DELETED` (deactivated); `403 ACCOUNT_SUSPENDED`; `429` |
| POST | `/login` (Fortify) | `email`, `password` | `200` `{ data: Me }`; session id regenerated. With the second sign-in step on: `200` `{ two_factor: true }` and nobody is signed in yet. There is no "remember me": the sign-in ends with the session, or after 30 minutes without a request (then `401`). **Admins only**: supplier accounts get `422` "Suppliers sign in with Google." (ADR-0004) | `422` with `details.email = ["These credentials do not match our records."]`, `403 ACCOUNT_SUSPENDED`, `429` |
| POST | `/two-factor-challenge` (Fortify) | `code` (6 digits from the app, or a recovery code) | `200` `{ data: Me }`; finishes a `/login` that answered `{ two_factor: true }`. Audit `admin.two_factor.failed` for a wrong code, `admin.two_factor.recovery_code_used` | `422` on `code`, `409 SIGN_IN_EXPIRED` (no password step in the last 5 minutes), `403 ACCOUNT_SUSPENDED`, `429` |
| POST | `/logout` (Fortify) | — | `204`; session invalidated, CSRF token regenerated. The account's other sessions get `401` at their next request | `401` |
| POST | `/forgot-password` (Fortify) | `email` | `202` `{ message }` — the same response whether or not the account exists | `422`, `429` |
| POST | `/reset-password` (Fortify) | `token`, `email`, `password`, `password_confirmation` | `200` `{ message }`; audit `account.password_reset`. The account's open sessions get `401` at their next request | `422` (invalid/expired token on `email`) |
| POST | `/auth/email/verification-notification` | — | `202` `{ message }` (`200` if already verified) | `401`, `403 ACCOUNT_SUSPENDED`, `429` |
| GET | `/auth/email/verify/{user}/{hash}` | signed query (`expires`, `signature`) | `200` `{ message, already_verified }`; no session needed | `403` (bad signature or hash), `404` |
| GET | `/me` | — | `200` `{ data: Me }` | `401`, `403 ACCOUNT_SUSPENDED` |
| PATCH | `/me` | `name` (2–100), `mobile_number?` (`09XXXXXXXXX` or `+639XXXXXXXXX`; spaces and dashes removed; empty clears it). Email is not editable (comes from Google) | `200` `{ data: Me }` (WP-2.1) | `401`, `422` |
| GET | `/me/export` | — | `200` `{ data: { exported_at, account, profile, interests, favorites, appreciations: [{ photo_id, supplier, appreciated_at }], inquiries: [{ id, supplier, contact_name, contact_email, contact_mobile, event_type, event_date, event_time, location, guest_count, budget, message, status, sent_at, messages: [{ id, from, body, removed, sent_at }] }], event_requests, notifications: [{ type, title, body, read_at, created_at }], content_reports: [{ id, target_type, supplier, photo_id, message_id, reason, details, reporter_email, status, reported_at }], decisions (about the account, and those this user asked to review; §5.25 plus `supplier` and `ended_at`; for a business the user left, only the type and their own message), businesses } }` with `Content-Disposition: attachment`; audit `account.data_exported` (WP-2.1; appreciations WP-2.3; inquiries WP-2.6, a spam-flagged one shows status `new`; notifications and content reports filed while signed in WP-2.9, never the admin's resolution note). The 30-day purge deletes the user's appreciations and lowers the photos' counts, clears `customer_user_id` on their inquiries (the supplier keeps the inquiry, Q-05) and clears `reporter_user_id` and `reporter_email` on reports they filed, and clears `sender_user_id` on inquiry messages they sent (§5.12a) | `401` |
| GET | `/me/inquiries` | `page?`, `inquiry?` (ULID; narrows the list to one, used by message notices) | `200` `{ data: [{ id (inquiry ULID), supplier: { name, slug (null when no longer listed), logo_url (null when none or not listed) }, event_type, event_date, event_time, created_at, message (the customer's own text or null, WP-9.1), status: sent\|seen\|replied\|closed, thread: { total, unread, can_send } }], meta: { current_page, last_page, per_page (20), total } }`, newest first, own rows only (WP-2.6). Status mapping `new→sent`, `viewed→seen`, `responded→replied`, `closed→closed`; spam-flagged rows show `sent`. Never returns IP hash, spam fields, outcome or contact details | `401`, `403 ACCOUNT_SUSPENDED` |
| PUT | `/me/interests` | `categories: string[]` (active category slugs, max 20; `[]` clears) | `200` `{ data: Me }`; replaces the set. Targets only the user's own "For you" feed (WP-2.1) | `401`, `422` |
| DELETE | `/me` | `confirm: true` | `204`; status `deactivated`, `deletion_requested_at` set, signed out; audit `account.deletion_requested`. Live event requests are cancelled at once, so their leads and pending proposals expire (WP-3.6). `account:purge-deleted` (daily) anonymizes and soft-deletes the account 30 days later; audit `account.purged` (WP-2.1) | `401`, `409 SUPPLIER_ACCOUNT` (member of a supplier business), `409 ADMIN_ACCOUNT`, `422` |

`Me` = `{ id (user ULID), name, email, email_verified, mobile_number (string|null), interests (active category slugs), roles: string[], suppliers: [{ id (supplier ULID), name, slug, status, role }] }`. Admins also get `permissions: string[]`; the key is absent for everyone else.

**Second sign-in step (WP-9.6, BR-313).** Super admins only. Until it is set up, every `/admin/*` endpoint answers `403 TWO_FACTOR_SETUP_REQUIRED`, except the two below (`super_admin` role, limiter `two-factor`), and admin pages redirect to `/admin/two-factor`. Tested in `tests/Feature/SuperAdminTwoFactorTest.php`.

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| POST | `/admin/two-factor` | — | `200` `{ data: { secret, qr_svg } }`; a new key at every call | `401`, `403`, `422` (already on), `429` |
| POST | `/admin/two-factor/confirm` | `code` | `200` `{ data: { recovery_codes: string[8] } }`, sent this once; the account's other sessions end; audit `admin.two_factor.enabled` | `401`, `403`, `422` on `code`, `429` |

Emails link to app pages: reset → `APP_URL/reset-password?token=…&email=…`; verification → `APP_URL/verify-email?verify_url=<signed API URL>`. The page only follows a `verify_url` that starts with `{its origin}/api/v1/auth/email/verify/`.

Passwords: 12–72 characters (`Password::defaults()`), checked when a password is set; an older, shorter one keeps working until then. The breached-password check (Have I Been Pwned range API) is implemented behind `AUTH_CHECK_BREACHED_PASSWORDS`, **off** until the owner approves the external call.

Admins are not created through the API: `php artisan app:create-admin {email} [--super]` (prompts for name and password; audit `admin.created`).

### 5.6 Taxonomy — implemented (WP-1.3)

Taxonomy rows are addressed by **slug**, in admin routes too (they have no ULID and their slugs are public anyway). A slug is set once, on creation, and cannot be changed, because public URLs use it. Tested in `tests/Feature/Api/TaxonomyApiTest.php`.

**Public** (no sign-in; inactive rows are never returned):

| Method | Path | Response |
|---|---|---|
| GET | `/categories` | `{ data: [{ slug, name, description, icon_key, published_supplier_count, thumbnail_url }] }`, active only, by name. `thumbnail_url`: a small public photo of the category (a new one, different for each category while there are enough, from another album where possible; `null` without one; the choice is kept for 5 minutes, visibility is checked every time). The count is a real count of publicly eligible suppliers (published, active category, at least one service area) |
| GET | `/categories/{slug}` | One category, same shape. **404** when the category is inactive **or has no publicly eligible supplier**, so no empty category page exists (blueprint §19) |
| GET | `/event-types` | `{ data: [{ slug, name }] }`, active only |
| GET | `/locations?type=&parent=` | `{ data: [{ slug, name, type, psgc_code, parent: { slug, name } \| null }] }`, active only. `type` ∈ region, province, city, municipality, barangay (422 otherwise); `parent` = parent slug |
| GET | `/locations/{slug}` | One active location; 404 when inactive |

**Admin** (`auth:sanctum`, `active`, `can:taxonomy.manage` → roles `admin` and `super_admin`; every write is audited as `taxonomy.<kind>.<created|updated|deleted>` with before/after values):

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| GET | `/admin/categories` | — | `200` all categories incl. inactive: `slug, name, description, icon_key, is_active, sort_order, supplier_count, offline_if_hidden_count, updated_at`. `offline_if_hidden_count`: public businesses with no other active category, so deactivating it takes them offline | 401, 403 |
| POST | `/admin/categories` | `name` (2–100), `slug?` (lowercase-hyphen, unique; generated from the name when empty), `description?` (≤1000), `icon_key?` (Lucide name), `is_active?`, `sort_order?` | `201` | 422 |
| PATCH | `/admin/categories/{slug}` | `name?`, `description?`, `icon_key?`, `is_active?`, `sort_order?` (`slug` is ignored) | `200` | 404, 422 |
| DELETE | `/admin/categories/{slug}` | — | `204` | `409 TAXONOMY_IN_USE` when suppliers use it: deactivate instead |
| GET / POST / PATCH / DELETE | `/admin/event-types[/{slug}]` | as categories, fields `name`, `slug?` (create), `is_active?`, `sort_order?` | as categories | as categories |
| GET | `/admin/locations?type=&active=&q=` | — | `200` all locations with `psgc_code, psgc_release, parent, is_active, sort_order, supplier_count, offline_if_hidden_count` | 401, 403, 422 |
| PATCH | `/admin/locations/{slug}` | `is_active?`, `sort_order?`. Opening a city or municipality other than the first town also needs `reason` (5+ characters), `costs_confirmed: true` and, while the gate is not met, `gate_confirmed: true` | `200` | 404, 422 |
| GET | `/admin/locations/readiness` | — | `200 { data: { gate: { met, businesses, services: { value, needed, met }, months: [{ month, inquiries, response_rate: null\|0–1, met }], inquiries_needed, response_rate_needed }, demand: [{ slug, name, searches }] } }` | 401, 403 |
| GET | `/admin/guides` | — | `200` every guide: `slug, title, summary, body, event_type, category, location, published_at (null = draft), updated_at` | 401, 403 |
| POST | `/admin/guides` | `title` 5–120, `summary` 20–300, `body` 100–20,000 (plain text), `event_type?`, `category?`, `location?` (active slugs or null), `published?` | `201`; the slug comes from the title and never changes | 422 |
| PATCH / DELETE | `/admin/guides/{slug}` | any of the fields above | `200` / `204` | 404, 422 |

**Deviation from §6.6 [R]:** admins cannot create, rename or delete locations. Places come only from the official PSGC import (`locations:import-psgc`), which keeps the list to Negros (§1.3) and avoids hand-typed codes. Admins activate places as the service expands.

### 5.7 Supplier business profile — implemented (WP-1.4)

All under `/api/v1/supplier/businesses`, `auth:sanctum` + `active` + role `supplier`. `{supplier}` is the business ULID. `SupplierPolicy` allows accepted members only; **non-members get `404`** (no disclosure). An editor over the plan's team size can read but gets `403` on every change, and opening a lead or a thread does not mark it viewed or read (BR-032); `GET /me` has `suppliers[].read_only` and `GET …/team` has `members[].read_only`. Every write is audited (`supplier.created`, `supplier.updated` with field names only — contact values stay out of the log, `supplier.{categories,service_areas,event_types}_replaced`, `supplier.deleted`) and recomputes `completeness_score`. Tested in `tests/Feature/Api/SupplierProfileApiTest.php`.

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| GET | `/` | — | `200 { data: [{ id, slug, name, status, completeness_score, role }] }` — my businesses | 401, 403 (not a supplier) |
| POST | `/` | profile fields (`name` required) | `201 { data: Business }`, `draft`, caller is `owner` | `403 EMAIL_NOT_VERIFIED`, `409 BUSINESS_LIMIT_REACHED`, 422 |
| GET | `/{supplier}` | — | `200 { data: Business }` | 404 |
| PATCH | `/{supplier}` | any profile field | `200 { data: Business }`. A `slug` change stores a redirect from the old slug; returning to an old slug removes its redirect (BR-007) | `403 OWNER_ONLY` (BR-030), 404, `409 SUPPLIER_SUSPENDED`, 422 |
| DELETE | `/{supplier}` | `confirm_name` (the business name, case-insensitive) | `204`, soft delete | 403 (staff), 404, 422 |
| PUT | `/{supplier}/categories` | `categories: [slug]` — 1–5 active slugs, the first is primary | `200 { data: Business }` | 404, 409, 422 |
| PUT | `/{supplier}/service-areas` | `service_areas: [slug]` — ≥ 1 active province, city or municipality; at most `service_areas.max` (Free 3), checked under a row lock | `200` | 404, 409, 422 `"Your current plan allows up to 3 service areas."` |
| PUT | `/{supplier}/event-types` | `event_types: [slug]` — 0–20 active slugs | `200` | 404, 409, 422 |
| GET | `/{supplier}/entitlements` | — | `200 { data: { plan: { code, name }, limits: { service_areas: { max, used }, portfolio_photos: { max, used (visible + hidden_by_plan photos, WP-2.3a) } }, features: { analytics_level, featured_eligible, leads_matching } } }` | 404 |

**Profile fields:** `name` (2–150), `slug` (lowercase-hyphen, unique across suppliers, soft-deleted suppliers and redirects), `tagline` (≤160), `description` (≤5000), `base_location` (slug of an active location), `address_line`, `show_address`, `public_email`, `public_phone` (Philippine number, stored as `+63…`), `facebook_url` / `instagram_url` / `tiktok_url` (https on that site only), `website_url`, `years_in_business` (0–100). Empty strings become `null`. `status`, scores and verification fields are never accepted.

**Verified businesses (BR-029):** a `PATCH` that changes `name` or `facebook_url` sets `verification_status` to `pending` and opens a new verification record; `GET /admin/verifications/{id}` returns `supplier.facebook_url` and the last verified values in `supplier_note`, plus `previous_id` and `is_latest`. `POST …/approve` accepts `seen: { name, facebook_url }` and answers `422` when the business changed either since.

**Owner-only fields (BR-030):** a `PATCH` by an editor that changes `name`, `slug`, `public_email`, `public_phone`, `facebook_url`, `instagram_url`, `tiktok_url` or `website_url` answers `403 OWNER_ONLY` and saves nothing. Sending the current values back is allowed.

**Business** = the fields above plus `id` (ULID), `status`, `verification_status`, `role` (caller's membership), `categories [{ slug, name, is_primary, is_active }]`, `service_areas [{ slug, name, type, province, is_active, hidden_by_plan }]` (over the plan's limit, places are hidden from customers, not deleted: BR-062), `event_types [{ slug, name }]`, `completeness { score, missing: [{ key, label }] }`, `decisions` (what applies against the business now, with the reason, §5.25), `updated_at`. Never included: `status_reason`, `created_by_user_id`, view counts.

Not in WP-1.4: external video links (M11), staff invitations (OD-10). Logo and cover upload are implemented (KI-015), see below.

**Logo and cover — implemented (KI-015, 2026-12-19).** `POST /supplier/businesses/{supplier}/logo` and `POST /supplier/businesses/{supplier}/cover`, multipart `image` + `rights_attested` (accepted), throttle `uploads`, member with `update` permission (non-members 404, suspended business 409). Same validation, private-original storage (`suppliers/{supplier_ulid}/{logo|cover}/{asset_ulid}/original.{ext}`) and queued WebP processing as portfolio uploads. Each upload replaces the previous image; the old media row is soft-deleted and its files are removed after commit. Returns `200 { data: SupplierBusiness }`. The business resource now includes `logo` and `cover`: `null` or `{ processing_status, url }` (`url` is the `card` WebP once `ready`). Public resources keep exposing `logo_url` / `cover_url` only when the image is ready and public. Audit actions: `supplier.logo.replaced`, `supplier.cover.replaced`. Tests: `tests/Feature/Api/SupplierBusinessImageApiTest.php`.

---

### 5.8 Supplier services and packages — implemented (WP-1.5)

All endpoints are under `/api/v1/supplier/businesses/{supplier}`, protected by `auth:sanctum`, `active` and the supplier role. The business ULID is scoped through `SupplierPolicy`; accepted members can read and edit, while non-members receive 404. Suspended businesses cannot be changed and return `409 SUPPLIER_SUSPENDED`. Service/package item ULIDs are queried through the parent business relationship, so cross-business item IDs return 404.

| Method | Path | Body / behaviour | Success |
|---|---|---|---|
| GET | `/{supplier}/services` | Includes active and inactive non-deleted services, ordered by sort order then name | `200 { data: Service[] }` |
| POST | `/{supplier}/services` | `category` (assigned active category slug), `name`, optional `description`, decimal-string `price_from` / `price_to`, `price_unit` | `201 { data: Service }` |
| PATCH | `/{supplier}/services/{service}` | Partial update; `is_active` can deactivate/reactivate | `200 { data: Service }` |
| PATCH | `/{supplier}/services/reorder` | `services: [ULID, ...]`, the complete ordered list, no duplicates; an incomplete one is `422` (WP-9.57) | `204` |
| DELETE | `/{supplier}/services/{service}` | Soft delete | `204` |
| GET | `/{supplier}/packages` | Includes active and inactive non-deleted packages, ordered by sort order then name | `200 { data: Package[] }` |
| POST | `/{supplier}/packages` | `name`, `price_type`, optional `category`, `service`, `description`, prices, guest range and `inclusions[]` | `201 { data: Package }` |
| PATCH | `/{supplier}/packages/{package}` | Partial update; `is_active` can deactivate/reactivate | `200 { data: Package }` |
| PATCH | `/{supplier}/packages/reorder` | `packages: [ULID, ...]`, the complete ordered list, no duplicates; an incomplete one is `422` (WP-9.57) | `204` |
| DELETE | `/{supplier}/packages/{package}` | Soft delete | `204` |

Service categories must be assigned to the supplier and active. Service `price_to` requires `price_from` and cannot be lower; `price_unit` values are `per_event`, `per_hour`, `per_day`, `per_head` and `per_item`, and a unit requires a starting price. A new package needs a `category` unless `service` or `full_event` is sent (WP-9.17); a linked service must belong to the same supplier and be active. When a service is linked without a category, its category is inherited. Prices are validated as decimal strings (0–2 decimal places) and compared without binary floating-point arithmetic. Package types are `fixed`, `starting_at`, `range`, and `on_request`. `fixed` and `starting_at` require `price_from` and disallow `price_to`; `range` requires both prices and an upper price not below the starting price; `on_request` stores no numeric price. Optional guest counts are positive integers up to 65,535 and the maximum cannot be below the minimum. `inclusions` accepts up to 30 text entries (120 characters each). Packages also take `price_unit` (the values above, `per_set` and `per_trip`, or `null`) and `details` (object or `null`; sent whole, it replaces what was saved): `price_basis` (≤60, the supplier's own words when no unit fits), `exclusions[]` (≤30 of ≤120), `extra_charges` (≤500), `duration` and `turnaround` (≤120), `areas` (≤300), `terms` (≤2000). An unknown key is `422`. The answer has both, and `price_basis` as it is shown ("per head"). Package changes recalculate `suppliers.min_package_price` from active, non-deleted, priced packages in the same transaction. All writes are audited with field names only. Active services and packages contribute 10 points each to profile completeness (BR-050).

Test coverage: `tests/Feature/Api/SupplierOfferingsApiTest.php` (ownership, cross-business scoping, category assignment, price validation, service linking, suspension, soft deletion, audit events and minimum-price recalculation).

### 5.9 Supplier portfolio uploads and management — implemented (WP-1.6)

All endpoints are under `/api/v1/supplier/businesses/{supplier}`, protected by `auth:sanctum`, `active` and the supplier role. `SupplierPolicy` authorizes accepted business members; item ULIDs are always resolved through the parent supplier relationship, so non-members and cross-business item IDs receive 404. Suspended businesses cannot upload or edit portfolio items.

| Method | Path | Body / behaviour | Success |
|---|---|---|---|
| GET | `/{supplier}/portfolio` | All non-deleted items, including hidden and processing items, ordered by `sort_order`. A photo the supplier hid has its files on the private disk; its `image` variants carry one-hour signed URLs for the owner (2026-12-23) | `200 { data: PortfolioItem[] }` |
| POST | `/{supplier}/portfolio` | `multipart/form-data`: `image` (JPEG/PNG/WebP), optional `caption`, optional `alt_text`, required `rights_attested=1` | `201 { data: PortfolioItem }` |
| POST | `/{supplier}/portfolio/videos` | JSON: `url` (YouTube, Vimeo or Facebook video link), optional `caption`, required `rights_attested` (WP-2.10). Throttle `uploads` | `201 { data: PortfolioItem }` |
| PATCH | `/{supplier}/portfolio/{item}` | Partial `caption`, `alt_text`, `visibility: visible\|hidden` and/or `album` (album ULID of this business, or `null`; another business's album → 422 on `album`) | `200 { data: PortfolioItem }` |
| PATCH | `/{supplier}/portfolio/reorder` | `items: [ULID, ...]` — complete ordered list of all non-deleted items, no duplicates | `204` |
| DELETE | `/{supplier}/portfolio/{item}` | Soft-delete item and media metadata; private original and generated variants are deleted after DB commit | `204` |

**Upload validation and limits.** The server checks actual image content (Laravel image, MIME and extension rules), maximum file size 50 MB and maximum 100 megapixels total (no per-side limit; changed 2026-12-20). After the WebP variants are built, the private original is deleted; only the compressed variants are kept. PHP must allow the size: `upload_max_filesize = 50M`, `post_max_size = 55M` (and the web server's body limit in hosting). Client filenames are never used in storage paths. The supplier must attest that they own or have permission to use the image, including consent from identifiable event attendees where required. The named `uploads` limiter allows 10 upload requests per minute per authenticated user (IP fallback).

**Plan enforcement.** The `portfolio.max_photos` entitlement is read through `EntitlementService`. Upload counts the non-deleted portfolio items with visibility `visible` or `hidden_by_plan` (photos the supplier hid, `hidden`, do not count; owner decision 2026-12-22, WP-2.3a) inside a transaction while holding a `lockForUpdate()` on the supplier row. The seeded Free limit is 12 (owner decision 2026-12-22, AUD-2; it was 6). Video links use the same cap (owner decision CAT-3). An over-limit upload returns 422 with `Your plan allows 12 photos.` and creates no media row or file; an over-limit video link returns 422 on `url` with `Your plan allows 12 portfolio items, and videos count too.` Showing a hidden photo again (`PATCH … { visibility: visible }`) re-checks the cap under the same lock and returns 422 on `visibility` with `Your plan allows 12 visible photos. Hide or delete another photo first.` when the plan is full.

**Storage and processing.** Original files are stored on the private `local` disk at a server-generated path `suppliers/{supplier_ulid}/portfolio/{asset_ulid}/original.{ext}`; the original is never returned in API resources. A queued `ProcessPortfolioImage` job runs after the database transaction commits. GD decodes and auto-orients JPEGs (the EXIF orientation tag is parsed without requiring the optional PHP EXIF extension), then re-encodes to public WebP `thumb` (max width 400), `card` (800) and `large` (1600) variants. Re-encoding strips EXIF/GPS and other source metadata. Media states are `pending`, `processing`, `ready` and `failed`; the upload response is `201` with `processing_status=pending`, not 202. The resource exposes `size_bytes`, status and variant metadata/URLs, but never the private original path.

**Video links (WP-2.10, BR-068).** Only links, never uploads. Accepted: `youtube.com/watch?v=`, `youtu.be/`, `youtube.com/shorts/`, `youtube.com/live/` (11-character id), `vimeo.com/{id}` and unlisted `vimeo.com/{id}/{key}` (the key is kept), `player.vimeo.com/video/{id}`, `facebook.com/{page}/videos/{id}`, `facebook.com/watch?v={id}`, `facebook.com/reel/{id}`, `fb.watch/{code}` (`App\Support\Media\VideoLink`). Anything else returns 422 on `url` with `Paste a YouTube, Vimeo or Facebook video link.` The link is stored normalized in `external_video_url` with `item_type = video_link` and no media asset. Embeds use `youtube-nocookie.com/embed/{id}`, `player.vimeo.com/video/{id}` or `facebook.com/plugins/video.php?href=…`. No third-party thumbnail is fetched or hotlinked (UI_UX §19).

**Portfolio resource fields:** `id` (ULID), `type` (`image` or `video_link`), `video` (`null` or `{ provider, url, embed_url }`), `album` (album ULID or `null`), `caption`, `alt_text`, `visibility`, `moderation_status`, `sort_order`, `processing_status` (`null` for a video link), `size_bytes`, `image` (variant map; empty object while pending or for a video), `created_at`. A `hidden_by_plan` item cannot be made visible manually by the supplier; plan downgrade/restore logic remains part of Phase 4.

**Local processing requirement.** Run a Laravel queue worker while developing (`php artisan queue:listen` or `php artisan queue:work`) and create the public storage symlink once with `php artisan storage:link`. In production, use the database queue worker and the static-file safeguards in `SECURITY_GUIDELINES.md` §3.9 / `DEPLOYMENT.md` §4.8.

**Event albums — implemented (WP-2.10).** Same auth as above; album ULIDs are resolved through the business, so non-members and another business's albums get 404. Changes run in a transaction under the supplier row lock and are audited as `supplier.portfolio.album.created|updated|deleted|reordered` (ids and field names only). No album limit.

| Method | Path | Body / behaviour | Success |
|---|---|---|---|
| GET | `/{supplier}/albums` | All non-deleted albums, ordered by `sort_order` | `200 { data: Album[] }` |
| POST | `/{supplier}/albums` | `title` (required, ≤150), optional `description` (≤5000), `event_type` (active event-type slug), `location` (active location slug, Negros only by data), `event_month` (`YYYY-MM`), `category` (slug of one of this business's active categories), `service` (ULID of this business's service), `visibility` (`visible`/`hidden`), `layout` (`gallery`\|`pairs`, WP-2.13), `tags` (WP-2.13, §5.15) | `201 { data: Album }` |
| PATCH | `/{supplier}/albums/{album}` | Any field above, plus `cover` (ULID of an item in this album, or `null`; anything else → 422 on `cover`) | `200 { data: Album }` |
| PATCH | `/{supplier}/albums/reorder` | `albums: [ULID, ...]`, the complete ordered list | `204` |
| DELETE | `/{supplier}/albums/{album}` | Soft delete; its items become loose items and the cover is cleared, in one transaction | `204` |

**Album resource fields:** `id`, `title`, `description`, `event_type` (slug), `location` (slug), `event_month` (`YYYY-MM`), `category` (slug), `service` (ULID), `cover` (item ULID), `layout`, `tags` (WP-2.13), `visibility`, `sort_order`, `items_count`. Moving an item out of an album, or deleting it, clears any cover that pointed at it. Tests: `tests/Feature/Api/PortfolioAlbumsApiTest.php`.

**Event collaborators — implemented (WP-2.17).** Same auth and 404 rules as albums. Owner side acts on the owner's own album; credited side acts only on rows that credit `{supplier}`. Each change is audited as `supplier.collaborator.invited|accepted|declined|removed|left` and sends an in-app notice (`collaboration.invited|accepted|declined|left|album_updated`). A suspended owner gets `409`. Credits never touch portfolio items or plan limits.

| Method | Path | Body / behaviour | Success |
|---|---|---|---|
| GET | `/{supplier}/albums/{album}/collaborators` | Credits of the album that are not removed | `200 { data: Credit[] }` |
| POST | `/{supplier}/albums/{album}/collaborators` | `supplier` (ULID of a publicly eligible supplier, not this one), optional `category` (active category slug) or `role` (≤60). Already pending/accepted → 422 on `supplier`; a declined or removed credit is reopened on the same row; a credit the supplier declined or left → 422 on `supplier` with the date from which it can be asked again (30 days, also after the owner removed the declined credit, BR-070); an unanswered request that is taken back and sent again sends no second notice within 30 days; more than 10 pending/accepted → 422. `throttle:30,1` | `201 { data: Credit }` |
| DELETE | `/{supplier}/albums/{album}/collaborators/{credit}` | Owner removes the credit (any state but removed) | `204` |
| GET | `/{supplier}/collaborator-search` | `q` (name, ≤100), `category` (slug). Publicly eligible suppliers except this one, by name, at most 20: `id`, `name`, `logo_url`, `category`, `location` | `200 { data: [...] }` |
| GET | `/{supplier}/collaborations` | Pending and accepted credits of this business on other suppliers' albums: `id`, `status`, `role`, `album {title, cover_url, url}` (`url`: the album on the owner's profile, `null` while that profile is not public), `owner {name, slug, logo_url}` | `200 { data: [...] }` |
| POST | `/{supplier}/collaborations/{credit}/{action}` | `action` = `accept` or `decline` (from pending), `leave` (from accepted); anything else → 422 on `status` | `200 { data: {id, status} }` |

**Credit fields:** `id`, `status` (`pending`/`accepted`/`declined`/`removed`), `role` (label, else category name), `supplier {id, name, slug, logo_url}`, `responded_at`. Public payloads (§5.10 `albums[].collaborators`, `collaborations`; the feed's `collaborators`) carry accepted credits of publicly eligible suppliers only, as `{id, name, slug, logo_url, role}`. Tests: `tests/Feature/Api/AlbumCollaboratorsApiTest.php`, `tests/Feature/Api/AlbumCollaboratorsPublicApiTest.php`.

Test coverage: `tests/Feature/Api/SupplierPortfolioApiTest.php` covers private original storage, queued processing, WebP output, JPEG EXIF orientation and metadata stripping, MIME rejection, rights attestation, Free-plan cap, management, reorder, soft deletion and cross-business access.

---

### 5.10 Public supplier discovery — implemented (WP-1.8)

All endpoints are public and use published supplier slugs. A supplier is discoverable only when its status is `published`, it is not soft-deleted, it has at least one active category, it has at least one active service area, and it has a `facebook_url` (owner decision 2026-12-20). Verification is displayed as a trust attribute and is not a publication prerequisite (OD-02); `verified=1` can be used as an explicit filter.

| Method | Path | Query / behaviour | Success |
|---|---|---|---|
| GET | `/suppliers` | `q`, `exact` (WP-9.8), `category`, `location`, `event`, `min_price` (WP-9.44), `max_price`, `verified`, `packages` (WP-9.8), `guests`, `attr` (WP-2.12, §5.14), `sort`, `page`, `per_page` | `200` paginated `data` |
| GET | `/categories/{slug}/suppliers` | Category-scoped listing; accepts the other discovery filters | `200` paginated `data` |
| GET | `/locations/{slug}/suppliers` | Service-area listing; a province includes its active direct city/municipality children | `200` paginated `data` |
| GET | `/suppliers/{slug}` | Public business profile, active services/packages, service areas, event types, ready/approved/visible portfolio images and video links, and event albums | `200 { data: Supplier }`; `404` when ineligible |

**Search and filters.** `q` is read by `App\Support\Discovery\SearchIntent` (`LIKE` on every database, no FULLTEXT): it recognises categories, category details, event types and places, everyday and Filipino words included. A category or detail decides over an event type; a place, named in full, always narrows. Business and service names always match; tagline and descriptions match only when the search names no category or detail. A name that starts with the search comes first. Category and event filters use active taxonomy slugs. Location matches active supplier service areas; province matching includes active direct children, and a town also matches suppliers that serve the whole province. With `guests`, per-head package prices are multiplied by the guests before comparing with `min_price` and `max_price` (one package must fit both; without `guests` a per-head price is not compared with `min_price`), and guest ranges and prices count only for the chosen category. `max_price` matches the supplier's denormalized minimum active package price while retaining suppliers without published prices (unknown price sorts after priced suppliers). `verified=1` returns verified suppliers; `verified=0` excludes them. `sort` accepts `relevance` (default), `newest`, `price_low`, `price_high`. `per_page` defaults to 12 and is limited to 50. Filters remain in paginator links.

**Search help — implemented (WP-9.8, `docs/SEARCH.md`).** With `q`, `GET /suppliers` and the first page of `GET /portfolio` add `meta.search`: `{ id, query, used, corrected, suggestion, total, related_categories: [{ slug, name }], related_searches: [string] }`. `used` is the search after spelling correction, `suggestion` a guess that was not applied (it is applied when nobody matches the typed words), `id` the search's token or `null`. `exact=1` searches the words as typed. `packages=1` keeps suppliers with an active package. Relevance order: BR-091 and BR-098.

| Method | Path | Query | Success |
|---|---|---|---|
| GET | `/search/suggestions` | `q?` (≤ 100); throttle `search-suggestions`, 120/min | `200 { data: { terms: [string] (≤ 3), categories: [{ slug, name }] (≤ 3), suppliers: [{ slug, name, category, location, logo_url }] (≤ 4; the last three may be `null`, WP-9.36), popular: [string] (≤ 5) } }`. `popular` only without text. Not logged |
| GET | `/search/alternatives` | the filters of `GET /suppliers` | `200 { data: { relaxed: "photos" \| "availability" \| "location" \| "filters" \| null, query: {…}, total, suppliers: [public supplier] (≤ 4), related_categories } }`. `photos`: the same filters find suppliers, only no photo matched (WP-9.58). `query` holds the search that found them |

`POST /suppliers/{slug}/views` and `POST /suppliers/{slug}/inquiries` accept `search` (the token): the visit or the inquiry is then counted for that search, for 24 hours. An unknown or old token changes nothing. `GET /featured` accepts `q` and `exact`: a paid place shows only when it matches.

**Admin search — implemented (WP-9.8).** `GET /admin/search-insights?days=7|30|90` (permission `analytics.platform`) returns counts from `search_logs` only. `GET /admin/search-terms` (`q?`, `kind?`, `page?`; 25 per page), `POST`, `PATCH /{id}` and `DELETE /{id}` (permission `taxonomy.manage`) keep the search words: `{ id, kind: synonym \| alias \| correction, phrase, means, is_active }`. `422` when the phrase exists or when search does not know the meaning. Audit actions `search_term.created`, `.updated`, `.deleted`. Tests: `tests/Feature/Api/SearchEngineApiTest.php`.

**Public data protection.** `PublicSupplierResource` is an explicit allowlist: no sequential IDs, moderation reason, creator IDs, internal counters, verification evidence, private originals or private media paths. Only approved visible portfolio items with ready public variants are returned; each carries its ULID as `id` (used by the SPA to open the profile at `#photo-{id}`). Public email/phone/social links are returned only from the supplier's explicitly public contact fields; street address is returned only when `show_address=true`. No ratings, reviews or fabricated activity metrics are included.

**Current local data limitation.** The local database has no imported PSGC locations and no published supplier profiles, so the live directory currently returns an empty list and the location-specific route cannot resolve `kabankalan-city` until the official location dataset is imported and activated. This is expected; no sample supplier records were inserted.

Test coverage: `tests/Feature/Api/PublicSupplierDiscoveryApiTest.php` covers public eligibility, search, category/location/event/price/verification filters, category and location listings, pagination, field allowlisting and hidden/suspended supplier 404s. SQLite feature suite and local MariaDB HTTP smoke checks are run as part of WP-1.8 verification.

**Photo views — implemented (WP-2.3).** `POST /portfolio/{item}/views` (public, throttle `views` 120/min per user or IP) → `204`; `404` unless the photo is publicly visible. Counts at most one view per visitor per photo per day; a visitor is `sha256(app key | date | user id, or IP + user agent)` and nothing raw is stored. The supplier's own members are not counted. WP-2.8: each newly counted view also adds one to that supplier's `supplier_daily_stats.photo_views` for the day.

**Profile views and Messenger opens — implemented (WP-2.8).** `POST /suppliers/{slug}/views` (throttle `views`) and `POST /suppliers/{slug}/contact-clicks` (throttle `contact-clicks`, 60/min) → `204`, public; `404` unless the supplier is publicly eligible. No body, except the optional `ref: featured` on `views` (opened from a paid place): the view then also adds to `featured_views`, which the rankings subtract (BR-251); another `ref` → `422`. At most one per visitor, per supplier, per kind, per day, with the same visitor hash as photo views (`supplier_profile_views`, pruned after 2 days); only a newly counted row adds one to `supplier_daily_stats.profile_views` or `contact_clicks` (kept 13 months). Not counted: the supplier's own members, platform admins and detectable bots (user agent matches a short crawler list, or is empty). The share preview page (`/share/suppliers/{slug}`) never counts. The profile page sends one view per load; the inquiry dialog sends a Messenger open when it opens Messenger and when **Open Messenger** is used. Tests: `tests/Feature/Api/SupplierStatsApiTest.php`.

**Supplier dashboard numbers — implemented (WP-2.8).** `GET /supplier/businesses/{supplier}/stats?days=30` (supplier role, members only; others `404`, guests `401`). `days` defaults to 30; on `analytics.level = basic` (Free) any other value is `422` "Your plan shows the last 30 days."; `standard` allows 30 or 90, `advanced` 30, 90 or 365 (WP-4.2, P4-6). `200 { data: { days, current: { profile_views, photo_views, contact_clicks, inquiries: { total, new, viewed, responded, closed } }, previous: { same shape }, saves, appreciations } }`. `current` is the last `days` days including today, `previous` the `days` before that. View and open counts come from `supplier_daily_stats`; inquiries are counted live by status and created date, excluding spam-flagged inquiries and outcome `spam` (BR-273); `saves` (favorites) and `appreciations` (sum over the supplier's photos) are current totals. Counts only, no personal data.

**Supplier level and badges — implemented (recognition audit R-1, 2026-12-24).** `GET /supplier/businesses/{supplier}/recognition` (supplier role, members only; others `404`, guests `401`). `200 { data: { level: { number, name }, next: null | { number, name, met, total, requirements: [{ key, label, met, action }] }, levels: [string], badges: [{ key, label, description }], to_earn: [{ key, label, description }] } }`. `levels` lists the five level names in order; `to_earn` lists badges not earned yet (description = rule), leaving out `newcomer` and badges an admin removed. Levels 1–5 (Newcomer, Emerging, Established, Professional, Elite) from `status`/`published_at`, `completeness_score`, `verification_status`, public works, stored `response_rate` (unmet below its sample) and `last_activity_at`; thresholds are provisional (D-6) in `SupplierRecognition::LEVELS`. `action` is `publish`, `profile`, `verification`, `photos`, `inquiries` or `null` (only time or customers can meet it). Badge keys: `verified`, `complete_profile`, `active` (edited in 30 days), `newcomer` (published under 60 days), `one_year` (published a year and active); Verified first. Never depends on the plan and never changes search order (D-5).

**Public badges and admin removal — implemented (recognition audit R-2, 2026-12-24).** Every public supplier payload (`GET /suppliers`, `GET /suppliers/{slug}`, featured, saved) adds `badges: [{ key, label, description }]`, Verified first, computed from columns only (no extra query per card). The level is never public (D-3). `PUT /admin/suppliers/{supplier}/badges/{badge}` (permission `suppliers.moderate`) with `{ revoked: boolean, reason: string (5–2000) }` removes a badge or gives it back: `200 { data: { key, revoked, badges } }`; `409 BADGE_UNCHANGED` when it is already so; the members get a notice and read the reason of a removal (§5.25); `verified` and unknown keys `404` (Verified is withdrawn by revoking the verification). Stored in `suppliers.revoked_badges` (JSON list, migration `2026_12_24_210000`); audit actions `supplier.badge_revoked` / `supplier.badge_restored` with the admin, time and reason. `GET /admin/suppliers/{supplier}` adds `badges: [{ key, label, description, earned, revoked, revocable }]`.

**Supplier points — implemented (owner decision 2026-12-24, BR-343).** `GET /supplier/businesses/{supplier}/points` (supplier role, members only; others `404`, guests `401`). Awards any points earned since the last run (idempotent), then `200 { data: { total, this_week, current_streak, best_streak, recent: [{ kind, description, points, occurred_at }] } }`. Streaks count consecutive Asia/Manila weeks with points; `recent` is the last 5 awards. `kind` is one of `work_published`, `profile_complete`, `verified`, `inquiry_answered_fast`, `inquiry_answered`, `proposal_sent`, `offer_updated` (points and weekly caps in `SupplierPoints::KINDS`). Never in a public payload and never read by search, rankings, badges, levels or plans.

**Editorial spotlight — implemented (recognition audit R-3, 2026-12-24).** `GET /spotlight` (public) `200 { data: [{ kind, label, supplier }] }`: live picks of publicly eligible businesses, at most 3, oldest start first; `kind` is `supplier_of_the_week` or `new_supplier` (label "Supplier of the week", "New supplier spotlight"). Shown as "Editor's picks" above the unfiltered supplier list only; never plan-gated or sold and never part of organic order. Admin (permission `suppliers.moderate`): `GET /admin/spotlight` (live and upcoming; `showing` is `false` when the business is not public now), `POST /admin/spotlight` `{ supplier (slug), kind, starts_at, ends_at, reason (5–2000) }` → `201` (`422` when the business is not public, is already picked in that window, all 3 places are taken, or a new-supplier pick is for a business published over 90 days before the start), `POST /admin/spotlight/{pick}/end` `{ reason }`. Table `editorial_picks` (migration `2026_12_24_220000`); audit actions `spotlight.created` / `spotlight.ended` with the reason. Work of the month is the existing Best of curation.

**Portfolio feed — implemented (WP-1.15).** `GET /portfolio` (public, route `portfolio.feed`). Query: `category` (active category slug, optional), `exclude_supplier` (supplier slug to leave out, optional; More Like This, WP-2.2), `q`, `location`, `event`, `max_price`, `verified` (WP-2.2b: same rules as `GET /suppliers`; a photo matches when its supplier matches; an unknown location returns no photos; the SPA's `/explore` now redirects to `/?view=suppliers`), `per_page` (1–48, default 24), `cursor`. Returns approved, visible portfolio images with ready public variants from publicly eligible suppliers, with suppliers taking turns: first the newest photo of every matching supplier, then everyone's second newest, and so on, also across pages; every turn starts with the supplier whose newest photo is the most recent (`sort=newest`, the default). `sort=appreciated` and `sort=viewed` take turns too (O-10, BR-100): first every supplier's photo with the highest count, then everyone's second, each turn from the highest count down; photos with a count of 0 come after all others. `curated` keeps the order of the admin picks. A photo published while someone scrolls moves that supplier's photos one turn later, so clients drop repeated ids; one that is hidden or deleted moves them one turn earlier, so a photo can be missed until the next visit. A `cursor` from another order gives `422`:
`200 { data: [{ id (ULID), caption, alt_text, image: { url (card WebP), width, height, large_url, srcset }, appreciations, views, appreciated, supplier: { slug, name, logo_url, category } }], meta: { next_cursor, per_page } }`. WP-2.3: `appreciations` and `views` are real counts (display only, never ordering); `appreciated` is true only for the signed-in visitor who appreciated the photo. Public supplier payloads (list, by category/location, detail) add `appreciations` and `views` (sums over public photos), `saves` (total favorites, aggregate only) and `preview_photos: [{ url, srcset }]` (at most four: one per visible album, its public cover or else its first public photo, in profile order; then photos outside albums, newest first); detail `portfolio[]` items add `appreciations`, `views`, `appreciated`, and `srcset` (WP-2.3a). `srcset` is an HTML srcset string built from the processed `thumb`/`card`/`large` WebP variants with their real widths (e.g. `…/thumb.webp 400w, …/card.webp 800w, …/large.webp 1600w`), or `null`; no disk, path or original leaves the server (`tests/Feature/Api/ResponsiveImageFieldsApiTest.php`). Same allowlist rules as above: no sequential ids, private paths or moderation fields. Tests: `tests/Feature/Api/PortfolioFeedApiTest.php`.

**Albums and video links in public data — implemented (WP-2.10).** The feed stays photos only (video links never appear in it), and feed items add `album: { id, title } | null` (only for a visible album). **WP-9.27:** a visible album is one feed item: its chosen cover when public, else its first public photo, with `photos` (how many it stands for) and `appreciations` and `views` added up over them; it takes one turn, dated by its newest photo. Other photos and all `curated` items have `photos: 1`. The feed `event` filter is now per photo: a photo in a visible album that has an event type matches on the album's event type; any other photo (no album, a hidden album, or an album without an event type) matches when its supplier serves that event type, as before. The profile `GET /suppliers/{slug}` returns `portfolio[]` items with `type`, `video: { provider, embed_url } | null` and `album: { id, title } | null` (a video has `image_url: null`), and `albums[]`: `{ id, title, description, event_type: { slug, name } | null, location (town name) | null, event_month (YYYY-MM) | null, category: { slug, name } | null, cover: { url, srcset } | null, items: [item ULID, ...], count }`. Only visible albums with at least one public item are listed, in the supplier's order; the cover is the chosen cover when it is a public photo, otherwise the album's first public photo. Supplier card `preview_photos` stay photos only. Video links can be viewed and appreciated like photos (`publicWork` includes them). Tests: `tests/Feature/Api/PortfolioAlbumsApiTest.php`.

**Best of foreventsPh — implemented (WP-2.4).** `GET /portfolio?curated=1` returns only admin picks that are still publicly visible (same rules and resource shape as above), ordered by pick time newest first, then id; cursor pagination as above. `sort` is ignored with `curated=1`, and without it picks never change the order. A pick on a supplier that later becomes ineligible disappears automatically. Tests: `tests/Feature/Api/PortfolioCurationApiTest.php`.

---

### 5.11 Supplier inquiry inbox — partial (WP-1.10)

The supplier inbox endpoints are implemented as the first WP-1.10 increment. All routes require Sanctum authentication, an active supplier account and the supplier role. The supplier ULID is resolved in the route; SupplierPolicy restricts access to accepted members. Inquiry records are additionally scoped through the addressed supplier relationship. Non-spam inquiries are visible regardless of customer email/OTP verification; customer verification is not part of the approved flow.

| Method | Path | Query / body | Success |
|---|---|---|---|
| GET | /supplier/businesses/{supplier}/inquiries | Optional status (new, viewed, responded, closed), inquiry (ULID; narrows the list to one), `filtered=1` (only what the spam check held back, WP-7.1), page, and per_page (1–50; default 20). The inbox's status chips and paging use these (WP-2.3a) | 200 paginated data and meta; `meta.filtered` counts the inquiries held back; `meta.unread_messages` counts the inquiries that are no longer new and have an unread customer message, whatever the filter (WP-9.1); `meta.unanswered` counts those with status `viewed`, no unread message and no past event date, whatever the filter (WP-9.58). `contact.hidden` is `true` while the business is suspended: `contact.name` is then "Customer", email and mobile are `null`, and contact details inside `message` and message bodies are masked |
| GET | /supplier/businesses/{supplier}/inquiries/{inquiry} | Inquiry ULID scoped to the supplier; spam-flagged records are hidden | 200 data; 404 if not visible or not owned by this supplier |
| PATCH | /supplier/businesses/{supplier}/inquiries/{inquiry} | status: viewed, responded or closed; optional outcome only when closing | 200 data; 422 for invalid transition |
| POST | /supplier/businesses/{supplier}/inquiries/{inquiry}/inbox | Moves an inquiry the spam check held back to the inbox (WP-7.1); owner or editor, audited | 200 data; 404 when it is not held back |

Schedule: `inquiries:remind-outcomes` every day at 08:00 Manila (WP-9.16) sends one in-app notice (`inquiry.outcome_due`) per business for open inquiries whose event date was 1 to 7 days ago, and asks about each inquiry once. `inquiries:remind-unanswered` every day at 09:30 (WP-9.35, BR-384) sends one notice and email (`inquiry.waiting`) per business for inquiries still new after 2 to 7 days, once per inquiry.

**Preview of a profile — implemented (WP-9.35).** `GET /supplier/businesses/{supplier}/preview` (supplier role, members only; others `404`, guests `401`). `200 { data }`, the same shape as `GET /suppliers/{slug}`, also while the business is not online. The page is `/supplier/{slug}/preview`; it records no view.

The supplier resource is an explicit allowlist. It returns customer contact and inquiry/event details only to accepted members of the addressed supplier, and omits sequential IDs, IP hashes, spam score and consent internals. Status changes are transactionally locked and audited without recording customer contact values. The enforced transition sequence is new → viewed → responded → closed. Each row also has `thread: { total, unread, can_send }`, or `null` for an inquiry sent without an account (§5.12a). Tests cover supplier isolation, unverified inquiry visibility, spam exclusion, private-field leakage, status transitions and audit records. Closing with `outcome: "spam"` sends the customer no notice. Any open inquiry may also go straight to `closed` with any outcome or none; closing never sets `responded_at`. The supplier inbox marks a `new` inquiry `viewed` when the supplier opens its row.

Public guest submission is now implemented at `POST /suppliers/{slug}/inquiries` (§5.12). It is guest-accessible, limited by the named `inquiries` limiter, validates the published supplier and submitted fields, captures the active versioned consent, hashes the source IP, and applies a spam heuristic. Customer email and mobile are optional because the primary contact handoff is Messenger. The public profile exposes a derived `contact.messenger_url` only when the stored Facebook URL has a supported Page username or number. The React profile now opens the inquiry dialog; successful submissions are saved, formatted and copied to the clipboard, then Messenger is opened when browser permissions allow. The customer must still paste and tap Send. The supplier inbox continues to show non-spam inquiries without customer email/OTP verification. No customer email notification is required.

### 5.12 Public guest inquiry submission — implemented (WP-1.10)

| Method | Path | Body | Success |
|---|---|---|---|
| POST | `/suppliers/{slug}/inquiries` | `contact_name` (required); `contact_mobile` (at least 7 digits; saved as `09…` for a Philippine number however it is typed, and with its `+` for one from abroad, WP-9.55) or `contact_email` (a full address), one of them required unless signed in as an active customer (else 422 on `contact_mobile`); optional `event_type` (active slug), `event_date`, `event_time` (`HH:MM`, WP-9.53), `location` (active slug), `guest_count`, `budget`; `interest` (optional; must exactly match one of the supplier's active service or package names, else 422 on `interest`; stored as an "Interested in: …" first line of the message; a package is also saved with the inquiry unless a service has the same name); `message` (optional, max 5000); `consent: true`. A signed-in active customer is linked as `customer_user_id` (WP-2.6); never returned to the supplier | `201` with inquiry ULID, `spam_flagged` status and derived Messenger URL; `200` with the same body for a repeat of an inquiry saved in the last 24 hours (BR-120): nothing new is saved. `429 RATE_LIMITED` with `details.retry_after_seconds` over a BR-112 limit |

The route accepts guests, but only for publicly eligible suppliers with a convertible Facebook link (a Page or a personal profile). The existing `facebook_url` field is reused; a Page vanity URL such as `https://www.facebook.com/pageusername` is converted to `https://m.me/pageusername`. A Page without a username is converted by its number (5 to 20 digits) from `profile.php?id=N`, `/people/Name/N` or `/N` (WP-9.11); a personal profile can look the same, so an admin checks it before publishing. Links inside `/groups/`, legacy `/pages/` paths and other unsupported formats are not guessed. The profile (not the list) also carries `inquiry_consent`, the active consent text with a `{supplier_name}` placeholder, or `null` when inquiries are closed. The public supplier resource includes the derived URL as `contact.messenger_url`; no separate Messenger field or migration is required.

The endpoint validates and stores consent against the current `inquiry.share_with_supplier` consent version, keeps `contact_verified_at` null, hashes the request IP with the application key, applies the named `inquiries` limiter and flags suspicious submissions as spam. Spam-flagged rows are excluded from the supplier inbox; no manual spam-review queue is part of this increment. No customer email verification or email notification is used. The client copies a formatted summary and opens Messenger; the customer manually pastes and sends. Clipboard and popup failures have a visible manual fallback. The seeded consent wording remains draft pending OD-11 legal/DPO review; do not enable real customer use until that gate is approved.

### 5.12a Inquiry messages — implemented (WP-2.6)

A short text exchange inside one inquiry (MASTER_BLUEPRINT §9.3), not a general chat.

| Method | Path | Access | Body / query | Success | Errors |
|---|---|---|---|---|---|
| GET | `/me/inquiries/{inquiry}/messages` | the linked customer | `page?` | `200` list + `meta` | `401`, `404` |
| POST | `/me/inquiries/{inquiry}/messages` | the linked customer, `throttle:inquiry-messages` | `body` (required, max 2000) | `201` message | `401`, `404`, `409 INQUIRY_MESSAGES_CLOSED`, `422`, `429` |
| GET | `/supplier/businesses/{supplier}/inquiries/{inquiry}/messages` | accepted members | `page?` | `200` list + `meta` | `401`, `403` (no supplier role), `404` |
| POST | `/supplier/businesses/{supplier}/inquiries/{inquiry}/messages` | accepted members, `throttle:inquiry-messages` | `body` (required, max 2000) | `201` message | as above, `409`, `422`, `429` |

- Message: `{ id (ULID), from: customer\|supplier, body, removed, created_at }`. `meta` is the usual paging (30 per page, newest first) plus `can_send`. Never the member who typed it, and never whether the other side has read it.
- `InquiryMessagePolicy`: only the customer in `customer_user_id` and accepted members of the addressed supplier; everyone else, admins included, gets `404` (or `403` on supplier routes without the supplier role). Spam-flagged inquiries are `404` for the supplier.
- `can_send` is false, and sending is `409`, when the inquiry is closed or spam-flagged, was sent without an account, the customer account is not active, or the supplier is suspended or deleted. Existing messages stay readable.
- Text only: `attachments` or any uploaded file is `422` on `attachments` (US-M18-02).
- Reading marks the other side's messages read (`thread.unread` in the lists). A supplier message sets the inquiry to `responded` if it was `new` or `viewed` (WP-9.56); a customer message changes no status. A supplier message counts as the answer for the response rate and for points (BR-275, BR-343); the mark does not.
- Notice `inquiry.message` to the other side, in-app only, without the text; one until that side opens the thread. It links to the inquiry (`?inquiry={ulid}`).
- Report: `POST /reports` with `target_type: inquiry_message` (§5.13). A removed message stays in the thread with `removed: true` and `body: null`.
- `/me/export`: both sides' messages under each inquiry, oldest first; a removed message keeps its text only for the person who wrote it. `account:purge-deleted` clears `sender_user_id`; the messages follow the inquiry, which the supplier keeps (Q-05; **proposal, OD-11 to confirm**).

### 5.13 Content reports — implemented (WP-2.11)

| Method | Path | Access | Body / query | Success |
|---|---|---|---|---|
| POST | `/reports` | public (optional session user), `throttle:reports` | `target_type` (`portfolio_item` \| `supplier` \| `inquiry_message`), `target` (item or message ULID, or supplier slug), `reason` (`copyright`, `impersonation`, `inappropriate`, `spam`, `fraud`, `other`), `details` (max 1000; required when `reason=other`), `reporter_email` (optional) | `202` `{ data: { message: "Thanks — an admin will review this." } }` |
| GET | `/admin/reports?status=open\|in_review\|actioned\|dismissed&q=&page=` | `suppliers.moderate` | default `open`; `q` (max 100) matches the business name, also of a deleted business, or the event plan title; 20 per page, open reports oldest first, the others newest first | `200` list + `meta`; `target.supplier.deleted` is `true` for a deleted business |
| GET | `/admin/reports/{report:ulid}/message` | `suppliers.moderate` | — | `200` `{ data: { body } }`: the reported message only; every read is audited (WP-2.6); `404` for other targets |
| POST | `/admin/reports/{report:ulid}/dismiss` | `suppliers.moderate` | `note` (5–2000) | `200` `{ data: { resolved_count } }` |
| POST | `/admin/reports/{report:ulid}/action` | `suppliers.moderate` | `action` (`remove_item` \| `remove_message` \| `suspend_supplier`), `note` (5–2000, admins only), `shown_reason` (5–500, what the supplier or sender reads) | `200` `{ data: { resolved_count } }` |

- Only publicly visible targets can be reported (`PortfolioItem::publiclyVisible`, `Supplier::publiclyEligible`); anything else is `404`. An inquiry message can be reported only by a signed-in party who received it (WP-2.6): `403` for a message from their own side, `404` for everyone else.
- A signed-in active user is stored as `reporter_user_id` and, without `reporter_email`, their account email. The IP is stored as an HMAC (app key), like inquiries.
- A repeat from the same reporter (user id or IP hash) on a target that still has an unresolved report returns `202` without a second row. No email is sent.
- The system files a report itself (`reason: impersonation`, no reporter, `details` with the earlier name and Page) when a published business without the Verified badge changes its name or Facebook link; one at a time per business (BR-031).
- List rows: `id` (ULID), `status`, `reason`, `details`, `reporter_email` (admins only), `created_at`, `resolved_at`, `resolution_note`, `open_reports_on_target`, `target { type, supplier { id, name, slug, status }, item { id, type, caption, thumb_url, moderation_status } | null, message { id, from, sent_at, removed } | null }`. The list never holds the message text. No sequential ids, no IP hash.
- Resolving sets `status`, `resolved_by_user_id`, `resolved_at`, `resolution_note` on this report **and every other unresolved report on the same target**, in one transaction. `remove_item` (photo/video reports only, else `422 NOT_A_PORTFOLIO_ITEM`) sets the item's `moderation_status = removed`, so it leaves the feed and profile. `suspend_supplier` calls the existing suspend transition (`SupplierVerificationService::publicationDecision`). `note` goes to the audit log, `shown_reason` to the supplier (§5.25); an already suspended supplier is left as is. A resolved report returns `409 REPORT_ALREADY_RESOLVED`.
- `remove_message` (message reports only, else `422 NOT_A_MESSAGE`) soft-deletes the message and sends the sender's side `inquiry.message_removed` with `shown_reason`, never the note or the reporter. `suspend_supplier` on a message the customer sent is `422 NOT_SENT_BY_SUPPLIER`. Audit: `inquiry_message.removed`, `content_report.message_viewed` (ids only, never the text).
- Audit: `content_report.dismissed` / `content_report.actioned` (action, target type, supplier id, item id, resolved report ids), `portfolio.removed`, and `supplier.suspended` from the existing flow. No reporter email.
- The supplier's own portfolio list already returns `moderation_status`; a removed item shows "Removed by foreventsPh" and keeps its cap slot until deleted. Suppliers never see reports or reporters.

### 5.14 Category details, guests filter and presentation — implemented (WP-2.12)

Category architecture §5–§7 (`docs/audit/foreventsph-category-portfolio-architecture.md`). This section covers the `supplier` scope; album, service and package scopes are in §5.15 (WP-2.13).

**Public**

| Method | Path | Query / behaviour | Success |
|---|---|---|---|
| GET | `/categories/{slug}` | Adds `presentation` (`gallery`\|`menu`\|`venue`\|`catalog`\|`performer`), `guest_filter` (true for menu/venue presentations and `event-coordinators`) and `filters[] { key, label, value_type, options[] { key, label } }` (active, filterable, supplier-scope details with active options; booleans have no options). The list endpoint `/categories` adds `presentation` only | `200 { data }` |
| GET | `/suppliers`, `/categories/{slug}/suppliers`, `/locations/{slug}/suppliers` | New `guests` (integer 1–65535) and `attr` (`key:option,key2:option`, max 500 chars) | `200` paginated |
| GET | `/portfolio` | Same `guests` and `attr`, supplier-level (a photo matches when its supplier does); `attr` needs `category` | `200` |

- `guests=N` keeps suppliers with an active, non-deleted package where `max_guests >= N`, or `max_guests IS NULL AND min_guests <= N`, **and** suppliers whose active packages state no guest numbers. With `sort=relevance` (default) the matches come first; other sorts keep their own order. Index `supplier_packages(supplier_id, is_active, max_guests)`.
- `attr`: needs exactly one category (`category` param, or the category route); otherwise `422` on `attr`. At most 6 pairs. Options of one detail are OR, different details AND; a boolean detail takes `key:yes`. Unknown or inactive keys, non-filterable details and unknown options are ignored, so an old shared link keeps working. Details only narrow the list; they never change the relevance order.
- `PublicSupplierResource` (cards and profile) adds `presentation` (the primary category's), `highlights` (strings, primary category, admin order; for menu/venue presentations a first "Serves up to N guests" / "Up to N guests" from the largest active package `max_guests`) and `attributes[] { category { slug, name }, items[] { key, label, values[] } }` per assigned active category. Values of inactive details or options are left out. No ids. All of it is shown "as stated by the supplier"; the Verified badge does not cover it.

**Supplier** (`role:supplier`, `SupplierPolicy`; non-members `404`)

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/supplier/businesses/{ulid}/attributes` | — | `200 { data: [{ slug, name, presentation, is_primary, attributes[] { key, label, value_type, unit, options[] { key, label }, value } }] }` per assigned active category, primary first |
| PUT | `/supplier/businesses/{ulid}/attributes` | `category` (slug of one of this business's active categories), `values` (object: detail key → value; keys left out are cleared). `single`: option key; `multi`: list of option keys; `integer`: whole number 0–1,000,000; `boolean`: `true`/`false` | `200` same as GET |

- `422`: `category` (not this business's), `values` (unknown key), `values.{key}` (wrong type, inactive or foreign option, negative number). Suspended businesses `403 SUPPLIER_SUSPENDED`.
- Runs in a transaction with a supplier row lock; audited `supplier.attributes_replaced` (`category_id`, `attribute_ids` only).
- `PUT /categories` (selection) now deletes the removed categories' detail values in the same transaction.
- The business resource's `categories[]` add `presentation`; `completeness.missing` may include a **non-scored** item `{ key: "attributes", label: "Add details for {main category}" }` while the main category has active details and none are set. The score is unchanged.

**Admin** (`can:taxonomy.manage`; scoped bindings: a detail must belong to the category, a choice to the detail, else `404`)

| Method | Path | Body | Success |
|---|---|---|---|
| GET | `/admin/categories/{slug}/attributes` | — | `200 { data: [{ id, key, label, scope, value_type, unit, is_filterable, is_active, sort_order, used_count, options[] { id, key, label, is_active, sort_order, used_count } }] }` |
| POST | `/admin/categories/{slug}/attributes` | `label` (required), `value_type` (required: `single`\|`multi`\|`integer`\|`boolean`), optional `key` (slug, unique per category; generated from the label), `unit` (≤16), `is_filterable`, `is_active`, `sort_order`, `scope` (`supplier` only) | `201 { data }` |
| PATCH | `/admin/categories/{slug}/attributes/{id}` | `label`, `unit`, `is_filterable`, `is_active`, `sort_order` (`key` and `value_type` are fixed) | `200 { data }` |
| POST | `/admin/categories/{slug}/attributes/{id}/options` | `label` (required), optional `key`, `sort_order`, `is_active`; single/multi details only | `201 { data }` |
| PATCH | `/admin/categories/{slug}/attributes/{id}/options/{optionId}` | `label`, `is_active`, `sort_order` | `200 { data }` |

- No delete: details and choices are deactivated. At most 3 active filterable details per category; `integer` details cannot be filters (`422 is_filterable`).
- `PATCH /admin/categories/{slug}` and `POST /admin/categories` accept `presentation`; the admin category resource returns it.
- Audit: `taxonomy.attribute.created/updated`, `taxonomy.attribute_option.created/updated` (ids and field names).

### 5.15 Album tags, service/package specs, before/after — implemented (WP-2.13)

Category architecture §5.3–§5.4, §6, §7. Tests: `tests/Feature/Api/CatalogSpecsAlbumTagsApiTest.php`.

**Admin** (`/admin/categories/{slug}/attributes`, as §5.14)
- `POST` accepts `scope`: `supplier` (default), `album`, `service`, `package`; fixed after creation. `value_type` adds `text` (short text). `album` allows only `single`/`multi`; `text` only `service`/`package` (else `422 value_type`).
- `is_filterable` only for `supplier` and `album` (else `422 is_filterable`); the cap of 3 active filters per category counts both scopes. `used_count` adds album tags to supplier values.

**Supplier** (`role:supplier`, `SupplierPolicy`; non-members `404`)
- `GET /supplier/businesses/{ulid}/attributes`: each category entry adds `album_attributes[]`, `service_attributes[]`, `package_attributes[]` (`{ key, label, value_type, unit, options[] { key, label } }`, active only; no values).
- Albums `POST`/`PATCH`: `tags` (list of `attribute-key:option-key`, ≤30, distinct; `[]` clears; left out = unchanged). Allowed: active options of active `album` details of the album's category, or of the business's active categories when the album has none (primary first; the first matching key wins). A `single` detail takes one option. Otherwise `422 tags`. Changing `category` without `tags` keeps only the tags that still apply. `layout` accepts `pairs`. Album resource returns `tags` in the same form. Audited field `tags` (no values).
- Services and packages `POST`/`PATCH`: `specs` (object: key → value, ≤30 keys, or `null`; replaces all specs). Checked against active `service` (or `package`) details of the row's category: unknown key → `422 specs`; `integer` whole number 0–1,000,000, `boolean`, `text` 1–120 characters (trimmed), `single` option key, `multi` list of option keys → else `422 specs.{key}`. A package without a category takes no specs. Changing the category without `specs` clears them. Resources return `specs` (object or `null`).

**Public**
- `GET /suppliers/{slug}`: `services[]` add `specs[] { label, value, unit }` (active definitions only, admin order; stale or deactivated keys are left out; `unit` only for numbers) and `cover { url, srcset } | null` (cover of the first visible album linked through `portfolio_albums.supplier_service_id` that has a public photo). `packages[]` add `specs[]` and `price_unit` (the linked active service's unit, else `null`), and since WP-9.17 `price_basis` (what the package's own price is for, or `null`) and `details` (without `price_basis`). `albums[]` add `layout` and `tags` (option labels that still apply).
- `GET /categories/{slug}`: `filters[]` include filterable `album` details.
- `attr` (§5.14) accepts filterable album details. `GET /portfolio`: a photo matches when its visible album carries the option (options of one detail OR, details AND). `GET /suppliers` (and category/location lists): a supplier matches when one of its visible albums carries it. Never changes the order.
- Rights attestation `422` message for portfolio photos and video links: "Confirm that you own or may use this work and have consent from the people shown to publish it." (OD-11 wording item).

---
### 5.16 Event requests — implemented (WP-2.5)

Since WP-3.1 a submitted request is queued for matching (§5.16a). Suppliers never read requests; since WP-3.2 they read their own leads (§5.16b, limited fields). All bodies are JSON; dates are `Y-m-d`.

| Method | Path | Access | Body / query | Success |
|---|---|---|---|---|
| GET | `/me/event-requests?page=` | active customer (`role:customer`) | 20 per page, newest first, own rows only | `200` `{ data: EventRequest[], links, meta }` |
| POST | `/me/event-requests` | active customer, `throttle:event-requests` (5 saved per day per account; validation errors and repeats do not count) | `categories` (1–5 distinct active category slugs), `event_type` (active slug), `event_date` (today or later), `event_time` (`HH:MM`, optional, WP-9.53), `location` (active city/municipality slug), `guest_count` (1–65535), `budget_total` (optional, ≥0), `notes` (optional, ≤2000), `consent` (accepted), `open_to_applications?` (boolean, WP-8.1) | `201` `{ data: EventRequest }`; `200` with the first one for a repeat while it is live (BR-120) |
| GET | `/me/event-requests/{ulid}` | owner | — | `200`; another customer's request is `404` |
| POST | `/me/event-requests/{ulid}/cancel` | owner | — | `200`; not live → `409 EVENT_REQUEST_NOT_OPEN` |
| POST | `/me/event-requests/{ulid}/close-applications` | owner | — | `200` with `open_to_applications: false`; not live → `409 EVENT_REQUEST_NOT_OPEN`. Offers already received stay (WP-8.1) |
| GET | `/admin/event-requests` | `event-requests.moderate` | `status`, `category` (slug), `location` (slug), `date_from`, `date_to`, `page` | `200` list + `meta` (no customer data) |
| GET | `/admin/event-requests/{ulid}` | `event-requests.moderate` | — | `200` list row + `admin_note`, `consent_given_at`, `customer { name, email, mobile_number }`, `matched_at`, `leads [{ supplier { name, slug }, category, status, distributed_at }]`, `matches [{ supplier { name, slug }, category, is_selected, rank_position, reason }]` (WP-3.2, `lead_matches`, admins only); audited `event_request.contact_viewed` |
| POST | `/admin/event-requests/{ulid}/close` | `event-requests.moderate` | `note` (5–2000, admin only) | `200` list row; not live → `409` |
| POST | `/admin/event-requests/{ulid}/reject-spam` | `event-requests.moderate` | `note` (5–2000, admin only) | `200` list row; not live → `409`, except that a request the customer cancelled can still be rejected as spam (no customer notice) |

- `EventRequest` (customer): `id` (ULID), `status` (`submitted`, `matching`, `open`, `closed`, `expired`, `cancelled`; `rejected_spam` reads as `closed`), `can_cancel`, `event_type { slug, name }`, `event_date`, `event_time` (`HH:MM` or null), `location { slug, name }`, `guest_count`, `budget_total` (string or null), `categories [{ slug, name }]`, `notes`, `suppliers_found` (matched leads, WP-3.1), `suppliers_declined` (a count, WP-3.2), `applications` (suppliers who applied and sent a proposal) and `open_to_applications` (WP-8.1), `unmatched_categories` (names; empty until matching ran), `created_at`. Never the admin note, consent ids, sequential ids or which suppliers got it.
- Admin list row: `id`, `status` (all states), `event_type`, `event_date`, `event_time`, `location`, `guest_count`, `budget_total`, `categories` (names), `unmatched_categories` (names of services no supplier was found for; empty until matching has run), `notes`, `created_at`. `status=submitted` is oldest first.
- Consent: the current `event_request.share_with_matched_suppliers` wording is stored as `consent_text_id` with `consent_given_at`. Missing wording → `422` on `consent`. With `open_to_applications: true` the `event_request.open_to_applications` wording is stored too (`applications_consent_text_id`, `applications_consent_given_at`).
- `event-requests:expire` (daily) moves `submitted`/`matching`/`open` requests with `event_date` before today to `expired`.
- Audit: `event_request.submitted`, `.cancelled`, `.closed`, `.rejected_spam`, `.expired` (status before/after), `.contact_viewed`. No event details, notes or contact data.
- Retention (`retention:purge`, daily, BR-291): 12 months after the event an inquiry returns `contact.name`, `message` and message bodies as "Removed" and no email or mobile number; an event request loses its customer (`customer` is `null` for admins, `shared_contact` is `null` for suppliers), its notes and the texts of its proposals. Both leave the customer's lists and export.
- `GET /me/export` adds `event_requests`; `account:purge-deleted` deletes them (and their leads, FK cascade).

### 5.16a Matching and lead distribution — implemented (WP-3.1)

| Method | Path | Access | Body / query | Success |
|---|---|---|---|---|
| POST | `/admin/event-requests/{ulid}/match` | `event-requests.moderate` | — | `200` `{ data: list row + matched_at + leads, meta: { new_leads } }`; not live → `409 EVENT_REQUEST_NOT_OPEN`; audited `event_request.match_requested` |
| GET | `/admin/home-hero` | `content-studio.manage` | — | `200` `{ data: { slides: [{ key, enabled, title, accent, text }], photos: [{ name, url }], max_photos } }` (WP-9.39; stored in `platform_settings` as `home_hero`) |
| PUT | `/admin/home-hero` | `content-studio.manage` | `slides` (all three: `key` welcome, suppliers or planner; `title` ≤ 60, `accent` ≤ 60 or null, `text` ≤ 160, `{place}` becomes the area) and/or `photos` (names in the new order) | `200` same shape; audited `home_hero.updated`, `home_hero.photos_ordered` |
| POST | `/admin/home-hero/photos` | `content-studio.manage` | `photo` (JPG, PNG or WebP, ≤ 8 MB, 200 to 6000 px a side; at most 8 photos) | `200` same shape; audited `home_hero.photo_added` |
| DELETE | `/admin/home-hero/photos/{name}` | `content-studio.manage` | — | `200` same shape; unknown name → `404`; audited `home_hero.photo_removed` |
| GET | `/admin/matching-settings` | `settings.manage` (super admin) | — | `200` `{ data: { suppliers_per_category, monthly_lead_cap } }` |
| PUT | `/admin/matching-settings` | `settings.manage` | `suppliers_per_category` (integer 1–50), `monthly_lead_cap` (integer 1–500) | `200` same shape; audited `platform_setting.matching_updated` (before/after numbers) |

- Trigger: `POST /me/event-requests` dispatches the queued `MatchEventRequest` job (unique per request). `php artisan event-requests:match {ulid?}` runs it now for one request or every live one (idempotent). With `--stuck` (hourly, BR-161) it takes only requests whose matching did not finish 15 minutes after the last change: `matching`, or `submitted` and never run. A request that ran and found nobody is left alone. One failing request does not stop the others; the command then exits with 1.
- States: `submitted` → `matching` → `open` (≥1 lead). No match → back to `submitted` with `matched_at` set, so it stays in the admins' Submitted list (BR-158).
- Settings (`platform_settings`, OD-15): `lead_max_suppliers_per_category` (5), `lead_monthly_cap_per_supplier` (20, calendar month in Asia/Manila); also read: `matching_require_verified` (true), `lead_budget_tolerance` (1.2).
- One `lead_distributions` row per (request, supplier), unique; a supplier offering two requested services gets the request once, and covers both in `unmatched_categories` (WP-9.14).
- Notices (in-app): supplier members `lead.new` "New event request lead for {category} in {town}." → `/supplier/leads?business={ulid}` (the Leads tab since WP-3.2); customer `event_request.matched` (real count) or `event_request.no_match` (FUNCTIONAL_REQUIREMENTS §5.2 wording). No contact data, notes or budget.
- Audit: `event_request.matched` (status and lead count before/after; actor = admin or system).
- `lead_matches` (WP-3.2, BR-156): one row per supplier offering a requested category, upserted on every run (unique request + category + supplier). `reason` (first failed criterion, in §8.3 order): `location`, `budget`, `guests`, `not_published`, `nobody_to_answer` (every member is suspended or closed), `not_verified`, `entitlement`, `already_holding`, `lead_cap` (monthly), `same_owner` (another business of this owner has the place, BR-160), `cap_reached` (category already has N); `null` with `is_selected` true when the supplier holds that category's lead. `rank_position` among eligible candidates; `criteria` (rank inputs) is stored but not served. Deleted with the request (cascade).

### 5.16b Supplier lead inbox — implemented (WP-3.2)

| Method | Path | Access | Body / query | Success |
|---|---|---|---|---|
| GET | `/supplier/businesses/{supplier}/leads` | member (SupplierPolicy `view`; non-members `404`) | `status` (`delivered`, `viewed`, `declined`, `expired`), `per_page` (1–50, default 20), `page` | `200` `{ data: Lead[], meta }`, newest first |
| GET | `/supplier/businesses/{supplier}/leads/{ulid}` | member | — | `200` `{ data: Lead }`; first open moves `delivered` → `viewed`; another supplier's lead or a deleted request → `404` |
| POST | `/supplier/businesses/{supplier}/leads/{ulid}/decline` | member (`update`) | `reason` (optional): `not_available`, `outside_area`, `budget_too_low`, `not_a_fit`, `other` | `200` `{ data: Lead }`; declined or expired → `409 LEAD_NOT_OPEN`; audited `lead.declined` (status before/after). Free: no charge or credit change |

- `Lead` (§8.5, BR-170): `id`, `status`, `category` (the service it was matched for), `event_type`, `event_date` (`Y-m-d`), `event_time` (`HH:MM` or null), `location` (town name), `guest_count`, `budget_band` (e.g. `₱30,000–₱49,999`; bands TBD by the owner, BR-172), `requested_services` (names), `notes`, `received_at`, `viewed_at`, `declined_at`, `decline_reason`. Never the customer's name, email, phone, user id, the exact budget or other recipients.
- When a request becomes `cancelled`, `closed`, `expired`, `rejected_spam` or is deleted, its `delivered`/`viewed` leads become `expired` (a decline is kept). Leads of deleted requests are hidden. `GET …/leads` returns `meta.needs_verification`: true when matching requires verification and this business is not verified. `meta.unread_messages` counts the leads that are no longer `delivered` and have an unread customer message (WP-9.1). A customer never sees a proposal that was not sent. After a sent proposal expires, the supplier may write a new one while the request is open. `MyProposal.supplier.listed` is false when the profile is not public.
- No customer notice for viewed or for one decline; the customer's request shows `suppliers_declined` as a count. When every supplier asked for a service declined, the customer gets `event_request.all_declined`, and the request lists the service in `declined_categories` (customer and admin, WP-9.14).
- Since WP-3.3: `status` may also be `responded` (a proposal was sent), the lead has `responded_at` and `proposal` (the newest `SupplierProposal` or null), and `notes` are shown with emails and phone numbers replaced by `[contact removed]` (stored text unchanged).
- Since WP-8.1: `applied` is true when the business applied to an open job; otherwise matching sent the lead.

### 5.16b-1 Open jobs — implemented (WP-8.1, BR-162 to BR-168)

One job is one requested service of a live, matched request whose customer allows applications.

| Method | Path | Access | Body / query | Success |
|---|---|---|---|---|
| GET | `/supplier/businesses/{supplier}/jobs` | member (`view`) | `category?`, `location?` (slugs; an unknown one gives an empty list), `page?` | `200` `{ data: Job[], meta }`, newest first, 20 per page |
| POST | `/supplier/businesses/{supplier}/jobs/{request ulid}/apply` | member (`update`), `throttle:applications` | `category` (slug) | `201` `{ data: Lead }` with `applied: true`; the lead this business already has → `200`. Audited `lead.applied` |

- `Job`: `request` (ULID), `category { slug, name }`, `event_type`, `event_date`, `location` (name), `guest_count`, `budget_band`, `places` (5), `places_left`, `posted_at`. Never the customer's name, contact details, notes, exact budget or event plan.
- `meta`: page numbers, `blocked` (`null`, `suspended`, `not_published`, `not_verified`, `monthly_limit`), and the `categories` and `locations` that have a job. A suspended business gets no jobs.
- Errors of apply, and of `…/proposal/send` for an application: `404 JOB_GONE` (apply only), `403 NOT_PUBLISHED`, `403 NOT_VERIFIED`, `409 SUPPLIER_SUSPENDED`, `409 MONTHLY_LIMIT`, `409 APPLICATIONS_CLOSED`, `409 APPLICATIONS_FULL`, `429 RATE_LIMITED` (apply only).
- Sending an application moves a request that is not `open` yet to `open`.
- `MyProposal.applied` and `leads[].source` (`matched`, `applied`) in the admin detail tell the two apart. Tests: `OpenJobsApiTest`, `open-jobs.test.tsx`, E2E-22.

### 5.16c Proposals — implemented (WP-3.3)

Supplier routes: `auth:sanctum`, `active`, `role:supplier`, member (SupplierPolicy `update`; non-members `404`); the lead must be the business's own. Customer routes: `role:customer`, own event requests only (others `404`). One proposal per lead that is not withdrawn. Accepting is WP-3.4.

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| PUT | `/supplier/businesses/{supplier}/leads/{ulid}/proposal` | `title` (≤150), `summary?` (≤5000), `valid_until` (`Y-m-d`, today…event date), `terms_note?` (≤2000), `items` (1–30): `description` (≤500), `quantity` (>0, ≤10000, 2 dp), `unit_price` (0–999999.99, 2 dp). Totals sent by the client are ignored | `200 { data: Lead }` with `proposal.status = draft`; creates the draft or replaces it and its items | `409 PROPOSAL_NOT_DRAFT` (already sent, declined or expired), `409 LEAD_NOT_OPEN` (lead or request not live, BR-189), `422` |
| POST | `…/leads/{ulid}/proposal/send` | — | `200 { data: Lead }`: proposal `sent`, lead `responded`; customer notice `proposal.received`; audited `proposal.sent`. Throttle `proposals` (30/hour/user) | `409 PROPOSAL_NOT_DRAFT`, `409 LEAD_NOT_OPEN`, `422 valid_until` |
| POST | `…/leads/{ulid}/proposal/withdraw` | — | `200 { data: Lead }`: proposal `withdrawn`, lead back to `viewed`; audited `proposal.withdrawn`. Also for an `accepted` proposal until the event date (WP-9.14): customer notice `proposal.backed_out` | `409 PROPOSAL_NOT_PENDING`, `409 PROPOSAL_ACCEPTED` (event date passed) |
| GET | `/me/event-requests/{ulid}/proposals` | — | `200 { data: MyProposal[] }`, newest sent first; drafts never listed | `404` |
| GET | `/me/proposals/{ulid}` | — | `200 { data: MyProposal }`; first open moves `sent` → `viewed` | `404` |
| POST | `/me/proposals/{ulid}/decline` | `reason?` (≤255) | `200 { data: MyProposal }`; supplier notice `proposal.declined`; audited `proposal.declined` (states only) | `409 PROPOSAL_NOT_PENDING`, `422` |

- `SupplierProposal` (supplier): `id`, `status` (`draft`, `sent`, `viewed`, `declined`, `expired`, `withdrawn`), `title`, `summary`, `items [{ description, quantity, unit_price, line_total }]` (strings, 2 dp), `total_amount`, `currency` (`PHP`), `valid_until`, `terms_note`, `sent_at`, `viewed_at`, `declined_at`, `decline_reason` (contact masked), `withdrawn_at`, `expired_at`, `updated_at`. Never customer data.
- `MyProposal` (customer): `id`, `event_request_id`, `status` (no drafts), `can_decline`, `category { slug, name }`, `supplier { name, slug, logo_url, verified }`, `title`, `summary`, `items`, `total_amount`, `currency`, `valid_until`, `terms_note`, `sent_at`, `viewed_at`, `declined_at`, `decline_reason`. Never the supplier's members, private contact or internal ids.
- `line_total` = quantity × unit price, half-up to centavos; `total_amount` = sum of lines (BR-183).
- `php artisan proposals:expire` (daily, without overlapping): `sent`/`viewed` proposals with `valid_until` before today become `expired` (BR-184). A request that stops being live expires its `draft`/`sent`/`viewed` proposals and its live leads (BR-189).

### 5.16d Accept a proposal and "Share my contact" — implemented (WP-3.4)

Customer routes: `auth:sanctum`, `active`, `role:customer`, own event requests only (others `404`). Both actions share the customer's contact with **that supplier only** (BR-171), need `consent: true` (current `proposal.share_contact_with_supplier` wording, shown on `/account/event-requests` and `/account/proposals/{ulid}` as the Inertia prop `contactConsent`) and are irreversible. Accepting is not a booking or payment (BR-185).

| Method | Path | Body | Success | Errors |
|---|---|---|---|---|
| POST | `/me/proposals/{ulid}/accept` | `consent` (accepted) | `200 { data: MyProposal }` with `status = accepted`; the supplier's lead gets the contact share (`proposal_accepted`) in the same transaction unless one exists; supplier notice `proposal.accepted`; audited `proposal.accepted`, `lead.contact_shared` (ids only) | `409 PROPOSAL_NOT_PENDING`, `409 PROPOSAL_EXPIRED` (past `valid_until`), `409 REQUEST_NOT_OPEN` (BR-189), `409 CATEGORY_ALREADY_ACCEPTED` (BR-188, owner approved 2026-12-23), `422 consent`, `404` |
| POST | `/me/event-requests/{ulid}/share-contact` | `consent` (accepted), `supplier` (slug) | `200 { data: { supplier, contact_shared_at } }`; share `customer_shared`; supplier notice `lead.contact_shared`. Repeating it keeps the first record | `422 supplier` (no lead for that supplier on this request), `409 LEAD_NOT_OPEN` (lead declined or expired), `422 consent`, `404` |

- `MyProposal` adds `can_accept` (pending, valid, request live, no accepted proposal for the same service), `can_share_contact`, `contact_shared_at` (when this supplier was allowed to see the contact; never the contact), `accepted_at`. `status` may be `accepted`.
- Supplier `Lead` adds `shared_contact`: `null`, or `{ name, email, mobile, shared_at, shared_via }` read from the customer's account at request time, only while a share exists for this lead and the account is active (not deactivated or deleted). Other suppliers on the same request always get `null`. While the business is suspended `shared_contact` is `null` and `contact_hidden` is `true`.
- `SupplierProposal` adds `accepted_at`; withdrawing an accepted proposal (BR-187, WP-9.14) frees the service, and `shared_contact` and `MyProposal.contact_shared_at` become `null` when the contact was shared by that acceptance; the consent record stays. `proposals:expire` never touches accepted proposals.
- `/me/export` adds `contact_shares [{ event_request_id, supplier, reason, shared_at, consent_version }]`.

### 5.16d-1 Messages on an offer — implemented (WP-8.3, BR-176)

The inquiry messages of §5.12a, about a proposal: the same message object, paging, limits, text-only rule, read marks and reports (`target_type: inquiry_message`). One thread per supplier and event request; a new proposal continues it.

| Method | Path | Access | Success | Errors |
|---|---|---|---|---|
| GET | `/me/proposals/{ulid}/messages` | the customer of the request | `200` list + `meta` | `401`, `404` |
| POST | `/me/proposals/{ulid}/messages` | the customer, `throttle:inquiry-messages` | `201` message | `404`, `409 INQUIRY_MESSAGES_CLOSED`, `422`, `429` |
| GET | `/supplier/businesses/{supplier}/leads/{lead}/messages` | accepted members | `200` list + `meta` | `401`, `403`, `404` |
| POST | `/supplier/businesses/{supplier}/leads/{lead}/messages` | accepted members who can edit the business, `throttle:inquiry-messages` | `201` message | as above, `409`, `422`, `429` |

- `can_send` is true while the newest sent proposal is `sent`, `viewed` or `accepted`, or `expired` while the request is live; the business is not suspended or deleted and the customer's account is active.
- Phone numbers and email addresses in the customer's messages are masked for the supplier until the contact is shared on that lead (again after the customer leaves, like `shared_contact`), and always while the business is suspended (BR-175).
- `MyProposal` and `Lead` add `thread`: `null`, or `{ total, unread, can_send }`.
- Notices: `offer.message` to the other side (without the text, one until the thread is opened); `proposal.withdrawn` and `proposal.expired` to the customer while the request is live.
- `/me/export`: each entry of `event_requests` adds `offers [{ supplier, service, proposals [{ title, summary, total, status, sent_at }], messages }]`; new `joined_plans [{ title, role }]` for plans owned by someone else.
- A thread is deleted with its request; `retention:purge` erases its texts with the request, unless a report on a message is still open.

### 5.16e Analytics, Most viewed and KPI report — implemented (WP-3.5)

- **Most viewed (BR-096/BR-271).** `GET /suppliers`, `/categories/{slug}/suppliers` and `/locations/{slug}/suppliers` accept `sort=most_viewed`: `suppliers.views_30d` descending, then id. `views_30d` is the sum of `supplier_daily_stats.profile_views` minus `featured_views` over the trailing 30 days (Asia/Manila), refreshed nightly by `php artisan suppliers:refresh-views` (scheduled 00:15 Asia/Manila, `withoutOverlapping`). The default order (`relevance`) is unchanged except for the response-rate step below. `views_30d`, `response_rate` and `response_sample` are never returned publicly.
- **Response rate (BR-275, owner approved 2026-12-23).** The same command stores `suppliers.response_rate` (0–1) and `response_sample` over the trailing 90 days: (inquiries with a supplier message in the thread, including those closed afterwards, + leads with a sent proposal, also when later withdrawn) / (non-spam inquiries that can be answered in Messages + leads delivered, without leads of spam requests or of requests cancelled before this supplier sent a proposal). Since 2026-12-24 (integrity audit O-03) `responded_at` does not count, and unanswered inquiries from guests or from closed or suspended accounts are left out. `response_rate` stays `null` until the sample is at least 5. Relevance ranking (§7.4 step 5) orders by it after verified status and before last activity; a `null` rate ranks after any measured rate, so with no supplier over the minimum the order does not change.
- **Supplier dashboard.** `GET /supplier/businesses/{supplier}/stats` adds `current.leads` and `previous.leads` `{ received, viewed, declined, proposals_sent, proposals_accepted, contact_shares }` (each event counted on its own date: `distributed_at`, `viewed_at`, `declined_at`, proposal `sent_at`/`accepted_at`, `contact_shared_at`) and `response_rate`: `null` or `{ rate, sample, days: 90 }` (the stored nightly value, only when the sample is met). Members only, others `404`.
- **Market report (WP-5.4).** `GET /admin/market-report?days=30|90` (permission `analytics.platform`) returns `{ days, from, to, changes, journey, services, towns }`. `changes.*` is `{ current, previous }`; `previous` is null when recording does not reach back that far. `GET /admin/market-report.csv` also needs `data.export` and is audited (`market_report.exported`).
- **Admin KPI report.** `GET /admin/kpis?days=30|90` (`auth:sanctum`, `active`, permission `analytics.platform`: admin and super admin; others `403`, guests `401`; other `days` `422`). `200 { data: { days, from, to, supply, demand, discovery } }`. Ratios are `{ value, numerator, denominator }` and medians `{ value, sample }`; `value` is `null` when there is nothing to count ("Not enough data"). Supply: `published` (publicly eligible now), `without_facebook_page { count, not_submitted }` (`count`: draft or rejected businesses without a Facebook link now; `not_submitted`: all draft or rejected ones), `by_category_area [{ category, area (base town), suppliers }]`, `verified_share`, `median_completeness`, `median_days_to_publication` (suppliers published in the period). Demand (period): `inquiries` (spam excluded), `event_requests` (not draft), `by_month [{ month, inquiries, event_requests }]`, `matched_suppliers_per_request { value, requests }`, `response_rate` (+ `min_sample`, platform-wide, `null` below 5), `median_first_response_hours` (the first supplier message on an inquiry, or a lead's first proposal `sent_at`), `proposal_acceptance`, `self_reported_bookings` (BR-274), `spam_rate` (spam inquiries + `rejected_spam` requests over all), `profile_to_inquiry`. Discovery: `searches`, `zero_result_searches`, `top_terms`, `top_categories`, `top_locations` (`[{ label, searches }]`, top 10), `most_viewed_suppliers [{ name, slug, views }]`. What a search leads to: `GET /admin/search-insights` (WP-9.8). Aggregates and business names only; no customer, contact or visitor data.
- **`search_logs`.** Written by `GET /suppliers` (first page only) and `GET /portfolio` (no `cursor`; not for `exclude_supplier` or `curated`) when the request has at least one of `q`, `category`, `location`, `event`, `max_price`, `verified`, `guests`, `attr`. Columns: `term` (lowercased, trimmed, ≤ 100, emails and phone numbers masked), `category_id`, `location_id`, `event_type_id`, `view` (`suppliers` | `work`), `result_count`, `searched_on`, `created_at`; since WP-9.8 also `token` (random, names the search), `normalized_term`, `corrected_term`, `matched_category_id`, `filters` (the other filters used), `duration_ms`, `profile_clicks`, `inquiries`. No user id, IP or visitor hash. Pruned after 90 days by `model:prune` (BR-276, owner approved 2026-12-23).
- Tests: `tests/Feature/Api/AnalyticsApiTest.php` (11); `SupplierStatsApiTest` updated.

### 5.17 In-app notifications — implemented (WP-2.7)

Database channel on the existing `notifications` table. The types in `InAppNotice::EMAILED` are also emailed (WP-9.14): the same text and a link, queued, only to checked addresses. Until OD-16 names a provider the mail goes to the log. All routes: `auth:sanctum` + `active`, any role, own rows only.

| Method | Path | Body / query | Success | Errors |
|---|---|---|---|---|
| GET | `/me/notifications` | `page?` | `200` `{ data: [{ id (UUID), type, title, body, link (relative path or null), read_at, created_at }], meta: { current_page, last_page, per_page (20), total } }`, newest first | `401`, `403 ACCOUNT_SUSPENDED` |
| GET | `/me/notifications/unread-count` | — | `200` `{ data: { unread } }` | `401`, `403` |
| POST | `/me/notifications/{id}/read` | — | `204` | `404` (not yours or unknown) |
| POST | `/me/notifications/read-all` | — | `204` | `401`, `403` |

- Types: supplier members (active, accepted) get `inquiry.received` (not for spam-flagged inquiries), `supplier.published|unpublished|rejected|suspended|reinstated`, `supplier.badge_revoked|badge_restored`, `ranking.supplier_excluded|supplier_restored`, `moderation.review_refused` (§5.25), `verification.verified|needs_info|rejected|revoked|pending` (`pending`: a verified business changed its name or Facebook Page, BR-029), `portfolio.removed`, `inquiry.message`, `inquiry.message_removed`. Linked active customers get `inquiry.seen`, `inquiry.replied`, `inquiry.message`, `inquiry.message_removed` (WP-2.6), `event_request.closed` (also for a spam rejection), `event_request.expired`. Any account gets `account.reinstated`.
- `data` holds the type, display text (business name at most) and a relative link. Never contact details, messages, budgets, notes or IPs, and never the reason of a decision (that is on the dashboard, §5.25), except the reason a message was removed.
- Retention: `model:prune` (daily) deletes read notifications older than 90 days and all older than 180 days (`App\Models\Notification`). `account:purge-deleted` deletes the user's notifications.

### 5.18 Admin user accounts — implemented (M33)

- `GET /admin/users`: `q` (name or email, plain text, or an exact account ULID), `role`, `status` (`active`, `suspended`, `deactivated`), `page`; 20 per page. Rows: `id` (ULID), `name`, `email`, `roles`, `status`, `created_at`, `last_login_at`, `can_change_status`. A request with `q` is audited (`user.searched`: page and number found, never the searched text).
- `GET /admin/users/{user}`: adds `businesses` (with `id`, a ULID), `inquiries_count`, `event_requests_count` and the suspension `history`. Every read is audited (`user.viewed`).
- `POST /admin/users/{user}/suspend` and `/reinstate`: `{ "reason": "5 to 2000 characters" }`, returns the detail. Audited (`user.suspended`, `user.reinstated`). The person reads the reason of a suspension at their next Google sign-in attempt (§5.25).
- `403` for your own account, or for an admin account without `admins.manage`. `409 USER_STATUS_CHANGED` when the account is not in the expected state, including accounts deleted by their owner.
- Suspension ends the person's sessions at their next request. It does not hide their business; suspend that separately.

### 5.19 Plans, subscriptions, manual payments and featured placements — implemented (WP-4.1, WP-4.2, WP-4.4)

Owner decision 2026-12-23: §20.4 gate waived; blueprint seeds. Decisions P4-1…P4-10 in `docs/superpowers/plans/2026-12-23-phase-4-monetization.md`. No payment gateway (WP-4.3): the supplier pays outside foreventsPh using the admin's payment instructions, then sends the receipt (WP-4.10); an admin confirms.

**Supplier** (`/supplier/businesses/{supplier}`; members read, owner only for changes, others `403`):

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/billing` | — | `200 { data: { current: Subscription\|null, current_plan: {code,name}, pending_payment: Payment\|null, plan_held (the paid period is over and the plan stays on until the waiting payment is checked), plans: PlanOffer[], payment_instructions: string\|null, payment_qr (changes with the QR picture; `null` without one or for members who are not the owner), payments: Payment[] (last 20), can_manage, trial_offer: {plan (name), days}\|null, pro_window (the window about the paid plan may open by itself) } }` |
| POST | `/billing/checkout` | `plan_code`, `billing_interval` (`monthly`\|`annual`), `method` (`gcash_manual`\|`bank_transfer_manual`), `receipt` (JPG, PNG or WebP picture, ≤10 MB; multipart), `payer_reference?` (4–100, at least 4 letters or digits; letters, digits, spaces and `- . / # : _`), `idempotency_key` (16–64) | `201 { data: Payment }`; same key again `200` with the same payment; `409 PAYMENT_PENDING`; `422` when payments are not open (no instructions), the plan is not offered or is the default, or there is no price for the interval; suspended business `409`. Throttle 10/min |
| GET | `/billing/payment-qr` | — | The QR picture to pay with (owner only); `404` without one |
| GET | `/billing/payments/{payment}/receipt` | — | The receipt picture (owner only, `no-store`); `404` without one |
| POST | `/billing/payments/{payment}/withdraw` | — | `200 { data: Payment }` (pending → `void`; the receipt picture is deleted); `409 PAYMENT_NOT_PENDING` |
| POST | `/billing/cancel`, `/billing/resume` | — | `200 { data: Subscription }`; `409 NO_PAID_SUBSCRIPTION` |
| POST | `/billing/trial` | — | `201 { data: Subscription }` with `trial: true` (BR-373); `409 TRIAL_USED` (this business or this owner had one) or `TRIAL_NOT_AVAILABLE` |
| POST | `/billing/pro-window` | — | `204`; `pro_window` is `false` from then on |

**Featured weeks (WP-4.9, BR-376)**, same prefix. Members read; the owner buys, moves and asks for a refund.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/featured-weeks` | — | `200 { data: { price, min_businesses, open (payment instructions are set), on_plan, public, categories, towns, weeks: Week[] } }` |
| GET | `/featured-weeks/options?category=&location=` | — | `200 { data: { listed, weeks: [{ starts_on, free, reason: null\|full\|yours\|limit }] } }` for the next 4 Mondays |
| POST | `/featured-weeks` | `category`, `location` (slugs), `starts_on` (a Monday), `method`, `receipt`, `payer_reference?`, `idempotency_key` as in checkout | `201 { data: Payment }`; same key again `200`; `409 WEEK_TAKEN` or `PAYMENT_PENDING`; `403 PREMIUM_REQUIRED`; `422` when the week, category, town or business does not qualify |
| PATCH | `/featured-weeks/{week}` | `starts_on` | `200 { data: Week }`; `409 WEEK_NOT_MOVABLE` unless its state is `rebook` |
| POST | `/featured-weeks/{week}/refund-request` | — | `200 { data: Week }`; `409 WEEK_NOT_REFUNDABLE` once it runs or ran |

`Week { id, payment_id, category, location, starts_on, ends_on, state, profile_views, refund_requested (false once the week runs), payment_pending }`. `state`: `waiting` (payment not checked, place held), `rebook` (it did not run: choose another week or a refund), `booked`, `running`, `ended`, `closed` (rejected, withdrawn or refunded). A waiting payment is withdrawn with `/billing/payments/{payment}/withdraw`. A `Payment` for a week has `purpose: featured_week`, `plan` and `billing_interval` `null`, and `week`; admins also get `week.suggested_refund`. Tests: `FeaturedWeeksApiTest`, `featured-weeks.test.tsx`, E2E-26.

**Pro tools (WP-4.8)**, same prefix. Members read; everyone who can edit the business changes them. Writing without the plan feature: `403 PREMIUM_REQUIRED`. Deleting always works.

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/replies` | — | `200 { data: [{id, title, body}], meta: {can_use, max} }` |
| POST, PATCH, DELETE | `/replies`, `/replies/{reply}` | `title` (≤80), `body` (≤1000; `{name}` is filled in by the page) | `201`, `200`, `204`; `409 REPLY_LIMIT_REACHED` at 30 |
| GET | `/quotations` | — | `200 { data: Quotation[], meta: {can_use} }` |
| GET | `/quotations/start` | one of `inquiry`, `proposal`, `package` (or none) | `200`: starting values, nothing saved; `unit_price` is `null` where there is no price. The customer's name only where the business may see it |
| POST, PATCH, DELETE | `/quotations`, `/quotations/{quotation}` | `customer_name`, `event_name` (≤120), `event_date`, `event_time` (`HH:MM`), `valid_until`, `inclusions` (≤1000), `note` (≤500), `lines` (1–30 of `description`, `quantity`, `unit_price`); on POST also `inquiry` or `proposal` | `201`, `200`, `204`; the server adds up `total_amount`; `409 QUOTATION_LIMIT_REACHED` at 200; suspended business `409` |
| POST | `/quotations/preview` | as above, not saved | PNG, watermarked without the plan |
| GET | `/quotations/{quotation}/preview` | — | PNG, watermarked without the plan |
| POST | `/quotations/{quotation}/export` | — | PNG in full size; needs the plan |

`Quotation { id, customer_name, event_name, event_date, event_time, lines [{description, quantity, unit_price, line_total}], total_amount, inclusions, note, valid_until, updated_at }`.

`Subscription { id, plan {code,name}, status (pending_payment|active|past_due|cancelled|expired), billing_interval, price_amount, current_period_start, current_period_end, grace_ends_at, cancel_at_period_end, granted, trial, ended_at }`. `Payment { id, plan, billing_interval, amount, status (pending|confirmed|failed|refunded|partially_refunded|void), method, payer_reference, has_receipt, period_start, period_end, reject_reason, refunded_amount, refund_reason, created_at, confirmed_at }`; `payer_reference` is `null` and `has_receipt` `false` for members who are not the owner; admins also get `supplier {name, slug, id}` and `notes`. `PlanOffer { code, name, description, price_monthly, price_annual, is_default, is_current, offered (can be paid for now), limits { portfolio_photos, service_areas (null = unlimited), analytics_level, featured_eligible, saved_replies, quotations } }`.

**Rules.** Entitlements come from the `active` or `past_due` subscription, else the default plan (§10.3). A confirmed payment adds its full month or year after the time the business already has, paid or given (BR-233, WP-4.7); without time left, the plan starts on confirmation. A renewal in the grace days continues from the period end (P4-5). `subscriptions:advance` (hourly): period end → `cancelled` (cancel requested), `expired` (granted, or 0 grace days) or `past_due` with `grace_ends_at` (`subscription_grace_days`, default 7); grace end → `expired`. A payment sent before that end and still `pending` keeps a paid plan (`past_due`, also with 0 grace days) until it is confirmed, rejected or withdrawn. Every plan change, and every hidden, deleted, moved or reordered photo, re-applies the photo limit: in sort order the first N photos stay visible, the rest become `hidden_by_plan`, nothing is deleted (§10.4). Analytics periods: basic 30, standard 30/90, advanced 30/90/365 days (`GET /stats?days=`). Deleting a business expires its plan and voids a waiting payment; payment history stays.

**Admin.** `plans.manage` (super admin only): `/admin/plans`, `/admin/billing-settings`. `payments.adjust` (super admin only): `refund` and every `POST /admin/subscriptions/…`. `payments.manage`: the payment list, `confirm`, `reject` and the subscription list. `featured.manage`: `/admin/featured`. Others get `403` (BR-237).

| Method | Path | Body | Response |
|---|---|---|---|
| GET | `/admin/plans` | — | `200 { data: { plans[] (with limits by feature key, current_subscribers), features[], settings { payment_instructions, payment_qr, subscription_grace_days } } }` |
| PATCH | `/admin/plans/{code}` | any of `name`, `description`, `price_monthly`, `price_annual`, `is_active`, `is_public`, `sort_order`, `limits { feature_key: value }` | `200` same as GET; `422` for a bad value or when the default plan would be hidden, deactivated or priced. A changed photo limit is re-applied to that plan's businesses (queued). Audited `plan.updated` |
| PATCH | `/admin/billing-settings` | `payment_instructions` (≤2000), `subscription_grace_days` (0–60), `featured_week_price`, `featured_week_min_businesses` | `200` same as GET. Audited |
| GET | `/admin/payments?status=pending\|confirmed\|failed\|refunded\|refund_asked\|all&q=` | — | `200` paginated `Payment[]` (pending oldest first). `q` (≤100): reference or business name. Each row adds `same_reference [{ supplier, status, created_at }]`: other payments with the same method and reference (list only; never sent to suppliers) |
| GET / POST / DELETE | `/admin/billing-settings/payment-qr` | POST: `image` (JPG, PNG or WebP, ≤10 MB; multipart) | GET: the picture; POST and DELETE: `200` same as `GET /admin/plans`. Audited |
| GET | `/admin/payments/{payment}/receipt` | — | The receipt picture; opening it is audited (`payment.receipt_viewed`); `404` without one |
| POST | `/admin/payments/{payment}/confirm` | `note?` (≤1000; also the audit reason), `payer_reference` (required when the payment has none), `reference_checked?` (boolean) | `200 { data: Payment }`; confirming twice changes nothing; `409` if not pending; `409 REFERENCE_USED` when another payment has the typed reference and `reference_checked` is not true |
| POST | `/admin/payments/{payment}/reject` | `reason` (5–255) | `200`; the supplier sees the reason |
| POST | `/admin/payments/{payment}/refund` | `amount`, `reason`, `idempotency_key`, `take_back?` | `200`; same key recorded once; `422` above the remaining amount. `take_back: true` also removes the time this payment paid for (the plan can end at once); `422` unless it is the latest payment of the current plan and is refunded in full. Without it the plan stays. Admin `Payment` rows have `take_back_ends_at`: when the plan would then end, or `null` when it cannot be taken back |
| GET | `/admin/payments/summary` | — | `200 { data: [{ month (YYYY-MM), paid, refunded, total, featured (from featured weeks, part of total) }] }`: confirmed payments minus refunds of the last 12 Manila months, newest first. Not a tax document |
| GET | `/admin/subscriptions?q=&status=current\|all` | — | `200` paginated `Subscription[]` with `supplier`. `all` adds ended ones, newest first, without checkouts that were never confirmed |
| POST | `/admin/subscriptions/{subscription}/extend` | `days` (1–366), `reason` | `200` |
| POST | `/admin/subscriptions/{subscription}/change` | `plan_code` (another active paid plan), `reason` | `201`: the new plan, at once, same end date, not charged. A paid plan gets the price of the new plan for the same `billing_interval` (grace and renewal keep working); a given plan stays given (price 0, no grace). `422` when a paid plan would move to one without a price for its `billing_interval`. The old row becomes `cancelled`. `409 SUBSCRIPTION_NOT_CURRENT`, `SUBSCRIPTION_PAST_DUE` or `PAYMENT_PENDING` |
| POST | `/admin/subscriptions/{subscription}/end` | `reason` | `200` (→ `expired`) |
| POST | `/admin/subscriptions/grant` | `supplier` (slug), `plan_code`, `days`, `reason` | `201` (price 0, no grace); `409 SUBSCRIPTION_EXISTS` |
| GET | `/admin/featured?status=upcoming\|all` | — | `200 { data: Placement[] }`, businesses deleted since included. `showing` (list only): the business is public, matches the category and place, and its plan allows it; dates are not part of it |
| POST | `/admin/featured` | `supplier` (slug), `category?`, `location?` (slugs), `starts_at`, `ends_at`, `label` (`Featured`\|`Sponsored`), `reason` (5–500), `payment_reference` (4–100) or `no_payment: true` | `201`; `422` unless the business is public and its plan has `featured.eligible`, or when 3 placements with the same category and place already run at one moment of the window, or the business already has one there |
| POST | `/admin/featured/{placement}/end` | `reason` (5–500, the business reads it) | `200`. A window that has not started moves to the past, so its place is free again. A bought week keeps its dates: ended before the start it becomes `rebook`; `409 WEEK_NOT_BOOKED` while its payment waits |

Payments are recorded in `subscription_payments` with an append-only `payment_transactions` ledger (charge on confirm, one row per refund). Audit actions: `payment.submitted|withdrawn|confirmed|rejected|refunded`, `subscription.replaced|cancel_requested|resumed|extended|ended|granted|past_due|cancelled|expired`, `billing.settings_updated`, `featured.created|ended`. Notices (in-app): payment confirmed or not, plan needs renewal, plan ended, plan given, featured place scheduled, featured place ended early (with the reason); they link to `/supplier/plan`. `Placement` includes `payment_reference` (`null` = none recorded). The reasons are in the audit log.

**Public.** `GET /featured?category=&location=` → `200 { data: [{ label, place, supplier: PublicSupplier }] }` (`place` goes back in `POST /suppliers/{slug}/views`, so the visit is counted for that place), at most 3, live now, scoped to the filters (no category filter = placements without a category). Shown in a labeled strip above organic results; organic order and membership never change (§2.2). Unknown or inactive filter → empty list.

### 5.20 Promo Studio — implemented (WP-2.15)

Supplier members only (`404` for others), under `/supplier/businesses/{supplier}/promo`:

- `GET /`: `access` (`premium`, `plan`, `ended_at`, `checkout_url`: the plan page, or null while no offered plan includes premium templates or no payment instructions are set), the supplier's `categories`, public `photos`, `offers` (services and packages as ready text), `profile`, text `limits`, `palettes` (`[{ key, name, colors: [paper, ink, accent] }]`).
- `GET /templates`: every template that is published and in season. `GET /templates/{template}` adds `allowed` and `defaults` (starting content). `editable` has `fields`, `photos` and `mirrors` (has a second arrangement). Layout settings, artwork and file paths are never returned.
- `POST /templates/{template}/preview`: `{ ratio, content }`, returns a 720 px JPEG, watermarked without access.
- `POST /templates/{template}/events`: `{ type: view | select | upgrade }`, `204`. Creations and exports are recorded by the server.
- `GET|POST /designs`, `GET|PATCH|DELETE /designs/{design}`, `GET /designs/{design}/preview` (JPEG). At most 100 designs per business (`409 DESIGN_LIMIT_REACHED`).
- `POST /designs/{design}/export`: `{ format: png | jpg }`, returns the full-size picture.
- `content`: `headline` (70), `subline` (120), `body` (240), `price` (40), `cta` (40), `details` (6 lines of 60), `photos` (own public photo ids, up to the layout's number), `palette` (a key of `palettes`, or null for the template's colors), `accent` (`#RRGGBB`, goes over the palette), `mirrored`, `mono` (black and white photos), `show_logo`, `show_contact`, `show_qr`.
- `403 PREMIUM_REQUIRED` when saving, changing or exporting a premium template without the plan feature `promo.premium_templates`; `409 SUPPLIER_SUSPENDED`. Limits: `promo-renders` 40 a minute (previews and exports), `promo-images` 300 a minute.

`GET /promo/templates/{template}/sample` (`routes/web.php`, signed in): the 540 px library picture with placeholder content. Suppliers get it while the template is live or used by one of their designs; admins always.

Admin, `can:promo-templates.manage`, under `/admin/promo`:

- `GET /options`; `POST /preview` (unsaved settings, JPEG).
- `GET /templates?days=30|90|all` (with recorded `usage`), `POST /templates` (always a draft), `PATCH /templates/{template}`, `POST /templates/{template}/publish|unpublish|duplicate`.
- `POST|DELETE /templates/{template}/preview-image`, `GET|POST|DELETE /templates/{template}/artwork`: field `image`, JPG, PNG or WebP, 8 MB and 6000 px a side at most, stored again as JPEG on the private disk.
- `GET|POST /collections`, `PATCH|DELETE /collections/{collection}` (`409 COLLECTION_IN_USE` while it has templates).

Notification: `promo_premium_ready`, once a new plan (not a renewal) gives access to a premium template the supplier asked for in the last three months. `GET …/billing` lists `limits.premium_templates` and `limits.leads_matching` per plan. Tests: `PromoStudioApiTest`, `AdminPromoTemplatesApiTest`, `PromoTemplateSeedTest`, `PromoRedesignMigrationTest`.

### 5.21 Supplier team members — implemented (plan value round 2)

All under `/api/v1/supplier/businesses/{supplier}` (`auth:sanctum`, members only, others `404`). Owner-only unless noted.
- `GET /team` (owners and editors; editors do not see emails), `POST /team/invites` `{ email, role?: "editor" }` (10 per hour; `201` with the link once, never shown again), `DELETE /team/invites/{invite}`, `DELETE /team/members/{member}` (never an owner), `POST /team/leave` (any member but the last owner), `POST /team/transfer` `{ user, confirm_name }` (10 per hour, audited), `GET /team/activity` (20 per page; names the member who cancelled or kept the plan; the stored entries hold ids only, never names or emails).
- `GET /api/v1/supplier-invites/{token}` (public, 30 per minute): business name and masked email. `POST /api/v1/supplier-invites/{token}/accept` (signed in, Google account, verified email equal to the invite's): seat check under a row lock.
- Seats: `team.max_members`. `409 TEAM_FULL` mentions an upgrade only when payments are open and another plan is offered. Page `/supplier/invite/{token}`. Tests: `SupplierTeamApiTest`.

### 5.22 Best of the month — implemented (owner request 2026-12-24)

- Admin (`suppliers.moderate`): `GET /api/v1/admin/monthly-rankings/{YYYY-MM}` (live or frozen list with real counts), `POST …/items/{item}/exclude` (`reason`, 5–500), `DELETE …/items/{item}/exclude`, `POST …/publish` (`422 MONTH_NOT_ENDED`, `422 RANKING_EMPTY`), `POST …/unpublish` (`reason`, 5–500). Leaving out or restoring while published: `409 RANKING_PUBLISHED`. All audited.
- Notices to suppliers (BR-316): `ranking.best_of_month` at each publish, `ranking.photo_left_out` (with the reason), `ranking.photo_restored`, `ranking.taken_down` (every supplier on the list, with the reason) and `ranking.place_lost` (a corrected list without them).
- Public: page `/best-of/{YYYY-MM}` (published months only, else `404`), image `/best-of/{YYYY-MM}/image.png` (no session, 120 per minute, cached).
- Per category (O-10, BR-101): the admin payload and the page props add `categories: [{ slug, name, entries[] }]`, with the same entry shape as `entries`: the top 3 suppliers, one photo each, among the suppliers whose main category it is. Only categories with appreciated work from at least 3 suppliers are sent. Frozen at publishing; months published before O-10 have none. A photo left out counts in no list. A supplier on both lists gets one notice. Deleting a category that is on a published list: `409 TAXONOMY_IN_USE`.
- Ranking: appreciations created within the Asia/Manila month, top 10, at most 2 per supplier, ties to the earlier last appreciation then item id. Display only; never used for search or feed order. Tests: `MonthlyRankingApiTest`.

### 5.23 Supplier rankings — implemented (owner request 2026-12-24)

- Pages (Inertia props; 60 per minute): `/rankings` (lists; categories, towns and pairs with at least 5 rankable suppliers) and `/rankings/{top|rising|most-viewed|most-engaged}` with optional `?category={slug}&town={slug}` (unknown or inactive slug `404`; town = active city or municipality). Props: `title`, `rules[]`, `minimum`, `eligible`, `entries[]` (`rank`, `slug`, `name`, `category`, `town`, `logo_url`, `photos[]`); `entries` is empty when `eligible < 5`. Never view or appreciation counts.
- Share: `/rankings/{list}/share/{slug}` (Open Graph page, then on to the list; 60 per minute) and `/rankings/{list}/share/{slug}/image.png` (`?size=square`, `?download=1`; no session; 120 per minute). Both `404` unless the supplier holds a rank in that list and scope now.
- Supplier (members): `GET /api/v1/supplier/businesses/{supplier}/rankings` → `places[]` (`list`, `rank`, `title`, `url`, `share_url`, `image_url`, `square_image_url`), `lists[]` (`key`, `title`, `rules[]`), `open_inquiries`.
- Admin (`suppliers.moderate`): `GET /api/v1/admin/rankings` (`flags[]` of the last 60 days, `excluded[]`), `POST /api/v1/admin/rankings/exclusions` `{slug, reason}` (5–500 chars), `DELETE /api/v1/admin/rankings/exclusions/{supplier}` `{reason}`; `409 RANKING_UNCHANGED` when it is already so. The supplier is told, and reads the reason of an exclusion (§5.25). Audited as `ranking.supplier_excluded` / `ranking.supplier_restored`.
- Rules and fairness: `SupplierRankingService`. Lists cached 1 hour. Hourly `rankings:flag-spikes`. Tests: `SupplierRankingTest`.

Also: `GET /supplier/businesses/{supplier}/stats.csv` (members; plans with advanced analytics, else `403 PLAN_REQUIRED`): the last 365 days, one row per day (`date,profile_views,photo_views,messenger_opens,inquiries`).

### 5.24 Recognition perks — implemented (owner approved 2026-12-24)

- Public: `POST /api/v1/suppliers/{slug}/share-visits` `{ref: share-rank|share-bestof|share-profile|share-badge}` → `204` (`422` other ref, `404` not public; throttle `views`). Counted once per visitor, supplier and Manila day into `supplier_daily_stats.share_visits`; members, admins and bots skipped.
- `/rankings/{list}/share/{slug}?ref=share-…`: redirects to `/suppliers/{slug}?ref=…&list=…&category=…&town=…` (without `ref`, to the list as before). `og:url` keeps the ref. `/share/suppliers/{slug}?ref=…` and `/best-of/{month}?ref=share-bestof` pass it on.
- Page `/suppliers/{slug}` prop `more` (only with a share ref): `{heading, list_url, browse_url, entries[≤4]}` (entries as in rankings), else `null`.
- `/rankings/badge/{token}.svg` (no session, 120 per minute, `Cache-Control: public, max-age=3600`): token = base64url JSON `[list, slug, category|null, town|null]`; `404` unless the rank is held now.
- Supplier rankings answer adds `places[].period`, `places[].badge {image_url, link_url}`, `share_url` with `ref=share-rank`, and `share_visits_30d`.
- Promo studio `access.unlocked_by_ranking` (premium open by a rank held now, not the plan: top 3 of a list with at least 20 eligible suppliers, WP-4.7).
- Admin (`suppliers.moderate`): `GET /api/v1/admin/monthly-rankings/{YYYY-MM}/recap` → `best_of` (published months, else `null`), `leaders[]` (#1 of each list now), `caption`. Monthly ranking answer adds `share_url`. KPI report adds `discovery.share_visits`.
- Tests: `EngagementPerksTest`.

### 5.25 Decisions and review requests — implemented (O-05, BR-316, BR-317)

**Decision** = `{ id (ULID), type, about (badge, or photo caption, description or upload date; else null), photo_id, reason, decided_at, can_ask_review, review: null | { message, sent_at, answer, answered_at } }`. `type` is `business_rejected`, `business_unpublished` (also after a suspension is lifted, until the business is published), `business_suspended`, `photo_removed`, `badge_removed`, `rankings_excluded` or `account_suspended`. Which admin decided is never included. A decision leaves the list when it is undone, replaced by a newer one, or its photo is deleted. Verification decisions keep their own reason and resubmission (§5.7) and are not in this list.

| Method | Path | Access | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/supplier/businesses/{supplier}/decisions/{action}/review` | owner of the business, also while it is suspended; 10 per minute | `message` (10–2000) | `200 { data: Business }` | `403` editor, `404` not a member or another business's decision, `409 REVIEW_NOT_AVAILABLE` (already asked, no longer in force, about a deleted photo, or a rejection: fix and submit again), `422` |
| POST | `/account-reviews/{action}?expires=&signature=` | signed link from a refused sign-in, valid for 1 hour, no session; 10 per minute | `message` (10–2000) | `200 { data: Decision }` | `403` link changed or expired, `409 REVIEW_NOT_AVAILABLE`, `422` |
| GET | `/admin/review-requests?page=` | `suppliers.moderate`; account requests only with `users.manage` | — | `200` `data: [{ id, type, about, photo_id, reason, decided_at, decided_by, message, sent_at, supplier: { id, name } \| null, user: { id, name } \| null }]` + `meta`; 20 per page, longest waiting first | `403` |
| POST | `/admin/review-requests/{action}/refuse` | as above | `answer` (5–2000) | `204`; the decision stays, the members get `moderation.review_refused` | `409 REVIEW_NOT_WAITING` |

- To grant a request, an admin undoes the decision on its own page (reinstate, publish, restore). That also closes the request.
- `POST /auth/google` for a suspended account answers `403 ACCOUNT_SUSPENDED`. When Google confirms the same person, `details` is `{ decision: Decision, review_url }`.
- Decisions made before this feature have no row: their reasons were written for admins only and stay hidden. An admin can decide again to give a reason.
- Audit: `moderation.review_requested` (type only), `moderation.review_refused` (with the answer).
- Table `moderation_actions` (migration `2026_12_24_700000`). `account:purge-deleted` deletes the rows about the account and clears the user's name from requests they sent. Tests: `ModerationReviewApiTest`, `moderation-reviews.test.tsx`.

### 5.26 Event planner — implemented (WP-6.1, ADR-0008)

Private plans need a signed-in, active account. A plan somebody is not in answers `404`, also to admins. Every change answers with the whole `Plan`, so totals and dates on screen match what was saved. Shapes: `app/Http/Resources/EventPlans/EventPlanResource.php` and `resources/js/lib/event-plans.ts`.

**Roles.** Owner: everything. Administrator (WP-6.7): everything except publishing, deleting and other administrators. Editor: everything except people, publishing and deleting. Viewer: reads the plan without `budget.actual`, `budget.remaining`, `budget.is_overspent`, `actual_amount`, `payment_status`, `quote_notes`, the `notes` and `inquiry` of suppliers, timeline entries of kind `payment`, and the activity about spending, dates and inquiries.

| Method | Path | Who | Body or query | Success |
|---|---|---|---|---|
| GET | `/me/event-plans?page=` | signed in | — | summaries with `colors` and `cover` (the first photo in the plan that is public now, or null), 20 per page; `meta.max` is the most plans one person may own |
| POST | `/me/event-plans` | customer | `request_key` (UUID), `title`, `event_type`; optional `theme`, `description`, `event_date`, `event_time` (`HH:MM`), `is_date_confirmed`, `location` (town slug), `guest_count`, `budget_total` | `201`; the same key again `200` with the same plan |
| GET, PATCH, DELETE | `/me/event-plans/{plan}` | member; editor; owner | PATCH: the fields above, each optional | `200`; DELETE `204`, also takes the published version down |
| POST, PATCH, DELETE | `/me/event-plans/{plan}/{list}[/{item}]` | editor | `list` = `tasks`, `budget-items`, `milestones`, `inspirations`, `run-sheet`, `payments`; see below | `201`, `200` |
| PUT | `/me/event-plans/{plan}/{list}/order` | editor | `ids`: every item, in the new order | `200` |
| POST | `/me/event-plans/{plan}/suppliers` | editor | `supplier` (slug), `category`?, `replaces`? (a row of this plan) | `201` |
| PATCH, DELETE | `/me/event-plans/{plan}/suppliers/{row}` | editor | `status`, `notes` | `200` |
| GET | `/me/event-plans/{plan}/recommendations?category=&page=` | member | without a category: up to 3 for each of the first 4 open services | `data: [{ category, suggestions: [{ score, reasons, supplier }], more, sponsored: [{ label, supplier }] }]`, `open_categories` |
| POST | `/me/event-plans/{plan}/invites` | owner, administrator | `email`, `role` (`administrator` by the owner only, `editor`, `viewer`) | `201` plan and `invite_url`, shown once |
| PATCH, DELETE | `/me/event-plans/{plan}/members/{member}` | owner; administrator for editors and viewers | `role` | `200` |
| POST | `/me/event-plans/{plan}/leave` | member | — | `204` |
| GET, POST, DELETE | `/me/event-plans/{plan}/publication` | owner | POST: `visibility` (`unlisted`, `public`), `creator_name`, `include_budget`, `include_suppliers`, `include_inspiration`, `cover`? (photo id), `consent`, `preview_key` (from the preview) | publication state. Live at once; for a plan an admin took down, only `public` is accepted (`409 PLAN_HIDDEN`) and `review.status` is `pending` until an admin decides |
| POST | `/me/event-plans/{plan}/publication/preview` | owner | the same without `visibility` and `consent` | exactly what would be shared, and its `preview_key`; nothing is saved; `422` when a text holds contact details or a link |
| GET | `/event-plan-invites/{token}` | anyone with the link | — | plan title, owner name, role, masked email; 404 once the link is used, expired or cancelled |
| POST | `/event-plan-invites/{token}/accept` | the invited, verified email | — | `{ data: { plan } }` |

**Items.** Tasks: `title`, `category`, `supplier_category`, `notes`, `due_date`, `assignee` (user id of a person in the plan), `completed`. Budget items: `name`, `supplier_category`, `planned_amount`, `actual_amount`, `payment_status` (`unpaid`, `partial`, `paid`), `quote_notes`. Milestones: `title`, `kind` (`milestone`, `supplier_deadline`, `payment`, `follow_up`), `notes`, `due_date`, `is_confirmed`, `completed`. Inspirations: `photo` (id of a public photo, on create only), `title`, `group`, `notes`. Amounts have at most 2 decimals and come back as strings.

**Event organizer (WP-6.2 to WP-6.7, ADR-0009)**

| Method | Path | Who | Body or query | Success |
|---|---|---|---|---|
| GET | `/me/event-plans/{plan}/guests?q=&reply=&group=&page=` | editor | — | 50 per page, `groups` |
| POST, PATCH, DELETE | `/me/event-plans/{plan}/guests[/{guest}]` | editor | `name`, `group_name`, `seats` (1–50), `reply` (`not_invited`, `invited`, `attending`, `maybe`, `declined`), `dietary`, `table_name`, `notes`; PATCH also `attended` | the guest and the new `totals` |
| DELETE | `/me/event-plans/{plan}/guests` | editor | — | `totals`; the whole list is gone |
| POST | `/me/event-plans/{plan}/guests/import` | editor | `file`: CSV up to 1 MB, first line names the columns | `201` `{ added, skipped }` and `totals`; `422` names the wrong rows and adds nothing |
| POST | `/me/event-plans/{plan}/documents` | editor | `file` (up to 10 MB), `category` (`quotation`, `contract`, `receipt`, `venue`, `reference`, `other`), `name`?, `task`?, `budget_item`? | `201` the plan |
| GET | `/me/event-plans/{plan}/documents/{document}` | editor | — | the file as an attachment, `no-store`; audited |
| PATCH, DELETE | `/me/event-plans/{plan}/documents/{document}` | editor; DELETE: uploader, owner, administrator | the fields above without `file` | `200` the plan |
| GET | `/me/event-requests?plan=` | customer | — | the caller's own requests for that plan |
| GET, PUT, DELETE | `/admin/event-types/{type}/starter` | `taxonomy.manage` | `tasks` [{ `group`, `title`, `days_before`, `supplier_category` }] (60), `milestones` [{ `kind`, `title`, `days_before` }] (30), `budget` [{ `name`, `supplier_category` }] (40) | the lists with `is_default`, `updated_by`, `updated_at`; DELETE puts the standard lists back |

A plan also takes `venue_name`, `style`, `setting` (`indoor`, `outdoor`, `both`), `colors` (up to 6, `#rrggbb`) and `is_budget_flexible`; creating also `checklist` (`full`, `services`, `empty`) and `services` (category slugs). Tasks have a `priority` (`low`, `normal`, `high`), budget items a `quoted_amount`. Payments: `description`, `amount`, `paid_on`, `budget_item`, `notes`. Run sheet: `title`, `starts_at`, `ends_at`, `is_next_day`, `responsible`, `location`, `status` (`pending`, `in_progress`, `done`), `notes`. `POST /me/event-requests` takes `plan`; the proposal body of a supplier takes `exclusions`, `availability` (`available`, `needs_confirmation`) and `photos` (up to 6 ids of public photos).

Viewers do not get `payments`, `quoted_amount` or `documents`, and of the guests only the totals.

**Supplier status** is the planners' own note: `suggested`, `shortlisted`, `contacted`, `quoted`, `selected`, `rejected`, `unavailable`. `selected` is not a booking and nobody is told. An inquiry sent with `event_plan` (`POST /suppliers/{slug}/inquiries`) links it to the plan and moves the supplier to `contacted`; the supplier never sees which plan it came from.

**Published plans**

| Method | Path | Who | Body or query | Success |
|---|---|---|---|---|
| GET | `/event-plans` | public | `q`, `event_type`, `location`, `max_budget`, `min_guests`, `max_guests`, `sort` (`newest`, `most_copied`), `page` | public plans, 12 per page; two plans per creator come before the rest |
| GET | `/event-plans/{slug}` | public, unlisted with the link | — | the live snapshot |
| POST | `/event-plans/{slug}/views` | public | — | `204`; one view per visitor and day; not the creator, admins or crawlers |
| POST | `/event-plans/{slug}/copy` | customer | `request_key`, `title`, optional `event_date`, `event_time`, `location`, `guest_count`, `budget_total` | `201` the new plan; the same key again `200` |
| POST | `/reports` | public | `target_type: event_plan`, `target`: slug | `202` (§5.13) |

**Admin** (`reports.manage`, except where noted)

| Method | Path | Notes |
|---|---|---|
| GET | `/admin/event-plans?status=&page=` | `pending` (plans taken down whose new version waits, longest waiting first), `published` and `unlisted` (newest version first), `hidden`, `reported`, `rejected`; `counts` of pending and reported |
| GET | `/admin/event-plans/{template}` | the version to decide on, all versions, history from the audit log |
| POST | `/admin/event-plans/{template}/{approve, reject, hide, restore, suspend-publishing, allow-publishing}` | `reason` (5–500); `version` for approve and reject, so an admin can only decide on what they read |
| GET | `/admin/event-plan-analytics`, `/admin/event-plan-analytics.csv` | `analytics.platform`; the CSV also `data.export`. `from`, `to`, `event_type`, `location`, `category`, `publication`. A rate with nothing to divide by is `null`. The CSV has one row per plan without titles, names, notes or amounts |
| GET, PUT | `/admin/event-plan-weights` | `settings.manage`; six whole numbers that add up to 100 |

A report on a plan can be resolved with `hide_plan`. Admin endpoints never open the private plan behind a published one.

**Error codes**

| Status | Code | When |
|---|---|---|
| 403 | `INVITE_EMAIL_MISMATCH` | Signed in with another email than the invited one |
| 403 | `PUBLISHING_SUSPENDED` | An admin stopped this person from publishing |
| 409 | `ALREADY_MEMBER`, `OWNER_CANNOT_LEAVE`, `PLAN_MEMBERS_FULL` (10) | People |
| 409 | `PLAN_LIMIT_REACHED` (20 plans), `PLAN_LIST_FULL`, `PLAN_LIST_CHANGED` | Limits; an order sent for a list that changed meanwhile |
| 409 | `PLAN_STORAGE_FULL` | The documents of a plan would take more than 100 MB |
| 409 | `PLAN_DELETED`, `REQUEST_KEY_USED` | A `request_key` whose plan was deleted, or that copied another plan |
| 409 | `PLAN_CHANGED` | The plan or the choices changed after the preview |
| 409 | `PLAN_HIDDEN` | An admin took the plan down; it can come back only as public, after a review |
| 409 | `PLAN_VERSION_CHANGED` | The version an admin decided on is no longer waiting |
| 410 | `INVITE_UNAVAILABLE` | The invite was used, cancelled or has expired, or the person who made it may no longer invite |

- Audit: `event_plan.published`, `.unpublished`, `.copied`, `.approved`, `.rejected`, `.hidden`, `.restored`, `.publishing_suspended`, `.publishing_allowed`, `.member_invited`, `.member_joined`, `.member_role_changed`, `.member_removed`, `.member_left`, `.analytics_exported`, `platform_setting.planner_weights_updated`. Admin decisions keep the reason and the status before and after.
- Schedule: `event-plans:remind` every day at 08:00 Manila sends one in-app notice per person and plan for what is due within 3 days.
- Audit (WP-6.5, 6.7): `event_plan.document_uploaded`, `.document_downloaded`, `.document_deleted`, `.starter_changed`, `.starter_reset`.
- Tests: `EventPlanApiTest`, `EventPlanPublishingApiTest`, `EventPlanSecurityTest`, `EventPlanOrganizerApiTest`, `EventPlanGuestApiTest`, `EventPlanDocumentApiTest`, `EventPlanProposalApiTest`, `EventPlanStarterAdminApiTest`.

### 5.27 Full event packages — implemented (WP-8.2)

A package that covers a whole event, and the plan a customer runs with its organizer (BR-366 to BR-372). There is no new kind of package, message or plan.

| Method | Path | Access | Body / query | Success | Errors |
|---|---|---|---|---|---|
| GET | `/full-packages` | public | `event_type?`, `location?` (slugs), `max_price?`, `guests?`, `page?` | `200` list of 12 + `meta`: `id`, `name`, `event_type`, prices, `price_basis`, guest range, `inclusions`, `cover`, `supplier: { slug, name, logo_url, town }`, `team` (accepted credits of the album) | `422` |
| POST | `/me/inquiries/{inquiry}/plan` | the customer who sent it, 10 a minute | none | `200 { data: { plan } }` (plan ULID); again: the same plan | `403` the inquiry came from somebody else's plan, `404`, `409` below |

| Status | Code | When |
|---|---|---|
| 409 | `NOT_A_FULL_PACKAGE` | The inquiry is not about a full event package |
| 409 | `ORGANIZER_UNAVAILABLE` | The business is not public, or has no active owner account |
| 409 | `PLAN_HAS_ORGANIZER` | The plan already has another organizer |
| 409 | `PLAN_MEMBERS_FULL`, `PLAN_LIMIT_REACHED` | No room in the plan, or for another plan |

- `POST` / `PATCH /supplier/businesses/{supplier}/packages`: `full_event` (event type slug or null) and `album` (ULID of an album of the business, required with `full_event`). The answer has `full_event`, `album` and `missing`, a list of what the package needs to show in Full packages, and `waiting_for`, the number of asked suppliers who did not answer. While it is above 0 the package is left out of Full packages, the public profile and inquiries (BR-380). `max_price` counts a price per head for `guests` people.
- `GET /suppliers/{slug}`: each package has `id`, `full_event` (name or null) and `album` (ULID of a visible album, or null).
- `POST /suppliers/{slug}/inquiries`: optional `package` (ULID) next to `interest`; both must name the same active package.
- `GET /me/inquiries`: `full_package: { name, plan, can_start }` or null. The supplier's inquiries have `full_package: { name, plan }`; `plan` only while that member can open it.
- `GET /me/event-plans?clients=1`: only events the caller's business runs for clients, the next event first. `meta.clients` counts them. Each plan has `organizer_name` and `next_task`.
- Audit: `event_plan.organizer_added`. Tests: `FullPackagesApiTest`.

### 5.28 Support tickets and the visitors' help chat — implemented (WP-9.15, WP-9.18)

Accounts have tickets; a visitor has one help chat per browser. Both are rows of `support_threads` and share one admin inbox.

**The person's own tickets** (signed in; a ticket of someone else is `404`)

| Method | Path | Body / query | Success | Errors |
|---|---|---|---|---|
| GET | `/me/support-tickets` | `page?` | `200 { data: [Ticket], meta }`, latest message first | `401` |
| POST | `/me/support-tickets` | `category`, `subject` (3 to 150), `body` (max 2,000), `files[]?` (max 3) | `201 { data: Ticket }` | `422`, `429` (20 tickets an hour) |
| GET | `/me/support-tickets/{ticket}` | `before?` (message id) | `200 { data: Ticket + { messages, has_earlier } }`, the newest 50, or the 50 before `before`. Marks answers read | `404` |
| POST | `/me/support-tickets/{ticket}/messages` | `body`, `files[]?`, `reopen?` | `201 { data: SupportMessage }` | `404`, `409 SUPPORT_RESOLVED` (send `reopen`), `409 SUPPORT_CLOSED`, `422`, `429` (30 messages an hour) |
| GET | `/me/support-tickets/{ticket}/attachments/{attachment}` | — | the file, as a download | `404`, also for a file of an internal note |

**Visitors.** `GET /help` and `POST /help/messages` take no id: the browser is known by the encrypted cookie `help_chat` (random token, 7 days after the last message; only its hash is stored). `POST` takes `body` and, for the first message, `email`. Signed in, `GET` answers `started: false` and `POST` `409 SUPPORT_USE_TICKET`.

**Admins** (permission `support.manage`, else `403`)

| Method | Path | Body / query | Success | Errors |
|---|---|---|---|---|
| GET | `/admin/support` | `status?` (`needs_answer` default: new, open, waiting for an admin, or with an unread message; `unassigned`, `all` or one status), `category?`, `priority?`, `from?`, `to?` (created, Manila days), `q?` (number, subject, name, email), `sort?` (`number`, `subject`, `priority`, `status`, `created`, `updated`), `direction?`, `page?` | `200 { data: [AdminTicket], meta }`, 20 a page | `422` |
| GET | `/admin/support/stats` | — | `200 { data: { total, by_status, unassigned, average_first_response_seconds, average_resolution_seconds } }`; an average is null while there is nothing to count | — |
| GET | `/admin/support/{thread}` | `before?` | `200 { data: AdminTicket + person, messages with sender and is_internal_note, next_statuses, assignees, history }`. Marks questions read; a `new` ticket becomes `open` | `404` |
| PATCH | `/admin/support/{thread}` | one of `status` (with `seen`, the newest message on screen that is not a note), `priority`, `assigned_admin` (admin id or null) | `204` | `409 SUPPORT_STATUS`, `409 SUPPORT_NEW_MESSAGE`, `422` |
| POST | `/admin/support/{thread}/messages` | `body`, `files[]?` (not to a visitor), `status?` (`waiting_for_customer` default, `in_progress`) | `201 { data: message }` | `409` on a resolved or closed ticket, `422` |
| POST | `/admin/support/{thread}/notes` | `body`, `files[]?` | `201 { data: message }`; only admins ever get it | `422` |
| GET | `/admin/support/{thread}/attachments/{attachment}` | — | the file, as a download; audited | `404` |

- `Ticket`: `{ id, number, category, subject, status, unread, created_at, last_message_at }`. `SupportMessage`: `{ id, from: person|admin, body, created_at, attachments: [{ id, file_name, size_bytes }] }`. Neither names the admin, the priority or who has the ticket.
- Files: PDF, JPG, PNG, WebP, DOCX or XLSX, 10 MB each, checked by content, on the private disk under `support/{ticket}/`.
- Status moves: `new`, `open`, `in_progress`, `waiting_for_customer`, `waiting_for_admin` to each other or to `resolved`; `resolved` to `closed` or `open`; `closed` to `open`. No one sets `new` or `waiting_for_admin` by hand.
- Audited: `support.opened`, `support.status_changed`, `support.replied`, `support.note_added`, `support.priority_changed`, `support.assigned`, `support.file_downloaded`. The history on the ticket page reads these.
- Notices: `support.reply`, `support.update`, `support.status` to the person; `support.new`, `support.message`, `support.reopened`, `support.assigned` to the admin who has the ticket, else to every support admin. Without the text of the message. A visitor gets the answer by email (`SupportReplyMail`).
- Retention: `retention:purge` deletes tickets 12 months after the last message; `account:purge-deleted` deletes those of the account; both with files. Export key: `support_tickets`.
- Tests: `SupportTicketsApiTest`, `HelpChatApiTest`, `SupportTicketMigrationTest`, `EveryRouteOwnershipTest`, `support-tickets.test.tsx`, `support-tickets.pw.ts`.

### 5.29 Content Studio — implemented (WP-9.19)

Social media posts from recorded data. Permission `content-studio.manage`, else `403`. All paths under `/admin/content`. Nothing is posted to a social network from here.

| Method | Path | Body / query | Success | Errors |
|---|---|---|---|---|
| GET | `/overview` | — | `counts`, `last_generated_at`, `recent` (8), `attention` (ready or published posts with a business that withdrew), `businesses: { published, agreed }` | — |
| GET | `/options` | — | kinds of post with their filters and metrics, layouts, sizes, colors, type, caption styles, limits, places | — |
| GET | `/suppliers` | `type`, `q?`, `id?`, `period?`, `from?`, `to?` | up to 20 businesses that agreed, with public albums or services when the kind needs them | `422` |
| POST | `/data` | `type`, `filters` | `{ facts, methodology }`, nothing saved | `422`, `422 CONTENT_NOT_ENOUGH_DATA` |
| GET | `/posts` | `status?` (`all` default, without archived), `category?`, `type?`, `q?`, `from?`, `to?`, `sort?` (`created`, `updated`, `title`), `direction?`, `page?` | `{ data: [Post], meta }`, 20 a page | `422` |
| POST | `/posts` | `type`, `filters`, `template`, `ratio` | `201 { data: PostDetail }` | as `/data` |
| GET | `/posts/{post}` | — | `PostDetail` | `404` |
| PATCH | `/posts/{post}` | `version`, any of `title`, `template`, `ratio`, `design`, `caption`, `caption_style`, `hashtags` | `PostDetail`, status `draft` | `409 CONTENT_STATUS` when approved, `409 CONTENT_CHANGED` for an old version, `422` also for a claim |
| PUT | `/posts/{post}/data` | `version`, `filters` | new data; texts the admin changed stay | as above |
| GET | `/posts/{post}/photos` | `q?`, `page?` | public photos that fit the post, 24 a page | — |
| POST | `/posts/{post}/preview` | `ratio`, `design`, `template?`, `slide?` | JPEG 720 px wide, not saved | `422`, `429` (40 a minute) |
| POST | `/posts/{post}/caption` | `style`, `headline?`, `subtitle?` | `{ caption, hashtags }`, not saved | `422` |
| POST | `/posts/{post}/duplicate` | — | `201 PostDetail`, a draft | — |
| POST | `/posts/{post}/submit`, `/approve`, `/return`, `/reopen`, `/archive`, `/restore` | `version`, `note` (needed for `return` and `reopen`) | `PostDetail` | `409 CONTENT_STATUS`, `409 CONTENT_CHANGED`, `409 CONTENT_UNAVAILABLE`, `422` |
| POST | `/posts/{post}/schedule` | `version`, `scheduled_for` (`YYYY-MM-DDTHH:mm`, Manila, future) or null | `PostDetail` | as above |
| POST | `/posts/{post}/publish` | `version`, `published_at` (Manila, after the approval, not in the future), `url?` (facebook.com, fb.com, fb.watch) | `PostDetail` with a new line in `publications` | as above |
| GET | `/posts/{post}/thumbnail` | — | JPEG | — |
| GET | `/posts/{post}/images/{ratio}/{slide}` | `format?` (`png`, `jpg`) | the approved picture; with `format` as a download, audited | `404` before approval, `409 CONTENT_UNAVAILABLE`, `409 CONTENT_FILE_CHANGED` |
| GET | `/templates`, `/templates/{template}/sample` | — | templates; the sample is a JPEG with stand-in words | — |
| POST | `/templates/{template}/duplicate` | — | `201 { data: Template }` | — |
| PATCH, DELETE | `/templates/{template}` | `name`, `description`, `palette`, `typography`, `hidden_sections` | `Template`, `204` | `409 TEMPLATE_BUILT_IN` |

**The owner's agreement.** `GET /supplier/businesses/{supplier}/promo-consent` (members) gives `{ agreed, agreed_at, can_change, text }`. `PUT` with `agree` is for the owner only, else `403`. A suspended business can take it back but not give it: `409 SUPPLIER_SUSPENDED`.

- The browser sends choices, never names, places or figures. `facts` and `methodology` are read-only and stored per post.
- Approving draws every size of the layout as PNG on the private disk under `content-studio/{post}/{approval}/`, with a SHA-256 that is checked on download. File paths and database ids are never sent.
- Rankings need 5 businesses to compare, 3 with activity and a minimum total (`ContentRankings::MIN_TOTAL`). Inquiry totals below 10 are left out of statistics.
- Audited: `content.*`, `content_template.*`, `supplier.promo_consent_given`, `supplier.promo_consent_withdrawn`.
- Tests: `ContentStudioApiTest`, `ContentStudioMigrationTest`, `content-studio.test.tsx`, `content-studio.pw.ts`.

### 5.30 Supplier self-service and system status — implemented (WP-9.20)

| Method | Path | Input | Answer |
|---|---|---|---|
| PUT | `/supplier/businesses/{supplier}/paused` | `paused` (boolean) | Owner only. `200 { data: { status, paused } }`; `422` when it is not published, not paused by the owner, or something required is missing; `409` when suspended |
| GET | `/admin/system-status` | — | `admin.access`. `queue`, `scheduler` (`ok`, `late`, `never`), `failed_jobs`, `failed_tasks[]`, `refunds_asked` (null without `payments.manage`), `ranking_spikes`, `publication { automatic, published_by_system_7_days }` |
| POST | `/admin/system-status/retry-jobs` | — | `settings.manage`. The same answer |
| PUT | `/admin/publication-settings` | `automatic` (boolean) | `settings.manage`. The same answer |

Changed: `GET /suppliers` and `GET /portfolio` accept `date` (`YYYY-MM-DD`, BR-097). `GET /featured` accepts every filter of `GET /suppliers`. The supplier's own business and the admin publication record have `paused`. `POST /admin/suppliers/{supplier}/publish` accepts `seen { name, facebook_url }` and refuses with `422` when they changed. `POST …/submit` may answer with `status: published` when automatic publishing is on. An album that a package shows cannot be deleted (`422`), and the same photo cannot be added twice (`422`). Support files are limited to 100 MB per person (`422`).

### 5.31 Fixes from the pre-launch audit — implemented (WP-9.33)

| Method | Path | Input | Answer |
|---|---|---|---|
| POST | `/admin/packages/{package}/remove`, `/restore`; `/admin/services/{service}/remove`, `/restore` | `reason` | `suppliers.moderate`. Takes the item offline or gives it back. `409 OFFERING_UNCHANGED` when it is already so. Notices `offering.removed`, `offering.restored`; audited as `supplier.package.removed` and so on |
| POST | `/admin/suppliers/{supplier}/images/{logo\|cover}/remove` | `reason` | `suppliers.moderate`. Deletes the picture; `409 IMAGE_MISSING` without one. Notice `image.removed` |
| GET | `/admin/inquiries` | `show` (`spam`\|`all`), `q`, `page` | Inquiries without the sender, contact details or messages |

Changed: `GET /admin/suppliers` accepts `category`, `location` (home town), `plan` and `verification`, and returns `plans`. The admin supplier detail gives `id`, `removed` and `is_active` for each service and package. The supplier's own services and packages have `removed`; showing a removed one is refused. `POST /admin/users/{user}/suspend` accepts `unpublish_businesses` (needs `suppliers.moderate`). `GET /admin/kpis` adds `growth`: new accounts, the funnel of businesses created in the period, paid plans, trials, trial conversion and churn. The public profile has `cover_srcset`. More than 10 payments of one business in 24 hours answer `429 RATE_LIMITED`.

### 5.32 Supplier availability — implemented (WP-9.50, WP-9.51, replaces the dates of WP-9.20)

| Method | Path | Input | Answer |
|---|---|---|---|
| GET | `/supplier/businesses/{supplier}/availability` | — | Members only. `200 { data: { events_per_day, dates: [{ date, status, private_notes, bookings, from_bookings }] } }`, from today on. `from_bookings` is the freest status the bookings allow |
| PUT | `/supplier/businesses/{supplier}/availability` | `dates[]` (1 to 731, today to 730 days ahead), `status` (`available`, `limited`, `unavailable`, or `null` to clear), `private_notes?` (≤ 255), `keep_unavailable?` (boolean: dates marked unavailable are left alone) | `200` as above. A date never gets freer than `from_bookings`; suspended business `409`. Without `private_notes` existing notes stay. Throttle 60/min. Audited as `supplier.availability_changed`, without the notes |
| POST | `/supplier/businesses/{supplier}/availability/bookings` | `date`, `change` (`1` or `-1`), `private_notes?` | One booking more or less; the status follows, except that a stricter one set by hand stays. `200` as above; `409` `DATE_FULL`, `NO_BOOKINGS`, `EVENTS_PER_DAY_NOT_SET` or suspended. Throttle 60/min. Audited as `supplier.bookings_changed` |
| PUT | `/supplier/businesses/{supplier}/availability/events-per-day` | `events_per_day` (1 to 100, or `null` to stop counting) | `200` as above; dates with bookings get a new status, and with `null` every date keeps its status. Audited as `supplier.events_per_day_changed` |
| GET | `/suppliers/{slug}/calendar?month=` | `month` (`YYYY-MM`) | Public. `200 { data: [{ date, status }] }`: only dates the supplier marked, from today on. `404` when not public |
| GET | `/suppliers/{slug}/availability?date=` | `date` | Public. `200 { data: { date, status } }`; `not_set` means the supplier said nothing. `404` when not public |

`GET /suppliers`, `/portfolio`, `/featured` and `/search/alternatives` accept `date` (today or later in Philippine time, else `422`) and, with it, `availability`: none hides only unavailable suppliers; `available` and `limited` keep that status only; `all` hides nobody. With a `date`, each supplier has `availability` (`available`, `limited`, `not_set`, `unavailable`), and the order "relevance" puts them in that order first. Private notes, `bookings` and `events_per_day` are never public. Suppliers also have `min_package_price_basis`: what the lowest package price is for.

## 6. Planned endpoint catalogue — **PLANNED, NOT IMPLEMENTED, SUBJECT TO CHANGE**

All paths are relative to `/api/v1`. Each work package must confirm the final shape, add feature tests (auth, authorisation, validation, leakage) and update this table's status before merge.

**Legend.** Auth: `public` = no login; `guest+` = no login required, signed-in users allowed; `user` = any verified signed-in account; `customer`; `supplier-member` = member of the supplier in the path through `supplier_users` (owner, or staff where allowed); `supplier-owner`; `admin`; `super_admin`. Route keys: `{slug}` = public slug; every other `{…}` = ULID. Supplier-scoped routes use `{supplier}` = supplier ULID, because one account may belong to several businesses (blueprint §3.1) [R].

### 6.1 Public — discovery and content (Phase 1 unless noted)

| Method | Path | Purpose | Auth | Module | Phase |
|---|---|---|---|---|---|
| GET | `/home` | Homepage payload: categories with published-supplier counts, recently published suppliers (no fabricated stats) [R] | public | M01 | 1 |
| GET | `/categories` | Active categories — **implemented, §5.6** | public | M03 | 1 |
| GET | `/categories/{slug}` | Category detail + SEO fields; 404 when no published suppliers (no empty category pages, blueprint §19)  — **implemented, §5.6 (SEO fields TBD)** | public | M03 | 1 |
| GET | `/event-types` | Event types (Wedding, Birthday, …) — **implemented, §5.6** | public | M02 | 1 |
| GET | `/locations` | Locations (`?parent=`, `?type=province\|city\|municipality`), only active ones (Kabankalan first, then Negros-wide per §1.3)  — **implemented, §5.6** | public | M04 | 1 |
| GET | `/locations/{slug}` | Location detail + SEO fields — **implemented, §5.6 (SEO fields TBD)** | public | M04 | 1 |
| GET | `/suppliers` | Search/filter — implemented in section 5.10 (`q, category, location, event, max_price, verified, sort, page, per_page`) | public | M02 | 1 |
| GET | `/suppliers/{slug}` | Published profile — **implemented, section 5.10**; the web pages `/suppliers/{slug}` and `/share/suppliers/{slug}` redirect an old slug (301), the API does not | public | M05 | 1 |
| GET | `/suppliers/{slug}/portfolio` | Visible portfolio items with variant URLs (`thumb`, `card`, `large`) and allowed external video links | public | M06 | 1 |
| POST | `/suppliers/{slug}/inquiries` | Direct guest inquiry, versioned consent, active `inquiries` throttle, spam review and derived Messenger handoff — **implemented, §5.12** | guest | M07 | 1 |
| POST | `/suppliers/{slug}/events` | Record profile view / contact-click events for analytics (hashed IP, bot filtering) [R] | public | M25 | 1 (capture) / 3 (reporting) |
| POST | `/reports` | Report a supplier or portfolio item — **implemented, §5.13**; reviews (Phase 5) later | guest+ (throttled) | M33 | 2 |
| POST | `/contact-messages` | Site contact form (M14 Contact page) [R] | public (throttled) | M14 | 1 |
| GET | `/sitemap.xml`, `/robots.txt` (site root, not `/api/v1`) | Addresses of the public pages for search engines, and whether they may read them (`SEARCH_ENGINES_ALLOWED`) — **implemented (WP-9.5)**; replaces the planned `/seo/sitemap-entries` | public | M31 | 1 |
| GET | `/plans` | Public plan comparison (prices from DB) | public | M26 | 4 |
| GET | `/featured` | Labeled featured slots for `?category=&location=`; never merged into organic results | public | M28 | 4 |
| GET | `/suppliers/{slug}/reviews` | Published reviews and supplier responses | public | M30 | 5 |
| GET | `/guides`, `/guides/{slug}` | Event planning guides | public | M31 | 5 |

About, Terms and Privacy pages (M14) are static SPA content in Phase 1; no API is planned for them [R]. PWA improvements (M32) need no API beyond existing endpoints.

### 6.2 Authentication and account (`/auth`, `/me`)

The register, login, logout, password-reset, verification and `GET /me` rows are **implemented** (WP-1.2, §5.5). The rest remain planned.

| Method | Path | Purpose | Auth | Module | Phase |
|---|---|---|---|---|---|
| POST | `/auth/register` | Register; body `account_type: supplier` (Phase 1) or `customer` (Phase 2). Never accepts `admin`/`super_admin` | public (throttle `register`) | M08 / M15 | 1 / 2 |
| POST | `/login` (Fortify, site root) | Session login; regenerates session id | public (throttle `login`) | M08 | 1 |
| POST | `/logout` (Fortify, site root) | Invalidate session, regenerate CSRF token | user | M08 | 1 |
| POST | `/forgot-password` (Fortify, site root) | Send reset link (same response whether or not the email exists) | public (throttle `password-reset`) | M08 | 1 |
| POST | `/reset-password` (Fortify, site root) | Reset with token | public | M08 | 1 |
| POST | `/auth/email/verification-notification` | Resend verification email | user (throttle) | M08 | 1 |
| GET | `/auth/email/verify/{user}/{hash}` | Signed verification link (`{user}` = user ULID) | signed URL | M08 | 1 |
| GET | `/me` | Current user: name, email, verified flag, roles, supplier memberships (`supplier` ULID + `role`) — **implemented, §5.5** | user | M08 | 1 |
| PATCH | `/me` | Update name, contact preferences | user | M15 | 1 |
| PUT | `/me/password` | Change password (requires current password); other sessions logged out | user | M15 | 1 |
| GET | `/me/data-export` | Data-subject access/export (JSON) [R] | user | M15 | 1 |
| DELETE | `/me` | Request account deletion (password confirmation; 30-day retention per blueprint §14.2) | user | M15 | 1 |

### 6.3 Customer (`/me/...`, Phase 2+)

| Method | Path | Purpose | Auth | Module | Phase |
|---|---|---|---|---|---|
| GET | `/me/favorites` | **Implemented (WP-2.2).** Saved suppliers, newest first: `{ data: [{ slug, saved_at, available: true, supplier: PublicSupplier } \| { slug, saved_at, available: false }] }`. A supplier that is no longer public, or was deleted, shows no details (US-M16-01; deleted ones listed since WP-2.9) | any signed-in user | M16 | 2 |
| PUT / DELETE | `/me/appreciations/{item}` | **Implemented (WP-2.3).** Appreciate / take back a portfolio photo by its ULID (idempotent, `204`, throttle `appreciations` 60/min per user). PUT: `404` unless the photo is publicly visible, `422 OWN_BUSINESS` for a member of its supplier. Counts are display only and never change ranking | any signed-in user | — | 2 |
| PUT / DELETE | `/me/favorites/{slug}` | **Implemented (WP-2.2).** Save / unsave (idempotent, `204`, throttle `favorites` 60/min per user). Save: `404` unless publicly eligible, `422 OWN_BUSINESS` for a member of that supplier. Unsave works for unavailable and deleted suppliers too. Two saves at once never fail on the unique key (WP-2.9) | any signed-in user | M16 | 2 |
| GET / POST | `/me/event-requests` | **Implemented (WP-2.5) as list / submit, see §5.16; drafts not built.** List / create draft (event type, date, location, guests, budget, services[], notes) | customer | M17 | 2 |
| GET / PATCH / DELETE | `/me/event-requests/{eventRequest}` | Read / edit / delete **draft** only | customer (owner) | M17 | 2 |
| POST | `/me/event-requests/{eventRequest}/submit` | Submit with consent (`consent: true`, wording version); queues matching in Phase 3 | customer (owner, throttle `event-requests`) | M17 / M21 | 2 |
| POST | `/me/event-requests/{eventRequest}/cancel` | Cancel | customer (owner) | M17 | 2 |
| POST | `/me/event-requests/{eventRequest}/close` | Mark done | customer (owner) | M17 | 2 |
| GET | `/me/inquiries` | Inquiries sent while signed in — **implemented (WP-2.6), see §5 account table** | any signed-in user (only customer-linked rows exist) | M18 | 2 |
| GET | `/me/inquiries/{inquiry}` | Inquiry detail | customer (party) | M18 | 2 |
| GET / POST | `/me/inquiries/{inquiry}/messages` | Read / send short text message (no attachments) — **implemented (WP-2.6), §5.12a** | customer (party, throttle `inquiry-messages`) | M18 | 2 |
| POST | `/me/inquiries/{inquiry}/outcome` | Self-report outcome (`booked`, `not_booked`, …) for analytics | customer (party) | M18 | 2 |
| GET | `/me/event-requests/{eventRequest}/proposals` | Side-by-side comparison per category | customer (owner) | M24 | 3 |
| GET | `/me/proposals/{proposal}` | Proposal detail (marks `viewed`) | customer (recipient) | M23 | 3 |
| POST | `/me/proposals/{proposal}/accept` | Accept: records intent, reveals contact per consent — **not** a booking/payment. **Built in WP-3.4, §5.16d** (plus `POST /me/event-requests/{ulid}/share-contact`) | customer (recipient) | M23 | 3 |
| POST | `/me/proposals/{proposal}/decline` | Decline | customer (recipient) | M23 | 3 |
| POST | `/me/reviews` | Create review when eligible [TBD OD-14] | customer | M30 | 5 |
| PATCH / DELETE | `/me/reviews/{review}` | Edit / delete own review | customer (author) | M30 | 5 |

### 6.4 Notifications (all signed-in roles)

| Method | Path | Purpose | Auth | Module | Phase |
|---|---|---|---|---|---|
| GET | `/me/notifications` | In-app notifications — **implemented (WP-2.7), see §5.17** (no `?unread` filter; use `unread-count`) | user | M19 | 2 |
| POST | `/me/notifications/{notification}/read` | Mark read — **implemented (WP-2.7)** | user (recipient) | M19 | 2 |
| POST | `/me/notifications/read-all` | Mark all read — **implemented (WP-2.7)** | user | M19 | 2 |
| GET / PUT | `/me/notification-preferences` | Email/in-app preferences per type | user | M19 | 2 |

Phase 1 supplier "new inquiry" notifications are email + in-app writes only; the reading endpoints above arrive with M19 in Phase 2 [R].

### 6.5 Supplier (`/supplier/...`)

| Method | Path | Purpose | Auth | Module | Phase |
|---|---|---|---|---|---|
| GET | `/supplier/businesses` | Businesses the user belongs to, with membership role — **implemented, §5.7** | supplier | M09 | 1 |
| POST | `/supplier/businesses` | Create business profile (`status = draft`); caller becomes `owner` — **implemented, §5.7** | supplier (verified email) | M09 | 1 |
| GET / PATCH | `/supplier/businesses/{supplier}` | Read / edit profile (name, slug, tagline, description, base location, contact channels) — **implemented, §5.7** | supplier-member | M09 | 1 |
| DELETE | `/supplier/businesses/{supplier}` | Soft-delete business — **implemented, §5.7** | supplier-owner | M09 | 1 |
| PUT | `/supplier/businesses/{supplier}/categories` | Replace categories (≥ 1 active) — **implemented, §5.7** | supplier-member | M09 | 1 |
| PUT | `/supplier/businesses/{supplier}/service-areas` | Replace service areas (limit `service_areas.max` from Phase 4) — **implemented, §5.7** | supplier-member | M09 | 1 |
| POST | `/supplier/businesses/{supplier}/logo`, `/cover` | Upload logo / cover image (multipart, throttle `uploads`) — **implemented** | supplier-member | M09 | 1 |
| GET / POST | `/supplier/businesses/{supplier}/services` | List / create services — **implemented, §5.8** | supplier-member | M10 | 1 |
| PATCH / DELETE | `/supplier/businesses/{supplier}/services/{service}` | Edit / soft-delete service — **implemented, §5.8** | supplier-member | M10 | 1 |
| GET / POST | `/supplier/businesses/{supplier}/packages` | List / create packages — **implemented, §5.8** | supplier-member | M10 | 1 |
| PATCH / DELETE | `/supplier/businesses/{supplier}/packages/{package}` | Edit / soft-delete package — **implemented, §5.8** | supplier-member | M10 | 1 |
| GET | `/supplier/businesses/{supplier}/portfolio` | All non-deleted items, including hidden and processing items, ordered by `sort_order` | supplier-member — **implemented, §5.9** | M11 | 1 |
| POST | `/supplier/businesses/{supplier}/portfolio` | Upload one JPEG/PNG/WebP image (multipart; ≤50 MB and ≤100 MP; original deleted after compression; rights attestation; Free limit checked under supplier row lock; `201` pending processing) — **implemented, §5.9** | supplier-member, throttle `uploads` | M11 | 1 |
| PATCH | `/supplier/businesses/{supplier}/portfolio/{item}` | Caption, alt text, visibility (`visible` / `hidden`) — **implemented, §5.9** | supplier-member | M11 | 1 |
| DELETE | `/supplier/businesses/{supplier}/portfolio/{item}` | Soft-delete item and remove its private original and generated variants after commit — **implemented, §5.9** | supplier-member | M11 | 1 |
| PATCH | `/supplier/businesses/{supplier}/portfolio/reorder` | Complete ordered array of item ULIDs — **implemented, §5.9** | supplier-member | M11 | 1 |
| POST | `/supplier/businesses/{supplier}/portfolio/videos` | Add a YouTube/Vimeo/Facebook link as a portfolio item (allowlist; counts toward the cap; list, edit and delete use the portfolio item routes) — **implemented, §5.9 (WP-2.10)** | supplier-member, throttle `uploads` | M11 | 2 |
| GET / POST | `/supplier/businesses/{supplier}/albums` | List / create event albums — **implemented, §5.9 (WP-2.10)** | supplier-member | M11 | 2 |
| PATCH / DELETE | `/supplier/businesses/{supplier}/albums/{album}` | Edit (incl. cover) / soft-delete album — **implemented, §5.9 (WP-2.10)** | supplier-member | M11 | 2 |
| PATCH | `/supplier/businesses/{supplier}/albums/reorder` | Complete ordered array of album ULIDs — **implemented, §5.9 (WP-2.10)** | supplier-member | M11 | 2 |
| PUT | `/supplier/businesses/{supplier}/event-types` | Replace events served — **implemented, §5.7** [R] | supplier-member | M09 | 1 |
| GET / PUT | `/supplier/businesses/{supplier}/availability` | Availability per date: **implemented, section 5.32** | supplier-member | M09 / M21 | 1 |
| GET | `/supplier/businesses/{supplier}/verification` | Latest verification status, evidence metadata and admin feedback — **implemented** | supplier-member | M12 | 1 |
| POST | `/supplier/businesses/{supplier}/verification` | Submit up to 10 business-evidence items (PDF/JPEG/PNG/WebP upload or HTTPS link; no government ID; private storage; upload throttle) — **implemented** | supplier-owner | M12 | 1 |
| POST | `/supplier/businesses/{supplier}/submit-for-review` | Submit a complete draft/rejected business for publication review (`draft` / `rejected` → `pending_review`); independent of verification. `422` on `facebook_url` when the business has no Facebook link that converts to Messenger. `422` on `photos` without a processed logo and cover (WP-9.31; before: 3 photos of work). `PATCH` profile returns `422` when a `pending_review`/`published` business clears `facebook_url` — **implemented** | supplier-owner | M12 | 1 |
| GET | `/supplier/businesses/{supplier}/inquiries` | Inquiry inbox (`?status=`) | supplier-member | M07 / M18 | 1 |
| GET | `/supplier/businesses/{supplier}/inquiries/{inquiry}` | Inquiry detail incl. contact the customer chose to send (marks `viewed`) | supplier-member | M07 / M18 | 1 |
| PATCH | `/supplier/businesses/{supplier}/inquiries/{inquiry}` | Status (`responded`, `closed`) + outcome | supplier-member | M18 | 1 |
| GET / POST | `/supplier/businesses/{supplier}/inquiries/{inquiry}/messages` | Inquiry messages — **implemented (WP-2.6), §5.12a** | supplier-member (throttle) | M18 | 2 |
| GET | `/supplier/businesses/{supplier}/dashboard` | Overview counters (new inquiries, leads, profile completeness) | supplier-member | M20 | 2 |
| GET / POST / DELETE | `/supplier/businesses/{supplier}/members[/{member}]` | Staff accounts [TBD OD-10] | supplier-owner | M09 | 2+ |
| GET | `/supplier/businesses/{supplier}/leads` | Lead inbox (lead distributions, `?status=`) | supplier-member | M22 | 3 |
| GET | `/supplier/businesses/{supplier}/leads/{leadDistribution}` | Lead detail — limited fields before response (blueprint §8.5) | supplier-member | M22 | 3 |
| POST | `/supplier/businesses/{supplier}/leads/{leadDistribution}/decline` | Decline (always free) | supplier-member | M22 | 3 |
| GET / POST | `/supplier/businesses/{supplier}/proposals` | List / create draft proposal (for a lead distribution or inquiry) with `items[]`. **WP-3.3 built lead-scoped routes instead, §5.16c**; an all-proposals list and inquiry proposals are still open | supplier-member (throttle `proposals`) | M23 | 3 |
| GET / PATCH / DELETE | `/supplier/businesses/{supplier}/proposals/{proposal}` | Read / edit / delete **draft** | supplier-member | M23 | 3 |
| POST | `/supplier/businesses/{supplier}/proposals/{proposal}/send`, `/withdraw` | Send / withdraw | supplier-member | M23 | 3 |
| GET | `/supplier/businesses/{supplier}/analytics` | Views, contact clicks, inquiries, response rate (`?period=`; detail by plan `analytics.level`) | supplier-member | M25 | 3 |
| GET | `/supplier/businesses/{supplier}/entitlements` | Resolved plan limits/features (EntitlementService) — **implemented, §5.7** | supplier-member | M26 | 1 (Free defaults) / 4 |
| GET | `/supplier/businesses/{supplier}/subscription` | Current subscription, status, period end | supplier-member | M27 | 4 |
| POST | `/supplier/businesses/{supplier}/subscription/upgrade`, `/cancel` | Request upgrade / cancel at period end (`Idempotency-Key`) | supplier-owner | M27 | 4 |
| GET / POST | `/supplier/businesses/{supplier}/payments` | Payment history / submit manual payment reference (GCash/bank, OD-06) | supplier-owner | M27 | 4 |
| GET | `/supplier/businesses/{supplier}/featured-placements` | Own featured placements | supplier-member | M28 | 4 |
| GET | `/supplier/businesses/{supplier}/lead-credits` | Balance and transactions | supplier-owner | M29 | 4 (if validated) |
| POST | `/supplier/businesses/{supplier}/leads/{leadDistribution}/unlock` | Explicit paid action shown with cost; `Idempotency-Key` required; unique (supplier, distribution, type) | supplier-owner | M29 | 4 (if validated) |
| POST | `/supplier/businesses/{supplier}/reviews/{review}/response` | Public response to a review | supplier-owner | M30 | 5 |

### 6.6 Admin (`/admin/...`)

All admin endpoints require `admin` (or `super_admin`), verified email. Every write is audited (actor, action, target, reason, before/after summary, request id).

| Method | Path | Purpose | Auth | Module | Phase |
|---|---|---|---|---|---|
| GET | `/admin/suppliers` | Publication queue and supplier status filter (without `status`: every status, drafts too); `q` (≤100) searches the name; `pending_review` is oldest first. Each supplier has `missing_for_visibility` (`an active category`, `an active service area`, `a Facebook link`): what a published business lacks to be shown — **implemented** | `suppliers.moderate` | M12 | 1 |
| GET | `/admin/suppliers/{supplier}` | Supplier profile detail; access audited. `portfolio[]` items carry `id` (ULID) and `thumb_url` (thumb, else card variant) for every photo, hidden ones included (WP-2.3a), plus `publicly_visible` and `curated` (WP-2.4). `shared_contacts: [{ id, name, status, same: ["name", "Facebook link", "phone"], same_owner }]` lists up to 10 other businesses with the same or a similar name, the same Page or the same public phone, most matches first (BR-031). Since WP-9.55 `packages[]` carry `price_basis`, for example `per event`, or null. Since WP-7.1 also `logo_url`, `cover_url`, `service_areas`, `portfolio[].video_url` and `members: [{ id, name, email, role, account_status }]` — **implemented** | `suppliers.moderate` | M12 | 1 |
| POST | `/admin/suppliers/{supplier}/publish`, `/unpublish`, `/suspend`, `/reinstate`, `/reject` | Publication lifecycle decisions; reasons required for reject/unpublish/suspend/reinstate; `/reinstate` with `publish: true` (and `seen`, as for `/publish`) also publishes, with the same checks (WP-9.56) — **implemented** | `suppliers.moderate` | M12 | 1 |
| POST / DELETE | `/admin/portfolio/{item}/curate` | Pick / unpick a photo (ULID) for "Best of foreventsPh". Idempotent, `200 { data: { id, curated, curated_at } }`; a change is audited as `portfolio.curated` / `portfolio.uncurated` (ids only). POST returns `422 PHOTO_NOT_PUBLIC` unless the photo is publicly visible. Never sold, never ranking (WP-2.4) — **implemented** | `suppliers.moderate` | — | 2 |
| GET | `/admin/supplier-messages/suppliers?q=` | Find a business by name (messages, Give a plan, Featured): `q` 2–100 chars, name contains `q`; `200 { data: [{ id (ULID), slug, name }] }`, max 10, by name (WP-2.7a) — **implemented** | `suppliers.moderate` | M19 | 2 |
| GET | `/admin/supplier-messages/count?audience=&supplier=` | Recipient count before sending: `200 { data: { recipients } }`. `audience` one of `all`, `verification_pending`, `verified`, `draft`, `supplier`; `supplier` (ULID) required with `supplier`; optional `category` (active category slug) and `location` (active location slug; matches service areas, a province includes its towns) narrow a group (WP-2.7a) — **implemented** | `suppliers.moderate` | M19 | 2 |
| POST | `/admin/supplier-messages` | Email a notice: `{ audience, supplier?, category?, location?, subject (≤150), body (≤5000, plain text) }` → `202 { data: { recipients } }`; one queued mail per active member user, deduplicated; `422` on `audience` when nobody matches; `429` after 10 sent messages an hour per admin. Audited as `suppliers.messaged` (audience, subject, count only). Mail driver is `log` until OD-16 (WP-2.7a) — **implemented** | `suppliers.moderate` | M19 | 2 |
| GET | `/admin/verifications` | Verification queue (`?status=&q=`; `q` ≤100 searches the name; `pending` is oldest first) — **implemented** | `suppliers.verify` | M12 | 1 |
| GET | `/admin/verifications/{verification}` | Evidence metadata, decision history and `shared_contacts` (as in `/admin/suppliers/{supplier}`); access audited — **implemented** | `suppliers.verify` | M12 | 1 |
| GET | `/admin/verifications/{verification}/evidence/{evidence}/download` | Protected private evidence download; access audited — **implemented** | `suppliers.verify` | M12 | 1 |
| DELETE | `/admin/verifications/{verification}/evidence/{evidence}` | Remove inappropriate evidence with a reason; deletes private file; `{evidence}` is a public ULID — **implemented** | `suppliers.verify` | M12 | 1 |
| POST | `/admin/verifications/{verification}/approve`, `/request-info`, `/reject`, `/revoke` | Verification decision; written reason required except optional approval note — **implemented** | `suppliers.verify` | M12 | 1 |
| GET / POST | `/admin/categories` | List / create category — **implemented, §5.6** | admin | M13 | 1 |
| PATCH / DELETE | `/admin/categories/{category}` | Edit / deactivate (no hard delete when in use) — **implemented, §5.6** | admin | M13 | 1 |
| GET / POST / PATCH / DELETE | `/admin/event-types[/{eventType}]` | Event type CRUD — **implemented, §5.6** | admin | M13 | 1 |
| GET / POST / PATCH / DELETE | `/admin/locations[/{location}]` | Location CRUD and activation — **implemented as list + activation only (§5.6)** (Negros only, §1.3) | admin | M13 | 1 |
| POST | `/admin/portfolio/{item}/remove`, `/restore` | Takedown / restore with a reason (5 to 2000 characters); audited, the supplier is told, the files leave or return to the public disk. `409` when nothing would change or the photo is still processing. — **implemented** (reports have their own list, §5.13) | `suppliers.moderate` | M33 | 1 |
| GET | `/admin/reports` | Content reports — **implemented, §5.13** | admin | M33 | 2 |
| POST | `/admin/reports/{report}/dismiss`, `/action` | Resolve with a note — **implemented, §5.13** (replaces the planned `/resolve`) | admin | M33 | 2 |
| GET / POST | `/admin/review-requests`, `/admin/review-requests/{action}/refuse` | Requests to look at a decision again — **implemented, §5.25** | `suppliers.moderate` | M33 | 2 |
| GET | `/admin/inquiries` | Inquiry oversight (audited) | admin | M18 | 1 |
| POST | `/admin/inquiries/{inquiry}/mark-spam` | Spam flag | admin | M18 | 1 |
| GET | `/admin/users`, `/admin/users/{user}` | User list (`q`, `role`, `status`, `page`) / detail (audited) — **implemented, §5.18** | `users.manage` | M33 | 1 |
| POST | `/admin/users/{user}/suspend`, `/reinstate` | Account suspension with reason — **implemented, §5.18** | `users.manage` | M33 | 1 |
| GET / POST | `/admin/privacy-requests` | Data-subject requests (access, correction, deletion) log [R] | admin | M33 | 1 |
| POST | `/admin/privacy-requests/{privacyRequest}/complete` | Close request with evidence | admin | M33 | 1 |
| GET | `/admin/audit-logs` | Filterable audit log viewer (`action`, `actor` (≤100), `from`, `to` (`YYYY-MM-DD`, Manila days, both included); page-paginated; `subject` is the name of the record or its business, `null` for customer inquiries, requests and removed evidence) — **implemented** | `audit-logs.view` | M33 | 1 |
| GET / POST / PATCH / DELETE | `/admin/admins[/{user}]` | Create / disable admin accounts (never through public signup) | super_admin | M33 | 1 |
| GET / PATCH | `/admin/settings` | Platform settings (e.g. `lead_max_suppliers_per_category`) | super_admin | M33 | 1–4 |
| GET | `/admin/event-requests` | Monitor requests, incl. unmatched ones | admin | M17 | 2 |
| POST | `/admin/event-requests/{eventRequest}/reject-spam` | `rejected_spam` | admin | M17 | 2 |
| GET | `/admin/event-requests/{eventRequest}/matches` | `lead_matches` with score and reason (audit). **Not built as a separate endpoint:** since WP-3.2 the detail's `matches` carries them (§5.16a) | admin | M21 | 3 |
| POST | `/admin/event-requests/{eventRequest}/rematch` | Re-run matching (idempotent per request+supplier) | admin | M21 | 3 |
| POST | `/admin/lead-distributions/{leadDistribution}/invalidate` | Mark lead invalid/duplicate (auto-refund credits in Phase 4) | admin | M21 / M29 | 3 |
| GET | `/admin/analytics` | Platform KPIs (blueprint §20) | admin | M25 | 3 |
| GET / POST / PATCH | `/admin/plans[/{plan}]` | Plan CRUD (prices as decimal strings) | super_admin | M26 | 4 |
| GET / POST / PATCH | `/admin/features[/{feature}]` | Feature catalogue | super_admin | M26 | 4 |
| PUT | `/admin/plans/{plan}/limits` | Plan × feature values | super_admin | M26 | 4 |
| GET | `/admin/subscriptions` | Subscriptions list | admin | M27 | 4 |
| POST | `/admin/subscriptions/{subscription}/adjust` | Extension / comp plan with reason | super_admin | M27 | 4 |
| GET | `/admin/payments` | Payment records | admin | M27 | 4 |
| POST | `/admin/payments/{payment}/confirm`, `/reject`, `/refund` | Manual confirmation / refund with reason (`Idempotency-Key`) | admin; `/refund` super_admin | M27 | 4 |
| GET / POST / PATCH / DELETE | `/admin/featured-placements[/{placement}]` | Labeled featured slots (OD-07) | admin | M28 | 4 |
| POST | `/admin/suppliers/{supplier}/lead-credits/adjust` | Manual credit adjustment with reason | admin | M29 | 4 (if validated) |
| GET / POST | `/admin/reviews`, `/admin/reviews/{review}/hide`, `/restore` | Review moderation | admin | M30 | 5 |
| GET / POST / PATCH / DELETE | `/admin/guides[/{guide}]` | Planning guide CMS | admin | M31 | 5 |
| GET | `/admin/exports/{type}` | Data exports (audited) | admin | M33 | 3–4 |

### 6.7 Integrations

| Method | Path | Purpose | Auth | Phase |
|---|---|---|---|---|
| POST | `/webhooks/payments/{provider}` | Payment gateway callbacks (gateway [TBD OD-06]); signature verified, CSRF/stateful-exempt, idempotent by provider event id | provider signature | 4 |

### 6.8 Module coverage check

| Module | Section | Module | Section |
|---|---|---|---|
| M01 Homepage | 6.1 | M18 Inquiry management & messages | 6.3, 6.5, 6.6 |
| M02 Directory & search | 6.1 | M19 Notifications | 6.4 |
| M03 Category pages | 6.1 | M20 Supplier dashboard | 6.5 |
| M04 Location pages | 6.1 | M21 Matching & distribution | 6.3 (submit), 6.6 |
| M05 Supplier profile | 6.1 | M22 Lead inbox | 6.5 |
| M06 Portfolio gallery | 6.1 | M23 Proposals | 6.3, 6.5 |
| M07 Direct inquiry | 6.1, 6.5 | M24 Proposal comparison | 6.3 |
| M08 Supplier registration & auth | 6.2 | M25 Analytics | 6.1, 6.5, 6.6 |
| M09 Business profile, categories, areas | 6.5 | M26 Plans/features/limits | 6.1, 6.5, 6.6 |
| M10 Services & packages | 6.5 | M27 Subscriptions & payments | 6.5, 6.6, 6.7 |
| M11 Portfolio management | 6.5 | M28 Featured placements | 6.1, 6.5, 6.6 |
| M12 Verification & publication | 6.5, 6.6 | M29 Lead credits | 6.5, 6.6 |
| M13 Taxonomy admin | 6.6 | M30 Reviews | 6.1, 6.3, 6.5, 6.6 |
| M14 About/Contact/Terms/Privacy | 6.1 (static + contact form) | M31 SEO pages & guides | 6.1, 6.6 |
| M15 Customer account | 6.2 | M32 PWA | no API (uses existing endpoints) |
| M16 Favorites | 6.3 | M33 Audit logs, reports, settings | 6.1, 6.2, 6.6 |
| M17 Event requests | 6.3, 6.6 | | |

---

## 7. Versioning, breaking changes and contract synchronisation

### 7.1 Versioning policy [C]/[R]

- The version is in the URL prefix: `/api/v1`. A breaking change requires `/api/v2` [R]; `v1` stays available until the SPA has fully migrated and an announced removal date passes.
- **Non-breaking (allowed in v1):** adding endpoints, adding optional request fields, adding response fields, adding enum values **only** where clients are documented to tolerate unknown values, adding error `details` keys.
- **Breaking (needs v2 or a coordinated release):** removing/renaming fields or endpoints, changing types or formats (e.g. money string → number), making optional input required, changing status/error codes, changing pagination shape, changing auth requirements.
- Because the SPA and API are owned by the same team and deployed together in the MVP, a breaking change inside v1 is acceptable **only** before public launch and only with a coordinated frontend+API release noted in `CHANGELOG.md` and an ADR when architectural.

### 7.2 Keeping frontend and backend in sync

1. **This document is the contract.** Every endpoint change updates its row here in the same work package (the comment in `routes/api.php` already requires this).
2. **Server:** Form Requests define input rules; API Resources define output. No model is returned directly.
3. **Client:** each feature has a Zod schema that mirrors the API Resource (`resources/js/lib/<domain>/*.ts`; example: `healthSchema` in `resources/js/lib/system/health.ts` mirrors `HealthController`). Responses are parsed with Zod; a parse failure is surfaced as a contract error, never silently ignored. Client-side Zod validation of forms is UX only; the server stays authoritative [C].
4. **Contract tests [R]:**
   - API: feature tests assert exact JSON structure (`assertJsonStructure` / `assertExactJsonStructure` where available) and absence of private fields (NFR-07 leakage tests).
   - Frontend: Vitest tests feed recorded/fixture API responses through the Zod schemas and the UI (mocked HTTP).
   - Optional later: shared JSON fixtures generated from API tests and consumed by frontend tests, or an OpenAPI description generated from routes/resources [TBD].
5. **Error contract:** the frontend `ApiError` mirrors the envelope in §4; adding a new `code` is non-breaking only if the client has a generic fallback (it does: `HTTP_ERROR`).

---

## 8. Open items and known gaps

| Item | Detail | Owner decision / action |
|---|---|---|
| Production domains | Base URLs, cookie domain, CORS origins | OD-01 |
| Guest inquiries & contact verification | Whether guests can inquire and how their contact is verified | OD-03 |
| SEO rendering of public routes | Prerender vs SSR; the sitemap is done (WP-9.5) | OD-08 |
| Payment gateway | Webhook shape, idempotency | OD-06 |
| Staff accounts | `members` endpoints | OD-10 |
| Review eligibility | `/me/reviews` rules | OD-14 |
| Lead caps | Distribution limits | OD-15 |
| `HttpResponseException` | Fixed: `ApiErrorRenderer` returns `$e->getResponse()` unchanged (tested in `ErrorRendererApiTest`) | — |
