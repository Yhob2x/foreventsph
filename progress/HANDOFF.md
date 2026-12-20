# Handoff — continue foreventsPh development

_Last updated 2026-12-20: Google-only sign-in (ADR-0004), two-step onboarding, Behance-style direction accepted (ADR-0005)._

Read this first, then `CLAUDE.md` (especially working rules 7–10). The governing documents are `MASTER_BLUEPRINT.md`, `docs/UI_UX_GUIDELINES.md`, `docs/adr/` and `docs/DEVELOPMENT_ROADMAP.md`. Product scope is unchanged: Kabankalan City first, then Negros only.

## 1. Current state

Phase 1 MVP (Kabankalan City). The code is complete through WP-1.10. WP-1.11 is partly done. WP-1.12 (Phase 1 QA) has not started. No push or deployment has been made.

| WP | State | Commit |
|---|---|---|
| Phase 0 foundation | Approved | a56b235 |
| WP-1.1 database foundation | Done | a487f6a |
| WP-1.2 supplier accounts | Done | 7c8113f |
| WP-1.3 taxonomy | Done | 2f901b2 |
| WP-1.4 supplier business profile | Done; logo/cover upload added later (KI-015) | d695654 |
| WP-1.5 services and packages | Done | daa1d4c |
| WP-1.6 portfolio upload pipeline | Done | daa1d4c |
| WP-1.7 verification and publication review | Done in code; the full supplier/admin flow has never run with real accounts | 308109b |
| WP-1.8 public discovery API | Done | 9100c45 |
| WP-1.9 public SPA pages and prerender | Done | 810d27b, 026a50c |
| WP-1.10 guest inquiry, Messenger handoff, supplier inbox | Code and synthetic browser QA done. Open: OD-11 legal sign-off and owner approval of rate limits | c12239c, 66b1a5b |
| Scope audit | Lazy-loaded private routes, frozen unused schema, rules 7–10 | 8aa68f0 |
| WP-1.11 About, Contact, Terms, Privacy | Partial: `/about` and `/contact` done; Terms and Privacy wait for OD-11 | 0db457f |
| KI-015 supplier logo and cover upload | Done (API, profile section, tests) | 51eb2e7 |
| KI-008 Negros locations (PSGC 3Q 2026) | Done: 60 rows seeded, only Kabankalan City active | e7c26ba |
| ADR-0004 Google-only supplier sign-in | Done in code and tests; client id configured locally; first real sign-in not yet confirmed | 3445e9e |
| Uploads 50 MB / 100 MP, originals deleted; HEIC via browser conversion | Done | 3f4bedc, 2b2b315 |
| Behance-style onboarding (account card → category tiles) | Done | cff4dc7 |
| ADR-0005 Behance-style look, feed and profile editor (docs) | Done: guidelines v1.1.0 | f3360f2 |
| WP-1.13 Behance visual refresh (blue, Source Sans 3, pill buttons, header) | Done | 54f6a8a |
| WP-1.14 Behance-style supplier profile and own-profile editor | Done in code and tests; not yet seen with a real supplier | 6055787 |
| WP-1.15 masonry portfolio feed on Home (`GET /portfolio`) | Done; Explore still shows the supplier directory | see git log |
| WP-1.12 Phase 1 QA (Playwright E2E, accessibility, leakage) | Not started. It waits for the real-data run (§5) | — |

Commits `9100c45`, `308109b`, `810d27b`, `026a50c`, `c12239c`, `66b1a5b`, `51eb2e7` (KI-015) and `95d33a4` (HANDOFF rewrite) have empty messages. The table above maps them to work packages. New commits must name the WP (CLAUDE.md rule 7).

## 2. KI-015 notes (committed in 51eb2e7)

- API: `POST /api/v1/supplier/businesses/{supplier}/logo` and `/cover` (`BusinessImageController`, `StoreSupplierImageRequest`, `PortfolioService::replaceBusinessImage`). The image rules are shared with portfolio uploads through `StoreSupplierImageRequest::imageRules()`. `ProcessPortfolioImage` now writes variants under the asset's collection folder; portfolio paths are unchanged.
- The business resource returns `logo` and `cover` (`null` or `{ processing_status, url }`).
- Frontend: `src/components/supplier/images-section.tsx` on `/supplier/profile`. The uploads stay disabled until the supplier confirms image rights.
- Known limit: after a replacement, public pages show no logo or cover until the new image is processed (a few seconds with a worker running).

## 3. Latest verification (2026-12-19, KI-015 code)

- API: `php artisan test` **143 passed (909 assertions)**; `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` 0 warnings; `npm run typecheck` passed; `npm test` **75 passed (14 files)**; `npm run build` + prerender passed. Prerender produced `/`, `/explore` and `/about`; local data is empty (KI-008).
- Main JS bundle 616.37 kB (193.87 kB gzip). The remainder is shared libraries. KI-004 stays open.
- Live local server: the new logo/cover routes are registered, and an unauthenticated POST returns 401. `GET /api/v1/health` returns 200.
- Never run: any authenticated flow in a browser. There is no admin account and no approved test supplier. No real upload was processed by a live queue worker.

## 4. Local environment

- XAMPP MariaDB 10.11.20 on 127.0.0.1:3306, database `foreventsph`. All 30 migrations have run. Do not use the MySQL 8 service on port 3307.
- API: `php artisan serve` from `foreventsph-api/` (http://localhost:8000). Frontend: `npm run dev` from `foreventsph-frontend/` (http://localhost:5173). Use `localhost` for both, not `127.0.0.1`: Google sign-in needs an authorized origin, and the Sanctum session cookie needs the SPA and API on the same host.
- `QUEUE_CONNECTION=database`. Run `php artisan queue:listen` to process portfolio, logo and cover images. No worker is left running. Uploads accept up to 50 MB / 100 MP; the worker compresses to WebP and deletes the original.
- The local php.ini (find it with `php --ini`) was raised to `upload_max_filesize = 50M`, `post_max_size = 55M` on 2026-12-20. Restart `php artisan serve` after php.ini changes.
- `public/storage` is a Windows junction to `storage/app/public`. Private originals stay in `storage/app/private`.
- PHP 8.4 with GD and intl. The EXIF extension is absent; the pipeline parses JPEG orientation itself.
- Run the frontend tests from PowerShell. Git Bash Vitest once failed to find the suite.
- No admin account exists. The owner approved creating one: the owner runs `php artisan app:create-admin <email> --super`, which asks for the password interactively. Never create accounts or set passwords for them.
- Locations: 60 Negros rows from the official PSGC 3Q 2026 datafile are seeded (`database/seeders/data/psgc-negros.csv`, KI-008 resolved). Only Kabankalan City is active.

## 5. Next steps (in order)

1. **Real-data run of the Phase 1 loop** (CLAUDE.md rule 10). It is required before WP-1.12. Locations are loaded. It needs the owner to:
   - create the admin account (see §4);
   - set the Google client id (§6), then register one real supplier with Google (the owner does it).

   Then walk the loop by hand once: the supplier registers, builds a profile (logo, cover, portfolio, services, packages) and submits evidence. The admin verifies and publishes. A guest finds the supplier by category and location and sends an inquiry. The supplier sees the inquiry in the inbox. Log each defect as a KI entry.
2. **WP-1.12**: Playwright E2E-01…E2E-05, accessibility, responsive and API-leakage checks. Fold in the existing synthetic browser scripts; do not add one script per WP.
3. **WP-1.11 remainder**: when OD-11 is decided, replace the Terms and Privacy pending pages with the approved text and add the support/DPO contact to `/contact`.

## 6. Waiting on the owner

- A Google OAuth client id (Google Cloud Console → Credentials → OAuth client ID → Web application; authorized JavaScript origin `http://localhost:5173`). Put it in `foreventsph-api/.env` as `GOOGLE_CLIENT_ID` and `foreventsph-frontend/.env` as `VITE_GOOGLE_CLIENT_ID`. Open the SPA at `localhost`, not `127.0.0.1`.
- **Google currently rejects the sign-in button** with "The given origin is not allowed for the given client ID": add `http://localhost:5173` (and `http://localhost`) under Authorized JavaScript origins on that OAuth client; it can take a few minutes to apply.
- Admin email, and running `app:create-admin` yourself.
- Registering the one real test supplier (owner does it).
- OD-11: legal sign-off on the consent, Terms and Privacy wording, plus the DPO/privacy contact.
- Approval of the provisional inquiry rate limits: 5/hour per IP, 3/day per contact per supplier.
- Review of the `/about` copy (built only from confirmed blueprint wording).
- Still open: OD-01 domain, OD-09 hosting, OD-12 monitoring, OD-13 final font and logo, OD-16 mail provider (KI-013), KI-009 breached-password check, KI-010 `IDENTIFIER_HASH_KEY`.

## 7. Rules that matter most

- Build only for the current WP. Unused Phase 1 schema is frozen: `content_reports`, `platform_settings`, `user_profiles`, `users.two_factor_*` (rule 8).
- Per WP, update only HANDOFF, CHANGELOG, API docs (when endpoints change) and the roadmap row (rule 9). The Phase 2–5 database design and the deployment doc beyond local setup are drafts.
- Laravel: thin controllers, Form Requests, Resources with explicit allowlists, services with transactions and supplier row locks, AuditLogger with no personal data. Private routes use `{supplier:ulid}` + `SupplierPolicy`; public routes use slugs. Never expose sequential IDs.
- React: HTTP through `@/lib/api`, Zod, TanStack Query, React Hook Form, and the existing `FormAlert`, `SectionCard` and `SavedNote`.
- Tests use synthetic fixtures only. Never insert fabricated suppliers into the real database.
- Get explicit owner approval before deploying, pushing, destructive DB work (never `migrate:fresh`, reset or rollback), creating accounts or credentials, using paid/external services, or handling real customer data.
