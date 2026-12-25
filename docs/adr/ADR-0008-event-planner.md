# ADR-0008 — Event planner, published plans and "Use this plan"

| | |
|---|---|
| Status | **Accepted** (owner request, 2026-12-25) |
| Amends | ADR-0005 §5 (moodboards were left out), CLAUDE.md working rule 10 and the roadmap rule "phases are not built in parallel" (for this work package only) |
| Extends | ADR-0007 (same Laravel application, same conventions) |

## Context

The owner asked for a complete event planner inside foreventsPh: private plans with a checklist, budget, suppliers, inspiration, timeline and collaborators; a public "Discover Event Plans" page; and "Use This Plan", which turns a published plan into the visitor's own. The request sets security, privacy and fairness rules and leaves ordinary implementation choices to the developer.

Some parts of the request met earlier decisions or existing features. They were settled as follows.

| Conflict | Decision |
|---|---|
| Moodboards were kept out: ADR-0005 §5 and AUD-6 name copyright and attribution risk | The owner's request replaces that decision. The board stores a **reference** to a public portfolio photo, never a copy, and always names the supplier. A photo that is taken down disappears from every board and published plan. |
| "Plan an event" already means an event request that is sent to suppliers (WP-2.5) | The new feature is called **Event planner**, and private plans are **My plans**. Event requests are unchanged. Nothing in a plan is sent to a supplier, except an inquiry the person sends themselves. |
| The request asks for a weighted recommendation score; search and lead matching have their own fair order (BR-155, BR-275) | The score is used **only in the planner**. Search, matching and rankings are unchanged. Which towns a business lists depends on its plan, so serving the town through the town or through the province counts the same. Only a business based in the town gets more. |
| Rule 10: prove each phase with real data before the next feature | Overridden by this request. The real-data check of the planner is listed in `progress/HANDOFF.md`. |
| The request suggests tables for copies, shares, plan reports, template items and template categories | Not created, because each would repeat data that exists. A copy is an `event_plans` row with its source; reports use `content_reports`; the items of a published plan are in its snapshot; categories are `event_types`. |

## Decision

1. **A plan is private.** Its owner and the people who accepted an invite can open it. Everyone else, admins included, gets a 404. Viewers do not see spending, payment status, quote notes, notes on suppliers or the state of inquiries.
2. **Publishing makes a snapshot.** `EventPlanSnapshot::make` builds it from a list of allowed fields, so a new private column cannot become public by accident. The snapshot is stored as a numbered version and never changes. Later edits stay private until the owner publishes again.
3. **What is never published:** the event date (tasks carry "days before" instead), names and emails of the people in the plan, notes, actual spending, payment status, quotes, inquiries, and payment and follow-up dates. The creator chooses the display name. Texts with contact details or links are refused. Businesses run by people in the plan are left out, so a published plan is no hidden advertisement. The owner can publish only the version the preview showed.
4. **Three visibilities.** Private; unlisted (whoever has the link, live at once, never listed, `noindex`); public (listed at once). *(Changed by the owner on 2026-12-25, WP-7.3. Before, a public version was listed only after an admin approved it.)* Admins check plans after they are live and **hide** what should not be shared. A plan that an admin took down can come back only when an admin approves a new version or restores it.
5. **"Use this plan" copies the snapshot** in one transaction (`CopyEventPlanTemplateService`). The copy is an independent plan that keeps the source's title, creator name and version. Dates follow the new event date. Suppliers are checked again: one that is no longer public is marked unavailable, with alternatives offered. One request key makes one plan, also when requests arrive at the same moment. A person counts once in the number of copies.
6. **"Selected" is a note, not a booking.** The planner never contacts, books or pays a supplier.
7. **Recommendations** use recorded facts with weights admins can change (`platform_settings.planner_recommendation_weights`: service 25, town 25, quality 20, portfolio 15, response 10, preferences 5). Views, likes, copies and paid plans are not part of it. Paid places are shown apart, with their label.
8. **Weddings first.** *(Replaced by ADR-0009: every event type can be planned.)* Another event type opens by adding its starter lists to `EventPlanStarter`; nothing else depends on the type.
9. **Discover** shows at most a few plans per creator before everybody else's, whatever the sort order.
10. **Invites** follow the supplier-team invites: a single-use link for one email address, stored as a hash, valid for 7 days. No email is sent; the owner shares the link.

**Lock order** for everything that changes a plan: person (shared lock only, except for creating a plan), plan, template, version. Every change to a plan writes an activity row, which takes a shared lock on the person, so an exclusive lock on the person after or before a plan can deadlock. Verified on MariaDB with parallel copy, publish, unpublish and edit requests.

## Consequences

- Nobody reads a public plan before visitors see it. What protects visitors: texts with contact details or links are refused, photos come only from published suppliers, visitors can report a plan, and admins can hide it or stop an account from publishing. The admin list shows the newest shared versions first. Only plans that were taken down wait in the review queue.
- Twelve new tables and three new nullable columns (`docs/DATABASE_DESIGN.md` §4.8 and §6.12). Existing tables and endpoints keep working as before.
- Published snapshots hold supplier and photo ids. Names and pictures are read when the page opens, so an unpublished business is never shown.
- When an account is purged, its plans and published versions go with it. Copies made by others stay theirs, without the creator's name.
- Terms and Privacy (drafts, OD-11) must cover published plans before launch.

## Rollback

Revert the merge and run `php artisan migrate:rollback` for `2026_12_25_200000_create_event_planner_tables`. This **deletes all event plans**, so make a backup first. To close only the public side, an admin can hide each plan; private plans keep working.
