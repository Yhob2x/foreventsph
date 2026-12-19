# foreventsPh — MVP Scope

| | |
|---|---|
| Status | Draft for owner review |
| Source | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) §18 and [`DEVELOPMENT_ROADMAP.md`](DEVELOPMENT_ROADMAP.md) Phase 1. **The blueprint governs.** |

## 1. What the MVP is

The MVP is **Phase 1 — MVP marketplace**: a supplier directory for **Kabankalan City** (other Negros areas later, never beyond Negros, §1.3) where suppliers register and show their portfolio, an admin verifies them, and guests find suppliers and send a direct inquiry.

**Exit gate:** an end-to-end test passes for *supplier onboarding → admin publishes → guest finds the supplier → supplier receives the inquiry*.

## 2. In scope (Phase 1 work packages)

| WP | Scope |
|---|---|
| WP-1.1 | Migrations and seeds for Phase 1 tables; only the Free plan seeded; taxonomy and settings only — **no fake suppliers** |
| WP-1.2 | Supplier registration, email verification, login/logout, password reset; `login` and `registration` limiters |
| WP-1.3 | Taxonomy admin and public taxonomy endpoints |
| WP-1.4 | Supplier business profile, categories, service areas (Free-plan limits from the database) |
| WP-1.5 | Services and packages |
| WP-1.6 | Portfolio upload pipeline (private originals, WebP variants, EXIF strip, plan limits); `uploads` limiter |
| WP-1.7 | Verification and publication review queue, audit-log viewer |
| WP-1.8 | Public discovery API: search, filters, sorting, pagination; category and location listings |
| WP-1.9 | Public pages: homepage, directory, category, location, supplier profile, gallery |
| WP-1.10 | Direct inquiry with consent, `inquiries` limiter, spam heuristic, supplier notification (email + inbox) |
| WP-1.11 | About, Contact, Terms, Privacy pages (owner-approved text) |
| WP-1.12 | Phase 1 QA: Playwright E2E, accessibility and responsive checks, API leakage tests |

## 3. Not in the MVP

- **Later phases:** customer accounts and favorites, event requests, messaging (Phase 2); matching, lead inbox, proposals (Phase 3); paid plans and payments (Phase 4); reviews, SEO landing pages, wider Negros rollout, PWA (Phase 5).
- **Explicitly excluded [C]/[R]:** video uploads, Elasticsearch, microservices, native mobile apps, event payment collection or escrow, booking calendars, AI recommendations, lead credits before validation.
- **Never:** fabricated suppliers, reviews, ratings or statistics; PhilSys/government-ID collection (OD-02); markets outside Negros.

## 4. Decisions that block parts of the MVP

OD-02 (verification evidence), OD-03 (guest inquiries), OD-08 (SEO rendering), OD-11 (privacy contact / DPO), OD-13 (logo and fonts), OD-16 (mail provider). See `MASTER_BLUEPRINT.md` §21.
