# foreventsPh — Business Rules

| | |
|---|---|
| Document | FEPH-DOC-BR |
| Version | 0.1.0 (draft) |
| Last updated | 2026-12-19 |
| Status | **Draft — awaiting owner review** |
| Governed by | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) v2.0.2 |
| Related | [`FUNCTIONAL_REQUIREMENTS.md`](./FUNCTIONAL_REQUIREMENTS.md) · [`DEVELOPMENT_ROADMAP.md`](./DEVELOPMENT_ROADMAP.md) |

> **Purpose.** Each rule is a single, testable statement that code and tests must honour. Rules restate the blueprint; they do not add business decisions. If a rule here conflicts with the blueprint, the blueprint wins and this file must be corrected.
>
> **Source tags.** **[C]** confirmed by the owner · **[R]** recommended in the blueprint (binding once the owner approves) · **[R]†** recommended in *this* document to fill a gap the blueprint leaves open — needs explicit owner approval, justification given · **[TBD]** open decision (OD-xx in blueprint §21, or "new" when it is not yet listed there).
>
> **Enforcement layers.** **DB** = database constraint, unique index, foreign key or transaction/lock · **Validation** = Laravel Form Request · **Policy** = Laravel Policy/Gate (authorization) · **Service** = domain service or query scope in the API · **Job** = queued job or scheduled command · **UI** = React SPA (copy, labels, display only — never the sole enforcement of a rule) · **Process** = an owner/admin operating procedure.
>
> **Phase** = the phase in which the rule must first be enforced (blueprint §18).

---

## 1. Supplier listing and publication eligibility

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-001 | A supplier is **publicly eligible** only when `status = published`, it is not soft-deleted, it has no active suspension, it has at least one active category and at least one active service location, and it has a Facebook link (`facebook_url`, a business Page or a personal profile, owner decision 2026-12-26; Messenger is the inquiry channel, owner decision 2026-12-20). Submission for review is refused without a convertible Facebook link or without a processed profile picture and cover photo (owner decision 2026-12-30; it was 3 photos of work since 2026-12-26), and a submitted or published business cannot clear it. Only eligible suppliers appear in search, category and location pages, rankings, sitemaps, featured slots and matching. (§7.2) | [R] | Service (shared query scope), Policy | 1 |
| BR-002 | Supplier status changes follow `draft` → `pending_review` → `published` ⇄ `unpublished`, plus `suspended` and `rejected`. Any other transition is refused. An admin's `unpublished` is lifted only by an admin. From `suspended` an admin goes to `unpublished`, or to `published` in one step with the same checks (owner 2027-01-02, WP-9.56). The owner may pause a published profile and put it back; that is `unpublished` with `paused_at`, and any admin decision ends the pause. A first submission is published by the system only when the setting `publication_automatic` is on (default off) and nothing speaks against it: no possible duplicate (BR-031), no earlier refusal, no revoked verification. (§4.4; WP-9.20) | [R] | Service (state machine), Validation | 1 |
| BR-003 | Only users linked to the supplier through `supplier_users` may edit it, its services, packages and portfolio; admins have oversight. (§3.2, §13, §15) | [C]/[R] | Policy | 1 |
| BR-004 | No placeholder or sample suppliers on public pages. A category or location page with no eligible supplier is not promoted, not linked from navigation and not indexed. (§19; ADR-0002 carried-forward SEO rules) | [R] | Service (sitemap, listings), UI | 1 |
| BR-005 | Submitting for review requires a verified email, at least one category and at least one service area (so that BR-001 can be met on approval). Also a profile picture and a cover photo; photos of work are optional (owner decision 2026-12-30). | [R]† — derived from §4.2 order and BR-001 | Validation, Service | 1 |
| BR-006 | Unpublishing, suspending or rejecting a supplier removes it **immediately** from every public surface and from new matching; its data is kept. | [R] (§7.2) | Service, Job (cache/sitemap refresh) | 1 |
| BR-007 | Supplier slugs are unique, lowercase and stable. Changing a slug creates a redirect from the old slug to the new one. (FR-02) | [R] | DB (unique index), Service | 1 |
| BR-008 | Edits to an already-published profile go live without re-review; admins moderate on report. | [C] owner approved 2026-12-23 | Process | 1 |

## 2. Supplier verification

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-020 | Verification proves **legitimate supplier activity only**. It is not a quality guarantee or an identity check. | [R] (§14.3, OD-02) | Process, UI (badge explanation) | 1 |
| BR-021 | The Verified badge appears only when the supplier's **latest** verification has `status = verified`. | [R] (§4.4) | Service (API Resource), UI | 1 |
| BR-022 | **No government-ID data** (numbers, scans or photos) is requested or required for supplier verification. The submission flow must not ask for PhilSys, passport, driver's license or other personal identity documents. | [C] owner decision OD-02 (2026-12-19) | UI, Validation, Process | 1 |
| BR-023 | Suppliers may upload or provide evidence that demonstrates their business is real and actively operating. Evidence format is flexible; the administrator reviews the submission and decides whether the evidence is sufficient to accept or reject verification. | [C] owner decision OD-02 (2026-12-19) | UI, Service, Admin review | 1 |
| BR-024 | Verification statuses are `not_submitted`, `pending`, `needs_info`, `verified`, `rejected`, `revoked`. Every decision is audited; `needs_info`, `rejected` and `revoked` require a written reason that the supplier can see. (§4.3, §4.4, FR-11) | [R] | Validation, Service, DB (audit row in same transaction) | 1 |
| BR-025 | Verification and publication are **independent** decisions: a supplier may be published but unverified, or verified but unpublished. | [R] (§4.4) | Service | 1 |
| BR-026 | The Verified badge is **never sold** and does not depend on the subscription plan. | [R] (§2.2) | Service, Process | 1 |
| BR-027 | Unverified suppliers are excluded from lead matching by default (`platform_settings`, configurable). | [R] (§8.3) | Service | 3 |
| BR-028 | Verification evidence files are stored on a private disk, never at a public URL. Submitting supplier members can view their own submission metadata, external links and admin feedback; file contents are downloadable only by authorized admins through a protected endpoint. Admin review and file access are audited. | [R] (§11.3, §15) | Policy, Service | 1 |
| BR-029 | When an owner (BR-030) changes the **name or Facebook Page** of a verified business, the edit goes live (BR-008) but the business returns to `pending` review and the Verified badge is hidden until an admin approves. Letter case, spaces and another address of the same Page do not count as a change. All team members are told who changed it. | [C] owner decision O-01, 2026-12-24 | Service (same transaction), UI | 1 |
| BR-030 | Only an **owner** changes the business name, profile link (slug), public email, public phone, website and social pages (Facebook, Instagram, TikTok). Editors see them and keep editing the rest of the profile, the address included. | [C] owner decision O-01, 2026-12-24 | Policy, Service, UI | 1 |
| BR-031 | When another business has the same Facebook Page, the same public phone, the same portfolio photo, or the same or a similar name, admins see a "possible duplicate" warning in Verification review and Publication review, with a note when both have the same owner. It never blocks anything: one owner may run several brands. Suppliers do not see it. When a published business **without** the Verified badge changes its name or Facebook Page, admins get an automatic content report; the business stays online meanwhile (BR-008), and one open report per business is enough. | [C] owner decision O-01, 2026-12-24; name match and report: audit fix M-02, 2026-12-25 | Service, UI | 1 |
| BR-032 | When a business has more people than its plan's team size (`team.max_members`), nobody is removed: owners and the editors who joined first keep working, and the other editors can **only view** until the plan or the team makes room. | [C] owner decision O-04, 2026-12-24 | Policy, UI | 4 |

## 3. Categories, event types, locations and service areas

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-040 | Categories, event types and locations are managed by admins. Event type (Wedding, Birthday…) is a separate dimension from supplier category. Launch lists are seeds. (§1.5) | [R] | Service, Policy | 1 |
| BR-041 | A supplier matches a location when one of its **service areas** is that location, or is the location's parent province (whole-province coverage). Base location alone does not count. (§7.3, FR-03) | [R] | Service | 1 |
| BR-042 | Deactivating a category, event type or location never deletes supplier assignments; it only removes the term from public filters, pages and new selections. | [R]† — preserves data, consistent with §10.4 "nothing is deleted" | Service | 1 |
| BR-043 | Taxonomy slugs are stable; a rename keeps the slug or creates a redirect. | [R]† — same reasoning as FR-02, protects shared links and SEO | DB (unique index), Service | 1 |
| BR-044 | A supplier may hold several categories and several service areas. | [R] (FR-03) | DB (pivot tables) | 1 |
| BR-045 | The number of service areas cannot exceed the entitlement `service_areas.max` (seeds: Free 3, Pro unlimited). | [R] (§10.2) | Validation, Service (EntitlementService) | 1 (Free plan only — BR-224) |
| BR-046 | **Market boundary:** only locations on Negros Island (Negros Occidental and Negros Oriental) may be created or activated. At launch **Kabankalan City, Candoni, Cauayan, Hinoba-an, Ilog and Sipalay City** are active (owner decision 2026-12-27). Another Negros city or municipality is activated only after the §20.4 validation gate and the owner's decision on order (OD-19). Locations outside Negros are out of scope. | [C] (§1.3, owner decision 2026-12-19) | Validation, Service, Process | 1 |
| BR-047 | A business holds at most **5 categories**; the first one is its primary category. (WP-1.4 proposal) | [R] | Validation (`SupplierProfileService`) | 1 |
| BR-048 | One account manages at most **5 businesses**; adding a business needs a verified email. (WP-1.4 proposal) | [R] | Service | 1 |
| BR-049 | A suspended business cannot be edited by its members until an admin lifts the suspension (`409 SUPPLIER_SUSPENDED`). (WP-1.4 proposal) | [R] | Service | 1 |
| BR-050 | Profile completeness (Phase 1 weights, total 100): tagline 4, description ≥ 80 characters 16, base location 8, ≥ 1 active category 16, ≥ 1 active service area 16, Facebook link 4, ≥ 1 active event type 4, ≥ 3 photos 16, logo 6, and ≥ 1 service or package 10. (WP-1.5) | [R] | Service (ProfileCompleteness) | 1 |

## 4. Portfolio

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-060 | A supplier cannot hold more portfolio items than its entitlement `portfolio.max_photos` (seeds: Free 12, Pro 60). Count every non-deleted item, including `hidden` and `hidden_by_plan`, so hiding cannot bypass storage limits. | [R] (FR-04, §10.2; adopted WP-1.6) | Validation, Service | 1 |
| BR-061 | The limit check runs in a database transaction with a row lock on the supplier, so parallel uploads cannot exceed the limit. (§15) | [R] | DB (transaction + `lockForUpdate`), Service | 1 |
| BR-062 | On downgrade or expiry over the limit **nothing is deleted**: excess items become `hidden_by_plan`, the lowest-ordered visible items stay visible, and hidden items return automatically on upgrade. (§10.4) The same holds for service areas over `service_areas.max` (owner decision O-04, 2026-12-24): hidden ones do not count for search, matching, rankings or the public profile. Open places stay first, then the base town, then the order they were added; removing one brings the next back. | [R] | Service, Job | 4 (logic may ship with Phase 1 entitlements) |
| BR-063 | Accepted files: JPEG, PNG, WebP; ≤ 50 MB; MIME detected from content, not extension; maximum 100 megapixels total. (§15; WP-1.6, changed 2026-12-20) | [R] | Validation | 1 |
| BR-064 | Storage paths are generated by the server (`suppliers/{supplier_ulid}/portfolio/{asset_ulid}/original.{ext}` for private originals and `{variant}.webp` for generated variants); client filenames are never used. (§15; WP-1.6) | [R] | Service, Job | 1 |
| BR-065 | Only items with visibility `visible` are returned by public endpoints; `hidden` and `hidden_by_plan` items never appear publicly. | [R] (§10.4) | Service (API Resource), tests | 1 |
| BR-066 | Every public variant has EXIF/GPS removed and is auto-oriented; originals stay private. Public variants are WebP `thumb` 400 w, `card` 800 w, `large` 1600 w. (§15) | [R] | Job | 1 |
| BR-067 | Each upload requires the supplier's attestation that they own or have permission to use the image, including attendee consent where relevant. The API and supplier UI both require the attestation. (§3.3, §19; WP-1.6) | [R] | Validation, UI | 1 |
| BR-068 | No video uploads. Videos are external links only, accepted from an allowlist (YouTube, Vimeo, Facebook). (§15) | [C] no uploads / [R] allowlist | Validation | 1 |
| BR-069 | Admins may hide or remove a reported portfolio item with a written reason; the action is audited and the supplier is told why. (§4.3, §19) | [R] | Policy, Service | 1 |
| BR-070 | A supplier that declined or left a credit on an album can be asked again for that album only after 30 days, also when the owner removed the declined credit. An unanswered request that the owner takes back and sends again gives no second notice within 30 days. Other albums are not affected. (O-11, 2026-12-25) | [R] | Service, tests | 2 |

## 5. Packages and pricing display

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-080 | Money is stored as `DECIMAL(12,2)` in Philippine pesos; API values are decimal strings and comparisons never use binary floating-point arithmetic. (§11.1) | [R] | DB, Validation, Service | 1 |
| BR-081 | A package uses one explicit price type: `fixed` (required `price_from`, no `price_to`), `starting_at` (required `price_from`, no `price_to`), `range` (both prices required and `price_to ≥ price_from`), or `on_request` (both numeric prices are null). Display copy never presents a starting price as a quote or final price. | [R]† — honest-copy principle (§9.1) applied to prices | Validation, Service, UI | 1 |
| BR-082 | A package with `price_type = on_request` displays "Price on request". Unpriced suppliers stay in results but sort after priced matches when a budget filter is set. (§7.3) | [R] | Service, UI | 1 |
| BR-083 | A supplier passes the budget filter when at least one active package has `price_from` ≤ the customer's maximum and, when a minimum is given, ≥ that minimum. A price per head is not compared with the minimum while the number of guests is unknown. (§7.3; owner 2027-01-01, WP-9.44) | [R] | Service | 1 |
| BR-084 | "Price low→high" and "high→low" sort by the supplier's lowest active `price_from`. A price per person is multiplied by the guest number; without one, suppliers who only have such prices come after the others. Suppliers without prices come last. (WP-9.20) | [R]† — needed to make the §7.4 sort testable | Service | 1 |
| BR-085 | foreventsPh never collects payment for packages or events. (§2.2) | [R] | Process, UI | All |

## 6. Search ranking fairness

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-090 | Only publicly eligible suppliers (BR-001) are searchable or ranked. | [R] | Service | 1 |
| BR-091 | Default "Relevance" order. With a keyword: the strongest match counts (exact business name 100, name start 97, exact service or package 95, category or detail 90, part of a name or an event type 80, corrected spelling 70, related word 65, description 45, photo text 35). Then, and without a keyword: capped profile completeness, verified status, response rate (BR-094), active in the last 30 days. (§7.4; owner's weights, 2026-12-25) | [R] | Service | 1 |
| BR-092 | The subscription plan **never** changes organic order, relevance score or popularity signals. | [R] (§2.2, §7.4; ADR-0002 *confirm*) | Service, tests | 1 |
| BR-093 | Paid placements appear only in clearly labeled slots, separate from organic results (see §13). | [R] (OD-07) | Service, UI | 4 |
| BR-094 | Response rate affects ranking only after a minimum sample (value [TBD, new]). | [R] (§7.4) | Service | 3 |
| BR-095 | The profile-completeness contribution is capped so that volume of content cannot dominate relevance. (§7.4) | [R] | Service | 1 |
| BR-096 | "Most viewed" sorts by profile views (BR-270) in the trailing 30 days. | [R] (§7.4) | Service | 1 |
| BR-097 | Availability: a supplier may mark each date, up to 730 days ahead, as available, limited or unavailable in their Calendar. No mark means "not confirmed", never "available". An unavailable date excludes the supplier from search, matching and open jobs for that date, unless the customer asks for all suppliers; available suppliers come first, then limited, then not confirmed. Customers see the status of each date in search and in the Calendar tab of the profile (owner 2027-01-01), never the private note, and may still ask. A supplier may say how many events fit in a day and add the bookings of a date: one place left is limited, full is unavailable. A date blocked by hand stays blocked, and a full date cannot be marked as free. The numbers are private. No admin approves dates. (§7.3; WP-9.20, WP-9.50, WP-9.51) | [R] | Service, UI | 9 |
| BR-098 | Suppliers equal on every ranking factor take turns: their order moves on each Manila day and stays the same within the day, ending in a fixed key, so pagination is stable. (WP-9.8) | [R]† — prevents suppliers appearing on two pages or none | Service | 1 |
| BR-099 | Search uses MySQL only (`LIKE`, the taxonomy tables and the admin's search words, no FULLTEXT since 2026-12-23); spelling is compared in the app against our own words. No external search or AI service. | [C] (§7.3) | Service | 1 |
| BR-100 | Suppliers take turns in the photo feed, in every order a visitor can choose: one photo per supplier per turn. Newest: each supplier's newest photo first. Most appreciated and Most viewed: each supplier's photo with the highest count first, highest count at the top; photos with a count of 0 come last. Admin picks (Best of foreventsPh) keep their own order. (Owner decision 2026-12-23; O-10, 2026-12-25) | [C] | Service, tests | 2 |
| BR-101 | A month's Best of has an overall top 10 (at most 2 works per supplier) and a top 3 per category (one work per supplier). A supplier counts only in its main category, the one shown next to its name. A category needs appreciated work from at least 3 suppliers in that month, otherwise it has no list. Never sold. (O-10, 2026-12-25) | [R] | Service, tests | 2 |

## 7. Direct inquiries

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-110 | Direct inquiries stay available to **all** published suppliers, on every plan including Free. (§2.2) | [C] | Service | 1 |
| BR-111 | An inquiry requires the consent checkbox; the consent timestamp and wording version are stored with it. (§9.1, §14.3, FR-05) | [C] | Validation, DB (non-null columns) | 1 |
| BR-112 | Saved inquiries are limited: **5/hour per account** for signed-in customers, whatever their address; **30/hour per IP** for all guests together; 5/hour per contact (email or mobile) for guests; and 3/day per contact per supplier for everybody. A refusal says when the next one is possible. The named `inquiries` limiter only slows bursts (20 tries/min per account, 60/min per guest IP). Owner decision 2026-12-30 (ADR-0011); review against launch traffic. _Superseded: 5/hour per IP for everybody (owner approved 2026-12-23)._ The named `uploads` limiter is active at 10/min per authenticated user (IP fallback). | [C] owner 2026-12-30 (§9.1, §12; WP-1.6/WP-1.10, WP-9.32) | Service (counted under a row lock), named rate limiter | 1 |
| BR-113 | A spam heuristic runs before saving; suspected spam is not delivered to the supplier as a normal inquiry. | [R] (§9.1) | Service | 1 |
| BR-114 | Guests may submit inquiries without an account or customer email/OTP verification. Whoever is not signed in as a customer must leave a mobile number or an email, because the supplier cannot answer them in Messages (owner 2026-12-26). Submission requires consent, validation, rate limiting and spam checks; after saving, the browser copies a formatted inquiry message and opens the Messenger destination derived from the supplier's Facebook Page URL. The customer manually pastes and sends it. | [C] owner decision 2026-12-19 (OD-03) | Validation, Service, UI | 1 |
| BR-115 | Inquiry states: `new` → `viewed` → `responded` → `closed`, with `outcome` ∈ {`booked`, `not_booked`, `no_response`, `spam`}. Outcome is self-reported and used for analytics only. From the day after the event date, the supplier is asked once in the app to record it, while the inquiry is still open (owner 2026-12-26, WP-9.16). A supplier's reply in Messages sets `responded` by itself (owner 2027-01-02, WP-9.56). (§9.2) | [R] | Service, DB (enum column) | 1 |
| BR-116 | Confirmation never claims that a Messenger message was sent, a booking was made or a reply is guaranteed. Use: "Your inquiry details have been saved. Messenger is opening—paste the copied message and tap Send to contact the supplier." | [C] owner-approved workflow 2026-12-19 | UI | 1 |
| BR-117 | Inquiries can be sent only to publicly eligible suppliers, and a supplier member cannot send one to their own business. (§3.2) | [R] | Validation, Policy | 1 |
| BR-118 | An inquiry is readable only by members of the addressed supplier, the sender (when signed in, Phase 2) and admins for moderation (audited). (§11.3) | [R] | Policy | 1 |
| BR-119 | Whether receiving a direct inquiry can ever cost a supplier anything (e.g. under future lead credits) is not decided. | [TBD, new] | — | 4 |
| BR-120 | The same inquiry sent again is saved once: same sender, supplier, contact details and content within 24 hours, while the supplier has not closed it. The sender gets the first inquiry back; the supplier gets no second notice, and it does not count toward BR-112. The same inquiry to another supplier, or with any change, is a new one. Event requests follow this rule while the first one is live. (ADR-0011) | [C] owner 2026-12-30 (WP-9.32) | Service (compared under a row lock) | 1 |

## 8. Event requests

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-130 | Only signed-in customers can submit event requests. (§3.2) | [R] | Policy | 2 |
| BR-131 | A request contains event type, date, location, guest count, budget (total; per-service optional), one or more requested categories, notes and consent. (§8.1) | [C] (per-service budget and notes [R]) | Validation | 2 |
| BR-132 | Consent to share request details with matched suppliers is mandatory and stored with timestamp and wording version. (§8.1, §14.3) | [C] | Validation, DB | 2 |
| BR-133 | States: `draft` → `submitted` → `matching` → `open` → `closed` \| `expired` \| `cancelled`; admins may set `rejected_spam`. Other transitions are refused. (§8.2) | [R] | Service (state machine) | 2 (matching/open from 3) |
| BR-134 | A request becomes `expired` automatically once its event date has passed. (§8.2) | [R] | Job (scheduler) | 2 |
| BR-135 | A customer may cancel a request; a cancelled request receives no new distributions. Effect on proposals already sent is [TBD, new]. | [R] (state exists in §8.2) | Service | 2 |
| BR-136 | `rejected_spam` requires a reason, is audited, and makes all its leads invalid (see BR-206). It also works on a request the customer already cancelled. | [R] (§8.2, §13) | Service, Policy | 2 |
| BR-137 | The event date must be in the future at submission and the location must be an active Negros location (BR-046). | [R]† — a past date would expire immediately; boundary per §1.3 | Validation | 2 |
| BR-138 | Event request details and customer contact details are never public. (§14.3) | [C] | Service (API Resources), tests (NFR-07) | 2 |

## 9. Matching and lead distribution

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-150 | For **each requested category**, a supplier is a candidate for matching (not for applying, BR-164) only if **all** §8.3 criteria pass: offers the category; serves the event location (BR-041); not marked unavailable on the date; available if availability data exists; budget-compatible when both sides have prices; published, not suspended and verified (BR-027); at least one member can sign in to answer (WP-9.7); within lead caps and not already holding this request; and the customer consented. | [C] (criteria) / [R] (verified, tolerance) | Service | 3 |
| BR-151 | Budget compatibility: package `price_from` ≤ allocated budget × 1.2 (tolerance configurable). Applies only when both sides have price data. (§8.3) | [R] | Service | 3 |
| BR-152 | Matching never sends a lead to an ineligible supplier. (FR-07) | [R] | Service, tests | 3 |
| BR-153 | Each supplier has a monthly lead cap (20 per Manila calendar month, admin-editable, OD-15). No daily cap. Leads of spam requests, and of requests cancelled before this supplier sent a proposal, do not count (audit fix M-01, 2026-12-25). | [C] owner approved 2026-12-23 | Service | 3 |
| BR-154 | At most N suppliers receive a lead per requested category (default 5, `platform_settings.lead_max_suppliers_per_category`). (§8.4) | [R] / [TBD] OD-15 | Service | 3 |
| BR-155 | Recipients are ordered by the §7.4 criteria: fits the guest count, priced within budget, profile completeness (80 and above count as equal), verified, active in the last 30 days (yes or no). Ties go to the supplier with the fewest leads in the last 7 days, so leads take turns among good, active profiles. The subscription plan does not affect this order. (§8.4, BR-092, O-02, 2026-12-24) | [C] | Service | 3 |
| BR-156 | One `lead_matches` row is stored per candidate considered (with score and reason) and one `lead_distributions` row per actual recipient. (§8.4) | [R] | Service, DB | 3 |
| BR-157 | Matching runs as a queued job in a transaction and is idempotent per (request, supplier). | [R] (§8.4) | Job, DB (unique index on request + supplier) | 3 |
| BR-158 | If no supplier matches a category, the customer is told honestly and the request stays visible to admins for manual follow-up. (§8.4) The same when every supplier asked for a category declines (WP-9.14). A supplier that holds the request and also fits another requested category covers both. | [R] | Service, UI | 3 |
| BR-159 | Matching never runs for a request without consent, or one that is `cancelled`, `expired`, `closed` or `rejected_spam`. | [C] consent / [R] states | Service | 3 |
| BR-160 | One person may own several businesses in the same category (BR-048), but they share one place: for each requested service, only one business of the same owner receives the request, the highest in the order of BR-155 that is under its monthly cap (BR-153). A business that already has the request also takes the owner's place in every other requested service it offers. Businesses with different services each get their own lead. Editors do not count, only the owner. Leads already sent stay. (O-08, 2026-12-24) | [C] | Service | 3 |
| BR-161 | A request whose matching did not finish (still `matching`, or never run) is matched again every hour until it succeeds or its event date passes. A request that was matched and found nobody is not matched again by itself; an admin decides that. (O-12, 2026-12-25) | [R] | Scheduler, tests | 3 |
| BR-162 | **Open jobs.** A customer may let other verified suppliers apply to an event request. It is off by default, has a consent text of its own that is stored with the request, and can only be chosen when the request is sent. The customer can stop new applications at any time, and offers already received stay. | [C] owner approved 2026-12-25 | Service, DB | 8 |
| BR-163 | Every business sees the open jobs for the services it offers. A job shows the service, event type, town, date, guests, budget band (BR-172) and places left; never the customer's name, contact details, notes or event plan. A supplier who applies then has a lead and sees what BR-170 allows. | [C] owner approved 2026-12-25 | Service (API), tests | 8 |
| BR-164 | Only a **verified, published** business can apply, to a service it offers, and not to a request of its own members. A member who can only view the business cannot apply (BR-032). The rules are checked again when the proposal is sent. The business may apply outside the towns it serves. | [C] verified / [R] rest | Service, Policy, tests | 8 |
| BR-165 | Applicants have **five places per requested service**, on top of the matched suppliers (BR-154). A place is taken when the proposal is sent, and is free again when that proposal is withdrawn, declined or expired, or its business is closed or suspended. A business can apply to 20 jobs a day. Businesses of one owner share one place per service (BR-160), and a business has at most one lead per request. | [R] | Service, DB lock | 8 |
| BR-166 | Applying is free on every plan, and a plan never changes the order of jobs or of offers. A sent application counts toward the monthly cap (BR-153), in the month it is first sent; one that was never sent does not. | [C] free / [R] cap | Service, tests | 8 |
| BR-167 | A job leaves the list when its places are full, the customer stops applications, an offer for that service is accepted, or the request is no longer live. An application that was not sent is then refused with the reason. Jobs are listed only after matching has run, so matched suppliers hear first. | [R] | Service, tests | 8 |
| BR-168 | Applications do not count in the response rate (BR-275), the points or the response KPIs: a supplier chooses them, so they could be used to raise those numbers. The customer sees that an offer comes from a supplier who applied. | [R] | Service, tests | 8 |

## 10. Lead visibility

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-170 | Until the customer acts (BR-171), a lead recipient sees only: event type, date, city/municipality, guest count, budget band, requested services and notes. Never the customer's name, phone or email. (§8.5) | [R] | Service (API Resource), tests (NFR-07) | 3 |
| BR-171 | The customer's chosen contact details are revealed to a supplier **only after the customer acts**: accepting that supplier's proposal, or choosing "Share my contact" with that supplier. **Submitting a proposal alone never reveals contact details** (prevents contact harvesting). The reveal applies to that supplier only and is recorded with consent timestamp and wording version. Until then, communication goes through the proposal/inquiry thread. (§8.5, §9.4) | [R] | Policy, Service, DB (consent/reveal record) | 3 |
| BR-172 | Budget is shown to suppliers as a band, not the exact figure in pesos: under 10,000; 10,000–29,999; 30,000–49,999; 50,000–99,999; 100,000–199,999; 200,000 and up. Review after the first real requests. | [C] owner approved 2026-12-23 (§8.5) | Service | 3 |
| BR-173 | Notifications and emails about leads follow the same visibility as the lead screen. | [R] (§8.5) | Service | 3 |
| BR-174 | Admin access to lead and event-request details is for operations and moderation only and is audited. (§11.3) | [R] | Policy, Service | 3 |
| BR-175 | A **suspended** business does not see customers' names, email addresses or mobile numbers in inquiries and leads, and contact details inside messages are masked. Access returns when it is reinstated. (Audit fix S-06, 2026-12-25) | [R] | Service (API Resources), tests | 1 |
| BR-176 | **Messages on an offer.** From the first proposal a supplier sends for a request, that supplier and the customer can write to each other in one thread. Either side can write while the newest proposal is sent, viewed or accepted, or has expired while the request is still open; not after it was declined or withdrawn, and not when the business is suspended or the customer's account is not active. What was written stays readable. The supplier never sees who the customer is, and phone numbers and email addresses in the customer's messages are masked until the customer shares their contact with that supplier (BR-171). Text only. | [R] BR-171, §8.5; when a thread opens and closes is for owner review | Policy, Service, tests | 8 |

## 11. Proposals

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-180 | A supplier may send a proposal only for a lead it has (sent by matching, or from its application, BR-164) or an inquiry addressed to it. (§9.4) | [C] | Policy | 3 |
| BR-181 | A proposal has title, summary, line items (description, quantity, unit price), total, validity date and terms note. (§9.4) | [C] | Validation | 3 |
| BR-182 | States: `draft` → `sent` → `viewed` → `accepted` \| `declined` \| `expired` \| `withdrawn`. Other transitions are refused. (§9.4) | [C] | Service (state machine) | 3 |
| BR-183 | The total is computed on the server from the line items in DECIMAL. | [R]† — prevents tampering and float errors (§11.1) | Service, DB | 3 |
| BR-184 | A proposal not accepted by its validity date becomes `expired` and cannot be accepted. | [C] (state) / [R] (automation) | Job (scheduler), Service | 3 |
| BR-185 | **Accepting a proposal is not a booking or a payment.** It records the customer's intent and reveals the customer's contact details to that supplier per consent (BR-171); the UI says so. (§9.4) | [R] | Service, UI | 3 |
| BR-186 | Payment and contract happen directly between customer and supplier; foreventsPh does not collect them. (§2.2, §9.4) | [R] | Process, UI | 3 |
| BR-187 | A supplier may withdraw a `sent` or `viewed` proposal, and an `accepted` one until the event date (WP-9.14; refused before that). After it backs out, the customer is told at once, the service is free again (BR-188), and the supplier no longer sees contact details it got only through the acceptance. | [C] owner approved 2026-12-23, changed 2026-12-26 | Service | 3 |
| BR-188 | A customer may accept **at most one proposal per requested category per event request**; accepting another in the same category is refused, and the customer cannot undo it (WP-3.4). The place is free again when the supplier backs out (BR-187). | [C] owner approved 2026-12-23 | Service | 3 |
| BR-189 | Proposals for a `cancelled`, `expired` or `rejected_spam` request cannot be accepted. | [R]† — follows from those states ending the request | Service | 3 |

## 12. Lead credits *(Phase 4, only if validated)*

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-200 | No lead-credit or paid-lead feature is built until lead quality is validated and the owner approves. (§2.1, §2.2, §18) | [C] | Process | 4 |
| BR-201 | Suppliers are **never charged because an event request exists**. | [C] | Service | 4 |
| BR-202 | Suppliers are never charged for invalid or duplicate leads; declining or ignoring a lead never costs anything. (§2.2, FR-08) | [C] | Service | 3–4 |
| BR-203 | Every chargeable action is explicit and shows its cost before the supplier confirms. (§9.6) A paid action can never bypass BR-171: how §9.6's example "unlock lead contact" would coexist with the customer-action reveal rule is [TBD, new]. | [C] / [TBD, new] | UI, Service | 4 |
| BR-204 | Every credit movement is recorded in `lead_credit_transactions`. (§9.6) | [C] | DB, Service | 4 |
| BR-205 | Duplicate deductions are impossible: unique constraint on (`supplier_id`, `lead_distribution_id`, `type`) plus a transaction and row lock. (§9.6) | [C] | DB | 4 |
| BR-206 | A lead later marked invalid, duplicate or spam is refunded **automatically**. (§9.6) | [C] | Service, Job | 4 |
| BR-207 | A credit balance can never go below zero. | [R]† — standard ledger integrity | DB, Service | 4 |
| BR-208 | Manual credit adjustments by admins require a reason and are audited. (§13) | [R] | Policy, Service | 4 |
| BR-209 | Credit prices, packs and expiry are [TBD, new]. | [TBD, new] | — | 4 |

## 13. Subscriptions *(Phase 4)*

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-220 | Plans, prices, features and limits live in MySQL and are editable by super admins (BR-237); nothing about plans is hard-coded in UI or business logic. (§10.1, FR-10) | [C] | Service, DB | 1 (tables) / 4 (admin editor) |
| BR-221 | Two plans (owner decision 2026-12-25): Free ₱0 / 12 photos and Pro ₱299 a month (owner 2026-12-30; ₱399 before) / 60 photos. They are seed values, not constants. Premium is retired: it is not offered and not deleted, and a business that has it keeps it until its end date. (§2.3, §10.1) | [C] | DB (seeders) | 1 (Free) / 4 (paid) |
| BR-222 | Exactly one plan is flagged `is_default` (Free). (§10.3) | [R] | DB, Service | 1 (seed) |
| BR-223 | Entitlements resolve from the supplier's active or grace-period subscription, otherwise from the default plan. In Phases 1–3 no subscriptions exist, so every supplier resolves to Free. (§10.3) | [R] | Service (EntitlementService) | 1 (default only) / 4 |
| BR-224 | The plan, feature and limit tables are created in **Phase 1** with only the default **Free** plan seeded, so portfolio and service-area limits (BR-045, BR-060) are enforced from day one through `EntitlementService`. Paid plans, the admin plan editor, subscriptions and payments arrive in Phase 4. (§10.1) | [R] | DB (migrations, seed), Service | 1 |
| BR-225 | An upgrade takes effect immediately after payment is confirmed. (§10.4) | [C]/[R] | Service | 4 |
| BR-226 | A payment is for one month or one year. A year of Pro costs ₱2,990, the price of 10 months (owner decision 2026-12-30; ₱3,990 before). Nothing renews by itself. | [C] | Service | 4 |
| BR-227 | A failed payment moves the subscription to `past_due` with a grace period (default 7 days, configurable); entitlements continue during grace. (§10.4) | [R] | Service, Job | 4 |
| BR-228 | When grace ends unpaid, the subscription becomes `expired` and the supplier falls back to the default plan; BR-062 applies. A payment sent before that moment and not yet checked keeps the plan until an admin confirms or rejects it; confirmed after grace, the new period starts on that day. | [R] | Job | 4 |
| BR-229 | Cancellation keeps the subscription active until the end of the paid period, then it expires. | [R] (§10.4) | Service, Job | 4 |
| BR-230 | Refunds are recorded in `subscription_payments` / `payment_transactions` with reason and admin. | [R] (§10.4) | Service, DB | 4 |
| BR-231 | Admin adjustments (manual extension, comp plan) require a reason and are audited. | [R] (§10.4, §13) | Policy, Service | 4 |
| BR-232 | Phase 4 starts with manual payment confirmation by an admin before any gateway (OD-06). The supplier pays with foreventsPh's GCash QR code and must attach a picture of the receipt; the reference number is optional (owner decision 2026-12-30, WP-4.10). Only admins who check payments and the business owner can open a receipt. The admin is warned when a reference was used before. Since WP-9.33 a business can send 10 payments in 24 hours; an admin types a missing reference from the receipt before confirming, and confirms a reference that was used before only after comparing both receipts. | [R] / [TBD] OD-06 | DB (unique reference), Service | 4 |
| BR-233 | **No lost days** (owner decision 2026-12-25). (1) A confirmed payment always adds its full month or year after the time the business already has, paid or given; changing between monthly and yearly works the same way. (2) Without time left, the plan starts on confirmation; a renewal during the grace days continues from the end of the paid period. (3) A price change never touches a running period. A renewal of the same period without a gap keeps its price; otherwise the current price applies. (4) A super admin who refunds the latest payment in full can take back the time it paid for; time from before that payment stays, with its grace days, and the supplier is told. If a second paid plan is ever offered, (1) must be decided again. | [C] | Service | 4 |
| BR-234 | Tax treatment of subscription fees is [TBD] (OD-04/OD-05). | [TBD] | — | 4 |
| BR-235 | No plan affects verification (BR-026), organic ranking (BR-092) or the availability of direct inquiries (BR-110). | [R]/[C] | Service | 4 |
| BR-236 | Monetization does not start before the §20.4 validation gate and owner approval of pricing and terms. | [C] (§18) | Process | 4 |
| BR-237 | An `admin` sees payments and subscriptions, and confirms or rejects a payment. Only a `super_admin` changes plans, prices, limits, the payment instructions and the grace days, records a refund, and gives, changes, extends or ends a plan by hand. Every action stays audited. (§3.1; O-07, 2026-12-24) | [C] | Route permission (`plans.manage`, `payments.adjust`) | 4 |
| BR-373 | **Free trial** (owner decision 2026-12-25). 14 days of the offered paid plan (setting `subscription_trial_days`), once per business and once per owner, for a published business on Free while a plan is on sale. No payment details. It ends by itself without grace days, and a payment nobody checked does not lengthen it. The supplier is told 3 days before and on the last day. Nothing is deleted when it ends (BR-062). A payment during the trial adds its full period after it (BR-233); if a super admin refunds that payment and takes its time back, the plan ends with the usual grace days (BR-227). Audited. | [C] | DB (unique owner), Service, Job | 4 |
| BR-381 | **Renewal reminders.** The members of a business are told 7 days before a paid plan ends, and on its last day. A plan given by an admin or a trial has its own rule (BR-373). | [R] WP-9.33 | Job | 4 |
| BR-374 | **Saved replies** come with Pro: up to 30 per business, shared by everyone who can edit it. Choosing one never sends it. `{name}` becomes the customer's name only where the business may already see it. When the plan ends they stay and can be read, copied and deleted, but not added, changed or inserted. | [C] | Service, UI | 4 |
| BR-375 | **Quotations** come with Pro. The server adds up the total. The picture shows public contacts only, says "Quotation", never invoice or receipt, and changes no offer or inquiry. Free can fill one in and see a watermarked preview. When the plan ends, saved ones can be read and deleted. The customer's name, event name and note are left out while the business is suspended (BR-175), and after a customer who shared their contact asks to delete their account. | [C] | Service | 4 |

## 14. Featured placements *(Phase 4)*

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-250 | Every paid placement shows a visible text label "Featured" or "Sponsored" (final wording OD-07), also exposed to screen readers. (§2.2) | [R] | UI | 4 |
| BR-251 | Featured placements never change organic order or popularity signals. Views and clicks that come from a featured slot are tagged with their source and excluded from "Most viewed" and trending-type signals. | [R] (§2.2) / tagging [R]† — makes the rule measurable | Service | 4 |
| BR-252 | Only publicly eligible suppliers (BR-001) whose entitlement `featured.eligible` is true can be featured; a suspended or unpublished supplier is removed from featured slots immediately. A featured week that is booked still runs when the plan ends before or during it (BR-376). | [R] (§10.2) | Service | 4 |
| BR-253 | Being featured does not imply verification or endorsement; the Verified badge still follows BR-021. | [R] | UI, Service | 4 |
| BR-254 | Featured slots exist only for active Negros categories/locations. | [C] (§1.3) | Service | 4 |
| BR-255 | At most 3 places at the same moment for one category and town, above the results (OD-07, 2026-12-25). Weeks that suppliers bought come first. Who is first changes every day and does not depend on money. | [C] owner 2026-12-25 | Service | 4 |
| BR-256 | Scheduling a featured place needs a written reason, and either a payment reference or an explicit "no payment for this place". Ending one early needs a reason. The business is told in the app of the category, place, times and label when a place is scheduled, and which place ended and why when it ends early. The reason for scheduling is for admins only. A place that ends because the business was deleted sends no notice. (O-06, 2026-12-24) A week a supplier bought needs no reason: its payment is the record. Ending it follows this rule. | [C] | Validation, Service | 4 |
| BR-376 | **Featured weeks** (owner decision 2026-12-25). A public business on a plan with `featured.eligible` buys Monday to Sunday (Manila) for one of its categories in one town it serves, up to 4 weeks ahead, once enough businesses are listed there (setting `featured_week_min_businesses`, 8). Price: setting `featured_week_price`, ₱99 (owner 2026-12-26; ₱199 before). One owner has at most 2 weeks in any 4 for the same category and town, and one week payment waiting at a time. The place is held while the payment waits; a rejected or withdrawn payment frees it. A week that started before the payment was checked, or that foreventsPh cancelled before its start, can be moved at no cost or refunded. The owner can ask for a refund until the week starts; recording it in full cancels the place. A booked week also keeps its town when a smaller plan hides that town. Weeks show in searches only, not in event plan suggestions. When a week is ended early, the suggested refund is the days lost. Views from a paid place stay out of the rankings (BR-271). | [C] owner 2026-12-25 | Service | 4 |

## 15. Reviews *(Phase 5)*

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-260 | foreventsPh has no reviews or ratings until the owner reopens OD-14 (not before the site can confirm a real booking). | [C] OD-14 (owner 2026-12-26) | Process | 5 |
| BR-261 | Only customers who meet the eligibility rule (e.g. an accepted proposal or a confirmed inquiry) may review. | [TBD] OD-14 | Policy | 5 |
| BR-262 | Reviews are **never fabricated**, seeded, purchased, written by staff, or copied from other sites as if native. | [C] (ADR-0002 carried forward) | Process, Service | 5 |
| BR-263 | Ratings, stars or review structured data appear only when real eligible reviews exist. | [C] (ADR-0002) | UI, Service | 5 |
| BR-264 | Suppliers can respond to and report a review but cannot edit or delete it; admin moderation requires a reason and is audited. | [R] (M30, §13) | Policy, Service | 5 |
| BR-265 | Subscription plans never affect review visibility or order. | [R] (by analogy to §2.2) | Service | 5 |
| BR-266 | Reviews are soft-deleted. (§11.1) | [R] | DB | 5 |

## 16. Analytics definitions

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-270 | A **profile view** is a load of a publicly eligible supplier's profile by someone other than its own members or admins, de-duplicated per visitor within a window (window [TBD, new]); detectable bots excluded. | [R]† — needed for a reliable "Most viewed" | Service | 1 |
| BR-271 | "Most viewed" uses BR-270 views in the trailing 30 days. | [R] (§7.4) | Service | 1 |
| BR-272 | A **contact click** is a click on a supplier's public contact channel. **A contact click is not an inquiry**, and the two are counted separately. | [R] (§9.5) | Service, UI | 1 |
| BR-273 | An **inquiry** is a stored `supplier_inquiries` record that passed validation. Inquiries with outcome `spam` are excluded from KPIs. **An inquiry is not a booking.** | [R] (§9.2, §9.5) | Service | 1 |
| BR-274 | `outcome = booked` is self-reported and always presented as "self-reported bookings", never as confirmed bookings or revenue. | [R] (§9.2, §9.5) | UI, Service | 1 |
| BR-275 | Response rate = share of inquiries with a supplier reply in Messages, and of leads with a sent proposal. "Mark as responded" does not count, because nothing on foreventsPh shows that a reply was sent. An unanswered inquiry is left out when it cannot be answered in Messages: sent by a guest, or from an account since closed or suspended. Spam is left out, and so are leads of requests cancelled before this supplier sent a proposal. Measurement window **90 days** and minimum sample **5 inquiries + leads** (OD-21). In relevance, a supplier without a rate ranks as 50%. | [C] owner approved 2026-12-23 (§7.4); replies only since 2026-12-24 (integrity audit O-03) | Service | 2–3 |
| BR-276 | Raw analytics events are kept 90 days, then only rollups remain; IPs are stored hashed or truncated. (§14.2) `search_logs` kept 90 days, without user or address; its random token names the search, not the person. | [C] owner approved 2026-12-23 | Job | 1 |
| BR-277 | MRR is reported as revenue, never as profit. (§20.3) | [C] | UI | 4 |
| BR-278 | Dashboards show only real recorded data; no invented benchmarks or projections. | [C] (ADR-0002) | UI | 2 |
| BR-279 | No external analytics tool is enabled without owner approval. | [C] (ADR-0002 approval gates) | Process | All |

## 17. Data privacy and retention (RA 10173)

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-290 | Customer contact details and event details are **never public**. (§14.3) | [C] | Service (API Resources), tests (NFR-07) | 1 |
| BR-291 | Retention, enforced daily since O-09 (2026-12-24) with the proposed periods (legal review TBD, OD-11): customer name/email/mobile — account lifetime + 30 days after a deletion request; inquiries (guests' too, and those kept after an account is deleted), their messages and event requests — 12 months after the event date, or after sending when there is no date, then anonymized; an open report on one of the messages postpones it; contact details, texts, services, packages and photo files of a deleted business — 30 days, also postponed by an open report; supplier owner contact — account lifetime, billing records per BIR rules; raw IPs — ≤ 30 days; analytics events — 90 days then rollups; quotations — 12 months after their last change, and with the business; a customer name erased from an inquiry or offer also leaves its quotation, with the event name and note (WP-4.8). (§14.2) | [R] | Job (retention purge), Process | 1 |
| BR-292 | Verification evidence is deleted 90 days after the decision unless disputed. (§14.2) | [R] | Job | 1 |
| BR-293 | Every consent is stored with timestamp and wording version. (§14.3) | [C] | DB | 1 |
| BR-294 | A privacy notice and terms are published before any real personal data is collected. (§14.3) | [R] | Process | 1 |
| BR-295 | No PhilSys or government-ID data is collected (see BR-022). | [R] (OD-02) | Process, UI | 1 |
| BR-296 | Data subjects can access, correct, delete and export their data via account settings and the privacy contact; exports are audited. (§13, §14.3) | [R] | Service, Policy | 2 |
| BR-297 | A breach-notification procedure (NPC within 72 hours) is documented in `SECURITY_GUIDELINES.md`. (§14.3) | [R] | Process | 1 |
| BR-298 | A Data Protection Officer / privacy contact is designated before real users. | [TBD] OD-11 | Process | 1 |
| BR-299 | Staging uses non-real data; production personal data is never copied to local or staging environments. (§16) | [R] | Process | 1 |

## 18. Admin actions and audit

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-310 | A written reason is required for: verification `needs_info`/`rejected`/`revoked`, supplier reject/unpublish/suspend, content removal, spam flags, refunds, credit and subscription adjustments, scheduling or ending a featured place (BR-256), leaving a photo out of a month's Best of list and unpublishing a month. (§4.3, FR-11; O-06) | [R] | Validation | 1 |
| BR-311 | Every admin action, verification decision, plan change, payment adjustment and data export writes an `audit_logs` row (actor, action, auditable type/id, redacted changes, IP hash, user agent, request id, timestamp) in the same transaction as the change. (§13, FR-11) | [R] | DB (transaction), Service | 1 |
| BR-312 | Audit logs are append-only through the application; no admin screen edits or deletes them. In production the app's database user also has no right to change or delete them (`database/production/app-user-grants.sql`). Retention period for audit logs is [TBD, new]. | [R]† — audit trails must be tamper-resistant | Policy, Service | 1 |
| BR-313 | Admin accounts are created only by a super-admin (or CLI seed), never through public signup; they sign in with a password. A super admin also enters a code from an authenticator app, and reaches no admin page or endpoint until that step is set up (owner decision 2026-12-25; plain admins stay password-only, decision 2026-12-22); a short idle timeout is required in production. (§3.1, §13) | [C] | Policy, Service | 1 |
| BR-314 | Admin access to customer data, inquiries, messages and proposals is for moderation and support only, and is audited. (§11.3) | [R] | Policy | 1 |
| BR-315 | Changes to `platform_settings` (caps, tolerances, grace periods) are audited. | [R] (§13) | Service | 1 |
| BR-316 | The affected side reads the written reason of a suspension, rejection, unpublishing, photo or message removal, badge removal, ranking exclusion or account suspension, and is told of each one in the app (a suspended account at its next sign-in attempt). The reason never names the admin or who reported it. For a content report the admin writes a separate note that only admins see. For a month's Best of list, the supplier of a photo is told when an admin leaves it out, with the reason, or counts it again. When a published month is taken down, every supplier on the list is told why. When the corrected list is published, every supplier on it is told their place, and one that lost its place is told so. (O-05, O-06, 2026-12-24) | [C] | Service, API Resource | 2 |
| BR-317 | The owner of a business, or the holder of a suspended account, can ask once per decision for a review. An admin undoes the decision or keeps it with an answer the person can read. Not for a removed message, a featured place or a month's Best of list, nor for a rejected submission: the owner changes that and submits again. Deleting a removed photo ends its review. (O-05, 2026-12-24) | [C] | Policy, Service | 2 |
| BR-382 | A notice is also emailed when it is about a sale, about money, about a decision that stops a business, is an answer somebody waits for, or reminds a supplier who left halfway (`InAppNotice::EMAILED`). Every other notice stays in the app. Emails go only to confirmed addresses. A supplier's answer to an inquiry is emailed once until the customer opens the conversation. (WP-9.28, WP-9.33, WP-9.35) | [R] | Service | 2 |
| BR-383 | An admin can take one package, service, profile picture or cover photo offline with a reason. The supplier may still edit the package or service, but cannot show it until an admin restores it. For a package or service the owner can ask for a review (BR-317). A removed picture is deleted; uploading another one is allowed. (WP-9.33) | [R] | Policy, Service | 2 |
| BR-384 | A supplier is reminded once of an inquiry that nobody opened for two days, with at most one reminder a day for a business. Inquiries older than seven days, spam and past events are left out. (WP-9.35) | [R] | Job | 2 |

## 19. Accounts, roles and content honesty

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-330 | Roles never escalate through client input; public signup can create only customer or supplier roles. (§3.1) | [R] | Validation, Service | 1 |
| BR-331 | One account may hold both customer and supplier roles. (§3.1) | [R] | DB, Policy | 2 |
| BR-332 | `supplier_users.role` is `owner` or `staff`; staff accounts are modelled but disabled until OD-10. | [R] / [TBD] OD-10 | Policy | 1 (model) |
| BR-333 | Login is throttled to 5 attempts per minute per email + IP (named `login` limiter, planned with M08); password reset and email verification exist before public launch. (§12, §13) | [C] | Service (rate limiter) | 1 |
| BR-340 | The brand is written **foreventsPh** in every visible string, title, metadata, email, social card and manifest. | [C] | UI, Process (review) | All |
| BR-341 | Suppliers, reviews, ratings, statistics, testimonials and market figures are never fabricated. Production seeds contain only taxonomy, plan and settings data — never suppliers. Test fixtures are clearly fake and stay in test/local environments. | [C] (ADR-0002) | Process, DB (seeders by environment) | All |
| BR-342 | No production domain is invented, and no deploy, git push, credential change or paid/external service is introduced without owner approval. | [C] (ADR-0002) | Process | All |
| BR-343 | Supplier points and weekly streaks are private to the supplier's own members, earned only from recorded actions: public work 5 (max 20 a week; the same photo or video once), profile at 100% 20 (once), verification 30 (once), an inquiry answered with a Messages reply within 24 hours 10, a later Messages reply 5 ("mark responded" alone earns nothing; once per inquiry, settled after 24 hours, no spam, max 50 a week), a proposal sent 5 (once per lead), a service or package edited 1 (max 5 a week, once per item per week). Nothing from the business's own members or businesses sharing a member. After the first run, awards from a past week land in the current week, and capped kinds earn only for this week's actions. Suspended businesses earn nothing. Never lost when content is removed, except work an admin removes. Never read by search, rankings, badges, levels or plans. No leaderboard and no pressure copy. | Owner decision 2026-12-24 (updated same day) | `SupplierPoints`, `supplier_point_events` | Supplier |

## 20. Event planner (WP-6.1, ADR-0008)

| ID | Rule | Source | Enforcement | Phase |
|---|---|---|---|---|
| BR-350 | A plan is private to its owner and the people who accepted an invite. Admins cannot open private plans. | [C] owner 2026-12-25 | Policy | 6 |
| BR-351 | Viewers do not see actual spending, payment status, payment dates, quote notes, notes on suppliers or the state of inquiries. | [C] | Resource | 6 |
| BR-352 | Publishing shares a fixed snapshot of allowed fields after the owner agrees. The event date, people, notes, spending, payments, quotes and inquiries are never in it, texts with contact details or links are refused, and businesses run by people in the plan are left out. Only the version shown in the preview can be published. | [C] | Service | 6 |
| BR-353 | A public plan is listed at once, without an admin's approval. An unlisted plan is live at once too, only for people with the link. Admins check plans afterwards and can hide them. A plan taken down by an admin returns only after an admin approves the new version or restores it. | [C] owner 2026-12-25 | Service | 6 |
| BR-354 | "Use this plan" makes an independent plan, once per request. Later changes to the original never reach it. The source and its creator's display name are kept. | [C] | Service, DB | 6 |
| BR-355 | Suppliers in a plan are references. A status, "selected" included, is the planners' note: no booking, no payment, and the supplier is not told. | [C] | Service, UI | 6 |
| BR-356 | Recommendations use recorded facts and weights set by admins. Paid plans, views, likes and copies do not count. Paid places are shown apart with their label. | [C] | Service, UI | 6 |
| BR-357 | A person counts once in a plan's copies, and once a day in its views. The creator's own do not count. | [C] | Service, DB | 6 |
| BR-358 | Discover shows two plans of a creator before anybody's third. | [C] | Service | 6 |
| BR-359 | Every decision on a published plan needs a written reason and is audited with the status before and after. | [C] | Service | 6 |
| BR-360 | Guests, documents, payments and proposals of a plan are never published, and viewers do not see them (guests: totals only). Of the event-day program a published plan shows times and titles only. | [C] owner 2026-12-25, ADR-0009 | Policy, resource, snapshot | 6 |
| BR-361 | Payments in a plan are the planners' own notes. foreventsPh takes no money and does not present them as verified. | [C] | UI | 6 |
| BR-362 | Documents are private files without a public address. Each download is authorized and audited. The uploader, the owner and administrators of the plan may delete them. | [C] | Policy, service | 6 |
| BR-363 | A person sees in a plan only the proposals to their own event requests. The supplier does not learn that a request belongs to a plan. | [C] | Service | 6 |
| BR-364 | An administrator of a plan invites, changes and removes editors and viewers. Only the owner makes or removes administrators, publishes and deletes. | [C] | Policy, service | 6 |
| BR-365 | A change to starter lists reaches new plans only. | [R] | Service | 6 |
| BR-366 | A package can cover a whole event. It then names the event type and one album of the same business. Any business may offer one. | [C] owner 2026-12-25 | Service | 8 |
| BR-367 | Full packages lists only active packages of public, verified businesses with a visible album that has a public photo. Newest first, at most two of one business before everybody else's. Paid plans do not count. | [C] | Query | 8 |
| BR-368 | A full package shows the organizer's own price, never the prices of the suppliers in it. The suppliers shown are the accepted credits of the album; they are told when it is used, and can leave the credit. | [C] | Service, UI | 8 |
| BR-369 | Only the customer who sent an inquiry about a full package starts the event from it, after reading that the organizer sees and changes everything in the plan. An inquiry sent from a plan uses that plan, and only its owner can let the organizer in. | [C] | Service | 8 |
| BR-380 | A whole-event package is hidden from customers (Full packages, public profile, inquiries) while a supplier asked to take part has not answered. Declining is an answer: that supplier is not shown. Only suppliers who accepted are named. | [C] owner 2026-12-27 | Service, UI | 9 |
| BR-370 | The customer owns the plan. The owner of the organizer's business is an administrator of it until the customer removes them or they leave. A plan has one organizer. | [C] | Service | 8 |
| BR-371 | Starting an event is not a booking or a payment, and the page says so. | [C] | UI | 8 |
| BR-377 | The page of one service in one town exists for open towns and active categories. Search engines may index it from the number of public businesses in `landing_min_businesses` (3), and a town page from 1. | [R] US-M31-01, Q-07 | Controller | 5 |
| BR-378 | Guides are written by admins, start as drafts and are plain text. No guide or its content is generated or seeded. | [R] | Service, UI | 5 |
| BR-379 | Opening another city or municipality needs a written reason, a confirmation of costs and review time, and an extra confirmation while the §20.4 figures are not reached. All of it is audited. | [R] BR-046, §20.4 | Validation, Service | 5 |
| BR-372 | Comparing a plan with full packages changes and sends nothing. Without a stated price it shows no total. | [C] owner 2026-12-25 | UI | 8 |

---

## Change log
| Version | Date | Change |
|---|---|---|
| 0.15.0 | 2027-01-01 | BR-097 calendar on the public profile, bookings per date (WP-9.51) |
| 0.14.0 | 2027-01-01 | BR-097 available and limited dates, order by availability (WP-9.50) |
| 0.13.0 | 2026-12-31 | BR-382 reminders and inquiry answers are emailed, BR-384 reminder for unopened inquiries (WP-9.35) |
| 0.12.0 | 2026-12-30 | BR-232 payment limit and reference check, BR-381 renewal reminders, BR-382 emailed notices, BR-383 removal of one item (WP-9.33) |
| 0.11.0 | 2026-12-30 | BR-112 inquiry limits per account and per guest address, BR-120 repeats (ADR-0011, WP-9.32) |
| 0.10.0 | 2026-12-27 | BR-002 pause and automatic publishing, BR-031 same photo, BR-084 prices per person, BR-097 dates; BR-050 text follows the code (WP-9.20) |
| 0.9.0 | 2026-12-27 | BR-380 whole-event packages wait for every supplier's answer (WP-9.17) |
| 0.8.0 | 2026-12-25 | BR-377 to BR-379 town pages, guides and opening towns (WP-5.2, WP-5.5) |
| 0.7.0 | 2026-12-25 | BR-376 featured weeks; BR-252, BR-255 and BR-256 changed (OD-07, WP-4.9) |
| 0.6.0 | 2026-12-25 | BR-176 messages on an offer (WP-8.3) |
| 0.5.0 | 2026-12-25 | BR-162 to BR-168 open jobs (owner request, WP-8.1); BR-150 and BR-180 name applications |
| 0.4.0 | 2026-12-25 | BR-366 to BR-372 full event packages (owner request, WP-8.2) |
| 0.3.1 | 2026-12-25 | BR-031, BR-136, BR-153, BR-275 changed and BR-175 added (fixes from the independent audit) |
| 0.3.0 | 2026-12-25 | BR-360 to BR-365 event organizer (owner request, ADR-0009) |
| 0.2.0 | 2026-12-25 | §20 event planner (owner request, ADR-0008) |
| 0.1.0 | 2026-12-19 | First draft from MASTER_BLUEPRINT v2.0.2: Negros-only market boundary (BR-046); contact revealed only after a customer action (BR-171); Free plan seeded in Phase 1 (BR-224); named rate limiters planned (BR-112, BR-333). |
