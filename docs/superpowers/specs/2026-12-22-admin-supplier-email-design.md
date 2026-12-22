# Admin email to suppliers — short design (WP-2.7a)

Date: 2026-12-22 · Status: approved by owner 2026-12-22

## Intent

The admin needs a way to reach suppliers by email (one supplier or a group) for operational
notices: chasing incomplete profiles, announcing that verification is open, policy changes.
It is the first slice of roadmap WP-2.7 (Notifications), taken ahead of WP-2.6 by owner request.

## Goals

- Admin page **Message suppliers** (`/admin/messages`): pick recipients, write subject + plain-text
  message, confirm "This will email N suppliers", send.
- Recipients: one supplier (search by name), or a group:
  - all suppliers
  - verification pending (`verification_status` in `pending`, `needs_info`)
  - verified (`verification_status = verified`)
  - profile not submitted (`status = draft`)
- One email per recipient (no shared To/CC), queued on the existing database queue.
- Recipient address = the supplier's member users' Google-verified `users.email` (active users only,
  soft-deleted suppliers excluded). Duplicates collapsed.
- Every send recorded in the audit log: actor, subject, group/supplier, recipient count.

## Non-goals

- No real delivery provider: `MAIL_MAILER=log` stays (owner decision 2026-12-22; OD-16 still open).
- No in-app notification bell, no browser/mobile push.
- No HTML editor, attachments, templates, scheduling or send history page beyond the audit log.
- No customer messaging.

## Anti-goals

- Promotional/marketing mail. Service notices only until suppliers have an opt-in (Data Privacy Act).
- Exposing one supplier's address to another.

## Constraints

- Brand spelling **foreventsPh** in the email.
- Authorization in Laravel: reuse the `suppliers.moderate` gate; web page behind the existing
  `role.page:admin|super_admin` middleware.
- Validation in a Form Request; subject ≤ 150 chars, body ≤ 5000 chars.

## Approaches

1. **Laravel Notification (`mail` channel) queued per user** — picked. Reuses Laravel's queue,
   mail and Markdown mail layout; adding a `database` channel later gives WP-2.7's in-app
   notifications for free.
2. Mailable with BCC list — rejected: one failure blocks all, and BCC lists hit provider limits.
3. Store a `messages` table + send history — rejected for now: the audit log already records
   who sent what; build a table only when a page needs to read it (CLAUDE.md rule 8).

## Left to the builder

Exact endpoint shape (preview count + send), page layout per UI_UX_GUIDELINES, test split.
