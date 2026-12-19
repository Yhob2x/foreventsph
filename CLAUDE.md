# Claude Code — foreventsPh

You are working in **foreventsPh**, a Philippine event supplier discovery and lead-generation marketplace. Market: **Kabankalan City first, then Negros-wide. No expansion beyond Negros** (owner decision, MASTER_BLUEPRINT §1.3).

**Resuming work?** Start with `progress/HANDOFF.md` (current state, next work package, local environment, open owner decisions).

**Read before planning or coding:**
1. `MASTER_BLUEPRINT.md` — governs product scope, business rules, system behavior and technical direction.
2. `docs/UI_UX_GUIDELINES.md` — governs all frontend visuals, layout, components and UX behavior.
3. `docs/adr/` — accepted decisions. ADR-0002 supersedes the old `MASTER_BLUEPRINT.mb` / Next.js / Supabase direction; files in `docs/archive/` are historical only and MUST NOT be followed.
4. `docs/DEVELOPMENT_ROADMAP.md` — current phase and work-package status.

## Workspace layout

```
foreventsph/                    one git repo → github.com/Yhob2x/foreventsph (public, ADR-0003)
├── foreventsph-frontend/       React + TypeScript + Vite SPA      (separate app)
├── foreventsph-api/            Laravel REST API, /api/v1          (separate app)
├── docs/                       specs, ADRs, changelog, qa/, superpowers/{plans,specs}
├── progress/                   development log, implementation status, known issues
├── infrastructure/             backup/, deploy/, nginx/ (empty until hosting is approved)
├── scripts/                    workspace helper scripts
├── MASTER_BLUEPRINT.md         governing blueprint
├── CLAUDE.md / AGENTS.md       agent entry points (this file)
└── README.md
```

## Non-negotiable architecture

- Frontend and backend are **separate applications** (one repository, ADR-0003) that communicate only through the documented REST API (`/api/v1`, JSON). Never put React code in Laravel, never use Blade/Inertia/Next.js for the UI, never add a second backend.
- Laravel owns all business logic, validation (Form Requests), authorization (Policies/Gates) and data access. Never rely on frontend-only permission checks.
- MySQL 8 InnoDB with foreign keys, indexes and transactions for critical operations. No image binaries in MySQL; store files via Laravel Filesystem (local → S3-compatible).
- Sanctum cookie-based SPA auth for the browser app. No secrets in `VITE_*` variables.
- Subscription prices, limits and entitlements live in the database, never hard-coded.

## Product rules to keep

- Exact brand spelling **foreventsPh** in every user-facing string, title, email and manifest.
- White-dominant, portfolio-first design with restrained Bright Olive `#829B27` accent and charcoal `#20231D` text, per `UI_UX_GUIDELINES.md`. Final fonts/logo pending approval.
- Never fabricate supplier data, reviews, ratings, statistics or testimonials. Paid promotion must be labeled and must not change organic ranking.
- Supplier verification is based on flexible evidence that the business is real; an admin manually reviews and decides. Do not request or collect PhilSys, passport, driver's license or other government-ID data (OD-02 approved 2026-12-19).
- Customer contact details and event details are private; share with suppliers only per customer consent and platform rules (Philippine Data Privacy Act).

## Working rules

1. Inspect the actual code, migrations and tests first; do not assume the docs describe implemented functionality.
2. Plan before implementing; work only inside the current approved phase/work package.
3. Get **explicit owner approval** before: deploying, pushing to GitHub/adding remotes, destructive DB changes, creating/changing credentials, collecting real ID/documents, or integrating paid/external services.
4. Run tests and report exact commands and results. Never claim unrun checks passed or untested features are complete.
5. Update the relevant docs, `docs/CHANGELOG.md` and ADRs when an approved decision changes. Mark unresolved items `TBD`.
6. Run `git status` at the workspace root before editing to avoid overwriting another agent's work. The repository is **public**: never commit `.env` files, credentials, personal data or machine-specific paths. Pushing to `origin` still needs owner approval per change set unless the owner says otherwise.

## Commands

| Task | Frontend (`foreventsph-frontend/`) | API (`foreventsph-api/`) |
|---|---|---|
| Dev server | `npm run dev` (http://localhost:5173) | `php artisan serve` (http://localhost:8000) |
| Tests | `npm test` | `php artisan test` |
| Lint / format | `npm run lint` | `vendor/bin/pint --test` |
| Typecheck / build | `npm run typecheck` / `npm run build` | — |
