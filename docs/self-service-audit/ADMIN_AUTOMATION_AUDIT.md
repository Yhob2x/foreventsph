# Admin automation audit

**Persona:** an operator who wants to handle exceptions, not answer the same questions.

**Result:** most routine work is already automatic. Three tasks remain with a person every time: publishing profiles, checking verification proof and confirming payments. The first can be automated now. The other two should stay with a person.

**Classes:** A automatic. B automatic with human approval. C human decision. D exceptional investigation.

## Work that arrives by itself

| Operation | Class | Starts when | Today | Recommended | If it fails | Record |
|---|---|---|---|---|---|---|
| Publish a new profile | B | Supplier submits | Admin reads every profile | Turn on automatic publishing (SS-10). Exceptions still wait: refused before, verification revoked, looks like another business | Stays in the queue | Audit log, with the reason for holding |
| Verify a business | C | Supplier sends proof | Admin decides | Keep. Say the waiting time (SS-04) | Stays in the queue | Audit log, reason |
| Confirm a payment | C | Supplier sends a receipt | Admin compares with the GCash account | Keep until a payment service exists | Plan continues while it waits | Audit log, payment record |
| Refund | C | Owner or supplier asks | Super admin | Keep | Nothing changes | Reason, same key recorded once |
| Reported photo, profile or message | C | Someone reports | Admin decides | Keep | Stays open | Reason |
| Request for a review | C | Supplier asks once | Admin decides | Keep. A second admin should decide when there is one | Stays open | Reason |
| Shared event plan | C | Person shares a plan | Admin approves | Keep while there are few | Stays private | Audit log |
| Event request without a match | B | Matching finds nobody | Customer is told; admin can match again | Keep | Tried again every hour | Request history |
| Support question | C | Person writes | Admin answers | Fewer with a help center (SS-02) | Stays open | Ticket |
| Unusual ranking activity | D | Hourly check | Admin looks | Keep | Marked for review | Audit log |
| Possible duplicate business | D | Same name, page or phone | Warning at review | Keep. Never merge automatically | Held for an admin | Audit log |
| Suspend a user or business | D | Admin finds abuse | Admin decides | Keep | Nothing changes | Reason, shown to the person |

## Already automatic (class A)

| Operation | When |
|---|---|
| Match event requests, and close old ones | At once, and hourly or daily |
| End old offers | Daily |
| Remind before a plan ends, start and end the extra days, return to Free | Hourly |
| End free trials | Hourly |
| Remind suppliers of an unfinished step | Daily (SS-05) |
| Ask suppliers whether they were hired | Daily |
| Daily summary to admins | 08:30 |
| Resize photos and remove hidden data | At upload |
| Calculate profile completeness, badges, points, rankings | At change, or daily |
| Refuse repeated inquiries and spam | At once |
| Update the sitemap | At request |
| Erase old personal data, proof and deleted accounts | Daily |

**All of this depends on two programs on the server:** the scheduler and the queue worker. When one stops, the admin overview shows a warning. The admins get no email about it, because emails stop too. An alert from outside is needed with the hosting (OD-12).

## Work an admin starts

| Operation | Class | Recommendation |
|---|---|---|
| Categories, event types, towns, search words, plans, prices | C | Keep. Rare, and they change the business |
| Best of foreventsPh, featured picks, guides, social media posts | C | Optional work. Nothing breaks when it is skipped |
| Publish the monthly ranking | B | Already prepared by the app and approved by an admin |
| Message suppliers | C | Keep. The recipients are counted before sending |
| Give, extend or end a plan by hand | C | Keep with a super admin |
| Remove one photo, package, service, logo or cover | C | Keep |

## SS-10. Automatic publishing is off (Medium)

- **Evidence:** the switch is on the Publication review page. Its default is off, and the local database has no other value. The rules are in `SupplierVerificationService::heldForReview()`.
- **Effect:** every supplier waits for one person. At 20 suppliers this is small. At 200 it is the main task.
- **Advice:** check the first 10 to 20 profiles by hand, then turn it on. "Not verified yet" is shown to customers in the inquiry form, so an unverified business does not look checked.
- **Risk:** a false business can be online until somebody reports it. Look at new profiles once a week after turning it on.
- **Before turning it on:** texts that say "We then check your profile" stay true for the machine checks, but should be read again.

## Escalation

1. The app stops what is clearly wrong and tells the person how to correct it.
2. The help center answers repeated questions.
3. A ticket reaches an admin.
4. Money, trust and safety go to the owner (super admin).
