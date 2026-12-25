# Open jobs: design (WP-8.1)

_Status: approach and rules approved by the owner in conversation 2026-12-25 (verified businesses apply, every supplier sees the jobs). Items marked "my call" were not discussed; the owner can change them._

**Intent.** Today a lead reaches a supplier only when matching picks them. Suppliers, above all new ones, should also see what customers are looking for and ask for the job themselves. Customers get more offers, still only from checked businesses.

**What the customer sees**
- The event request form gets one more choice, off by default: "Also let other verified suppliers apply". Its text is a consent text of its own, stored with the request. Requests sent before this exists are never listed.
- While the request is live they can stop new applications. Offers already received stay.
- An offer from a supplier who applied is marked "Applied".

**What the supplier sees**
- A tab **Open jobs** in the business profile, for every supplier with a business. It lists requests for services the business offers, newest first, with a filter for service and town.
- Each job shows service, event type, town, date, guests, budget band and places left. Never the customer's name, contact details, notes or event plan.
- **Apply** creates a lead and opens it in the Leads tab, where the existing proposal form is. The notes show there, with contact details masked, as for any lead.
- A business that is not verified sees the jobs and "Get verified to apply" instead of the button.

**Rules**
1. Only a verified, published business can apply, to a service it offers, not to a request of its own members. Someone who can only view the business cannot apply (BR-032).
2. Five places per service for applicants, on top of the matched suppliers. A place is taken when the proposal is sent, and is free again when that proposal is withdrawn, declined or expired. (My call: opening the form does not hold a place, so nobody can block a job without an offer.)
3. Businesses of one owner share one place per service (BR-160). One business has at most one lead per request.
4. A sent application counts toward the 20 leads a month (BR-153). An application never sent costs nothing.
5. Applying is free on every plan. A plan never changes the order of jobs or of offers.
6. A job leaves the list when its places are full, the customer stops applications, an offer for that service is accepted, or the request is no longer live. An application not yet sent is then refused with the reason.
7. Jobs appear only after matching has run, so matched suppliers hear first. (My call.)
8. Applications do not count in the response rate, the points or the "first response" KPI: they are chosen, not received, so they could be used to raise them. (My call.)
9. A supplier who does not serve the town may still apply: it is their choice to travel. (My call.)

**Not built.** A page for people without an account, job alerts, an admin setting for the five places, turning applications on for a request already sent.

**Approaches**
- (a) **An application is a lead with another source, picked.** Proposals, accepting, contact sharing, privacy and expiry work unchanged. Every place that counts leads must tell the two apart.
- (b) A separate table of applications with its own proposal flow: clean counts, but proposal, acceptance and contact sharing would exist twice.
- (c) No list, only raise the number of matched suppliers: almost no work, but suppliers still cannot look for work.

**Before real use.** The new consent text is a draft like the others and needs the legal review of OD-11.

**Changed while building (2026-12-25).** Open jobs is a switch inside the Leads tab instead of a tab of its own, so work a supplier can win is in one place. A filter value that does not exist gives an empty list, not an error. A request nobody was matched to becomes `open` when the first application is sent, not when somebody applies.
