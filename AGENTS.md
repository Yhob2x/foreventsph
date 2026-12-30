# Agent instructions (Codex, OpenCode and others) — foreventsPh

**Resuming work?** Start with `progress/HANDOFF.md` (current state, next work package, local environment, open owner decisions).

You are working in **foreventsPh**, a Philippine event supplier discovery and lead-generation marketplace. Market: **Kabankalan City first, then Negros-wide. No expansion beyond Negros** (owner decision, MASTER_BLUEPRINT §1.3).

**Read before planning or coding:**
1. `MASTER_BLUEPRINT.md` — governs product scope, business rules, system behavior and technical direction.
2. `docs/UI_UX_GUIDELINES.md` — governs all frontend visuals, layout, components and UX behavior.
3. `docs/adr/` — accepted decisions. ADR-0007 (one Laravel app with Inertia) supersedes ADR-0002 §2 (separate apps); ADR-0002 supersedes the old `MASTER_BLUEPRINT.mb` / Next.js / Supabase direction; files in `docs/archive/` are historical only and MUST NOT be followed.
4. `docs/DEVELOPMENT_ROADMAP.md` — current phase and work-package status.

## Workspace layout

```
foreventsph/                    one git repo → github.com/Yhob2x/foreventsph (public, ADR-0003)
├── app/ bootstrap/ config/ database/ routes/ storage/   Laravel app (ADR-0007)
├── resources/js/               React + TypeScript pages, rendered through Inertia
├── resources/views/app.blade.php   the one HTML shell (meta tags, Vite, Inertia root)
├── public/                     web root (index.php, built assets in public/build)
├── tests/                      Feature/ Unit/ (PHPUnit), frontend/ (Vitest), e2e/ (Playwright)
├── docs/                       specs, ADRs, changelog, qa/, superpowers/{plans,specs}
├── progress/                   development log, implementation status, known issues
├── infrastructure/             backup/, deploy/, nginx/ (empty until hosting is approved)
├── scripts/                    helper scripts (dev.php = `composer dev`)
├── MASTER_BLUEPRINT.md         governing blueprint
├── CLAUDE.md / AGENTS.md       agent entry points (this file)
└── README.md
```

## Non-negotiable architecture

- **One Laravel application** (ADR-0007): React pages in `resources/js/pages` rendered through **Inertia** (no SSR), one MySQL database, standard Laravel MVC. No separate frontend app, no microservices, no modular monolith, no second backend, no Next.js.
- Page loads get their data as Inertia props from web routes (`routes/web.php`); in-page actions call the same app's JSON API (`/api/v1`, same origin). Page access (signed in, role) is enforced by web middleware, not by React.
- Admin sign-in and password reset go through **Laravel Fortify** (`app/Providers/FortifyServiceProvider.php`); suppliers sign in with Google.
- Laravel owns all business logic, validation (Form Requests), authorization (Policies/Gates) and data access. Never rely on frontend-only permission checks.
- MySQL 8 InnoDB with foreign keys, indexes and transactions for critical operations. No image binaries in MySQL; store files via Laravel Filesystem; supplier photos move to Google Drive with `photos:to-drive` (ADR-0010).
- Session-cookie auth (Sanctum stateful API on the same origin). No secrets in `VITE_*` variables.
- Subscription prices, limits and entitlements live in the database, never hard-coded.

## Product rules to keep

- Exact brand spelling **foreventsPh** in every user-facing string, title, email and manifest.
- Behance-style, portfolio-first design (ADR-0005): white canvas, teal `#0F766E` accent, charcoal `#20231D` text, Source Sans 3, per `UI_UX_GUIDELINES.md`. Copy Behance patterns, never its name, logo, assets, text or code. Logo: the F mark with the name (`public/logo-mark.svg`, `<BrandWordmark />`).
- Never fabricate supplier data, reviews, ratings, statistics or testimonials. Paid promotion must be labeled and must not change organic ranking.
- Supplier verification is based on flexible evidence that the business is real; an admin manually reviews and decides. Do not request or collect PhilSys, passport, driver's license or other government-ID data (OD-02 approved 2026-12-19).
- Customer contact details and event details are private; share with suppliers only per customer consent and platform rules (Philippine Data Privacy Act).

## Working rules

1. Inspect the actual code, migrations and tests first; do not assume the docs describe implemented functionality.
2. Plan before implementing; work only inside the current approved phase/work package.
3. Get **explicit owner approval** before: deploying, pushing to GitHub/adding remotes, destructive DB changes, creating/changing credentials, collecting real ID/documents, or integrating paid/external services.
4. Run tests and report exact commands and results. Never claim unrun checks passed or untested features are complete.
5. Update the relevant docs, `docs/CHANGELOG.md` and ADRs when an approved decision changes. Mark unresolved items `TBD`.
6. Run `git status` at the workspace root before editing to avoid overwriting another agent's work. The repository is **public** (owner, 2026-12-27): anyone can read every pushed file and the full history, so never commit `.env` files, credentials, personal data or machine-specific paths. Pushing to `origin` still needs owner approval per change set unless the owner says otherwise.
7. **Commit messages:** every commit gets a real subject naming the work package, e.g. `WP-1.10: guest inquiry and Messenger handoff`, plus a short body. Never commit with an empty message. Commits `9100c45`, `308109b`, `810d27b`, `026a50c`, `c12239c` and `66b1a5b` have empty messages; they are not rewritten (that needs a force-push) — `progress/HANDOFF.md` maps them to work packages.
8. **Build only for the current work package.** Add a table, model, enum, column or route only in the work package that first reads or writes it. Phase 1 schema that exists but is unused (`content_reports` + `ContentReport` and its 3 enums, `platform_settings` + `PlatformSetting`, `user_profiles` + `UserProfile`) is **frozen**: do not extend it and do not drop it until the owning work package uses or removes it.
9. **Docs follow code, not the other way round.** Per work package, update only `progress/HANDOFF.md`, `docs/CHANGELOG.md`, `docs/API_DOCUMENTATION.md` (if endpoints changed) and the roadmap status row. Touch MASTER_BLUEPRINT, business rules, requirements or UI guidelines only when the owner changes a decision. The Phase 2–5 parts of `docs/DATABASE_DESIGN.md` and all of `docs/DEPLOYMENT.md` beyond local setup are **drafts**: do not maintain them until their phase/hosting decision is approved.
10. **Prove the loop with real data before adding features.** Synthetic fixtures are for automated tests only. Each phase must be shown working end to end with real (owner-approved) data before the next feature work package starts.

## Commands

All commands run from the repository root.

| Task | Command |
|---|---|
| Dev (server :8000 + queue worker + Vite) | `composer dev`, then open http://localhost:8000 |
| PHP tests / style | `php artisan test` / `vendor/bin/pint --test` |
| Frontend tests / lint / typecheck | `npm test` / `npm run lint` / `npm run typecheck` |
| Build assets | `npm run build` |
| Browser tests (own server :8001, throwaway SQLite) | `npm run build` then `npm run test:e2e` |
