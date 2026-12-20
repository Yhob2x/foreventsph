# Handoff — continue foreventsPh development

_Last updated 2026-12-20: **Phase 1 signed off. Phase 2: WP-2.1 checked by the owner; WP-2.2 favorites + Behance-style photo viewer on `main` (pushed; owner check pending); WP-2.2b Explore merged into Home on `main` (owner check pending); WP-2.2c Home laid out like Behance's Explore done in code on branch `wp-2-2c-home-behance-layout` (owner check pending).** Icons switched to Dafyn. Going live still needs OD-11 (legal), OD-01/OD-09 (domain, hosting) and a push/deploy approval._

Read this first, then `CLAUDE.md` (especially working rules 7–10). The governing documents are `MASTER_BLUEPRINT.md`, `docs/UI_UX_GUIDELINES.md`, `docs/adr/` and `docs/DEVELOPMENT_ROADMAP.md`. Product scope is unchanged: Kabankalan City first, then Negros only.

## 0. Goal and what we are building now

**Goal:** ship the Phase 1 MVP for Kabankalan City as fast as possible, without over-engineering (owner, 2026-12-20). Phase 1 = suppliers sign up with Google, build a portfolio-first profile, get verified and published by an admin; guests discover them by category/location and send an inquiry; the supplier sees it in their inbox. No payments, no bookings, Negros only.

**Now:** Phase 1 signed off (2026-12-20). Launch preparation (§6) waits on owner decisions; admin two-factor sign-in is done. The owner then started **Phase 2**: WP-2.1 customer accounts passed the owner's check (2026-12-20). WP-2.2 is on `main` and waits for the owner's check (§5 step 0). WP-2.2b (Explore merged into Home: search pill with a Work | Suppliers switch, Filter panel, `/explore` redirects to `/?view=suppliers`) is on `main` and waits for the owner's check (§5 step 0b). WP-2.2c (Filter side panel, switch inside the search pill, sort, photo chips, uniform grid with endless scroll, fixed footer bar on Home) is done in code on branch `wp-2-2c-home-behance-layout` (§5 step 0c). **Next WPs:** WP-2.3 appreciations and view counts, WP-2.4 "Best of foreventsPh" admin picks.

**Behance reference (copy patterns, never name/logo/assets/text):** the owner's Behance screenshots (2026-12-20) are the reference. The mapping lives in `docs/UI_UX_GUIDELINES.md` §9 (feed, profile) and §11.1 (own-profile editor table). In short:

| Behance | foreventsPh | Where |
|---|---|---|
| Top bar: logo, Explore, search pill, Share Work, avatar | Wordmark, Explore, About, search, **Share work**, avatar menu (one `SiteHeader` for all pages) | `src/components/layout/site-header.tsx` |
| Home/Explore masonry project feed, search pill with Projects/People, Filter | Home masonry feed of real portfolio photos, search pill with **Work \| Suppliers**, **Filter** panel, category chips, Load more (`/explore` redirects here, WP-2.2b) | `src/pages/home.tsx`, `GET /api/v1/portfolio` |
| Profile: banner, round avatar, name, grey "+ Add …" rows, Edit Profile Info, verification card | Same, for the business (cover, logo, tagline, category, location, service areas, website, Verified badge) | `src/pages/supplier/profile.tsx`, `src/components/profile/` |
| Profile tabs Work · Services · … · Your Stats · Drafts | Work · Services · Inquiries │ Verification · Dashboard, all under the same header | `/supplier/{slug}/…` |
| Floating Profile Checklist | Floating checklist from the API completeness score | `src/components/profile/profile-checklist.tsx` |
| Onboarding: account card → interests tiles | Google account card → category tiles | `src/pages/supplier/welcome.tsx` |
| Onboarding: welcome card → creative/hirer/both → topic tiles → "Creating your custom feed" | Welcome card → "I'm planning an event" / "I run an event business" / "I'll do both" → topic tiles with real photos → "Building your feed" → **For you** chip on Home | `src/pages/auth/sign-in.tsx`, `src/pages/topics.tsx`, `PUT /me/interests` |
| Icons | Dafyn (`dafyn` npm, MIT), not Lucide | all of `src/` |
| Not copied | PRO upsells, Adobe Stock, Moodboards, Appreciations, Jobs, likes/views counters | — |

### UI gaps found in the 2026-12-20 sweep (all closed 2026-12-20)

1. ~~No inquiry path without Messenger~~ **Decided 2026-12-20:** a Facebook Page is required to submit and to be public (BR-001); the Direct Inquiry Workflow (Messenger deep link + Clipboard API) stays the only inquiry channel.
2. ~~Home "What + Where" search and "For suppliers" band~~ Fixed: hero search sends `/explore?q=&location=`; band sits before the footer.
3. ~~Phones: no search or About~~ Fixed: search icon (to Explore) and a Menu with Sign in, About, Contact; signed-in menu has About.
4. ~~"Unexpected error." with no retry~~ Fixed: `FormAlert` shows the error reference and a **Try again** button on query errors.
5. ~~Public tabs not in URL; feed card not scrolled to photo~~ Fixed: `/suppliers/{slug}?tab=services|about`; feed cards open `#photo-{id}` (public portfolio items now carry `id`).
6. ~~Phones scroll past the info column on a tab~~ Fixed: the info column is hidden below `lg` while a tab is open.
7. ~~40 px controls~~ Fixed: category chips and footer links are 44 px.
8. Photo upload no longer leaves the profile: **Manage photos** is the Work tab at `/supplier/{slug}/photos`; `/supplier/portfolio` redirects there.

## 1. Current state

Phase 1 MVP (Kabankalan City). The code is complete through WP-1.12; WP-1.11's Terms and Privacy are drafts waiting for OD-11. The real-data run passed and the owner **signed off Phase 1** on 2026-12-20. No push or deployment has been made.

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
| WP-1.11 About, Contact, Terms, Privacy | Draft complete: `/about`, `/contact`; `/terms` and `/privacy` show labeled drafts (2026-12-20). Final text and privacy contact wait for OD-11 | 0db457f + this change |
| KI-015 supplier logo and cover upload | Done (API, profile section, tests) | 51eb2e7 |
| KI-008 Negros locations (PSGC 3Q 2026) | Done: 60 rows seeded, only Kabankalan City active | e7c26ba |
| ADR-0004 Google-only supplier sign-in | Done in code and tests; client id configured locally; first real sign-in not yet confirmed | 3445e9e |
| Uploads 50 MB / 100 MP, originals deleted; HEIC via browser conversion | Done | 3f4bedc, 2b2b315 |
| Behance-style onboarding (account card → category tiles) | Done | cff4dc7 |
| ADR-0005 Behance-style look, feed and profile editor (docs) | Done: guidelines v1.1.0 | f3360f2 |
| WP-1.13 Behance visual refresh (blue, Source Sans 3, pill buttons, header) | Done | 54f6a8a |
| WP-1.14 Behance-style supplier profile and own-profile editor | Done in code and tests; not yet seen with a real supplier | 6055787 |
| WP-1.15 masonry portfolio feed on Home (`GET /portfolio`) | Done; Explore still shows the supplier directory | bf6977a |
| WP-1.14 follow-up: shared top bar, profile at `/supplier/{slug}`, sections as profile tabs, sign-in lands on profile | Done; owner signed in with Google and created a real test business | bda6cbd |
| UX sweep fixes (mobile header overflow, portfolio container, one H1, 4-column feed) and installable PWA | Done; PWA moved forward from WP-5.3 by the owner | see git log |
| WP-1.12 Phase 1 QA (Playwright E2E, accessibility, leakage) | Browser checks done (2026-12-20, owner override: started before the real-data run, kept light). Exit gate still needs the real-data run and owner sign-off | this change |

**Phase 2 (started 2026-12-20):**

| WP | State | Commit |
|---|---|---|
| WP-2.1 customer accounts | Done in code and tests: Google-only customer sign-in (ADR-0006), `/sign-in` onboarding (welcome card → planner/business/both → topics), `/topics` + "For you" feed (`user_category_interests`, `GET /portfolio?categories=`), `/account` (profile, topics, data export, delete), daily `account:purge-deleted`. Not yet tried with a real Google account | bbb0043, acf7d96 |
| Icons: Dafyn replaces Lucide (owner decision) | Done; `dafyn` 0.4.0 pinned, `lucide-react` removed. New shadcn components bring a Lucide import: swap it | 71ff500 |
| Admin two-factor sign-in (launch prep) | Done; the owner set it up on the local admin | c670f2f |
| WP-2.2 favorites, photo viewer, More Like This | Done in code and tests (merged into local `main`): `/me/favorites` API, Save under Message supplier, `/account/saved`, Behance-style `PhotoViewer` from Home feed and profile (More Like This, Copy link, Message, Save, Share), hover details on profile work, `exclude_supplier` feed filter. Spec/plan in `docs/superpowers/` | 8cc4b85…this change |

Commits `9100c45`, `308109b`, `810d27b`, `026a50c`, `c12239c`, `66b1a5b`, `51eb2e7` (KI-015) and `95d33a4` (HANDOFF rewrite) have empty messages. The table above maps them to work packages. New commits must name the WP (CLAUDE.md rule 7).

## 2. KI-015 notes (committed in 51eb2e7)

- API: `POST /api/v1/supplier/businesses/{supplier}/logo` and `/cover` (`BusinessImageController`, `StoreSupplierImageRequest`, `PortfolioService::replaceBusinessImage`). The image rules are shared with portfolio uploads through `StoreSupplierImageRequest::imageRules()`. `ProcessPortfolioImage` now writes variants under the asset's collection folder; portfolio paths are unchanged.
- The business resource returns `logo` and `cover` (`null` or `{ processing_status, url }`).
- Frontend: `src/components/supplier/images-section.tsx` on `/supplier/profile`. The uploads stay disabled until the supplier confirms image rights.
- Known limit: after a replacement, public pages show no logo or cover until the new image is processed (a few seconds with a worker running).

## 3. Latest verification (2026-12-21, WP-2.3)

- API: `php artisan test` **200 passed**; `vendor/bin/pint --test` passed. Two new migrations ran on the local DB with `php artisan migrate` (no reset).
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **176 passed (28 files)**; `npm run build` + prerender passed; `npx playwright test` **44 passed** (E2E-06 also appreciates a photo).
- Browser: Home Work and Suppliers tabs checked in screenshots at 1440 and 360 px with the mocked API.

### Earlier (WP-2.2c)

- API: `php artisan test` **181 passed** (no API change in WP-2.2c).
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **155 passed (25 files)**; `npm run build` + prerender passed (6 routes); `npx playwright test` **44 passed** (E2E-04 checks the fixed footer bar).
- Browser: Home checked in screenshots at 1440 and 360 px with the mocked API (Filter panel open).

### Earlier (WP-2.2b)

- API: `php artisan test` **179 passed**; `vendor/bin/pint --test` passed. No migration.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **141 passed (25 files)**; `npm run build` + prerender passed (6 routes, no `/explore`); `npx playwright test` **44 passed** (E2E-04 now searches on Home and switches to Suppliers).

### Earlier (WP-2.2)


- API: `php artisan test` **175 passed**; `vendor/bin/pint --test` passed. Local DB migrated (`favorites`, additive; 37 migrations).
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **135 passed (24 files)**; `npm run build` + prerender passed; `npx playwright test` **44 passed** (E2E-06 save flow, `/account/saved` layout).
- Browser: viewer checked in screenshots at 1440 and 360 px against the real local API.
- Review fixes: guest Save now survives sign-in and onboarding (`safeCustomerRedirect` had refused `/suppliers/…`), viewer focus trap and focus return, honest Copy link, Home viewer keyed by photo id. Deferred minors: concurrent PUT may 500 (`insertOrIgnore`), overlapping save/unsave flicker, soft-deleted saved supplier hidden from Saved, Save button double state for screen readers, `/me/favorites` unpaginated.
- Browser: topic picker, "Building your feed" overlay, For you chip and supplier profiles checked in screenshots at 1440/360 px with the mocked API.
- Real data (Phase 1 run): Google sign-in, uploads with the queue worker, admin publish/verify and a guest inquiry all worked. Never run: a customer sign-in with a real Google account.
- Dev tip: if a page goes blank or loses its header after edits, Vite served a stale module; touch the file or hard-refresh (Ctrl+F5).

## 4. Local environment

- XAMPP MariaDB 10.11.20 on 127.0.0.1:3306, database `foreventsph`. All 36 migrations have run (the latest, `2026_12_20_200000_create_user_category_interests_table`, is additive). Do not use the MySQL 8 service on port 3307.
- API: `php artisan serve` from `foreventsph-api/` (http://localhost:8000). Frontend: `npm run dev` from `foreventsph-frontend/` (http://localhost:5173). Use `localhost` for both, not `127.0.0.1`: Google sign-in needs an authorized origin, and the Sanctum session cookie needs the SPA and API on the same host.
- `QUEUE_CONNECTION=database`. `composer dev` (in `foreventsph-api/`) starts the API on port 8000 **and** the queue worker that processes portfolio, logo and cover images; Ctrl+C stops both. Without the worker, photos stay "Processing". Restart `php artisan serve` after pulling 2026-12-20: it now keeps Windows `TEMP`/`TMP`, without which every upload failed with "Cannot reach the foreventsPh server". No worker is left running. Uploads accept up to 50 MB / 100 MP; the worker compresses to WebP and deletes the original.
- The local php.ini (find it with `php --ini`) was raised to `upload_max_filesize = 50M`, `post_max_size = 55M` on 2026-12-20. Restart `php artisan serve` after php.ini changes.
- `public/storage` is a Windows junction to `storage/app/public`. Private originals stay in `storage/app/private`.
- PHP 8.4 with GD and intl. The EXIF extension is absent; the pipeline parses JPEG orientation itself.
- Run the frontend tests from PowerShell. Git Bash Vitest once failed to find the suite.
- A local admin exists (created with owner approval) and has two-factor sign-in on. More admins: the owner runs `php artisan app:create-admin <email> --super`, which asks for the password interactively. Lost authenticator: `php artisan app:reset-admin-two-factor <email>`. Never print or commit passwords.
- Locations: 60 Negros rows from the official PSGC 3Q 2026 datafile are seeded (`database/seeders/data/psgc-negros.csv`, KI-008 resolved). Only Kabankalan City is active.

## 5. Next steps (in order)

0. **WP-2.2 owner check:** sign in as a customer, click a Home feed photo: the viewer opens in place. Try More Like This, Copy link, Message, Save, Share. Open **Saved** from the avatar menu. On a profile, check Save under Message supplier and the hover details on Work.
0b. **WP-2.2b owner check:** open http://localhost:5173/. Search "photo": the photo feed narrows. Click **Suppliers**: the supplier list shows with the same search. Open **Filter**, pick a location or tick Verified, Apply: the button shows the count. Open http://localhost:5173/explore: it lands on the Suppliers tab. Then decide on merging the branch into `main`.
0c. **WP-2.2c owner check:** on branch `wp-2-2c-home-behance-layout`, open http://localhost:5173/. Click **Filter**: the left panel opens; pick a category or tick Verified and the grid changes at once; Escape closes it. Check the photo chips, the Sort menu (Suppliers tab), Personalize your feed (signed in), and scroll down: more work loads by itself and the footer bar stays at the bottom. Then decide on merging the branch into `main`.
0d. **WP-2.3 owner check:** on branch `wp-2.3-appreciations-and-cards`, run `php artisan migrate` (adds two tables and two counters; no reset). Sign in as a customer, open a Home photo and click **Appreciate**: the button turns blue and the count shows on the card. Open the **Suppliers** tab: each card shows four photos, the logo, badges, the real totals and **Message**. Then decide on merging the branch into `main`.
0a. ~~**WP-2.1 owner check:**~~ passed 2026-12-20. with `composer dev` and Vite running, open http://localhost:5173/sign-in in a private window and sign in with a Google account that is not the supplier account. Accept the terms, choose "I'm planning an event", pick topics, and check the **For you** feed. Then try **Account settings** (save a mobile number, Download my data). Deleting a test account is safe; it cannot sign in again and is anonymized after 30 days. Supplier accounts cannot be deleted from the page. Next WP after the check: WP-2.2 favorites.
1. **Phase 1 signed off (2026-12-20).** The real-data run passed on 2026-12-20 with the owner's real supplier and a local admin:
   - Google sign-in, then the profile was built (logo, cover, portfolio, services, packages).
   - Submitted for review; the admin published the business. Evidence was submitted and the admin verified it (audit `supplier.verification.verified`).
   - A guest search by Photography + City of Kabankalan, with and without `verified=1`, finds the business.
   - Inquiries were sent to Messenger and appear in the supplier's Inquiries tab.
   - Defects fixed during the run: uploads on Windows (`TEMP`/`TMP`), logo/cover status not refreshing, price wording, the service picker and optional message, professional Messenger text, and the website pasted into the slug field.
   - Tip: in **Verification review**, click the submission card first. The decision buttons appear in the right-hand panel.
2. **WP-1.12 (done, light by owner choice):** `npm run test:e2e` runs E2E-01…E2E-05 and layout checks in Edge at 1440 and 360 px with a mocked API (`tests/e2e/`). Server-side steps and leakage are covered by `php artisan test`. Owner decision 2026-12-20: keep QA light; the admin judges supplier identity by hand during verification. Add to `tests/e2e/phase1.pw.ts`, not new per-WP scripts.
3. **WP-1.11 remainder**: when OD-11 is decided, replace the draft text in `src/pages/legal.tsx` with the approved text, remove the draft notice, and add the privacy (DPO) contact to `/contact`, Terms and Privacy.

## 6. Launch preparation (owner chose this over Phase 2, 2026-12-20)

Already done and launch-ready: Google sign-in, profiles, uploads with the queue worker, admin publish/verify with audit, public discovery and feed, the Messenger inquiry flow, installable PWA, draft legal pages, and the daily evidence purge (`bootstrap/app.php`).

**Owner decisions needed first (they unblock the build work):**
1. **OD-09 hosting + OD-01 domain.** Needs PHP 8.4 with `gd`/`intl`, MySQL 8 or MariaDB, a long-running queue worker, a cron for `schedule:run`, HTTPS, and storage for images (local disk or S3-compatible). A small VPS fits; plain shared hosting struggles with the queue worker.
2. **OD-11 legal.** A lawyer reviews `/terms`, `/privacy` and the consent text (`draft-v1`). Name a privacy (DPO) contact.
3. **OD-16 mail provider.** Only admin password reset uses email at launch (suppliers use Google; inquiries use Messenger).
4. **Approvals:** inquiry limits (5/hour per IP, 3/day per contact per supplier), `/about` copy, and the real admin email.
5. **KI-009:** allow the Have I Been Pwned password check (external call; it only affects admin passwords).

**Build work Claude can do once approved:**
- ~~Admin two-factor sign-in (TOTP)~~ **Done 2026-12-20.** Setup at `/admin/two-factor`; required for admins when `ADMIN_TWO_FACTOR_REQUIRED` is on (default in production); lockout fix `php artisan app:reset-admin-two-factor {email}`. The owner should set it up once on the local admin to try it.
- **Production setup for the chosen host:** env template, `IDENTIFIER_HASH_KEY` and other secrets set on the server (KI-010), Sanctum/CORS/session domain, queue worker and cron, backups, `/api/v1/health` monitoring (OD-12).
- **Swap in the approved legal text** and the privacy contact (WP-1.11 remainder).
- **First real suppliers:** onboard a few Kabankalan suppliers with real data; never seed fabricated ones.

## 7. Rules that matter most

- Build only for the current WP. Unused Phase 1 schema is frozen: `content_reports`, `platform_settings` (rule 8). `user_profiles` (WP-2.1, only `mobile_number`) and `users.two_factor_*` (admin 2FA) are now in use.
- Per WP, update only HANDOFF, CHANGELOG, API docs (when endpoints change) and the roadmap row (rule 9). The Phase 2–5 database design and the deployment doc beyond local setup are drafts.
- Laravel: thin controllers, Form Requests, Resources with explicit allowlists, services with transactions and supplier row locks, AuditLogger with no personal data. Private routes use `{supplier:ulid}` + `SupplierPolicy`; public routes use slugs. Never expose sequential IDs.
- React: HTTP through `@/lib/api`, Zod, TanStack Query, React Hook Form, and the existing `FormAlert`, `SectionCard` and `SavedNote`.
- Tests use synthetic fixtures only. Never insert fabricated suppliers into the real database.
- Get explicit owner approval before deploying, pushing, destructive DB work (never `migrate:fresh`, reset or rollback), creating accounts or credentials, using paid/external services, or handling real customer data.
