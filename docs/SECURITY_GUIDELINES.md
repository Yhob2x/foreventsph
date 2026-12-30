# foreventsPh — Security and data privacy

| | |
|---|---|
| Document | FEPH-SEC-001 |
| Version | 0.1.0 |
| Date | 2026-12-19 |
| Governed by | `MASTER_BLUEPRINT.md` §13 (auth, security, audit), §14 (Data Privacy Act), §15 (storage), §16–§17 (infrastructure, backups) |
| Related | `API_DOCUMENTATION.md`, `USER_ROLES_PERMISSIONS.md` |

> **Status — read first.** Section 1 lists the controls that **are implemented** in the Phase 0 foundation, verified by reading the code and the feature tests in `foreventsph-api/tests/Feature/Api`. Everything else is **planned** and tagged with its phase. Tags: **[C]** confirmed, **[R]** recommended, **[TBD]** open (blueprint §21 `OD-xx`). No real personal data may be collected until the privacy notice, terms and DPO contact are in place (OD-11).

---

## 1. Implemented in Phase 0

| Control | Where | Evidence |
|---|---|---|
| CORS: no cross-origin access by default (pages and API share one origin, ADR-0007); only origins listed in `CORS_ALLOWED_ORIGINS`; no wildcard or patterns; credentials enabled; explicit allowed headers; only `X-Request-Id` exposed | `config/cors.php` | `CorsApiTest` (2 tests) |
| Sanctum stateful SPA authentication middleware (session + CSRF for requests from `SANCTUM_STATEFUL_DOMAINS`) | `bootstrap/app.php` `statefulApi()`, `config/sanctum.php` | Configuration (no auth endpoints yet) |
| Session cookie defaults: `HttpOnly` (`SESSION_HTTP_ONLY` default true), `SameSite=lax`, `Secure` via `SESSION_SECURE_COOKIE` (false locally; must be true in production) | `config/session.php`, `.env.example` | Configuration |
| JSON error envelope for all API errors; fixed user-safe messages; internal exception messages returned **only** when `APP_DEBUG=true`; no stack traces | `app/Support/ApiErrorRenderer.php` | `ConventionsApiTest` (404, 405 envelopes), `ErrorRendererApiTest` (400, 429, hidden 500) |
| Request correlation ids: client value accepted only if `^[A-Za-z0-9-]{8,64}$` (prevents header/log injection), otherwise UUID; added to log context, response header and error body | `app/Http/Middleware/AssignRequestId.php` | `ConventionsApiTest` (echo valid id; replace `<script>` id) |
| Default `api` rate limiter: 300 requests/min per user id (`API_RATE_LIMIT_PER_MINUTE`), else per IP (`API_GUEST_RATE_LIMIT_PER_MINUTE`), on all `/api/v1` routes | `AppServiceProvider`, `routes/api.php` | Configuration |
| `Model::shouldBeStrict()` outside production (lazy-loading, silently discarded and missing attributes raise errors) | `AppServiceProvider` | Configuration |
| Password hashing via `hashed` cast (bcrypt, `BCRYPT_ROUNDS=12`); `password`/`remember_token` hidden from serialization | `app/Models/User.php`, `.env.example` | Default model |
| Health endpoint never leaks DB details: returns only `ok`/`unavailable`; logs the exception **class**, not its message | `HealthController` | `HealthApiTest` asserts no `SQLSTATE`, username or password in the 503 body |
| Secrets only in `.env` (git-ignored); `.env.example` contains placeholders and blank secrets with a "NEVER commit .env" banner; frontend `.env.example` warns that every `VITE_` value is public | both `.env.example` files | Files |
| No tokens in browser storage; Axios uses cookies + `X-XSRF-TOKEN` | `foreventsph-frontend/src/lib/api.ts` | Code comment and implementation |
| Root URL returns JSON service identity only; no Blade UI | `routes/web.php` | `ConventionsApiTest` |

**Implemented after Phase 0:** supplier authentication, login throttling, email verification, password reset, roles/Policies, supplier profile and portfolio uploads, private verification evidence, admin verification/publication queues, audit logs and evidence-retention scheduler. **Still planned:** security headers/CSP, backups, monitoring, dependency-audit CI and full production hardening.

---

## 2. Threat model (summary)

| Asset | Threats | Primary controls |
|---|---|---|
| Customer contact details and event details | Scraping, leakage via API, over-sharing with suppliers, insider access | Private by default, consent-gated reveal (§8.5), API Resources per stage, leakage tests, audited admin reads |
| Supplier accounts and businesses | Credential stuffing, account takeover, IDOR on another business | Login throttling, strong hashing, email verification, session regeneration, `supplier_users` policies, ULIDs |
| Admin accounts | Phishing, takeover → mass data access | Sign-in limits per email and per IP address, short idle timeout, super_admin-only creation, audit logs, a second sign-in step for super admins (owner decision 2026-12-25). Plain admins sign in with a password only (owner decision 2026-12-22) |
| Portfolio media | Malicious uploads, stolen images, EXIF location leaks, storage abuse | MIME sniffing, re-encoding to WebP, EXIF/GPS stripping, server paths, private originals, plan limits under lock, takedown workflow |
| Trust signals (verified badge, rankings) | Fraudulent suppliers, paid manipulation | Verification of real activity (no government ID), badge never sold, labeled featured slots separate from organic ranking |
| Payments / credits (Phase 4) | Double charges, forged callbacks | Idempotency keys, unique constraints, row locks, webhook signatures |
| Platform availability | Abuse, spam floods, DoS of expensive endpoints | Named rate limiters, bounded pagination, queues for heavy work |

---

## 3. Controls

### 3.1 Authentication [C]/[R]

- **Sanctum SPA cookies** (blueprint §12–§13). Session cookie `HttpOnly`, `Secure` in staging/production, `SameSite=Lax`; SPA and API on the same registrable domain; `SESSION_DOMAIN` = shared parent domain in production [TBD OD-01].
- **Session regeneration** on login and privilege changes (`$request->session()->regenerate()`); invalidate and regenerate CSRF token on logout. Logout other sessions on password change (`Auth::logoutOtherDevices` or session table purge) [R].
- **Password hashing:** bcrypt (Laravel default, cost 12) or Argon2id [R]. Passwords: minimum 8 characters with `Password::defaults()` and an uncompromised-password check (`->uncompromised()`, HIBP k-anonymity) [R] — the HIBP call is an external service and needs owner approval before enabling. **Implemented:** 12–72 characters (2026-12-25; only admins have a password); `->uncompromised()` is wired to `AUTH_CHECK_BREACHED_PASSWORDS`, default `false` (KI-009).
- **Password reset** with single-use, expiring tokens; identical response whether or not an email exists [C].
- **Email verification** required before a supplier can create a business or a customer can submit event requests [C].
- **Login throttling:** 5 attempts per minute per email + IP [C]; plus a looser per-IP limiter to slow credential stuffing [R]. **Implemented (2026-12-25):** also 10 wrong passwords per 15 minutes for one account from all addresses together. Without the limit, the password can be guessed from many addresses. A browser that admin signed in from in the last 90 days, or used to reset the password, has its own count of 10, so others cannot keep the admin out of it (`KnownAdminDevice`, WP-9.4). On a new device during such an attack, the admin resets the password by email.
- **Admin sign-in:** a password; use a long, unique one per admin. **Super admins also enter a code** from an authenticator app (Fortify two-factor, WP-9.6, owner decision 2026-12-25). Without it set up, every admin page and endpoint is closed to them except the setup itself (`EnsureUserIsActive`). The code step counts for 5 minutes after the password, a code works once, and 10 wrong codes in 15 minutes stop that account (a browser used before has its own count). Turning the step on or off ends the account's other sessions. Eight recovery codes, each valid once, are shown at setup only. With the phone and the codes both lost, the operator runs `php artisan app:reset-admin-two-factor <email>` on the server, after making sure who is asking. A password reset does not turn the step off. The keys are encrypted with `APP_KEY`: after a change of that key without `APP_PREVIOUS_KEYS`, run the reset command. **Implemented (2026-12-25):** the session ends after 30 minutes without a request (`EnsureUserIsActive`), and there is no "remember me" for admins. Admins created only by a super-admin.
- **Suspension:** suspended accounts fail every authenticated request.

### 3.2 CORS — implemented, with an observed behaviour

- Allowed origins are explicit (`CORS_ALLOWED_ORIGINS`), credentials are enabled, and `*` is never used (it would be invalid with credentials anyway).
- **Observed behaviour (documented in `CorsApiTest`):** when exactly **one** origin is allowed, Laravel's CORS middleware returns `Access-Control-Allow-Origin: <configured origin>` for every request, including a preflight from a foreign origin such as `https://attacker.example`. This is safe: the browser compares the header with the requesting origin, finds a mismatch and blocks the response. The test therefore asserts that the attacker origin is **never echoed** and `*` is **never** returned, rather than asserting the header is absent. With two or more allowed origins, the middleware only echoes a matching origin.
- CORS is not an authorisation control: server-side Policies and CSRF still apply to every request, and non-browser clients ignore CORS entirely.

### 3.3 Authorisation [C]

- Laravel Policies for every model and Gates for admin capabilities (full plan in `USER_ROLES_PERMISSIONS.md` §4). Ownership always resolved through `supplier_users`.
- **No frontend-only checks**: hidden UI is not security (blueprint §3.2).
- **IDOR prevention:** ULIDs in URLs (non-enumerable, blueprint §11.1) **plus** policy checks on every route-model binding; scoped bindings (`->scopeBindings()`) so `/supplier/businesses/{supplier}/packages/{package}` only resolves packages of that supplier; `denyAsNotFound()` for private records. ULIDs are not secrets; policies are the control.
- Role/membership columns are never mass-assignable.

### 3.4 Input validation [C]

- Every write endpoint uses a Form Request: explicit types, lengths, enums (PHP backed enums), `exists` rules scoped to allowed records (e.g. only active categories), date bounds, numeric ranges for money (`decimal:0,2`, min/max).
- Only validated data (`$request->validated()`) reaches models; no `$request->all()` into `create()`/`update()`.
- Phone numbers normalized to E.164 (+63) [R]; emails normalized lowercase.
- Unknown filter/sort values rejected with `422`; `per_page` capped at 50.

### 3.5 SQL injection [C]

Eloquent and the query builder with parameter binding only. Raw expressions (e.g. `MATCH … AGAINST` for FULLTEXT search, blueprint §7.3) must use bindings (`whereRaw('MATCH(name, tagline, description) AGAINST (? IN NATURAL LANGUAGE MODE)', [$q])`). Sort columns come from an allowlist, never from user input directly. `LIKE` input escapes `%` and `_`.

### 3.6 XSS [C]/[R]

- React escapes text by default. **Never** use `dangerouslySetInnerHTML` for user-generated content (supplier descriptions, captions, messages, reviews).
- Supplier text is plain text in the MVP; line breaks rendered with CSS (`white-space: pre-line`). If rich text is ever added, sanitize server-side with an allowlist sanitizer (e.g. HTML Purifier) and client-side (DOMPurify) [R].
- URLs supplied by suppliers (website, social, video links) validated as `https` and against an allowlist for video hosts; rendered with `rel="noopener noreferrer nofollow ugc"`. Reject `javascript:` and `data:` URLs.
- JSON-LD for SEO built from escaped values (`JSON.stringify` and escape `</`).
- Content-Security-Policy on every page (§3.15).

### 3.7 CSRF [C]

Sanctum stateful requests require the `X-XSRF-TOKEN` header matching the encrypted `XSRF-TOKEN` cookie; failure returns `419 CSRF_TOKEN_MISMATCH`. `SameSite=Lax` adds defence in depth. Only payment webhooks (Phase 4) are exempt, and they are authenticated by provider signatures instead.

### 3.8 Rate limiting [R]

"IP" below means the whole IPv4 address, or the /64 block of an IPv6 address (`VisitorAddress`, 2026-12-25). Implemented: `api` (300/min per user or IP), `login` (5/min per email+IP, 20/min per IP, 10 wrong passwords per 15 min per email, counted apart for each known admin browser), `register` (5/hour per IP), `password-reset` (3/15 min per email+IP and 20/15 min per IP), `verification-resend` (6/hour per user) and `uploads` (10/min per authenticated user, IP fallback). Keys are SHA-256 hashed. Other named limiters in `API_DOCUMENTATION.md` §3.2 remain planned. Use the Redis/database cache store in production so limits survive restarts and apply across PHP-FPM workers. The limits on inquiries and customer messages are also counted from the stored rows inside a locked transaction, so parallel requests cannot pass them (2026-12-24). Since 2026-12-30 (ADR-0011) signed-in customers are counted per account under a lock on their account, and guests per IP and per contact. Known limit: a guest inquiry locks only the supplier, so parallel guest inquiries from one IP to different suppliers can still pass the hourly limits together. Inquiries additionally pass a spam heuristic (honeypot field, minimum fill time, link count, duplicate detection) [R].

### 3.9 Secure uploads (blueprint §15) [C]/[R] — Phase 1

1. Accept only JPEG, PNG and WebP. Laravel validates the image content and MIME (`image`, `mimes` and `mimetypes` rules); never trust the client filename or `Content-Type`.
2. Maximum file size is 10 MB; maximum width and height are each 8,000 px and total pixels are capped at 24 megapixels to limit decompression/memory abuse. Also enforce Nginx `client_max_body_size` and PHP `upload_max_filesize` / `post_max_size`.
3. Store the original **privately** on the `local` disk under `suppliers/{supplier_ulid}/portfolio/{asset_ulid}/original.<ext>`. The path and extension are generated from server-side identifiers and MIME detection; the original path is never returned to the SPA or public API.
4. A queued `ProcessPortfolioImage` job runs after commit. GD decodes, auto-orients JPEGs (reads the TIFF EXIF orientation tag without requiring the optional PHP EXIF extension), then re-encodes WebP variants `thumb` 400w, `card` 800w and `large` 1600w. Re-encoding removes EXIF/GPS and other source metadata. Job status is tracked (`pending`, `processing`, `ready`, `failed`).
5. Only generated variants are public on the `public` disk. Storage disks must not execute code: Nginx serves storage paths as static files with `X-Content-Type-Options: nosniff`, PHP execution disabled under storage/upload directories, and object storage objects served with explicit `Content-Type: image/webp`.
6. **Plan limits** are checked inside a DB transaction with a supplier row lock (`lockForUpdate()`). Count all non-deleted items, including hidden items, so hiding does not bypass `portfolio.max_photos`.
7. Uploads are rate-limited by the named `uploads` limiter (10/min per authenticated user, IP fallback). Supplier authorization uses `SupplierPolicy` / `Gate` on the parent business, and item IDs are resolved through that supplier relationship; non-members and cross-business IDs receive 404.
8. Supplier attestation is required at upload: the supplier confirms image rights and relevant attendee consent. The action is audited with field names only; no binary, image caption or private original path is copied into audit changes.
9. Video uploads are prohibited [C]; external video links are a separate future feature and must be allowlisted (YouTube, Vimeo, Facebook) [R].
10. Verification evidence files are stored privately outside the public portfolio pipeline. Admin downloads use an authenticated, permission-checked endpoint; access and removal are audited. A scheduled job purges evidence 90 days after a decision unless disputed.

### 3.10 Session protection

`HttpOnly`, `Secure`, `SameSite=Lax` cookies; `SESSION_LIFETIME` 120 minutes (30 minutes for admins, `EnsureUserIsActive`); database or Redis session driver in staging/production (`.env.example` notes this); `SESSION_ENCRYPT=true` recommended in production when sessions hold anything beyond ids [R]; session id regenerated on login; all sessions revoked on suspension. Google sign-ins are remembered for 30 days (`config/auth.php`). Signing out on one device ends the sign-in on all of them (`EnsureUserIsActive`, 2026-12-25). A password reset also ends every open session of that admin: Sanctum refuses the API calls, `EnsureUserIsActive` the pages.

### 3.11 Secrets management

- Secrets live only in `.env` on each machine/server (file mode 600, owned by the deploy user), never in git, never in the frontend bundle.
- Separate `APP_KEY`, DB credentials, storage keys and mail credentials per environment (blueprint §16).
- `VITE_*` variables are public by definition — only URLs and display names.
- Rotate credentials after staff changes or suspected exposure; `APP_KEY` rotation uses `APP_PREVIOUS_KEYS` to keep existing encrypted cookies/data readable.
- Creating or changing credentials requires explicit owner approval.

### 3.12 Audit logs (blueprint §13) [C]/[R] — from Phase 1

`audit_logs` columns: `id`, `actor_user_id` (nullable for system), `actor_role`, `action` (e.g. `supplier.verification.approved`), `auditable_type`, `auditable_id`, `reason`, `changes` (redacted before/after summary — never passwords, tokens or full contact details), `ip_hash` (keyed hash, not raw IP), `user_agent`, `request_id`, `created_at`.

Events logged: all admin actions; verification decisions; supplier publish/unpublish/suspend/reject/reinstate; portfolio moderation; taxonomy changes; admin reads of private customer data (inquiries, event requests); role and membership changes; admin creation/disable; plan, price and limit changes; subscription adjustments; payment confirmations/refunds; credit adjustments; data exports; data-subject request handling; platform-setting changes; login of admin accounts and 2FA changes. Audit logs are append-only for the application (no update/delete endpoints) and retained per §4.1.

### 3.13 Backups and encryption

- Nightly `mysqldump --single-transaction` → compressed → **encrypted** (e.g. `age`/GPG) → off-site storage; 14 daily + 8 weekly copies; object-storage versioning for media; restore drill before launch and quarterly (blueprint §17; RPO ≤ 24 h, RTO ≤ 8 h).
- TLS everywhere (Let's Encrypt); disk encryption at the VPS provider if available [TBD OD-09]; backups encrypted at rest; backup keys stored separately from the backups.
- Field-level encryption (Laravel `encrypted` cast) for especially sensitive fields such as 2FA secrets [R].

### 3.14 Error logging and redaction

- Production: `APP_DEBUG=false`, `LOG_LEVEL=warning` or `info`; logs include `request_id` (implemented).
- Never log passwords, tokens, session ids, full request bodies of auth/inquiry endpoints, or full contact details. Add a log processor that masks keys like `password`, `token`, `email`, `mobile`, `phone` [R].
- Raw IPs in logs ≤ 30 days (blueprint §14.2); log rotation via `daily` channel or logrotate.
- Error monitoring tool [TBD OD-12]; must be configured to scrub PII before sending (external service → owner approval).

### 3.15 Security headers — implemented (`SecurityHeaders`)

The app sends these on every answer; the web server must not add its own copies.

- `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `X-Frame-Options: SAMEORIGIN`, and `Strict-Transport-Security: max-age=31536000` over HTTPS.
- `Permissions-Policy`: no camera, microphone, location, payment or USB (2026-12-25).
- `Content-Security-Policy` (2026-12-25): pages load code only from this site and Google's sign-in script. Photos may also come from the configured `public` disk, and frames from Google sign-in, YouTube, Vimeo and Facebook. **A new outside source must be added in `SecurityHeaders`, or the browser blocks it.** Every browser test fails when a page breaks the policy.
- The policy is off while Vite serves the pages (`composer dev`), so check a new source with `npm run build` or the browser tests.
- `style-src` allows inline styles, because React, Radix and Google's button use them.

No third-party scripts or analytics without owner approval. Fonts are self-hosted.

### 3.16 Dependency auditing

`composer audit` and `npm audit --audit-level=high` in CI on every push (implemented 2026-12-25) and monthly during maintenance (blueprint §17); Dependabot/Renovate when GitHub is approved (OD-17); lock files committed; review new dependencies (maintenance, licence, permissions) before adding.

### 3.17 Production hardening checklist

- `APP_ENV=production`, `APP_DEBUG=false`, unique `APP_KEY`, `APP_URL` = HTTPS.
- `SESSION_SECURE_COOKIE=true`, `SESSION_DOMAIN=.<domain>`, `SESSION_DRIVER=database|redis`, `SANCTUM_STATEFUL_DOMAINS` and `CORS_ALLOWED_ORIGINS` = production SPA origin only.
- `php artisan config:cache route:cache event:cache`; `storage/` and `bootstrap/cache` writable by PHP-FPM only; web root = `public/`.
- MySQL bound to `127.0.0.1`; dedicated DB user with least privileges (no `SUPER`, no `FILE`; `audit_logs` add and read only, through `database/production/app-user-grants.sql`); strong password.
- Firewall: 22 restricted (keys only, no root login, non-root deploy user), 80/443 open, everything else closed (blueprint §16).
- PHP: `expose_php=Off`, `display_errors=Off`, disabled dangerous functions where practical; Nginx `server_tokens off`.
- Queue worker and scheduler under systemd/Supervisor with the deploy user.
- Uptime and error monitoring [TBD OD-12]; backups verified by restore drill.
- Remove/disable any debug tooling (Telescope, Pail) in production.

---

## 4. Philippine Data Privacy Act of 2012 (RA 10173)

> This section is an engineering procedure, not legal advice. Legal review of the privacy notice, terms, retention periods and any NPC registration obligations is required before real users (OD-11).

### 4.1 Personal-data inventory and retention (blueprint §14.2) [R]

| Data | Purpose | Retention (proposed; legal review TBD) | Storage / access |
|---|---|---|---|
| Customer name, email, mobile | Account, inquiries, notifications | Account lifetime + 30 days after deletion request | MySQL; customer, admins (audited); suppliers only per consent |
| Event details | Matching, proposals | 12 months after event date, then anonymized | MySQL; customer, matched suppliers (limited, §8.5), admins |
| Supplier owner contact | Account, verification, billing | Account lifetime; billing records per BIR requirements | MySQL; supplier owner, admins |
| Verification evidence (business-activity proof) | Verification | Deleted 90 days after decision unless disputed; manual removal available for inappropriate evidence | Private disk; suppliers see submission metadata/links and feedback; only authorized admins can download files |
| IP addresses (raw) | Security, rate limiting | ≤ 30 days in logs; analytics store hashed/truncated values only | Logs, cache |
| Analytics events | Aggregate supplier stats | Raw events 90 days, then rollups only | MySQL |

Scheduled jobs (Laravel scheduler) enforce deletion/anonymization; each run is logged with counts [R]. Backups age out on their own rotation (§3.13), so deleted data disappears from backups within the backup retention window, which the privacy notice states.

### 4.2 Consent capture [C]

- Explicit, unticked checkbox on inquiries and event requests; submissions without it are rejected.
- Stored per record: `consented_at` (UTC) and `consent_version` (identifier of the exact wording shown; wording history kept in the repo or a `consent_texts` table) [C].
- Wording states what is shared, with whom (the addressed supplier, or up to N matched suppliers per category) and that revealed contact details cannot be recalled from a supplier.
- Marketing communications require a separate opt-in [R].

### 4.3 Data-subject rights workflow [R]

| Right | Self-service (planned) | Manual path |
|---|---|---|
| Be informed | Privacy notice linked in footer and at every collection point | — |
| Access / data portability | `GET /me/data-export` (JSON) | Privacy contact → admin export (audited) |
| Correction | `PATCH /me` and supplier profile editing | Privacy contact |
| Erasure / blocking | `DELETE /me` (30-day grace, then deletion/anonymization) | Privacy contact |
| Object / withdraw consent | Notification preferences; withdraw consent on open event requests | Privacy contact |

Procedure: log every request in `privacy_requests` (requester, type, received_at, verified_at, due_at, completed_at, handled_by); verify identity through the signed-in account or the registered email; respond within a defined deadline (proposed 15 working days, legal review TBD); record the outcome in the audit log.

### 4.4 Breach notification procedure (NPC: 72 hours) [R]

1. **Detect and contain** (immediately): isolate affected systems, revoke/rotate credentials, preserve logs and evidence (request ids help reconstruct access).
2. **Assess** (within 24 hours): what data, how many data subjects, whether sensitive personal information or data enabling identity fraud is involved, and the likelihood of serious harm. Record the assessment.
3. **Notify the National Privacy Commission within 72 hours** of knowledge of a reportable breach, per NPC rules (NPC Circular 16-03 on personal data breach management, or its current successor — confirm in legal review). Include nature of the breach, data involved, measures taken and contact person.
4. **Notify affected data subjects** within the same period when required, with what happened, what data, risks, steps taken and what they can do.
5. **Document** every incident (including non-reportable ones) in an incident register; produce a post-incident review with corrective actions.
6. **Responsibilities:** Data Protection Officer / privacy contact [TBD OD-11] leads notification; technical lead leads containment; owner approves external communications.

### 4.5 Other privacy rules

- Customer contact details and event details are **never public** [C].
- Supplier verification uses evidence that a business is real and actively operating. Suppliers may upload files or provide business-evidence links; an administrator manually reviews and decides. **Do not request or require PhilSys, passport, driver's license or other government-ID data** (OD-02 approved 2026-12-19). If an identity document is submitted unintentionally, do not use it as verification evidence; reject/remove it and follow the incident/data-handling procedure.
- Privacy notice and terms published before collecting any real personal data [R].
- Data Protection Officer / privacy contact must be designated [TBD OD-11]; whether NPC registration is required depends on the organisation's size and data volumes — confirm in legal review.
- Data stays within approved processors; any external processor (email OD-16, storage OD-09, monitoring OD-12, payments OD-06) needs owner approval and a data-processing agreement where applicable.
- Staging uses non-real data only (blueprint §16).

---

## 5. Security testing checklist by phase

| Phase | Checks |
|---|---|
| **0 (done)** | CORS allowlist incl. foreign-origin preflight (never echoed, never `*`) ✔ `CorsApiTest`; error envelope on 404/405 ✔ `ConventionsApiTest`; request-id sanitisation ✔; health 503 leaks no DB details ✔ `HealthApiTest`; frontend env/test suite as present in `foreventsph-frontend` |
| **0 (to add before Phase 1 exit)** | `500` hides exception message when `APP_DEBUG=false`; `429` envelope and `Retry-After`; `HttpResponseException` handling in the renderer; security headers present |
| **1** | Auth: login throttling (6th attempt → 429), session regeneration, logout invalidation, reset-token single use, email verification gate; authorisation matrix per endpoint (guest 401 / wrong role 403 / foreign record 404 / owner OK); mass-assignment of roles/membership rejected; upload validation (wrong MIME with image extension, oversized, huge dimensions, SVG/HTML polyglot rejected; EXIF/GPS absent in variants; originals not publicly reachable; parallel uploads cannot exceed limit); inquiry consent required, rate limits by IP and contact, no contact data on public endpoints (NFR-07); unpublished suppliers absent from search/sitemap; admin actions audited with reason; admin 2FA enforced; `composer audit` / `npm audit` clean; CSP does not break the SPA |
| **2** | Customer isolation (favorites, event requests, inquiries); inquiry messages only between parties; notifications only to recipient; data export contains only own data; account deletion flow and grace period |
| **3** | Lead preview hides contact before reveal condition; matching never targets ineligible or own business; proposals only for held leads; customers see only proposals for own requests; max N suppliers per category enforced |
| **4** | Payment idempotency (duplicate `Idempotency-Key` → no second charge); webhook signature verification and replay protection; credit deduction unique constraint under concurrency; automatic refund on invalid leads; featured placements never alter organic order |
| **5** | Review eligibility and one-review-per-engagement; review moderation audited; SEO pages expose no private data; no fake rating markup |
| **Before public launch** | External penetration test or structured self-assessment (OWASP ASVS L1) [R]; restore drill; privacy notice/terms live; DPO contact designated (OD-11); production hardening checklist (§3.17) signed off |

---

## 6. Never do

- Never commit `.env`, database dumps, backups, private keys or real customer data to any repository.
- Never put secrets, API keys, credentials or tokens in `VITE_*` variables or anywhere in the frontend bundle.
- Never return exception messages, stack traces, SQL or file paths in production responses (`APP_DEBUG=false`).
- Never expose customer contact details or event details on public endpoints, pages, sitemaps, logs or analytics.
- Never reveal a customer's contact to a supplier outside the consent rules (blueprint §8.5, §14.3).
- Never sell, rent or auto-grant the verified badge; never let paid placements change organic ranking or popularity signals.
- Never collect PhilSys or other government-ID data for supplier verification (OD-02).
- Never rely on frontend checks for authorisation; never skip a Policy because "the UI hides the button".
- Never expose sequential database ids in URLs or payloads.
- Never use `dangerouslySetInnerHTML` with user-generated content.
- Never build raw SQL by concatenating user input.
- Never trust client filenames, MIME types or extensions for uploads; never serve originals publicly; never allow execution from storage.
- Never store tokens or session data in `localStorage`/`sessionStorage`.
- Never use `*` in CORS allowed origins with credentials.
- Never let a request payload set roles, membership roles, verification status or plan entitlements.
- Never charge a supplier for a declined, invalid, duplicate or spam lead, or deduct twice for the same action.
- Never fabricate reviews, ratings, statistics or supplier claims (including structured data).
- Never log passwords, tokens, session ids or full contact details.
- Never deploy, push to GitHub, change credentials, enable external services/analytics or collect real ID documents without explicit owner approval.
- Never use real personal data in local or staging environments.
