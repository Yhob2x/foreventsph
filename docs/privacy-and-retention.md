# foreventsPh — Privacy and Data Retention

| | |
|---|---|
| Status | Draft. **Retention periods are proposals; legal review is TBD** |
| Source | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) §14 (Philippine Data Privacy Act, RA 10173). **The blueprint governs.** |
| Related | [`SECURITY_GUIDELINES.md`](SECURITY_GUIDELINES.md) (controls, breach procedure), [`DATABASE_DESIGN.md`](DATABASE_DESIGN.md) |

## 1. Principles [C]

Transparency, legitimate purpose, proportionality (collect only what is needed), security of personal data, and respect for data-subject rights.

## 2. Personal data inventory and retention [R]

| Data | Purpose | Retention (proposed) |
|---|---|---|
| Customer name, email, mobile | Account, inquiries, notifications | Account lifetime + 30 days after a deletion request |
| Event plans (WP-6.1): titles, dates, budgets, notes, email addresses of invited people | Planning an event, alone or together | While the account exists. A deleted plan and an invite nobody used: 30 days, then erased. With the account: erased 30 days after the deletion request, published versions included; copies other people made stay without the creator's name |
| Guest lists in event plans (WP-6.4): names, group, seats, reply, food needs, table, notes. Guests are other people who have no account here | Planning an event | As long as the plan. **Open (OD-11):** whether to erase them some time after the event. The form asks for no phone numbers or emails, and an import leaves those columns out |
| Documents in event plans (WP-6.5): quotations, contracts, receipts | Planning an event | As long as the plan; the file is erased with it. **Open (OD-11):** as above. The page asks people not to upload IDs |
| Event details: inquiries (guests' too), event requests, and the messages on inquiries and offers | Matching, proposals | 12 months after the event date (an inquiry without a date: after it was sent), then anonymized |
| Deleted business: contact details, texts, services, packages, calendar notes, photo files | Public profile | 30 days after the deletion. The name and payment records stay |
| Supplier owner contact | Account, verification, billing | Account lifetime; billing records per BIR requirements |
| Verification evidence (proof of business activity) | Verification | Deleted 90 days after the decision unless disputed |
| IP addresses (raw) | Security, rate limiting | ≤ 30 days in logs. Analytics store hashed or truncated values only |
| Analytics events | Aggregate supplier stats | Raw events 90 days, then rollups only |

## 3. Rules

- Customer contact details and event details are **never public** [C].
- Sharing with suppliers follows explicit consent captured at submission, stored with a timestamp and the consent-text version [C]. Customer contact is revealed only per `MASTER_BLUEPRINT.md` §8.5.
- An inquiry goes to one supplier. An event request goes to several: a limited number of matching suppliers per requested service, a new one when somebody declines, and other verified suppliers only when the customer allows applications. They see event details, a budget range and the notes with contact details masked; the customer's contact only after acceptance or a deliberate share (BR-154, BR-162 to BR-171). The draft Privacy Notice says so since 2026-12-30.
- **No PhilSys or government-ID collection** for supplier verification [R] (OD-02).
- Data-subject rights: access, correction, deletion and data export via account settings plus a privacy contact address [R].
- A privacy notice and terms are published **before** any real personal data is collected [R].
- Breach notification to the NPC within 72 hours, per `SECURITY_GUIDELINES.md` [R].
- Privacy contact: `foreventsph@gmail.com` (owner, 2026-12-31). Naming a Data Protection Officer: **TBD** (OD-11).

## 4. Implementation status (2026-12-24)

Jobs run daily once hosting has a scheduler. The periods are constants in the classes below, so a change after the legal review is one line each.

| Job | What it erases |
|---|---|
| `retention:purge` (`PurgeOldPersonalData`, O-09) | Inquiries, messages and event requests 12 months after the event: names, contact details, texts, the link to the account and the hashed IP address. Texts and item descriptions of the proposals sent for them. Contact details, texts, services, packages, promo designs, team invites, verification notes and photo files of businesses deleted 30 days ago. Session rows of erased accounts. |
| `account:purge-deleted` | Accounts 30 days after the deletion request. An account with an open report on a message about an offer waits until the report is decided |
| `verification:evidence-purge` | Verification evidence 90 days after the decision, unless disputed |
| `model:prune` | View de-duplication rows, search logs, old notifications and daily statistics |

- `php artisan retention:purge --dry-run` only counts. Each run that erased something writes one `retention.purged` audit entry with counts.
- Erasing cannot be undone. Backups made earlier still hold the data until they are deleted.
- What stays: event type, date, town, guest count, budget and status (for statistics), proposal quantities and amounts, and the name of a deleted business (for payment, audit and customers' own records).
- A row that cannot be erased is logged and tried again the next day; the others go on and the command ends with a failure code.
- Known limit: the event date a customer types has no upper limit, so a typing error such as the year 2206 keeps that inquiry or request until someone erases it.
- An open or in-review report on a message, photo or business postpones the erasure until it is decided.

**Still without a period (OD-11, owner and lawyer):** content reports (including a guest reporter's email), audit logs (they also name the email address of an invited team member), payment records (BIR rules), moderation decisions, and team invites of businesses that still exist.
