# foreventsPh — Subscription Value and Supplier Psychology Audit

**Date:** 2026-12-24 · **Scope:** Free / Pro / Premium value, supplier motivation, categories, Promo Studio, team, competitors, supplier UX, pricing, KPIs.
**Method:** code, migrations, seeders and tests read directly (four parallel read-only audits plus spot checks); local database counts; competitor pages fetched 2026-12-24. No code was changed.
**Status of every recommendation:** proposal for the owner. Nothing here is decided until the owner approves it (OD-04, OD-05, OD-07, OD-10).

Evidence labels: **[Code]** verified in the repository · **[Data]** local database · **[Web]** competitor page fetched 2026-12-24 · **[Hypothesis]** psychology or demand assumption, not proven.

## Owner decisions (2026-12-24)

- **No email alerts (R1 dropped).** Customer inquiries reach the supplier through the Messenger handoff, so suppliers already get every inquiry message. In-app notices stay as they are.
- **Photo limits: Free 12, Pro 30, Premium 60** (§4 seeds). Free stays at 12 (AUD-2).
- **Fix the inconsistencies (§1) and build the other recommendations** in the order of §14, without opening paid plans.
- **Publish this audit** in the public repository, including the pricing analysis and competitor research.

---

## 0. Summary

1. **The paid plans are built, but the market is not ready to pay yet.** [Data] Local data: 2 suppliers (1 published), 5 inquiries, 0 promo designs. The blueprint's own gate before monetization (§20.4) is 30+ published suppliers across 6+ categories and 100+ inquiries per month. Paid plans are seeded but switched off (`is_public = false`) [Code]. **Keep them off** until the gate is met.
2. **Pro has no clear reason to exist today.** [Code] Free and Pro both allow 12 photos (`SubscriptionCatalogueSeeder.php`). Pro's only differences are 10 service areas instead of 3, a 90-day stats window instead of 30, and premium promo templates.
3. **The brief's "Free: 6 photos" conflicts with an owner decision.** Free was raised from 6 to 12 by AUD-2 (CHANGELOG, migration `2026_12_22_150001`). This audit recommends **keeping Free at 12** and differentiating paid tiers on tools, not storage.
4. **The biggest risk to supplier trust is not pricing. It is missed inquiries.** [Code] Every supplier notice, including a new inquiry or lead, is in-app only (`app/Notifications/InAppNotice.php:28` returns `['database']`). A supplier who doesn't open the app never learns a customer wrote. Email for new inquiries and leads must come before any paid plan (needs OD-16).
5. **Local price anchors are low and annual.** [Web] Cebu Wedding & Event Suppliers charges ₱499 and ₱899 **per year**. Every Philippine competitor checked offers a free listing, and none charges per lead or takes a commission. ₱199/month equals ₱2,388/year. That is only defensible if the paid plan visibly saves time or shows measurable inquiries.
6. **Much of what the brief asks for already exists.** Promo Studio (44 templates), share cards, packages with inclusions, an inquiry and lead inbox, a dashboard with stats, album credits, manual payments, and downgrade that hides instead of deleting. The work now is **fixing gaps and honesty of value**, not adding many new features.

---

## 1. Current-state feature inventory [Code]

| Area | State | Evidence |
|---|---|---|
| Public supplier profile (banner, logo, stats, packages box, Work/About tabs) | Implemented | `resources/js/pages/public/supplier.tsx` |
| Direct inquiry + Messenger handoff, consent, spam check | Implemented, free on all plans | `SupplierInquiryController.php`, `supplier-inquiry-dialog.tsx` |
| Services and packages (price types, guests, inclusions, specs, linked service) | Implemented | `pages/supplier/services-packages.tsx` |
| Portfolio: upload, albums, before/after pairs, video links (YouTube/Vimeo) | Implemented; one photo cap for all categories; videos count toward the cap | `PortfolioService.php:83,256-262` |
| Album credits for other suppliers (WP-2.17) | Implemented (just merged) | `PortfolioAlbumCollaborator`, `album-credits-dialog.tsx` |
| Promo Studio: 44 templates (19 free, 25 premium), editor, auto-fill, 3 sizes, PNG/JPG, saved designs | Implemented | `database/seeders/promo/*`, `components/supplier/promo/*` |
| Share cards (1200×630, 5 styles) | Implemented, only after publishing | `share-card-dialog.tsx` |
| Dashboard: next steps, up to 12 metric cards, response rate | Implemented; plan changes only the history length (30/90/365 days) | `overview.tsx`, `StatsController.php:27,34` |
| Inquiry inbox (new → viewed → responded → closed, outcome on close) | Implemented | `pages/supplier/inquiries.tsx` |
| Lead matching, lead inbox, proposals, comparison | Implemented (Phase 3) | `LeadMatchingService.php`, `leads.tsx` |
| Notifications | **In-app only**; no email, SMS or push | `InAppNotice.php:28` |
| Plans, features and limits in the database, admin plan editor | Implemented | `subscription_plans/_features/_limits`, `admin/plans.tsx` |
| Subscriptions: manual GCash or bank payment, admin confirm or reject, renewal, grace (7 days), expiry, cancel at period end, refunds, grants | Implemented | `app/Services/Billing/SubscriptionService.php` |
| Downgrade: excess photos become `hidden_by_plan`, never deleted | Implemented | `PortfolioService.php:233-253` |
| Featured placements (labeled, separate endpoint, Premium-eligible, admin-scheduled) | Implemented; **not sold**, no purchase flow | `FeaturedPlacementService.php`, `Public/FeaturedController.php` |
| Payment gateway | Not started (WP-4.3) | — |
| Annual prices | **Supported, not set** (`price_annual` null) | `Admin/PlanController.php:60` |
| Team / staff accounts | **Modeled only**: `owner`/`staff` roles exist, but there is no invite, management screen or ownership transfer, and any member can edit everything | `SupplierMemberRole.php`, `SupplierPolicy.php:17-45` |
| Supplier activity log | Missing (audit log is admin-only) | `admin/audit-logs.tsx` |
| Multiple business locations | Missing (one base location + service areas) | — |
| Customer reviews | Not started (Phase 5, OD-14) | — |

**Partially done or inconsistent:**
- `inquiries.direct` is in the plan catalogue but never enforced. This is correct behavior (inquiries are always free), but the key is dead.
- Service areas over the limit are **not** trimmed on downgrade, while photos are. The two behave inconsistently.
- A Premium plan granted while the plan is not public is invisible on the supplier's Plan page (`BillingController.php:31-33`).
- A limit of `0` reads as unlimited in the portfolio page (`portfolio.tsx:66,69`) while the backend blocks at 0.
- Photos the supplier hides themselves don't count toward the cap (`portfolio.tsx:67`). Public exposure stays capped, but stored files can grow without bound.
- Refunding a payment never ends the subscription; an admin must end it separately (`SubscriptionService.php:229`).

---

## 2. Missing and underdeveloped features

| Gap | Effect on suppliers | Evidence |
|---|---|---|
| Email alert for new inquiry and new lead | Missed customers, the #1 reason to leave a marketplace [Hypothesis] | `InAppNotice.php:28` |
| Publishing sits inside the Verification tab | Suppliers mix up "publish" and "Verified badge" and may never go live | `verification.tsx:121-139`, `status.ts:43` |
| Completeness ignores photos and logo | A profile reaches 100% with an empty portfolio | `ProfileCompleteness.php:18-28` |
| At the photo limit, upload buttons silently disable | Supplier doesn't know why or what to do | `portfolio.tsx:224-228` |
| Pro = Free on photos | Pro looks like the same plan for ₱199 | seeder |
| Free trade templates only for some categories | Photographers, videographers, venues, stylists and makeup artists get premium-only trade templates | `database/seeders/promo/free.php` |
| No post captions, no 9:16 story size in Promo Studio | Supplier still writes captions by hand and can't make Stories | `promo-api.ts:7` |
| Analytics tiers differ only by date range | "Advanced analytics" isn't visibly more | `billing.ts:82` |
| `venue` and `performer` presentations change nothing publicly | Venues look like photographers | `supplier.tsx` `OFFERS_LABEL` |
| No transportation category | A listed category in the brief has nowhere to go | `SupplierCategorySeeder.php:17-28` |
| Catalog item photos (rentals, sounds and lights) use portfolio slots | A rental supplier with 15 items on Free can't picture each item | `PublicSupplierResource.php:259-262` |
| Cancel confirmation doesn't say photos over the limit get hidden | Surprise after downgrade feels like punishment | `plan.tsx:147` |
| No team invites | Partners share one Google account, or can't help at all | `SupplierPolicy.php` |

---

## 3. Supplier psychology and motivation matrix

All motivations are **[Hypothesis]**; the "evidence needed" column says how to test each.

| Feature | Supplier problem | Emotion | Expected behavior | Business benefit | Tier | Evidence needed |
|---|---|---|---|---|---|---|
| Free profile + inquiries | "Will anyone see me?" | Fear of spending | Joins, publishes, shares link | Supply growth | Free | Registration → publish rate |
| Email alert on inquiry/lead | "I miss messages" | Fear of missing customers | Replies faster | Response rate ↑, customer trust ↑ | Free | Median first-response time before/after |
| Profile stats (views, Messenger opens) | "Is this working?" | Curiosity, progress | Returns weekly | Retention | Free (30 d) | Weekly active suppliers |
| Trend chart + per-photo/per-package stats | "What works?" | Growth, control | Edits profile, adds work | Paid conversion | Pro | Use of the stats page by paid vs free |
| Promo Studio (free set) | "No time for Canva" | Convenience, pride | Posts promos on Facebook | Brand reach for foreventsPh (QR/link) | Free | Exports per supplier per month |
| Premium templates + captions | "I want to look premium" | Professional pride, competition | Upgrades in busy season | Revenue | Pro | Watermarked previews opened → upgrades |
| More photos | "My best work doesn't fit" | Pride | Uploads more | Weak alone (competitors give galleries free) | Pro/Premium | Share of suppliers at the cap |
| Featured slot (labeled) | "Others get seen first" | Competition | Pays for exposure | Revenue once traffic exists | Premium-eligible, sold later | Search traffic per category/town |
| Team seats | "My partner also handles bookings" | Shared responsibility | Invites a partner | Stickiness | Pro (2) / Premium (5) | Number of suppliers asking; shared-login reports |
| Inquiry outcome tracking (booked/lost) | "Did it pay off?" | Fairness, ROI | Records outcomes | Proof of value for renewals | Free | Share of closed inquiries with outcome |
| Downgrade keeps everything | "They'll hold my work hostage" | Loss aversion | Willing to try paid | Lower upgrade fear | All | Cancellation interview answers |

---

## 4. Free / Pro / Premium comparison matrix (recommended seeds)

Values are admin-editable seeds (§10.1). ✓ = included. "Today" shows what the code has now.

| Capability | Free | Pro | Premium | Today |
|---|---|---|---|---|
| Public profile, direct inquiries, Messenger handoff, verification, reviews (later), search listing | ✓ | ✓ | ✓ | ✓ all plans |
| Email alert on new inquiry / lead | ✓ | ✓ | ✓ | missing |
| Portfolio photos (videos counted) | 12 | 30 | 60 | 12 / 12 / 20 |
| Catalog item photos (rentals, sounds and lights, souvenirs) | separate allowance, e.g. 10 | 30 | 60 | share the portfolio cap |
| Service areas (Negros towns) | 3 | 10 | unlimited | same |
| Services and packages | unlimited | unlimited | unlimited | unlimited (keep: packages are core to inquiries) |
| Promo Studio free templates, 3 sizes + story size | ✓ | ✓ | ✓ | ✓ (no story size) |
| Paid templates (rename from "premium templates") | preview only | ✓ | ✓ | Pro and Premium |
| Auto captions for promos | ✓ basic | ✓ | ✓ | missing |
| Stats history | 30 days | 90 days + trend + per-item breakdown | 365 days + CSV export | dates only |
| Featured slot eligibility (labeled, never organic) | — | — | eligible | eligible, admin-assigned |
| Team seats | 1 | 2 | 5 | not built |
| Priority support | — | — | **not promised** until support capacity is known | — |
| Multiple business locations | — | — | **defer** (Negros-only; service areas already cover towns) | — |

**Must stay free (marketplace health):** customer browsing, supplier registration, direct inquiries, basic profile, verification badge (never sold, §2.2), reviews, sharing, basic search listing, lead matching (`leads.matching` true on all plans), keeping content after downgrade.

---

## 5. Category-specific recommendations

**Shared by all categories:** profile, inquiries, packages, Promo Studio core, stats, share cards.
**Category-specific:** presentation (how offers render), attributes and specs, the free trade template, and fields shown in the package form.

| Category | Supported now [Code] | Recommend | Priority |
|---|---|---|---|
| Photography / Videography | gallery, filters, albums, credits, video links | 1 free trade template each; deliverable specs (hours, shooters, turnaround) via category attributes, no new code | Medium |
| Catering | menu presentation, per-head price, courses spec | dietary tags as attributes (admin-only) | Low |
| Hair & Makeup | before/after pairs, look tags | count a before/after pair as one slot; free trade template | Medium |
| Styling / Florists | theme tags, pairs | free trade template | Medium |
| Venues | capacity via package max guests, address hint | real venue presentation: capacity and setting in the side column, map link (Google Maps URL, no API); free template | Medium |
| Sounds & Lights | catalog cards, coverage/power specs | separate catalog-photo allowance | Medium |
| Event coordinators | gallery, scope filter | testimonials wait for reviews (OD-14) | Low |
| Transportation | **none** | add the category and attributes through the existing admin taxonomy (passengers, vehicle type, per trip/hour unit) **only when real transport suppliers ask** | Low |
| Cakes & Desserts | menu presentation | lead time and minimum order (exist for souvenirs) via attributes | Low |
| Hosts / Entertainment | `performer` presentation (no visible effect) | set length, languages already filterable; show them in the side column | Low |
| Rentals / Souvenirs | catalog, quantity/size, minimum order | separate catalog-photo allowance | Medium |

Package form: hide the guest fields for categories where guests don't apply (photography, transport) and add units per vehicle / per hour / per set (`services-packages.tsx:372-377,455-463`).

---

## 6. Competitor comparison [Web, fetched 2026-12-24]

| Platform | Free listing | Paid | Photos | Leads / commission | Note |
|---|---|---|---|---|---|
| Cebu Wedding & Event Suppliers | Yes | ₱499 and ₱899 per listing per year | not stated | No lead fees seen; the ₱899 tier adds a lead form | Closest local model; ~25 categories |
| Usher Weddings | Yes | None for suppliers (couples pay ₱2,499 for the app) | — | "No commission, no lead fees" | Manual listing review |
| Bridalpod | Yes | Not published | — | "Premium leads", lead metrics | Wedding only |
| Kasal.com | Yes | ₱8,000–₱45,000 per year | 12 even on top tier | — | Sells **search ranking**: forbidden for foreventsPh (§2.2) |
| Celebrio | Not found (domain parked) | — | — | — | Drop from comparisons |
| The Knot / WeddingWire (US) | Yes | ~$50–$1,200/month (third-party estimates, unverified) | — | Paid tiers drive leads | Not comparable to Negros |
| Facebook boost (the real alternative) | — | ~₱55–60/day minimum (unofficial); PH agencies suggest ₱300–500/day | — | — | ₱199 ≈ 3–4 days of the cheapest boost |

**Where foreventsPh can differ:** all categories (not just weddings), local Negros focus, Messenger handoff matching how local customers talk, a built-in promo maker, honest labeled promotion, and the event-request matching no competitor shows.

---

## 7. UX/UI audit (supplier side)

| # | Severity | Where | Problem | Fix |
|---|---|---|---|---|
| 1 | Critical | `InAppNotice.php:28` | New inquiries and leads alert in-app only | Email channel for `inquiry.received` and `lead.new` (OD-16) |
| 2 | High | `verification.tsx:121`, `status.ts:43` | Publish hidden in Verification tab | Publish card on profile and dashboard once requirements are met |
| 3 | High | `portfolio.tsx:224-228` | At the limit, buttons silently disable | "You've used all 12. Remove one, or see plans." Neutral wording, no countdown or pressure |
| 4 | High | `ProfileCompleteness.php:18-28` | 100% without photos or logo | Add "3+ photos" and "logo" items; reweight |
| 5 | High | seeder | Pro = Free on photos | Raise Pro seed before offering Pro (CHANGELOG P4-2 already says so) |
| 6 | Medium | `premium.tsx:90,113` | "Premium templates" are in Pro too | Rename to "Pro templates" |
| 7 | Medium | `plan.tsx:147` | Cancel confirm doesn't say what happens | "Photos over 12 are hidden, not deleted. They come back if you upgrade." |
| 8 | Medium | `inquiries.tsx:128-129` | 3 clicks to close; opening doesn't mark viewed | Mark viewed on open; one "Close with outcome" step |
| 9 | Medium | `profile.tsx:223,226-237` | Mobile tab pages hide the side column; no unread counts | Count badges on Inquiries and Leads |
| 10 | Medium | `services-packages.tsx` | Guest fields and units are the same for all | Show by category |
| 11 | Medium | `plan.tsx:154-174` | Cards only, no comparison, no annual saving | One comparison table; annual price with "2 months free" |
| 12 | Low | `share-card-dialog.tsx:96` | Share cards only 1200×630 | Add 1080×1350 feed size |
| 13 | Low | `verification.tsx:76` | A Facebook Page is required to publish, without explanation | Keep (Messenger handoff needs it, OD-03), explain why in one line |
| 14 | Low | `login.tsx:283` | Google-only sign-in | Keep for now (ADR-0006); watch for "no Google account" support requests |

**Upgrade-prompt rules (keep):** the dashboard UpgradeBand only appears while payments are open and only lists enforced features [Code]. That is honest. Keep it, and add no countdowns, no "only X left", and no blocking modals.

---

## 8. Subscription pricing assessment

**Price anchors.** ₱199/month = ₱2,388/year, which is about 2.7× the top local directory tier (₱899/year). ₱399/month = ₱4,788/year. The proposed annual prices (₱1,990 / ₱3,990) are "2 months free" and match how this market buys (annually).

**Supplier ROI (illustrative, not a promise).** One extra booking with ₱500 profit covers one month of either plan. Typical event bookings in the region are far larger than ₱500, so the math works only if the platform produces **at least one real inquiry that converts per few months**. That can't be shown until inquiry volume exists. Hence the gate.

**Platform revenue scenarios (illustrative).**

| Published suppliers | Paid share | Payers | Mix | MRR |
|---|---|---|---|---|
| 30 (gate) | 10% | 3 | 2 Pro + 1 Premium | ₱797 |
| 100 | 10% | 10 | 7 Pro + 3 Premium | ₱2,590 |
| 300 (Negros-wide) | 15% | 45 | 30 Pro + 15 Premium | ₱11,955 |

**Costs.** Media is cheap: originals are deleted after WebP variants are made (CHANGELOG), so 60 photos per supplier is tens of MB. The real costs are hosting (VPS and storage, OD-09, **TBD**), the email provider (OD-16, **TBD**), and **admin time** for manual payment confirmation and verification, which grows with every payer. Break-even = fixed monthly cost ÷ average revenue per payer (~₱260). For example, a ₱2,000/month VPS (assumption) needs ~8 payers. A gateway (WP-4.3) adds a per-transaction fee (**not verified**) but removes manual confirmation work.

**Recommendation.**
1. Keep ₱199 / ₱399 as **hypotheses**. Don't open paid plans until the §20.4 gate is met.
2. Set annual prices ₱1,990 / ₱3,990 in the admin (no code needed) and lead with annual on the Plan page.
3. Before opening, test willingness to pay with 10–15 supplier interviews across categories (questions in §12).
4. Consider a time-limited "founding supplier" annual price for the first suppliers. Price and terms are for the owner to decide (OD-04).

**Renewal and cancellation risks.** Renewal depends on suppliers seeing inquiries. If inquiry volume is low, paid suppliers churn and tell others ("I paid for nothing"). Mitigation: no paid plans before demand, honest stats, never promising leads.

---

## 9. Database and technical requirements

Most needs fit the existing schema. New tables only where stated.

| Need | Change | Size |
|---|---|---|
| Email alerts | Add the `mail` channel to the inquiry/lead notices; queued; per-supplier opt-out. No new table | S (blocked by OD-16) |
| Tier seeds (Pro 30, Premium 60, annual prices) | Admin edit or data migration on `subscription_limits` / `subscription_plans.price_annual` | XS |
| Catalog photo allowance | New feature key `catalog.max_photos` + count rule in `PortfolioService` for album covers linked to services | M |
| Before/after pair = 1 slot | Count rule in `countsTowardPhotoCap` | S |
| Cap stored hidden photos | Limit total stored items (e.g. 2× plan cap) | S |
| Completeness photos/logo | `ProfileCompleteness::ITEMS` | XS |
| Analytics tiers | Use existing `supplier_daily_stats`; per-photo views already exist on portfolio items. Trend chart + per-item table (Pro), CSV (Premium) | M |
| Team seats | `supplier_users` already has role/invited_by/accepted_at. Add invite tokens, role `editor`, policy split (owner: billing/delete/transfer; editor: content/inquiries), supplier-visible activity log (reuse `audit_logs` filtered by supplier), new key `team.max_members`. Ownership transfer must re-authenticate and notify all owners | L (needs OD-10) |
| Venue presentation | Frontend only, reuses attributes | S |
| Transportation | Admin taxonomy + attributes (no code) | XS |
| Downgrade service areas | Policy decision: keep existing (grandfather) but block adding new ones over the limit; document it | XS |
| Dead `inquiries.direct` key | Remove from the catalogue or leave documented as "always true" | XS |

---

## 10. Prioritized recommendations

| ID | Recommendation | Priority | User value | Business value | Complexity | Tier | Reason |
|---|---|---|---|---|---|---|---|
| R1 | Email alert for new inquiries and leads | Critical | High | High | S (OD-16) | All | Missed inquiries break the core promise |
| R2 | Keep paid plans off until the §20.4 gate; track gate KPIs | Critical | Medium | High | XS | — | Charging before demand causes "paid for nothing" churn |
| R3 | Publish card outside the Verification tab | High | High | High | S | All | Suppliers who don't publish never reach customers |
| R4 | Clear at-limit message + completeness counts photos/logo | High | High | Medium | S | All | Explains limits honestly; pushes portfolio quality |
| R5 | Pro photos 30, Premium 60 seeds; annual prices set | High | Medium | Medium | XS | Pro/Premium | Pro = Free today; annual matches market |
| R6 | Rename "premium templates" → "Pro templates"; free trade templates for photo, video, venue, styling, makeup | High | Medium | Medium | S | Free / Pro | Naming confusion; uneven free value across categories |
| R7 | Cancel/downgrade wording + service-area policy | High | Medium | High | XS | All | Loss aversion; trust |
| R8 | Inquiry flow: mark viewed on open, one-step close with outcome, unread badges | Medium | High | Medium | S | All | Speed; outcomes prove value later |
| R9 | Analytics tiers that differ by insight, not just dates | Medium | Medium | Medium | M | Pro/Premium | Makes "advanced analytics" real |
| R10 | Promo captions + story/feed sizes | Medium | Medium | Medium | M | Free (basic) / Pro | Removes the last Canva step |
| R11 | Separate catalog-photo allowance; pair = 1 slot | Medium | Medium | Low | M | All | Fairness for rentals and makeup artists |
| R12 | Venue presentation; category-aware package fields | Medium | Medium | Low | S | All | Venues and transport feel supported |
| R13 | Team seats with owner/editor roles, invites, activity log, safe transfer | Medium | Medium | Medium | L | Pro 2 / Premium 5 | Only after suppliers ask (OD-10) |
| R14 | Featured slots sold (labeled) | Low | Low | Medium | M | Premium | Only once search traffic per category/town exists |
| R15 | Transportation category | Low | Low | Low | XS | All | Add when real suppliers apply |
| R16 | Cap stored hidden photos; fix `0` = unlimited UI bug; granted-plan visibility | Low | Low | Low | S | — | Correctness and storage hygiene |
| R17 | Priority support, multiple locations | Low | Low | Low | — | — | Defer: unproven and costly to promise |

**Not recommended now:** booking commissions, lead credits (deferred until lead quality is proven, WP-4.5), selling ranking, selling the verified badge, deleting content on downgrade, cutting Free to 6 photos.

---

## 11. Risks and possible negative reactions

| Risk | Likely reaction | Mitigation |
|---|---|---|
| Paid plans opened with few visitors | "I'm paying for nothing" | R2 gate; honest stats |
| Pro looks identical to Free | "This is a scam" | R5 |
| Featured perceived as buying first place | "Only payers get customers" | Keep separate labeled slots; never alter organic order (§2.2) |
| Downgrade hides photos | "They held my work hostage" | Hide, never delete (built); clear cancel wording (R7) |
| ₱199/month vs ₱499/year competitor | "Too expensive" | Annual-first pricing; value from tools and inquiries, not listing |
| Missed inquiries | Supplier blames the platform | R1 |
| Team roles abused (partner removes owner) | Lost business | Owner-only transfer with re-auth, notifications, activity log (R13) |
| Admin overload from manual payments | Slow confirmations, angry payers | State the confirmation time on the Plan page; gateway (WP-4.3) when volume grows |

---

## 12. Testing and validation strategy

**KPIs and where the data already is [Code]:**

| KPI | Source today | Gap |
|---|---|---|
| Supplier registrations | `suppliers.created_at` | — |
| Profile completion | `ProfileCompleteness` | snapshot not stored; compute on demand |
| Published / active suppliers | `published_at`, login/updated timestamps | define "active" (e.g. edited or replied in 30 days) |
| Profile views, photo views, Messenger opens | `supplier_daily_stats` | — |
| Inquiries, qualified (non-spam) | `supplier_inquiries` (spam flag) | — |
| Inquiry outcome (booked/lost) | close outcome | make it one step (R8) |
| Promo Studio usage | `promo_designs`, `promo_template_events` | confirm export events are recorded |
| Conversion, upgrade, renewal, cancellation | `supplier_subscriptions`, `subscription_payments` | admin KPI page should show them |

No new events table is needed: every KPI above derives from existing timestamps and tables. Add an event only if a KPI can't be derived.

**Validation before opening paid plans:**
1. Meet the §20.4 gate.
2. Interview 10–15 suppliers across at least 6 categories. Ask: how they promote today; hardest part of finding customers; how often they make promos; what they'd stop paying for; what result would make them renew; would they pay ₱1,990/year or ₱199/month.
3. Watch behavior, not opinions: promo exports, watermarked-preview opens, suppliers at the photo cap, stats-page visits.
4. Open Pro first (one paid plan is easier to explain), measure 60 days, then decide on Premium.

**Automated tests for any change above:** feature tests for limits and downgrade (photos hidden not deleted; service-area policy), notification tests for the mail channel, frontend tests for at-limit and cancel wording.

---

## 13. Unresolved assumptions and owner decisions

| Item | Decision needed |
|---|---|
| OD-04 | Final prices and annual prices (seeds ₱199/₱399; proposed annual ₱1,990/₱3,990) |
| OD-05 | Final feature matrix (§4 proposal) |
| OD-07 | Featured slot pricing (only after traffic exists) |
| OD-09 | Hosting and storage cost, needed for break-even |
| OD-10 | Enable staff accounts, and with which roles |
| OD-16 | Email provider, which blocks R1 |
| AUD-2 | Confirm Free stays at 12 photos (this audit recommends yes) |
| — | Service-area downgrade policy (keep existing, block new) |
| — | Founding-supplier offer: yes or no, price, duration |
| — | All psychology motivations in §3 are untested hypotheses |

## 14. Recommended implementation sequence

1. **Now (no paid plans):** R1 email alerts (after OD-16) → R3 publish card → R4 limit message and completeness → R8 inquiry flow → R7 downgrade wording.
2. **Before opening Pro:** R5 seeds and annual prices → R6 template naming and free trade templates → R12 category fields → interviews (§12).
3. **After the gate is met:** open Pro → R9 analytics tiers → R10 promo captions and sizes → R11 catalog allowance.
4. **Only on evidence:** R13 team seats → open Premium → R14 sold Featured slots → R15 transportation → R17.
