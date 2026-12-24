# foreventsPh — Supplier Recognition and Engagement: Audit and Plan

**Date:** 2026-12-24 · **Requested by:** owner (brief "Supplier gamification, recognition and engagement system", §1–§12)
**Status:** owner approved every proposal in §6 on 2026-12-24 (D-1 to D-7 as proposed). Order: subscription audit R3 and R4 (done), then R-1, R-2, R-3. R-4 and R-5 wait for launch; rating badges wait for Phase 5.

Brief step 11 says: audit, find what exists, find conflicts, plan, then build in increments. This file is that audit and plan.

---

## 1. What already exists [Code] — reuse, do not rebuild

| Brief asks for | Already built | Where |
|---|---|---|
| Verified Supplier badge, verification review | Admin review of flexible business evidence; badge only when latest verification is `verified`; never sold | `SupplierVerificationService`, `Admin/VerificationController`, blueprint §5, §2.2 |
| Profile completion % and "what to add next" | Weighted score with missing-item labels; floating checklist on the profile | `Services/Suppliers/ProfileCompleteness.php`, `components/profile/profile-checklist.tsx` |
| Activity dashboard: profile views, photo views, inquiry clicks | Daily rollups (profile views, photo views, Messenger opens), period chosen by plan | `supplier_daily_stats`, `Supplier/StatsController.php` |
| Favorites, appreciations, view counts | Saves, appreciations, de-duplicated portfolio and profile views | `favorites`, `portfolio_appreciations`, `portfolio_views`, `supplier_profile_views` |
| "Most viewed" ranking | Trailing 30-day sort, refreshed nightly | `suppliers:refresh-views`, blueprint §7.4 |
| Response quality | 90-day response rate, shown once the sample is met | `Services/Analytics/ResponseRate.php` |
| Featured placement, labeled and separate from organic order | Admin-managed featured slots | `featured_placements`, `Billing/FeaturedPlacementService.php` |
| Editorial picks | "Best of foreventsPh" admin curation of portfolio items | `Admin/PortfolioCurationController.php` |
| Sharing to Facebook | Share cards with QR, Open Graph previews, Promo Studio | WP-2.14, WP-2.15 |
| Plan-based analytics depth | `analytics.level` entitlement (basic / standard / advanced) | `EntitlementService`, `StatsController` |
| Admin audit trail with actor, time, action, reason | `audit_logs` and admin audit log page | `AuditLog`, `Admin/AuditLogController.php` |
| Configurable platform values | `platform_settings` (in use since WP-3.1) | `PlatformSetting::valueOf` |
| Category management | Admin categories and category details | `Admin/CategoryController`, `CategoryAttributeController` |

About half of the brief (§4 Activity Center data, §6 Spotlight base, §7 verification, §8 plan depth, §9 audit log and categories) is a matter of showing and extending what exists, not new systems.

---

## 2. Conflicts with approved decisions

| # | Brief item | Conflict | Source |
|---|---|---|---|
| C-1 | Top Rated, Most Recommended badges; "Request genuine customer reviews"; review moderation | **No reviews before Phase 5.** Review eligibility is an open decision. Any rating badge now would be fabricated reputation. | Blueprint M30, OD-14 |
| C-2 | Category leaderboards, Trending, Community Favorite, Most favorited | **Not launched; no real suppliers yet.** Real-data checks are pending. A "Top Photographer" chosen from two test accounts misleads customers. | CLAUDE.md rule 10, HANDOFF §5 |
| C-3 | Badges or levels that move a supplier up in search | Organic relevance is fixed by §7.4 (text, coverage, completeness, verified, recent activity). New signals would need a blueprint change. | Blueprint §7.4 |
| C-4 | Public "most viewed portfolio" and popularity counters | Cards already show real counts (hidden at 0). Rankings built on anonymous views are easy to inflate with few users; brief §3 itself asks for fraud protection. | UI_UX_GUIDELINES SupplierCard, blueprint §2.2 |
| C-5 | Next work order | On 2026-12-24 the owner decided to build the subscription audit's recommendations in §14 order (R3 publish card, R4 limit message and completeness, R8 inquiry flow, R7 downgrade wording). This brief competes with that order. R4 and R9 overlap with this brief. | `2026-12-24-subscription-value-audit.md` |
| C-6 | Challenge and campaign notifications | Owner decision 2026-12-24: no email alerts. In-app notifications only. | subscription audit, owner decisions |
| C-7 | Pro and Premium "enhanced promotional tools" | Must not change ranking or buy badges. Plan depth already lives in `analytics.level`. | Blueprint §2.2, §7.4 |
| C-8 | Duplicate-account detection | No signal for it today beyond Google sign-in; building detection before abuse exists is speculative. | — |

---

## 3. Brief section by section

| Brief § | Verdict | Why |
|---|---|---|
| 1 Badges | **Build a factual subset now**: Verified, Portfolio Complete, Active Supplier, Newcomer (first 60 days published), Established (published 12+ months and active). **Later** (C-2): Rising Star, Trending, Community Favorite. **Phase 5** (C-1): Top Rated, Most Recommended. **Editorial only** (§6): Featured Supplier. | Each badge must come from data we hold and can explain in one sentence. |
| 2 Levels | **Build now, display only** (C-3). Criteria from completeness, photos, verification, months active, response rate. Not uploads alone, not plan. | Shown to the supplier with progress and next steps. Public profile shows the level only from "Established" up, or not at all (owner decision D-3). |
| 3 Category leaderboards | **After launch gate** (C-2). Per category and town, monthly, only when a category has at least N eligible suppliers (D-4). Transparent criteria page. | Never compares categories; plan never counts. |
| 4 Activity Center | **Build now.** One supplier page from existing stats, completeness, badges and level; each recommendation links to the screen that fixes it. Add "Profile shares" only if share clicks are recorded (they are not today; small addition). | Data exists. |
| 5 Challenges and campaigns | **After launch.** Admin-defined, time-boxed, optional, in-app only (C-6). | Needs real suppliers to participate. |
| 6 Spotlight | **Build now on top of curation**: admin-chosen Supplier of the Week, Work of the Month, New Supplier Spotlight, labeled "Editor's pick", separate from "Featured" (paid) and from organic order. Automatic picks (Rising, Community Choice) wait for C-2. | Editorial, labeled, audited. |
| 7 Public profile | **Build now, lightly**: at most two badges on cards, full list with explanations on the profile; portfolio stays first. | Clutter limit per guidelines. |
| 8 Subscription | **Reuse `analytics.level`**; ties to subscription audit R9. No ranking, badge or verification advantage on any plan. | C-7 |
| 9 Admin | **Build with each WP**: badge thresholds in `platform_settings`, spotlight management, manual badge revoke with reason, all through `audit_logs`. Review moderation waits for Phase 5. Suspicious-engagement view waits for rankings (R-4). | |
| 10 UX | Follow `UI_UX_GUIDELINES.md` (white canvas, `#0057FF`, Source Sans 3). No confetti, no streak pressure, no fake urgency. | |
| 12 Definition of done | Items depending on C-1 and C-2 cannot be met before Phase 5 and launch. | |

---

## 4. Proposed work packages

| WP | Scope | New schema | Depends on |
|---|---|---|---|
| **R-1 Activity Center and levels** | Supplier "Growth" tab: completeness, photos, views, saves, Messenger opens, response rate, level with progress and requirements, earned badges, actionable next steps (each a link). Computed on demand, nothing stored. Thresholds in `platform_settings`. | none | — |
| **R-2 Public badges** | Factual badges on profile (all, with explanation popover) and cards (max two, Verified first). Admin can revoke a badge with a written reason (audit log). Badge history table only if revoke is approved. | maybe `supplier_badge_overrides` | R-1 |
| **R-3 Editorial spotlight** | Admin picks with type (Supplier of the Week, Work of the Month, New Supplier Spotlight), start and end dates, reason; Home section labeled "Editor's pick". | `editorial_picks` | — |
| **R-4 Category rankings** | Monthly per category and town; shown only above the minimum sample; criteria page; counts only de-duplicated views, signed-in saves and answered inquiries; admin can exclude a supplier with reason. | `category_ranking_snapshots` | launch, real suppliers, D-4 |
| **R-5 Challenges** | Admin-defined campaigns with goals from existing data, opt-in, in-app notice only. | `campaigns`, `campaign_participants` | launch |
| Phase 5 | Review-based badges and review moderation | reviews (M30) | OD-14 |

Each WP gets PHPUnit tests (eligibility per badge, level boundaries, sample threshold, no plan influence, authorization, audit entries) and Vitest tests for the new components, plus one Playwright flow.

---

## 5. Recommended order

Finish subscription audit **R3 publish card** and **R4 completeness counts photos and logo** first: R-1 uses that completeness score, so building R-1 first would mean redoing it. Then R-1 → R-2 → R-3. R-4 and R-5 after launch with real suppliers.

---

## 6. Owner decisions needed

| ID | Decision | Proposal |
|---|---|---|
| D-1 | Does this brief go before or after subscription audit R3, R4, R8, R7? | After R3 and R4; before R8 |
| D-2 | Confirm deferrals: rating badges to Phase 5 (OD-14); rankings, trending and challenges until after launch | Yes. **Changed by owner 2026-12-24:** rankings built now (town, category, rising, most viewed, most engaged) with fairness rules; D-4 minimum kept. |
| D-3 | Show the supplier level publicly? | Supplier-only first; decide after real suppliers see it |
| D-4 | Minimum eligible suppliers in a category and town before a ranking shows | 5 |
| D-5 | Do levels or badges affect search order? | No (keeps §7.4) |
| D-6 | Level names: Newcomer, Emerging, Established, Professional, Elite | Accept, thresholds TBD from real data |
| D-7 | May an admin revoke an automatic badge? | Yes, with written reason in the audit log |
