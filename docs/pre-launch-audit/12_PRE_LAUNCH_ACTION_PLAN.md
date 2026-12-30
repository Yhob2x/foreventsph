# 12. Pre-launch action plan

> **Update, 30 December 2026 (WP-9.33):** the remaining findings that code can fix were handled. See [document 15](15_REMEDIATION_REPORT_2.md) for each one, and for what was left and why.

> **Update, 30 December 2026 (WP-9.32):** items 3, 4 and 5 of stage 1 are done. The H-03 part of item 2 is written and waits for the lawyer. The original finding stays below as it was written. See [document 14](14_REMEDIATION_REPORT.md).

Nothing here has been implemented. Each code change waits for the owner's approval. "Small" means up to about a day of work for one developer, "Medium" several days. These are rough estimates.

## Stage 1. Before a controlled beta

| Order | Action | Finding | Who | Size |
|---|---|---|---|---|
| 1 | Choose hosting and domain; order them | H-04 | Owner | Decision |
| 2 | Send the legal texts to a lawyer with the lists in H-02, H-03 and M-08; name the privacy contact | H-01, H-02, H-03, M-08 | Owner, lawyer | Outside review |
| 3 | Change the inquiry limit | H-06 | Owner approves BR-112, developer | Small |
| 4 | Stop duplicate inquiries and event requests | M-01 | Developer | Small to medium |
| 5 | Make "Ask for offers" wait for its lists | L-26 | Developer | Small |
| 6 | Set up staging: HTTPS, MySQL, queue, scheduler, backups, monitoring | H-04 | Developer | Medium |
| 7 | Choose the mail provider and test each email | H-05 | Owner, developer | Small |
| 8 | Email suppliers about decisions that stop them; daily summary for admins | M-10, M-11 | Developer | Small |
| 9 | Publish the approved texts | H-01, H-03 | Developer | Small |
| 10 | Run the checks in document 13 on the server | All | Developer, owner | Small |

Items 1 and 2 have the longest wait and depend on other people. Start them first. Items 3 to 5 can be done meanwhile.

## Stage 2. Controlled beta

Suggested size: 10 to 20 invited suppliers in Kabankalan and a few towns nearby, Free plan only, four to six weeks. Search engines stay blocked at first.

Watch each week:

- inquiries sent, and how many got an answer within a day;
- refused inquiries (429), to see whether the new limit fits;
- suppliers who started a profile but did not publish it;
- mail that failed;
- what suppliers and customers say in five short interviews.

## Stage 3. Before Pro is sold

| Action | Finding | Size |
|---|---|---|
| Publish terms for plans, payment, cancellation and refunds | H-02 | Small |
| Admin must enter the payment reference; warn when it was used before | M-04 | Small |
| Delete receipts of withdrawn payments; limit submissions a day | M-02 | Small |
| Remind before a paid plan ends | M-09 | Small |
| Set and apply a period for keeping receipts | M-03 | Small |
| Clearer Withdraw text | L-05 | Small |
| Figures for Pro, trials and churn | L-07 | Medium |

Sell Pro only when suppliers already receive inquiries on Free.

## Stage 4. Before a public launch

| Action | Finding | Size |
|---|---|---|
| Keep the server's titles | M-07 | Small |
| Main text in the first HTML | M-06 | Medium |
| Faster first photo on phones | M-14 | Medium |
| Hide a single package, service, logo or cover | M-12 | Medium |
| Fairer first place in the work feed | M-13 | Small |
| Photo route limit, only if Google Drive is used | M-05 | Small |
| Private photos for paused businesses | L-01 | Medium |
| Load test on staging | Document 09 | Medium |
| MySQL job in continuous integration | Document 08 | Small |
| Second factor for every admin | E-05 | Small |

## Stage 5. When there is time

L-02 to L-04, L-06, L-08 to L-19, L-20 to L-25, and enhancements E-01 to E-04 and E-06.

## Decisions needed from the owner

1. Hosting, domain and mail provider.
2. Lawyer and privacy contact.
3. A new inquiry limit. Proposal: per account when signed in; 30 an hour per address for guests; three a day per contact and supplier stays.
4. Whether to keep Pro off sale during the beta. Recommended: yes.
5. Whether public pages may carry their main text in the HTML, which adjusts ADR-0007.
