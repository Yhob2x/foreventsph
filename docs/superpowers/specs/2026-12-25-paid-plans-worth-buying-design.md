# Paid plans worth buying: design (WP-4.7 to WP-4.9)

_Status: waiting for the owner's approval. The owner chose approach A on 2026-12-25. Items marked "my call" were not discussed; the owner can change them._

**Intent.** Suppliers should want to pay because foreventsPh saves them work or brings them customers, not because something was taken away from them. Today the paid plans mostly sell more photos, and Premium sells permission to pay again for a featured place.

**Goals**
- Pro saves work. Premium adds visibility.
- Suppliers can try Pro before they pay, and nobody loses money when they change plans.
- A featured place has a fixed public price, a real audience and an honest label.

**Must not happen**
- Free loses a core function. Inquiries, leads, messages, verification and rankings stay free (BR-235). One extra does get narrower: premium templates by ranking, see below.
- Money changes the normal order of results, rankings, matching or verification (BR-092, BR-251).
- A supplier pays for something that cannot be delivered.

## Approaches

| | What they pay for | Trade-off |
|---|---|---|
| **A. Pro saves work, Premium adds visibility (picked)** | New work tools in Pro, a featured week a month in Premium | Needs building |
| B. One paid plan at ₱299, featured weeks apart | Everything at once | Simplest, but small suppliers pay for things they do not need |
| C. Today's plans | Photos, statistics, templates | No building, weak reason to pay |

Pay per lead and commission were dropped: BR-200 bars paid leads until lead quality is proven, and deals close in Messenger, where the platform cannot see them.

## The plans

| | Free | Pro | Premium |
|---|---|---|---|
| Per month / per year | ₱0 | ₱199 / ₱1,990 | ₱399 / ₱3,990 |
| Inquiries, leads, messages, verification, rankings | Yes | Yes | Yes |
| Portfolio photos / catalog photos | 12 / 10 | 30 / 30 | 60 / 60 |
| Dashboard history | 30 days | 90 days | 1 year, with CSV |
| Top work and inquiries per package | No | Yes | Yes |
| All promo templates | No | Yes | Yes |
| **Saved replies** (new) | No | Yes | Yes |
| **Branded quotations** (new) | Preview only | Yes | Yes |
| **Featured week** (new) | No | ₱199 a week | 1 a month included, more at ₱199 |

- Prices and limits stay in the database and are edited by a super admin (BR-220). So are the week price and the smallest list size below.
- The price shown is the final price. No tax is added on top (BR-234). An accountant confirms the tax treatment before payments open.
- "Service areas" leaves the comparison table: one province already covers all its towns. The limit itself stays as it is.
- Premium templates by ranking: only for a business in the top 3 of a list with at least 20 eligible businesses. Today the top 10 of a list of 5 is enough, so nearly everyone would get them free. Saved designs are kept. This narrows the owner's decision of 2026-12-24 and is part of WP-4.7.

## WP-4.7 Fair billing (first)

**Changing plans** (settles BR-233)
1. **Upgrade** (to a plan with a higher monthly price): starts when the payment is confirmed. The unused part of what was paid becomes extra days on the new plan.
   - Every period has a money value: what was paid for it, minus refunds, plus money carried over from an earlier plan. Unused money = that value × days left ÷ days in the period. So carried money is never lost at a second change and never counted twice. A plan changed by an admin keeps its value.
   - Extra days = unused money ÷ the new plan's price per day for the chosen period, rounded up.
   - Example: annual Pro (₱1,990), 335 of 365 days left = ₱1,826. Monthly Premium in a 30-day month costs ₱13.30 a day, so 138 extra days.
   - Checkout shows "about 138 extra days". The exact number is set on confirmation. While the payment waits, the old plan runs on.
2. **Downgrade** (to a cheaper paid plan): the payment is checked now, the new plan starts when the current period ends. The Plan page shows what starts when.
3. **Same plan, month to year or back:** the new period follows the current one, at the price of the new period.
4. Days given by an admin have no money value and are not converted. If a business on a given plan pays for the same or a cheaper plan, the paid time starts when the given time ends. A higher plan starts at once. (My call.)
5. A price change never touches a running period. A supplier who renews without a gap keeps the price they started with, as today. After a lapse, or after a change of plan or period, the current price applies.
6. One payment can wait at a time, as today. With a downgrade already paid and waiting to start, another plan change goes through an admin. (My call.)

**Refunds.** The free trial of WP-4.8 takes the place of a money-back promise: suppliers try Pro before they pay, and nobody has to send money back by hand. (My call.) A super admin can still record a refund, as today (BR-237). For a full refund, "End the plan now" is offered and ticked, and the supplier is told.

**Money overview:** the admin Payments page shows, per month, confirmed payments minus refunds, split into plans and featured weeks. It is not a tax document. The site never calls its confirmation a receipt or an invoice.

**Payment instructions:** the owner's text, entered on the admin Plans page as today. Starting text, to be completed by the owner:

> Send the exact amount shown to **[business name]**.
> GCash: **[number]** · Bank: **[bank, account name, account number]**
> Then enter the reference number here. We check payments within one working day and tell you in foreventsPh.
> Need an invoice? **[how to ask]**

## WP-4.8 Pro saves work (second)

**Saved replies**
- A business keeps up to 30 replies, each with a short title and up to 1,000 characters. Everyone who can edit the business shares them. (My call.)
- In an inquiry or a lead with an offer, **Saved replies** opens the list. Choosing one puts the text in the message box; it is never sent by itself. **Copy** is beside it, for Messenger.
- One fill-in, `{name}`, becomes the customer's name where the supplier may already see it, and "there" elsewhere. (My call.)
- Free sees what the feature does and that it comes with Pro. When a paid plan ends, the replies are kept and can be read, copied and deleted, but not added, edited or inserted. They work again when the plan returns.

**Branded quotations**
- **Make a quotation** is on an inquiry, on a sent offer and on the Services page. It starts from the package or offer when there is one.
- Fields: customer name (optional), event and date (optional), lines with quantity and price, inclusions, a note, valid until. The server adds up the total.
- The result is a picture with the business's logo, name, town and public contacts, to download or share to Messenger. A picture shows inside the chat; a link would need a public page with a customer's name on it.
- It says "Quotation", never invoice or receipt, and "Prepared by [business]". It does not replace an offer on foreventsPh and changes no status.
- Quotations are saved so they can be copied for the next customer. They hold a customer's name, so they are deleted 12 months after the last change, and with the business. One made from an inquiry or an offer loses the name earlier, whenever the customer's name is erased there (BR-291). (My call; goes into the legal review of OD-11.)
- Free can fill one in and see a watermarked preview. Saving and downloading need Pro, as with premium promo templates. When a paid plan ends, saved quotations can be read and deleted, and work again when the plan returns.

```
┌────────────────────────────────────┐
│ [logo]  Business name              │
│         Town · Facebook Page       │
│                                    │
│ QUOTATION            Dec 25, 2026  │
│ For Ana · Wedding, Feb 14, 2027    │
│                                    │
│ Full-day photo coverage   ₱18,000  │
│ Extra hour × 2             ₱3,000  │
│ ────────────────────────────────── │
│ Total                     ₱21,000  │
│                                    │
│ Includes: 300 edited photos …      │
│ Valid until Jan 10, 2027           │
└────────────────────────────────────┘
```

**Free trial of Pro**
- 14 days, once per business and once per owner, for a published business on Free. No payment details are asked. (14 days is my call: 7 is short for a supplier who gets a few inquiries a week.)
- It ends by itself on Free, without grace days. The supplier is told 3 days before and on the last day. Nothing is deleted: extra photos are hidden, replies and quotations are kept.
- A supplier who pays during the trial loses no days: Pro starts when the trial ends. Premium starts at once.
- There is no trial of Premium: its main benefit is a place other businesses pay for.

**"Introducing Pro" window** (owner's request of 2026-12-25, after Behance's)

```
┌───────────────────────────┬──────────────────────────────┐
│ [their own cover photo]   │ PRO                       ✕  │
│  ┌─────────────────────┐  │ Introducing foreventsPh Pro  │
│  │ their logo and name │  │ Save time on every inquiry.  │
│  └─────────────────────┘  │                              │
│      ┌─────────────────┐  │ ✓ Saved replies              │
│      │ Quotation       │  │ ✓ Quotations with your logo  │
│      │ sample, in      │  │ ✓ All promo templates        │
│      │ their name      │  │ ✓ 30 photos, 90-day numbers  │
│      └─────────────────┘  │                              │
│  ┌─────────────────────┐  │ Compare all plans  >         │
│  │ Last 30 days: their │  │                              │
│  │ own views, inquiries│  │ [ Try Pro free for 14 days ] │
│  └─────────────────────┘  │ Then ₱199 a month if you     │
│                           │ choose to pay. No card.      │
└───────────────────────────┴──────────────────────────────┘
```

- The picture side uses the supplier's own photo, logo and real numbers. A part without data is left out. No invented people, numbers or reviews. The sample quotation is marked "Sample".
- Layout after Behance; colours, type, words and pictures are ours (ADR-0005). On phones the picture is a short band on top and the button stays in view.
- It opens by itself at most once per business, on the Dashboard, only for the owner of a published business on Free that has at least one inquiry, and only while Pro is offered. Never for customers or visitors, and never over unfinished work. (My call.)
- Closing it is remembered on the account. After that it opens only from "See what Pro does" in the existing dashboard band.
- It lists only features that work on that day. When the trial is used up, the button says "See plans".

## WP-4.9 Premium adds visibility (third)

**What is sold.** One featured week: Monday to Sunday (Philippine time), one category in one town. Three places a week each. Always labeled "Featured", above the normal results, never inside them.

**Where it shows.** On a search for that category with that town, and on a search for that category without a town. If more than three places compete on the search without a town, they take turns by day, in an order money cannot change. (My call: without this, a visitor who never picks a town would not see the place.)

**Fairness**
1. Fixed price, no bidding.
2. Sold only where at least 8 public businesses are listed for that category and town. Below that, the page says so and sells nothing.
3. A business can book up to 4 weeks ahead, and at most 2 weeks out of any 4 in a row for the same category and town. Businesses of one owner count as one. (My call.)
4. Only published businesses on Pro or Premium, for a category they offer and a town they serve.
5. Views from a featured place stay out of rankings, as today.
6. Places an admin schedules by hand keep their own dates and label ("Featured" or "Sponsored"). For one category and town they count toward the three places. Wider ones never push out a sold or included week: those always show first. (My call.)

**A booked week is delivered.** Plan, list size and town limits are checked when booking. After that the week runs even if the plan ends or the list drops below 8. It needs only a published business that still offers the category and serves the town. If foreventsPh cancels a paid week for its own reasons, the lost days are refunded. If the supplier unpublishes, or is suspended for breaking the rules, there is no automatic refund; an admin decides. (My call.)

**Buying a week.** On the Plan page the supplier picks category, town and a free week, pays as for a plan and sends the reference. The place is held while the payment waits. If it is not confirmed before the week starts, the supplier chooses the next free week or a refund.

**The included week.** Premium gives one week at the start of each month on Premium, also for days that came from carried-over money and for a Premium plan given by an admin. Grace days give none. An annual plan gives them month by month, not twelve at once. A week is booked without a payment or an admin. It is valid for 3 months, also after the plan ends, and the clock stops while no list of the business sells weeks. (My call.)

**No empty promise.** Premium cannot be bought by a business that has no category and town where weeks are sold. The Plan page says why, and that Pro is available. A business already on Premium can always renew; it is told first if its lists have dropped below 8.

**Afterwards** the supplier is told how many profile views came from the place, also when the number is low. No estimates.

**Cancelling.** Before it starts, an included week goes back to the supplier; a paid one is refunded by an admin. A place ends at once if the business is suspended or unpublished (BR-252). An admin can still schedule and end places by hand, with a reason.

## Opening payments

Each package can be finished without selling anything. Selling is the owner's switch: "Offered to suppliers" per plan, plus the payment instructions.
1. Start with Free only.
2. Open Pro when inquiries arrive regularly. BR-236 and blueprint §20.4 name a yardstick: 30 published suppliers in 6 categories, 100 inquiries a month, half of them answered, and 5 suppliers who say they would pay.
3. Open Premium when at least one category and town has 8 businesses.

The production database must start with both paid plans off and no payment instructions. On the owner's computer both are on now.

Prices are a judgment, not research: no Philippine event directory was found that publishes its prices. Ask about ten Kabankalan suppliers before opening Pro.

## Not built

Payment gateway (WP-4.3), lead credits (WP-4.5), automatic renewal, discount codes, a trial of Premium, invoices, a waiting list for full weeks, a price per category or town, PDF quotations, online acceptance of a quotation.

## Rules and code to watch

- BR-233 and BR-255 are settled by this design. BR-221, BR-226, BR-252 and BR-256 need new wording: a supplier's own booking has no written reason, and a booked week no longer depends on the plan. Decision P4-4 ("not credited") ends.
- `SupplierSubscription::heldByPayment()` counts any waiting payment of the business. A waiting payment for a featured week must not keep an expired plan alive, or block a plan payment.

## Left to the builder

Tables, names, endpoints, screens within `docs/UI_UX_GUIDELINES.md`, and how each rule is locked against two people acting at once. Every money or plan change is audited. Migrations only add. Each package has its own plan, tests and owner check, and is approved before it starts.
