# Marketplace fairness audit

2026-12-27, WP-9.20. Continues `docs/audit/2026-12-24-system-integrity-fairness-audit.md`.

| Rule | How it can be measured | State |
|---|---|---|
| A plan never changes organic order | Same data with and without Pro gives the same order | Holds; existing tests |
| Paid places are labeled and separate | At most 3, own row, own label; their visits are left out of rankings | Holds. They now follow the search filters, and the text also fits places given free |
| Equal suppliers share first places | Over N days, each of N equal suppliers is first once | **Fixed.** Tested in `SelfServiceApiTest` |
| Leads take turns | Fewest leads in 7 days first (BR-155); one place per owner (BR-160) | Holds |
| One supplier does not fill the feed | Suppliers take turns in the Work feed (`takeTurns`) | Holds; not changed |
| Prices are compared fairly | Per-person prices are not sorted against prices per event | **Fixed** (BR-084) |
| New suppliers are seen | Home row, newest first, no counts, nothing paid | **Added** |
| Numbers are real | Counts per person and day; own team, spam and paid visits left out | Holds. Appreciation jumps are marked; **profile views have no such check** |

## Open points

1. **Spam marks improve the response rate** (BR-275). Owner decision.
2. **Unverified newcomers** stand behind verified suppliers of equal completeness (BR-091). Owner decision. Measure after launch: how many days until the first inquiry, for verified and unverified new suppliers.
3. **Profile views** count per visitor and day, so a person with many connections could raise "Most viewed". The effect is small now; add the check that appreciations have when views reach a public list with real traffic.
4. No exposure report for new suppliers exists yet. With no real traffic it would be empty.
