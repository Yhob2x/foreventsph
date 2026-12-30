# Self-service implementation roadmap

**Steps 1 and 2 are built in WP-9.34 and step 3 in WP-9.35 (31 December 2026). Steps 4 and 5 are not done, and each needs the owner's approval.** No step needs a new package or another architecture.

## Step 1. Correct and complete the texts (built)

| Finding | Change | Size |
|---|---|---|
| SS-01 | Correct the sentence about emails on three pages | Small |
| SS-04 | Say how long the checks take | Small, needs two numbers |
| SS-07 | Where the reply arrives, and what to do without one | Small |
| SS-08 | Errors at their field in the inquiry form | Small |
| SS-12, SS-13, SS-15 | Clearer words, the town hint, the empty packages window | Small |

**Database change:** none. **Risk:** low.

## Step 2. Help center (built)

| Finding | Change | Size |
|---|---|---|
| SS-02 | `/help` with search, 11 groups, about 40 answers | Medium |
| SS-03 | Nine links from pages to their answer | Small |
| SS-14 | The answer for people without Google | Small |

**Database change:** none. **Risk:** wrong answers. Every answer is compared with the code, and the owner reads them once.

## Step 3. Bring people back (built)

| Finding | Change | Size |
|---|---|---|
| SS-05 | Email the two reminders | Small |
| SS-09 | One reminder for an inquiry without an answer | Small; one new column to remember it |
| SS-06 | Email the first unread reply | Small to medium |
| SS-11 | Preview of the whole profile | Medium |

**Database change:** one column. **Risk:** more emails through one Gmail account. Count them during the beta.

## Step 4. Watch real people

Three customers and two suppliers, each with their own phone, 20 minutes, without help:

- Customer: "Find a photographer for a debut in June and ask for the price."
- Supplier: "Put your business online and add one package."

Write down each question they ask. Every question is a missing text or a missing answer. This is the only real proof of the acceptance checklist.

## Step 5. Fewer profiles by hand

Turn on automatic publishing (SS-10) after 10 to 20 profiles checked by hand. It is a switch, not a development task.

## Decisions for the owner

1. Can you keep the times that the pages now state: one working day for a profile, three for a verification?
2. May the two supplier reminders be emailed? Recommended.
3. May the first unread reply be emailed to the customer? Recommended once a proper mail service is in use.
4. Is one reminder after two days right for an unanswered inquiry? Recommended.
5. When is automatic publishing turned on? Proposal: after the first 20 profiles.

## Order

Step 4 should happen before the beta grows, and may change the rest.
