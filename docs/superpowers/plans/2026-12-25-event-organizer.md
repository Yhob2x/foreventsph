# Event organizer: audit, gap analysis and build plan

Owner request 2026-12-25 ("Complete event organizer ecosystem"). Extends the event planner of WP-6.1 (ADR-0008). Decisions are in ADR-0009.

## 1. Current architecture

One Laravel app with React pages through Inertia (ADR-0007). A plan is one aggregate: `event_plans` with child lists, changed only through `EventPlanService` under the plan's row lock. `EventPlanPolicy` decides access; strangers and admins get a 404. Every change answers with the whole plan. The public side is a fixed snapshot built from a list of allowed fields (`EventPlanSnapshot`).

## 2. What exists and what was missing

| Request section | Existed | Gap built here | WP |
|---|---|---|---|
| 4 Wizard | Name, type (weddings only), date, town, guests, budget, theme | All event types; venue, colors, style, indoor or outdoor, flexible budget; services needed; checklist size; review step | 6.2 |
| 5 Dashboard | Progress, countdown, budget, tasks, suppliers, activity | Cover, quick actions, budget use, guests, event day, proposals | 6.2 to 6.6 |
| 6 Checklist | Groups, dates, people, order, notes, reminders | Priority; files on tasks | 6.3, 6.5 |
| 7 Budget | Planned and actual amounts, own payment mark | Quoted amounts, dated payments, use in percent, difference per item, receipts | 6.3, 6.5 |
| 8 Suppliers | Add, compare, inquire, recommendations, alternatives, labelled paid places | Nothing | 6.1 |
| 9 Opportunities, proposals | Event requests, matching, proposals, comparison, acceptance that is not a booking | Request from a plan, proposals inside the plan, exclusions, availability, portfolio work | 6.6 |
| 10 Timelines | Planning timeline | Event-day run sheet | 6.3 |
| 11 Guests | Nothing | Guest list, CSV import, replies, meals, seating, attendance | 6.4 |
| 12 Inspiration | Supplier photos by reference, own ideas, groups | Private links, supplier category, color palette | 6.2 |
| 13 Documents | Nothing | Private files | 6.5 |
| 14 Collaboration | Invite links, editor, viewer, activity | Administrator role | 6.7 |
| 15, 16 Copy, sharing | Complete | Run sheet, colors and style in the published version | 6.3 |
| 17 Professional organizers | Nothing | Design only, in ADR-0009 | none |
| 18 Administration | Moderation, reports, event types, audit log, KPIs | Checklist templates per event type | 6.7 |

## 3. Tables

New: `event_plan_starters`, `event_plan_run_sheet_items`, `event_plan_payments`, `event_plan_guests`, `event_plan_documents`, `proposal_portfolio_items`. All plan tables belong to `event_plans` and go with it.

New columns: details on `event_plans`; `event_plan_tasks.priority`; `event_plan_budget_items.quoted_amount`; `event_plan_inspirations.link_url` and `supplier_category_id`; `event_requests.event_plan_id`; `supplier_proposals.exclusions` and `availability`.

Not created, because the data exists elsewhere: opportunities (`event_requests`, `lead_distributions`), proposals (`supplier_proposals`), templates, copies and favorites.

## 4. Order and dependencies

6.2 event types and details → 6.3 event day, priority, payments → 6.4 guests → 6.5 documents (needs payments) → 6.6 requests and proposals in the plan → 6.7 administrator role and checklist templates (needs 6.2) → security review, browser tests, docs.

## 5. Navigation

A plan gets 14 sections, too many for one tab row. Desktop: a grouped side menu. Phones: the same links in one sideways scrolling row.

## 6. Security and privacy

| Risk | Answer |
|---|---|
| Guest names, meals and seating are other people's data | Owner, administrators and editors only; viewers see totals. No phone or email is asked for. Never in a published version, copy or notice |
| Contracts and receipts leak | Private disk, random folder, download only through a policy check, sent as attachment with `nosniff`. Viewers have no access |
| Harmful uploads | Fixed list of types checked by content, 10 MB a file, limits per plan. Files are not scanned for viruses |
| Payments read as verified | Named "payments you recorded", with a note that foreventsPh does not check or handle them |
| Opening an entry through another plan | Every child is looked up through its plan |
| Proposals seen by other people in the plan | Only the customer who sent the request sees its proposals |

## 7. Needs an owner decision, not built

- **Open opportunity board** (suppliers browse requests and apply). It conflicts with OD-15 (5 suppliers per service), the lead rotation (BR-155, BR-160) and the consent text customers agree to ("matched suppliers").
- **How long guest lists and documents are kept after the event** (OD-11).
