# Content Studio design (WP-9.19)

Owner request 2026-12-27: an admin area that turns recorded foreventsPh data into finished social media posts (picture and
caption), with review, history and a record of what was published.

## What is reused

| Need | Reused |
|---|---|
| Drawing real image files | `CardCanvas`, `CardFont`, `PromoRatio` (server side, GD). The browser never draws a post. |
| Who may appear | `Supplier::publiclyEligible()`, `SupplierRankingService::rankable()` (admin exclusions), `MIN_ELIGIBLE` = 5 (D-4) |
| Views | `supplier_daily_stats` (one per visitor, business and day; bots and own team left out; paid Featured visits subtracted) |
| Inquiries, searches | `MarketReport::inquiries()` (spam left out), `search_logs` |
| Checklists | `EventPlanStarter` (the planner's own lists) |
| Consent wording | `consent_texts` |
| Audit, permissions | `AuditLogger`, spatie permission `content-studio.manage` |

## Decisions

1. **Promotional consent is opt-in.** No such consent existed. A business owner turns on "Let foreventsPh feature us in its
   posts" (`suppliers.promo_consent_at`, with the wording version). A business is named or shown only with this consent. The
   wording is a draft (`draft-v1`) like the others until legal review (OD-11).
2. **A ranking compares the businesses that agreed**, and says so on the picture. Leaving a business without consent out of
   "all businesses" silently would make the places untrue.
3. **View and inquiry numbers of one business are never printed**, as on `/rankings`. The numbers stay in the calculation record.
4. **The line that says what was counted cannot be edited or removed.** Names, places and figures come from the stored data
   snapshot; the browser cannot send them.
5. **Leaving a business out of a ranking** happens before the calculation, with a reason, and is part of the record. Places cannot
   be reordered or cut from the middle.
6. **Too little data gives a message, not a picture**: fewer than 5 businesses compared, fewer than 3 with activity, or too little
   activity in total (`ContentRankings::MIN_TOTAL`).
7. **Most viewed portfolios are counted since publication.** Photo views are stored as a running total, so a period cannot be
   calculated. The post says "since publication".
8. **"Featured" means paid on foreventsPh**, so posts about a chosen portfolio, service or "supplier of the month" say "Chosen by
   the foreventsPh team".
9. **Claims are refused** in every text: best, most trusted, highest rated, top rated, number one, guaranteed (`ClaimCheck`).
10. **Approval freezes the post.** The pictures of every size are drawn and stored then, with a copy of the texts. An approved
    post cannot be edited; it is reopened (logged, needs a new approval) or duplicated. A published post can only be duplicated.
11. **If a business withdraws** (consent, publication, suspension), its posts can no longer be approved, downloaded or marked as
    published, and a published one shows a warning to take it down.
12. **Nothing is posted automatically.** "Scheduled" is a planned date. An admin posts by hand and records the date and link.
    `content_publication_logs.method` is `manual`; a Meta Graph API integration would add a method there, and needs owner approval.
13. **Announcements and new features start empty.** The studio does not make up news.

14. **Approval comes only from review**, and an admin may approve their own post, because the team is small. Who did what is in the history and the audit log.
15. **Deleting a business** does not remove it from the stored data and pictures of old posts. They stay on the private disk as a record of what was published.

## Data

`content_templates`, `generated_contents`, `content_data_snapshots`, `content_approvals`, `generated_content_assets`,
`content_publication_logs`, and three columns on `suppliers`. Files are on the private disk.

## States

`generated` (new) → `draft` (edited) → `in_review` → `approved` → `scheduled` → `published`; `archived` from any state, and back.
