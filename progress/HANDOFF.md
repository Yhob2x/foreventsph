# Handoff — continue foreventsPh development

_Last updated 2026-12-23: **WP-0.9** (GitHub Actions checks in `.github/workflows/ci.yml`; browser tests made reliable) is done in code on branch `wp-0.9-ci`, worktree `foreventsph-wp-ci`; **not pushed, so the workflow has never run on GitHub** (owner approval needed). Before that: **Admin UI polish (owner request) is done, committed and pushed on `main` (`025ac66`); owner look pending (sign in at `/admin/login`, no migration; see the changelog).** Before that: **Branch `wp-2.11-content-reports` (WP-2.5 to WP-3.6) is merged into `main` (`7cdbd7c`) and pushed to `origin`; the branch and its worktree `foreventsph-wp` are deleted.** Where the notes below say "on branch `wp-2.11-content-reports`" or "in the worktree `foreventsph-wp`", that work is now on `main`; run owner checks from the main checkout. Worktree `foreventsph-qa` and branch `wp-2.9-phase2-qa` (already merged) are deleted too; only `main` remains. Next: owner real-data checks (§5 steps 0k–0v), Phase 2 exit gate (owner check + OD-11 privacy sign-off), Phase 3 exit gate (owner check + lead-quality review), confirm the provisional defaults in §1. Before that: **WP-3.6** (Phase 3 QA: matching rules mapped to tests plus fairness spread and Manila cap-month tests; contact-harvesting matrix; fixes: "no response data" ranks as a neutral 0.5 (**provisional default, owner to confirm 2026-12-23**), all analytics and cap dates in Asia/Manila (`App\Support\LocalDate`), an account deletion request expires the customer's leads at once, the proposal comparison no longer makes `/account/event-requests` scroll sideways; `docs/qa/PHASE_3_QA.md`) is done in code on branch `wp-2.11-content-reports`. **Phase 3 exit gate: code complete; owner real-data check + lead-quality review pending** (§5 step 0v; owner override of rule 10; consolidated provisional defaults in §1). **WP-3.5** ("Most viewed" supplier sort from nightly `suppliers:refresh-views`; response rate over 90 days from 5 inquiries + leads, in relevance and on the supplier dashboard only once the sample is met; supplier dashboard lead cards; admin **KPI report** `/admin/kpis`; `search_logs` kept 90 days; **BR-275/BR-276 provisional defaults, owner to confirm** (§5 step 0u)) is done in code on branch `wp-2.11-content-reports`; owner real-data check pending (§5 step 0u, needs `php artisan migrate`; owner override of rule 10). **WP-3.4** (customer compares proposals per service, accepts one (not a booking or payment) or chooses "Share my contact"; only that supplier then sees the customer's account name, email and mobile; consent wording version and time recorded; **BR-187/BR-188 provisional defaults, owner to confirm** (§5 step 0t)) is done in code on branch `wp-2.11-content-reports`; owner real-data check pending (§5 step 0t, needs `php artisan migrate` and `php artisan db:seed --class=ConsentTextSeeder`; owner override of rule 10). **WP-3.3** (proposals: supplier writes, sends and withdraws one proposal per lead from the Leads tab; server-computed totals; customer sees proposals per service under the event request, opens one (viewed) and may decline; daily `proposals:expire`; lead notes shown to suppliers mask emails and phone numbers; accept and contact reveal are WP-3.4) is done in code on branch `wp-2.11-content-reports`; owner real-data check pending (§5 step 0s, needs `php artisan migrate`; owner override of rule 10). **WP-3.2** (lead inbox: supplier Leads tab with limited fields only, viewed on open, free decline, leads expire when the request is no longer live; `lead_matches` records every candidate with its reason, closing WP-3.1's gap) is done in code on branch `wp-2.11-content-reports`; owner real-data check pending (§5 step 0r, needs `php artisan migrate`; owner override of rule 10). **WP-3.1** (matching engine and lead distribution; Phase 3 started by the owner before the Phase 2 owner check, owner override of rule 10; **OD-15 decided**: 5 suppliers per category, 20 leads per supplier per calendar month, both admin-editable in `platform_settings`) is done in code on branch `wp-2.11-content-reports`; owner real-data check pending (§5 step 0q, needs `php artisan migrate` and `php artisan db:seed --class=PlatformSettingSeeder`). **WP-2.9** (Phase 2 QA: leakage tests for every Phase 2 endpoint, export now includes notifications and filed reports, purge clears the reporter email, E2E-06 delete flow and E2E-08) is done in code on branch `wp-2.11-content-reports`. **Phase 2 exit gate: code complete; owner real-data check + OD-11 privacy sign-off pending** (`docs/qa/PHASE_2_QA.md` §2 lists the open findings). **WP-2.7** (in-app notifications only, no email; bell in the header, `/account/notifications`) is done in code on branch `wp-2.11-content-reports`; owner real-data check pending (§5 step 0o, no migration; owner override of rule 10). **WP-2.5** (event requests: capture, cancel, daily expiry, admin follow-up; PRD Q-03 decided) is done in code on branch `wp-2.11-content-reports`; owner real-data check pending (§5 step 0n, needs `php artisan migrate`; owner waived rule 10 for this WP). **WP-2.13** (album tags, service/package specs, before/after albums, catalog grid and menu list) is done in code on branch `wp-2.11-content-reports` and waits for the owner's check (§5 step 0m, needs `php artisan migrate` and `CategoryAttributeSeeder`). **WP-2.12** (category details, guests and `attr` filters, profile presentation) is done in code on the same branch and waits for the owner's check (§5 step 0l, needs `php artisan migrate` and two seeders). Earlier, 2026-12-22: **foreventsPh is now one Laravel app with React pages through Inertia (ADR-0007), merged into `main` and pushed (`1bcab60`).** Before that: Phase 1 signed off; Phase 2 WP-2.1 checked; WP-2.2, WP-2.2b, WP-2.2c and WP-2.3 are on `main` and wait for the owner's check (§5). **WP-2.3a** (UX and trust fixes from the 2026-12-22 audit) is done in code on branch `audit-fixes` and waits for the owner's check (§5 step 0e). **WP-2.4** ("Best of foreventsPh" admin picks) is done in code on the same branch (§5 step 0f, needs `php artisan migrate`). **WP-2.8** (supplier dashboard numbers; the owner moved it ahead of WP-2.5–2.7) is done in code on the same branch (§5 step 0g, needs `php artisan migrate`). Going live still needs OD-11 (legal), OD-01/OD-09 (domain, hosting) and a push/deploy approval._

Read this first, then `CLAUDE.md` (especially working rules 7–10). The governing documents are `MASTER_BLUEPRINT.md`, `docs/UI_UX_GUIDELINES.md`, `docs/adr/` and `docs/DEVELOPMENT_ROADMAP.md`. Product scope is unchanged: Kabankalan City first, then Negros only.

## Monolith migration (2026-12-22, on `main`)

The owner approved converting the two apps into one traditional Laravel app (ADR-0007): app at the repo root, React pages through Inertia, hybrid data loading, no SSR. Commits: stage 0 `94dfbd3` (ADR), stages 1–4 `9bfd3f9` (Laravel at root, pages through Inertia, server-side guards and meta tags), stage 5 `58c30b8` (Fortify sign-in, 2FA, password reset), stage 6 `3292f56` (PWA from Laravel), stage 7 `8b52429` (Playwright against the real app), stage 8 (old `foreventsph-frontend/` removed, CORS/`FRONTEND_URL` retired, docs).

- What changed for users: nothing intended. URLs, pages and API stay; sign-in, 2FA and reset now post to Fortify's `/login`, `/two-factor-challenge`, `/forgot-password`, `/reset-password`, `/logout`. Unpublished suppliers return a real 404 ("Page not found").
- Data: one additive migration, `2026_12_22_120000_convert_two_factor_secrets_for_fortify` (re-encrypts admin 2FA secrets in Fortify's format; ran locally, the local admin's codes still work). DB backup before the move: `foreventsph-before-monolith-2026-12-22.sql` in the local backups folder.
- Found by running E2E for real: the Saved list sent `{}` for unloaded relations and the app showed "No longer available" (WP-2.2 bug), fixed in `FavoriteController`.
- Merged into `main` (fast-forward) and pushed to `origin` on 2026-12-22; the `monolith-inertia` branch was deleted. Rollback: commit `b2b1a1a` has the two-app layout.
- **Owner actions:** (1) In Google Cloud console, add `http://localhost:8000` as an authorized JavaScript origin of the OAuth client (Google sign-in now runs on :8000). (2) Real-data check with `composer dev`: Google sign-in (supplier and customer), admin sign-in with the authenticator code, a photo upload processed by the worker, a guest inquiry.
## 0. Goal and what we are building now

**Goal:** ship the Phase 1 MVP for Kabankalan City as fast as possible, without over-engineering (owner, 2026-12-20). Phase 1 = suppliers sign up with Google, build a portfolio-first profile, get verified and published by an admin; guests discover them by category/location and send an inquiry; the supplier sees it in their inbox. No payments, no bookings, Negros only.

**Now:** Phase 1 signed off (2026-12-20). Launch preparation (§6) waits on owner decisions; admin two-factor sign-in is done. The owner then started **Phase 2**: WP-2.1 customer accounts passed the owner's check (2026-12-20). WP-2.2 is on `main` and waits for the owner's check (§5 step 0). WP-2.2b (Explore merged into Home: search pill with a Work | Suppliers switch, Filter panel, `/explore` redirects to `/?view=suppliers`) is on `main` and waits for the owner's check (§5 step 0b). WP-2.2c (Filter side panel, switch inside the search pill, sort, photo chips, uniform grid with endless scroll, fixed footer bar on Home) and WP-2.3 (appreciations and view counts) are on `main` and wait for the owner's check (§5 steps 0c, 0d). WP-2.3a and WP-2.4 ("Best of foreventsPh" admin picks) are on branch `audit-fixes` (§5 steps 0e, 0f).

**Behance reference (copy patterns, never name/logo/assets/text):** the owner's Behance screenshots (2026-12-20) are the reference. The mapping lives in `docs/UI_UX_GUIDELINES.md` §9 (feed, profile) and §11.1 (own-profile editor table). In short:

| Behance | foreventsPh | Where |
|---|---|---|
| Top bar: logo, Explore, search pill, Share Work, avatar | Wordmark, Explore, About, search, **Share work**, avatar menu (one `SiteHeader` for all pages) | `resources/js/components/layout/site-header.tsx` |
| Home/Explore masonry project feed, search pill with Projects/People, Filter | Home masonry feed of real portfolio photos, search pill with **Work \| Suppliers**, **Filter** panel, category chips, Load more (`/explore` redirects here, WP-2.2b) | `resources/js/pages/home.tsx`, `GET /api/v1/portfolio` |
| Profile: banner, round avatar, name, grey "+ Add …" rows, Edit Profile Info, verification card | Same, for the business (cover, logo, tagline, category, location, service areas, website, Verified badge) | `resources/js/pages/supplier/profile.tsx`, `resources/js/components/profile/` |
| Profile tabs Work · Services · … · Your Stats · Drafts | Work · Services · Inquiries │ Verification · Dashboard, all under the same header | `/supplier/{slug}/…` |
| Floating Profile Checklist | Floating checklist from the API completeness score | `resources/js/components/profile/profile-checklist.tsx` |
| Onboarding: account card → interests tiles | Google account card → category tiles | `resources/js/pages/supplier/welcome.tsx` |
| Onboarding: welcome card → creative/hirer/both → topic tiles → "Creating your custom feed" | Welcome card → "I'm planning an event" / "I run an event business" / "I'll do both" → topic tiles with real photos → "Building your feed" → **For you** chip on Home | `resources/js/pages/auth/sign-in.tsx`, `resources/js/pages/topics.tsx`, `PUT /me/interests` |
| Icons | Dafyn (`dafyn` npm, MIT), not Lucide | all of `resources/js/` |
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
| WP-2.2 favorites, photo viewer, More Like This | Done in code and tests (on `main`): `/me/favorites` API, Save under Message supplier, `/account/saved`, Behance-style `PhotoViewer` from Home feed and profile (More Like This, Copy link, Message, Save, Share), hover details on profile work, `exclude_supplier` feed filter. Spec/plan in `docs/superpowers/` | 8cc4b85…this change |
| WP-2.2b, WP-2.2c, WP-2.3 | Explore merged into Home; Behance Explore layout; appreciations and view counts. On `main` | see git log |
| WP-2.3a UX and trust fixes (2026-12-22 audit) | Done in code and tests on branch `audit-fixes`; owner check pending (§5 step 0e). Supplier-hidden photos no longer count toward the photo cap (owner decision 2026-12-22) | see git log |
| WP-2.4 "Best of foreventsPh" | Done in code and tests on branch `audit-fixes`; owner check pending (§5 step 0f). Migration `2026_12_22_130000_add_curation_to_portfolio_items` (additive) | f546e09 |
| WP-2.8 Supplier dashboard numbers | Done in code and tests on branch `audit-fixes`; owner check pending (§5 step 0g). Moved ahead of WP-2.5–2.7 (owner, AUD-3). Migrations `2026_12_22_140000_create_supplier_profile_views_table` and `2026_12_22_140001_create_supplier_daily_stats_table` (additive); rollups kept 13 months (AUD-4) | f110f59 |
| WP-2.10 Event albums and video links | Done in code and tests on branch `audit-fixes-2`; owner check pending (§5 step 0h). Owner decisions AUD-1 (albums), AUD-2 (Free seed 6 → 12, OD-05 partly decided), CAT-3 (video links count toward the cap). Migrations `2026_12_22_150000_add_category_service_layout_to_portfolio_albums` (additive) and `2026_12_22_150001_raise_free_plan_portfolio_photos_to_twelve` (data, only where the value is still 6). MASTER_BLUEPRINT §2.3/§10.2 still show 6; CHANGELOG records the change | see git log |
| WP-2.6 Customer inquiry history | Done in code and tests on branch `audit-fixes-2`; owner check pending (§5 step 0i). Inquiry messages (chat) not built. Migration `2026_12_22_160000_add_customer_user_id_to_supplier_inquiries` (additive). **Q-05 decided by the owner 2026-12-22:** the supplier keeps the inquiry, `account:purge-deleted` clears the account link, the 30-day anonymization still applies; **OD-11 legal review must confirm this before launch** | see git log |
| WP-2.11 Content reports | Done in code and tests; merged into `main` (`7cdbd7c`); owner check pending (§5 step 0k). Owner approved R-6 and unfreezing `content_reports`; no migration | see git log |
| WP-2.12 Category details, filters and presentation | Done in code and tests on the same branch; owner check pending (§5 step 0l). Owner decisions 2026-12-23: **CAT-1** gowns and attire = a specialty under Rentals (no own category); **CAT-2** WP-2.12 approved; **CAT-3** video links count toward the cap (built in WP-2.10); **CAT-4** the proposed specialty and attribute lists are admin-editable seeds. Migration `2026_12_23_100000_create_category_attributes_tables` (additive; ran on the local DB with both seeders). Album-scope details, service/package specs and `pairs` layout stay WP-2.13 | see git log |
| WP-2.13 Catalog specs, album tags and before/after | Done in code and tests on the same branch; owner check pending (§5 step 0m). Owner approved WP-2.13 and the proposed attribute lists (CAT-4). Migration `2026_12_23_110000_create_album_tags_and_offering_specs` (additive; ran on the local DB with `CategoryAttributeSeeder`: 30 details, 86 choices, 7 of them album/service/package scope; no values). **OD-11 legal item:** the upload rights checkbox now also states consent from the people shown (before/after clients, guests); a lawyer must confirm the wording | see git log |
| WP-2.5 Event requests | Done in code and tests on the same branch; owner real-data check pending (§5 step 0n; owner override of rule 10). **PRD Q-03 decided by the owner 2026-12-23:** the request is saved, the customer sees "Request received" and its status in Account, admins see the list and follow up by hand, **no supplier sees requests until Phase 3 matching**. Migration `2026_12_23_120000_create_event_requests_tables` (additive; ran on the local DB). Daily `event-requests:expire`. BR-291 12-month anonymization for live accounts deferred (`shortcut:` in `PurgeDeletedAccounts`) | see git log |
| WP-2.7 In-app notifications | In-app part done in code and tests on the same branch; owner real-data check pending (§5 step 0o; owner override of rule 10). No email (OD-16 open; WP-2.7a admin email unchanged). Uses the existing `notifications` table (no migration); daily `model:prune` retention 90/180 days | see git log |
| WP-2.9 Phase 2 QA | Part 1 (favorites fixes, first leakage test, QA record) merged into `main`; part 2 done in code and tests on the same branch (owner override of rule 10; §5 step 0p). Fixed: export lacked notifications and filed content reports; purge kept the reporter email on filed reports. No migration. **Phase 2 exit gate: code complete; owner real-data check + OD-11 privacy sign-off pending.** Open findings for OD-11 in `docs/qa/PHASE_2_QA.md` §2 | see git log |

**Phase 3 (started 2026-12-23, owner override of rule 10 and of the Phase 2 exit gate):**

| WP | State | Commit |
|---|---|---|
| WP-3.1 Matching engine and lead distribution | Done in code and tests; merged into `main` (`7cdbd7c`); owner real-data check pending (§5 step 0q). **OD-15 decided by the owner 2026-12-23:** 5 suppliers per requested category, 20 matched leads per supplier per calendar month, both admin-editable; `platform_settings` is now in use (owner approved). Migration `2026_12_23_130000_create_lead_distributions_table` (additive; ran on the local DB, `PlatformSettingSeeder` too). One lead per (request, supplier). Not built: `lead_matches`, daily cap, supplier lead inbox (WP-3.2; lead notices link to `/supplier/leads`, which opens the dashboard until then). `lead_matches` gap closed by WP-3.2 | see git log |
| WP-3.3 Proposals and proposal items | Done in code and tests on the same branch; owner real-data check pending (§5 step 0s; owner override of rule 10). Migration `2026_12_23_160000_create_supplier_proposals_tables` (additive: `supplier_proposals`, `proposal_items`, `lead_distributions.responded_at`; ran on the local DB). Lead-scoped API (`PUT/POST …/leads/{ulid}/proposal[/send|/withdraw]`, `GET /me/event-requests/{ulid}/proposals`, `GET /me/proposals/{ulid}`, `POST …/decline`). Lead state `responded` added. Lead notes and decline reasons mask contact details on output. Not built: accept/compare/"Share my contact" (WP-3.4), proposals for inquiries, email | see git log |
| WP-3.4 Proposal comparison, acceptance and "Share my contact" | Done in code and tests on the same branch; owner real-data check pending (§5 step 0t; owner override of rule 10). Migration `2026_12_23_170000_add_contact_share_and_proposal_acceptance` (additive: contact-share columns on `lead_distributions` per DATABASE_DESIGN plus `contact_share_consent_text_id`, `supplier_proposals.accepted_at`; ran on the local DB with `ConsentTextSeeder` for the new `proposal.share_contact_with_supplier` wording). `POST /me/proposals/{ulid}/accept`, `POST /me/event-requests/{ulid}/share-contact`; supplier lead `shared_contact`; export `contact_shares`. **Provisional defaults, owner to confirm:** BR-188 one accepted proposal per requested service per request (no undo); BR-187 no withdraw after acceptance. Not built: undo, choosing which contact fields to share, inquiry proposals, email | see git log |
| WP-3.5 Lead and profile analytics; admin KPI reports | Done in code and tests on the same branch; owner real-data check pending (§5 step 0u; owner override of rule 10). Migration `2026_12_23_180000_add_response_rate_and_search_logs` (additive: `suppliers.response_rate`, `response_sample`, index on `views_30d`; `search_logs`; ran on the local DB). `suppliers.views_30d` is now in use. Nightly `suppliers:refresh-views` (00:15 Asia/Manila). `sort=most_viewed`; supplier stats gain `leads` and `response_rate`; `GET /admin/kpis?days=30\|90` (`analytics.platform`). **Provisional defaults, owner to confirm:** BR-275 window 90 days, minimum sample 5 inquiries + leads; BR-276 `search_logs` 90 days. Not built: CSV export, search → profile click-through, unique visitors, Phase 4 business KPIs | see git log |
| WP-3.2 Lead inbox and status tracking | Done in code and tests on the same branch; owner real-data check pending (§5 step 0r; owner override of rule 10). Migration `2026_12_23_150000_create_lead_matches_and_lead_inbox_columns` (additive plus `sent` → `delivered` rename; ran on the local DB, which had no leads). Lead states `delivered`, `viewed`, `declined`, `expired` (DATABASE_DESIGN names). Supplier sees §8.5 fields only: event type, date, town, guests, budget band (placeholder bands, BR-172 TBD), requested services, notes. Customer sees a declined count only. Not built: proposals/`responded` (WP-3.3), contact reveal (WP-3.4), daily cap, admin invalidate | see git log |
| WP-3.6 Phase 3 QA | Done in code and tests on the same branch; owner real-data check and lead-quality review pending (§5 step 0v; owner override of rule 10). No migration. Record: `docs/qa/PHASE_3_QA.md`. Fixes: relevance orders by `COALESCE(response_rate, 0.5)` (**provisional default, owner to confirm 2026-12-23**); `App\Support\LocalDate` (Asia/Manila) for stat dates, search-log dates, dashboard/KPI periods, the nightly window, the monthly cap, and event-date / proposal `valid_until` validation and expiry; `AccountController::destroy` cancels live event requests so leads and pending proposals expire at the deletion request; `min-w-0` on the proposal comparison wrappers (page no longer scrolls sideways). Accepted: stale `lead_matches` rows are the last run's snapshot. **Phase 3 exit gate: code complete; owner real-data check + lead-quality review pending** | see git log |

**Phase 3 provisional defaults and open decisions (owner to confirm; consolidated 2026-12-23, WP-3.6):**

| Item | Provisional default | Set in |
|---|---|---|
| OD-15 (decided, owner 2026-12-23) | 5 suppliers per category, 20 leads per supplier per calendar month (Manila month), admin-editable | WP-3.1 |
| BR-153 daily lead cap | Not built (OD-15 set only the monthly cap) | WP-3.1 |
| BR-172 budget bands shown to suppliers | Placeholder bands, boundaries TBD | WP-3.2 |
| BR-187 withdraw after acceptance | Not allowed | WP-3.4 |
| BR-188 accepted proposals per service per request | One, no undo | WP-3.4 |
| BR-275 response rate | 90-day window, shown and ranked from 5 inquiries + leads | WP-3.5 |
| BR-276 `search_logs` retention | 90 days | WP-3.5 |
| Ranking with no response data | Neutral 0.5 (between measured rates) | WP-3.6 |
| OD-11 consent wordings | `proposal.share_contact_with_supplier` draft-v1, event-request consent: legal review pending | WP-2.5, WP-3.4 |

Commits `9100c45`, `308109b`, `810d27b`, `026a50c`, `c12239c`, `66b1a5b`, `51eb2e7` (KI-015) and `95d33a4` (HANDOFF rewrite) have empty messages. The table above maps them to work packages. New commits must name the WP (CLAUDE.md rule 7).

## 2. KI-015 notes (committed in 51eb2e7)

- API: `POST /api/v1/supplier/businesses/{supplier}/logo` and `/cover` (`BusinessImageController`, `StoreSupplierImageRequest`, `PortfolioService::replaceBusinessImage`). The image rules are shared with portfolio uploads through `StoreSupplierImageRequest::imageRules()`. `ProcessPortfolioImage` now writes variants under the asset's collection folder; portfolio paths are unchanged.
- The business resource returns `logo` and `cover` (`null` or `{ processing_status, url }`).
- Frontend: `resources/js/components/supplier/images-section.tsx` on `/supplier/profile`. The uploads stay disabled until the supplier confirms image rights.
- Known limit: after a replacement, public pages show no logo or cover until the new image is processed (a few seconds with a worker running).

## 3. Latest verification (2026-12-23, WP-0.9)

- Run in the worktree `foreventsph-wp-ci` on branch `wp-0.9-ci` (own `vendor` and `node_modules`), Windows, PHP 8.5.12, Node 24. No migration, no application code.
- `php artisan test` **394 passed**; `vendor/bin/pint --test`, `npm run lint`, `npm run typecheck`, `npm run build` passed; `npm test` **263 passed**; actionlint 1.7.12 clean.
- `npm run test:e2e` **88 passed**, three full runs in a row with the final setup (1.1m, 51.5s, 1.0m; the third with CI=1). Before the fix the same machine gave 84 passed, 4 failed.
- Not done: the workflow on GitHub, PHP 8.4 and Linux (first push shows all three).

### Earlier (2026-12-23, WP-3.6)

- Run in the worktree `foreventsph-wp` on branch `wp-2.11-content-reports` (own `vendor`). No migration.
- API: `php artisan test` **394 passed** (6236 assertions; adds `LeadMatchingApiTest` +2, `AnalyticsApiTest` +2, `LeadInboxApiTest` +1, `Phase3LeakageApiTest` +1, `EventRequestsApiTest` +1 Manila-day boundary); `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **256 passed (40 files)**; `npm run build` passed; `npm run test:e2e` **88 passed** (adds E2E-10 (WP-3.6) "Share my contact" with layout checks).
- Not done: no real-data run, no lead-quality review (owner check §5 step 0v).

### Earlier (2026-12-23, WP-3.5)

- Run in the worktree `foreventsph-wp` on branch `wp-2.11-content-reports` (own `vendor`). Migration `2026_12_23_180000_…` ran on the local MariaDB.
- API: `php artisan test` **387 passed** (6118 assertions; adds `AnalyticsApiTest` 11); `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **256 passed (40 files)**; `npm run build` passed; `npm run test:e2e` **86 passed** (adds the `/admin/kpis` layout check).
- Not done: no real-data run (owner check §5 step 0u); `suppliers:refresh-views` not run against the local DB.

### Earlier (2026-12-23, WP-3.4)

- Run in the worktree `foreventsph-wp` on branch `wp-2.11-content-reports` (own `vendor`). Migration `2026_12_23_170000_…` ran on the local MariaDB (CHECK included); `ConsentTextSeeder` re-run (adds one wording, never edits).
- API: `php artisan test` **376 passed** (6001 assertions; adds `ContactShareApiTest` 8, `Phase3LeakageApiTest` +2); `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **250 passed (39 files)**; `npm run build` passed; `npm run test:e2e` **84 passed** (E2E-10 completed: two suppliers send, customer compares and accepts, contact card for that supplier only, "not a booking" copy; E2E-10 part now opens the proposal from its request row; E2E-07 expects 2 matched suppliers).
- Not done: no real-data run (owner check §5 step 0t).

### Earlier (2026-12-23, WP-3.3)

- Run in the worktree `foreventsph-wp` on branch `wp-2.11-content-reports` (own `vendor`). Migration `2026_12_23_160000_…` ran on the local MariaDB (CHECKs included).
- API: `php artisan test` **366 passed** (5803 assertions; adds `ProposalsApiTest` 8, `ContactMaskTest` 9, `Phase3LeakageApiTest` +1); `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **246 passed (39 files)**; `npm run build` passed; `npm run test:e2e` **82 passed** (new E2E-10 part: supplier sends a proposal with masked notes, customer opens it from the notice and declines; Leads layout check for `sample-studio-0`).
- Not done: no real-data run (owner check §5 step 0s).

### Earlier (2026-12-23, WP-3.2)

- Run in the worktree `foreventsph-wp` on branch `wp-2.11-content-reports` (own `vendor`). Migration `2026_12_23_150000_…` ran on the local DB.
- API: `php artisan test` **348 passed** (5584 assertions; adds `LeadInboxApiTest` 6 and `Phase3LeakageApiTest` 1); `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **243 passed (38 files)**; `npm run build` passed; `npm run test:e2e` **78 passed** (E2E-07/E2E-09 now opens the lead from the notice and declines it; Leads tab layout check).
- Not done: no real-data run (owner check §5 step 0r).

### Earlier (2026-12-23, WP-2.9)

- Run in the worktree `foreventsph-wp` on branch `wp-2.11-content-reports` (own `vendor`). No migration.
- API: `php artisan test` **325 passed**; `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **237 passed (37 files)**; `npm run build` passed; `npm run test:e2e` **76 passed** (adds E2E-06 delete flow, E2E-08 and six layout checks).
- Not done: no browser screenshot pass, no real-data run (owner check §5 step 0p).

### Earlier (2026-12-23, WP-2.5)

- Run in the worktree `foreventsph-wp` on branch `wp-2.11-content-reports` (own `vendor`). The additive migration ran on the local DB.
- API: `php artisan test` **310 passed**; `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **232 passed**; `npm run build` passed; `npm run test:e2e` **60 passed** (adds E2E-07 and three layout checks).
- Not done: no browser screenshot pass, no real-data run (owner check §5 step 0n).

### Earlier (2026-12-23, WP-2.13)

- Run in the worktree `foreventsph-wp` on branch `wp-2.11-content-reports` (own `vendor`). Migration and `CategoryAttributeSeeder` ran on the local DB (a first migrate attempt failed on an over-long FK name and left an empty partial table; that table was dropped and the migration fixed with an explicit FK name before re-running).
- API: `php artisan test` **291 passed**; `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **225 passed (35 files)**; `npm run build` passed; `npm run test:e2e` **52 passed**.
- Not done: no browser screenshot pass, no real-data run (owner check §5 step 0m).

### Earlier (2026-12-23, WP-2.12)

- Run in the worktree `foreventsph-wp` on branch `wp-2.11-content-reports` (own `vendor`). Migration and `SupplierCategorySeeder` + `CategoryAttributeSeeder` ran on the local DB (11 categories, 23 details, 74 choices; no supplier values).
- API: `php artisan test` **285 passed**; `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **220 passed (34 files)**; `npm run build` passed; `npm run test:e2e` **52 passed**.
- Not done: no browser screenshot pass, no real-data run (owner check §5 step 0l).

### Earlier (2026-12-22, WP-2.11)

- Run in the worktree `foreventsph-wp` on branch `wp-2.11-content-reports` (own `vendor`). No migration.
- API: `php artisan test` **271 passed**; `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **212 passed (33 files)**; `npm run build` passed; `npm run test:e2e` **52 passed** (adds the `/admin/reports` layout check).
- Not done: no browser screenshot pass, no real-data run (owner check §5 step 0k).

### Earlier (2026-12-22, WP-2.6)

- Run in the worktree `foreventsph-wp` on branch `audit-fixes-2`, which now has its own `vendor` (no prepend trick needed).
- API: `php artisan test` **255 passed**; `vendor/bin/pint --test` passed. The additive migration ran on the local DB.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **205 passed (32 files)**; `npm run build` passed; `npm run test:e2e` **50 passed** (E2E-06 opens Inquiries from the avatar menu; `/account/inquiries` layout check).
- Not done: no browser screenshot pass, no real-data run (owner check §5 step 0j).

### Earlier (2026-12-22, WP-2.7a)

- On branch `audit-fixes` with the uncommitted admin two-factor removal work still in the working tree (WP-2.7a commits contain only their own hunks).
- API: `php artisan test` **239 passed**; `vendor/bin/pint --test` passed. No migrations.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npm test` **194 passed**. Vitest fails every suite with "Vitest failed to find the current suite" when the drive letter case differs from the one Vite resolves; if that happens, run it from PowerShell at `D:\project\foreventsph`.
- Not done: `npm run build`/`test:e2e`, no browser pass, no real-data run (owner check §5 step 0h).

### Earlier (2026-12-22, WP-2.10)

- Run in the worktree `foreventsph-wp` on branch `audit-fixes-2`. `vendor` there is a junction to the main tree, so Composer maps `App\` to the main tree and Laravel's tests infer the main tree as base path: the PHP runs used a local `auto_prepend_file` (via `PHP_INI_SCAN_DIR`) that loads the worktree's `app/`, `database/`, `tests/` first and sets `APP_BASE_PATH`. Without it, `php artisan test` in a worktree tests the main tree's code.
- API: `php artisan test` **248 passed**; `vendor/bin/pint --test` passed. Both migrations run on the local DB.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **198 passed (31 files)**; `npm run build` passed; `npm run test:e2e` **48 passed**.
- Not done: no browser screenshot pass, no real video embed checked in a browser, no real-data run (owner check §5 step 0i).

### Earlier (2026-12-22, WP-2.8)

- Run on a clean checkout of `f110f59` (the branch also had uncommitted admin two-factor removal work from another session at the time).
- API: `php artisan test` **237 passed**; `vendor/bin/pint --test` passed. Two additive migrations, run on the local DB; the atomic daily increment was also checked on local MariaDB 10.11 inside a rolled-back transaction.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **192 passed (30 files)**; `npm run build` passed; `npm run test:e2e` **48 passed**.
- Not done: no browser screenshot pass and no real-data run (owner check §5 step 0g).

### Earlier (2026-12-22, WP-2.4)

- API: `php artisan test` **224 passed**; `vendor/bin/pint --test` passed. One additive migration, run on the local DB.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **188 passed (29 files)**; `npm run build` passed; `npm run test:e2e` **48 passed**.
- Not done: no browser screenshot pass and no real-data run (owner check §5 step 0f).

### Earlier (2026-12-22, WP-2.3a)

- API: `php artisan test` **216 passed**; `vendor/bin/pint --test` passed. No migration.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` **181 passed (28 files)**; `npm run build` passed; `npm run test:e2e` **46 passed**.
- Not done: no browser screenshot pass at 360/1440 px and no real-data run yet (owner check §5 step 0e).

### Earlier (2026-12-21, WP-2.3)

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

- XAMPP MariaDB 10.11.20 on 127.0.0.1:3306, database `foreventsph`. All migrations through `2026_12_23_180000_add_response_rate_and_search_logs` (WP-3.5) have run, `ConsentTextSeeder` was re-run for the WP-3.4 wording, and `PlatformSettingSeeder` was re-run for the OD-15 cap (2026-12-23). Do not use the MySQL 8 service on port 3307.
- One app at the repo root: `composer dev` runs the server (http://localhost:8000), the queue worker and Vite together; open http://localhost:8000. Use `localhost`, not `127.0.0.1`: Google sign-in needs an authorized origin.
- `QUEUE_CONNECTION=database`. `composer dev` starts the app on port 8000, Vite **and** the queue worker that processes portfolio, logo and cover images; Ctrl+C stops all three. Without the worker, photos stay "Processing". Restart `php artisan serve` after pulling 2026-12-20: it now keeps Windows `TEMP`/`TMP`, without which every upload failed with "Cannot reach the foreventsPh server". No worker is left running. Uploads accept up to 50 MB / 100 MP; the worker compresses to WebP and deletes the original.
- The local php.ini (find it with `php --ini`) was raised to `upload_max_filesize = 50M`, `post_max_size = 55M` on 2026-12-20. Restart `php artisan serve` after php.ini changes.
- `public/storage` is a Windows junction to `storage/app/public`. Private originals stay in `storage/app/private`.
- PHP 8.4 with GD and intl. The EXIF extension is absent; the pipeline parses JPEG orientation itself.
- Run the frontend tests from PowerShell. Git Bash Vitest once failed to find the suite.
- A local admin exists (created with owner approval); admins sign in with email and password only (two-factor removed 2026-12-22). More admins: the owner runs `php artisan app:create-admin <email> --super`, which asks for the password interactively. Never print or commit passwords.
- Locations: 60 Negros rows from the official PSGC 3Q 2026 datafile are seeded (`database/seeders/data/psgc-negros.csv`, KI-008 resolved). Only Kabankalan City is active.

## 4a. Working from another computer

Code is on GitHub; the database, uploaded photos, `.env` and Claude's memory are not. Do this once per computer.

**On this computer, before leaving:** commit and push (`git status` clean, `main...origin/main` not ahead). If the other computer must have the same data, also take:
- a database dump: `mysqldump -u root -p foreventsph > foreventsph-YYYY-MM-DD.sql` (XAMPP MariaDB on port 3306);
- `storage/app/public` and `storage/app/private` (photos, logos, covers);
- the `.env` file (same `APP_KEY` and `IDENTIFIER_HASH_KEY`, or encrypted values and hashed IPs in the dump stop matching).
Move these on a USB drive or private cloud folder only. Never commit or email them: they hold personal data and secrets.

**On the other computer:**
1. Install PHP 8.3+ (with `pdo_mysql`, `gd`, `intl`), Composer 2, Node 22+, Git, and MySQL 8 or XAMPP MariaDB.
2. `git clone https://github.com/Yhob2x/foreventsph.git`, then in the folder:
   `git config user.name Yhob2x` and `git config user.email Yhob2x@users.noreply.github.com`.
3. Raise php.ini limits (`php --ini` shows the file): `upload_max_filesize = 50M`, `post_max_size = 55M`.
4. Follow README "Quick start (local)". With the copied `.env`, skip `php artisan key:generate` and fix `DB_*` for that machine.
5. Data, pick one:
   - **Same data:** create the empty database, import the dump (`mysql -u root -p foreventsph < foreventsph-YYYY-MM-DD.sql`), run `php artisan migrate`, copy the two `storage/app` folders back in place.
   - **Fresh data:** `php artisan migrate --seed`, then `php artisan app:create-admin <email> --super` (asks for the password).
6. `php artisan storage:link`, then `composer dev` and open http://localhost:8000 (not 127.0.0.1). Google sign-in works because the origin is the same.
7. Checks: `php artisan test`, `npm test`, `npm run typecheck`. Browser tests use the installed Microsoft Edge (`npx playwright install msedge` if it is missing).
8. Optional: copy Claude Code's project memory folder (`~/.claude/projects/<this-project>/memory/`) so the agent keeps its notes. `CLAUDE.md` and this file already come with git.

**Every session, on either computer:** `git pull` first, `git push` at the end (owner approval per CLAUDE.md rule 6). Never work on the same branch on two computers without pulling first.

## 5. Next steps (in order)

0. **WP-2.2 owner check:** sign in as a customer, click a Home feed photo: the viewer opens in place. Try More Like This, Copy link, Message, Save, Share. Open **Saved** from the avatar menu. On a profile, check Save under Message supplier and the hover details on Work.
0b. **WP-2.2b owner check:** open http://localhost:8000/. Search "photo": the photo feed narrows. Click **Suppliers**: the supplier list shows with the same search. Open **Filter**, pick a location or tick Verified, Apply: the button shows the count. Open http://localhost:8000/explore: it lands on the Suppliers tab.
0c. **WP-2.2c owner check:** on `main`, open http://localhost:8000/. Click **Filter**: the left panel opens; pick a category or tick Verified and the grid changes at once; Escape closes it. Check the photo chips, the Sort menu (Suppliers tab), Personalize your feed (signed in), and scroll down: more work loads by itself and the footer bar stays at the bottom. 
0d. **WP-2.3 owner check:** on `main` (its two tables and counters are migrated). Sign in as a customer, open a Home photo and click **Appreciate**: the button turns blue and the count shows on the card. Open the **Suppliers** tab: each card shows four photos, the logo, badges, the real totals and **Message**.
0e. **WP-2.3a owner check:** on branch `audit-fixes`, run `composer dev` (no migration). (1) Open a supplier profile: years in business and Events show when set; **Share** opens the share sheet or copies the link. (2) Click **Message supplier**: Tab stays in the form, Escape closes it; on a phone it fills the screen; the Messenger flow is unchanged. (3) As the supplier, choose several photos at once on Manage photos and watch each upload; edit a caption in place; Delete asks in a dialog. Hide a photo: the "photos used" count drops; at the limit, **Show** on a hidden photo is refused. (4) In Inquiries, try the status chips. (5) As admin, open Publication review: photo thumbnails show, and Reject/Unpublish ask for a reason in a dialog; the admin overview links to both queues. (6) Open `/categories/photography` and `/locations/kabankalan-city`: Home's toolbar with the category or location fixed. (7) The avatar menu closes on Escape or a click outside. Then decide on merging `audit-fixes` into `main`.
0f. **WP-2.4 owner check:** on branch `audit-fixes`, run `php artisan migrate` (adds `portfolio_items.curated_at` and `curated_by_user_id`, additive), then `composer dev`. (1) Open http://localhost:8000/: no Best of row while there are no picks. (2) As admin, open Publication review, status Published, Inspect a supplier: each public photo has **Add to Best of**; click it (it turns to **In Best of**). (3) Home now shows **Best of foreventsPh** above the Work grid; a click opens the photo viewer. A search, filter, category or sort hides the row; the Latest work order is unchanged. (4) Open **Best of foreventsPh** in the admin menu: the pick is listed; **Remove** takes it off Home. (5) Suspend or unpublish that supplier: its picks leave Home by themselves.
0g. **WP-2.8 owner check:** on branch `audit-fixes`, run `php artisan migrate` (adds `supplier_profile_views` and `supplier_daily_stats`, additive), then `composer dev`. (1) As the supplier, open the Dashboard tab: with no visits yet it says "Numbers appear here once customers visit your profile." (Saves and Appreciations show if the business already has some). (2) In a private window (signed out), open the public profile `/suppliers/{slug}` and click a photo. (3) Click **Message supplier**, fill in the form and **Save and open Messenger**. (4) Back on the Dashboard tab (reload): Profile views 1, Photo views 1, Messenger opens 1, Inquiries 1 with "1 new". Reloading the public profile in the same window the same day does not add more. Your own visits while signed in as the supplier are not counted. Change lines ("Up …% from the previous 30 days") appear only once there is a previous period.
0h. **WP-2.7a owner check:** on `main`, run `composer dev` (no migration). As admin, open **Message suppliers** in the admin menu. Choose **One supplier**, type part of your business name, pick it, enter a subject and message, click **Send**: it says "This will email 1 supplier."; click **Confirm send**: "Queued 1 email." The queue worker writes the email to `storage/logs/laravel.log` (log mailer; nothing is delivered until OD-16). Check **Audit logs** for `suppliers.messaged`.
0i. **WP-2.10 owner check:** on `main`, run `php artisan migrate` (adds album category/service/layout columns, additive, and raises the Free plan from 6 to 12 items where it is still 6), then `composer dev`. (1) As the supplier, open Manage photos: "of 12 photos used". (2) **New album**: enter a title, event type, month and town, Save. (3) In Your photos, set two photos' **Album** to it; **Edit album** and pick a cover. (4) **Add video link** with a YouTube link and the rights box: a play tile appears and the count goes up by one. A TikTok link is refused. (5) Open the public profile: the album card shows first (cover, title, "Wedding · November 2026 · 2 items"); clicking it opens the viewer with the album title, and arrows stay inside the album. The video tile plays only after a click. (6) Home Work feed: no video; Filter by the album's event type: its photos show. (7) Delete the album: its photos stay as loose work.
0j. **WP-2.6 owner check:** on `main`, run `php artisan migrate` (adds `supplier_inquiries.customer_user_id`, additive), then `composer dev`. (1) Sign in as a customer, open a supplier profile, click **Message supplier**: your name, email and saved mobile number are filled in and editable. Send it. (2) Open **Inquiries** from the avatar menu (or Account settings → View inquiries): the inquiry shows with the supplier, event type and date, sent date and **Sent**. (3) As the supplier, open it in Inquiries, then mark it responded: the customer's page shows **Seen by supplier**, then **Supplier marked as replied**. (4) Sign out and send an inquiry as a guest: it does not appear in any account. (5) **Download my data** includes `inquiries`. Q-05: deleting the account keeps the inquiry in the supplier's inbox; the purge 30 days later only clears the account link. OD-11 legal review must confirm this before launch.
0k. **WP-2.11 owner check:** run `composer dev` (no migration). (1) Signed out, open a published supplier's photo in the viewer and click **Report**: pick a reason, add your email, **Send report**: "Thanks — an admin will review this." (2) On the profile About tab click **Report this profile**, choose "Something else": Send stays off until you type details. (3) As admin, the overview shows "Reports · 2 open"; open **Reports**: both cards show with the reporter email. (4) **Remove photo** with a note: the photo leaves Home and the profile; the supplier's Manage photos shows it "Removed by foreventsPh" with Delete. (5) **Dismiss** the profile report with a note; switch the filter to Dismissed/Actioned to see them. **Suspend supplier** takes the whole profile offline (reinstate it from Publication review). Check **Audit logs** for `content_report.*` and `portfolio.removed`.
0l. **WP-2.12 owner check:** run `php artisan migrate` (adds `supplier_categories.presentation`, the three category-detail tables and a packages index; additive), then `php artisan db:seed --class=SupplierCategorySeeder` (adds Rentals & Equipment) and `php artisan db:seed --class=CategoryAttributeSeeder` (detail definitions only; never overwrites admin edits), then `composer dev`. (1) As admin, open Categories: **Details** on Catering lists Cuisine, Service style, Specialty; rename a choice's detail, add a choice, try a 4th filter (refused). Edit a category: **Profile emphasis**. (2) As the supplier, **Edit profile info** shows **Details for {category}** per category; pick chips, save; the checklist item "Add details for {main category}" goes away. (3) Public profile: highlight chips in the info column; a catering or rentals supplier opens on **Menus & packages** / **Catalog**; About lists the details "as stated by the supplier". (4) Home: pick the Catering chip, open **Filter**: **Guests** and **Catering details** appear; tick Filipino: the URL gets `attr=cuisine:filipino` and the list narrows. A supplier card reads "Catering · Serves up to N guests" when packages have guest numbers. (5) `/categories/catering` opens on Suppliers. Remove a category from the business: its details are gone.
0m. **WP-2.13 owner check:** run `php artisan migrate` (adds `portfolio_album_attribute_values` and `specs` on services and packages; additive), then `php artisan db:seed --class=CategoryAttributeSeeder` (adds the album tags and specs definitions; never overwrites admin edits), then `composer dev`. (1) As admin, Categories → **Details** on Event Styling: **Theme** shows "Album tag" and Filter; add a detail "Shown on: Service spec" with type Short text; its row has no "Use as filter" button (ticking the filter box when adding one is refused). (2) As a Rentals supplier, Services and packages → Add service: **Details** shows Quantity available (pcs) and Size or dimensions; save 120 and "3 x 3 m". If the business has a second category, switching the service to it changes the fields and clears the old values. (3) Manage photos → New album for a styling business: pick **Theme** chips and Layout **Before & after**; add 3 photos to it. (4) Public profile: the album card shows the tags and "Before & after"; the viewer shows Before and After side by side (stacked on a phone), and the 3rd photo alone. Link an album to the service: the Rentals profile opens on **Catalog** with a card showing that album's cover, the price and the specs. A catering profile shows each package's inclusions as a **Menu** list; "per head" shows only when the linked service is priced per head. (5) Home → Event Styling chip → **Filter**: **Theme** under "Event Styling details"; tick Rustic: only photos from albums tagged Rustic remain; the Suppliers tab lists suppliers with such an album. (6) The upload checkbox mentions consent from the people shown (OD-11 legal item).
0n. **WP-2.5 owner check:** run `php artisan migrate` (adds `event_requests` and `event_request_services`; additive), then `composer dev`. (1) Sign in as a customer; on Home click **Plan an event** in the footer bar (or Account → Event requests → Plan an event). Tick two services, pick an event type, a date, Kabankalan, guests, agree to the consent text and **Send request**: "Request received — Suppliers can't see it yet; our team may follow up." (2) **View your requests**: the row shows "Request received" and **Cancel request**. (3) As admin open **Event requests**: the request is listed under Submitted; try the Service, Town and date filters. **Follow up** shows the customer's name, email and mobile; enter a note and **Mark closed**: the customer's list now says Closed. (4) Send a second request and cancel it from Account: Cancelled. (5) Sign in as a supplier: no page or API shows the requests. (6) `php artisan event-requests:expire` prints how many passed-date requests expired. Check **Audit logs** for `event_request.*`.
0o. **WP-2.7 owner check:** run `composer dev` (no migration). (1) As a signed-in customer send an inquiry to your supplier. (2) As the supplier the header bell shows **1**; open it: "New inquiry" (no customer name or message in the notice); click it: it opens Inquiries and the count drops. (3) Mark the inquiry seen, then replied: the customer's bell shows "Supplier saw your inquiry" and "Supplier marked your inquiry as replied". (4) As admin unpublish and publish the business, and decide a verification: the supplier gets a notice for each, without the admin's reason. (5) As admin close one of the customer's event requests: "Event request closed". (6) Open **Notifications** from the avatar menu (`/account/notifications`): paging, **Mark as read**, **Mark all as read**. Nothing is emailed.
0p. **WP-2.9 owner check (Phase 2 exit):** run `composer dev` (no migration). (1) As a customer who saved a supplier, appreciated a photo, sent an inquiry, sent an event request, got a notification and reported a photo, click **Download my data** on `/account`: the file has every one of those sections (`favorites`, `appreciations`, `inquiries`, `event_requests`, `notifications`, `content_reports`). (2) Run the WP-2.7 loop (step 0o) with real accounts. (3) Read `docs/qa/PHASE_2_QA.md` §2 and take the open findings (inquiry and event-request retention, Q-05 vs BR-291, privacy doc §4, content-report retention, upload consent wording) to the OD-11 legal review. Then sign off Phase 2.
0q. **WP-3.1 owner check:** run `php artisan migrate` (adds `lead_distributions` and `event_requests.matched_at`; additive), then `php artisan db:seed --class=PlatformSettingSeeder` (adds `lead_monthly_cap_per_supplier` = 20; never overwrites), then `composer dev` (the queue worker runs matching). (1) Your real supplier must be published, verified, offer the service and serve Kabankalan. (2) As a customer send an event request for that service plus one nobody offers: Account → Event requests shows **Shared with 1 supplier** and "We couldn't find a matching supplier for {service} yet…"; the bell has "Suppliers found for your event request". (3) As the supplier the bell shows "New event request lead for {service} in City of Kabankalan." (no customer name, phone, email or notes); clicking it opens the dashboard (the lead inbox is WP-3.2). (4) As admin open **Event requests** → Follow up: **Matched suppliers** lists the business; **Run matching again** says "No new suppliers." (5) As super admin, **Matching limits** on the same page: change and save; Audit logs show `platform_setting.matching_updated`, `event_request.matched`, `event_request.match_requested`. (6) `php artisan event-requests:match` prints the counts. Then review lead quality with the owner (Phase 3 exit gate).
0r. **WP-3.2 owner check:** run `php artisan migrate` (adds `lead_matches` and the lead inbox columns; renames lead status `sent` to `delivered`), then `composer dev`. (1) As a customer send an event request your real supplier matches (plus one other service). (2) As the supplier open the bell notice **Open** (or the profile's **Leads** tab): the lead shows service, event type, date, town, guests, budget band, services requested and notes, and the line "Customer contact details are shared only if the customer chooses you." No customer name, phone or email anywhere. Its badge goes from **New** to **Viewed** once opened. (3) **Decline** → pick a reason → **Decline lead**: "You declined this lead…"; nothing is charged. (4) As the customer, Account → Event requests shows "Shared with 1 supplier, 1 declined" (never which one). (5) As admin, Event requests → Follow up: the matched supplier shows its lead status, and **Candidates considered** lists every supplier offering the service with its rank or reason. (6) Cancel another matched request as the customer: the supplier's lead shows **No longer open** and cannot be declined. Review the placeholder budget bands (BR-172) with the owner.
0s. **WP-3.3 owner check:** run `php artisan migrate` (adds `supplier_proposals`, `proposal_items` and `lead_distributions.responded_at`; additive), then `composer dev`. (1) As a customer send an event request your real supplier matches; in the notes add a phone number. (2) As the supplier open the lead: the notes show "[contact removed]" in place of the number. Click **Send a proposal**, optionally start from a package, add items (qty × unit price; the total updates), set **Valid until** (today up to the event date) and click **Save draft**, then **Send proposal**: the lead shows **Responded** and "Proposal sent". (3) As the customer the bell says "{Business} sent you a proposal for {service}."; **Open** shows the proposal (items, total, validity, terms, "Confirm prices and payment directly with the supplier") and marks it **Viewed**; Account → Event requests lists it under "{service} proposals". There is no Accept button yet (WP-3.4). (4) **Decline proposal** with a reason: the supplier's bell says "A customer declined your proposal for {service}." and the lead shows the reason with any phone or email masked. (5) On another lead send, then **Withdraw proposal**: the customer sees "Withdrawn by supplier"; the supplier can send a new one. (6) Cancel a request that has a sent proposal: it shows **Expired**. `php artisan proposals:expire` prints the count. No customer name, phone or email reaches the supplier at any step.
0t. **WP-3.4 owner check:** run `php artisan migrate` (adds the contact-share columns on `lead_distributions` and `supplier_proposals.accepted_at`; additive), then `php artisan db:seed --class=ConsentTextSeeder` (adds the `proposal.share_contact_with_supplier` wording; never edits), then `composer dev`. You need two real suppliers that match the same service. (1) As a customer with a mobile number on `/account`, send an event request; have both suppliers send a proposal. (2) Before any action, each supplier's lead still shows "Customer contact details are shared only if the customer chooses you." and no name, email or mobile. (3) As the customer, Account → Event requests shows "{service} proposals" side by side (one column each: supplier, total, inclusions, valid until, status, actions; on a phone it scrolls sideways). Click **Accept** on one: the dialog says "This is not a booking or payment. You and the supplier agree the details directly." and **Accept proposal** stays disabled until you tick the consent; after accepting, "You accepted {Supplier}'s proposal. This is not a booking or payment — …" shows and the other proposal's **Accept** is gone (BR-188 default). (4) The accepted supplier's bell says "Your proposal for {service} was accepted — the customer shared their contact details."; its lead shows a **Contact details** card (name, email, mobile) and no **Withdraw proposal** (BR-187 default). The other supplier still sees no contact. (5) On another request, use **Share my contact** with one supplier without accepting: only that supplier gets the card. (6) **Download my data**: `contact_shares` lists both. Audit logs show `proposal.accepted` and `lead.contact_shared` with ids only. **Owner decisions to confirm (provisional defaults):** BR-188 — at most one accepted proposal per requested service per event request, no undo; BR-187 — an accepted proposal cannot be withdrawn by the supplier. Review the consent wording with OD-11.
0u. **WP-3.5 owner check:** run `php artisan migrate` (adds `suppliers.response_rate`, `suppliers.response_sample` and `search_logs`; additive), then `composer dev`. (1) In a private window search Home for a term, pick a category and a town, scroll the Work feed; then switch to **Suppliers** and open **Sort**: it lists **Most viewed**. (2) Run `php artisan suppliers:refresh-views` (it prints how many suppliers changed; the scheduler runs it nightly at 00:15 Philippine time). With **Most viewed** the supplier with the most profile views in the last 30 days comes first. (3) As the supplier, the Dashboard tab shows lead cards (Leads received, viewed, declined, Proposals sent, accepted, Contact shares) only where there is something to count; "Response rate …% · last 90 days · based on N inquiries and leads" shows only once there are at least 5 inquiries + leads. (4) As admin open **KPI report** (`/admin/kpis`): figures are real counts; anything with nothing to count says "Not enough data"; switch to **Last 90 days**. Your search from (1) appears under Top search terms/categories/locations (one row per search, never per scroll page). No customer name, email or phone anywhere on the page. **Owner decisions to confirm (provisional defaults):** BR-275 — response rate over 90 days, shown and ranked only from 5 inquiries + leads; BR-276 — search logs kept 90 days.
0v. **WP-3.6 owner check (Phase 3 exit):** run `composer dev` (no migration). (1) Run steps 0q–0u with your real suppliers and a real customer request. (2) Lead quality: open **KPI report** (`/admin/kpis`) and review matched suppliers per request, response rate, first response time, proposal acceptance and spam rate together; decide whether 5 per category and 20 per month (OD-15) still fit. (3) As the customer, a request with proposals: Account → Event requests no longer scrolls sideways on a phone; the comparison scrolls inside its box. (4) Ask to delete a test customer account that has a live request: that request's lead at the supplier shows **No longer open** straight away. **Owner decisions to confirm:** the provisional defaults table in §1 (new: a supplier without a response rate ranks as 50%), BR-153 daily cap, OD-11 wordings. Findings and open items: `docs/qa/PHASE_3_QA.md` §3.
