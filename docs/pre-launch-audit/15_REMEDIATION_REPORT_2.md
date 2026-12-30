# 15. Second remediation report

**Work package:** WP-9.33, 30 December 2026. **Based on:** commit `7e4419d` plus uncommitted changes. **Authorized by:** the owner's request of the same day to fix the remaining findings.

Nothing was deployed or published. Pro and online payment were not switched on. The stored consent texts were not touched. **There is a migration:** back up the database, then run `php artisan migrate` and `npm run build`.

## Fixed

| Finding | What it does now |
|---|---|
| M-02 receipts and repeated payments | Withdrawing a payment deletes its receipt. A business can send 10 payments in 24 hours. Deleting a business withdraws its open payments |
| M-04 receipt without a reference | The admin types the reference from the receipt before confirming. A reference used before stops the confirmation until both receipts were compared |
| M-05 photos on Google Drive | A local copy is used first, and one address may ask for 1,200 photos a minute |
| M-07 weaker titles | The title and the "do not index" mark of the server stay after the page has loaded |
| M-08 privacy notice | The draft names accounts, messages, help chats, guest lists, documents, Google Drive and the email provider. A lawyer must still approve it |
| M-09 plan ends without a warning | Reminders 7 days before and on the last day |
| M-10 decisions not emailed | Refused payments and verifications, requests for evidence, rejected, unpublished and suspended businesses, and plans that end are emailed |
| M-11 admins learn late | A daily summary at 08:30 of what waits |
| M-12 one bad item | An admin can take one package, service, profile picture or cover photo offline, with a reason |
| M-14 slow main photo | Phones load a smaller cover photo, and the browser asks for it earlier |
| L-02 unverified business | The inquiry form says so |
| L-03 no view of inquiries | A page shows where inquiries go and what was marked as spam, without names or messages |
| L-04 hidden supplier list | All suppliers has its own page, with four filters |
| L-05, L-06, L-18, L-19, L-20 | Texts, old prices in documents and a small touch target |
| L-07 missing figures | Sign-ups, the way to a public profile, paying businesses, trials, conversion and churn |
| L-08 suspended user | The admin can unpublish the person's businesses in the same step |
| L-09, L-10, L-11, L-14, L-15, L-16, L-25 | The erasing job continues after a bad row, job locks last an hour, `deploy:check` and the scheduler warning cover more, unused settings are gone, equal names cannot collide, and the PHP version is hidden |
| L-17 package advisory | Updated. `npm audit` finds nothing |
| L-21, L-22, L-23 | Admin header at 320 px, the name of the "End now" buttons, and Manage photos at 320 px |
| Document 08, MySQL in the automatic checks | A job in `.github/workflows/ci.yml` runs the PHP tests on MySQL 8. It runs for the first time at the next push |
| E-06 | The Free card lists what Free includes |

**L-01 is answered with a text, not a block.** The unpublish and pause texts say that a photo whose direct link somebody has can still be opened. Suspension still makes the files private.

## Not changed, and why

| Finding | Why | Who decides |
|---|---|---|
| H-01, H-03 legal texts and privacy contact | A lawyer must approve them | Owner, lawyer |
| H-02 terms for paid plans | Written in the draft on 31 December 2026 (Terms, section 8). The refund rule is a proposal. Pro stays unsold until both approve | Owner, lawyer |
| H-04 hosting, backups, monitoring | No server has been chosen | Owner |
| H-05 mail provider | Needs an account and its keys | Owner |
| M-03 how long receipts are kept | Tax rules set the shortest period | Owner, accountant |
| M-06 pages without text for search engines | Needs server rendering, which ADR-0007 rules out | Owner |
| M-13 first place in the work feed | The present order is the owner's rule BR-100 | Owner |
| E-01 prices on supplier cards | The owner removed them on 20 December 2026 | Owner |
| E-02 yearly check of the Verified badge | A new rule | Owner |
| E-04 "Full packages" in the menu | The owner decided this on 26 December 2026 | Owner |
| E-05 second factor for every admin | The owner chose super admins only | Owner. Recommended before launch |
| E-03 copy of an inquiry for guests | Needs working mail (H-05) | After H-05 |
| L-12, L-13 speed of counts and rankings | No effect at the present size | When traffic grows |
| L-24 dates in migration names | Renaming would break databases that already ran them | Leave |

## Connections to outside services

The code for Google sign-in, email, Google Drive and Messenger is in place and tested with stand-ins. **None of them was tested live.** Each needs an account, a key or a domain that only the owner can give. Document 13 lists the check for each one.

## Test results

All suites ran on a separate copy with throwaway databases.

| Suite | Result |
|---|---|
| PHP on SQLite | 1,539 of 1,539 passed |
| PHP on MySQL 8 | 1,539 of 1,539 passed |
| Frontend (Vitest) | 1,023 of 1,023 passed |
| Type check, lint, Pint, production build | Passed |
| Browser, desktop size | 115 passed, 1 skipped by design |
| Browser, phone size | 116 of 116 passed |

The first PHP and frontend runs failed in seven places. Two were mistakes in the new code and were corrected: an unknown image kind answered with the wrong error, and the admin overview lacked links to the two new pages. A price on supplier cards was removed again, because the owner had decided against it. The other failures were tests that expected the old texts or the old number of settings, and they were updated.

## Launch readiness after this work

**Decision: still CONDITIONALLY READY.** The open conditions are hosting, mail and legal approval. None of them can be met by code.

| Open findings | Before WP-9.32 | After WP-9.32 | Now |
|---|---|---|---|
| Critical | 0 | 0 | 0 |
| High | 6 | 5 | 5 |
| Medium | 14 | 13 | 3 |
| Low | 26 | 25 | 3 |

| Launch | Now |
|---|---|
| Invited beta, Free plan | No-go until hosting, mail and the legal texts are ready |
| Selling Pro | No-go until H-02 and M-03 are also settled |
| Public launch | No-go until the beta is finished |
