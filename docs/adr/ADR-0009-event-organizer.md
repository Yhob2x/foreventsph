# ADR-0009 — Event organizer: private records, roles, proposals, and what waits

| | |
|---|---|
| Status | **Accepted** for what is built (owner request, 2026-12-25); the parts under "Waits for the owner" are **not** decided |
| Extends | ADR-0008 (event planner), ADR-0007 (one Laravel application) |
| Replaces | ADR-0008 decision 8 ("Weddings first"): every event type can be planned now |

## Context

The owner asked to grow the event planner into a complete event organizer: every event type, an event-day program, payment records, a guest list, documents, proposals inside the plan, more roles, and starter lists admins can change. The request forbids a second supplier, inquiry or proposal system, and asks for a design, not a build, for professional organizers.

## Decision

1. **The plan stays the one container.** Each new list belongs to `event_plans`, is changed under the plan's row lock, and answers with the whole plan. The guest list is the exception: it can be long, so it has its own paged endpoints.
2. **Guests, documents, payments and proposals are never published.** The snapshot is an allowed list (ADR-0008 §2) and none of these are on it. Of the event-day program a published plan shows the times and titles only, never places, people in charge or notes; the Share tab says so before the owner publishes. Viewers get neither the guest list, the documents nor the payments.
3. **Documents** are stored on the private disk under a random name and leave only through an authorized download, which is written to the audit log. There is no public or guessable address. The type is read from the file's content, and Office files with macros are refused. There is no virus scan.
4. **Payments are the planners' own notes.** foreventsPh takes no money and checks none of it, and the page says so.
5. **Proposals stay in the event-request system.** A request can name the plan it was made for. The plan shows a person only the proposals to their own requests, because contact consent belongs to the person who sent the request.
6. **Roles:** owner, administrator ("Can manage"), editor, viewer. An administrator edits everything and looks after editors and viewers. Only the owner makes or removes an administrator, publishes, or deletes the plan. Site admins have no way into a private plan.
7. **Starter lists** can be changed per event type by people with `taxonomy.manage`. The standard lists stay in `EventPlanStarter`; a row in `event_plan_starters` replaces them. Existing plans do not change.

## Professional organizers (design only, nothing built)

A professional organizer is a person or business that plans events for clients. The present model already carries most of it:

- **A client event is an ordinary event plan.** The organizer creates it and invites the client, or the client creates it and invites the organizer as an administrator. No second kind of plan is needed.
- **An organizer business is a supplier** in an event-planning category, with the profile, team, packages, reviews and leads that exist today.
- What would be new: a link from a plan to the organizer's business (nullable `event_plans.supplier_id`), handing ownership to the client, a list of client events with their next dates, and rules for what remains visible to the organizer after the event.

Do not add columns or roles for this before the owner approves it (CLAUDE.md rule 8).

## Waits for the owner

- **An open board of opportunities** where suppliers browse and apply. It conflicts with accepted rules: at most five suppliers per category (OD-15), fair lead rotation (BR-155, BR-160), and the consent text, which names *matched* suppliers. Requests keep going through matching until the owner changes those rules.
- **How long guest lists and documents stay after the event** (part of OD-11). Until then they stay as long as the plan does.
- **Professional organizers**, as designed above.

## Consequences

- New tables: `event_plan_run_sheet_items`, `event_plan_payments`, `event_plan_guests`, `event_plan_documents`, `event_plan_starters`, `proposal_portfolio_items`; new columns on `event_plans`, `event_plan_tasks`, `event_requests` and `supplier_proposals`.
- Backups must include the private disk, which now holds people's documents.
- Guests are people who never agreed to anything on foreventsPh. The page asks for names and food needs only, and no phone numbers. The Privacy page (draft, OD-11) must cover guest lists and documents before launch.

## Rollback

Revert the merge and roll back the migrations `2026_12_25_300000` to `2026_12_25_350000`. This **deletes guest lists, document records, payments and event-day programs**; the document files stay on disk under `event-plans/`. Make a backup first.
