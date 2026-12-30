# foreventsPh — Product Requirements Document (PRD)

| | |
|---|---|
| Document | FEPH-DOC-PRD |
| Version | 0.1.0 (draft) |
| Last updated | 2026-12-19 |
| Status | **Draft — awaiting owner review** |
| Governed by | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) v2.0.2 (FEPH-MB-002) |
| Related | [`BUSINESS_RULES.md`](./BUSINESS_RULES.md) · [`DEVELOPMENT_ROADMAP.md`](./DEVELOPMENT_ROADMAP.md) · [`SYSTEM_OVERVIEW.md`](./SYSTEM_OVERVIEW.md) · `UI_UX_GUIDELINES.md` |

> **How to read this document.** It turns the blueprint into user stories and testable acceptance criteria. It introduces **no new business decisions**. Decision tags follow the blueprint: **[C]** confirmed by the owner, **[R]** recommended (binding once the owner approves), **[A]** assumption, **[TBD]** open decision (OD-xx, blueprint §21). Any [R] value that is *not* already in the blueprint carries a short justification and needs owner approval. Requirement IDs `REQ-Mxx-nn` cross-reference blueprint `FR-xx` / `NFR-xx` / section numbers and business rules `BR-xxx`. Nothing here is implemented unless [`DEVELOPMENT_ROADMAP.md`](./DEVELOPMENT_ROADMAP.md) says so.

---

## 1. Problem statements

### 1.1 Customers
- People planning a wedding, birthday, debut, christening or company event in Kabankalan City find it hard to learn **who** offers a service locally, **what** their work looks like and **roughly what** it costs, without asking around one supplier at a time.
- Comparing suppliers is slow: portfolios, packages and contact details are scattered and inconsistent.
- An event needs several services (catering, photography, sounds and lights…). Today the customer repeats the same details to every supplier.
- Customers hesitate to share their phone number or event details with businesses they do not know.

### 1.2 Suppliers
- Local suppliers rely on word of mouth and their own social pages, which mostly reach people who already know them.
- They lack a simple, professional place to present their best work, services and packages to new customers in their service area.
- They cannot easily see whether their profile generates interest (views, contact clicks, inquiries).
- They need leads that match what they actually offer, where and when they work — not spam or events outside their area.

> No market statistics are claimed here. Demand and supply are measured after launch through the KPIs in blueprint §20.

## 2. Goals and non-goals

### 2.1 Goals
| ID | Goal | Measured by (blueprint §20) |
|---|---|---|
| G-1 | Customers in Kabankalan City can find relevant, published suppliers by category, location and event type | Search → profile CTR; profile → inquiry rate |
| G-2 | Suppliers can publish a professional, portfolio-first profile quickly | Time from registration to publication; profile completeness |
| G-3 | Customers can contact suppliers directly and safely | Inquiries/month; supplier response rate |
| G-4 | Customers can post one event request for several services and receive comparable proposals (Phases 2–3) | Event requests/month; matched suppliers per request; proposal acceptance rate |
| G-5 | Prove lead quality and supplier willingness to pay **before** monetizing (Phase 4) | Validation gate, blueprint §20.4 |
| G-6 | Grow across Negros only when each new area passes the validation gate | §20.4, OD-19 |
| G-7 | Keep trust: honest copy, fair ranking, privacy by design | Invalid/spam lead rate; audit completeness; zero private-data leakage in API tests |

### 2.2 Non-goals (blueprint §1.3, §2.2, §18)
- Any market outside Negros Island (other Western or Central Visayas provinces, or nationwide) — out of scope by owner decision 2026-12-19 [C].
- Taking bookings, managing booking calendars, collecting event payments, escrow or booking commissions.
- Selling the *Verified* badge or letting paid plans change organic ranking.
- General-purpose chat (inquiry messages are short, text-only and tied to one inquiry).
- Video uploads (external video links only), native mobile apps, AI recommendations, Elasticsearch, microservices.
- Lead credits before lead quality is validated.
- Collecting PhilSys or government ID data for supplier verification (pending OD-02).

## 3. Personas

| Persona | Description | Needs | Account / phase |
|---|---|---|---|
| **Guest visitor** ("Ana", planning a 100-guest birthday) | Browses on a phone, often on mobile data | Fast pages, real photos, clear "from" prices or "price on request", a way to ask without signing up | No account; may send a direct inquiry (default pending OD-03) — Phase 1 |
| **Customer** | Returning planner arranging several services | Save suppliers, send one request for several services, compare proposals, track replies | Free account — Phase 2 |
| **Supplier owner** ("Ben", local photographer) | Small business, manages everything from a phone | Easy profile setup, showcase best photos, matching leads, see interest | Supplier account — Phase 1 |
| **Administrator** | foreventsPh operations staff | Efficient review queue, clear evidence, reasons and audit trail, taxonomy control | Created by a super-admin — Phase 1 |

Persona names are illustrative only; they are not real people or suppliers.

---

## 4. Requirements and user stories by phase

Acceptance criteria use **Given / When / Then**. "Published supplier" always means the eligibility in BR-001. Phase 1 is specified in most detail; later phases are lighter but still testable and will be expanded before each phase starts.

### PHASE 1 — MVP marketplace

#### M01 Public homepage
| Req | Requirement | Refs |
|---|---|---|
| REQ-M01-01 | Homepage offers a search entry (keyword, category, location) and lists active categories that have at least one published supplier. | FR-01, §7.1, BR-004 |
| REQ-M01-02 | Homepage shows only real, published supplier content; empty sections are hidden, never filled with placeholder suppliers. | §19, BR-004, BR-341 |
| REQ-M01-03 | Meets mobile-first, accessibility and performance targets. | NFR-01, NFR-02, NFR-03 |

- **US-M01-01** As a guest, I want to start a search from the homepage so that I quickly reach relevant suppliers.
  - *Given* I am on the homepage on a 360 px screen, *when* I choose "Photography" and "Kabankalan City" and submit, *then* I land on the directory with `?category=photography&location=kabankalan-city` in the URL and see matching published suppliers.
- **US-M01-02** As the owner, I want no fake content on the homepage.
  - *Given* a category has no published supplier, *when* the homepage loads, *then* that category is not promoted and no sample supplier cards appear.
  - *Given* no supplier is published yet, *when* the homepage loads, *then* it shows an honest message (e.g. suppliers are being onboarded) and the supplier-registration call to action.

#### M02 Supplier directory and search results
| Req | Requirement | Refs |
|---|---|---|
| REQ-M02-01 | Search by keyword, category, location (city/municipality) and event type; paginated (page size 12–24, max 50). | FR-01, NFR-08, §7.5 |
| REQ-M02-02 | Filters: city/municipality, category, budget range, availability (only where data exists), verified status. | §7.1, §7.3 |
| REQ-M02-03 | Only eligible published suppliers appear. | §7.2, BR-001 |
| REQ-M02-04 | Default order "Relevance" per §7.4; other sorts: Newest, Most viewed (trailing 30 days), Price low→high. Paid plans never change organic order. | §7.4, BR-090–BR-097 |
| REQ-M02-05 | Every filter and the page number are in URL query parameters so back/forward and sharing work. | §7.5 |
| REQ-M02-06 | Designed loading, empty and error states; an empty result suggests widening filters and never shows fake suppliers. | §17, BR-004 |
| REQ-M02-07 | Search API p95 ≤ 500 ms under pilot load; no N+1 queries. | NFR-04, NFR-09 |

- **US-M02-01** As a guest, I want to filter by category and location so that I only see suppliers who serve my event area.
  - *Given* supplier A is based in another Negros city but lists Kabankalan City as a service area and offers photography, and supplier B is based in Kabankalan but does not offer photography, *when* I filter Photography + Kabankalan City, *then* A appears and B does not.
- **US-M02-02** As a guest, I want a budget filter that does not hide suppliers just because they publish no price.
  - *Given* a budget maximum of ₱20,000, *when* results load, *then* suppliers with a package `price_from` ≤ ₱20,000 appear first, suppliers without any price appear after them, and suppliers whose lowest price is above ₱20,000 do not appear.
- **US-M02-03** As a guest, I want to share a results page.
  - *Given* I am on page 2 of filtered results, *when* I open the copied URL in another browser, *then* the same filters and page are shown.
- **US-M02-04** As the owner, I want subscription plans to have no effect on organic order.
  - *Given* two suppliers with identical relevance inputs, one on a paid plan, *when* results are sorted by Relevance, *then* their order is decided only by §7.4 factors and the documented tie rule, never by plan.

#### M03 Category pages
| Req | Requirement | Refs |
|---|---|---|
| REQ-M03-01 | Each active category with ≥ 1 published supplier has a public page listing its suppliers, with the same filters and pagination as M02. | §7.2, §7.5 |
| REQ-M03-02 | Categories with no published supplier are not linked publicly and are excluded from sitemaps and indexing. | §19, BR-004 |
| REQ-M03-03 | Unique title and description per category page; brand spelled foreventsPh. | Brand rule, OD-08 |

- **US-M03-01** *Given* "Catering" has 3 published suppliers, *when* I open the Catering page, *then* I see those 3 and no others. *Given* "Cakes & Desserts" has none, *when* its page is requested, *then* an honest empty state appears and the page is marked not indexable.

#### M04 Location pages
| Req | Requirement | Refs |
|---|---|---|
| REQ-M04-01 | A location page lists published suppliers whose **service area** includes that location, or its province when the supplier covers the whole province. | FR-03, §7.3, BR-041 |
| REQ-M04-02 | Location pages exist only for **active** Negros locations with ≥ 1 published supplier; others are not indexed. The six launch towns of BR-046 are active at launch. | §1.3, OD-19, BR-004, BR-046 |

- **US-M04-01** *Given* a supplier serves all of Negros Occidental, *when* I open the Kabankalan City page, *then* that supplier is listed. *Given* a supplier is *based* in Kabankalan but its service areas exclude it, *then* it is not listed (base location and service area are separate, FR-03).

#### M05 Supplier profile / landing page
| Req | Requirement | Refs |
|---|---|---|
| REQ-M05-01 | Public URL `/suppliers/{slug}`; slug unique, lowercase, stable; a slug change creates a redirect from the old slug. | FR-02, BR-007 |
| REQ-M05-02 | Shows name, tagline, description, categories, base location, service areas, services and packages, portfolio, supplier-chosen public contact channels, external video links, and the Verified badge only when verified. | §4.4, §15, BR-021 |
| REQ-M05-03 | Draft, pending, unpublished, suspended, rejected or deleted suppliers return "not found" to the public, with no data in the response. | §7.2, NFR-07, BR-001 |
| REQ-M05-04 | Primary action is "Send inquiry"; never "Book now". | §9.1, §5 below |
| REQ-M05-05 | Profile views and contact clicks are recorded as separate analytics events, storing only hashed or truncated IPs. | §9.5, §14.2, BR-270–BR-272 |

- **US-M05-01** As a guest, I want a portfolio-first profile so I can judge the supplier's work.
  - *Given* a published supplier, *when* I open `/suppliers/{slug}`, *then* I see visible portfolio photos (WebP variants), packages with "From ₱x" where priced, and a "Send inquiry" button.
- **US-M05-02** *Given* the supplier changed its slug from `old-name` to `new-name`, *when* I open `/suppliers/old-name`, *then* I am redirected to `/suppliers/new-name`.
- **US-M05-03** *Given* a supplier is unpublished, *when* anyone other than its members or an admin opens its URL or API resource, *then* they receive 404 and no profile fields.
- **US-M05-04** *Given* a published but unverified supplier, *then* no Verified badge appears; *given* the latest verification is `verified`, *then* the badge appears with the explanation in §5.3.

#### M06 Portfolio gallery
| Req | Requirement | Refs |
|---|---|---|
| REQ-M06-01 | Gallery shows only `visible` items in the supplier's order, with captions and alt text; `hidden` and `hidden_by_plan` items never appear publicly. | §10.4, BR-062, BR-065 |
| REQ-M06-02 | Images served as WebP variants (`thumb` 400 w, `card` 800 w, `large` 1600 w); originals never public; EXIF/GPS stripped. | §15, BR-066 |
| REQ-M06-03 | Keyboard-accessible lightbox; no layout shift while images load. | NFR-02, NFR-03 |

- **US-M06-01** *Given* a supplier has 8 visible and 2 hidden photos, *when* I open the gallery, *then* exactly 8 appear in the supplier's order and the API response contains no reference to the hidden 2.

#### M07 Direct inquiry
| Req | Requirement | Refs |
|---|---|---|
| REQ-M07-01 | Form fields: name, optional email/mobile, event type, date, location, guest count, budget (optional), message and **consent checkbox**. Messenger is the primary handoff; contact email/mobile are not mandatory. | §9.1, FR-05 |
| REQ-M07-02 | Server-side validation, rate limits and a spam heuristic run before saving. The thresholds (owner 2026-12-30, ADR-0011): 5 saved inquiries/hour per customer account, 30/hour per IP for guests, 5/hour per guest contact, 3/day per contact per supplier. The same inquiry sent again is saved once (BR-120). | FR-05, §9.1, §12, BR-112–BR-114, BR-120 |
| REQ-M07-03 | Creates a `supplier_inquiries` record (`status = new`) with consent timestamp and wording version. The UI copies a formatted inquiry message and opens the supplier's Messenger destination; customer manually pastes and sends. | §9.1, §14.3, BR-111 |
| REQ-M07-04 | Confirmation copy: "Your inquiry details have been saved. Messenger is opening—paste the copied message and tap Send to contact the supplier." Never claim that Messenger sent the message, a booking was made or a reply is guaranteed. | §9.1, BR-116 |
| REQ-M07-05 | Guests may submit inquiries without an account or customer email/OTP verification. A consented, rate-limited form submission is stored, formatted for clipboard copying, and followed by opening the supplier's Messenger destination; the customer manually pastes and sends. | §3.1, OD-03 |
| REQ-M07-06 | The supplier can list inquiries addressed to its business and set status viewed/responded/closed with an outcome. *(Minimum Phase 1 supplier view; full management is M18.)* [R] — justification: the Phase 1 exit gate requires "inquiry received" and §4.2 lists an inquiry inbox. | §4.2, §9.2, §18 |
| REQ-M07-07 | A supplier member cannot send an inquiry to their own business. | §3.2 |
| REQ-M07-08 | Customer contact details never appear on any public endpoint. | NFR-07, §14.3 |
| REQ-M07-09 | The supplier reuses the existing Facebook Page URL field; ForeventsPH derives an `m.me` destination from supported Page vanity URLs, and by number for a Page without a username (owner 2026-12-26, WP-9.11). Group links and legacy Page URLs are refused. A personal profile is accepted too (owner 2026-12-26, WP-9.12); an admin checks before publishing that the link belongs to the business. No separate Messenger URL field or database migration is required. | §9.1, BR-114 |

- **US-M07-01** As a guest, I want to ask a supplier about my event without creating an account.
  - *Given* I am on a published supplier's profile, *when* I complete the form, tick consent and submit, *then* an inquiry is stored with `status = new`, the message is copied to my clipboard, Messenger opens, and I am instructed to paste and send. The supplier can also see the saved inquiry in the ForeventsPH inbox.
- **US-M07-02** *Given* I leave the consent box unticked, *when* I submit, *then* the API returns 422 with a field error on consent and nothing is stored.
- **US-M07-03** *Given* the inquiry limit for my IP or contact has been reached, *when* I submit again, *then* I receive 429 with a friendly retry message and nothing is stored.
- **US-M07-04** As a supplier, *given* a new inquiry for my business, *when* I open my inquiry list, *then* I see it with the details the customer submitted; *when* I open it, *then* its status becomes `viewed`.
- **US-M07-05** *Given* I am a member of supplier A, *when* I request an inquiry addressed to supplier B, *then* I receive 403 or 404 and no data.

#### M08 Supplier registration and authentication
| Req | Requirement | Refs |
|---|---|---|
| REQ-M08-01 | Supplier self-registration with email + password; email verification required before submitting a profile for review. | §4.2, §13 |
| REQ-M08-02 | Login, logout, password reset; named `login` limiter: 5 attempts per minute per email + IP; named `registration` limiter (values [TBD, new]). Built with this module (only the default `api` limiter exists today). | §12, §13 [C] |
| REQ-M08-03 | Sanctum SPA cookie auth (`/sanctum/csrf-cookie`, session cookie, `X-XSRF-TOKEN`). | §12 [C] |
| REQ-M08-04 | Public sign-up never creates an admin; roles never escalate through client input. | §3.1, BR-330 |
| REQ-M08-05 | Registration creates the user, a draft supplier and a `supplier_users` row with role `owner`. | §3.1, §4.2 |

- **US-M08-01** *Given* I register as a supplier with valid details, *then* my account exists, a verification email is sent (log mailer locally until **OD-16**), and I can start a draft profile.
- **US-M08-02** *Given* I send `role=admin` in the registration payload, *then* the field is ignored and my account has only the supplier role.
- **US-M08-03** *Given* 5 failed logins for one email from one IP within a minute, *when* I try a 6th, *then* I receive 429.
- **US-M08-04** *Given* my email is not verified, *when* I try to submit my profile for review, *then* I am told to verify my email first.

#### M09 Supplier business profile, categories, service areas
| Req | Requirement | Refs |
|---|---|---|
| REQ-M09-01 | Supplier edits name, tagline, description, base location, public contact channels and external video links (allowlist: YouTube, Vimeo, Facebook). | §4.2, §15 |
| REQ-M09-02 | Supplier selects one or more categories and one or more service areas, separate from base location; only active Negros locations are selectable. | FR-03, §1.3, BR-046 |
| REQ-M09-03 | Number of service areas limited by entitlement `service_areas.max` (seed Free = 3), resolved through `EntitlementService` from the default Free plan seeded in Phase 1. | §10.1, §10.2, BR-045, BR-224 |
| REQ-M09-04 | Only members of the supplier (`supplier_users`) can edit it; enforced by Policy. | §13 |
| REQ-M09-05 | A completeness indicator shows what is missing before submission. | §7.4 |

- **US-M09-01** *Given* I own a draft supplier, *when* I add Photography and Videography and the service area Kabankalan City, *then* they are saved and shown in my profile preview.
- **US-M09-02** *Given* the Free limit of 3 service areas and I already have 3, *when* I add a 4th, *then* the API returns 422 explaining the limit and nothing is saved.
- **US-M09-03** *Given* I add a video link from a domain outside the allowlist, *then* it is rejected with a validation error.

#### M10 Services and packages
| Req | Requirement | Refs |
|---|---|---|
| REQ-M10-01 | Supplier creates services (per category) and packages with name, description, inclusions and optional `price_from` (DECIMAL, PHP). | §7.3, §11.1 |
| REQ-M10-02 | Priced packages display "From ₱x"; unpriced display "Price on request" [R]. Never shown as a final quote. | BR-080–BR-084 |
| REQ-M10-03 | Soft delete; deleted packages disappear publicly. | §11.1 |

- **US-M10-01** *Given* I create a package "Birthday coverage" with `price_from` 8000, *when* my profile is published, *then* the profile shows "From ₱8,000" and the budget filter can match it.
- **US-M10-02** *Given* a package without a price, *then* it shows "Price on request" and the supplier is sorted after priced matches when a budget filter is set.

#### M11 Portfolio management
| Req | Requirement | Refs |
|---|---|---|
| REQ-M11-01 | Upload JPEG/PNG/WebP ≤ 10 MB with real MIME sniffing and dimension limits; client filenames never trusted. | FR-04, §15 |
| REQ-M11-02 | Photo limit `portfolio.max_photos` (seed Free = 6, from the default Free plan seeded in Phase 1 — §10.1) enforced on the server via `EntitlementService` inside a transaction with a row lock. Uploads use a named `uploads` rate limiter (values [TBD, new]). | FR-04, §10.1, §12, §15, BR-060–BR-061, BR-224 |
| REQ-M11-03 | Queued processing: strip EXIF/GPS, auto-orient, produce WebP `thumb`/`card`/`large`; original kept private. Requires PHP `gd` or `imagick`. | §15 |
| REQ-M11-04 | Reorder, caption, alt text, show/hide, soft delete. | §5 M11 |
| REQ-M11-05 | Rights attestation on upload (supplier holds the rights, including attendee consent where relevant). | §3.3, §19 |
| REQ-M11-06 | Storage usage indicator. | §15 |

- **US-M11-01** *Given* I am on the Free plan with 6 portfolio items, *when* I upload a 7th, *then* I receive 422 "Your plan allows 6 photos" and nothing is stored.
- **US-M11-02** *Given* I have 5 items and two uploads arrive in parallel, *then* exactly one succeeds and I end with 6.
- **US-M11-03** *Given* I upload a file named `.jpg` that is actually a PDF, *then* it is rejected.
- **US-M11-04** *Given* my upload contains GPS EXIF data, *when* processing completes, *then* no public variant contains EXIF/GPS data.
- **US-M11-05** *Given* I am a member of supplier A, *when* I try to reorder or delete an item of supplier B, *then* I receive 403/404.

#### M12 Supplier verification and publication review
| Req | Requirement | Refs |
|---|---|---|
| REQ-M12-01 | Supplier submits the profile for review (`draft` → `pending_review`) with evidence of legitimate supplier activity; **no government ID** (pending **OD-02**). | §4.2, §14.3, BR-020–BR-024 |
| REQ-M12-02 | Admin review queue: approve / needs info / reject; a written reason is required for needs info, reject, unpublish, suspend and revoke. | §4.3, FR-11, BR-310 |
| REQ-M12-03 | Verification and publication are independent decisions. | §4.4, BR-025 |
| REQ-M12-04 | Every decision audited (actor, time, reason, before/after summary). | FR-11, §13 |
| REQ-M12-05 | The supplier is told the outcome and the reason. | §3.3 |
| REQ-M12-06 | Verification evidence deleted 90 days after the decision unless disputed. | §14.2, BR-292 |

- **US-M12-01** *Given* a supplier in `pending_review`, *when* an admin approves verification and publication, *then* `supplier_verifications.status = verified`, `suppliers.status = published`, the supplier appears in search, and an audit entry exists.
- **US-M12-02** *Given* an admin chooses "Reject" without a reason, *then* the API returns 422.
- **US-M12-03** *Given* an admin unpublishes a supplier with a reason, *then* it disappears from search, category and location pages and the sitemap, and the supplier sees the reason.
- **US-M12-04** *Given* the evidence form, *then* it does not ask for a PhilSys or any government ID number or image.

#### M13 Taxonomy admin (categories, event types, locations)
| Req | Requirement | Refs |
|---|---|---|
| REQ-M13-01 | Admins create, rename, order and activate/deactivate categories, event types and locations (province → city/municipality). | §1.5, BR-040 |
| REQ-M13-02 | Seeds: launch categories and event types from §1.5 [R]; Negros locations with **only the six launch towns of BR-046 active** [C]. Other Negros cities/municipalities may be seeded inactive [R] — justification: lets admins open areas per OD-19 without a release. No locations outside Negros Island. | §1.3, §1.5, OD-19, BR-046 |
| REQ-M13-03 | Deactivating a term never deletes supplier data; it removes the term from public filters. Slugs are stable. | BR-042, BR-043 |
| REQ-M13-04 | All changes audited. | §13 |

- **US-M13-01** *Given* an admin deactivates "Hosts & Entertainment", *then* it disappears from public filters and its page is not indexed, while suppliers keep the assignment in their data.
- **US-M13-02** *Given* an admin tries to add a location outside Negros Island, *then* the system refuses it (market boundary, BR-046).

#### M14 About, Contact, Terms, Privacy pages
| Req | Requirement | Refs |
|---|---|---|
| REQ-M14-01 | Static pages with owner-approved content; Privacy notice and Terms published **before any real personal data is collected**. | §14.3, OD-11 |
| REQ-M14-02 | Contact page gives the privacy contact for data-subject requests (DPO contact, **OD-11**). | §14.3 |

- **US-M14-01** *Given* the privacy notice has not passed legal review, *then* the platform is not opened to real users (launch checklist blocks it).

#### M33 (Phase 1 part) Audit logs and platform settings
| Req | Requirement | Refs |
|---|---|---|
| REQ-M33-01 | `audit_logs` records actor, action, auditable type/id, redacted changes, IP hash, user agent, request id, timestamp for all admin actions and verification decisions. | §13, FR-11 |
| REQ-M33-02 | Admins can view and filter audit logs; logs are append-only. | §13, BR-312 |
| REQ-M33-03 | `platform_settings` holds configurable values; changes audited. | §8.4 |
| REQ-M33-04 | Plan tables (`subscription_plans`, `subscription_features`, `subscription_limits`) exist from Phase 1 with **only the default Free plan** seeded; there is no plan editor, paid plan, subscription or payment before Phase 4. | §10.1, BR-222–BR-224 |

- **US-M33-01** *Given* any admin decision on a supplier, *then* exactly one audit entry exists with the required reason and the request id from `X-Request-Id`.

**Phase 1 exit gate (blueprint §18):** E2E — supplier onboarding → publish → guest finds supplier → inquiry received.

---

### PHASE 2 — Customer and supplier workflows

#### M15 Customer registration, login, profile, settings
- REQ-M15-01 Customer self-registration, email verification, login/logout, password reset, same throttling as M08. Refs §3.1, §13. **Amended by ADR-0006 (2026-12-20):** customers sign up and sign in with Google only; no password, email verification or password reset.
- REQ-M15-02 Account settings: edit profile, contact preferences, **delete account**, **export my data**. Refs §4.1, §14.3, BR-296.
- REQ-M15-03 One account may hold both customer and supplier roles. Refs §3.1 [R].
- **US-M15-01** *Given* I request account deletion, *then* my account is deactivated immediately and my personal data is deleted or anonymized within account lifetime + 30 days. *(Handling of inquiries already shared with suppliers: Q-05.)*
- **US-M15-02** *Given* I request a data export, *then* I receive my profile, favorites, inquiries and event requests in a machine-readable file, and the export is audited.

#### M16 Favorites
- REQ-M16-01 Signed-in customers save and remove published suppliers. Refs §3.2.
- **US-M16-01** *Given* a saved supplier becomes unpublished, *when* I open my favorites, *then* it shows as "no longer available" without profile details.

#### M17 Event requests (capture)
- REQ-M17-01 One request holds event type, date, location (active Negros location), guest count, total budget (optional per-service budget [R]), one or more service categories, notes and consent. Refs §8.1, FR-06.
- REQ-M17-02 States `draft` → `submitted` (→ `matching` → `open` from Phase 3) → `closed` | `expired` | `cancelled`; admin `rejected_spam`. Refs §8.2, BR-130–BR-137.
- REQ-M17-03 Event date must be in the future; the request expires automatically when the date passes. Refs §8.2.
- REQ-M17-04 Customer contact and event details are never public. Refs §14.3.
- **US-M17-01** *Given* I select Catering, Photography and Sounds & Lights for one birthday, *when* I submit with consent, *then* one request with three requested categories is stored as `submitted`.
- **US-M17-02** *Given* my event date passes while the request is `submitted` or `open`, *then* the scheduler sets it to `expired`.
- **Decided (Q-03, 2026-12-23):** in Phase 2 the customer is told "Request received"; suppliers cannot see it yet and admins may follow up.

#### M18 Inquiry management and messages
- REQ-M18-01 Signed-in customers see their inquiries and statuses; suppliers manage an inbox with filters and outcomes. Refs §9.2.
- REQ-M18-02 `inquiry_messages`: short text-only exchange per inquiry, rate-limited, with report-abuse; no attachments in the MVP. Refs §9.3.
- **US-M18-01** *Given* an inquiry between me and supplier A, *when* I send a message, *then* only supplier A's members and I (and admins for moderation, audited) can read it.
- **US-M18-02** *Given* I try to attach a file, *then* the API rejects it.

#### M19 Notifications
- REQ-M19-01 In-app and email notifications for: new inquiry, new message, verification decision; from Phase 3 new lead, proposal received/accepted. Email provider **OD-16**. Refs §9.1, §5.
- REQ-M19-02 Notifications never carry more private data than the recipient may see. Refs §8.5, NFR-07.
- **US-M19-01** *Given* a supplier receives a new inquiry, *then* an in-app notification and an email are created; the email links to the inquiry rather than repeating the customer's contact details [R] — justification: limits exposure if the email is forwarded.

#### M20 Supplier dashboard
- REQ-M20-01 Overview: publication and verification status, completeness, new inquiries, counts of views, contact clicks and inquiries per `analytics.level`. Refs §4.2, §10.2.
- **US-M20-01** *Given* my profile had 40 recorded views and 3 inquiries in the last 30 days, *then* the dashboard shows exactly those numbers with their definitions (BR-270–BR-276) and no invented benchmarks.

**Phase 2 exit gate:** E2E customer flows pass; privacy review completed (blueprint §18).

---

### PHASE 3 — Lead generation

#### M21 Matching and lead distribution
- REQ-M21-01 Matching per requested category applies §8.3 criteria in order and never sends a lead to an ineligible supplier. Refs FR-07, BR-150–BR-159.
- REQ-M21-02 Up to N suppliers per category (default 5, `platform_settings.lead_max_suppliers_per_category`, **OD-15**); ties go to fewest leads in the last 7 days. Refs §8.4.
- REQ-M21-03 `lead_matches` row per candidate (score, reason); `lead_distributions` row per recipient; queued, transactional, idempotent per (request, supplier). Refs §8.4.
- REQ-M21-04 No match → the customer is told honestly; the request stays visible to admins for manual follow-up. Refs §8.4.
- **US-M21-01** *Given* 8 eligible photographers and N = 5, *then* exactly 5 receive the lead, chosen by score, and re-running the job creates no duplicates.
- **US-M21-02** *Given* a supplier marked unavailable on the event date, *then* it is not a recipient and its `lead_matches` row records the reason.
- **US-M21-03** *Given* the customer did not consent, *then* matching does not run.

#### M22 Lead inbox and status tracking
- REQ-M22-01 The supplier sees only event type, date, city/municipality, guest count, budget band, requested services and notes — never the customer's name, phone or email — until the customer acts (REQ-M24-03). Refs §8.5, BR-170, BR-171.
- REQ-M22-02 The supplier can respond with a proposal, decline (always free) or ignore. Refs FR-08.
- **US-M22-01** *Given* a new lead, *when* I open it, *then* the API response contains no customer name, email or phone.
- **US-M22-03** *Given* I have submitted a proposal for a lead, *when* I open the lead again, *then* the customer's contact details are still hidden; I can communicate only through the proposal/inquiry thread until the customer accepts or shares contact.
- **US-M22-02** *Given* I decline a lead, *then* no charge or credit change occurs.

#### M23 Proposals and proposal items
- REQ-M23-01 Proposal: title, summary, line items (description, quantity, unit price), total, validity date, terms note. States `draft` → `sent` → `viewed` → `accepted` | `declined` | `expired` | `withdrawn`. Refs §9.4.
- REQ-M23-02 Total computed on the server from items (DECIMAL) [R] — justification: avoids client-side tampering and float errors (§11.1).
- **US-M23-01** *Given* a sent proposal passes its validity date without acceptance, *then* it becomes `expired` and can no longer be accepted.

#### M24 Proposal comparison
- REQ-M24-01 Customer compares proposals for the same event request side by side per category. Refs FR-09.
- REQ-M24-02 Accepting records intent and reveals the customer's chosen contact details **to that supplier only**, per consent; copy states it is not a booking or payment. Refs §8.5, §9.4, BR-171, BR-185.
- REQ-M24-03 The customer can choose "Share my contact" with a specific supplier without accepting a proposal. Submitting a proposal alone never reveals contact details (prevents contact harvesting). Refs §8.5, BR-171.
- **US-M24-01** *Given* two photography proposals, *when* I open the comparison, *then* both appear side by side with totals, items and validity; *when* I accept one, *then* I see the message in §5.2, and only the accepted supplier can now see my chosen contact details.
- **US-M24-02** *Given* supplier B sent me a proposal I have not accepted, *when* I choose "Share my contact" with supplier B, *then* B can see my chosen contact details and a consent record (timestamp, wording version) is stored; other suppliers still cannot.

#### M25 Lead and profile analytics
- REQ-M25-01 Supplier analytics per `analytics.level`; admin aggregate reports for §20 KPIs. Refs §20, BR-270–BR-276.
- **US-M25-01** *Given* a customer clicked a supplier's phone link twice, *then* contact clicks = 2 and the inquiry count is unchanged.

**Phase 3 exit gate:** matching correctness and fairness tests pass; lead-quality metrics reviewed.

---

### PHASE 4 — Monetization *(only after the §20.4 validation gate and owner decisions OD-04–OD-07)*

#### M26 Subscription plans, features, limits
- REQ-M26-01 Super admins edit plans, prices, features and limits without code changes; the paid plan (Pro) is seeded in this phase — the tables and the Free plan already exist from Phase 1. Refs FR-10, §10.1.
- REQ-M26-02 `EntitlementService` resolves limits from the active or grace-period subscription, else the default plan. Refs §10.3.
- **US-M26-01** *Given* a super admin changes Pro `portfolio.max_photos` from 60 to 80, *then* Pro suppliers can upload up to 80 without a deployment, and the change is audited.

#### M27 Supplier subscriptions, billing, payment history
- REQ-M27-01 Upgrade, renewal, failed payment (`past_due`, grace 7 days configurable), expiry, cancellation (active until period end), refunds and admin adjustments per §10.4. Refs BR-220–BR-236.
- REQ-M27-02 Manual payment confirmation by an admin first; gateway **OD-06**. Refs §10.4.
- **US-M27-01** *Given* a Pro supplier with 60 visible photos expires to Free (12), *then* 48 items become `hidden_by_plan` (the 12 lowest-ordered visible stay), none are deleted, and all 60 return on re-upgrade.
- **US-M27-02** *Given* an admin confirms the same payment reference twice, *then* only one payment is recorded.
- **US-M27-03** *Given* I have 20 days of Pro left and pay for a year, *when* an admin confirms it, *then* my plan ends one year and 20 days from now (BR-233).

#### M28 Featured placements
- REQ-M28-01 Featured slots are labeled "Featured" or "Sponsored", separate from organic results, and change neither organic order nor popularity signals. Positions and pricing **OD-07**. Refs §2.2, §7.4, BR-250–BR-255.
- **US-M28-01** *Given* supplier X is featured, *then* it appears in the labeled slot and its organic position is identical to what it would be without the placement.

#### M29 Lead credits *(only if validated)*
- REQ-M29-01 Each chargeable action is explicit, priced before confirmation and recorded; unique constraint + transaction + row lock prevent duplicate deductions; automatic refund for invalid, duplicate or spam leads. Refs §9.6, BR-200–BR-209.
- **US-M29-01** *Given* I double-click "Unlock lead contact", *then* exactly one deduction is recorded.

**Phase 4 exit gate:** pricing and terms approved; payment idempotency tests pass.

---

### PHASE 5 — Growth *(each feature needs its own approval)*

#### M30 Reviews, responses, reports
- REQ-M30-01 Reviews only from eligible customers (rules **OD-14**); supplier response; report and moderation. Never fabricated, never copied from other sites as native, no review structured data without real reviews. Refs §5, BR-260–BR-266.
- **US-M30-01** *Given* a customer who does not meet the eligibility rule, *when* they try to review, *then* the API refuses with 403.

#### M31 SEO landing pages and event planning guides
- REQ-M31-01 Landing pages only for active Negros locations and categories with real approved content; thin pages not indexed. Refs ADR-0002 (carried-forward SEO rules), OD-08, §1.3.
- **US-M31-01** *Given* a "wedding photographers in {Negros location}" page with fewer published suppliers than the agreed threshold [TBD, Q-07], *then* it is `noindex`.

#### M32 PWA improvements
- REQ-M32-01 Installable PWA, manifest name "foreventsPh", offline fallback page; no private data cached offline [R] — justification: shared phones are common and cached private data would breach §14.3.
- **US-M32-01** *Given* I install the app, *then* the home-screen label reads "foreventsPh".

#### Expansion within Negros (not a module; uses M13)
- Opening a new Negros city or municipality is an admin activation of an existing location after the §20.4 gate and the owner's OD-19 decision. *Given* an area has not passed the gate, *then* it stays inactive and invisible in public filters.

#### M33 (Phases 2–4 increments) Reports and settings
- Admin reports for §20 KPIs; data-export audit; plan and payment adjustments audited. Refs §13, §20.

---

## 5. Content and UX copy rules

### 5.1 Forbidden claims (all phases)
| Never say | Why | Use instead |
|---|---|---|
| "Book now", "Reserve", "Confirmed booking", "Booked!" | foreventsPh does not take bookings (§18) | "Send inquiry", "Request proposals" |
| "Your message was delivered / read" (unless actually tracked) | Unverifiable | "Your inquiry was sent to {Supplier}." |
| "The supplier will reply within…", "guaranteed response" | Not under our control | — |
| "Pay now" or payment language on proposals | No event payments on the platform | "Confirm price and payment directly with the supplier" |
| Stars, "Top rated", "★ 4.9" before real Phase 5 reviews | Never fabricate ratings | — |
| "Best", "#1", "Most trusted" about a supplier | Unverifiable superlatives | Neutral facts (categories, areas, packages) |
| Invented counts ("500+ suppliers") or coverage outside Negros | No fabricated statistics; market boundary | Real counts from the database, or none |

### 5.2 Required messages
- **Inquiry sent (§9.1):** "Your inquiry was sent to {Supplier}. They can contact you using the details you provided." *(does not promise a reply; Q-04 resolved)*
- **Proposal accepted [R]:** "You accepted {Supplier}'s proposal. This is not a booking or payment — confirm details and payment directly with the supplier."
- **No match [R] (§8.4):** "We couldn't find a matching supplier for {category} yet. Our team can see your request and may follow up."
- **Consent checkbox [R]** (wording version stored): "I agree to share these event details and my contact information with {Supplier / matched suppliers} so they can respond. See the Privacy Notice." Final wording needs legal review (OD-11).
- **Plan limit reached:** state the limit, e.g. "Your plan allows 6 photos." Upgrade prompts appear only from Phase 4.
- **Hidden by plan:** "Hidden because your current plan allows {n} photos. Nothing was deleted."

### 5.3 Labels and badges
- **Featured / Sponsored:** every paid placement carries a visible text label (exact word per OD-07), readable by screen readers and visually separate from organic results.
- **Verified badge:** shown only when the latest verification is `verified`. Explanation (tooltip and accessible description) [R]: *"Verified means foreventsPh reviewed evidence that this business actively provides event services. It is not a guarantee of quality, and it cannot be bought."*
- **Prices:** "From ₱x" for `price_from`, "Price on request" when absent; PHP with thousands separators.
- **Brand:** always **foreventsPh**.

## 6. Non-functional requirements (summary)
NFR-01…NFR-10 from blueprint §6.2 apply to every phase. WCAG 2.2 AA applies to the critical flows: search, supplier profile, inquiry, registration and the admin review queue. Every public and supplier-facing endpoint gets API leakage tests (NFR-07).

## 7. Out of scope (until explicitly approved)
Markets outside Negros Island · video uploads · Elasticsearch or external search · microservices · native mobile apps · event payment collection, escrow or booking commission · booking calendars · AI recommendations · lead credits before validation · general chat or message attachments · selling the Verified badge · PhilSys/government-ID collection · external analytics or monitoring without approval (OD-12) · production deployment, domain or GitHub push without approval (OD-01, OD-17).

## 8. Open questions
| # | Question | Blueprint link |
|---|---|---|
| Q-01 | **Resolved:** reuse the existing `facebook_url` supplier profile field; derive `https://m.me/{page-username}` for supported Facebook Page vanity URLs, or `https://m.me/{page-number}` for a Page without a username (WP-9.11). Do not add a separate Messenger field. Group links and legacy `/pages/` URLs are refused. | OD-03, REQ-M07-09 |
| Q-02 | Accepted verification evidence types (no government ID). | OD-02 |
| Q-03 | **Decided by the owner 2026-12-23 (WP-2.5):** the request is saved; the customer sees "Request received" and its status in Account; admins see the list and follow up by hand; no supplier sees requests until Phase 3 matching. | §8.2, §8.4, §18 |
| Q-04 | **Resolved:** use "Your inquiry details have been saved. Messenger is opening—paste the copied message and tap Send to contact the supplier." Do not imply that Messenger sent it. | §9.1, BR-116 |
| Q-05 | **Decided by the owner 2026-12-22 (WP-2.6):** the supplier keeps the inquiry; the link to the deleted account (`supplier_inquiries.customer_user_id`) is cleared by `account:purge-deleted`; the existing 30-day account anonymization still applies, and `retention:purge` makes the inquiry itself anonymous 12 months after the event (O-09). **OD-11 legal review must confirm this before launch.** | §14.2, OD-11 |
| Q-06 | *Resolved in blueprint 2.0.2:* contact is revealed only after the customer accepts a proposal or chooses "Share my contact". Still open: how a future paid "unlock lead contact" action (§9.6) fits with this rule. | §8.5, §9.6 |
| Q-07 | Minimum sample before response rate affects ranking; supplier-count threshold for indexing category/location pages (built with 3 for a service in a town and 1 for a town, BR-377; the owner may change it). | §7.4, OD-08 |
| Q-08 | Where do suppliers manage unavailable dates (`supplier_unavailable_dates`)? No module owns it. | §7.3, §8.3 |
| Q-09 | *Resolved in blueprint 2.0.2 (§10.1):* plan tables are created in Phase 1 with only the Free plan seeded. | §10.1 |
| Q-10 | **Partially resolved:** inquiries use the owner's thresholds of 2026-12-30 (BR-112, ADR-0011; those of 2026-12-23 are superseded); remaining limiter values for registration and messages remain open. | §12, §13, BR-112 |
| Q-11 | SEO rendering approach and production domain. | OD-08, OD-01 |
| Q-12 | Email provider for verification and notifications. | OD-16 |
| Q-13 | Review eligibility. | OD-14 |
| Q-14 | Lead caps and suppliers-per-category. | OD-15 |
| Q-15 | Fonts and logo. | OD-13 |
| Q-16 | Order in which Negros cities/municipalities open after Kabankalan. | OD-19 |
