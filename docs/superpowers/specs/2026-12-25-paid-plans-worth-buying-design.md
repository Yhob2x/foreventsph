# Paid plan worth buying: design (WP-4.7 to WP-4.9)

_Status: approved by the owner on 2026-12-25: two plans, Free and Pro at ₱399 a month. This replaces the three-plan version approved earlier that day (Pro ₱199, Premium ₱399). Items marked "my call" were not discussed; the owner can change them. Changed on 2026-12-26: a featured week costs ₱99, not ₱199._

**Intent.** Suppliers should want to pay because foreventsPh saves them work, not because something was taken away from them. One paid plan makes it one easy decision.

**Goals**
- One paid plan with every tool in it. Visibility is sold apart, by the week.
- Suppliers can try Pro before they pay, and a payment never costs them days they already have.
- A featured place has a fixed public price, a real audience and an honest label.

**Must not happen**
- Free loses a core function. Inquiries, leads, messages, verification and rankings stay free (BR-235). One extra does get narrower: premium templates by ranking, see below.
- Money changes the normal order of results, rankings, matching or verification (BR-092, BR-251).
- A supplier pays for something that cannot be delivered.

## Approaches

| | What they pay for | Trade-off |
|---|---|---|
| **One paid plan, featured weeks apart (picked)** | Every tool in Pro; a week of visibility when they want it | One price has to suit small and large suppliers |
| Pro for work, Premium for visibility | A step for each need | Two decisions, and rules for moving between paid plans |
| The three plans of today | Photos, statistics, templates | No building, weak reason to pay |

Pay per lead and commission were dropped: BR-200 bars paid leads until lead quality is proven, and deals close in Messenger, where the platform cannot see them.

## The plans

| | Free | Pro |
|---|---|---|
| Per month / per year | ₱0 | ₱399 / ₱3,990 |
| Inquiries, leads, messages, verification, rankings | Yes | Yes |
| Portfolio photos / catalog photos | 12 / 10 | 60 / 60 |
| Dashboard history | 30 days | 1 year, with CSV |
| Top work and inquiries per package | No | Yes |
| All promo templates | No | Yes |
| **Saved replies** (new) | No | Yes |
| **Branded quotations** (new) | Preview only | Yes |
| **Featured week** (new) | No | Can buy, ₱199 each |
| **Free trial** (new) | – | 14 days |

- The year costs 10 months, as Premium did. (My call: the owner named only the monthly price.)
- Pro takes over every limit Premium had. Premium leaves the offer and is not deleted. A business that has it keeps it until its end date and can then choose Pro.
- Prices and limits stay in the database and are edited by a super admin (BR-220). So are the week price and the smallest list size below.
- The price shown is the final price. No tax is added on top (BR-234). An accountant confirms the tax treatment before payments open.
- "Service areas" leaves the comparison: one province already covers all its towns. The limit itself stays.
- Premium templates by ranking: only for a business in the top 3 of a list with at least 20 eligible businesses. Today the top 10 of a list of 5 is enough, so nearly everyone would get them free. Saved designs are kept. This narrows the owner's decision of 2026-12-24 and is part of WP-4.7.

## WP-4.7 Fair billing (first)

**No lost days** (settles BR-233)
1. A confirmed payment always adds its full month or year after the time the business already has: paid time, a trial, or a plan given by an admin. Changing between monthly and yearly works the same way.
2. Without time left, the plan starts on confirmation and runs its full period. A renewal during the grace days continues from the end of the paid period, as today.
3. A price change never touches a running period. A supplier who renews the same period without a gap keeps the price they started with, as today. After a lapse, or when changing between monthly and yearly, the current price applies.
4. One payment can wait at a time, as today.

With one paid plan there is no upgrade or downgrade between paid plans. If a second one is ever offered, rule 1 must be decided again: it would give the days left at the new plan's level.

**Refunds.** The free trial of WP-4.8 takes the place of a money-back promise. (My call.) A super admin can still record a refund, as today (BR-237). For a full refund of the latest payment, "Take back the time it paid for" is offered and ticked. The dialog says when the plan will end; time from before that payment stays. The supplier is told.

**Money overview:** the admin Payments page shows confirmed payments minus refunds per month. Featured weeks join it in WP-4.9. It is not a tax document. The site never calls its confirmation a receipt or an invoice.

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
- A supplier who pays during the trial loses no days (rule 1 of WP-4.7).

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
│      │ their name      │  │ ✓ 60 photos, 1-year numbers  │
│      └─────────────────┘  │                              │
│  ┌─────────────────────┐  │ Compare Free and Pro >       │
│  │ Last 30 days: their │  │                              │
│  │ own views, inquiries│  │ [ Try Pro free for 14 days ] │
│  └─────────────────────┘  │ Then ₱399 a month if you     │
│                           │ choose to pay. No card.      │
└───────────────────────────┴──────────────────────────────┘
```

- The picture side uses the supplier's own photo, logo and real numbers. A part without data is left out. No invented people, numbers or reviews. The sample quotation is marked "Sample".
- Layout after Behance; colours, type, words and pictures are ours (ADR-0005). On phones the picture is a short band on top and the button stays in view.
- It opens by itself at most once per business, on the Dashboard, only for the owner of a published business on Free that has at least one inquiry, and only while Pro is offered. Never for customers or visitors, and never over unfinished work. (My call.)
- Closing it is remembered on the account. After that it opens only from "See what Pro does" in the existing dashboard band.
- It lists only features that work on that day. When the trial is used up, the button says "See plans".
- "Compare Free and Pro" opens the Plan page: two cards side by side, Pro highlighted, its features grouped as "Save time", "Look professional" and "Know what works". No claim such as "4x more opportunities" until foreventsPh's own numbers prove it.

## WP-4.9 Featured weeks (third)

**What is sold.** One featured week at ₱199: Monday to Sunday (Philippine time), one category in one town. Three places a week each. Always labeled "Featured", above the normal results, never inside them. It is bought apart from Pro and never needed.

**Where it shows.** On a search for that category with that town, and on a search for that category without a town. If more than three places compete on the search without a town, they take turns by day, in an order money cannot change. (My call: without this, a visitor who never picks a town would not see the place.)

**Fairness**
1. Fixed price, no bidding.
2. Sold only where at least 8 public businesses are listed for that category and town. Below that, the page says so and sells nothing.
3. A business can book up to 4 weeks ahead, and at most 2 weeks out of any 4 in a row for the same category and town. Businesses of one owner count as one. (My call.)
4. Only published businesses on Pro, for a category they offer and a town they serve.
5. Views from a featured place stay out of rankings, as today.
6. Places an admin schedules by hand keep their own dates and label ("Featured" or "Sponsored"). For one category and town they count toward the three places. Wider ones never push out a sold week: sold weeks always show first. (My call.)

**A booked week is delivered.** Plan, list size and town limits are checked when booking. After that the week runs even if the plan ends or the list drops below 8. It needs only a published business that still offers the category and serves the town. If foreventsPh cancels a paid week for its own reasons, the lost days are refunded. If the supplier unpublishes, or is suspended for breaking the rules, there is no automatic refund; an admin decides. (My call.)

**Buying a week.** On the Plan page the supplier picks category, town and a free week, pays as for a plan and sends the reference. The place is held while the payment waits. If it is not confirmed before the week starts, the supplier chooses the next free week or a refund.

**Afterwards** the supplier is told how many profile views came from the place, also when the number is low. No estimates.

**Cancelling.** A week that has not started is cancelled and refunded by an admin on request. A place ends at once if the business is suspended or unpublished (BR-252). An admin can still schedule and end places by hand, with a reason.

## Opening payments

Each package can be finished without selling anything. Selling is the owner's switch: "Offered to suppliers" on the plan, plus the payment instructions.
1. Start with Free only.
2. Open Pro when WP-4.8 is built and inquiries arrive regularly. BR-236 and blueprint §20.4 name a yardstick: 30 published suppliers in 6 categories, 100 inquiries a month, half of them answered, and 5 suppliers who say they would pay.
3. Featured weeks open by themselves where a category and town has 8 businesses.

The production database must start with Pro off and no payment instructions. On the owner's computer Pro, Premium and the instructions are on now.

Prices are a judgment, not research: no Philippine event directory was found that publishes its prices. Ask about ten Kabankalan suppliers before opening Pro.

## Not built

Payment gateway (WP-4.3), lead credits (WP-4.5), a second paid plan, automatic renewal, discount codes, invoices, a waiting list for full weeks, a price per category or town, PDF quotations, online acceptance of a quotation.

## Rules and code to watch

- BR-233 and BR-255 are settled by this design. BR-045, BR-060, BR-221, BR-226, BR-252 and BR-256 need new wording: two plans, a supplier's own booking has no written reason, and a booked week no longer depends on the plan. Decision P4-4 ("not credited") ends.
- `SupplierSubscription::heldByPayment()` counts any waiting payment of the business. A waiting payment for a featured week must not keep an expired plan alive, or block a plan payment.

## Left to the builder

Tables, names, endpoints, screens within `docs/UI_UX_GUIDELINES.md`, and how each rule is locked against two people acting at once. Every money or plan change is audited. Migrations only add. Each package has its own plan, tests and owner check, and is approved before it starts.
