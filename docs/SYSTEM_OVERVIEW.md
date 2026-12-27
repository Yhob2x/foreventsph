# foreventsPh — Project Overview

| | |
|---|---|
| Document | FEPH-DOC-OVERVIEW |
| Version | 0.1.0 (draft) |
| Last updated | 2026-12-19 |
| Status | **Draft — awaiting owner review** |
| Governed by | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) v2.0.2 (scope and rules) and `UI_UX_GUIDELINES.md` (visuals and UX) |

> This page is the orientation for a new developer, coding agent or reviewer. It summarizes; it does not decide. Where this page and `MASTER_BLUEPRINT.md` disagree, the blueprint wins and this page must be fixed.

---

## 1. What foreventsPh is

foreventsPh is an **event-supplier discovery and lead-generation marketplace** for Negros, Philippines, launching in Kabankalan City. It helps customers find suitable event suppliers (photographers, caterers, venues, stylists and so on) and helps those suppliers win new business.

**Positioning [C]:** *"Discover trusted event suppliers. Showcase your work. Connect with customers."*

It is **not** only a portfolio host or a business directory. Its value is the connection: customers search, compare and send inquiries or event requests; suppliers present their work, receive leads and respond.

What foreventsPh does **not** do (blueprint §2.2, §18):
- It does not take bookings, collect event payments, hold escrow or take a booking commission.
- It does not sell the *Verified* badge or let paid placements change organic search order.
- It does not charge suppliers because an event request exists, or for invalid or duplicate leads.

## 2. Who uses it

| User | What they want | Account |
|---|---|---|
| **Guest visitor** | Find a supplier for an event at a place and date | None needed to browse [C]; direct inquiry as guest is the default pending OD-03 |
| **Customer** | Save suppliers, post one event request covering several services, compare proposals, track inquiries | Free self-registration (Phase 2) [C] |
| **Supplier owner** | Get discovered, show work, receive and answer leads | Self-registration as supplier (Phase 1) |
| **Administrator** | Verify suppliers, moderate, manage categories and locations, check payments; plans and platform settings need a super admin | Created only by a super-admin; every action audited |

One account can hold both customer and supplier roles [R].

## 3. The four experiences

All four are areas of the **single React SPA** (`foreventsph-frontend`), talking to the **Laravel API** (`foreventsph-api`) over `/api/v1`. The API enforces every permission; hiding a button is never security.

| Experience | Main modules | First phase |
|---|---|---|
| **Public marketplace** | Homepage, directory and search, category pages, location pages, supplier profile (`/suppliers/{slug}`), portfolio gallery, direct inquiry form, About/Contact/Terms/Privacy | Phase 1 |
| **Customer app** | Registration and settings, favorites, event requests, inquiry tracking and messages, proposal comparison, notifications | Phase 2–3 |
| **Supplier app** | Registration, business profile, categories and service areas, services and packages, portfolio, inquiry inbox, lead inbox, proposals, dashboard and analytics, subscription | Phase 1–4 |
| **Admin app** | Verification and publication review, taxonomy, moderation, event-request and lead monitoring, plans and payments, audit logs, platform settings | Phase 1–4 |

The full module list (M01–M33) and its phases are in blueprint §5 and in [`FUNCTIONAL_REQUIREMENTS.md`](./FUNCTIONAL_REQUIREMENTS.md).

## 4. Market and expansion

| Stage | Area | Gate |
|---|---|---|
| Launch [C] | **Kabankalan City, Negros Occidental** | — |
| Expansion [C] | Negros-wide: other cities and municipalities of Negros Island (Negros Occidental and Negros Oriental) | Validation gate (blueprint §20.4) |

**Market boundary [C] (owner decision 2026-12-19):** foreventsPh is a **Negros** marketplace. Expansion beyond Negros (Western Visayas, Central Visayas or nationwide) is **out of scope**; changing that would need a new owner decision and ADR.

Within Negros, a new city or municipality opens only with enough supplier coverage, demonstrated customer demand, moderation capacity and acceptable unit costs — not because of profile counts alone [R]. Kabankalan City, Candoni, Cauayan, Hinoba-an, Ilog and Sipalay City are open at launch (owner decision 2026-12-27); the order of the others is open (**OD-19**).

## 5. Technology summary (ADR-0002)

| Layer | Choice |
|---|---|
| Frontend | React 19 + TypeScript + Vite 8, Tailwind CSS 4, shadcn/ui, React Router, TanStack Query, Axios, React Hook Form, Zod, Lucide icons |
| Backend | Laravel 13 REST API at `/api/v1`: Sanctum (SPA cookie auth), Policies/Gates, Form Requests, API Resources, Queues, Notifications, Filesystem |
| Database | MySQL 8, InnoDB, `utf8mb4_unicode_ci`. MySQL `FULLTEXT` for search; no Elasticsearch in the MVP [C] |
| Files | Laravel Filesystem: local disk in development, S3-compatible object storage in production (provider TBD, OD-09). No image binaries in MySQL |
| Hosting (target) | Linux VPS + Nginx + PHP-FPM + HTTPS (provider and domain TBD, OD-01/OD-09) |
| Source control / CI | Git, one public repository `github.com/Yhob2x/foreventsph` (ADR-0003); GitHub Actions checks in `.github/workflows/ci.yml` |

The two applications live in **one repository** (ADR-0003) but are separate apps that share no code and communicate only through the documented REST API.

## 6. Workspace layout

```
foreventsph/                     workspace folder (not itself a git repository)
├── CLAUDE.md / AGENTS.md        agent entry points — read first
├── README.md                    quick start
├── docs/               specifications, ADRs, changelog (this folder; start at docs/README.md)
│   ├── MASTER_BLUEPRINT.md
│   ├── adr/                     accepted decisions (ADR-0002 is the current baseline)
│   └── archive/                 superseded instructions — historical only, DO NOT follow
├── progress/                    development log, implementation status, known issues
├── infrastructure/              nginx, deploy and backup material (nothing deployed)
├── scripts/                     helper scripts
├── foreventsph-api/             Laravel REST API (own local git repository)
│   └── database/local/create-local-mysql.sql   one-time local DB/user script (owner runs it)
└── foreventsph-frontend/        React + Vite SPA (own local git repository)
```

**Superseded material:** `d:\project\MASTER_BLUEPRINT.mb` (v1.0.3, Next.js/Supabase direction) and everything in `docs/archive/` no longer govern the project (ADR-0002). Do not follow them.

## 7. Where to find each document

| Question | Document |
|---|---|
| What are we building, what are the rules, what is decided? | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) |
| How must it look and behave on screen? | `UI_UX_GUIDELINES.md` |
| Why was a decision taken? | [`adr/`](./adr/) |
| What exactly must each module do, and how is it accepted? | [`FUNCTIONAL_REQUIREMENTS.md`](./FUNCTIONAL_REQUIREMENTS.md) |
| What are the testable business rules? | [`BUSINESS_RULES.md`](./BUSINESS_RULES.md) |
| What phase are we in, what is next, what is blocked? | [`DEVELOPMENT_ROADMAP.md`](./DEVELOPMENT_ROADMAP.md) |
| Tables, columns, indexes, ERD | `DATABASE_DESIGN.md` |
| Endpoints and payloads | `API_DOCUMENTATION.md` |
| Architecture (incl. SEO rendering for an SPA) | `architecture.md` |
| Roles and permission matrix | `USER_ROLES_PERMISSIONS.md` |
| Security, privacy, breach procedure | `SECURITY_GUIDELINES.md` |
| Test strategy and commands | `TESTING_STRATEGY.md` |
| Servers and deployment | `DEPLOYMENT.md` |
| What changed and when | `CHANGELOG.md`, `../progress/DEVELOPMENT_LOG.md` |
| Day-to-day implementation status and known issues | `../progress/IMPLEMENTATION_STATUS.md`, `../progress/KNOWN_ISSUES.md` |

If a listed document does not exist yet, it has not been written; raise it instead of guessing its content.

## 8. Current phase and status (verified 2026-12-19)

**Phase 1 — MVP marketplace.** WP-1.1 through WP-1.6 are implemented locally; WP-1.7 is next. Phase 0 foundation is established, with final owner review of the documentation still open.

| Item | Status |
|---|---|
| Environment inspected | Done |
| Laravel API: Sanctum, health/error conventions, supplier auth/profile, taxonomy, services/packages and portfolio upload pipeline; named auth/upload limiters | Implemented through WP-1.6 — `php artisan test`: 110 passed, 710 assertions; Pint passed |
| React SPA: public shell plus supplier auth, profile, services/packages and portfolio management; admin taxonomy | Implemented through WP-1.6 — `npm test`: 63 passed in 10 files; typecheck, lint and production build passed |
| Live cross-origin check (SPA → API) | Done |
| Local database | **Configured** — XAMPP MariaDB 10.11.20 on `127.0.0.1:3306`, database `foreventsph`; Laravel `.env` remains on this connection |
| PHP image processing | **Ready** — GD, WebP and intl are enabled in local PHP 8.4; optional EXIF extension is absent, so JPEG orientation is parsed by the WP-1.6 job. Upload 12M / POST 16M / memory 256M configured locally |
| Git | Repository history and remote are established; WP-1.5/WP-1.6 and local setup changes remain uncommitted. No commit or push was made for these work packages; owner approval is required before changing the remote |
| CI workflows | `.github/workflows/ci.yml` (WP-0.9, 2026-12-23) |
| Foundation documents | **Awaiting owner review** |

Details and next steps: [`DEVELOPMENT_ROADMAP.md`](./DEVELOPMENT_ROADMAP.md).

## 9. Key rules for everyone working on foreventsPh

1. **Brand casing.** Always write **foreventsPh** (lowercase `forevents`, capital `P`, lowercase `h`) in visible text, page titles, metadata, emails, social cards and the PWA manifest. Lowercase technical identifiers (`foreventsph-api`, database names) are fine.
2. **Approval gates.** Get explicit owner approval before: deploying; adding a git remote or pushing; destructive database changes; creating or changing credentials; collecting real ID or documents; integrating paid or external services (email, payments, storage, analytics, monitoring).
3. **One phase at a time.** Work only inside the current approved phase and work package. Each phase is completed, tested and documented before the next starts [C].
4. **No fabricated data.** Never invent suppliers, reviews, ratings, statistics, testimonials, market figures or a production domain. Test fixtures are clearly fake and never seeded into production.
5. **Negros only.** Launch in Kabankalan City; later areas are Negros cities and municipalities only (order OD-19). Do not build features, seed data or copy for areas outside Negros.
6. **Privacy first (RA 10173).** Customer contact details and event details are never public. Share with suppliers only as the customer consented and the rules allow. No PhilSys or government-ID collection for supplier verification (pending confirmation, OD-02).
7. **Honest copy.** Never say "booked", "confirmed" or "reply guaranteed". An inquiry is not a booking; accepting a proposal is not a booking or payment.
8. **Fair ranking.** Paid plans and Featured placements never change organic search order; paid slots are always labeled.
9. **Server is authoritative.** Laravel validates and authorizes everything; frontend checks are only for user experience.
10. **Evidence, not claims.** Run tests and report exact commands and results. Never mark unrun checks as passed. Check `git status` in each app repository before editing.
11. **Tags.** In the docs, **[C]** = confirmed by the owner, **[R]** = recommended (binding once the owner approves), **[A]** = assumption, **[TBD]** = open decision listed as OD-xx in blueprint §21.
