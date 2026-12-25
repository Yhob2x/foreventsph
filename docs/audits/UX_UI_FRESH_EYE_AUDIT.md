# Fresh-eye UX/UI audit

_2026-12-25, work package WP-9.1, branch `ux-fresh-eye`. Companion documents: [implementation report](UX_UI_IMPLEMENTATION_REPORT.md) and [end-to-end test report](END_TO_END_UX_TEST_REPORT.md)._

This audit looks at foreventsPh as a person who has never seen it. Everything below comes from using the running app with a synthetic test database, not from reading earlier audits. Each finding says whether it is fixed on this branch.

## 1. How it was done

- **Pages:** 85 pages (19 public, 24 customer, 19 supplier, 23 admin) opened in Microsoft Edge at 1440 and 390 px before any change, then again after the changes at 360, 390, 768, 1024 and 1440 px.
- **People:** first-time visitor, returning customer, event organizer, new supplier, supplier with two owners, suspended supplier and administrator. Their tasks were done by clicking and typing, not only by looking.
- **Automatic page checks:** sideways overflow, console and server errors, names of controls, text contrast, heading order, duplicate ids, landmarks and visible keyboard focus.
- **Second look:** after the changes, a reviewer who had not seen the work used the app again (section 9).

Severity: **High** stops or misleads a person, **Medium** slows or confuses, **Low** is polish.

## 2. First impression

What was already good: the portfolio-first layout, real photos before text, a quiet teal accent, honest ranking labels, and very few errors. No invented numbers, reviews or pressure wording were found anywhere. The first 48 cards of the home feed came from 48 different suppliers, so no single business dominates it.

What felt unfinished:

- Many actions finished without saying so. Messages existed on some pages and not on others, in different places and styles.
- Similar controls looked different: filter buttons, native select arrows and dates had several versions.
- On a phone, a supplier's profile showed several screens of facts and buttons before the first photo.
- Signed-in customers had no common menu and no starting page.
- The admin home gave empty queues the same space as queues with work, and showed no figures about the platform.

## 3. Customer journey

| # | Severity | Finding | Status |
|---|---|---|---|
| C1 | High | Account pages had no common menu; moving from Inquiries to Plans meant going back to the header | Fixed |
| C2 | High | `/account` opened with settings, not with new offers, messages or the next event | Fixed |
| C3 | High | "Plan an event" opened the form that asks suppliers for offers, while the real planner had another name | Fixed: "Ask for offers" |
| C4 | High | Phones: the open filter panel covered the results, so a search seemed to do nothing | Fixed |
| C5 | High | Phones: a supplier's work started far below the first screen | Fixed |
| C6 | Medium | The offers form was one long list; server errors were not next to the field; the end screen gave no next step | Fixed |
| C7 | Medium | Every checklist task required a "Group" | Fixed |
| C8 | Medium | Search and filters scrolled away; changing the sort left the person in the middle of the list | Fixed |
| C9 | Medium | Rankings opened with a long block of rules before any supplier | Fixed |
| C10 | Medium | Event plans and full packages showed filters with nothing to filter | Fixed |
| C11 | Medium | Two date formats on the same journey ("Apr 15, 2027" and "15 Apr 2027") | Fixed everywhere |
| C12 | Low | "1 Saves", 20 px high links, pages without a next step (not found, contact, sent inquiry) | Fixed |
| C13 | Medium | The customer's own inquiry text was not shown under Inquiries; the thread said "No messages yet" | Fixed: the list returns the customer's own text |
| C14 | Low | No "recently viewed" list | Open: new feature that stores browsing history, owner decision |

## 4. Supplier journey

| # | Severity | Finding | Status |
|---|---|---|---|
| S1 | High | With the "New" filter on, opening an inquiry's messages refreshed the list: the inquiry vanished with the reply being typed | Fixed |
| S2 | High | Album dialog: photo rows overlapped, so a tap could choose the wrong photo | Fixed |
| S3 | High | A suspended business saw forms and a payment invitation the server refuses, with no reason and no way forward | Fixed, except the missing support address (section 8) |
| S4 | High | Photos could only be ordered with small arrow buttons, one step at a time | Fixed: mouse, touch and arrow keys |
| S5 | High | Leads: opening the page on a desktop marked a customer's new message as read (introduced and found during this work) | Fixed |
| S6 | Medium | "100% done, 1 left" on the profile checklist; two links landed on the wrong section | Fixed |
| S7 | Medium | Uploads gave no progress; one failed file gave a general error and no retry | Fixed |
| S8 | Medium | After sending payment details the page stayed far below the confirmation | Fixed |
| S9 | Medium | Leads was missing from the supplier's menu | Fixed |
| S10 | Medium | Destructive actions looked as strong as the main action (Delete, Close inquiry) | Fixed |
| S11 | Medium | Phones: welcome and dashboard figures filled one column each; an empty lead panel took a full screen | Fixed |
| S12 | Low | An owner cannot invite a second owner in the interface | Open: the owner removed the Team page on 2026-12-25 |

Subscription pages were checked for pressure: no countdowns, no fake scarcity, no hidden renewal. Prices come from the database, limits are stated before payment, and paid placements are labelled. The reviewer in section 9 also found the pricing honest.

## 5. Administrator journey

| # | Severity | Finding | Status |
|---|---|---|---|
| A1 | High | Publication review: a suspended business, or one with a removed photo, showed "Unexpected error." and could not be reinstated there | Fixed, with a test |
| A2 | Medium | Overview showed seven equal cards, most of them "Nothing waiting", and no figures | Fixed: queues with work first, empty ones in one line, then recorded figures |
| A3 | Medium | After a decision the admin had to find the next item | Fixed for verification, publication and event plans |
| A4 | Medium | Some actions with real effect had no confirmation (price change, lower limits, plan withdrawal, monthly publishing, verification approval) | Fixed |
| A5 | Medium | Related menu links were in different groups (Payments away from the other reviews), and the current page's link could be out of sight | Fixed: regrouped, scrolls to the current page |
| A6 | Medium | Search, filters and page were lost on Back or reload | Fixed |
| A7 | Medium | Audit log changes were raw data | Fixed: "Status: pending review → published" |
| A8 | Medium | Best of the month was 89 px too wide on phones | Fixed |
| A9 | Low | The same category name could be added twice | Fixed in the form; the API still accepts it |
| A10 | Medium | Reinstating a suspended business is decided without its photos, because they are taken offline | Open: needs a backend change |

## 6. Visual and interaction findings

- **Colour:** teal is the only main colour in the platform's own interface. Two places did not follow it: the active profile tab (black) and the first look of a blank promo design. Both are teal now. Colours that a supplier picks inside a promo design are the supplier's choice and stay.
- **Feedback:** there was no shared message for "saved", "copied" or "removed". There is one now, in one place, read aloud by screen readers, held while pointed at, and moved out of the way of open dialogs.
- **Controls:** filter buttons and select arrows had several styles. Each has one now.
- **Loading:** skeletons already existed for most pages. The profile's skeleton did not match its new phone layout and jumped; it matches now.
- **Motion:** existing motion follows the project's motion guide (100 to 250 ms, only to explain a change). Scroll effects, bouncing and page transitions were deliberately not added. The system setting for reduced motion is respected.

## 7. Accessibility and responsive findings

- **Overflow:** Best of the month (89 px), Manage photos (16 px) and, for a short time during this work, account pages with unread notices were wider than a phone. The cause is a grid rule that let one long child widen the page; it is now handled once in the base styles. After the changes no page of the 85 is too wide at 360, 390, 768, 1024 or 1440 px.
- **Touch targets:** the header logo (28 px), several text links (20 px) and row actions were too small. They are 44 px high now.
- **Keyboard:** photo ordering works with arrow keys. Dialogs give focus back. All focus rings reported as missing by the script were checked by hand: the ring is drawn on the surrounding tile, box or date part.
- **Headings:** Event requests skipped a level. Fixed.
- **Contrast:** no text under the WCAG AA ratio was found. The eight category names on the home page are white text on photos with a dark layer, which the script cannot measure.
- **Not tested:** a real phone and a real screen reader.

## 8. Decisions that only the owner can make

1. **Support address (OD-11).** `/contact` has no address, so a suspended supplier without a recorded decision still has nobody to write to.
2. **Recently viewed.** Useful for returning customers, but it stores what people look at.
3. **Inviting a second owner.** Possible in the data, not in the interface, since the Team page was removed.
4. **Reinstating without photos.** Should an admin see a suspended business's photos before reinstating it?
5. **Opening Verification writes an audit entry.** On a desktop the first waiting item opens by itself, and that records "review viewed" for it. If the entry should mean a deliberate look, the item should wait for a click.
6. **One word for offers.** Customers "ask for offers", see them under "Event requests", and read "proposals". One noun would be clearer; it touches the whole product and its rules, so it was not changed here.
7. **Sharing contact on a withdrawn offer.** The button is still there because the server allows it.
8. **Prices on supplier cards.** Cards show no price, so comparing means opening each profile or using Compare.
9. **"We do not send emails yet."** Honest, but on several pages it makes the product look unfinished until an email service is approved (OD-16).

## 9. Second look by a reviewer who had not seen the work

After the first round, an independent reviewer used the app as six people at 360, 390, 768, 1024 and 1440 px. All six journeys could be finished. These problems were found:

| # | Severity | Finding | Status |
|---|---|---|---|
| R1 | High | Proposal form: photo tiles overlapped, so a click on photo 1 chose photo 4. Promo Studio had the same rule | Fixed in both |
| R2 | High | The inquiry dialog said nothing is sent until Send is tapped in Messenger, but the supplier already had the inquiry on foreventsPh | Fixed: the text says what goes where |
| R3 | High | Eight inquiries had unread customer messages, and neither the tab badge nor "What's next" said so | Fixed |
| R4 | Medium | Offline, "Sending…" stayed without a word | Fixed: an error at once, the text is kept |
| R5 | Medium | On phones only one supplier fitted in a comparison | Fixed: two fit; labels stand above the values |
| R6 | Medium | "Filter (1)" did not say which filter; a supplier from another town looked like an error | Fixed: removable chips such as "Serves City of Kabankalan" |
| R7 | Medium | "Service areas: 10 and 3 more" read as 13 areas | Fixed |
| R8 | Medium | After a supplier's answer the inquiry still says "Seen by supplier" | Partly: "New message" while unread. Afterwards the status is the supplier's own mark, which is a product rule |
| R9 | Low | Phones: no line that says what the site is | Fixed |
| R10 | Low | Row actions cut off at 1024 px, brand name in capitals, squeezed notifications, raw data in the audit log | Fixed |
| R11 | Low | A new supplier sees several next steps at once (Go live, What's next, checklist, verification) | Fixed in WP-9.9: one list until the profile is submitted |
