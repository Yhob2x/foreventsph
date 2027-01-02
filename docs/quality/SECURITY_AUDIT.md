# Security audit

Scope: routes and who may call them, object access between businesses and between customers, uploads, sessions, limits, secrets, personal data, and everything added since the audit of 30 December 2026 (calendar, event times, forms). Read-only review of the code plus tests. No attack was run against a live service.

**No finding of P0, P1 or P2.** Earlier findings and the risk register stay in `docs/security/`.

| ID | P | Finding | Status |
|---|---|---|---|
| SE-01 | P3 | Private notes on calendar dates of a deleted business were kept after the erasing period | Fixed: erased with the other data. `docs/privacy-and-retention.md` names them |
| SE-02 | P3 | The limits on messages could be passed by writing the same number another way | Fixed, see FN-01 |
| SE-03 | P3 | A guest who types somebody else's email uses up that person's limit for some hours. A limit without this effect needs a confirmed address | Accepted |
| SE-04 | P3 | The check "reference used before" when an admin confirms a payment runs before the record is locked. Two admins at the same second could both pass it. Each payment is still confirmed only once | Fixed in WP-9.57: one confirmation at a time |
| SE-05 | P3 | A second factor is required for super admins only | Accepted: the owner decided on 2 January 2027 to keep it so (E-05) |
| SE-06 | P3 | The check for leaked passwords is off (KI-009) | Owner decision |

## Packages

`composer audit`: no advisory. `npm audit`: 3 low, in development tools only, none in the files sent to visitors.

## Not checked

The real server: firewall, TLS, file rights, headers as sent by Nginx. They can only be checked once a server exists. The files that set them were read, and the GitHub check "Server setup" builds a test server from them.
