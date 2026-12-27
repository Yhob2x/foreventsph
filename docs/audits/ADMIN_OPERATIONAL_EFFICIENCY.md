# Admin operational efficiency

2026-12-27, WP-9.20.

## Risk levels

| Level | Examples | Who decides |
|---|---|---|
| None | Edits, photos, prices, pausing, dates | The supplier, at once |
| Low | A complete first profile with no warning | The system when the switch is on, otherwise an admin |
| Medium | Looks like another business; refused before; changed name or Page; unusual ranking jump | An admin, with the reason shown |
| High | Verified badge, payment, refund, report, suspension | Always an admin |

There is no risk score. With a few clear reasons, a list of reasons is easier to check and to explain to a supplier than a number.

## The day of an admin

1. **Needs attention** on the overview: refunds asked, ranking jumps, delayed work, stopped scheduler, failed tasks and jobs. Empty when all is well.
2. **Waiting for you:** the queues with something in them.
3. Everything else is optional.

## Safeguards

- Publishing is refused when the name or Facebook Page changed after the page was opened.
- Unpublish, reject, suspend and reinstate need a reason, which the supplier reads and can ask to review.
- A supplier cannot undo an admin's decision with pause and resume.
- Only `settings.manage` (super admin) turns automatic publishing on or runs failed jobs again. Both are in the audit log.
- Automatic publications are counted on the Publication review page, so a sample can be checked.

## Not measured

There is no live traffic, so minutes saved are not claimed. After launch compare: profiles waiting per week, the share published by the system, and the share of those an admin later took offline. If more than about 1 in 20 is taken offline, turn the switch off.
