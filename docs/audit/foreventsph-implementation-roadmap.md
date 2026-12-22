# foreventsPh: implementation roadmap for the audit recommendations

| | |
|---|---|
| Date | 2026-12-22 |
| Status | **Proposal for owner review.** It does not change `docs/DEVELOPMENT_ROADMAP.md` until the owner approves it. Each WP below needs its own approval before work starts (roadmap ground rules; CLAUDE.md rule 3). |
| Fits into | Phase 2, which is in progress. It keeps the existing WP numbers where a recommendation matches a planned WP. |

## 0. Before any new feature: close what is open

CLAUDE.md rule 10 says to prove the loop with real data before adding features.

1. **Owner checks pending.**
   - WP-2.2, WP-2.2b, WP-2.2c and WP-2.3 are on `main` and wait for the owner's check (HANDOFF §5, steps 0–0d).
   - ARCH-1 waits for the real-data check with `composer dev`:
     - Google sign-in for a supplier and a customer.
     - Admin 2FA.
     - A photo upload processed by the worker.
     - A guest inquiry.
2. **Owner action (HANDOFF line 15).** Add `http://localhost:8000` as an authorized Google OAuth origin.
3. **Refresh the handoff (docs only).** `progress/HANDOFF.md` still describes WP-2.2c and WP-2.3 as on branches, and §4 counts 36 migrations; there are 40 (audit F-12).

## 1. Owner decisions this roadmap needs

| ID (proposed) | Decision | Needed before | Recommendation |
|---|---|---|---|
| AUD-1 | Approve event albums ("projects"). This reverses the ADR-0005 line "project pages were offered and not chosen" and needs an ADR-0005 amendment. | WP-2.10 | Yes |
| AUD-2 | Free photo cap with albums (OD-05): (a) raise `portfolio.max_photos`, (b) add `albums.max`, or (c) keep 6 | WP-2.10 | (a), e.g. 12 |
| AUD-3 | Move the supplier dashboard (WP-2.8) ahead of WP-2.5 to WP-2.7, with profile-view and contact-click tracking | WP-2.8 | Yes |
| AUD-4 | Rollup retention for `supplier_daily_stats` (OD-21) | WP-2.8 | 13 months |
| AUD-5 | Q-05: what happens to customer inquiries already sent to suppliers on account deletion | WP-2.6 release | Owner + OD-11 |
| AUD-6 | Confirm that Follow, comments, moodboards and trending stay out (OD-20 for trending) | — | Stay out |
| AUD-7 | Keep the "Appreciate" label or use a foreventsPh word | WP-2.3a | Owner's choice |
| AUD-8 | Does a hidden photo count toward the cap? (`PortfolioService.php:42` counts all items) | WP-2.3a | Owner's choice. If hidden photos should not count, fix in WP-2.3a. |

## 2. Ordered work packages

| Order | WP | Content | Recommendation | Complexity | Depends on |
|---|---|---|---|---|---|
| 1 | **WP-2.3a UX and trust fixes** | See the content list after this table. No new tables. | R-1, R-7 | Low–Medium | §0 checks |
| 2 | **WP-2.4 Best of foreventsPh** (planned) | `portfolio_items.curated_at`, `curated_by_user_id`; admin pin and unpin (audited); labeled Home row; `GET /portfolio?curated=1` | R-5 | Low | WP-2.3a |
| 3 | **WP-2.8 Supplier dashboard** (moved earlier, AUD-3) | `supplier_profile_views` (with `kind`) and `supplier_daily_stats`; record endpoints for profile views and contact clicks; `GET …/stats?days=30`; Dashboard cards (real numbers, hidden at 0); active-business fix | R-3 | Medium | WP-2.3a, AUD-3, AUD-4 |
| 4 | **WP-2.10 Event albums** (new) | Albums CRUD, reorder and cover on the existing `portfolio_albums`; assign photos; profile album cards; viewer album title; photo-level event filter; `event_type_id` index; ADR-0005 amendment; plan cap change per AUD-2 | R-2 | Medium | AUD-1, AUD-2 |
| 5 | **WP-2.6 Inquiry management** (planned, narrowed) | `supplier_inquiries.customer_user_id`; `GET /me/inquiries`; Account → My inquiries with sent, seen, replied and closed; prefilled form; supplier inbox filter, paging and per-card state; export and delete coverage. Inquiry *messages* stay out unless the owner asks. | R-4 | Medium | WP-2.1, AUD-5 |
| 6 | **WP-2.11 Content reports** (new) | Unfreeze `content_reports`; public report endpoint with limiter; admin Reports queue; dismiss and action through existing moderation transitions; audit | R-6 | Medium | — |
| 7 | WP-2.5 Event requests (planned) | Unchanged by this audit | — | — | PRD Q-03 |
| 8 | WP-2.7 Notifications (planned) | Unchanged; blocked on OD-16 | — | — | OD-16 |
| 9 | WP-2.9 Phase 2 QA (planned) | Add E2E for albums, dashboard, inquiry history and reports to `tests/e2e/phase1.pw.ts` | — | — | all above |

**WP-2.3a content**
- Profile: years in business, event types, Share; item-id keys.
- Inquiry dialog on Radix `Dialog`: focus trap, Escape, sheet on mobile, 44 px targets.
- Inbox copy fix.
- `srcset` + `sizes` (small additive resource fields).
- Admin publication review with thumbnails and inline reason dialogs.
- Multi-file upload; inline captions; drag reorder with the keyboard buttons kept.
- Category and location pages on Home's toolbar and `FilterSidebar`; delete `discovery-filters.tsx` and `api-status.tsx`.
- Honest empty location state.
- Header menus with Escape; admin sign-out.
- Slug links instead of redirecting paths.

The existing roadmap has WP-2.1 to WP-2.9. New numbers 2.3a, 2.10 and 2.11 avoid renumbering planned work.

### Later phases (no change in scope, noted for fit)

| Phase | Item | Link to this audit |
|---|---|---|
| 3 | WP-3.5 analytics: "Most viewed" supplier sort fills `suppliers.views_30d` from `supplier_daily_stats`; admin KPI report; optional `search_logs` | Builds on WP-2.8 |
| 4 | WP-4.1 plans: `analytics.level` standard/advanced (trends, per-photo, referrers O-3); more photo and album capacity | Uses WP-2.8 and WP-2.10 entitlements |
| 4 | WP-4.4 Featured placements per category or location, labeled; views and clicks tagged with their source (BR-251) | Needs the WP-2.8 counters plus a `source` tag |
| 5 | Optional O-1 shortlists, O-2 video links, O-6 booking info | Only with evidence of demand |

## 3. Definition of done for each WP

Same as current practice (HANDOFF §3):
- `php artisan test` and `vendor/bin/pint --test` pass.
- `npm run lint`, `npm run typecheck` and `npm test` pass.
- `npm run build` then `npm run test:e2e` pass.
- Migrations are additive and run with `php artisan migrate` on the local DB (no reset).
- Screenshots at 1440 and 360 px.
- Docs: HANDOFF, CHANGELOG, API_DOCUMENTATION (when endpoints change) and the roadmap row only (rule 9).
- The commit subject names the WP (rule 7). No push without approval.
- Owner check with real data before the next feature WP (rule 10).

## 4. What this roadmap deliberately does not include

- Follow
- Comments
- Moodboards of others' photos
- Video uploads
- Internal chat
- Availability calendars
- Trending lists before OD-20
- Promotional credits or tokens
- Any external analytics or paid service
