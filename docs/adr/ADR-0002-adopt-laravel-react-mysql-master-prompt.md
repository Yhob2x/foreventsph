# ADR-0002 — Adopt the Laravel + React/Vite + MySQL master prompt; supersede MASTER_BLUEPRINT.mb

| Field | Value |
|---|---|
| Status | **Accepted** |
| Date | 2026-12-19 |
| Decided by | foreventsPh product owner |
| Supersedes | `MASTER_BLUEPRINT.mb` v1.0.3 (FEPH-MB-001), the former `d:\project\CLAUDE.md`, and the owner amendments referenced as `ADR-0001-owner-scope-amendments.md` |
| Superseded by | — |

## Context

Until 2026-12-19 the project was governed by `MASTER_BLUEPRINT.mb` (Next.js monolith, PostgreSQL/Prisma, Hostinger VPS) as amended by an owner decision referenced as `foreventsph/docs/adr/ADR-0001-owner-scope-amendments.md` (Vercel + Supabase, no customer accounts, Messenger-prefilled inquiries, no ID verification). **The ADR-0001 file was referenced but never found on disk**; its content is only known from the summary in the blueprint's amendment banner and the former `CLAUDE.md`. No application code had been written under either direction (the project folder was empty).

On 2026-12-19 the owner supplied a new "FOREVENTSPH — MASTER DEVELOPMENT PROMPT" plus a "MASTER BLUEPRINT AND DESIGN SYSTEM FIRST" addendum and, after being shown a conflict table, explicitly chose the new prompt and asked that it supersede the blueprint.

## Decision

1. The **master development prompt** (as captured in `MASTER_BLUEPRINT.md`) is the governing product and technical specification.
2. Architecture: two independent applications and repositories —
   - `foreventsph-frontend`: React + TypeScript + Vite, Tailwind CSS, shadcn/ui, React Router, TanStack Query, Axios, React Hook Form, Zod, Lucide.
   - `foreventsph-api`: Laravel REST API (`/api/v1`), Sanctum, Policies/Gates, Queues, Notifications, Filesystem, API Resources, Form Requests.
   - MySQL 8 (InnoDB, utf8mb4); Linux VPS + Nginx + PHP-FPM + HTTPS; S3-compatible object storage when appropriate; GitHub + GitHub Actions.
3. The old instruction files are **archived, not deleted from history**:
   - `docs/archive/CLAUDE.superseded-2026-12-17.md` (byte-identical copy; original removed from `d:\project\CLAUDE.md`).
   - `docs/archive/MASTER_BLUEPRINT.superseded-v1.0.3.mb` (copy; the original `d:\project\MASTER_BLUEPRINT.mb` is left in place but no longer governs).
4. New agent entry point: `foreventsph/CLAUDE.md` (and `AGENTS.md`) pointing to `docs/`.

## What is superseded (old rule → new direction)

| Topic | Old (blueprint / ADR-0001 summary) | New (this ADR) |
|---|---|---|
| Stack | Next.js monolith; later Vercel + Supabase | Separate React/Vite SPA + Laravel REST API |
| Database | PostgreSQL (Prisma / Supabase) | MySQL 8 InnoDB |
| Hosting | Hostinger VPS, later Vercel | Linux VPS + Nginx + PHP-FPM (provider TBD) |
| Customer accounts | Google Sign-In only for follows; later none | Customer registration/login (Phase 2) |
| Contact / inquiries | Messenger link only; no on-platform messaging | Direct supplier inquiries and event requests stored on-platform; inquiry messages; proposals (Phases 1–3) |
| Reviews | Out of scope | Phase 5, "when eligible" (eligibility rules TBD) |
| Payments | No gateway at launch; manual ledger | Subscription payments with history, failures, refunds (Phase 4; gateway TBD) |
| Pricing hypotheses | Pro ₱299, Business ₱599, Sponsored ₱499 | Free ₱0 / Pro ₱199 / Premium ₱399 — hypotheses, stored in DB |
| Portfolio media | Google Drive PoC, later Supabase Storage | Direct uploads via Laravel Filesystem (local → S3-compatible) |
| Expansion | Negros Occidental only after validation | Kabankalan first, then Negros-wide (Negros Occidental + Negros Oriental) after validation. **No expansion beyond Negros**: the prompt's Visayas/nationwide path was rejected by the owner on 2026-12-19 |
| Rankings | Most Followed/Visited/Trending (later Visited/Inquired/Trending) | Not specified by the prompt — see "carried forward" |

## What is carried forward (not contradicted by the new prompt)

These remain in force unless the owner changes them. Items marked *(confirm)* are listed in `MASTER_BLUEPRINT.md` (workspace root) §21 "Decisions requiring approval".

- Exact public brand spelling **foreventsPh** across UI, metadata, emails and manifests.
- Launch market Kabankalan City, Negros Occidental; expand across Negros only, and only after validation.
- Visual direction: white-dominant, portfolio-first, restrained Bright Olive `#829B27` accent, charcoal `#20231D` text; no generic gradient-heavy SaaS look. Final fonts and logo still need approval.
- No PhilSys / government-ID collection for supplier verification; verification = proof of legitimate supplier activity *(confirm)*.
- Paid promotion is always labeled and never alters organic rankings or verification status *(confirm)*.
- Never fabricate supplier data, reviews, ratings, statistics or testimonials.
- Approval gates: no deploy, GitHub push, destructive DB change, credential change, real ID/document collection or paid/external service integration without explicit owner approval.
- SEO/brand governance intent from blueprint §24 (indexable public pages only with real approved content; no fake review markup) — implementation details adapted to an SPA in `docs/architecture.md` §8.

## Consequences

- Positive: matches the owner's preferred stack and business scope (lead generation, proposals, subscriptions); independent deployability of frontend and API.
- Negative / risks:
  - A client-rendered SPA is weaker for SEO than the old server-rendered plan. Mitigation options (prerendering of public routes, or server-rendered public pages) are recorded as an open decision (OD-08).
  - Broader scope (customer accounts, on-platform inquiries, reviews, payments) increases privacy obligations under the Philippine Data Privacy Act (RA 10173) and operational load. Mitigated by phasing and privacy-by-design rules in `docs/SECURITY_GUIDELINES.md`.
  - Cookie-based Sanctum auth requires the SPA and API to share a registrable domain in production (e.g. `app.` + `api.` subdomains). Domain is TBD.

## Rollback

Restore `docs/archive/CLAUDE.superseded-2026-12-17.md` to `d:\project\CLAUDE.md`, mark this ADR "Superseded", and discard or archive the two application repositories. No production data or deployment exists as of this ADR.
