# Supplier UX audit

Date: 2027-01-02. Result after the independent review: **P0 0, P1 0, P2 4 (S1, S2, S3, S6), the rest P3 or P4.**

- S4 and S7 were lowered to P3. S14 and S16 were lowered to P4.
- **S5 is corrected to P4.** The browser shows the message in its own bubble when the owner saves (`validationMessage` is set and the form has no `noValidate`, checked live). Headless screenshots cannot show that bubble, so "nothing is written" below is wrong.
- S1 is wider than described: the two-day reminder (`app/Console/Commands/RemindUnansweredInquiries.php:32`) also covers only inquiries nobody opened. Changing that needs the owner (BR-384).
- S6 needs a smaller fix than proposed: open the first published business by default and show the switcher on the tab pages. Remembering the choice is not needed.

> Screenshot names in `code style` or plain text belong to the full working set (over 400 files), which was not committed. Linked screenshots are in [screenshots/](screenshots/). Paths without a folder are relative to `resources/js/`. All data and photos are synthetic test fixtures.

## Verdict
Yes, mostly. A phone-only owner can go from sign-in to "Sent for review" without help. I completed the whole Go live form at 390 px, and every step explained what was missing. The weak part comes after going live. Handling inquiries has equal-weight buttons, silent status changes, an irreversible close without a warning, and no reminder for an inquiry that was read but not answered. An owner with two businesses is also easily sent to the wrong one on a phone.

There are no P0 or P1 findings. Paths are relative to `resources/js` unless they start with `app/`.

## Findings S1 to S7 (claimed as P2)

### S1. An inquiry that was opened but not answered disappears from the reminders (P2)
- **Route and user:** `/supplier/{slug}/dashboard`, "trier" at 390, phone and desktop fixtures.
- **Evidence:** Both fixtures had one unanswered inquiry with status Viewed. "What's next" listed photos, profile and badge, and never the inquiry. Screenshot [screenshot](screenshots/S01-dashboard-390.webp).
- **Problem:** Only status "new" counts, and opening an inquiry changes it to Viewed automatically.
- **Impact:** An owner who reads an inquiry while busy gets no further prompt on the dashboard or tab badge. That is a lost customer.
- **Fix:** Count viewed inquiries that have no reply, and show "1 inquiry waiting for your answer" first.
- **Complexity:** S/M. **Outcome:** fewer forgotten inquiries.
- **Root cause:** `components/supplier/new-counts.ts:12` (status `new` only), `lib/supplier/status.ts:58`, automatic Viewed in `pages/supplier/inquiries.tsx` (effect after `marked`). **Defect.**

### S2. The open inquiry has no clear main action (P2)
- **Route and user:** `/supplier/{slug}/inquiries`, "trier" at 390.
- **Evidence:** The customer's question appears after six detail rows, four of them "Not specified" or "Not provided", and is below the first screen. Below it are Messages, Make a quotation, Close as spam, Mark as responded and Close inquiry, with no primary button. The button that opens the reply box is called "Messages". Screenshot [screenshot](screenshots/S02-inquiry-390.webp).
- **Problem:** The owner must work out that "Messages" means "Reply". The note says only a reply in Messages counts, while "Mark as responded" sits beside it and does not count.
- **Impact:** The main job of the page is the least obvious one.
- **Fix:** Put the message first, hide empty rows, and make "Reply" the one filled button. Keep the other actions secondary.
- **Complexity:** S. **Outcome:** the owner answers in one obvious tap.
- **Root cause:** `pages/supplier/inquiries.tsx`, the open card (details grid, then Message, then actions); `components/inquiry-thread.tsx:36`. **Defect** (hierarchy).

### S3. Closing an inquiry is permanent, but the owner is not told (P2)
- **Route and user:** same page, "trier", done on both fixtures.
- **Evidence:** Close inquiry opens an inline panel with an outcome, and a second press closes it. Afterwards there is no reopen button, and the thread says "This inquiry no longer takes messages." Screenshots [screenshot](screenshots/S03-close-390.webp), `s13-closed-full`.
- **Problem:** The close panel never says so. Close as spam does say "This cannot be undone", and the warning for past events also explains it, so the app is inconsistent.
- **Impact:** An owner tidying the list cuts off a live customer conversation.
- **Fix:** Add one sentence to the panel: "After this you can no longer send messages here."
- **Complexity:** S. **Outcome:** no accidental closing.
- **Root cause:** `pages/supplier/inquiries.tsx`, the `isClosing` fieldset (ends near line 330). **Defect.**

### S4. Status changes on an inquiry give no feedback and lose keyboard focus (P3 after review)
- **Route and user:** same page, "trier", phone and desktop fixtures.
- **Evidence:** After Mark as responded, Close inquiry (opening the panel and confirming) and Send message, no toast or live message was recorded, and focus went to the page body. The status label that changes is at the top of the card, off screen on a phone.
- **Problem:** The pressed button simply vanishes. Saving a service, a package, a date or a proof does confirm.
- **Impact:** The owner is unsure whether it worked, and keyboard and screen reader users lose their place.
- **Fix:** Show the existing toast ("Marked as responded", "Inquiry closed", "Message sent"), and move focus to the panel legend or the card heading.
- **Complexity:** S. **Outcome:** each action is confirmed.
- **Root cause:** `pages/supplier/inquiries.tsx`, `update` mutation `onSuccess: () => setClosing(null)`. **Defect.**

### S5. "Highest price" turns red without saying why (corrected to P4)
- **Route and user:** `/supplier/{slug}/services`, Add service and Edit service, "trier" at 390, reproduced in both.
- **Evidence:** Starting price 20,000 and highest price 15,000, then Save service. The field turns red and nothing is written. Screenshots [screenshot](screenshots/S05-price-390.webp), `s23-edit-bad`.
- **Problem:** The sentence "The highest price must not be lower than the starting price." exists but is hidden while its field has focus, and a failed save puts focus exactly there.
- **Impact:** The owner presses Save repeatedly with no explanation. The hidden text is also not shown to sighted keyboard users.
- **Fix:** Remove `peer-focus:hidden` after a submit attempt. The package form showed its message correctly in the same test (390 and 1440).
- **Complexity:** S. **Outcome:** the owner sees what to change.
- **Root cause:** `pages/supplier/services-packages.tsx:362`. **Defect.**

### S6. An owner of two businesses is sent to the wrong one, and cannot switch on a phone's working tabs (P2)
- **Route and user:** role "supplier" at 390 and 1440.
- **Evidence:** At 390 the Business list is visible only on the profile page. It is hidden on Dashboard, Inquiries, Calendar, Photos, Services, Promo Studio and Plan. After I chose the published business and then opened `/account` or Home, the bottom bar and the header "Add photos" pointed to the draft business again, and the Inquiries tab was gone from the phone bar. `/supplier/inquiries` opened the draft with "No inquiries yet". The switch itself always opens the profile page, not the same tab. Both options showed the same text in this data, with no status.
- **Problem:** The choice is not remembered, and the first business wins even when it is only a draft.
- **Impact:** The owner can conclude there are no inquiries, or upload photos to the wrong business. Notification links carry the right business, so they are safe.
- **Fix:** Remember the last chosen business, show the list in the phone header strip, and add the status to each option, for example "Sample Studio (Draft)".
- **Complexity:** M. **Outcome:** the owner always knows which business is open.
- **Root cause:** `hooks/use-active-business.ts` (falls back to `businesses[0]`), `app/Http/Controllers/PageController.php:335`, `pages/supplier/profile.tsx` (`side` is `hidden lg:block` on tab pages), `components/supplier/business-switcher.tsx`. **Defect.** Affects only owners with more than one business.

### S7. Closing the payment window throws away the receipt without asking (P3 after review)
- **Route and user:** `/supplier/{slug}/plan`, "payer" at 390 and "pauser" at 1440.
- **Evidence:** I attached a receipt (and a reference number at 1440) and pressed Esc. The window closed with no question, and both were gone when it was reopened.
- **Problem:** Every other form I tested asks "You have changes that are not saved." This one handles money and does not.
- **Impact:** An owner who already paid may believe the receipt was sent.
- **Fix:** Use the existing `confirmDiscard()` when a receipt or reference is present.
- **Complexity:** S. **Outcome:** no lost proof of payment.
- **Root cause:** `pages/supplier/plan.tsx:109`. **Defect.**

## P3 findings

| ID | Route, user | Evidence and problem | Fix (size) | Root cause | Type |
|---|---|---|---|---|---|
| S8 | Plan, "payer" 390 | While a ₱299 payment waits, the Pro card still shows a filled "Try Pro free for 14 days". The waiting box gives no expected time. `s31-plan-pending`. I did not press the trial in this state. | Hide the trial while a payment waits, and add the expected time (S) | `pages/supplier/plan.tsx`, `billing.trial_offer` block has no `!pending` check | Defect |
| S9 | Photos, "supplier" 390 | With two photos, "Put these photos in one album" is ticked already, so an album name becomes required without being marked. The error shows beside Upload, a screen below the field, and the field is not marked or focused. `s27-up-nocons` | Show the error at Album name and focus it (S) | `pages/supplier/portfolio.tsx:117` | Defect |
| S10 | Verification 390 | Errors for an empty proof or bad link appear above the button only. The field is not marked and focus stays on the button. "One of the links" does not say which. | Mark and focus the field (S) | `pages/supplier/verification.tsx:107` | Defect |
| S11 | Edit profile info, photo "Edit details", "Hide", upload | Focus falls to the page body after Save details, after opening the inline photo editor, after Hide and after an upload. Hide also announced nothing. | Move focus to the heading or first field (S) | `pages/supplier/portfolio.tsx:323`; Save button disabled after saving | Defect |
| S12 | Go live, submit, 390 | After Submit for review the page keeps its scroll position, so "Your profile is being reviewed" is above the screen. Focus goes to the body. The toast does explain it. `s8-submitted` | Scroll and focus to the status (S) | `components/supplier/publish-card.tsx:127` | Defect |
| S13 | Go live, Contact | The hint accepts "facebook.com/yourname or @yourname", but the error says "starting with https://". A link without https is accepted. | Error: "Enter your Facebook link, for example facebook.com/yourname." (S) | `components/supplier/contact-section.tsx:27` | Defect |
| S14 (P4 after review) | Inquiry card | The header shows two dates without labels, the event date at left and the received date at right. [screenshot](screenshots/S02-inquiry-390.webp) | Label them (S) | `pages/supplier/inquiries.tsx` card header | Defect |
| S15 | Account menu, all suppliers | "My inquiries" and "My plans" are the customer side, while the supplier tabs are "Inquiries" and "Plan" (subscription). For a published business the code (not driven live) lists both "Inquiries" and "My inquiries" in one menu. `s14-menu` | Group under "As a customer", or rename "Inquiries I sent" and "My event plans" (S) | `components/layout/site-header.tsx:260` | Defect |
| S16 (P4 after review) | Paused profile, "pauser" 390 | The banner says "paused" while the status on the same screen says "Offline". `s27-dash-paused` | Show "Paused" (S) | `lib/supplier/status.ts:8` | Defect |

## P4 (optional)
- "No response" as a closing outcome does not say who did not respond. "Customer did not answer" is clearer. `pages/supplier/inquiries.tsx:49`. Preference.
- Service areas say "Choosing a province covers every town in it", but the test list holds only towns. Check this against real place data.
- "No messages yet" appears right under the customer's message. Preference.
- Level, best rank and points take space on a newcomer's dashboard before the profile is live. Preference.
- With 12 of 12 photos used, the file chooser still looks usable while the Upload button is disabled. The reason is written there.
- Dates have no Undo, but "Clear this date" works as recovery.

## What works and must be KEPT
- The Go live form: saves on Next, resumes at the unfinished step, names what is missing, moves focus to each step, warns about unsaved changes, and has a clear review step.
- The register page: says what the owner gets and what to have ready, and explains the situation when Google sign-in is unavailable.
- The Facebook link help, with steps to create a Page and a link to test Messenger.
- Uploading without the permission tick explains itself instead of failing.
- Package examples and tap-to-add items, and "Preview as a customer".
- Dialogs: focus moved in, Esc closed and focus returned in service, package, quotation, saved replies, album, credits, delete, spam, date and payment windows. Delete windows focus Cancel first and explain the result. Axe was clean in every open window I scanned.
- Unsaved-change protection on service, profile, quotation, and message drafts. Profile sections show "not saved yet".
- Calendar: the status panel stays within reach of the thumb, several dates can be set at once, and unavailable dates are confirmed with their effect.
- Pausing: explains the effect, and the banner restores the profile with one press.
- The Pro window appears once, can be closed with Esc, and states price and "No card".
- Verification text: says plainly not to send government ID and gives a time.

## Not tested
- Real Google sign-in, its consent screen and account creation (blocked). Real Messenger chats (stubbed).
- Leads and job proposals with content: every account I opened had empty Leads and Open jobs lists.
- Admin approval or rejection and what the supplier then sees. Payment confirmation. Starting the free trial.
- Saving and downloading a promo design. I opened the template window and the editor only. Saving or downloading a quotation (Pro).
- Completed multi-photo and album uploads, video links, drag ordering by touch, HEIC files, and uploads on a slow connection. One single photo upload did work.
- Confirming deletion of a service, package, photo, album or business. I checked the delete windows for a service, photo and album only.
- Guest inquiries (without an account), screen reader software and real phones.
- At 1440 I covered welcome, Go live review, switching, dashboard, inquiries, package form and payment. Calendar, portfolio, verification and promo were driven at 390 only.

