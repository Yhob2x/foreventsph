# Plan comparison: design

_Status: approved by the owner 2026-12-25._

**Intent.** Suppliers see at a glance how Free, Pro and Premium differ, what each purchase gives, and which plan they are on. Supplier side only: customers never see a plan, because a public "Premium" badge could read as a quality rating next to Verified (BR-235).

**What is built**

1. Plan page: distinct cards (Free plain, Pro teal outline, Premium charcoal), then a comparison table with the supplier's own plan marked. On phones each card lists its own included and not included rows instead of the table. With only one plan on the page there is no table.
2. "Your {plan} plan includes" under the current plan, and a plan label next to the business name in the supplier's pages.
3. The list also names what the server already enforces but the page left out: top work and inquiries per package (analytics `standard` and up), the CSV download (`advanced`), matched leads.
4. A featured place is a separate purchase (BR-252, BR-256): the plan only makes it possible, so the row says "paid separately".

**Rules.** Values come from the plan settings (BR-220). No price, limit or ranking change, no "Most popular" tag, no migration.

**Approaches.** (a) Cards and table, picked: the table compares, the cards sell. (b) Cards only: shorter, but differences stay hard to compare. (c) Table only: does not fit a phone.
