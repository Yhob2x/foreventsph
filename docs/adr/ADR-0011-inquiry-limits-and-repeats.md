# ADR-0011 — Inquiry limits per account, and one saved inquiry per repeat

| | |
|---|---|
| Status | **Accepted** (owner, 2026-12-30) |
| Supersedes | The BR-112 numbers approved on 2026-12-23: 5 an hour per IP address for everybody |
| Rules | BR-112 (changed), BR-120 (new) |
| Evidence | `docs/pre-launch-audit/04_CUSTOMER_JOURNEY_AUDIT.md`, H-06 and M-01 |

## Context

Mobile networks in the Philippines put many customers behind one address. With 5 inquiries an hour per address, the sixth person was refused on a first message, signed in or not. The pre-launch audit reproduced this. It also showed that the same inquiry sent twice was saved twice: the browser stops waiting after 15 seconds, so a customer on a slow connection sees an error and sends again.

## Decision

1. **A signed-in customer may save 5 inquiries an hour, counted per account.** The address does not matter.
2. **Guests may save 30 an hour per address, together.** Whoever is not signed in as a customer counts as a guest.
3. **Abuse protection for guests:** one email address or mobile number may be used for 5 inquiries an hour over all suppliers. The limit of 3 a day per contact and supplier stays, for everybody.
4. **The limits are counted in the database only,** inside the transaction that saves. The route limiter `inquiries` no longer knows them. It is a brake on bursts: 20 tries a minute per account, 60 per address, refused forms included.
5. **A refusal says when the next inquiry is possible.** A guest at the address limit is also told that signing in helps.
6. **A repeat is answered with the first inquiry** (`200` in place of `201`), without a second row, notice or statistic. A repeat has the same sender, supplier, contact details and content, within 24 hours, while the supplier has not closed it. It is recognised before the limits are checked.
7. **Event requests follow point 6** while the first request is live. Their limit of 5 a day per account is unchanged and also moved out of the route limiter.

Points 1 and 2 are the owner's numbers. The numbers in points 3 (5 an hour) and 4, and the 24 hours in point 6, were chosen during the work.

Rejected: a random key from the browser with a unique index, as payments have. It needs a migration and does not catch a customer who closes the form and fills it in again. Comparing the content needs neither, and a corrected inquiry is never mistaken for the first one.

## Consequences

- No migration, and no new data is stored.
- A customer who truly wants to send the very same text again within a day changes nothing by doing so.
- Someone who types another person's number as a guest can use up that number for an hour. Signing in avoids it.
- Guests writing to different suppliers at the same instant from one address can pass the address limit by a few. The per-contact and burst limits still hold.
- `inquiry_rate_limit_*` in `platform_settings` are still not read by the app. (Since WP-9.33 they are no longer seeded.)

## Rollback

Revert the commit. No data changes.
