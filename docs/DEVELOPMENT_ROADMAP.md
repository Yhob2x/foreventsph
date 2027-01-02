# foreventsPh — Development Roadmap

| | |
|---|---|
| Document | FEPH-DOC-ROADMAP |
| Version | 0.1.0 (draft) |
| Status | **Draft — awaiting owner review** |
| Governed by | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) v2.0.2 §18 |
| Related | [`FUNCTIONAL_REQUIREMENTS.md`](./FUNCTIONAL_REQUIREMENTS.md) · [`BUSINESS_RULES.md`](./BUSINESS_RULES.md) · [`SYSTEM_OVERVIEW.md`](./SYSTEM_OVERVIEW.md) · `../progress/IMPLEMENTATION_STATUS.md` · `../progress/KNOWN_ISSUES.md` |

**Last updated 2026-12-25.** This file tracks phases, work packages and their status. The blueprint describes the target product; only items marked **Done** here exist in code. The current state and the owner checks are in `../progress/HANDOFF.md`, known issues in `../progress/KNOWN_ISSUES.md`.

---

## Status legend

| Status | Meaning |
|---|---|
| **Done** | Implemented and verified with recorded evidence (tests, build or manual check). |
| **Partial** | Some of the work is done; the rest is listed with its reason. |
| **In progress** | Approved and being worked on. |
| **Awaiting review** | Work delivered; waiting for owner review or approval. |
| **Blocked** | Cannot continue until a named owner action or decision happens. |
| **Not started** | Planned; not approved for implementation yet. |
| **Deferred** | Built only if a validation gate is passed (e.g. lead credits). |

Ground rules (blueprint §18 [C]): phases are **not** built in parallel. Each phase is completed, tested and documented before the next starts, and every work package needs owner approval before implementation.

---

## Phase overview

| Phase | Goal | Status | Exit gate |
|---|---|---|---|
| **0 Foundation** | Two working apps, environment, documentation, design system, schema/ERD | **Approved 2026-12-19** (local XAMPP MariaDB connection verified; Oracle MySQL 8 compatibility is separate if required by deployment) | Owner approves foundation and documents; local database connected; `gd`/`intl` available |
| **1 MVP marketplace** | Suppliers onboard and publish; guests find them and send inquiries in Kabankalan City | **Signed off by the owner 2026-12-20**: WP-1.1–WP-1.15 done (WP-1.11 Terms/Privacy are drafts pending OD-11); WP-1.12 checks pass; real-data run passed | E2E: supplier onboarding → publish → guest finds → inquiry received |
| **2 Customer and supplier workflows** | Customer accounts, favorites, event-request capture, inquiry management, notifications, supplier dashboard | **Code complete 2026-12-23** (all work packages below, including those added on 2026-12-23 and 2026-12-24, done in code; WP-2.9 QA done). Owner real-data check and OD-11 privacy sign-off pending. Inquiry messages (WP-2.6) done in code. Not built: email notifications (OD-16) | E2E customer flows; privacy review |
| **3 Lead generation** | Matching, lead inbox, proposals, comparison, analytics | **Code complete** (WP-3.1–WP-3.6 done in code 2026-12-23; owner started Phase 3 before the Phase 2 owner check, owner override). Exit gate: code complete; owner real-data check + lead-quality review pending | Matching correctness and fairness tests; lead-quality metrics reviewed |
| **4 Monetization** | Paid plans, plan editor, subscriptions, payments (manual first), featured placements; lead credits only if validated | **Mostly built** (validation gate waived by the owner 2026-12-23): WP-4.1, WP-4.2 and WP-4.4 done in code; WP-4.3 payment gateway not started; WP-4.5 deferred; WP-4.6 partly done. Prices and plans approved 2026-12-25 (OD-04, OD-05); WP-4.7 to WP-4.9 carry them out. Owner check and terms (OD-11) pending | §20.4 validation gate waived; pricing and terms approved; payment idempotency tests |
| **5 Growth** | SEO landing pages, planning guides, reviews, PWA, expansion **within Negros only** | WP-5.2, WP-5.4 and WP-5.5 built in code, waiting for real content and visitors; the installable app (WP-5.3) is done; reviews not started | Per-feature approval; per-area validation gate |
| **6 Event planner** (owner request 2026-12-25, ahead of phase 5) | Private event plans, published plans with admin review, "Use this plan"; weddings first | **Code complete**; owner check passed 2026-12-25 (ADR-0008) | No open critical or high audit findings; owner real-data check |

---

## Phase 0 — Foundation

**Goal:** a clean, documented, testable starting point that the owner has reviewed.

| WP | Work package | Status | Evidence / blocker | Depends on |
|---|---|---|---|---|
| WP-0.1 | Inspect environment (PHP, Composer, Node, MySQL, extensions) | **Done** | Rechecked 2026-12-19: PHP 8.4.28; gd and intl enabled. MySQL 8.0.46 isolated on TCP 3307 / X Protocol 33070; TCP connection succeeds; authenticated SQL verification pending (KI-001). | — |
| WP-0.2 | Governance: ADR-0002 accepted; old instructions archived; agent entry points (`CLAUDE.md`, `AGENTS.md`) and workspace README | **Done** | `docs/adr/ADR-0002-…md`, `docs/archive/` | — |
| WP-0.3 | Laravel 13 API skeleton: Sanctum, `GET /api/v1/health`, JSON error envelope, `X-Request-Id`, CORS allowlist, default `api` rate limiter (60/min per user or IP) | **Done** | `php artisan test` — 16 passed, 63 assertions (re-run 2026-12-19). Named limiters (login, registration, inquiries, uploads) are **not** part of Phase 0; they are built in WP-1.2, WP-1.6 and WP-1.10 | WP-0.1 |
| WP-0.4 | React 19 + Vite 8 + TypeScript SPA: Tailwind 4, shadcn/ui, Router, TanStack Query, Axios, RHF, Zod, Lucide; public layout, home placeholder with live API status, 404 page, brand tokens | **Done** | `vitest run` — 13 passed in 4 files (re-run 2026-12-19); `npm run build` OK | WP-0.1 |
| WP-0.5 | Live cross-origin check SPA → API (CORS preflight with credentials, CSRF cookie, health JSON) | **Done** | Manual live check OK | WP-0.3, WP-0.4 |
| WP-0.6 | Local database connection and user | **Done — XAMPP MariaDB selected** | Laravel connects to XAMPP MariaDB 10.11.20 on 127.0.0.1:3306. `db:show` reports the `foreventsph` database and 41 tables; all 29 migrations are Ran. MySQL 8 is isolated on 3307 but is not used by local development. Oracle MySQL 8 compatibility remains a separate deployment check only if required by the target server (KI-001). | — |
| WP-0.7 | Enable PHP `gd` and `intl` extensions locally | **Done** | Enabled in active PHP 8.4.28 php.ini on 2026-12-19 after a dated backup; php -m and extension_loaded() confirm both. WP-1.6 now uses GD for portfolio decoding and WebP generation. | WP-0.1 |
| WP-0.8 | Git repositories for both apps | **Done (2026-12-19)** | One repository for the whole workspace, on GitHub (ADR-0003); KI-003 resolved | — |
| WP-0.9 | Push to GitHub and add CI workflows (lint, typecheck, tests, build per app) | **Done (2026-12-23)** | Pushed to `github.com/Yhob2x/foreventsph` (ADR-0003, 2026-12-19). `.github/workflows/ci.yml` (2026-12-23): PHP tests and Pint; lint, typecheck, Vitest and build; Playwright. All three jobs pass on `main` | OD-17 (resolved), WP-0.8 |
| WP-0.10 | Foundation documentation set: blueprint, `UI_UX_GUIDELINES.md`, project overview, PRD, business rules, roadmap, schema/ERD, API docs, architecture, roles/permissions, security, testing, deployment, changelog | **Approved 2026-12-19** | `docs/` | WP-0.2 |
| WP-0.11 | Owner answers foundation decisions | **Partly resolved** | Open: OD-01, OD-13 (logo), OD-16. Resolved: OD-02, OD-03, OD-08 (ADR-0007), OD-17 | WP-0.10 |

**Exit gate:** WP-0.6 (XAMPP MariaDB connection) and WP-0.7 resolved (`php -m` lists `gd` and `intl`), WP-0.10 approved, and the Phase 1 decisions in WP-0.11 answered or their defaults explicitly accepted.

---

## Phase 1 — MVP marketplace (Kabankalan City)

**Goal:** a supplier can register, build a portfolio-first profile and be verified and published; a guest can find that supplier by category and location and send a direct inquiry that the supplier receives. Modules M01–M14 and the Phase 1 part of M33.

| WP | Work package | Modules | Status | Depends on |
|---|---|---|---|---|
| WP-1.1 | **Database migrations + seeds for Phase 1 tables**: users/roles, suppliers, `supplier_users`, categories, event types, locations (Negros only; only Kabankalan City active), supplier categories, service areas, services, packages, `media_assets`, portfolio items, supplier verifications, supplier inquiries, slug redirects, `audit_logs`, `platform_settings`, and the plan tables (`subscription_plans`, `subscription_features`, `subscription_limits`) with **only the default Free plan** seeded (§10.1). Seeds hold taxonomy, Free plan and settings only — **no suppliers**. Includes `EntitlementService` (default plan resolution). | M33 base | **Done on SQLite and XAMPP MariaDB** | 29 migrations (up/down tested), reference seeders, `EntitlementService`, `locations:import-psgc`; MariaDB reports all 29 migrations Ran. Locations not loaded until the official PSGC file is provided (KI-008). Oracle MySQL 8 compatibility remains optional if required by deployment target (KI-001). | Phase 0 exit ✓ (2026-12-19) |
| WP-1.2 | Supplier registration, email verification, login/logout, password reset; named `login` (5/min per email + IP) and `registration` limiters; super-admin/admin creation via CLI | M08 | **Done** (SQLite; mail via log mailer). **Changed 2026-12-20 (ADR-0004):** suppliers sign up and sign in with Google only (`POST /auth/google`); password sign-in is for admins | WP-1.1, OD-16 (log mailer until then) |
| WP-1.3 | Taxonomy admin and public taxonomy endpoints | M13 | **Done** (2026-12-19; also verified on local MariaDB) | WP-1.1 |
| WP-1.4 | Supplier business profile, categories, service areas (Free limit via `EntitlementService`) | M09 | **Done** (2026-12-19; logo/cover upload added 2026-12-19, KI-015) | WP-1.2, WP-1.3 |
| WP-1.5 | Services and packages | M10 | **Done (2026-12-19)** | WP-1.4 |
| WP-1.6 | Portfolio upload pipeline (validation, private originals, queued WebP variants, EXIF/GPS removal and JPEG auto-orientation, Free limit with row lock, reorder/captions/visibility); named `uploads` limiter and supplier portfolio UI | M11 | **Done (2026-12-19)** | WP-1.4, WP-0.7 (`gd`) |
| WP-1.7 | Supplier business-evidence submission, admin verification review/decision, publication review queue, reasons and audit-log viewer | M12, M33 | **Done (2026-12-19); migration applied to XAMPP MariaDB** | WP-1.4; OD-02 approved 2026-12-19 |
| WP-1.8 | Public discovery API: search (FULLTEXT), filters, sorting, pagination; category and location listings | M02-M04 | **Done (2026-12-19; commit 9100c45)** | WP-1.5, WP-1.6, WP-1.7 |
| WP-1.9 | Public SPA pages: homepage, directory, category, location, supplier profile, gallery; SEO rendering approach | M01-M06 | **Done (2026-12-19): SPA + build-time route prerender + populated synthetic-fixture browser verification.** Prerendering ended with ADR-0007: Laravel now sends the meta tags of public pages | WP-1.8, OD-08, OD-13 (provisional font/wordmark allowed) |
| WP-1.10 | Direct inquiry (form, consent, named `inquiries` limiter, spam heuristic, Messenger clipboard handoff) + supplier inbox | M07 | **Done in code**; the supplier inbox passed in the 2026-12-20 real-data run; rate limits approved 2026-12-23. Open: OD-11 approval of the consent text | WP-1.8, OD-03 |
| WP-1.11 | About, Contact, Terms, Privacy pages (owner-approved text; legal review before real users) | M14 | **Partial (2026-12-19)** — `/about` and `/contact` live with blueprint-confirmed copy only (owner review pending); Contact shows no address until the support/DPO contact is decided; Terms and Privacy show **drafts** (owner chose to show them) with a visible "Draft, pending legal review" notice (2026-12-20); final text and the privacy contact wait for OD-11. Started before the rule-10 real-data run by owner override (PSGC file not yet provided). | OD-11 |
| WP-1.12 | Phase 1 QA: Playwright E2E (E2E-01…E2E-05), accessibility and responsive checks, API leakage tests, docs and changelog | — | **Checks done (2026-12-20)**, kept light by owner choice: `npm run test:e2e` (mocked API, Edge, 1440/360 px) plus `php artisan test` for server steps and leakage. The real-data run passed and the owner signed off Phase 1 on 2026-12-20. | WP-1.1…WP-1.11 |
| WP-1.13 | **Behance visual refresh** (ADR-0005): blue `#0057FF` tokens, Source Sans 3, pill buttons, Behance-style header; restyle existing pages and onboarding. Frontend only | — | **Done 2026-12-20**: tokens, font, pill buttons, header with search pill; pages inherit via tokens. Teal `#0F766E` replaced blue on 2026-12-25 (owner decision) | ADR-0005 |
| WP-1.14 | **Behance-style supplier profile and editor**: public `/suppliers/{slug}` and own `/supplier/profile` with banner, overlapping logo, left info column, tabs (Work · Services · About/Inquiries), "+ Add …" rows, Edit profile info dialog, verification card, empty Work state, floating profile checklist (UI_UX_GUIDELINES §9, §11.1). Uses existing endpoints | M04, M09 | **Done 2026-12-20**; used with a real supplier in the real-data run | WP-1.13 |
| WP-1.15 | **Masonry portfolio feed** on Home/Explore with category chips and "Load more": new public `GET /api/v1/portfolio` (published suppliers' ready portfolio photos, newest first, cursor pagination, filter by category; explicit field allowlist) | M02, M11 | **Done 2026-12-20**: feed on Home with category chips and Load more; Explore keeps the supplier directory | WP-1.13 |

**Exit gate:** E2E-01…E2E-05 pass; NFR checks for Phase 1 pages recorded; owner sign-off.
**Not a deploy:** finishing Phase 1 does not mean going live. Staging/production need OD-01, OD-09, OD-11, OD-12 and separate approval.

---

## Phase 2 — Customer and supplier workflows

| WP | Work package | Modules | Status | Depends on |
|---|---|---|---|---|
| WP-2.1 | Customer registration, login, profile, settings, account deletion, data export | M15 | Done 2026-12-20 (Google only, ADR-0006); awaiting owner check with a real Google account | Phase 1 exit |
| WP-2.2 | Favorites, Behance-style photo viewer and More Like This | M16 | Done in code 2026-12-20; owner check pending | WP-2.1 |
| WP-2.2b | Explore merged into Home: search pill with a Work \| Suppliers switch, Filter panel, `GET /portfolio` filters by the supplier search filters; `/explore` redirects to `/?view=suppliers` | — | Done in code 2026-12-20; owner check pending (owner decision 2026-12-20) | WP-2.2 |
| WP-2.2c | Home laid out like Behance's Explore: Filter side panel, switch inside the search pill, sort menu, photo category chips, uniform grid with endless scroll, fixed footer bar on Home | — | Done in code 2026-12-20; owner check pending (owner decision 2026-12-20) | WP-2.2b |
| WP-2.3 | Portfolio appreciations and view counts (real counts only, display only, never change ranking) | — | Done in code 2026-12-21 (branch `wp-2.3-appreciations-and-cards`); owner check pending. Includes Behance-style work and supplier cards | WP-2.2 |
| WP-2.3a | UX and trust fixes from the 2026-12-22 audit: years in business, event types and Share on profiles; accessible inquiry dialog and header menus; inbox status filter and paging; responsive images (`srcset`); admin photo thumbnails and reason dialog; multi-file upload and inline captions; supplier-hidden photos no longer count toward the photo cap (owner decision 2026-12-22); category and location pages use Home's toolbar | — | Done in code 2026-12-22; owner check pending | WP-2.3 |
| ARCH-1 | One Laravel app with React through Inertia and Fortify (ADR-0007); no feature change | — | Done in code 2026-12-22 and merged into `main`; owner real-data check pending | —  |
| WP-2.4 | "Best of foreventsPh": admins hand-pick portfolio photos for a curated Home section. Picks are never sold; paid "Featured" slots stay WP-4.4 | — | Done in code 2026-12-22; owner check pending | WP-2.3 |
| WP-2.5 | Event requests (capture, states, expiry scheduler) | M17 | Done in code 2026-12-23; owner real-data check pending (owner override of rule 10). PRD Q-03 decided: saved, "Request received" in Account, admins follow up by hand, no supplier sees requests until Phase 3 | WP-2.1; PRD Q-03 answered |
| WP-2.6 | Inquiry management for both sides + inquiry messages (text only, rate-limited, report abuse) | M18 | Done in code: customer inquiry history 2026-12-22, inquiry messages 2026-12-23 (owner override of rule 10); owner checks pending | WP-2.1 |
| WP-2.7 | Notifications (in-app + email) | M19 | In-app part done in code 2026-12-23 (email waits for OD-16; admin supplier email WP-2.7a already built); owner real-data check pending | WP-2.6, OD-16 |
| WP-2.7a | Admin email to suppliers (one supplier or a status group), queued, audited. Taken ahead of WP-2.6 by owner request | M19 | Done in code 2026-12-22 with the `log` mailer; real delivery waits for OD-16; owner check pending | WP-1.7 |
| WP-2.8 | Supplier dashboard (status, completeness, counts per analytics level). Moved ahead of WP-2.5–2.7 by the owner (AUD-3); daily rollups kept 13 months (AUD-4) | M20 | Done in code 2026-12-22; owner check pending | WP-2.3 |
| WP-2.10 | Event albums and video links: albums (event type, town, month, category, service, cover, order) in Manage photos and as album cards on the profile Work tab; YouTube/Vimeo/Facebook video links as portfolio items that count toward the cap; feed `event` filter per photo; Free plan seed 6 → 12 (owner decisions AUD-1, AUD-2, CAT-3) | M11 | Done in code 2026-12-22; owner check pending | WP-2.3a |
| WP-2.11 | Content reports: visitors report a public photo or profile (reason, details, optional email; 5/hour); admin Reports page to dismiss, remove the photo or suspend the supplier with a note; resolving one report resolves the others on the same target (R-6) | M33 | Done in code 2026-12-22; owner check pending | WP-2.3a |
| WP-2.12 | Category details, filters and presentation: Rentals category, per-category details (admin-defined, supplier-stated), guests and `attr` filters, profile presentation (default tab, highlights, card line) (category architecture §8 rows 1, 4, 5, 6; owner CAT-1…CAT-4) | M03, M09 | Done in code 2026-12-23; owner check pending | WP-2.10 |
| WP-2.13 | Catalog specs, album tags and before/after: album-scope tags (Work feed filter), service/package `specs` (display only), service cover from a linked album, `pairs` layout, catalog grid and menu list on the Services tab, consent wording on uploads (category architecture §8 row 7; owner CAT-4) | M09, M11 | Done in code 2026-12-23; owner check pending | WP-2.12 |
| WP-2.14 | Social share cards: a supplier turns the profile or one work into a 1200 × 630 card (Editorial, Minimalist, Modern, Luxury, Bold; layout adapts to the main category), picks the photo, then downloads a PNG, shares (Web Share API), copies the link or posts to Facebook; the card is the `og:image` of the profile and share links. Drawn by GD from public data; no paid service (owner request 2026-12-23) | M05, M11 | Done in code 2026-12-23 (`a2075f3` plus tests and fixes); owner check pending | WP-2.13 |
| WP-2.15 | Promo Studio with free and premium templates: library, preview, editor, saved designs, PNG/JPG export in three shapes, admin template manager, and recorded use; premium templates follow the plan feature `promo.premium_templates` (owner request 2026-12-23; spec `docs/superpowers/specs/2026-12-24-promo-studio-design.md`) | M05, M11, M26 | Done in code 2026-12-23; owner check pending (HANDOFF §5 step 0zz). Pro and Premium include premium templates (owner 2026-12-23) | WP-2.14, WP-4.2 |
| WP-2.17 | Event collaborators: album owners credit other public suppliers (role, invite, remove); credited suppliers accept, decline or leave; accepted credits show as "Owner + N" on album and feed cards (View profile, Contact) and in a Collaborations section on the credited profile; audited, in-app notices, no plan or media impact (owner request 2026-12-24; spec `docs/superpowers/specs/2026-12-24-event-collaborators-design.md`) | M05, M11, M19 | Done in code 2026-12-24; owner check pending | WP-2.10 |
| WP-2.18 | Supplier recognition (owner request 2026-12-24; `docs/audit/2026-12-24-supplier-recognition-audit.md`, D-1 to D-7 approved as proposed): R-1 level and badges on the dashboard; R-2 factual public badges (profile, max two on cards) and admin removal with reason; R-3 editorial spotlight "Editor's picks" managed on Admin → Best of. Before it, subscription audit R3 (publish card) and R4 (completeness needs logo and 3 photos, photo-limit message). R-4 rankings were built on 2026-12-24 after the owner changed D-2, followed by private points and the Recognition tab (`CHANGELOG.md`). Not built: R-5 challenges (after launch with real suppliers), rating badges (Phase 5, OD-14) | M09, M12, M33 | Done in code 2026-12-24; owner check pending | WP-2.8, WP-2.4 |
| WP-2.9 | Phase 2 QA: E2E-06…E2E-08, privacy review, leakage tests, docs | — | Done in code 2026-12-23 (`docs/qa/PHASE_2_QA.md`); owner real-data check and OD-11 privacy sign-off pending (owner override of rule 10). E2E-08 covers inquiry status, messages (added with WP-2.6) and notifications | WP-2.1…WP-2.8, OD-10 (if staff accounts), OD-11 |

**Exit gate:** E2E customer flows pass; privacy review completed.

## Phase 3 — Lead generation

| WP | Work package | Modules | Status | Depends on |
|---|---|---|---|---|
| WP-3.1 | Matching engine and lead distribution (queued, idempotent, caps, fairness tie-break) | M21 | Done in code 2026-12-23; owner real-data check pending (owner override). OD-15 decided: 5 per category, 20 leads per supplier per month, admin-editable | Phase 2 exit, OD-15 |
| WP-3.2 | Lead inbox and status tracking (limited fields; no customer contact until the customer acts) | M22 | Done in code 2026-12-23; owner real-data check pending (owner override). Also closes WP-3.1's `lead_matches` gap | WP-3.1 |
| WP-3.3 | Proposals and proposal items | M23 | Done in code 2026-12-23; owner real-data check pending (owner override). Lead-based only; accept and contact reveal are WP-3.4 | WP-3.2 |
| WP-3.4 | Proposal comparison, acceptance (not a booking) and "Share my contact" (contact revealed only after a customer action, §8.5) | M24 | Done in code 2026-12-23; owner real-data check pending (owner override); BR-187/BR-188 owner approved 2026-12-23 | WP-3.3 |
| WP-3.5 | Lead and profile analytics; admin KPI reports | M25, M33 | Done in code 2026-12-23; owner real-data check pending (owner override); BR-275/BR-276 owner approved 2026-12-23 | WP-3.2 |
| WP-3.6 | Phase 3 QA: E2E-09…E2E-10, matching correctness/fairness tests, contact-harvesting tests, lead-quality review | — | Done in code 2026-12-23 (`docs/qa/PHASE_3_QA.md`); owner real-data check and lead-quality review pending (owner override). Ranking default for "no response data" = 0.5, owner approved 2026-12-23 | WP-3.1…WP-3.5 |

**Exit gate:** matching correctness and fairness tests pass; lead-quality metrics reviewed with the owner.

## Phase 4 — Monetization *(§20.4 validation gate waived by the owner 2026-12-23; WP-4.1, 4.2, 4.4 built with the blueprint seeds)*

| WP | Work package | Modules | Status | Depends on |
|---|---|---|---|---|
| WP-4.1 | Admin plan editor; seed paid plans (Pro, Premium) and a Behance-style "Upgrade to Pro" band listing only built features (owner request 2026-12-20); full entitlement resolution from subscriptions (tables and Free plan already exist from WP-1.1) | M26 | Done in code and tests; owner check pending. Not offered until an admin turns it on; since WP-4.7 Pro is the only paid plan | Gate waived 2026-12-23 |
| WP-4.2 | Subscriptions with manual payment confirmation, grace period, expiry, cancellation, refunds, adjustments; downgrade hides (never deletes) | M27 | Done in code and tests; owner check pending. Needs the owner's real payment instructions before any supplier can pay | WP-4.1 |
| WP-4.3 | Payment gateway integration | M27 | Not started. Owner 2026-12-23: structure in place, connect a payment API later; plug-in points in `docs/superpowers/plans/2026-12-23-phase-4-monetization.md` | WP-4.2, OD-06, separate approval |
| WP-4.4 | Featured placements (labeled, separate from organic) | M28 | Done in code and tests (provisional OD-07: one `search_top` slot, 3 per category and place, admin-scheduled, for Pro since WP-4.7) | WP-4.1 |
| WP-4.5 | Lead credits | M29 | **Deferred** | Proven lead quality + owner approval |
| WP-4.6 | Phase 4 QA: E2E-11…E2E-12, payment idempotency tests, terms update | — | Partly done: E2E-11 and E2E-12 (`tests/e2e/phase4.pw.ts`) and idempotency tests (`BillingApiTest`) pass; the `2026_12_24` migrations ran on the local MariaDB. Open: terms update (OD-11 legal review); MySQL 8 only if the host uses it | WP-4.1…WP-4.4 |
| WP-4.7 | Fair billing: two plans (Free, Pro ₱399 or ₱3,990 a year), a payment never loses days, refund that can take time back, income per month, promo templates by ranking only in the top 3 of 20 (spec `docs/superpowers/specs/2026-12-25-paid-plans-worth-buying-design.md`) | M26, M27 | Done in code and tests on branch `wp-4.7-paid-plans`; owner check open (`progress/HANDOFF.md` step 0z21) | WP-4.2 |
| WP-4.8 | Pro saves work: saved replies, branded quotations, 14-day free trial, "Introducing Pro" window (same spec) | M26, M27 | Done in code and tests on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z22) | WP-4.7 |
| WP-4.9 | Featured weeks a supplier buys, ₱99 each (same spec) | M28 | Done in code and tests on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z23) | WP-4.7 |
| WP-4.10 | Pay with the GCash QR code, receipt picture, Pro ₱299 or ₱2,990 a year (spec `docs/superpowers/specs/2026-12-30-gcash-qr-payment-design.md`) | M27 | Done in code and tests, not committed; owner check open (`progress/HANDOFF.md` step 0z42) | WP-4.7 |

**Exit gate:** pricing and terms approved; payment idempotency tests pass.

## Phase 5 — Growth *(each item approved separately)*

| WP | Work package | Modules | Status | Depends on |
|---|---|---|---|---|
| WP-5.1 | Reviews, responses, reports | M30 | Parked (owner 2026-12-26): launch without reviews; a first version is on the local branch `wp-5.1`, not merged | A way to confirm a real booking |
| WP-5.2 | SEO landing pages and event-planning guides (Negros content only) | M31 | Done in code and tests, on `main`. Needs guide texts from the owner; owner check `progress/HANDOFF.md` step 0z24 | OD-08, real content |
| WP-5.3 | PWA improvements | M32 | Partly moved forward 2026-12-20 (owner): installable app (manifest, icons, app-shell service worker) is done, and the offline bar and offline page are done in WP-9.3 (2026-12-25). Push stays here | — |
| WP-5.4 | Advanced analytics and reports | M25, M33 | Done in code and tests, on `main`. Figures need real visitors; owner check step 0z25 | — |
| WP-5.5 | **Expansion within Negros**: activate further Negros cities/municipalities one at a time after each passes the validation gate. Expansion beyond Negros is out of scope. | M13 | Done in code and tests, on `main`. No town opened: order is OD-19; owner check step 0z26 | §20.4 gate, OD-19 |

---

## Phase 6 — Event planner *(owner request 2026-12-25, ADR-0008)*

| WP | Work package | Modules | Status | Depends on |
|---|---|---|---|---|
| WP-6.1 | Event planner: plans, checklist, budget, suppliers and recommendations, inspiration, timeline, collaborators; publishing with admin review; Discover Event Plans; "Use this plan"; admin moderation, report and CSV | M34, M35, M36 | **Done (2026-12-25)**; owner check passed, notes in `progress/HANDOFF.md` step 0z; evidence in `docs/qa/EVENT_PLANNER_COMPLETION.md` | WP-2.1, WP-2.6, WP-2.11 |
| WP-6.2 | Plans for every event type with their own starter lists; venue, style, setting, colors and services; new event type Graduation | M34 | **Done (2026-12-25)** on `main`, pushed, CI green; owner check open (`progress/HANDOFF.md` step 0z2) | WP-6.1 |
| WP-6.3 | Event-day program, task priority, quoted amounts and recorded payments | M34 | **Done (2026-12-25)** on `main`, pushed, CI green; owner check open (`progress/HANDOFF.md` step 0z2) | WP-6.1 |
| WP-6.4 | Private guest list with replies, seats, arrivals and CSV import | M34 | **Done (2026-12-25)** on `main`, pushed, CI green; owner check open (`progress/HANDOFF.md` step 0z2) | WP-6.1 |
| WP-6.5 | Private documents | M34 | **Done (2026-12-25)** on `main`, pushed, CI green; owner check open (`progress/HANDOFF.md` step 0z2) | WP-6.1 |
| WP-6.6 | Event requests and proposals inside a plan; exclusions, availability and photos in a proposal | M34, WP-3.3 | **Done (2026-12-25)** on `main`, pushed, CI green; owner check open (`progress/HANDOFF.md` step 0z2) | WP-6.1, WP-3.4 |
| WP-6.7 | Administrator role; starter lists admins can change; ADR-0009 | M34, M36 | **Done (2026-12-25)** on `main`, pushed, CI green; owner check open (`progress/HANDOFF.md` step 0z2) | WP-6.2 |
| WP-6.8 | A visual event planner: covers, calendar page, progress ring, bars, service board and icons on every planner screen and on shared plans | M34, M35 | **Done (2026-12-25)** on `main`, pushed, CI green; owner check open (`progress/HANDOFF.md` step 0z3) | WP-6.7 |
| WP-7.1 | Launch fixes from the independent audit: share links, sign-in inside other apps, planner settings, filtered inquiries, fair counting, admin review and records | M07, M09, M12, M17, M34 | **Done (2026-12-25)** on `main`, pushed, CI green; owner check open (`progress/HANDOFF.md` steps 0z4 and 0z5) | WP-6.8 |
| WP-7.2 | Audit fixes that need no owner decision: waiting payments, changed plans, paid places, photo limit, plan members, small fixes | M12, M27, M28, M34 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z6) | WP-7.1 |
| WP-7.3 | Public event plans go live without an admin's approval (owner decision); admins check them afterwards | M35 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z7) | WP-6.1 |
| WP-8.2 | Full event packages: one organizer runs a whole event; Full packages page, comparison with your own plan, shared plan with the organizer, client events | M10, M18, M34 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z8) | WP-6.7 |
| WP-8.1 | Open jobs: suppliers see the event requests whose customer lets others apply; verified businesses apply with a proposal | M17, M21, M22, M23 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z9) | WP-3.4 |
| WP-8.3 | Questions about an offer: customer and supplier write to each other before contact details are shared; notices for withdrawn and expired offers; fuller data download | M18, M22, M23 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z10) | WP-8.1 |
| WP-8.4 | Compare saved suppliers without a plan; offers with prices in both comparisons | M16, M34 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z11) | WP-8.3 |
| WP-8.5 | Smoother admin review: search in Reports, filters kept in the address, named evidence files, refreshing counts | M18, M33 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z12) | WP-8.4 |
| WP-9.1 | Fresh-eye UX pass: customer account, supplier profile and workspace, admin queues, shared feedback and dates | M07, M16, M18, M20, M33 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z13) | WP-8.5 |
| WP-9.2 | Small leftovers of the audit: uploads go on after the limit, album link in credit invitations, reminders for a suspended assignee, return to a plan invitation, one title format, audited user search | M11, M33, M34 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z14) | WP-9.1 |
| WP-9.3 | Without a connection: offline bar, message for a link that cannot open, offline page (from WP-5.3) | M32 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z15) | WP-9.2 |
| WP-9.4 | Admin sign-in: a browser used before is not locked out by wrong passwords from elsewhere | M08 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z16) | WP-9.3 |
| WP-9.5 | Ready for search engines at launch: one setting, sitemap, business facts on profiles; closed until the owner approves | M31 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z17) | WP-9.4 |
| WP-9.6 | Second sign-in step for super admins: authenticator app codes and recovery codes | M08 | **Done (2026-12-25)**; owner check open (`progress/HANDOFF.md` step 0z18) | WP-9.5 |
| WP-9.7 | Last small audit items: no leads to a business nobody can answer for, contact details written in words, unchecked guest contacts, open services in copied plans | M18, M21, M34 | **Done (2026-12-25)**; owner check open (`progress/HANDOFF.md` step 0z19) | WP-9.6 |
| WP-9.8 | Search that understands and helps: spelling, suggestions, alternatives, fair order, search words and search report for admins | M02, M25 | **Done (2026-12-25)** on `main`, pushed; owner check open (`progress/HANDOFF.md` step 0z20) | WP-9.5 |
| WP-9.9 | One list of steps for a new supplier until the profile is submitted, with the email address in it (audit item R11) | M09, M20 | Done in code and tests, on `main`. Owner check `progress/HANDOFF.md` step 0z27 | WP-9.8 |
| WP-9.10 | Security audit of the whole app, fixes and regression tests (`docs/security/`) | M01, M09, M20 | Done in code and tests, on `main`. Owner check `progress/HANDOFF.md` step 0z28 | WP-9.9 |
| WP-9.11 | Facebook Pages without a username: number links, test link, admin check before publishing, count of businesses without a link | M07, M09, M25 | Done in code and tests on `main`. Owner check `progress/HANDOFF.md` step 0z29 | WP-9.10 |
| WP-9.12 | An easier start for new suppliers: 3 photos needed, personal Facebook profiles accepted, help with a Page, fewer tabs before publication, sign-up page | M07, M09, M12 | Done in code and tests on `main`. Owner check `progress/HANDOFF.md` step 0z30 | WP-9.11 |
| WP-9.13 | Ready to announce: Verified explained, Facebook preview picture, no links to empty pages, first-install guide and checks | M04, M07 | Done in code and tests on `main`. Owner check `progress/HANDOFF.md` step 0z31 | WP-9.12 |
| WP-9.14 | Gaps in event requests: everyone declined, one supplier for two services, backing out after acceptance; email notices (log only until OD-16) | M19, M22, M23, M24 | Done in code and tests on `main`. Owner check `progress/HANDOFF.md` step 0z32 | WP-9.13, OD-16 for delivery |
| WP-9.15 | Help chat: common questions, a chat for customers, suppliers and visitors, admin Support page (no AI) | M19, M33 | Done in code and tests on `main`. Owner check `progress/HANDOFF.md` step 0z33 | WP-9.14, OD-16 for email delivery |
| WP-9.16 | Reminder for suppliers to record whether they were hired, after the event date | M07, M19 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z34 | WP-1.10, WP-2.7 |
| WP-9.17 | One package form for every category: examples, price basis, optional details, preview, and whole events only after every supplier answered | M10 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z35 | WP-1.5, WP-8.2 |
| WP-9.18 | Customer support: tickets of customers and suppliers with files and replies, admin module with notes, priority, assignment and history | M19, M20, M33 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z36 | WP-9.15, OD-16 for email delivery |
| WP-9.19 | Content Studio: social media posts from recorded data, with templates, review, downloads and a publication record; owners agree before their business is shown | Owner request 2026-12-27 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z37 | OD-11 for the consent wording |
| WP-9.20 | Self-service: pause, unavailable dates with a date filter, copy, a further business, reminders, optional automatic publishing, admin "Needs attention", fairness and security fixes | Owner request 2026-12-27, `docs/audits/` | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z38 | Owner decisions in `docs/audits/FOREVENTSPH_BASELINE_AUDIT.md` |
| WP-9.21 | Simpler screens: six supplier tabs, one inbox for inquiries, leads, jobs and quotations, shorter Recognition and Plan, small new-suppliers row, one admin entry for four reports | Owner request 2026-12-27 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z39 | WP-9.20 |
| WP-9.22 | Launch data: six towns open on a new database, stricter `deploy:check`, texts name the nearby towns | Owner request 2026-12-27 | Done in code and tests | WP-9.21 |
| WP-9.23 | Pre-launch security audit of 20 requirements, one timing fix, report and server checklist | Owner request 2026-12-27, `docs/security/PRE_LAUNCH_SECURITY_AUDIT.md` | Done in code and tests. HTTPS and server checks wait for hosting (OD-09) | WP-9.22 |
| WP-9.24 | Faster browsing: suppliers open sooner, libraries stay cached after a release, opcache in `composer dev` | Owner request 2026-12-28 | Done in code and tests | WP-9.23 |
| WP-9.25 | Faster first visit: less script before a page shows, own request client instead of Axios | Owner request 2026-12-28 | Done in code and tests | WP-9.24 |
| WP-9.26 | Supplier photos on Google Drive: `photos:to-drive` and `photos:from-drive`, same photo addresses | Owner request 2026-12-30, ADR-0010 | Done in code and tests. Tried with the real Drive on 2026-12-30: 9 photos (27 files) moved and shown from the local site. Owner check `progress/HANDOFF.md` step 0z40 | WP-9.25 |
| WP-9.27 | Photos sent together become one album; an album is one picture on the profile and in Explore, and opens as a masonry window | Owner request 2026-12-30 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z41 | WP-2.10 |
| WP-9.28 | One foreventsPh template for update emails, marked as no-reply | Owner request 2026-12-30 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z43 | WP-9.14 |
| WP-9.30 | Edit profile info shows one section at a time, in tabs | Owner request 2026-12-30 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z44 | WP-2.10 |
| WP-9.31 | Going live needs a profile picture and a cover photo, not 3 photos of work | Owner request 2026-12-30 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z45 | WP-9.12 |
| WP-9.32 | Fixes from the pre-launch audit: inquiry limits per account and guest address, a repeated inquiry or event request is saved once, Ask for offers waits for its lists, the draft Privacy Notice says that event requests go to several suppliers | Owner approval 2026-12-30 (`docs/pre-launch-audit/14_REMEDIATION_REPORT.md`) | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z46 | WP-1.10, WP-2.5 |
| WP-9.33 | The remaining fixes from the pre-launch audit: payment limit and reference check, plan reminders, more emails to suppliers, removal of one package, service or image, All suppliers and Inquiries for admins, sign-up and plan figures | Owner request 2026-12-30 (`docs/pre-launch-audit/15_REMEDIATION_REPORT_2.md`) | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z47 | WP-9.32, WP-4.10 |
| WP-9.34 | Help page with search and links from the pages, waiting times, true texts about emails, errors at the field in the inquiry form | Owner approval 2026-12-31 (`docs/self-service-audit/`, roadmap steps 1 and 2) | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z48 | WP-9.15 |
| WP-9.35 | Reminders by email, one reminder for an unopened inquiry, email for the first unread reply, preview of the profile | Owner approval 2026-12-31 (`docs/self-service-audit/`, roadmap step 3) | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z49 | WP-9.34 |
| WP-9.36 | Search list shows the picture, name, business type and place of a supplier | Owner request 2026-12-31 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z49 | WP-9.8 |
| WP-9.42 | Promo Studio: 51 redesigned templates in three collections; color variations, arrangement, photo tone | Owner request 2027-01-01 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z54 | WP-2.15 |
| WP-9.47 | Supplier cards show one thumbnail per album instead of the newest photos | Owner request 2027-01-01 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z59 | WP-2.10 |
| WP-9.51 | Calendar on the public profile; bookings counted per date for suppliers with several events a day | Owner request 2027-01-01 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z63 | WP-9.50 |
| WP-9.52 | Calendar tab on every public profile, also when no date is marked | Owner request 2027-01-02 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z64 | WP-9.51 |
| WP-9.53 | Optional start time in every form with an event date | Owner request 2027-01-02 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z65 | WP-6.1 |
| WP-9.54 | One look for every form: boxes, labels, help texts, mistakes, checkboxes | Owner request 2027-01-02 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z66 | WP-9.53 |
| WP-9.55 | Release candidate: audit, fixes, independent review, release checklists (`docs/quality/`) | Owner request 2027-01-02 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z67 | WP-9.54 |
| WP-9.56 | Reinstate and publish in one step; a reply in Messages marks the inquiry as responded | Owner decisions 2027-01-02 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z68 | WP-9.55 |
| WP-9.57 | Open code items of the audit: order of services and packages, who blocked a date, message form errors at once, protected daily jobs, payment reference lock | Owner request 2027-01-02 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z69 | WP-9.56 |
| WP-9.58 | Wave 1 of the fresh-eye audit: unanswered support tickets and inquiries keep counting, and an empty Work tab shows the matching suppliers | Owner approval 2027-01-02 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z70 | WP-9.57 |
| WP-9.50 | Supplier availability calendar and search by event date | Owner request 2027-01-01 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z62 | WP-9.20 |
| WP-9.49 | Help page shows one topic at a time | Owner request 2027-01-01 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z61 | WP-9.43 |
| WP-9.48 | Customer and supplier sign-in as one card on real work | Owner request 2027-01-01 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z60 | WP-9.46 |
| WP-9.46 | Sign-in page: real work with its maker beside the form, English Google button | Owner request 2027-01-01 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z58 | ADR-0005 |
| WP-9.45 | Home: Load more button in place of endless scroll | Owner request 2027-01-01 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z57 | WP-2.2c |
| WP-9.44 | Recent searches keep opened suppliers and the right spelling; misspelled searches find the nearest match; price range filter; one border on the header search | Owner request 2027-01-01 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z56 | WP-9.36 |
| WP-9.43 | Help page: topics to jump to, linked answer stands out, larger text, Ask us at the top | Owner request 2027-01-01 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z55 | WP-9.34 |
| WP-9.41 | Fixes from the UX audit; tab bar and app install on phones | Owner request 2027-01-01 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z53 | WP-9.40 |
| WP-9.40 | Supplier slide of the home hero as a fading photo wall | Owner request 2026-12-31 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z52 | WP-9.38 |
| WP-9.39 | Admin page for the home hero: photos, texts, slides on or off, preview | Owner request 2026-12-31 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z51 | WP-9.38 |
| WP-9.38 | Hero on Home for guests: three slides (welcome with the owner's own photos, suppliers, event planner) | Owner request 2026-12-31 | Done in code and tests. Owner check `progress/HANDOFF.md` step 0z50 | WP-2.2c |
| WP-9.37 | Files for the production server: setup, deploy, rollback, backup, restore test, and a GitHub check that builds a throwaway server | Owner request 2026-12-31 | **Written.** Done when the GitHub check "Server setup" is green. A real server waits for OD-01, OD-09 and OD-16 | WP-9.33 |

---

## End-to-end workflows mapped to phases

Blueprint §17 requires "the twelve workflows in master prompt §15", but that list is **not reproduced in the blueprint**. The list below is reconstructed from blueprint §4, §8, §9 and §10 [R] and must be reconciled with the master prompt's list before Phase 1 QA.

| ID | Workflow | Phase |
|---|---|---|
| E2E-01 | Supplier registers, verifies email and creates a draft profile | 1 |
| E2E-02 | Supplier adds categories, service areas, services/packages and portfolio photos within the Free plan limit | 1 |
| E2E-03 | Supplier submits for review; admin approves (or needs-info / rejects with reason); decision audited; supplier published | 1 |
| E2E-04 | Guest searches by category + location (Kabankalan City), opens the profile and gallery; an unpublished supplier is not found | 1 |
| E2E-05 | Guest sends a direct inquiry with consent; honest confirmation; supplier sees it in the inquiry list | 1 |
| E2E-06 | Customer registers, saves favorites, edits settings, exports and deletes the account | 2 |
| E2E-07 | Customer submits a multi-category event request; the request expires after the event date | 2 |
| E2E-08 | Customer and supplier exchange inquiry messages; notifications delivered | 2 |
| E2E-09 | Matching distributes a request to eligible suppliers (caps, N per category); supplier sees limited fields; declines at no cost | 3 |
| E2E-10 | Supplier sends a proposal (contact still hidden); customer compares and accepts or chooses "Share my contact"; contact revealed to that supplier only; "not a booking" message | 3 |
| E2E-11 | Supplier upgrades with manual payment confirmation; entitlements change; downgrade hides excess photos without deleting | 4 |
| E2E-12 | Featured placement appears in a labeled slot without changing organic order | 4 |
| E2E-19 | Someone plans a wedding, adds a supplier and publishes the plan; an admin takes it down and approves the next version; another customer finds it, uses it and changes the copy, while the original stays the same | 6 |

---

## Owner approvals needed per phase

| Phase | Decisions (blueprint §21) and approvals |
|---|---|
| 0 | Approve foundation documents; set git identity (KI-003); OD-17 (GitHub owner and visibility, before any push); OD-18 (Laravel Boost, optional) |
| 1 | OD-02 approved 2026-12-19 (flexible business-activity evidence, admin review, no government ID); OD-03 (guest inquiries), OD-08 (SEO rendering), OD-13 (fonts/logo; provisional allowed), OD-16 (email provider); before any real users or deploy: OD-01 (domain), OD-09 (VPS and object storage), OD-11 (DPO, legal review of terms and privacy), OD-12 (monitoring) |
| 2 | OD-10 (supplier staff accounts), OD-11 privacy review sign-off |
| 3 | OD-15 (lead caps, suppliers per category) |
| 4 | §20.4 validation gate; OD-04 (prices), OD-05 (feature matrix), OD-06 (payment gateway or manual), OD-07 (featured placements); approval to build lead credits, if ever |
| 5 | OD-14 (review eligibility); OD-19 (order of Negros areas after Kabankalan) plus the per-area validation gate |

Always separately approved, in any phase: deploys, git remotes/pushes, destructive database changes, credential changes, real ID/document collection, paid or external services.

---

## Next recommended task

1. **Owner checks with real data** (CLAUDE.md rule 10), listed in `../progress/HANDOFF.md` §5. Start with the Phase 3 loop: steps 0n and 0q to 0v (event request, matching, lead, proposal, shared contact, KPI report). Step 0t needs two real suppliers with the same service.
2. **Launch decisions**, listed in `../progress/HANDOFF.md` §6: domain (OD-01), hosting and storage (OD-09), legal review and privacy contact (OD-11), monitoring (OD-12), mail provider (OD-16).
3. No new feature work package until the checks in step 1 pass, unless the owner decides otherwise.

---

## Change log
| Date | Change |
|---|---|
| 2026-12-19 | First roadmap from blueprint v2.0.2: Phase 0 status recorded (re-verified test counts); Phases 1–5 planned; Free plan tables in WP-1.1; named rate limiters scheduled with their endpoints; contact reveal only after a customer action; expansion limited to Negros. Owner selected XAMPP MariaDB 10.11.20 for local development; Laravel connection and all 29 migrations verified. MySQL 8 remains optional compatibility validation if required by the deployment target. |
| 2026-12-19 | Scope audit: no new features; supplier/admin SPA routes lazy-loaded (KI-004); unused Phase 1 schema frozen; Phase 2–5 DB design and deployment docs marked draft; real-data end-to-end run added before WP-1.11. |
| 2026-12-19 | WP-1.5 completed: supplier service/package CRUD, ownership and suspension enforcement, price rules, minimum package price recalculation, audit events, completeness weights, supplier SPA catalogue, tests and API documentation. Verified: API 101 passed (634 assertions), Pint passed; frontend 60 passed, typecheck/lint/build passed. |
| 2026-12-19 | WP-1.6 completed: private originals, 10 MB / 24 MP validation, MIME checks, queued GD WebP variants, JPEG EXIF orientation and metadata stripping, transactional Free photo cap, supplier portfolio management UI, audit events, upload limiter and tests. Local `public/storage` junction created. |
