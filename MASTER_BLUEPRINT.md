# foreventsPh — MASTER BLUEPRINT

| | |
|---|---|
| Document | FEPH-MB-002 |
| Version | 2.0.2 |
| Date | 2026-12-19 |
| Status | **Foundation baseline — awaiting owner review** |
| Governs | Product scope, business rules, system behavior, technical direction |
| Companion | `UI_UX_GUIDELINES.md` governs visual standards, layout, components and UX behavior |
| Supersedes | `MASTER_BLUEPRINT.mb` v1.0.3 (see `docs/adr/ADR-0002-…`) |

> **Reading rule.** Every statement is tagged with a decision state:
> **[C] Confirmed**: stated by the owner (master prompt or an explicit decision).
> **[R] Recommended**: proposed by the development team; becomes binding once the owner approves this document.
> **[A] Assumption**: working assumption that must be validated.
> **[TBD]**: open decision; listed in §21 with what is needed.
> This blueprint describes the *target* product. What is actually implemented is tracked in `docs/DEVELOPMENT_ROADMAP.md`, `docs/CHANGELOG.md` and `progress/IMPLEMENTATION_STATUS.md`. As of v2.0.0 only the Phase 0 foundation exists.

---

## Table of contents

1. Product vision, objectives, target market and positioning
2. Business model, monetization and subscription structure
3. User types, roles, permissions and responsibilities
4. Customer, supplier and administrator workflows
5. Functional module inventory
6. Functional and non-functional requirements
7. Supplier discovery, filtering and search logic
8. Event requests and multi-category supplier matching
9. Lead generation, inquiry, proposal and conversion workflows
10. Configurable subscription features, portfolio limits and pricing
11. Database architecture, relationships and data ownership
12. REST API architecture and frontend/backend communication
13. Authentication, authorization, security and audit trails
14. Data privacy and the Philippine Data Privacy Act
15. File and image storage strategy
16. Deployment and infrastructure architecture
17. Testing, maintenance, backup and recovery
18. MVP scope, phased roadmap and future enhancements
19. Business and technical risks and mitigations
20. KPIs and business-validation metrics
21. Decisions requiring owner approval
22. Documentation governance

---

## 1. Product vision, objectives, target market and positioning

### 1.1 Identity
- **Name [C]:** foreventsPh, with this exact casing in all public-facing text.
- **Type [C]:** event supplier discovery and lead-generation marketplace.
- **Positioning [C]:** *"Discover trusted event suppliers. Showcase your work. Connect with customers."* foreventsPh is **not** just portfolio hosting or a directory. Its value is helping customers find suitable suppliers and helping suppliers win new business.

### 1.2 Objectives [C]
Customers can discover suppliers, browse portfolios, compare services and packages, search by location and category, submit event requirements, send inquiries, receive proposals and contact suppliers directly.

Suppliers can build a professional business profile, showcase selected portfolio photos, publish services and packages, receive inquiries, respond to event requests, submit proposals, monitor profile performance and upgrade for more visibility and tools.

Long term, the goal is the trusted event-supplier marketplace for Negros, funded by subscriptions and lead generation.

### 1.3 Market
| Stage | Area | Gate |
|---|---|---|
| Launch [C] | Kabankalan City, Negros Occidental | — |
| Expansion [C] | Negros-wide: other cities and municipalities of Negros Island (Negros Occidental and Negros Oriental) | Validation gate (§20.4) |

**Market boundary [C] (owner decision 2026-12-19):** foreventsPh is a **Negros** marketplace. Expansion beyond Negros (Western Visayas, Central Visayas or nationwide) is **out of scope** and would need a new owner decision and ADR. The master prompt's regional/nationwide expansion path is superseded by this decision.

[R] Within Negros, a new city or municipality opens only when there is enough supplier coverage in the core categories, demonstrated customer demand, moderation capacity and acceptable unit costs. Profile count alone is not a reason to expand. Open at launch: Kabankalan City, Candoni, Cauayan, Hinoba-an, Ilog and Sipalay City (owner decision 2026-12-27). The order of the other areas is [TBD] (OD-19).

### 1.4 Personas
| Persona | Job to be done | Constraints |
|---|---|---|
| Guest visitor | Find a supplier for an event at a specific place and date | No login needed to browse [C] |
| Customer (registered) | Save suppliers, post one event request for several services, compare proposals, track inquiries | Free [C] |
| Supplier owner | Get discovered, show work, receive and answer leads | Edits only own business |
| Administrator | Verify suppliers, moderate content, manage taxonomy, plans and platform | Privileged, audited |

### 1.5 Launch categories [R]
Photography, Videography, Catering, Venues, Event Styling & Florists, Event Coordinators, Hair & Makeup, Sounds & Lights, Hosts & Entertainment, Cakes & Desserts. Administrators can configure the list. **Event types** (Wedding, Birthday, Debut, Christening, Anniversary, Corporate, Other) are a separate dimension from supplier category.

---

## 2. Business model, monetization and subscription structure

### 2.1 Revenue streams
| Stream | When | Status |
|---|---|---|
| Supplier subscriptions (Free / Pro) | Phase 4 | [C] hypothesis |
| Featured placements | Phase 4 | [C] |
| Lead credits / qualified lead fees | Only after lead quality is proven | [C] deferred |
| Premium supplier tools | Phase 4–5 | [C] |
| Strategic partnerships (venues, coordinators, LGUs) | Phase 5 | [C] |

### 2.2 Principles [C]
- Customers use foreventsPh for free.
- Direct inquiries stay available to **all** suppliers, including Free plans.
- Suppliers are never charged just because an event request exists, or for invalid or duplicate leads.
- Every paid lead action is explicit, recorded and protected against duplicate deductions.
- Build no complex payment or lead-credit system before real customer demand is validated.
- [R] A verified badge is **never** sold. Paid placements are always labeled "Featured" or "Sponsored" and never change organic search order or popularity signals.
- [R] foreventsPh takes no booking commission and does not collect event payments for suppliers.

### 2.3 Initial subscription hypotheses [C], to be validated
| Plan | Monthly | Portfolio photos |
|---|---:|---:|
| Free | ₱0 | 12 |
| Pro | ₱299 (₱2,990 a year) | 60 |

Owner decision 2026-12-25: two plans; prices of 2026-12-30. Premium is retired; a business that has it keeps it until its end date. These values are **seed data, not constants**. Tax treatment is [TBD] (BR-234).

---

## 3. User types, roles, permissions and responsibilities

### 3.1 Roles
| Role | How obtained | Scope |
|---|---|---|
| `guest` | No account | Public browsing, search, supplier profiles, direct inquiry form [R] |
| `customer` | Self-registration (Phase 2) | Own profile, favorites, event requests, inquiries, proposals received |
| `supplier` | Self-registration as supplier | Businesses they belong to through `supplier_users` |
| `admin` | Created by a super-admin only; never through public signup | Platform operations, audited |
| `super_admin` [R] | Seeded or created via CLI | Manages admins, plans, platform settings |

[R] One user account may have **both** the customer and supplier roles. A supplier who books another supplier is also a customer. Roles never escalate through client input.

[R] `supplier_users.role` is `owner` or `staff`. Staff accounts are modeled now but enabled only when needed (OD-10).

### 3.2 Permission summary (full matrix in `USER_ROLES_PERMISSIONS.md`)
| Capability | Guest | Customer | Supplier | Admin |
|---|:-:|:-:|:-:|:-:|
| Browse/search published suppliers | ✓ | ✓ | ✓ | ✓ |
| Send direct inquiry | ✓ [R] | ✓ | — (own business) | — |
| Save favorites | — | ✓ | — | — |
| Submit event request | — | ✓ | — | — |
| Manage own supplier profile, portfolio, packages | — | — | ✓ own | oversight |
| View leads/inquiries addressed to own business | — | — | ✓ own | ✓ audited |
| Submit proposals | — | — | ✓ own | — |
| Verify suppliers, moderate, manage taxonomy/plans | — | — | — | ✓ |

All checks are enforced by Laravel Policies and Gates. Hidden UI controls are not security.

### 3.3 Responsibilities
- **Suppliers:** keep information accurate, hold the rights to uploaded images (including consent from event attendees where relevant), and respond to leads in good faith.
- **Customers:** provide truthful event requirements and consent to sharing them with matched suppliers.
- **Administrators:** review fairly with written reasons, protect personal data and act on reports.

---

## 4. Workflows

### 4.1 Customer
```
Guest ──search/browse──► Supplier profile ──► "Send inquiry" form ──► Inquiry stored + supplier notified
  │                                                     (consent checkbox, rate-limited)
  └─register/login─► Customer
        ├─ Save supplier (favorites)
        ├─ Submit event request (event type, date, location, guests, budget, services[])
        │     └─► Matching ─► Lead distributions ─► Suppliers respond with proposals
        ├─ Compare proposals ─► Accept / decline ─► Contact supplier directly
        └─ Track inquiries & requests, notifications, account settings, delete account
```

### 4.2 Supplier
```
Register (supplier) ─► Verify email ─► Create business profile (draft)
  ─► Categories, service areas, services, packages, portfolio (plan limits)
  ─► Submit for review ─► Admin verification ─► Published (public landing page)
  ─► Inquiry inbox · Lead inbox ─► Respond / submit proposal ─► Update status
  ─► Analytics (views, contact clicks, inquiries) ─► Upgrade subscription (Phase 4)
```

### 4.3 Administrator
```
Review queue ─► Check evidence of supplier activity ─► Approve / needs info / reject (reason required)
Moderate portfolio & reports ─► Manage categories, locations, event types
Monitor event requests & lead distribution ─► Manage plans, subscriptions, payments (Phase 4)
Reports & analytics ─► Audit log review ─► Platform settings
```

### 4.4 Supplier lifecycle states [R]
| Field | Values |
|---|---|
| `suppliers.status` | `draft` → `pending_review` → `published` ⇄ `unpublished`; `suspended`; `rejected` |
| `supplier_verifications.status` | `not_submitted`, `pending`, `needs_info`, `verified`, `rejected`, `revoked` |

A supplier appears publicly only when `status = published` and the record is not soft-deleted. The *Verified* badge appears only when the latest verification is `verified`. Verification and publication are independent decisions.

---

## 5. Functional module inventory

| # | Module | Experience | Phase |
|---|---|---|---|
| M01 | Public homepage | Public | 1 |
| M02 | Supplier directory & search results | Public | 1 |
| M03 | Category pages | Public | 1 |
| M04 | Location pages | Public | 1 |
| M05 | Supplier profile / landing page (`/suppliers/{slug}`) | Public | 1 |
| M06 | Portfolio gallery | Public | 1 |
| M07 | Direct inquiry | Public → Supplier | 1 |
| M08 | Supplier registration & auth | Supplier | 1 |
| M09 | Supplier business profile, categories, service areas | Supplier | 1 |
| M10 | Services & packages | Supplier | 1 |
| M11 | Portfolio management (upload, compress, WebP, thumbnails, reorder, captions, visibility) | Supplier | 1 |
| M12 | Supplier verification & publication review | Admin | 1 |
| M13 | Taxonomy admin (categories, event types, locations) | Admin | 1 |
| M14 | About, Contact, Terms, Privacy pages | Public | 1 |
| M15 | Customer registration, login, profile, settings | Customer | 2 |
| M16 | Favorites (saved suppliers) | Customer | 2 |
| M17 | Event requests (requirements) | Customer | 2 |
| M18 | Inquiry management & messages | Customer/Supplier | 2 |
| M19 | Notifications (in-app + email) | All | 2 |
| M20 | Supplier dashboard (overview) | Supplier | 2 |
| M21 | Event request matching & lead distribution | System | 3 |
| M22 | Lead inbox & lead status tracking | Supplier | 3 |
| M23 | Proposals & proposal items | Supplier | 3 |
| M24 | Proposal comparison | Customer | 3 |
| M25 | Lead & profile analytics | Supplier/Admin | 3 |
| M26 | Subscription plans, features, limits (admin-configurable) | Admin | 1 (Free defaults seeded) / 4 (paid plans, editor) |
| M27 | Supplier subscriptions, billing, payment history | Supplier/Admin | 4 |
| M28 | Featured placements | Admin/Public | 4 |
| M29 | Lead credits (only if validated) | Supplier/Admin | 4 |
| M30 | Reviews & review responses/reports (eligibility rules TBD) | Customer/Supplier/Admin | 5 |
| M31 | SEO landing pages & event planning guides | Public | 5 |
| M32 | PWA improvements | All | 5 |
| M33 | Audit logs, reports, platform settings | Admin | 1–4 (incremental) |
| M34 | Event planner: private plans with checklist, budget, suppliers, inspiration, timeline and collaborators (ADR-0008) | Customer | 6 |
| M35 | Discover Event Plans, publishing without prior review (admins can hide), "Use this plan" | Public/Customer/Admin | 6 |
| M36 | Event planner report and CSV export | Admin | 6 |

---

## 6. Functional and non-functional requirements

### 6.1 Functional requirements (selected, testable)
| ID | Requirement |
|---|---|
| FR-01 | Guests can search published suppliers by keyword, category, location and event type, with paginated results. |
| FR-02 | Supplier profile URL is `/suppliers/{slug}`. Slugs are unique, lowercase and stable, and a change creates a redirect [R]. |
| FR-03 | A supplier can belong to several categories and serve several locations, kept separate from its base location. |
| FR-04 | Portfolio upload enforces the plan's photo limit, file type and size on the server. |
| FR-05 | A direct inquiry needs a consent checkbox, is rate-limited and notifies the supplier. |
| FR-06 | An event request can cover several service categories in one submission. |
| FR-07 | Matching never sends a lead to an ineligible supplier (§8.3). |
| FR-08 | A supplier can respond to, decline or ignore a lead. Declining never costs anything. |
| FR-09 | Customers can compare received proposals side by side. |
| FR-10 | Plan prices, limits and features are editable by admins without code changes. |
| FR-11 | Every admin decision about suppliers is audited with actor, time, reason and before/after summary. |

### 6.2 Non-functional requirements [R]
| ID | Requirement | Verification |
|---|---|---|
| NFR-01 | Mobile-first: usable from 360 px to 1440 px and at 200% zoom | Responsive QA matrix |
| NFR-02 | WCAG 2.2 AA on critical flows | Automated checks plus keyboard and screen-reader passes |
| NFR-03 | Public pages: LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms at p75 (target) | Lab now, field data after launch |
| NFR-04 | API p95 ≤ 500 ms for public reads under pilot load | Load test (k6 or similar) |
| NFR-05 | 99.5% monthly availability after stabilization | Uptime monitor |
| NFR-06 | Backups: RPO ≤ 24 h, RTO ≤ 8 h | Timed restore drill |
| NFR-07 | No private data (contacts, event details) on public endpoints | API leakage tests |
| NFR-08 | Every list endpoint paginated with bounded page size (≤ 50) | API tests |
| NFR-09 | No N+1 queries on list endpoints | `Model::shouldBeStrict()` in dev and tests |
| NFR-10 | Frontend and API build, test and deploy independently | CI per app (path-filtered workflows in the single repository, ADR-0003) |

---

## 7. Supplier discovery, filtering and search logic

### 7.1 Inputs [C]
Supplier name, category, location (city/municipality), event type, service and keywords. Filters, where data exists: city or municipality, category, budget range, service availability and verified status.

### 7.2 Eligibility [R]
Only suppliers with `status = published` (so not `suspended`, `unpublished`, `rejected` or `draft`), `deleted_at IS NULL`, and at least one active category and service location appear in search results, category and location pages, rankings and sitemaps.

### 7.3 Query strategy [C] / [R]
- MySQL only: no Elasticsearch or other search service in the MVP [C].
- [R] A `FULLTEXT` index (InnoDB) on `suppliers(name, tagline, description)` and on service names, using natural-language mode for keywords plus `LIKE 'prefix%'` on name for short queries.
- [R] Location filter: suppliers whose **service area** includes the chosen location, or its parent province when the supplier covers the whole province.
- [R] Budget filter: matches packages whose `price_from` ≤ the customer's maximum. Suppliers without prices are kept but sorted after priced matches when a budget is set.
- [R] Availability filter: excludes suppliers who marked the date unavailable in `supplier_availability_dates`; suppliers may also mark dates available or limited (owner 2027-01-01). "No data" counts as available-unknown, never as available.

### 7.4 Ranking (default "Relevance") [R]
1. Text relevance (FULLTEXT score) when there is a keyword.
2. Exact category and location coverage match.
3. Profile completeness score (portfolio count, packages, description; capped).
4. Verified status.
5. Recent activity: last profile update and response rate. Response rate counts only once it rests on enough data (minimum sample, TBD).

Paid plans **do not** change organic relevance order [R]. Featured suppliers appear only in clearly labeled slots (OD-07). Other sort options: Newest and Price low→high from Phase 1; Most viewed (trailing 30 days) from Phase 3, once view tracking (M25) exists.

### 7.5 Pagination and URLs [R]
Page size 12–24 (maximum 50). Every filter is reflected in URL query parameters (`?category=photography&location=kabankalan-city&event=wedding&page=2`) so back/forward navigation and sharing work.

---

## 8. Event requests and multi-category supplier matching

### 8.1 Event request content [C]
Event type, date, location, guest count, budget (total, optional per service [R]) and requested services (one or more categories), plus notes [R] and customer consent [C].

Example: Birthday · 20 Dec · Kabankalan City · 100 guests · ₱30,000 · Catering, Photography, Sounds & Lights.

### 8.2 States [R]
`draft` → `submitted` → `matching` → `open` (leads distributed) → `closed` (customer done) | `expired` (event date passed) | `cancelled`. Admins can also mark a request `rejected_spam`.

### 8.3 Matching criteria, in order [C]
For **each requested service category**, candidate suppliers must:
1. Offer the category.
2. Serve the event location (§7.3).
3. Not be marked unavailable on the event date (`supplier_availability_dates`). With no availability data, the supplier is treated as "availability unknown", never as confirmed available.
4. Be budget-compatible if both sides have price data. [R] Tolerance: package `price_from` ≤ allocated budget × 1.2, configurable.
5. Have account status `published`, not suspended, and verified [R]. Unverified suppliers are excluded from matching by default (configurable).
6. Be eligible for lead distribution: within the daily and monthly lead caps, and not already holding this request.
7. The customer has given consent to share request details with matched suppliers.

### 8.4 Distribution [R]
- Up to **N suppliers per requested category** (default 5, `platform_settings.lead_max_suppliers_per_category`). This prevents over-sharing customer data and lead fatigue.
- Ordering: the relevance criteria in §7.4, in groups instead of exact scores: completeness of 80 and above counts as equal, and activity means active in the last 30 days (owner decision O-02, 2026-12-24). Ties go to the supplier with the fewest leads received in the last 7 days, to spread opportunities fairly.
- Businesses of one owner share one place per requested service, so owning several businesses in a category does not take several of the N places (owner decision O-08, 2026-12-24, BR-160).
- One `lead_matches` row is stored per candidate considered, with score and reason (auditable). A `lead_distributions` row is stored per supplier who actually receives the lead.
- Matching runs in a queued job inside a transaction, so it is idempotent per (request, supplier).
- If no supplier matches, the customer is told honestly and the request stays visible to admins for manual follow-up.

### 8.5 What suppliers see [R]
- Before responding: event type, date, city or municipality, guest count, budget band, requested services and notes. **Not** the customer's name, phone or email.
- **Only after the customer acts:** accepting a proposal, or choosing "Share my contact" with that supplier, reveals the customer's chosen contact details, per consent (§14). [R] Submitting a proposal alone does **not** reveal contact details; this prevents low-effort proposals sent just to harvest customer contacts. Until then, communication goes through the proposal/inquiry thread.

---

## 9. Lead generation, inquiry, proposal and conversion workflows

### 9.1 Direct supplier inquiry (Phase 1) [C] (guest access and no customer email verification confirmed under OD-03)
1. The customer (guest or signed-in) clicks **Message Supplier** on a published supplier profile; a short inquiry dialog/sheet opens.
2. Fields: name, optional email/mobile, event type, date, location, guest count, budget (optional), message, and a **consent checkbox**. Messenger is the primary contact handoff; email/mobile are optional.
3. Server validation, rate limiting (IP + contact) and a spam heuristic run before saving.
4. A `supplier_inquiries` row is created (`status = new`); the supplier can see it in the dashboard inquiry inbox. The supplier enters the link of their Facebook Page or personal profile (owner decision 2026-12-26) in the existing Facebook profile field; ForeventsPH derives an `https://m.me/{page-username}` destination for supported Page vanity URLs (no separate Messenger field). The browser copies a formatted summary (event details, customer-provided contact and message) to the clipboard, then opens that destination.
5. The customer manually pastes the copied summary into Messenger and sends it. ForeventsPH does not auto-paste, send, or claim that Messenger delivery succeeded.
6. [R] UI copy never claims a booking or a reply. It confirms that the inquiry was saved and Messenger opened, while explaining that the customer must paste and send the message.

### 9.2 Inquiry states [R]
`new` → `viewed` → `responded` → `closed` with `outcome` ∈ {`booked`, `not_booked`, `no_response`, `spam`}. Outcome is self-reported by the supplier, or the customer in Phase 2, and is used for analytics only.

### 9.3 Inquiry messages (Phase 2) [C]
`inquiry_messages` allows a short exchange within an inquiry. [R] Scope stays limited (text only, no attachments in the MVP), with rate limits and report-abuse. It is not a general chat product.

### 9.4 Proposals (Phase 3) [C]
- A supplier responds to a lead or inquiry with a proposal: title, summary, line items (`proposal_items`: description, quantity, unit price), total, validity date, terms note.
- States: `draft` → `sent` → `viewed` → `accepted` | `declined` | `expired` | `withdrawn`.
- Customer comparison view: proposals for the same event request, side by side per category.
- [R] Accepting a proposal is **not** a booking or payment. It records intent and reveals the customer's contact details to that supplier per consent (§8.5). Payment and contract happen directly between customer and supplier.

### 9.5 Conversion funnel (measured)
Search → profile view → contact click or inquiry → supplier response → proposal → accepted → outcome = booked (self-reported).

### 9.6 Paid lead actions (future, only if validated) [C]
- Each chargeable action (e.g. receiving matched leads beyond a plan's included allowance) is explicit. Paying never reveals customer contact details, which only the customer can share (§8.5). Each chargeable action is explicit, shown with its cost before confirmation, and recorded in `lead_credit_transactions`.
- A unique constraint on (`supplier_id`, `lead_distribution_id`, `type`) together with a transaction and row lock prevents duplicate deductions.
- Automatic refund when a lead is later marked invalid, duplicate or spam.

---

## 10. Configurable subscription features, portfolio limits and pricing

### 10.1 Model [C]
`subscription_plans` → `subscription_features` (catalogue) → `subscription_limits` (plan × feature value). Prices and limits live in MySQL and are editable by super admins. Nothing about plans is hard-coded in UI or business logic.

**Phasing [R]:** the plan, feature and limit tables are created in **Phase 1** with only the default **Free** plan seeded, so portfolio limits (FR-04) are enforced from day one through `EntitlementService`. Paid plans, the admin plan editor, subscriptions and payments arrive in Phase 4.

### 10.2 Initial features [R] (values are seeds)
| Feature key | Type | Free | Pro |
|---|---|---:|---:|
| `portfolio.max_photos` | integer | 12 | 60 |
| `service_areas.max` | integer | 3 | unlimited |
| `analytics.level` | enum | basic | advanced |
| `featured.eligible` | boolean | no | yes |
| `leads.matching` | boolean | yes [R] | yes |

Direct inquiries are not a plan feature: they are open on every plan (§2.2). The key `inquiries.direct` was removed on 2026-12-25 (O-13).

### 10.3 Entitlement resolution [R]
`EntitlementService::for($supplier)` returns the limits of the supplier's active or grace-period subscription, or the plan flagged `is_default` (Free). It is cached per request and invalidated when the subscription changes.

### 10.4 Lifecycle [C] / [R]
| Event | Behavior |
|---|---|
| Upgrade | Takes effect immediately after payment confirmation |
| Renewal | Monthly or annual billing interval |
| Failed payment | Subscription → `past_due`; grace period (default 7 days, configurable) |
| Grace period ends | → `expired`; supplier falls back to the default plan |
| Downgrade or expiry over limits [R] | Nothing is deleted. Excess portfolio items become `hidden_by_plan` (the lowest-ordered visible ones stay) and come back on upgrade. Service areas over the limit are hidden the same way, and editors over the team size can only view (owner decision O-04, 2026-12-24) |
| Cancellation | Active until period end, then expires |
| Refunds | Recorded in `subscription_payments` / `payment_transactions` with reason and admin |
| Admin adjustment | Manual extension or comp plan, audited |

Payment gateway: [TBD] (OD-06). Phase 4 may start with **manual payment confirmation** by an admin (QR code and receipt, WP-4.10, owner 2026-12-30) before any gateway integration [R].

---

## 11. Database architecture, relationships and data ownership

### 11.1 Conventions [R]
- MySQL 8, InnoDB, `utf8mb4_unicode_ci`.
- Primary keys `BIGINT UNSIGNED AUTO_INCREMENT`, plus `ulid CHAR(26)` public identifiers on **every entity exposed in URLs or API payloads** (users, suppliers' private resources, portfolio items, media, services, packages, inquiries, event requests, lead distributions, proposals, notifications). Public supplier pages use slugs. Sequential IDs are never exposed.
- Laravel `timestamps()` stored in UTC.
- Money is stored as `DECIMAL(12,2)` with an implicit PHP currency. Floats are never used.
- Foreign keys always declared. `ON DELETE` behavior is chosen per relation (restrict by default; cascade only for pure child rows).
- Soft deletes for user-generated business entities (suppliers, services, packages, portfolio items, event requests, inquiries, proposals, reviews). Hard deletes for pivots and logs.
- Enumerations are stored as `VARCHAR(32)` backed by PHP enums: portable and migration-friendly.

### 11.2 Entity groups
Accounts · Suppliers · Portfolio · Customers · Events · Leads & inquiries · Subscriptions & payments · Trust & reputation · Analytics & administration. The full table catalogue, column types, indexes and ERD are in **`docs/DATABASE_DESIGN.md`**.

### 11.3 Data ownership [R]
| Data | Owner | Who can read |
|---|---|---|
| Supplier public profile, portfolio, packages | Supplier | Public, once published |
| Supplier private settings, analytics | Supplier | Supplier members, admins |
| Customer profile, favorites | Customer | Customer, admins (audited) |
| Event request details | Customer | Customer; matched suppliers (limited fields, §8.5); admins |
| Customer contact details | Customer | Supplier only after consent conditions (§8.5, §14.3) |
| Inquiries, messages, proposals | Parties to the conversation | Those parties; admins for moderation (audited) |
| Payments, subscriptions | Platform and supplier | Supplier (own), admins |
| Audit logs | Platform | Admins |

---

## 12. REST API architecture and frontend/backend communication

- **Contract [C]:** JSON REST at `/api/v1`. Versioning by URL prefix, and a breaking change requires `/api/v2` [R].
- **Separation [C]:** the React SPA talks to Laravel only over HTTP. No shared code, no server-rendered React inside Laravel.
- **Resources [C]:** Laravel API Resources shape every response, so private columns are never serialized accidentally.
- **Validation [C]:** Form Request classes. On the client, Zod schemas mirror the rules for UX only. The server stays authoritative.
- **Errors [R], implemented:** `{ "error": { "code", "message", "details", "requestId" } }` with status codes 400/401/403/404/405/409/413/419/422/429/5xx. Every response carries `X-Request-Id`.
- **Pagination [R]:** `?page=&per_page=` (≤ 50) with `meta` and `links` blocks. Cursor pagination for large feeds later.
- **Auth [C]:** Sanctum SPA cookie authentication: `GET /sanctum/csrf-cookie`, then session cookie plus `X-XSRF-TOKEN`. Sanctum personal access tokens are reserved for future mobile apps.
- **CORS [C], implemented:** explicit allowed origins from env, credentials enabled, no wildcard.
- **Rate limiting [R]:** a default `api` limiter (60/min per user or IP) is **implemented**. Stricter named limiters for login, registration, inquiries and uploads are **planned** for the phases that add those endpoints.

Endpoint catalogue: `API_DOCUMENTATION.md`.

---

## 13. Authentication, authorization, security and audit trails

- Sanctum SPA cookies with `HttpOnly`, `Secure` (production) and `SameSite=Lax`. A session domain shared by the app and API subdomains is required in production [TBD domain].
- Passwords use bcrypt (Laravel default) or Argon2id [R]. Password reset, email verification and login throttling (5 attempts per minute per email+IP) are required before public launch [C].
- [C] Admin accounts sign in with a password. Super admins also enter a code from an authenticator app (owner decision 2026-12-25, which replaces the password-only decision of 2026-12-22 for them). Short idle timeout, created only by a super-admin.
- Authorization: a Policy for every model (`SupplierPolicy`, `PortfolioItemPolicy`, `SupplierPackagePolicy`, `SupplierServicePolicy`, `SupplierInquiryPolicy`, `EventRequestPolicy`, `LeadDistributionPolicy`, `SupplierProposalPolicy`, `SupplierSubscriptionPolicy`, …; full list in the roles and permissions document). Gates for admin capabilities. Ownership checks go through `supplier_users`.
- Audit: `audit_logs` records actor, action, auditable type and id, redacted changes, IP hash, user agent, request id and timestamp for all admin actions, verification decisions, plan changes, payment adjustments and data exports.
- Details: `SECURITY_GUIDELINES.md`.

---

## 14. Data privacy and the Philippine Data Privacy Act (RA 10173)

### 14.1 Principles [C]
Transparency, legitimate purpose, proportionality (collect only what is needed), security of personal data, and respect for data-subject rights.

### 14.2 Personal data inventory [R]
| Data | Purpose | Retention (proposed, legal review TBD) |
|---|---|---|
| Customer name, email, mobile | Account, inquiries, notifications | Account lifetime + 30 days after deletion request |
| Event details | Matching, proposals | 12 months after event date, then anonymized |
| Supplier owner contact | Account, verification, billing | Account lifetime; billing records per BIR requirements |
| Verification evidence (business activity proof) | Verification | Deleted 90 days after decision unless disputed |
| IP addresses (raw) | Security, rate limiting | ≤ 30 days in logs. Analytics store hashed or truncated values only |
| Analytics events | Aggregate supplier stats | Raw events 90 days, then rollups only |
| Deleted business: contact details, texts, services, packages, photo files | Public profile | 30 days after the deletion (O-09, 2026-12-24) |

### 14.3 Rules [C] / [R]
- Customer contact information and event details are **never public** [C].
- Sharing with suppliers follows explicit consent captured at submission, stored with timestamp and wording version [C].
- **No PhilSys or government-ID collection** for supplier verification [R] (carried forward; OD-02).
- Data-subject rights: access, correction, deletion and data export via account settings plus a privacy contact address [R].
- A privacy notice and terms are published before collecting any real personal data [R]. Breach-notification procedure (NPC: 72 hours) is documented in `SECURITY_GUIDELINES.md` [R].
- A Data Protection Officer contact must be designated [TBD] (OD-11).

---

## 15. File and image storage strategy

- Laravel Filesystem disks [C]: `local` (private), `public` (dev only), and `s3` (S3-compatible: AWS S3, Cloudflare R2, Wasabi or DigitalOcean Spaces; provider [TBD], OD-09).
- Supplier photos, logos and covers move from `public` to a private Google Drive folder when `photos:to-drive` runs (owner decision 2026-12-30, ADR-0010).
- **No binaries in MySQL [C].** `media_assets` stores disk, path, mime, size, width, height, checksum and variant paths.
- Upload pipeline [R]: server-side validation (JPEG/PNG/WebP, ≤ 10 MB, real MIME sniffing, dimension limits) → stored privately as the original → queued job strips EXIF/GPS, auto-orients and produces WebP variants (`thumb` 400 w, `card` 800 w, `large` 1600 w) → variants published. Requires the PHP `gd` or `imagick` extension (missing locally, §21).
- Paths are generated by the server (`suppliers/{supplier_ulid}/portfolio/{asset_ulid}/{variant}.webp`). Client filenames are never trusted.
- Ownership [C]: every portfolio operation is authorized by `PortfolioItemPolicy` through the supplier membership. No cross-supplier access.
- Plan limits are checked inside a transaction with a row lock on the supplier, so parallel uploads cannot exceed the limit.
- Video [C]: no direct uploads. External links only (YouTube, Vimeo, Facebook), validated against an allowlist [R].
- Storage usage indicator: sum of `media_assets.size_bytes` per supplier.

---

## 16. Deployment and infrastructure architecture

```
                         ┌───────────────────────────── Linux VPS (provider TBD) ─────────────────────────────┐
Browser ──HTTPS──► Nginx ├─ app.<domain>  → static React build (dist/)  [SPA fallback to index.html]          │
                         ├─ api.<domain>  → PHP-FPM → Laravel (public/index.php)                              │
                         │                     ├─ MySQL 8 (127.0.0.1 only)                                   │
                         │                     ├─ Queue worker (systemd/Supervisor)                           │
                         │                     └─ Scheduler (cron: schedule:run every minute)                 │
                         └────────────────────────────────────────────────────────────────────────────────────┘
                                                       │
                                           S3-compatible object storage (media)   Off-site backups
```

- Environments [R]: `local`, `staging` (non-real data), `production`. Separate secrets, databases and storage buckets for each.
- CI/CD [C]: GitHub Actions per app, path-filtered, in the single repository `Yhob2x/foreventsph` (ADR-0003) (lint, tests, build). Deployment workflows are added only after the owner approves the host and domain.
- TLS via Let's Encrypt, a firewall (22 restricted, 80/443 open), a non-root deploy user, SSH keys only.
- Details: `docs/DEPLOYMENT.md`.

---

## 17. Testing, maintenance, backup and recovery

- **Backend:** PHPUnit feature tests per endpoint (auth, authorization, validation, leakage), unit tests for services (matching, entitlements, credits). Tests run on SQLite in memory by default, with an optional MySQL CI job for MySQL-specific features (FULLTEXT, locking) [R].
- **Frontend:** Vitest + Testing Library for components, forms, API integration with mocked HTTP, and loading, empty and error states.
- **End-to-end [C]:** twelve workflows, planned with Playwright [R] and added as their phase lands: (1) register as a customer, (2) register as a supplier, (3) create a supplier profile, (4) upload portfolio images, (5) browse suppliers, (6) submit an inquiry, (7) submit an event request, (8) match suppliers, (9) respond to leads, (10) submit a proposal, (11) manage subscriptions, (12) verify suppliers as an administrator.
- **Quality gates:** CI must pass lint, typecheck, tests and build before merge.
- **Backups [R]:** nightly `mysqldump --single-transaction` encrypted to off-site storage, 14 daily + 8 weekly copies; object storage versioning; a restore drill before launch and then quarterly.
- **Maintenance:** monthly dependency updates (`composer audit`, `npm audit`), log rotation, uptime and error monitoring (tool TBD, OD-12).
- Details: `TESTING_STRATEGY.md`.

---

## 18. MVP scope, phased roadmap and future enhancements

| Phase | Scope | Exit gate |
|---|---|---|
| **0 Foundation** | Environment, two apps, Sanctum, CORS, health check, docs, design system, schema/ERD | Owner approves foundation & docs |
| **1 MVP marketplace** | Homepage, categories, discovery, location search, supplier registration, profile management, portfolio, public supplier pages, direct inquiry, admin verification and taxonomy | E2E: supplier onboarding → publish → guest finds → inquiry received |
| **2 Customer & supplier workflows** | Customer accounts, favorites, event requests (capture), inquiry management and messages, notifications, supplier dashboard | E2E customer flows; privacy review |
| **3 Lead generation** | Matching, lead inbox, proposals, comparison, lead tracking and analytics | Matching correctness and fairness tests; lead-quality metrics |
| **4 Monetization** | Plans, entitlements, payments (manual → gateway), featured placements, lead credits *only if validated* | Pricing and terms approved; payment idempotency tests |
| **5 Growth** | SEO landing pages, planning guides, reviews, analytics, expansion across Negros (only), PWA | Per-feature approval |
| **6 Event planner** (owner request 2026-12-25, moved ahead of phase 5) | Private event plans, published plans that admins can hide, "Use this plan", supplier recommendations inside the planner; weddings first (ADR-0008) | Security and UX audits without open critical or high findings; owner real-data check |

Do not build phases at the same time. Each phase is completed, tested and documented before the next one starts [C].

**Explicitly not in MVP [C]/[R]:** video uploads, Elasticsearch, microservices, native mobile apps, event payment collection or escrow, booking calendars (suppliers' own availability calendar is included, WP-9.50), AI recommendations, lead credits before validation.

---

## 19. Business and technical risks and mitigations

| Risk | Severity | Mitigation |
|---|---|---|
| Too few suppliers at launch (empty marketplace) | High | Concierge onboarding of 30–50 Kabankalan suppliers before public promotion; no empty category pages |
| Low customer traffic | High | Local SEO, supplier sharing of profile links, partnerships with venues and coordinators |
| Suppliers won't pay | High | Free tier stays useful; validate willingness to pay before Phase 4; prices are DB-configurable |
| Lead spam or fake event requests | Medium | Customer accounts for event requests, rate limits, verification of contact, admin spam flag, no charges for invalid leads |
| Customer privacy breach | Critical | Minimal sharing, consent, policies, leakage tests, encryption in transit, audit logs |
| Stolen portfolio images / impersonation | High | Verification of supplier activity, rights attestation, report and takedown workflow |
| Duplicate paid deductions | High | Unique constraints, transactions, idempotency keys |
| SPA weak for SEO | Medium | Prerendering or SSR for public pages (OD-08); sitemap of published profiles only |
| Single-VPS outage | Medium | Off-site backups, tested restore, monitoring, documented rebuild |
| Scope creep across phases | Medium | Phase gates, owner approval, changelog |
| Missing PHP image extensions in an environment | Low | Documented prerequisites; health check reports image-driver availability (Phase 1) |

---

## 20. KPIs and business-validation metrics

### 20.1 Supply
Published suppliers per category per area · profile completeness (median) · verified share · time from registration to publication.

### 20.2 Demand and lead quality
Monthly unique visitors (estimated) · search → profile CTR · profile → inquiry rate · inquiries/month · event requests/month · matched suppliers per request · supplier response rate and median first-response time · proposal acceptance rate · self-reported booked outcomes · invalid or spam lead rate.

### 20.3 Business
Free → paid conversion · MRR (monthly recurring revenue, not presented as profit) · churn · ARPPU · CAC (customer acquisition cost) · support load and verification hours per supplier.

### 20.4 Validation gates (proposed targets, not promises)
- Before Phase 4 (monetization): at least 30 published suppliers in Kabankalan across 6+ categories, 100+ inquiries per month, supplier response rate ≥ 50%, and 5+ suppliers stating willingness to pay after a trial.
- Before opening another Negros city or municipality: the above sustained for 3 months, plus a positive or break-even unit-cost trend. Expansion outside Negros is out of scope (§1.3).

---

## 21. Decisions requiring owner approval

| ID | Decision | Needed for | Default until decided |
|---|---|---|---|
| OD-01 | Production domain(s) (e.g. app/api subdomains) | Sanctum cookies, CORS, SEO, email | Local only |
| OD-02 | **Approved 2026-12-19:** supplier submits flexible evidence that demonstrates the business is real and actively operating; an administrator manually reviews and accepts or rejects it. No government ID or personal identity document is required or collected. | Phase 1 verification | Flexible business-activity evidence; manual admin review |
| OD-03 | Guest inquiry and Messenger handoff | Phase 1 | Yes. No customer email/OTP verification. Customer submits an inquiry form; ForeventsPH stores it, copies a formatted message to clipboard, then opens the supplier's Messenger link. Customer manually pastes and sends. Consent, rate limits and spam controls apply. A guest must leave a mobile number or an email (owner 2026-12-26). |
| OD-04 | **Approved 2026-12-25, prices changed 2026-12-30:** Free ₱0 and Pro ₱299 a month or ₱2,990 a year (before: ₱399 and ₱3,990). No other discounts. | Phase 4 | As approved |
| OD-05 | **Approved 2026-12-25:** two plans, as in §10.2 and `docs/superpowers/specs/2026-12-25-paid-plans-worth-buying-design.md`. | Phase 4 | As approved |
| OD-06 | Payment gateway (e.g. PayMongo, Xendit) or manual payments first | Phase 4 | Manual confirmation first |
| OD-07 | **Approved 2026-12-25:** up to 3 places above the results for a category and town, labeled "Featured". A business on Pro buys a week (Monday to Sunday) for ₱99 (owner 2026-12-26; ₱199 before), as in `docs/superpowers/specs/2026-12-25-paid-plans-worth-buying-design.md`. Never mixed with organic ranking. | Phase 4 | As approved |
| OD-08 | SEO rendering for public pages (prerender vs SSR) | Phase 1 public pages | Prerender public routes at build/deploy |
| OD-09 | Object storage provider and VPS provider | Phase 1 uploads (prod), deploy | Local disk in development |
| OD-10 | Enable supplier staff accounts | Phase 2+ | Owner-only |
| OD-11 | Data Protection Officer / privacy contact; legal review of terms and privacy notice | Before real users | Draft documents only |
| OD-12 | Error and uptime monitoring tools (free tiers acceptable?) | Staging | None |
| OD-13 | Final font families and logo artwork | Phase 1 UI polish | **Logo chosen by the owner 2026-12-26:** the F mark with the name foreventsPh. Font still open: Source Sans 3 (provisional) |
| OD-14 | Review eligibility rules (e.g. only after an accepted proposal or confirmed inquiry) | Parked | **Owner 2026-12-26: launch without reviews.** Look again when the site can confirm a real booking |
| OD-15 | Lead caps per supplier and suppliers-per-category limit | Phase 3 | 5 per category; caps configurable |
| OD-16 | Email provider for transactional mail (SMTP/API) | Phase 1 email verification | Log mailer locally |
| OD-17 | GitHub owner/organization and repository visibility | First push | **Resolved (ADR-0003):** one repository `github.com/Yhob2x/foreventsph`, public since 2026-12-27 |
| OD-18 | Install Laravel Boost (Laravel's AI-agent tooling, dev-only)? | Optional | Not installed |
| OD-20 | Keep the old organic discovery signals (Most Visited, Most Inquired, Trending) as public sections, and if so from which phase? | Phase 1 home / Phase 3 analytics | Not shown until real data exists. **2026-12-24 owner:** public rankings at `/rankings` (recognition audit D-2 changed, D-4 kept: at least 5 eligible suppliers per list); never paid, never change search order (§7.4). |
| OD-21 | Minor configurable values marked TBD in BUSINESS_RULES.md (rate-limit values, view de-dup window, image dimension limits, budget bands, audit-log retention, re-review of edits to published profiles, proposal rules on cancellation and withdrawal, proration) | Respective phases | Conservative defaults proposed in BUSINESS_RULES.md |
| OD-19 | Order in which Negros cities/municipalities open after the six launch towns (§1.3) | First expansion | The six launch towns only |

---

## 22. Documentation governance

- `MASTER_BLUEPRINT.md` governs scope, business rules, behavior and technical direction. `UI_UX_GUIDELINES.md` governs visual standards, layout, components and UX.
- All other documents must stay consistent with these two. When a conflict is found, fix it or raise it. Never contradict silently.
- Approved changes: update the relevant documents, add an ADR in `docs/adr/` for architectural or product decisions, and add a `docs/CHANGELOG.md` entry.
- Unresolved items are marked `TBD` and listed in §21.
- Documentation describes **implemented** behavior only when labeled as such. Planned behavior is labeled with its phase.

### Version history
| Version | Date | Change |
|---|---|---|
| 2.1.1 | 2026-12-27 | Owner decision: Candoni, Cauayan, Hinoba-an, Ilog and Sipalay City open at launch together with Kabankalan City (§1.3, OD-19) |
| 2.1.0 | 2026-12-25 | Owner request: event planner, published event plans and "Use this plan" (M34–M36, phase 6, ADR-0008). A supplier marked "selected" in a plan is a private note, not a booking. The planner's recommendation score is used nowhere else |
| 2.0.2 | 2026-12-19 | Schema review: M26 split Phase 1/4; Most viewed sort moved to Phase 3; matching criteria merged (8 → 7); Phase 1 inquiry notification is email + inbox. Review fixes: Free-plan limits seeded in Phase 1; customer contact revealed only after a customer action (§8.5); rate-limit status corrected; ULID scope clarified; policy names aligned |
| 2.0.1 | 2026-12-19 | Owner decision: market limited to Kabankalan first, then Negros-wide; no expansion beyond Negros (§1.3, OD-19) |
| 2.0.0 | 2026-12-19 | New blueprint from the owner's master development prompt (Laravel + React/Vite + MySQL); supersedes `MASTER_BLUEPRINT.mb` v1.0.3 per ADR-0002 |
