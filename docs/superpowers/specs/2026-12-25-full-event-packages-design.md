# Full event packages (WP-8.2) — design

Approved by the owner on 2026-12-25 ("yes build that, and make the system not complicated and overlap with each others").

## Why

Some people sell a whole event: they are in charge of all suppliers and every detail, and the customer hires only them. They need to be found here, hired here, and able to run the event here.

## One rule: nothing twice

| Need | What does it | New |
|---|---|---|
| The offer | A normal **package** of a business | Two fields: the event it covers, and an album |
| Photos and the team | The **album** of that event, with its credited suppliers | Nothing. Suppliers already accept being credited |
| Asking | The normal **inquiry** about that package | Nothing |
| Running the event | A normal **event plan** owned by the customer | The organizer becomes its administrator |
| My clients | The **My plans** page | One switch: Client events |
| Finding offers | — | One page: **Full packages** |

No new kind of business, account, package, message, plan or team request.

## Three ways to an event, each with one job

1. **Plan it yourself**: Event planner.
2. **Hire one organizer**: Full packages.
3. **Ask several suppliers**: event request (later also open jobs, WP-8.1).

The Event planner page shows these three side by side. Discover Event Plans stays a page of ideas to copy; nothing there is for sale.

## Rules

- Any business may mark a package as covering a whole event; caterers and venues sell these too. It must choose one of its albums.
- The Full packages page lists a package only while the business is public and **verified**, the package is active, and the album is visible with at least one public photo.
- Order: newest first, at most two packages of a business before everybody else's. Paid plans do not count.
- The price is the organizer's one price. Prices of the suppliers in it are never shown.
- Suppliers shown are the accepted credits of the album, under the words "Suppliers who made this event". They are told when the album is used in a full package, and can leave the credit.
- Only the customer starts the plan, from their inquiry, after reading that the organizer will see and change everything in it. An inquiry sent from a plan uses that plan. A second click opens the same plan.
- The customer owns the plan and can remove the organizer at any time. A plan has one organizer.
- A new plan has the event details of the inquiry, a checklist without "find a supplier" tasks, one task for each thing the package includes, one budget line with the package price, the organizer as selected and the credited suppliers as suggested, and photos of the album.
- foreventsPh still takes no money and confirms no booking.

## Trying a package against your own plan

Owner, 2026-12-25: customers should be able to experiment with their plan and compare it with an organizer's full package.

- It is in the plan, under Budget: **Compare with full packages**. It lists packages for the plan's event type, town and number of guests, and can look wider.
- The customer picks a package and ticks which of their own costs it covers. What is left out is added to the package price. The page says how much more or less the package costs.
- For each cost it uses the actual cost, else the quote, else the planned amount. A price "on request" gives no total; a starting price says that it can go up.
- Nothing is saved or sent. From there the customer can open the package or message the organizer from the plan.
- A plan that has an organizer does not show it.

## My calls (correct me if wrong)

- The owner account of the business joins the plan. It can invite its own staff as editors.
- The credited suppliers are the ones of the event in the photos. The page tells customers to ask who will do theirs. A separate "team of the package" would mean asking the same suppliers twice.

## Approaches considered

- **Extend package, album, inquiry and plan** (picked): smallest, and one place for each thing.
- A separate "event package" with its own team and page editor: more freedom, but a second kind of package next to the first.
- Selling through public event plans: they leave out the publisher's own business on purpose (BR-352), so that a plan is no hidden advertisement.

## Build steps

1. Package fields, public output, supplier form. 2. Full packages API and page. 3. Start the event from an inquiry. 4. Client events, three ways, menu links. 5. Docs, browser test, full checks.
