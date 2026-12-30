# WP-4.10: pay with the GCash QR code (approved by the owner 2026-12-30)

**Why:** suppliers can pay now, without a payment gateway, in the way they already pay people.

**What**
- Pro costs ₱299 a month or ₱2,990 a year (10 months). Waiting payments and running plans keep their price (BR-233).
- The pay window has two steps: scan or save the QR picture and send the exact amount; then attach the receipt and press "Send for approval". The reference number is optional. A featured week uses the same step.
- An admin opens the receipt in Payments, then confirms or rejects as before. The plan starts only then.
- A super admin uploads, replaces or removes the QR picture on Plans. It is stored as a private file, never in the repository.
- Receipts are private files: only admins with `payments.manage` and the business owner open them.

**Approaches**
1. *Extend the manual payment that exists (chosen).* Smallest change; the queue, refunds and history keep working.
2. A separate receipt table and approval queue: a second queue for the same decision.
3. A payment gateway (WP-4.3): needs an account, fees and its own approval.

**Not included:** automatic checking of receipts, a crossed-out price or a promo end date, a second QR code.

**Limits**
- The payment instructions stay the on/off switch: without them nobody can pay, also when a QR picture is set.
- Without a reference number, the "same reference" warning cannot work. The admin compares the receipt with the GCash history.
- How long receipts are kept follows payment records: TBD (legal review).
