# Handoff — continue foreventsPh development

_Last updated 2026-12-19 after the scope audit (lazy private routes, frozen unused schema, doc-scope rules)._

Read this first, then CLAUDE.md. Governing documents: MASTER_BLUEPRINT.md, docs/UI_UX_GUIDELINES.md, docs/adr/ and docs/DEVELOPMENT_ROADMAP.md.

## 1. Current state

| Phase / WP | State | Commit |
|---|---|---|
| Phase 0 foundation | Approved | a56b235 |
| WP-1.1 database foundation | Done | a487f6a |
| WP-1.2 supplier accounts | Done | 7c8113f |
| WP-1.3 taxonomy | Done | 2f901b2 |
| WP-1.4 supplier business profile | Done | d695654 |
| WP-1.5 services and packages | Done | included in daa1d4c |
| WP-1.6 portfolio upload pipeline | Done | included in daa1d4c |
| WP-1.7 verification and publication review | Code/tests committed; additive migration applied; API/SPA route smoke checks passed. Full account-level supplier/admin workflow still needs real test accounts. | 308109b |
| WP-1.8 public supplier discovery API | Implemented, tested and committed. | 9100c45 |
| WP-1.9 public SPA pages | Done: SPA, API-driven build-time prerender and synthetic-fixture browser verification. KI-017 resolved. | 810d27b + 026a50c |
| KI-015 | Done: supplier logo/cover upload API + profile section (see CHANGELOG) | see CHANGELOG |
| WP-1.11 | Partial: /about and /contact done (owner copy review pending); Terms/Privacy wait for OD-11; Contact address waits for OD-11 DPO contact | see CHANGELOG |
| WP-1.10 | Implementation and synthetic browser QA passed; OD-11 legal approval and provisional rate-limit review remain open | c12239c (code) + 66b1a5b (browser check) |

Commits `9100c45`, `308109b`, `810d27b`, `026a50c`, `c12239c`, `66b1a5b` have empty messages; this table is their map. New commits must name the WP (CLAUDE.md rule 7).

### Latest verification
- API full suite after public inquiry implementation: **139 passed (877 assertions)**; Pint --test passed (208 files).
- Frontend after public inquiry implementation: typecheck passed; oxlint 0 warnings/errors; **72 passed (14 files)**; production build + prerender passed. Main JS 728.19 kB (224.36 kB gzip); supplier profile chunk 15.43 kB; KI-004 large main-bundle warning remains. Prerender produced only `/` and `/explore` because the local API has no published supplier or location records (KI-008).
- Local API GET /api/v1/health: 200, database ok.
- Local taxonomy public routes: categories/event-types 200; locations returns an empty list because KI-008 remains open.
- WP-1.7 protected supplier/admin routes return 401 when unauthenticated, as expected.
- Chrome headless browser verification passed for populated home, directory, category, location and supplier SPA routes using a synthetic HTTP API fixture. The same fixture generated and browser-verified static HTML for /, /explore, /categories/photography/, /locations/kabankalan-city/ and /suppliers/sample-photo-studio/. Final dist was rebuilt against the real local API and contains only / and /explore because no real published supplier/location data exists.
- WP-1.8 local MariaDB requests return 200 for /suppliers, /suppliers?q=photography, /suppliers?sort=price_low&per_page=12, and /categories/photography/suppliers. No public supplier/location records exist locally; the location slug route returns 404 until the PSGC data is imported.
- MySQL FULLTEXT query path was exercised against MariaDB with an empty result set and returned 200.
- WP-1.10 synthetic Edge browser test passed against the isolated fixture API on 127.0.0.1:8101 and Vite on 127.0.0.1:5174. Verified the public CTA, inquiry form, 390×844 mobile layout, 1440×900 desktop layout, real clipboard write/read, Messenger destination handoff, and simulated popup-blocked/clipboard-denied fallbacks. No actual Messenger login or message send occurred; popup was intercepted. No local MariaDB data, supplier accounts or real customer data were used.
- No authenticated supplier-inbox workflow was run because there is no approved local supplier test account. No admin or supplier account was created.
- The original API and frontend dev servers remain on 127.0.0.1:8000 and 127.0.0.1:5173. The temporary WP-1.10 fixture and Vite servers were stopped after QA. Queue worker is not running.

## 2. WP-1.7 delivered and smoke-tested

- OD-02 approved: suppliers provide flexible evidence that demonstrates the business is real/active; admin manually reviews and decides; no government ID is required or accepted.
- Supplier owners submit up to 10 private PDF/JPEG/PNG/WebP files or HTTPS links, view status/feedback and separately submit a business profile for publication review.
- Admin queue/detail, protected private evidence download, audited evidence removal, approve/request-info/reject/revoke decisions. Adverse decisions require a reason.
- Publication is independent of verification: admin can publish, reject, unpublish, suspend or reinstate. A supplier can be published while unverified.
- Admin audit-log viewer. Evidence purge scheduled daily after 90 days from decision, except disputed evidence; production cron must execute the scheduler.
- SPA routes: /supplier/verification, /admin/verifications, /admin/publication-review, /admin/audit-logs.
- Additive migration 2026_12_19_150000_add_ulid_to_supplier_verification_evidence_table was applied to XAMPP MariaDB 10.11.20. All **30** migrations report Ran. Database foreventsph, host 127.0.0.1, port 3306; no reset/rollback.
- Live smoke limitation: no admin account exists locally and there is no approved real test supplier/evidence submission. Use existing owner-provided test credentials when available; do not create accounts or fabricate evidence without approval.

## 3. WP-1.8 public discovery API delivered

New:
- app/Http/Controllers/Api/Public/SupplierDiscoveryController.php
- app/Http/Resources/Public/PublicSupplierResource.php
- tests/Feature/Api/PublicSupplierDiscoveryApiTest.php

Routes:
- GET /api/v1/suppliers
- GET /api/v1/suppliers/{supplier:slug}
- GET /api/v1/categories/{category:slug}/suppliers
- GET /api/v1/locations/{location:slug}/suppliers

Supported query filters: q, category, location, event, max_price, verified, sort, page, per_page. Sort values: relevance, newest, price_low, price_high; default page size 12, maximum 50. Search uses MySQL FULLTEXT on suppliers and services with name-prefix support; SQLite tests use LIKE fallback. Province filtering includes active direct city/municipality children. Suppliers without prices remain in max-price results and sort after priced suppliers.

Public eligibility: published status, not soft-deleted, at least one active category and at least one active service area. Verification is a trust attribute, not a publication prerequisite. Public resource is an explicit allowlist; no numeric IDs, moderation reasons, internal counters, private evidence, private originals or private paths. Street address is returned only if show_address=true. Portfolio images must be visible, approved, ready and public.

Important known limitation: PSGC locations are not imported (KI-008), and there are no published local suppliers. No sample business records were inserted.

## 4. Local environment

- XAMPP MariaDB 10.11.20 on 127.0.0.1:3306, database foreventsph. Do not switch to the separate MySQL 8 service on port 3307 unless the owner changes the decision.
- API: from foreventsph-api/, php artisan serve (already running at http://127.0.0.1:8000).
- Frontend: from foreventsph-frontend/, npm run dev -- --host 127.0.0.1 (already running at http://127.0.0.1:5173).
- .env uses QUEUE_CONNECTION=database; start php artisan queue:listen for portfolio image processing. No worker was left running.
- public/storage is a verified Windows junction to storage/app/public; private originals remain under storage/app/private.
- PHP 8.4, GD and intl enabled. Local CLI upload settings: 12M / 16M, memory 256M. Optional EXIF extension is absent; JPEG orientation is parsed by the pipeline.
- No local admin account. Owner creates one only when ready using php artisan app:create-admin <email> --super; never invent credentials or create accounts without approval.
- Locations stay empty until the official PSGC file is imported (KI-008). Only Kabankalan City should be active at launch, per existing seeder/decision.

## 5. Established implementation patterns

- Laravel thin controllers, Form Requests, API Resources, domain services, transactions and AuditLogger; keep personal data out of audit changes.
- Supplier private routes use {supplier:ulid} and SupplierPolicy; public supplier routes use slugs. Never expose sequential IDs.
- Plan limits only through EntitlementService, checked under a supplier row lock.
- React HTTP through @/lib/api; Zod schemas; TanStack Query; React Hook Form; use existing FormField, FormAlert, SectionCard, SavedNote.
- API tests use synthetic fixture data and fake PSGC codes; never insert fabricated supplier data into the real local database.
- Run tests from PowerShell on this machine; Git Bash Vitest once failed to find the current suite.

## 6. Owner approval boundaries

Obtain explicit approval before deployment, destructive DB operations, account/credential creation or changes, paid/external services, handling real customer personal/identity data, or pushing work beyond an approved scope. Never run migrate:fresh, reset or rollback the local database. WP-1.8 is committed as `9100c45`. WP-1.9 is committed across `810d27b` (SPA pages) and `026a50c` (build-time prerender and documentation). No push or deployment has been made.

## 7. Next steps

0. **Scope audit (2026-12-19) — read CLAUDE.md rules 7–10.** Supplier/admin SPA routes are now lazy-loaded: main JS 728.19 → 613.53 kB (224.36 → 193.30 kB gzip); the rest is shared libraries, KI-004 stays open. Unused Phase 1 schema is frozen. Phase 2–5 DB design and deployment beyond local setup are drafts. Owner override (2026-12-19): WP-1.11 started before the real-data run because the PSGC file is not available yet. The real-data run is still required before WP-1.12 / Phase 1 exit. Admin creation is approved; owner supplies the email and runs `php artisan app:create-admin <email> --super`. Still needed from the owner: official PSGC CSV + release label, one approved test supplier, OD-11 legal text and DPO contact, review of /about copy.

1. Review WP-1.8 code/docs and run the final verification commands after any edits.
2. If the owner provides/approves existing test accounts, finish authenticated WP-1.7 supplier submission and admin decision/download/publication smoke tests.
3. WP-1.9 is complete. Set VITE_PUBLIC_SITE_URL to the approved production origin when OD-01 is decided; keep noindex until legal/domain/launch gates are approved. Load official PSGC data (KI-008) and use approved published suppliers to generate the live category/location/profile route set. OD-13 provisional font/text wordmark remains in use.
4. WP-1.10 implementation and automated/browser verification are in place. The synthetic Edge browser check is `foreventsph-frontend/scripts/wp-1-10-browser-check.mjs`; it uses the isolated `scripts/public-browser-fixture.mjs` API and does not touch MariaDB. Remaining gates: obtain DPO/legal approval for OD-11 consent/privacy wording before real customer inquiries, and review/approve the provisional limiter thresholds (5/hour per IP; 3/day per contact per supplier). Customer email/OTP verification and customer email notification are not part of this workflow. Do not mark WP-1.10 complete until these owner/legal decisions are resolved.
