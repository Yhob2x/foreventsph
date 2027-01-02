# Improvement backlog

Open items only, in order of work. Finished items are in [IMPLEMENTATION_LOG.md](IMPLEMENTATION_LOG.md). The finding behind each ID is in the report of its area.

## Blocks the launch (owner)

| Item | Decision |
|---|---|
| Server, domain, mail service | OD-09, OD-01, OD-16 |
| Lawyer approves Terms, Privacy Notice and consent texts | OD-11 |
| A watcher that reports downtime, errors and a failed backup | OD-12 |
| Live test of Google sign-in, mail, Messenger and Google Drive | After the three above |
| Terms of paid plans, how long receipts are kept, tax answers. Only for selling Pro | H-02, M-03, BR-234 |

## Decisions that change how the product works (owner)

| ID | Question | Advice |
|---|---|---|
| UX-17 | Should "reinstate" also publish the business again? | Yes, as a second button |
| FN-06 | Should a reply in Messages mark the inquiry as responded? | Yes: suppliers look slower than they are |
| SE-05 | Second factor for every admin? | Yes, before launch |
| PE-01 | Server rendering for a faster first visit and better search results (ADR-0007) | Measure the real site first |

## Code, after launch is possible

| ID | P | Work |
|---|---|---|
| TE-02 | P3 | Protect each row in the reminder, expiry and photo-limit jobs |
| FN-04 | P3 | Remember who blocked a date, so turning "events per day" off and on frees full dates |
| SE-04 | P3 | Check a used payment reference inside the lock |
| UX-16 | P3 | Small faults of the supplier forms |
| UX-10 | P3 | One round of errors in the message form |
| FN-05 | P3 | Count searches that have only a date |
| UI-08, UI-09 | P3 | Filter panel next to the date search; empty states of the account pages |
| PE-03 | P3 | Store counts, when traffic grows |
| TE-06 | P4 | Remove `fetchHealth` |
