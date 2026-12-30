# 05. Supplier journey audit

> **Update, 30 December 2026 (WP-9.33):** the remaining findings that code can fix were handled. See [document 15](15_REMEDIATION_REPORT_2.md) for each one, and for what was left and why.

**Result:** a supplier can join, build a profile, go live, receive inquiries, answer leads and pay for a plan. The main risk is silence: important decisions appear only inside the site, and the mail provider is not chosen yet.

## Journey

| Step | Result | Note |
|---|---|---|
| Register with Google | UNVERIFIED live | Test sign-in was used |
| Create the business | Pass | |
| Complete the profile | Pass | A percentage and one clear next step are shown |
| Upload photos | Pass | JPEG, PNG, WebP and HEIC up to 50 MB; progress, limits and errors are clear |
| Submit for publication | Pass | Needs a profile picture, cover photo and Facebook link |
| Verification | Pass | One file or link is enough; no government ID |
| Receive and answer inquiries | Pass | |
| Leads, open jobs, proposals, quotations | Pass | |
| Promo Studio | Pass | 22 templates on the Free plan in the test data |
| Dashboard | Pass | |
| Start a trial, pay, renew, withdraw | Pass in tests | No real money was moved |
| End of a plan | Pass, with M-09 | Extra photos are hidden, never deleted |

## Personas

Reasoned walkthroughs, not interviews.

| Persona | Likely outcome | What gets in the way |
|---|---|---|
| Solo photographer on a phone | Goes live in one sitting if they have a Facebook page | The seven tabs scroll sideways on a phone; Dashboard and Plan are off screen at first |
| Caterer who rarely opens websites | At risk | Misses decisions that are shown only in the app (M-10) |

## Findings

### H-05. No production mail provider is chosen

| Field | Detail |
|---|---|
| Severity | High |
| Affected user | Suppliers, customers, admins |
| Page or component | All email: new inquiry, new lead, proposals, payment confirmed, published, support reply, admin password reset (KI-013, OD-16) |
| Evidence | The decision is open in the handoff. Development uses Gmail, which has a daily limit and is a weak sender for a business |
| Reproduction | Not run, because the audit sent no real mail |
| Expected | A sending service with the site's own domain and SPF, DKIM and DMARC records |
| Actual | Undecided |
| Recommended solution | Choose a provider with the domain, then send one of each email to a test inbox and to Gmail and Yahoo addresses |
| Launch impact | Without it a supplier may not know that a customer wrote. Blocks the beta |
| Complexity | Small once the domain exists |

### M-09. A paid plan can end without a warning

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | Paying suppliers |
| Page or component | `SubscriptionService::advance` and `remindTrials` |
| Evidence | Reminders exist for trials only. A paid plan gives its first notice after the period ends, in the app, with seven days of grace |
| Reproduction | Code review and the subscription tests |
| Expected | A notice and email some days before the end |
| Actual | The first message comes after the end |
| Recommended solution | Use the trial reminder for paid plans, seven days and one day before the end, by email too |
| Launch impact | Before Pro is sold |
| Complexity | Small |

### M-10. Decisions that stop a supplier are not emailed

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | Suppliers |
| Page or component | `app/Notifications/InAppNotice.php:20-24` |
| Evidence | Seven notice types are emailed. Payment rejected, verification needs information, verification rejected, business suspended and plan past due are not. This was a deliberate choice because of Gmail limits |
| Reproduction | Reject a verification and check outgoing mail |
| Expected | A supplier who must act gets an email |
| Actual | They must open the site to find out |
| Recommended solution | Add these five types once H-05 is solved |
| Launch impact | During a small beta an admin can message suppliers by hand |
| Complexity | Small |

### M-13. The first place in the work feed can be kept by uploading often

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | Suppliers who upload less often |
| Page or component | `PortfolioFeedController.php:189-219` |
| Evidence | The feed gives every supplier one turn before anyone gets a second, which is fair. Within a round, the supplier with the newest photo is first, so one upload a day keeps the first place. A business without photos never appears in this feed |
| Reproduction | Code review |
| Expected | Suppliers with equal claims share the first place |
| Actual | The most frequent uploader keeps it |
| Recommended solution | Within a round, rotate daily among suppliers who uploaded in the last 30 days, as supplier search already does |
| Launch impact | Small with 20 suppliers; watch it |
| Complexity | Small |

### Low

| ID | Finding | Evidence | Recommended solution | Complexity |
|---|---|---|---|---|
| L-23 | At 320 px the Manage photos page is 14 px wider than the screen, so it moves sideways | Automated width check; no overflow from 375 px up | Let the tab row shrink inside the page | Small |
| E-06 | The Free card on the plan page shows no benefits, so on a computer it looks empty | Screenshot at 1366 px | List three or four Free limits on the card | Small |
