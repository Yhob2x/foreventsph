# 11. Business and trust audit

> **Update, 30 December 2026 (WP-9.33):** the remaining findings that code can fix were handled. See [document 15](15_REMEDIATION_REPORT_2.md) for each one, and for what was left and why.

**Result:** the rules are fair and honestly presented. The legal pages are the weak point: they are drafts, and they contradict parts of the product.

## Trust questions

| Question | Answer |
|---|---|
| Is "Verified" explained honestly? | Yes. "We checked proof that this business really provides event services. This is not a guarantee of service quality." |
| Can a supplier buy a better place in results? | No. Pro is not part of the ordering, and tests cover this |
| Is paid promotion labelled? | Yes, in its own row with at most three businesses, and only when at least eight exist |
| Are there invented reviews, ratings or statistics? | None found |
| Does the customer know an inquiry is not a booking? | Yes, in the form and in the terms |
| Does the customer know Messenger still needs a tap on Send? | Yes |
| Is government ID collected? | No, and the text says so |

## Ordering of search results

The order is: fit with the guest's request, word match, profile completeness (80% or more counts as equal), verification, response rate (unknown counts as 0.5), activity in the last 30 days, then a daily rotation. New suppliers are not pushed to the bottom, and equal suppliers take turns.

## Free and Pro

| | Free | Pro |
|---|---|---|
| Price | ₱0 | ₱299 a month, or ₱2,990 a year |
| Portfolio photos | 12 | 60 |
| Catalogue photos | 10 | 60 |
| Service areas | 3 | Unlimited |
| Team members | 1 | 5 |
| Analytics | 30 days | 30, 90 or 365 days, with CSV |
| Leads | Yes | Yes, the same |
| Featured weeks at ₱99 | No | Yes |
| Premium templates, saved replies, branded quotations | No | Yes |

There is one 14-day trial, a 7-day grace period, and a downgrade hides what is over the limit without deleting it. These are good terms.

**Is ₱299 worth it?** The price is low enough for a small supplier, and Promo Studio, saved replies and quotations save real time. The weak point is proof: a supplier with few inquiries cannot see a return. Keep Pro off sale until suppliers get inquiries on Free, and then sell it with the supplier's own figures. This is a judgement; there is no sales data to confirm it.

## Findings

### H-01. Terms, privacy notice and consent texts are drafts, and there is no privacy contact

| Field | Detail |
|---|---|
| Severity | High |
| Affected user | Everyone |
| Page or component | `/terms`, `/privacy`, `/contact`; `resources/js/pages/legal.tsx:14-19`; consent texts at `draft-v1` |
| Evidence | The pages say "Draft, pending legal review" and that the privacy contact will be published before launch |
| Reproduction | Open `/privacy` |
| Expected | Reviewed text, a date, and a named contact for data requests |
| Actual | Draft text, retention headed "(proposed)", and nobody to write to |
| Recommended solution | Have a Philippine lawyer review the texts, name the privacy contact, and publish new consent versions |
| Launch impact | Blocks collecting real customer data. Whether a small invited test may start earlier is a question for the lawyer |
| Complexity | Small in code; needs outside review |

### H-02. The terms and About page say foreventsPh takes no payments, but it sells plans

| Field | Detail |
|---|---|
| Severity | High once Pro or featured weeks are on sale |
| Affected user | Suppliers who pay |
| Page or component | `legal.tsx:39`, `about.tsx:30`, plan page |
| Evidence | "foreventsPh does not take bookings or payments." The privacy notice mentions receipts for a plan or featured week. No page states price, period, trial, renewal, grace period, cancellation or refunds as terms |
| Reproduction | Read Terms section 1, then open the supplier plan page |
| Expected | Clear paid-plan terms that match the product |
| Actual | A contradiction, and no refund rule to point to in a dispute |
| Recommended solution | Say "does not take payments for bookings between customers and suppliers". Add a "Plans and payments" section covering price, manual confirmation, trial, grace period, cancellation and refunds. Ask the accountant about receipts and tax |
| Launch impact | Blocks selling Pro. Does not block a free beta if the plan stays private |
| Complexity | Small |

### H-03. The privacy notice understates who receives event details

> **Update, 30 December 2026 (WP-9.32):** corrected in the draft. A lawyer must still approve it (H-01). The original finding stays below as it was written. See [document 14](14_REMEDIATION_REPORT.md).

| Field | Detail |
|---|---|
| Severity | High |
| Affected user | Customers who use "Ask for offers" |
| Page or component | `legal.tsx`, Privacy sections 2 and 4 |
| Evidence | "They are shared only with the supplier the customer sends an inquiry to." Event requests go to as many as five matching suppliers per service and can be listed as open jobs. Event requests are also missing from "What we collect" |
| Reproduction | Compare Privacy section 4 with `/account/event-requests/new`, which says details are shared with matching suppliers |
| Expected | The notice describes every kind of sharing |
| Actual | The form is right and the notice is wrong |
| Recommended solution | Describe event requests separately: event details go to matching suppliers without name, phone or email; contact details go only to the supplier whose offer is accepted |
| Launch impact | Fix together with H-01 |
| Complexity | Small |

### M-03. Payment receipts are kept with no end date

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | Suppliers |
| Page or component | `PurgeOldPersonalData`; Privacy section 6 |
| Evidence | The notice says receipts stay after a business is deleted and gives no period. No job removes them |
| Reproduction | Read Privacy section 6; search the purge command for receipts |
| Expected | A stated period based on tax rules, then deletion |
| Actual | Kept forever |
| Recommended solution | Ask the accountant for the period, state it, and add it to the purge job |
| Launch impact | Before Pro is sold |
| Complexity | Small |

### M-04. A receipt without a reference number gives no duplicate warning

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | Admin; money risk to the platform |
| Page or component | `app/Http/Controllers/Api/Admin/PaymentController.php:63-75` |
| Evidence | The warning compares reference numbers and skips empty ones. The reference is optional for the supplier |
| Reproduction | Submit two payments with the same receipt and no reference |
| Expected | The admin is warned, or must enter the number |
| Actual | No warning, so one GCash payment could be confirmed twice |
| Recommended solution | Require the admin to type the reference from the receipt when confirming, and warn if it was used before |
| Launch impact | Before Pro is sold |
| Complexity | Small |

### M-08. The privacy notice leaves out several uses of data

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | Customers, suppliers, guests on a guest list |
| Page or component | Privacy notice; Manage photos text (`supplier/portfolio.tsx:166`) |
| Evidence | Not mentioned: Google Drive storage (ADR-0010 requires this before launch), the email provider, customer Google sign-in, help chats and attachments, quotations, and guest lists. The text says original photos are kept private, but they are deleted after processing. The "disputed" exception and the 30-day limit for addresses in logs are not enforced in code |
| Reproduction | Compare the notice with the tables and jobs in document 02 |
| Expected | The notice matches the system |
| Actual | Omissions and two promises the code does not carry out |
| Recommended solution | Give the lawyer this list together with H-01 and H-03 |
| Launch impact | Fix with H-01 |
| Complexity | Small |

### Low

| ID | Finding | Evidence | Recommended solution | Complexity |
|---|---|---|---|---|
| L-05 | "If you already sent the money, keep it." can be read as "keep the money" | `plan.tsx:198` | "If you already sent the money, do not withdraw this payment." | Small |
| L-06 | Old prices remain in two internal documents | `.agents/product-marketing.md`, `docs/DATABASE_DESIGN.md:1634` | Correct them | Small |
| L-18 | "We check your profile before customers can see it" becomes false if an admin turns on automatic publishing | `about.tsx:18`; the switch on Publication review | Change the text, or warn at the switch | Small |
| L-19 | "We do not … show ads" sits beside paid featured places | `legal.tsx`, Privacy section 4 | "We do not show outside ads. Featured places are paid and labelled." | Small |

### Enhancements

- E-02: a Verified badge never expires. Consider a yearly check.
- Launching without reviews (OD-14) is acceptable, but customers have fewer signals. Verified, response rate and complete portfolios have to carry the trust.
