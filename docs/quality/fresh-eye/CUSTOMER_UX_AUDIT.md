# Customer UX audit

Date: 2027-01-02. Result after the independent review: **P0 0, P1 1 (C1), P2 2 (C3, C5), the rest P3 or P4.** C2, C4, C6 and C7 were claimed as P2 and lowered; the reasons are in [PRIORITIZED_REDESIGN_PLAN.md](PRIORITIZED_REDESIGN_PLAN.md).

> Screenshot names in `code style` or plain text belong to the full working set (over 400 files), which was not committed. Linked screenshots are in [screenshots/](screenshots/). Paths without a folder are relative to `resources/js/`. All data and photos are synthetic test fixtures.

Driven in Edge at 1440 and 390 px, with spot checks at 320 px, as guest, customer, planner and client. The source was read only after the browser work.

**Verdict.** A customer can find, compare and contact a supplier without help, as long as that supplier has uploaded portfolio photos. Contacting is the strongest part. The weak point is the first step: discovery opens on "Work", and a supplier without photos is reported there as not existing. There is no P0. There is one P1.

## Findings

### C1. Category tiles and searches say nothing exists when suppliers do exist (P1, defect)
- **Route / user:** `/`, `/?category=…`, `/?q=…`, `/categories/hair-makeup`. Guest and customer.
- **Evidence:** The "Hair & Makeup" tile on Home shows "No published work here yet. Suppliers in Negros are setting up their profiles. Are you one of them?" with the button "Show your work" ([screenshot](screenshots/C01-empty-category-390.webp)). The town page counts 2 Hair & Makeup businesses. Transportation does the same with 2 suppliers. Searches for "Sample Florals", "Rival Studio", "Sample Rides" and "transportation" each say "No work matches your search." ([screenshot](screenshots/C01-search-work-1440.webp), `customer-q-RivalStudio-390`). The same words under Suppliers find 2, 1, 2 and 2. "Sample Florals" was reproduced at both widths.
- **Problem:** The empty Work view never says that suppliers match. On a category tile, its only button is for suppliers, not customers.
- **Impact:** A customer concludes that nobody offers the service and leaves. The profile code names only the profile picture and the cover as the pictures needed to go live, so this can happen with real suppliers, above all at launch.
- **Fix:** When Work is empty, look up the supplier total for the same filters. If it is above zero, say "2 suppliers match, but they have no photos here yet" and show those cards, or a "See 2 suppliers" button that keeps the query. Show "Show your work" only when there are no suppliers either.
- **Complexity:** S to M. **Expected outcome:** no search or tile hides an existing supplier.
- **Root cause:** `resources/js/components/public/discovery.tsx:391`; `resources/js/pages/home.tsx:125`; `resources/js/pages/public/category.tsx:40`. `NoResults` (`components/public/search-notes.tsx:66`) asks for alternatives, but `app/Services/Discovery/SearchGuide.php:125` only tries them after dropping availability, a place or another filter. It never tries the same search as suppliers.

### C2. The phone header search icon does not open search (P3 after review, claimed P2, defect)
- **Route / user:** every page except the discovery pages, below 1024 px. Everyone.
- **Evidence:** From `/terms` and twice from a supplier profile, tapping the magnifier opened Home at the top. Focus stayed on the icon, and the search box sat about 500 px down, under the hero ([screenshot](screenshots/C02-header-search-390.webp)). On Home itself the icon focuses the box correctly.
- **Impact:** The customer asked for search and got the welcome banner. It looks as if the tap failed.
- **Fix:** After going to Home, focus `#home-search`, for example with a `/?focus=search` flag or an Inertia `onSuccess` that runs the focus code already there.
- **Complexity:** S. **Expected outcome:** one tap, then type.
- **Root cause:** `resources/js/components/layout/site-header.tsx:351-358`. Without the box on the page, it runs `startOver()` and a plain visit.

### C3. Submitting a search drops keyboard focus to the page (P2, accessibility defect)
- **Route / user:** `/` and `/?view=suppliers`. Keyboard and screen-reader users.
- **Evidence:** After typing and pressing Enter, `document.activeElement` was `BODY` in all 12 search runs at both widths, and in 2 later repeats in the Suppliers view.
- **Impact:** A keyboard user starts again from "Skip to content" after every search.
- **Fix:** Do not remount the box. Keep it mounted and update its value when `rawQ` changes, or restore focus after the change.
- **Complexity:** S. **Expected outcome:** focus stays in the search box while the result count is announced.
- **Root cause:** `key={rawQ}` on `SearchBox`, `resources/js/components/public/discovery.tsx:139`.

### C4. "Request received" promises matching suppliers even when there are none (P3 after review, claimed P2, defect)
- **Route / user:** `/account/event-requests/new`. Customer.
- **Evidence:** I asked for Catering and Venues in Sipalay. The success page said "We're sharing your event details with matching suppliers" and "Suppliers that fit answer with a price" ([screenshot](screenshots/C04-request-no-match-1440.webp)). The request list then said "We couldn't find a matching supplier for Catering and Venues yet." The form gives no hint beforehand. Submitted once; the sentence is fixed text in the code, so it does not depend on the result.
- **Impact:** The customer waits for answers that cannot come, unless they open the list or the bell.
- **Fix:** Change the sentence to "We are looking for suppliers that fit. You will see in Event requests how many we found, also if there are none." Optional: mark services with no supplier in the chosen town.
- **Complexity:** S for the text, M for the hint. **Expected outcome:** the first message is always true.
- **Root cause:** `resources/js/pages/account-event-request-new.tsx:104-107`.

### C5. Accepting a proposal leaves the customer without a next step (P2, defect)
- **Route / user:** `/account/event-requests`, `/account/proposals/{id}`. Customer.
- **Evidence:** I accepted a real proposal, which I had sent as the fixture organizer. The banner says "confirm details and payment directly with the supplier" but offers no Messenger link or message button ([screenshot](screenshots/C05-accepted-390.webp)). The detail page offers only "Ask a question" (`customer-accepted-view-390`). Focus fell to `BODY` after the dialog closed. "Cancel request" still stands beside it with the same weight. Accepted once, then checked on both pages.
- **Impact:** This is the moment of highest intent, and the customer must work out how to reach the supplier.
- **Fix:** Put "Message {supplier}" (the existing inquiry or Messenger action) in the banner and on the accepted proposal, and move focus to the banner.
- **Complexity:** S to M. **Expected outcome:** one clear action after accepting.
- **Root cause:** `resources/js/components/public/use-contact-actions.tsx:8,20`; `resources/js/pages/account-proposal.tsx:139`.

### C6. A saved supplier cannot be removed from the Saved page (P3 after review, claimed P2, defect)
- **Route / user:** `/account/saved`. Customer.
- **Evidence:** The card offers only "View profile" and "Message" ([screenshot](screenshots/C06-saved-390.webp); the action list was read in two separate runs). Only suppliers that are no longer available get "Remove". The card also shows "1 Save", which says nothing useful here.
- **Impact:** Tidying a shortlist means opening every profile and finding "Saved" there.
- **Fix:** Show the existing remove action on available cards too.
- **Complexity:** S. **Expected outcome:** the list can be managed in place.
- **Root cause:** `resources/js/pages/account-saved.tsx`, the `favorite.available` branch; `toggle` is already in the file.

### C7. On a phone, 11 of the 14 plan sections are hidden without a cue (P3 after review, claimed P2, defect)
- **Route / user:** `/account/plans/{id}` at 390 px. Customer.
- **Evidence:** The bar is 1568 px wide inside 343 px. On Overview and Checklist the visible part ends cleanly after "Timeline", with no cut-off label, fade or arrow ([screenshot](screenshots/C07-plan-tabs-390.webp), `customer-tab-Checklist-390`). At 320 px and on later tabs a label is cut, which does give a cue.
- **Impact:** Budget, Guests, Suppliers and People are easy to miss. Overview links to some of them.
- **Fix:** Add an edge fade or arrow to `ProfileNav` while there is more to scroll. `ScrollRow` may already have one to reuse.
- **Complexity:** S. **Expected outcome:** customers see that more sections exist.
- **Root cause:** `resources/js/components/profile/profile-layout.tsx:61-81`; `resources/js/components/public/section-nav.ts:4`.

### C8. One shortlisted supplier makes the plan treat a service as settled (P3, defect)
- **Route / user:** plan Overview and Suggestions. Customer.
- **Evidence:** Adding one coordinator gave it the status "Shortlisted". The other coordinator then vanished from "What your plan still needs" (`customer-sugg-1440`), and Overview said "You have a supplier for 1 of 11 services". Yet the Suppliers tab invites the customer to compare 2 to 4.
- **Impact:** Comparing is the purpose of a shortlist, and the page removes the alternatives. The Service menu still finds them.
- **Fix:** Count only "Selected" as covered, or write "1 shortlisted" and keep the alternatives visible.
- **Complexity:** S. **Expected outcome:** shortlist, compare and choose work in that order.
- **Root cause:** `openCategories()` in `app/Services/EventPlans/PlanRecommendationService.php`; `resources/js/components/planner/overview-tab.tsx:68`.

### C9. Plan suppliers say "No inquiry sent yet" after an inquiry was sent (P3, defect)
- **Route / user:** plan Suppliers and the comparison table. Customer.
- **Evidence:** The customer had messaged Sample Organizer desktop from its profile. The plan still said "No inquiry sent yet" (`customer-plansup-1440`, `customer-compare-390`).
- **Impact:** The customer may message the same supplier twice.
- **Fix:** Say "No inquiry sent from this plan", or also look up the customer's other inquiries to that supplier.
- **Complexity:** S. **Root cause:** `resources/js/components/planner/plan-text.ts:33`.

### C10. An inquiry without a written message opens as "No messages yet" (P3, defect)
- **Route / user:** `/account/inquiries`. Customer.
- **Evidence:** The inquiry I had just sent opened an empty thread (`customer-msgs-390`). The prepared message with date and contact details cannot be seen again. The code does show the opening text when the customer typed one.
- **Fix:** Always show a first entry, "Your inquiry", with the details that were sent.
- **Complexity:** S to M. **Root cause:** `resources/js/components/inquiry-thread.tsx:113`.

### C11. Sign-in does not say what it is for, and only Save is resumed (P3, defect)
- **Route / user:** supplier profile, guest.
- **Evidence:** Save, Appreciate and Add to plan all lead to the same general sign-in page (`customer-addplan-390`). Save carries `?save=1`; the other two only carry the return address. "Ask for offers" does explain itself, which shows the pattern exists. The guest package inquiry also says "Sign in before you send this" without a link (`customer-pkmsg-390`).
- **Fix:** Add one line, such as "Sign in to add Sample Studio to a plan", and carry the action in the return address. Make the package hint a link.
- **Complexity:** S. **Root cause of the hint:** `resources/js/components/public/supplier-inquiry-dialog.tsx:323`.

### C12. One thing has several names (P3, defect)
- **Messaging a supplier:** "Message", "Message supplier", "Send inquiry", "Inquiries", "Ask a question".
- **Asking several suppliers:** "Ask for offers", "Get offers", "Event requests", "Proposals", "offer". The Event requests page uses "proposal" and "offer" in one paragraph.
- **"Offers"** also means packages in the comparison table ("Offers, lowest price first").
- **Filters:** "Category" and "Location" in the panel, "Supplier" and "Town" in the date box.
- **Dates:** "Feb 13, 2027", "2 Jan 2027" and "Saturday, February 13, 2027".
- **Verified:** the badge text says "An admin checked evidence…", the profile says "We checked proof…".
- **Fix:** Use "Message" for the action, "Inquiries" for the list, and "proposal" for the answer. Rename the comparison row "Packages and services". Use one date format.
- **Complexity:** S. **Root cause:** `supplier-comparison.tsx:46`, `package-row.tsx:55`, `discovery.tsx`, `app/Services/Suppliers/SupplierRecognition.php:37`.

### C13. The consent text contradicts the line above it (P3, defect)
- **Route / user:** accept-proposal dialog, customer without a mobile number (`customer-prop-acc-390`).
- **Evidence:** One line says "only your name and email address are shared". The checkbox says "my name, email address and mobile number".
- **Fix:** Use a consent text that matches what is shared. The consent wording may be versioned or legally reviewed, so check with the owner first.
- **Complexity:** S to M. **Root cause:** `resources/js/components/public/contact-consent-dialog.tsx:45` and the `consent` text it receives.

### C14. Smaller points
- **P3:** "Ask for offers" leaves the phone bottom bar once the customer signs in (`customer-320-_` against `customer-er-390`). It is then reached through Account or a plan.
- **P3:** On a phone the chosen category tile is not scrolled into view, and the heading stays "Latest work" ([screenshot](screenshots/C01-empty-category-390.webp)).
- **P3:** The signed-in phone menu is 703 px tall in a 662 px panel, so "Sign out" starts below the fold without a cue (`customer-menu-cus-390`).
- **P3:** At 320 px the service names break inside words: "Photograph y", "Coordinator s", "Entertainme nt" ([screenshot](screenshots/C14-service-names-320.webp)).
- **P3:** In plan Suggestions, "No other Catering supplier…" appears when there is none at all, and the panel has no action (`customer-findcatering-1440`). Root cause: `planner/suggestions.tsx:87`.
- **P3:** In the phone packages dialog, focus starts on "Send inquiry", which is below the fold, so the focus ring is not visible (`customer-pkdlg-390`).
- **P3:** Opened from a link with `?tab=services`, the packages dialog returns focus to `BODY` after an inquiry is closed.
- **P4, preference:** In the plan wizard, browser Back at step 2 or 3 leaves the whole wizard instead of going back one step. A warning protects the data, but it says "Close without saving them?" on a page.
- **P4, preference:** The plan tab "Share" publishes a public copy, while "People" invites a partner. "Publish" would be clearer.
- **P4, preference:** "Actions" and "Status: New" are table rows on the phone proposal card.

## What works and must be kept
- **Search:** it forgives the typo "photograper", understands "wedding photographer Kabankalan", and offers related categories when nothing matches.
- **Date search:** it says plainly that "Not confirmed" means "ask them". Empty and past dates get a clear error, and focus moves to the result.
- **Filters:** focus moves in, Esc closes, focus returns. "Show results" stays visible on phones.
- **Inquiry form:** few required fields, specific error messages, focus on the first error, and entries kept after Esc. Clicking a calendar date fills the date.
- **After sending:** the page says what was sent, that Messenger still needs a tap on Send, what happens next and what to do after two days. The message is already copied.
- **Photo viewer and albums:** Back closes one layer at a time, arrow keys work, and focus returns to the photo.
- **Event request:** contact details stay private, at most 5 services with a clear counter, and a warning before unsaved work is lost.
- **Planner:** "Create plan now" at every step, useful starting tasks, honest "not a booking" text, side-by-side comparison with the "See 2 side by side" button, and clear shared/never-shared lists.
- **Dialogs:** every dialog listed below had working focus, Esc and focus return, and axe found nothing while it was open. The exception is the `?tab=services` case in C14.
- **Empty states, 404 and Help:** each of the customer account lists and the 404 page offers a way on, except Notifications, which needs none.

## Dialogs and panels checked with axe open
Filter panel, album, photo, inquiry (errors and success), packages, cancel request, accept proposal, phone menus, Help, add and edit task, add date, add entry, add budget item, package comparison panel, add guest, import guests, add idea, delete plan. Delete account and Remove supplier were opened but not checked with axe.

## Not tested
- **Google sign-in:** not configured here, so returning to Save after sign-in is unproven.
- **Real Messenger:** stubbed. The blocked pop-up case was not tried.
- **Native share sheet:** the Share button calls it, and it shows nothing in this browser.
- **Inquiry limit:** I sent 2 inquiries, so the message after 5 per hour was not seen.
- **Other gaps:** emails, a screen reader, real phones, Safari and Firefox, a supplier's reply in a thread, declining a proposal, sharing contact without accepting, publishing a plan, uploads, and deleting anything.
- **Planner and client roles:** they have no data on this port, so only their empty account pages were seen.
- **Comparing on the Saved page:** seen in code only. Comparing was driven in the planner.

