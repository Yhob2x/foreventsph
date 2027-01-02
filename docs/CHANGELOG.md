# Changelog

All significant changes and decisions. Newest first. Dates in Asia/Manila.

## 2027-01-02 - Say the truth about what waits and what is there (WP-9.58)

Owner approved wave 1 of `docs/quality/fresh-eye/PRIORITIZED_REDESIGN_PLAN.md`. No migration; run `npm run build`.

- **Admins:** a support ticket stays under "Needs an answer", in the overview and in the daily email until someone answers it or changes its status. Before, opening it was enough to make it disappear. A ticket set back to Open also waits again.
- **Customers:** when no photo matches but suppliers do, the Work tab shows those suppliers. Before, Home, categories and towns said that nothing was there, although a supplier can be online without photos (BR-001). "For you" keeps its own message.
- **Suppliers:** an inquiry that was opened but not answered stays on "What's next" and in the number on the Inquiries tab. "Mark as responded" or a reply clears it. Inquiries for a past event do not count. The reminder notice (BR-384) did not change.

## 2027-01-02 - Open code items of the audit (WP-9.57)

Owner request: the "Code" rows of the improvement backlog, without stored counts (PE-03). **Has a migration** (back up first), then `npm run build`. It adds the column `own_status` to the calendar dates and fills it from what is saved.

- **Suppliers** put their services and packages in their own order with up and down buttons. Customers see the same order, and a new item goes last.
- **Calendar:** full dates open again when "events per day" is turned off and on with more places. A date the business blocked itself stays blocked, also when it was full at that moment. A range that ends before it starts says so.
- **Photos and payments:** photo errors use plain words, missing permission and a full plan are said together, and another receipt clears the old error.
- **Message form:** all missing or wrong fields show at once.
- **Search:** the Filter panel no longer asks for the date on the Suppliers tab, where the date search stands above the list. Searches with only a date now count in the search report.
- **Account pages:** empty lists look the same everywhere, with the main button inside them. Once there is something in the list, the button is beside the title.
- **Admins:** two payments cannot be confirmed with one reference at the same moment.
- **Daily jobs:** one broken record no longer stops reminders, expiry or new plan limits for the others. The admin overview shows the failure.
- **Removed:** `fetchHealth`, which nothing used.

## 2027-01-02 - Reinstate and publish, and replies mark the inquiry (WP-9.56)

Owner decisions. No migration; run `npm run build`.

- **Admins** can lift a suspension and put the business back online in one step: "Reinstate and publish". The same checks as for Publish apply. "Reinstate only" still keeps it offline.
- **Suppliers:** a reply in Messages marks the inquiry as responded. "Mark as responded" stays for replies outside foreventsPh. The response rate and points do not change: they counted replies already.
- **Decided:** the second factor stays for super admins only.

## 2027-01-02 - Release candidate (WP-9.55)

Owner request: audit, fix, test and prepare the release. **Has a migration** (back up first), then `npm run build`. It adds one index and changes no record. Reports are in `docs/quality/`.

- **Nothing you typed is lost on Back.** With unsaved changes, Back asks first, and "stay" keeps the text. In the message form, Back closes the form and not the page.
- **Messages:** `0917…`, `+63 917…` and `0063 917…` count as the same number for the limits (BR-112) and for a repeated message (BR-120). An email needs a full address. A wrong number is refused before Messenger opens.
- **Phones:** the date search is one button until you need it, and the services of a town are one row.
- **Home:** "New on foreventsPh" comes after the work. For guests, "For suppliers" in the header is outlined.
- **Suppliers:** a refused payment and its reason are at the top of Plan for 30 days. The next step is right for "needs more proof". The photo list says only what matters. Calendar counts are right.
- **Admins:** support shows tickets first, a reinstated business is clearly still offline, and the review page shows the unit of a package price.
- **Customers without a business** see four support topics instead of all.
- **Refunds:** a full refund no longer leaves days of grace when the confirmation was slow.
- **Privacy:** notes on calendar dates are erased together with a deleted business.
- **Search engines:** Contact, Help, Terms, Privacy and sign-in have their own title from the server.
- **Accessibility:** the keyboard focus goes to the result after a search or a removed filter, and counts are read apart from their label.

## 2027-01-02 - One look for every form (WP-9.54)

Owner request. No migration; run `npm run build`.

- **Every text box, list, date box and text area** now has the same height, corners, 16px text, hover and focus color. Before, there were several versions. Labels stand a bit further from their box, help texts are 14px in most forms, and "(optional)" is in a quieter tone.
- **Mistakes** show a warning sign before the red text, and a wrong box stays red while you type in it. Before, the focus color hid it.
- **Checkboxes and choices** are all 20px. File pickers have a real button.
- **Message to a supplier:** Cancel and Send stay in view while the form scrolls, the name takes the full width, and the event part has its own line and heading.
- **New plan on phones:** Back, Create plan now and Next fit on one row.
- **Offer form:** each Remove button says which item it removes to screen readers and is easier to tap.
- **Fixed:** "New categorys" in the admin form for a category.
- **For developers:** the shared look is in `components/ui/field-class.ts`, `components/ui/label-text.tsx` and the `field-error` utility in `app.css`.

## 2027-01-02 - Start time next to the event date (WP-9.53)

Owner request. **Has a migration** (back up first), then `npm run build`. It adds one empty column, `event_time`, to four tables.

- **Forms with an event date** now also ask for the start time, always optional: the message to a supplier, Ask for offers, the event planner (new plan, settings, Use this plan) and the supplier's quotation.
- **Shown** next to the date to the customer, the supplier who got the message or lead, and the admin, and in the Messenger text and the quotation picture. A quotation or plan made from a message takes the time along.
- **Private:** open jobs show the date only, and a published plan has neither date nor time.
- **Not included:** an end time, and a time in the supplier calendar, which counts bookings per day.

## 2027-01-02 - The Calendar tab is on every public profile (WP-9.52)

Owner request. No migration; run `npm run build`.

- **Customers** see the Calendar tab on every supplier's profile. Before, it was hidden until the supplier marked a date. Dates nobody marked say "Not confirmed", and pressing one starts a message about it.
- **New look** of the calendar, for suppliers and customers: one connected month in place of separate boxes, the month and year as its title, the status with its icon in each date, days that passed in grey, Saturdays and Sundays in light blue, today in teal, and the meaning of the colors below it.
- **API:** `has_calendar` is gone from `GET /suppliers/{slug}`; nothing used it any more.

## 2027-01-01 - Calendar on the public profile, and several events a day (WP-9.51)

Owner request. **Has a migration** (back up first), then `npm run build`.

- **Customers** see a Calendar tab on a supplier's profile: the status of each date, month by month. Pressing a date starts a message with that date. This changes BR-097, which said customers never see the list of dates. Suppliers who never marked a date have no such tab.
- **Suppliers who take several events a day** say how many, then add each booking to its date. With one place left the date becomes Limited, when full Unavailable, and it opens again when a booking is taken out. A date the supplier blocked by hand stays blocked, and a full date cannot be marked as free. Without this number the calendar works as before.
- **Privacy:** customers never see notes, the number of bookings or the number of events a day.

## 2027-01-01 - Supplier calendar and search by event date (WP-9.50)

Owner request. **Has a migration** (back up first), then `npm run build`. The migration renames `supplier_unavailable_dates` to `supplier_availability_dates`; dates already marked stay unavailable.

- **Suppliers:** a Calendar page per business. Each date is Available, Limited, Unavailable or not set, with an optional private note. Several dates, a range, weekends or chosen weekdays can be set or cleared at once, after a confirmation. Dates marked unavailable stay that way in such a change unless the supplier ticks otherwise. It replaces "Dates you are not available" under Services.
- **Customers:** "Find who is free on your date" on Home and a date search above the supplier results: date, supplier type, town, event, then Available, Limited or All. By default only unavailable suppliers are hidden, and available ones come first. A date nobody set shows as "Not confirmed", never as available.
- **Supplier cards:** the answer for the chosen date, the lowest package price when one is published, and the two buttons View profile and Message. This changes the owner decision of 2026-12-20 (no price on the card). The message starts with the chosen date.
- **Privacy:** private notes are never in a public answer, the audit log or the search log.
- **API:** `/unavailable-dates` is replaced by `/availability`; see API_DOCUMENTATION §5.32.
- **Not included:** sorting by rating (there are no ratings), a weekly rule that repeats by itself, and availability in the planner's suggestions.

## 2027-01-01 - Help page shows one topic at a time (WP-9.49)

Owner request. No migration; run `npm run build`.

- **One topic at a time** in place of all topics below each other: the page is about a third as long. The open topic is marked in the list.
- **Same addresses:** `/help#...` opens the topic of that answer, and Back returns to the topic before. Search still looks through every topic.

## 2027-01-01 - Sign-in pages as a card on real work (WP-9.48)

Owner request, after Behance. No migration; run `npm run build`.

- **One design** for `/sign-in`, `/supplier/login` and `/supplier/register`: a white card with the logo, the Google button, what the account is for, and the way to the other sign-in.
- **Computers:** the photo of WP-9.46 now fills the whole page behind the card, with the supplier's logo and name. Tablets show the card on grey, phones only its content.
- **Google button:** round like the other buttons, with its text in the middle.

## 2027-01-01 - Supplier cards show album thumbnails (WP-9.47)

Owner request. No migration; run `npm run build`.

- **The photo strip on a supplier card** shows one thumbnail per album, in the order of the profile, instead of the four newest photos, which often came from one album. Photos outside albums follow, newest first. The planner and the monthly rankings use the same photos; rankings are cached and follow when their cache renews.
- **Fewer than four photos** share the full width instead of leaving gray boxes.

## 2027-01-01 - Sign-in page with real work beside it (WP-9.46)

Owner request, after Behance. No migration; run `npm run build`.

- **Computers:** one piece of real work fills the left half, with the supplier's name on it: the newest pick of "Best of foreventsPh", or the newest work while there are no picks. Never by payment. The step "Welcome to foreventsPh" shows it too. Phones and tablets show and load only the form.
- **The form:** a wider Google button, and the way for suppliers stands apart under a line.
- **Fix:** the Google button is in English for everyone. It still followed the visitor's own language.

## 2027-01-01 - Load more in place of endless scroll (WP-9.45)

Owner request. No migration; run `npm run build`.

- The work on Home no longer loads by itself while scrolling. A **Load more** button shows the next 24. Order and filters stay the same.

## 2027-01-01 - Smarter recent searches and misspelled searches (WP-9.44)

Owner request. No migration; run `npm run build`.

- **Recent searches** also keep suppliers opened from the suggestions, with picture, business type and place. The list still holds 5 entries, stays in the browser and is cleared at sign-out.
- **The right spelling is remembered**, not the mistake: "photograpy" becomes "photography" in the list.
- **A misspelled search finds someone more often.** When nobody matches the words as typed, the nearest known word that does find a supplier is searched, also when the first letter is wrong or a business name has one more mistake. The page says "Showing results for …" and offers the typed words. Text that resembles no known word still finds nothing, and no results are made up.
- **Price range:** the Budget filter is a slider with two handles. The two amounts stand below it and can also be typed (`min_price`, `max_price`). Its ends mean no limit: below ₱500 and above ₱150,000. Together they count as one filter with one chip, "₱5,000 – ₱20,000". One package must fit both. Suppliers without prices stay in the list, and so do prices per head while the number of guests is unknown.
- **Header search:** one teal border when it is in use. Before, a second ring stood outside it. The fields in the Filter panel have the same single border.
- **Filter panel:** checkboxes are 20 px and no longer cut off at the panel's edge, and the panel ends above the footer bar, which covered its last option.

## 2027-01-01 - Help page easier to use (WP-9.43)

Owner request. Every answer, its text and its address (`/help#...`) stay the same. Run `npm run build`.

- **Topics to jump to:** a list beside the answers on wide screens that stays in view, a row that scrolls sideways on phones.
- **An answer opened from a link** stands on a light teal ground.
- **Easier to read:** larger questions and answers, darker answer text. The Help window uses the same list.
- **Ask us** is linked at the top, and the form has its own frame.

## 2027-01-01 - Promo Studio templates redesigned (WP-9.42)

Owner request. It has a migration: back up the database, then run `php artisan migrate` and `npm run build`.

- **All 51 templates have a new design**, each with its own layout, in three collections: **Essentials** (25, Free), **Editorial** (13, Pro) and **Signature** (13, Pro). "Made for your trade" and "Seasons" are hidden once they are empty. Which templates are Free or Pro did not change.
- **New choices in the editor:** eight color variations, **Swap sides** (templates that have a second arrangement) and **Black and white photos**.
- **Real details only, as before.** Missing details leave no gap. Long names, texts and prices get smaller and wrap instead of being cut. Without photos there are quiet color panels.
- **Library pictures** show five placeholder photos in place of blurred color. They were generated in Canva for this purpose, and stand only beside "Your business name".
- **Stories** continue the color of the design above and below it.
- **Saved designs stay** and are drawn in the new layouts. Templates an admin has changed keep their name, texts, colors and collection.
- Drawing stays on the server. Canva was used for concepts only; nothing of it runs in the app.
- **Layout fix:** the landscape versions of Gift box and Little thanks leave more room for text, because text can measure slightly wider on Linux than on Windows.
- **Security update:** `spomky-labs/cbor-php` 3.5.0 to 3.5.2, for a published vulnerability. Run `composer install`.

## 2027-01-01 - Fixes from the UX audit, tab bar and app install on phones (WP-9.41)

Owner request. No migration; run `npm run build`.

- **Phones, tab bar:** the main places are at the bottom of the screen. Guests: Explore, Packages, Get offers, Planner, Sign in. Customers: Explore, Plans, Inquiries, Saved, Account. Suppliers: Explore, Profile, Inquiries, Photos, Dashboard (before the business is online: Profile, Services, Photos, Account). Admins have none. A supplier's profile shows its Message button there, from the first screen on, and Topics its own buttons.
- **Phones, install:** from the second page on, a bar offers to install foreventsPh. "Not now" hides it for 30 days. The header menus have **Install the app**. On iPhone and iPad it shows the steps, because Safari has no install button. A long press on the app's icon opens Find suppliers, My plans or Inquiries. Installing needs HTTPS (or localhost).
- **Phones, other:** the topics page has two topics per row, the Work and Suppliers switch, the dots of the hero and supplier names are 44 px targets, and Delete stays in its row in Manage photos.
- **Forms:** every form shows what is wrong under the field, in English, and goes to the first wrong field. Before, about 30 forms showed the browser's own bubble.
- **Supplier profile:** Message supplier is under the business name on wide screens. A full profile pushed it below the first screen of a laptop.
- **Home:** the hero is lower, so work shows on the first screen of a laptop. On phones the third slide has no picture.
- **Header:** between 640 and 1279 px a menu button has the links the bar has no room for (Full packages, About). A long menu scrolls.
- **Town pages** open on suppliers, as their heading says. The Google button is always in English.
- **Same look:** page titles have one size and weight on most pages, and empty states share the grey panel.
- **Accessibility:** the admin logo's name matches its text, and report tables can be scrolled with the keyboard.
- **Test fixes:** two Best of the month tests and one event request test failed from 1 January 2027 on, because of fixed dates.

## 2026-12-31 - Supplier slide of the home hero redesigned (WP-9.40)

- **Slide 2 is a photo wall:** rounded photos in columns that step up and down on white, paler toward the sides, with the supplier's name under each. It replaces the arch-shaped cards.
- **Fade:** the columns fade in from the middle each time the slide comes into view, not with reduced motion. A photo under the mouse turns and gets its full color.
- **Photos:** the "Best of foreventsPh" picks of the admins come first, newest pick first. The newest work fills the other places in the feed's own order, where suppliers take turns. Never paid, never random. An album with a pick does not come again.
- **Category buttons:** each category shows its own photo. Before, a business in several categories gave all of them the same one.

## 2026-12-31 - Admins control the home hero (WP-9.39)

Owner request. No migration; run `npm run build`.

- New admin page **Home hero** (under Promote): add, order and remove the photos of the Welcome slide, turn each slide on or off, and change its headline and text. A preview shows the slides before they are saved. Any admin can use it, and every change is in the audit log.
- Uploaded photos are turned upright and made small on their own. Photos put in `storage/app/public/hero` by hand still work.
- The slides got a second, paler line of pennants, white frames around suppliers' work, and arrows that go round.

## 2026-12-31 - Hero on the home page for guests (WP-9.38)

Owner request. No migration; run `npm run build`.

- Guests see a light hero with three slides at the top of Home. Arrows, dots or a swipe move it; it never moves by itself.
- **Slide 1:** fiesta banderitas with the owner's own photos hanging between the pennants, the headline, **Explore work** and **List your business**. Supplier photos are not used on this slide. Without photos the pennants hang alone.
- **Slide 2:** the newest work of suppliers in arch-shaped cards with their names, each opening the profile, and **See all suppliers**. Same order as the feed, never paid.
- **Slide 3:** the event planner beside an example plan, with **See the planner** and **Ask for offers**.
- **To change the photos of slide 1:** put one to eight JPG, PNG, WebP or AVIF files in `storage/app/public/hero`. They show in name order, the first ones in the middle, after a refresh and without a build. Use upright photos (4:5), about 500 px wide and under 150 KB each.
- Signed-in visitors, searches, filters and other sort orders keep the slim heading.

## 2026-12-31 - Files for the production server (WP-9.37)

Owner request. Nothing is deployed, nothing was bought, and the app itself did not change.

- `infrastructure/` holds everything for one Ubuntu 24.04 server: setup, web server, PHP, database, queue worker, daily jobs, deploy with a way back, encrypted backups and a restore test. The steps for the owner are in `infrastructure/README.md`.
- A GitHub check, "Server setup", builds a throwaway server from these files whenever they change.
- `docs/DEPLOYMENT.md` now points to the files instead of repeating them. Its old Nginx text did not work on Ubuntu 24.04.

## 2026-12-31 - Search shows who a supplier is (WP-9.36)

Owner request. No migration; run `npm run build`.

- While you type, each supplier in the list shows its **profile picture, name, business type and place**. Without a picture there is the first letter; an unknown type or place is left out. Words and categories keep their icons.
- On wider screens a line below the list explains the keys: arrows choose, Enter opens, Esc closes.
- `GET /search/suggestions` also returns `location` and `logo_url` for each supplier.

## 2026-12-31 - Reminders by email and a preview of the profile (WP-9.35)

Step 3 of the self-service audit. **It has a migration:** back up the database, then run `php artisan migrate` and `npm run build`.

- **Emails (BR-382):** the two reminders for a supplier who stopped halfway (go live, send proof) are also emailed, each once. A customer gets an email when a supplier answers an inquiry on foreventsPh: one, until the customer opens the conversation. The email never holds the message itself.
- **Inquiries nobody opened (BR-384):** after two days the supplier gets one notice and one email, once per inquiry and one per day for a business. Inquiries older than seven days, spam and past events are left out. New daily job `inquiries:remind-unanswered`, 09:30.
- **Preview my profile:** the team of a business sees its page as customers will see it, also before it is online, at `/supplier/{slug}/preview`. Nobody else can open it. Nothing is counted there, and photos do not open.
- The texts about emails on My inquiries and the Help page follow this.

## 2026-12-31 - Help page and clearer waiting texts (WP-9.34)

Steps 1 and 2 of the self-service audit (`docs/self-service-audit/`). No migration; run `npm run build`.

- **A help page at `/help`** with a search and answers in 11 groups. Each answer has its own address (`/help#refund`). The Help window and the Contact page link to it. The answers are in `resources/js/lib/help-topics.ts`: change the answer in the same work package as the feature.
- **Small links to the right answer** on ten pages: after sending an inquiry, Ask for offers, Go live, verification, services, photos, leads, plan and both sign-in pages. They open a new tab, so nothing typed is lost.
- **Waiting times:** a profile check usually takes one working day, a verification three. The owner must keep these times, or change the texts.
- Three pages said that no emails are sent. They now say that new offers are emailed, and that answers to an inquiry are not.
- **Inquiry form:** a wrong mobile number or another refused field is explained at that field. The form says that the list holds the places the supplier serves. After sending, it says where the answer can arrive and what to do without one.
- A link to a supplier without packages offers to send a message.
- "Catalog item photos" is now "photos in albums linked to a service", and "Matched leads" is "Customer requests matched to you (leads)".

## 2026-12-31 - Draft terms for plans and refunds (WP-9.33)

- **Owner request:** the draft Terms have a section 8 on price, payment, trial, renewal, cancelling and refunds for plans and featured weeks. It follows what the app does. **The refund rule for a plan is a proposal** that the owner and a lawyer must approve (OD-11): money back when it was paid twice or too much, when the plan could not start, or when foreventsPh stops the plan; otherwise a period that has started is not refunded.
- The draft Terms and Privacy Notice are complete as far as we can write them without a lawyer: age, who owns photos, reviews of decisions, advice before paying a supplier, the reasons for using data, storage abroad, every right of the Data Privacy Act, and more keeping periods. They still say that no lawyer has approved them. The six consent texts were compared with the code, are correct and stay as they are.
- **Owner decision:** `foreventsph@gmail.com` is the privacy contact on the Contact page, the Terms and the Privacy Notice (OD-11).
- The GitHub checks also run the PHP tests on MySQL 8, the database of production (job `test-mysql`).
- The Terms and the About page no longer say that foreventsPh takes no payments at all. The stored consent text is unchanged. No migration; run `npm run build`.

## 2026-12-30 - The remaining fixes from the pre-launch audit (WP-9.33)

**It has a migration:** back up the database, then run `php artisan migrate` and `npm run build`. What was fixed, what was left and why: `docs/pre-launch-audit/15_REMEDIATION_REPORT_2.md`.

- **Payments (BR-232):** a business can send 10 payments in 24 hours. When the supplier gave no reference number, the admin types it from the receipt before confirming. A reference that was used before stops the confirmation until the admin says that both receipts were compared. A withdrawn payment loses its receipt picture. Deleting a business withdraws its open payments.
- **Plan reminders (BR-381):** a paid plan that ends soon is announced 7 days before and on the last day.
- **Emails (BR-382):** suppliers now also get an email when a payment or verification is refused, when more evidence is asked, when their business is rejected, unpublished or suspended, and when their plan ends soon or has ended.
- **Admins get a daily summary** (08:30) of payments, verifications and profiles that wait for a check.
- **Admins can take one package, service, profile picture or cover photo offline** with a reason, without unpublishing the whole business (BR-383). The supplier reads the reason and can ask for a review of a package or service.
- **New admin pages:** All suppliers, with filters for category, town, plan and verification; and Inquiries, which shows where inquiries go and what was marked as spam, without names or messages. The KPI page has sign-ups, the way from a new business to a public one, and paid plans.
- **Suspending an account** can also unpublish its businesses, in one step.
- **Speed:** a phone loads a smaller cover photo. Photos served from Google Drive use a local copy when there is one.
- A page that search engines may not index stays that way after the page has loaded.
- Texts: the plan page lists what Free includes, and a business that is not verified says so in the inquiry form. "Verified" is promised only after our checks. The draft Privacy Notice names more of what is stored. The consent texts are unchanged.
- The Manage photos page no longer moves sideways on a screen of 320 px.
- Two settings that nothing read (`inquiry_rate_limit_*`) are no longer seeded. `npm audit` finds nothing.

## 2026-12-30 - Fixes from the pre-launch audit (WP-9.32)

- **Owner decision (ADR-0011, BR-112):** a signed-in customer may send 5 inquiries an hour, counted per account. Guests may send 30 an hour per internet address, together. Before, 5 an hour per address held for everybody, so people on one mobile network blocked each other. For guests, one email or mobile number may be used 5 times an hour. 3 a day per contact and supplier stays.
- A refusal now says when the next inquiry is possible, and tells a guest at the address limit that signing in helps.
- **The same inquiry sent again is saved once (BR-120):** a double click, or a retry after the connection dropped, gives back the first one. The supplier gets one notice. The same holds for event requests.
- **Ask for offers** cannot be filled in or sent before its lists have loaded. Before, a fast click was refused by the browser although the plan had filled the form. When several lists fail, one Try again loads them all.
- **Privacy Notice (still a draft, OD-11):** it now says that an event request goes to several suppliers, what they see, and when they get the contact details. It said that details go to one supplier only. The consent texts already said this and are unchanged.
- No migration; run `npm run build`.

## 2026-12-30 - Going live needs a profile picture and a cover photo (WP-9.31)

- **Owner decision:** the Photos step of Go live asks only for a profile picture and a cover photo. It replaces the 3 photos of work of 2026-12-26 (WP-9.12). Photos of work are optional and offered on the Review step. The server checks the same two images. No migration; run `npm run build`.
- Until the profile is submitted, the Work tab shows only the Go live card; photos of work are on the Add photos page. A picture may be chosen before the permission box is ticked; ticking it starts the upload.
- "Logo" is now called "Profile picture" where the supplier uploads it.
- The check for a photo another business already uses now also covers profile pictures and cover photos, so automatic publishing still holds such a profile for an admin.

## 2026-12-30 - Fix: "Unexpected error." when adding another business

- The business was saved, but the answer sent `show_address` as null and the page refused it. The new business is now read again from the database before it is sent. No migration.

## 2026-12-30 - Edit profile info shows one section at a time (WP-9.30)

- **Owner request:** the window is no longer one long page. Its sections are tabs: a list at the left on a computer, a row that scrolls sideways on a phone. Pause, add another business and delete business stand together under Manage business. No migration; run `npm run build`.
- The title, the tabs and the Save button of a long form stay in view. Text that is not saved stays when another tab is opened, and that tab gets a dot. Closing still asks first.
- Links to a section (`?edit=contact`) open its tab.

## 2026-12-30 - One template for update emails (WP-9.28)

- **Owner request:** update emails (notices, admin messages to suppliers, Help answers) share one foreventsPh look: the name, the title, the text, a button to the page it is about, and a footer that says not to reply and links to Help. A plain-text version goes with each. No migration.
- **Owner decision:** a confirmed payment, for Pro or a featured week, is now also emailed to the business's members with a confirmed email address. A payment that is not confirmed and a refund stay in-app only.
- **Owner decision:** fewer emails, because all mail goes through one free Gmail account. Emailed notices are now only: new inquiry, new event request lead, proposal accepted, payment confirmed and profile published (suppliers), new proposal (customers), and an answer on a support ticket. Every other notice stays in-app. Help answers to visitors, messages an admin writes to suppliers, password reset and email check are still sent.
- An admin's message is still plain text without a button. The password reset and email check emails keep Laravel's layout.

## 2026-12-30 - Pay with the GCash QR code and send the receipt (WP-4.10)

- **Owner decision:** Pro costs ₱299 a month or ₱2,990 a year (₱399 and ₱3,990 before). A price an admin changed is kept, and a payment already sent or a plan already paid keeps its price (BR-221, BR-226, OD-04).
- **Has a migration:** back up the database, then run `php artisan migrate` and `npm run build`.
- **Pay window, for Pro and a featured week:** the QR code with four steps and "Save QR picture", then the receipt and "Send for approval". The receipt picture is required; the reference number is optional. The choice between GCash and bank transfer is gone: the InstaPay code works from GCash, Maya and bank apps.
- **Admin:** Payments shows "View receipt" next to the reference; opening it is recorded. Confirm and Reject work as before.
- **The QR picture** is uploaded, replaced or removed under Plans by a super admin. It is a private file on the server and is not in the repository. The payment instructions still switch payments on and off.
- **Receipts** are private files for admins who check payments and the business owner. The Privacy Notice says so. How long they are kept is TBD (legal review).

## 2026-12-30 - Photos sent together become one album (WP-9.27)

- **Owner request:** many photos of one event are one picture on the profile, and opening it shows all of them. No migration; run `npm run build`.
- **Manage photos:** with two or more photos chosen, "Put these photos in one album" is ticked. The supplier names a new album or picks one that exists, or unticks it for separate photos. The Go live form is unchanged.
- **Public profile:** an album opens as a window over the profile with its photos in a masonry grid that scrolls down (2, 3 or 4 columns). Pressing outside closes it. Pressing a photo opens it large; Back and Escape return to the album first, at the same place. Albums with one photo and before-and-after albums open in the photo viewer as before.
- **Explore:** an album is one card with its cover and number of photos, and opens over the feed. It takes one turn among the suppliers, is as new as its newest photo, and its views and appreciations are added up. Photos without an album stay single cards; admin picks in Best of foreventsPh stay single photos.
- **The owner's own Work tab** now looks like the public profile: albums as one picture each, then the other work in the same even grid. It listed every photo separately before. Hidden albums say so.
- The public profile grid itself is unchanged.
- **Security updates** for vulnerabilities published 2026-12-26 to 2026-12-28: `egulias/email-validator` 4.0.7 (high), `league/commonmark` 2.12.2 (medium), `nette/utils` 4.1.7 (low). Run `composer install`.

## 2026-12-30 - Photos on Google Drive (WP-9.26)

- **Owner request:** photos are uploaded to local storage first, then moved to Google Drive, and the site shows them from there (ADR-0010). No migration and no new package.
- **`php artisan photos:to-drive`** moves portfolio photos, logos and covers, and deletes each local file only after Drive confirms it is complete. It runs only when called, by hand or by a Hostinger cron job. Photos that fail stay local and are tried in the next run.
- **Photo addresses stay the same.** Google is never contacted by the visitor's browser. A photo without a local copy is fetched from the private Drive folder and kept for up to 7 days.
- **`php artisan photos:from-drive`** brings every photo back.
- Verification proofs and other private documents stay on the server.

## 2026-12-28 - Faster first visit (WP-9.25)

- **Owner request:** make the first visit faster too. No migration; run `npm install` and `npm run build`.
- **Home needs 18% less script before it shows** (290 to 239 kB compressed), About 15% less. On a slow phone (1.6 Mbps, 150 ms delay, slowed processor) Home's main content came at 3.2 s instead of 3.6 s, and About at 2.3 s instead of 2.5 s.
- **Axios is gone.** `resources/js/lib/http.ts` sends the API requests; `@/lib/api` is used as before.
- **Loaded right after the first paint instead of before it:** the Sort menu, the event team pop-up and the Help window. Their buttons hold their place until then.
- When a window cannot be downloaded, the message is a small notice under the header instead of a dialog over the page.

## 2026-12-28 - Faster browsing (WP-9.24)

- **Owner request:** make browsing faster. What pages show is unchanged. No migration; run `npm run build`.
- **Opening a supplier:** pressing the link now asks for the page, its script and its data at the same time instead of one after the other. On a slow phone line (1.6 Mbps, 150 ms delay) 1.9 s became 1.4 s.
- **After a release:** the libraries every page needs are in their own file, which returning visitors keep. They download about 46 kB of main script again instead of 226 kB (compressed). The first visit is not faster.
- **Local development:** `composer dev` turns on opcache, so a request takes about 50 ms instead of 210 ms.

## 2026-12-28 - Pre-launch security audit (WP-9.23)

- **Owner request:** audit 20 security requirements before launch. Report and server checklist: `docs/security/PRE_LAUNCH_SECURITY_AUDIT.md`. No Critical, High or Medium weakness was found in the code. No migration.
- **Fixed:** on a slow server, the answer time of the admin sign-in and the password reset showed which emails have an account. A refused sign-in and every reset request now take at least half a second (`auth.timebox_duration`).
- **Tested for the first time:** parallel payments, refunds, trials and offers on real MySQL 8, and the rights of the production database user. The whole PHP suite now also passes on MySQL 8.

## 2026-12-27 - Launch data (WP-9.22)

- **Owner decision:** a new database opens six towns: Kabankalan City, Candoni, Cauayan, Hinoba-an, Ilog and Sipalay City. They were already open in the owner's local admin. The list stands in `LocationSeeder`; the setting `locations.launch_active_slugs` is gone. Seeding again never opens or closes a town that exists. No migration.
- **`php artisan deploy:check`** also checks that event types, plans, roles and an open town are there. It warns, without failing, while the consent texts are drafts (OD-11) and while there is no super admin.
- **Texts:** the About page and the common questions name the nearby towns.

## 2026-12-27 - Simpler screens (WP-9.21)

- **Owner request:** remove what is not necessary and check the flow. 32 pages were looked at on desktop and phone. No migration; run `npm run build`. No data and no address was removed, so notices and bookmarks still open. "Full packages" stays in the main menu (owner decision).
- **Supplier tabs, six instead of nine:** Work, Services, Inquiries, Promo Studio, Dashboard, Plan. Verification shows until the business is verified; after that "Verified business" beside the profile opens it. Leads, Open jobs and Quotations are pages of the Inquiries tab, whose badge counts both new inquiries and leads. Recognition opens from the Dashboard.
- **Recognition is shorter:** one sentence about privacy and ranking instead of four, no repeated links, recent points closed at first. Visits from shared links stand under the rankings and only when there are any.
- **One small link to the paid plan** on the Dashboard instead of an offer block and a list of what is locked. The Plan tab shows the features once, in the comparison, also on phones.
- **Home:** "New on foreventsPh" is a row of small links, so the photos start on the first screen. Supplier cards no longer say "New on foreventsPh" or "Not yet verified"; the profile still says both, and Verified still shows on cards.
- **Event planner page:** "How it works" is gone; "What is in your plan" says the same.
- **Admin:** one menu entry "Figures" with four tabs (KPIs, Market, Search, Event planner). Search figures stand only in the Search report.
- **Clearer:** the level step says "Profile at least 60% complete". "Profile 60% complete" read like a score that did not match the Dashboard.

## 2026-12-27 - Suppliers help themselves, admins see only exceptions (WP-9.20)

- **Owner request:** audit the whole system against Behance's patterns and reduce admin work. Run `php artisan migrate` (back up the database first) and `npm run build`. The nine audit documents are in `docs/audits/`; start with `FOREVENTSPH_BASELINE_AUDIT.md`.
- **Suppliers** can pause their profile and put it back, mark dates they cannot take, copy a service or package, and add another business. They get one reminder when a draft or a requested proof waits for 3 days. The page asks before typed text is lost. The same photo cannot be added twice.
- **Customers** can filter by event date, and are told when a supplier marked their date as taken. Home has a "New on foreventsPh" row from 4 new suppliers on.
- **Admins:** the overview starts with "Needs attention": refunds asked, ranking jumps, stopped worker or scheduler, failed tasks and jobs. **Automatic publishing** of complete first profiles is a switch for the super admin and is **off**. Publishing is refused when the profile changed after the page was opened.
- **Fairer order:** equal suppliers share first places evenly, prices per person are no longer sorted against prices per event, and featured places follow the search filters.
- **Fixed:** one failing subscription no longer stops the others; deleting an album no longer shows a hidden whole-event package; areas and event types an admin closed are kept when the supplier saves; support files have a limit per person; unpublished posts of an erased business are deleted.

## 2026-12-27 - Content Studio: social media posts from recorded data (WP-9.19)

- **Owner request:** an admin area that makes posts for the foreventsPh Facebook page. Run `php artisan migrate` (back up the database first) and `npm run build`. Design notes: `docs/superpowers/specs/2026-12-27-content-studio-design.md`.
- **Admin, Promote, Content Studio:** choose one of 39 kinds of post, the data and a template; edit texts, colors, type, photos and their crop; review and approve; download PNG or JPG in 1080 x 1080, 1080 x 1350, 1200 x 630 and 1080 x 1920, or a carousel of square slides; copy the caption, hashtags and link; record when and where it was posted.
- **Real data only.** Rankings and figures are read on the server. The browser sends choices, never names or numbers. With too little data the studio says what is missing and makes nothing. Every post keeps its data, how it was counted, the period, the rules and the tie-breaking.
- **What was counted is printed on the picture** and cannot be edited. Words like "best", "most trusted" and "guaranteed" are refused, because views and inquiries do not prove quality. Views and inquiries of one business are never shown on a picture.
- **Businesses must agree first.** Owners find a new choice under Recognition, "foreventsPh posts". It is off until they turn it on. Without it a business is not named or shown. When a business withdraws or is suspended, its posts cannot be approved, downloaded or newly published, and the overview lists them. The wording is a draft until legal review (OD-11).
- **Approval freezes a post:** the picture files, texts and data are stored as they were. A change needs a new approval; a published post can only be copied.
- **Nothing is posted to Facebook automatically.** A planned date is a note for the team. The publication log has room for a Meta connection later, which needs owner approval.
- Ten built-in templates that cannot be changed; admins copy them and change the copy.
- **New permission `content-studio.manage`** for admin and super admin, given by the migration. Every step is in the audit log.
- Photos on all share and promo cards are drawn one pixel larger, which removes a thin white line at their edge.

## 2026-12-27 - Customer support: tickets with replies both ways (WP-9.18)

- **Owner request:** a support center for customers and suppliers, and a support module for admins. Run `php artisan migrate` (back up the database first) and `npm run build`.
- **One system, not two.** The help chat of WP-9.15 already had an inbox, so its tables became tickets. Existing chats of accounts get a number and appear under Support. Visitors without an account keep the chat in Help; admins answer both in one list.
- **Customers and suppliers:** Account, **Support**: open a ticket with a topic, subject, description and up to 3 files, follow its status, read answers and reply. A resolved ticket opens again with a message. A closed one takes no more messages.
- **Admins:** **Customer support** has the numbers, search, filters and sorting. A ticket page has the conversation, reply, internal notes, status, priority, who has it, the person's account and businesses, and the history. Resolving is refused when a message came in that the admin has not seen.
- **Statuses:** new, open, in progress, waiting for customer, waiting for admin, resolved, closed. Opening a new ticket makes it open; an answer makes it wait for the customer; the customer's reply makes it wait for an admin.
- **Private:** internal notes never leave the admin side: not in the API, pages, notices, export or file downloads. Files are kept outside the public folder under random names, checked by content, and downloaded only by the ticket's owner or an admin. Customers do not see which admin answered, the priority or the history.
- **New permission `support.manage`** for admin and super admin, given by the migration. The inbox no longer uses `users.manage`.
- Notices use the existing bell, which admins now have too. One unread notice per ticket and kind. Email goes to the log until a mail provider is chosen (OD-16).
- Erasing an account and the 12-month cleanup delete tickets with their files. The data export lists them under `support_tickets`.

## 2026-12-27 - Plainer words and fewer repeats for first-time users (WP-9.12, WP-1.10)

- **Owner request:** an audit of every role as a first-time user, with fixes. No migration, no new endpoint. Run `npm run build`.
- **New suppliers:** on phones the Go live steps come before the list of "Add ..." rows that asked for the same things. The Verification tab links to the steps instead of repeating the whole form. The card says what happens: a few steps, an admin check, then customers can find you.
- **Verification:** "evidence" is now "proof", with examples. A link may be typed without https://, and text that is not an address is refused before sending.
- **Services and packages:** Hide and Show, Shown and Hidden, instead of Deactivate, Activate, Active and Inactive. "Highest price" replaces "Upper price", also in the server messages. Both forms use the same price labels and mark required fields with a *.
- **Inquiry form:** a supplier that listed no events now offers every kind of event; the list was empty before. Mobile number comes before Email, and the event details are under an "optional" heading.
- The home page says that messaging suppliers is free. "Share work" in the header is now "Add photos", which is what it opens. The new plan form marks its required fields. Back links are easier to tap.

## 2026-12-27 - Go live: photos inside the form, and a clear last step (WP-9.9)

- **Owner feedback:** the form was complicated, and adding photos closed it. Photos are now uploaded in the Photos step. The upload starts as soon as the photos are chosen and the consent box is ticked, and the form stays on the step until the supplier presses Next. Next needs 3 photos.
- **Review** lists every step with its answer and a Change or Add button. While something is missing, the main button leads there instead of a dead Submit button. Optional extras are folded away and can wait until after submitting.
- Next passes over finished steps, so a change from Review leads straight back to it.
- The second "Upload your first photos" box is gone while the form is shown.
- Manage photos and the form share one upload (`use-photo-uploads.ts`, `photo-upload.tsx`). No migration. Run `npm run build`.

## 2026-12-27 - The GitHub repository is public (ADR-0003, OD-17)

- **Owner decision:** `github.com/Yhob2x/foreventsph` is public again and stays public. Anyone can read every pushed file and the full history, so the rule stays: no `.env` files, credentials, personal data or machine-specific paths in commits.

## 2026-12-27 - Go live is a form in steps (WP-9.9)

- **Owner request:** the Go live checklist is now a progress form: Category, Area, Contact, Photos, Review. Each step is filled in inside the card, Next saves it, and the form opens at the first step that is not done. An Email step comes first while the address is not verified.
- Review names what is still missing, lists the good-to-have items and holds **Submit for review**. What the server requires did not change.
- The Photos step leads to the photo page, where the upload form is.
- The same form shows on Work, Dashboard and Verification. No migration. Run `npm run build`.

## 2026-12-27 - Customers can find how to become a supplier

- **Owner feedback:** a signed-in customer saw no way to list a business. The account menu now has **List your business**, and the account overview has "List your business for free" under Start something new. Accounts that are already suppliers do not see them.
- The sign-up page tells a signed-in customer which Google account to choose, and that their plans, saved work and inquiries stay.
- No migration. Run `npm run build`.

## 2026-12-27 - Send inquiry on an offer fills in the form (WP-1.10)

- **Owner request:** Send inquiry on a package or service also fills in a short message, the event of a whole-event package, and the town when the supplier serves only one. The customer can change everything. The date and guests stay empty, and a message the customer wrote stays.
- **Owner request:** for an offer with a price, the budget is a choice made from that price: the starting, middle and highest price, or "Not sure yet". A fixed price is filled in. "Less than" the listed price asks for the amount and says the supplier may suggest something smaller. Without a price, or with a price per person or hour, the budget is still typed.
- The package form says to choose the album before other suppliers can be added.
- No migration. Run `npm run build`.

## 2026-12-27 - Clearer supplier profile (WP-9.17)

- **Owner request:** package prices are teal, and the facts have even spacing. On phones the price stands under "Packages and services". The Behance layout stays: the same 4:3 work grid for any number of works, and stacked buttons on desktop.
- In About, contact links are short addresses under their label, and the box is only as tall as its contents.
- No migration. Run `npm run build`.

## 2026-12-27 - Clearer Full packages page (WP-9.17)

- **Owner request:** packages are bordered cards of equal height, up to four in a row, with the event type on the photo, the organizer's logo and "View package".
- The filters stand in one box, and the price filter shows commas. **List your business** is a button.
- No migration. Run `npm run build`.

## 2026-12-27 - Clearer packages for customers (WP-9.17)

- **Owner request:** a package opened from Full packages shows alone, with a button to see everything from that supplier.
- Packages and services use the full width: larger name and price, included items as a check list in two columns, a larger event photo, and a filled **Send inquiry** button on packages. On a phone the button comes after the details.
- Each service is a card with its category, and says so when no details are listed. The supplier's own list offers **Add a description** on a service without one.
- No migration. Run `npm run build`.

## 2026-12-27 - One package form for every supplier (WP-9.17, BR-380)

- **Owner request:** the package form has five parts: basic information, package type, pricing, what is included, and optional additional details. It is the same for every category. The category only changes the examples and suggestions, kept in one file (`resources/js/lib/supplier/package-templates.ts`). A category without its own set gets general suggestions.
- Three examples for each of the 13 categories, and two for a whole event. An example never replaces text the supplier wrote unless they press **Replace with the example**, and it never fills a price, hours or quantities. **Blank package** starts empty.
- Included items are separate lines: add, edit, move, remove, or paste a list.
- A price can say what it is for: per event, hour, day, person, item, set or trip, or the supplier's own words. "Up to" filters and the comparison with a plan count a price per person for all guests. A price per hour, or in own words, gets no total.
- New optional details: not included, additional charges, duration, delivery, service locations, terms. Customers see them with the package.
- **Preview as a customer** shows the package with the same component as the public profile.
- **Changed rule (BR-380):** customers see a whole-event package only after every asked supplier answered. This also hides packages that are already published while a supplier has not answered. The organizer sees who is pending in the form and in the list.
- A new package needs a category, unless it is a whole event or is linked to a service. Saved packages without one can still be edited.
- Missing fields say so under the field.
- One additive migration, `2027_01_02_100000_add_price_unit_and_details_to_supplier_packages`: run `php artisan migrate` and `npm run build`. Packages cannot be saved before the migration.

## 2026-12-26 - Package examples and price range slider (WP-1.5)

- **Owner request:** a new package can start from an example for its category, or for a whole event. It fills the empty boxes for name, description and inclusions; typed text stays. It never fills a price, number of hours or quantity.
- Common inclusions show as buttons under **What's included**: tap to add, tap again to remove. They also show when editing.
- **Owner request:** with **Price range**, a slider with two handles sits under the starting and upper price. Sliding fills the boxes; typing moves the handles.
- The slider runs from ₱0 to ₱500,000, with small steps for small prices. Exact and higher amounts are still typed.
- Price boxes for services and packages show commas (25,000) after typing, sliding or opening a saved item. An upper price below the starting price is said under the box.
- **Owner request:** the package form is in order: category and whole event, examples, what customers get, price. Cancel and Save stay in view while the form scrolls, also in the service form.
- No migration. Run `npm run build`.

## 2026-12-26 - Suppliers are asked whether they were hired (WP-9.16, BR-115)

- **Owner request:** the day after an event, the supplier gets one notice in the app: "Were you hired?". It opens the inquiry. Several events of one business on the same day make one notice.
- The inbox marks an open inquiry whose event is over with "Event passed", and the opened inquiry asks for Hired or Not hired.
- Each inquiry is asked about once. Left out: closed and filtered inquiries, inquiries without an event date, events more than 7 days ago, and suspended businesses. The notice never names the customer, and no email is sent.
- One additive migration, `2027_01_01_100000_add_outcome_reminded_at_to_supplier_inquiries`: run `php artisan migrate` and `npm run build`. The notices need the scheduler (`php artisan schedule:work` or cron).

## 2026-12-26 - Guests leave a mobile number or email (WP-1.10, BR-114)

- **Owner decision:** an inquiry sent without a customer account needs a mobile number or an email. With only a name the supplier could not reply when the customer did not press Send in Messenger. The form says so before Messenger opens, and the server checks it.
- Signed-in customers still need only their name: suppliers answer them in Messages.
- A mobile number needs at least 7 digits; signs alone are refused.
- Inquiries saved before stay as they are. No migration. Run `npm run build`.

## 2026-12-26 - A featured week costs ₱99 (WP-4.9, OD-07)

- **Owner decision:** ₱99 instead of ₱199 while there is little traffic. It is the price where no admin has saved another one; a super admin still changes it under **Plans**. Weeks already paid keep their amount.
- The text about it on the Plan page is shorter.
- No migration. Run `npm run build`.

## 2026-12-26 - The GitHub repository is private (ADR-0003, OD-17)

- **Owner decision:** `github.com/Yhob2x/foreventsph` is private now. The rule stays: no `.env` files, credentials, personal data or machine-specific paths in commits, because earlier commits were public.
- CI results on GitHub need a signed-in account.

## 2026-12-26 - Pro shows the yearly price first (WP-4.8)

- **Owner decision:** the Plan page and the "Introducing Pro" window show the yearly price first, with the months it saves, the price per day and the monthly price. The dashboard band shows the same without the price per day. "Months free" shows only when the saving is a whole number of months. Prices still come from the database and did not change.
- Plan features start with quotations, saved replies and promo templates, also in the comparison and the dashboard band.
- Checkout still starts at one month for a new payer.
- No migration. Run `npm run build`.

## 2026-12-26 - Fixes after testing the help chat (WP-9.15)

- **Notifications on phones:** the list of the bell opens inside the screen. Its left side was cut off on narrow phones.
- **Help** refuses an email address without a full domain, such as `a@b`, because no answer can reach it.
- No migration. Run `npm run build`.

## 2026-12-26 - Security update of a PHP package

- `nesbot/carbon` 3.16.1 to 3.17.0, for two notices published today (GHSA-5cvh-686p-h46c, GHSA-3hfg-7jjg-93f8): very long date text could keep the server busy.
- No migration. Run `composer install`.

## 2026-12-26 - Full packages is always linked

- **Owner decision, replaces the one of WP-9.13:** the Full packages link in the menus, the footer and the event planner shows also while no package is listed. The page then says so and offers "Plan it yourself". The sitemap still lists it only with a package.
- No migration. Run `npm run build`.

## 2026-12-26 - Help chat answered by an admin (WP-9.15)

- **Help** opens from the footer and the account menus, and on the Contact page. Common questions have ready answers first; under them people write to foreventsPh. A person answers. There is no AI in it.
- **Without an account** a visitor leaves an email address. The chat stays in that browser for 7 days after their last message, and the Help link says when an answer came in. Other browsers never see it.
- **Admin, Support:** waiting chats oldest first, with name, email and business. Answer, or close the chat. A chat with a newer message than the one on screen is not closed. A new question opens a closed chat again.
- **The answer** shows in Help. People with an account also get a notice and an email that says there is an answer. Visitors get the answer itself by email. No email is delivered until a mail provider is chosen (OD-16).
- **Privacy:** chats are deleted 12 months after the last message, and with the account. "Download my data" includes them. The lawyer should review this with the Privacy page (OD-11). The privacy contact on the Contact page is still open.
- **Run `php artisan migrate`** (two new tables: `support_threads`, `support_messages`) and `npm run build`.

## 2026-12-26 - The foreventsPh logo (OD-13, KI-005)

- **Owner decision:** the F mark of concept 1 is the logo. It stands before the name in the top bar, the supplier and admin areas and the offline page.
- The name keeps its spelling, **foreventsPh**, and its charcoal and teal.
- New favicon and app icons: the mark in white on teal. The Facebook preview picture (`public/share-default.png`) has the mark too.
- Share cards, monthly ranking pictures and supplier ranking cards show the mark too, in the accent colour on dark cards. Promo designs show it beside the small foreventsPh credit, in the colour of that text. **Owner decision:** quotations (Pro) get a small grey foreventsPh logo at the bottom right; the logo and name of the business stay at the top. Cached pictures are drawn again.
- No migration. Run `npm run build`. A phone that already installed the app can show the old icon for a while.

## 2026-12-26 - Gaps in event requests, and email notices (WP-9.14)

- **Every supplier declined:** the customer is told once per service, without naming anyone, and sees it on the request. Admins see "Everyone declined" on the request, so they can follow up.
- **One supplier for two services:** a supplier that got the request for one service and also fits another one now counts for both. The second service is no longer shown as "no supplier found".
- **A supplier can back out after its offer was accepted (changes BR-187):** until the event date. The customer is told at once and can accept another offer for that service. The supplier stops seeing contact details it got through the acceptance.
- **Email notices:** new inquiry, new message, new lead, shared contact, accepted offer, publication and verification results for suppliers; new offer, supplier backed out, no supplier found and everyone declined for customers. The email has the same text as the notice and a link; never contact details, messages or budgets.
- **Emails are not delivered yet:** they go to the log until a mail provider is chosen (OD-16). The queue worker must run.
- No migration. Run `npm run build`.

## 2026-12-26 - Ready to announce (WP-9.13)

- **Verified is explained where people see it.** A verified profile says "We checked proof that this business really provides event services. This is not a guarantee of service quality." Supplier cards say "Not yet verified" when that is so.
- **Facebook previews:** a page without a picture of its own shares a 1200x630 foreventsPh picture (`public/share-default.png`) instead of the small icon. `robots.txt` lets Facebook's preview reader in before launch; everyone else stays blocked until `SEARCH_ENGINES_ALLOWED=true`.
- **No links to empty pages:** Event plans, Full packages and Supplier rankings are linked, and listed in the sitemap, only when they have something to show. The rankings page lists only rankings with a supplier on them. The category filter offers only categories with suppliers. A profile without services and packages no longer shows a box that opens empty. The addresses keep working.
- **Server setup guide:** a first install now loads the starting data and creates the admin. Photos stay on the server's own disk, so that disk must be kept and backed up. `php artisan deploy:check` also fails without the starting data or `GOOGLE_CLIENT_ID`.
- Open: the public contact address and the lawyer's review of Terms and Privacy (OD-11).
- No migration. Run `npm run build`.

## 2026-12-26 - An easier start for new suppliers (WP-9.12)

- **Owner decision:** a business needs at least 3 photos before it can be submitted for review. They must be ready and visible to customers; a photo still processing does not count. The server refuses with `422` on `photos`. Businesses already submitted or published are not affected.
- **Go live card:** photos moved to "Needed". "Good to have" now also asks for a service or package with a price, and for the town.
- **Owner decision, replaces the one of WP-9.11:** a supplier can use a personal Facebook profile instead of a business Page. Texts now say "Facebook link". The form says that the link is public and that messages from strangers can land in Message requests. Publication review asks "does this Facebook belong to the business?". In the API, `missing_for_visibility` and `shared_contacts[].same` say `a Facebook link` and `Facebook link`.
- **A Page is optional:** short steps to create a free one are under the Facebook field. A `facebook.com/share/...` link gets its own message that says what to do instead. `@yourpage` and `m.me/yourpage` are now read as the Facebook link.
- **Fewer tabs until the first publication:** Work, Services and Verification. The others appear once the business is published; their addresses keep working. The account menu follows the same rule.
- **`/supplier/register`** says what a supplier gets and what to have ready. `/supplier/login` is unchanged.
- No migration. Run `npm run build`.

## 2026-12-26 - Facebook Pages without a username (WP-9.11)

- **Owner decision:** suppliers get help to make a Facebook Page before launch; a personal profile is still not accepted. Facebook does not always let a new Page choose a username at once, so a Page can now also be added by its number.
- **Accepted:** `facebook.com/yourpage`, `facebook.com/profile.php?id=NUMBER`, `facebook.com/people/Name/NUMBER` and `facebook.com/NUMBER`. **Refused:** links inside a group, with their own message, and links to posts, photos and shared items. Links that worked before still work.
- **Test your Messenger link** appears under the Facebook field as soon as the link can be used, also before saving.
- **Admins are asked to look:** a personal profile can have the same kind of link, so Publication review shows "Before you publish: is this a business Page?" with both links to open.
- The admin warning about businesses that share a Page also finds Pages by number.
- **KPI report:** "No Facebook Page link" counts businesses not submitted yet that have no link.
- No migration. Run `npm run build`.

## 2026-12-26 - Security audit and fixes (WP-9.10)

Report: `docs/security/SECURITY_AUDIT_REPORT.md`.

- **24 findings, all fixed:** 1 High, 5 Medium, 18 Low. No way was found to read or change the records of somebody else, or to switch on a paid plan without an admin.
- **Admin sign-in:** the limit of 10 wrong passwords or codes per account can no longer be skipped. Signing out ends that admin's sessions on every device.
- **Password reset mail** is sent by the queue worker, so the answer does not show which emails have an account. The worker must run.
- **Invites** to a plan stop working when the person who made them loses the right to invite. Open team invites end when a business gets a new owner.
- **Admin review** shows a suspended business of the same owner, also when it was deleted. A suspended business cannot be given to a new owner.
- **Payment references:** letters, numbers, spaces and `- . / # : _` only. The warning about a reused reference ignores spaces, hyphens and words around a long number.
- **Technical limits** per business: 200 services, 200 packages and 500 albums.
- `php artisan deploy:check` refuses more unsafe settings.
- No migration. Run `npm run build`.

## 2026-12-26 - Launch without customer reviews (WP-5.1 parked, OD-14)

- **Owner decision:** foreventsPh has no customer reviews or ratings. One unfair review or a misunderstanding would hurt a new business too much, and the site cannot confirm yet that a customer really hired the supplier.
- Trust comes from the portfolio, admin verification, the factual badges and appreciations.
- Look at it again when the site can confirm a real booking. A business should then see a review, and be able to answer or report it, before it is public. Negative reviews must not be hidden only for being negative.
- A first version exists on the local branch `wp-5.1`, not merged. No code change and no migration.

## 2026-12-26 - One list for a new supplier (WP-9.9)

- **Until a profile is submitted, the Go live card holds every step:** what is needed (email address, category, service area, Facebook Page) with a tick for each finished one, and what is good to have (3 photos, a description, a logo). It is the same list on the Work tab, the Dashboard and Verification.
- The verified email address is now one of the steps, with "Send a new link" in place. The server always asked for it, but the card did not say so.
- The profile checklist, the Verified card and "What's next" about the profile come back after submitting. Waiting customers always show.
- "What's next" asks for photos once, not twice.
- No migration.

## 2026-12-25 - Town pages and guides, market report, opening more towns (WP-5.2, WP-5.4, WP-5.5)

Design: `docs/superpowers/specs/2026-12-25-growth-pages-and-reports-design.md`.

- **A page for each service in a town**, for example "Photography in City of Kabankalan". A town page links to its services with the number of businesses. Search engines get such a page from 3 businesses on (setting `landing_min_businesses`, Q-07), and a town page from 1.
- **Event guides:** admins write them under **Guides**, with a preview, and publish them when ready. A guide ends with real suppliers for its service, town and event type. The public Guides link shows only while a guide is published. foreventsPh brings no guide of its own.
- **Market report** for admins: this period next to the one before, what became of event requests, and which services and towns people ask for without enough businesses. Super admins can download it.
- **Opening another town:** the Locations page shows how far the agreed figures are and which closed towns people search for. Opening one asks for a reason and a clear confirmation, kept in the audit log. No town was opened.
- Public texts name the town while one is open, and say Negros once there are more.
- Migration `2026_12_30_100000_create_event_guides_table` only adds a table.

## 2026-12-25 - Featured weeks (WP-4.9)

Design: `docs/superpowers/specs/2026-12-25-paid-plans-worth-buying-design.md`. Plan: `docs/superpowers/plans/2026-12-25-wp-4.9-featured-weeks.md`. Owner decision: OD-07.

- **A business on Pro can buy a featured week** on its Plan page: one category, one town, Monday to Sunday, ₱199, paid like a plan. The place is held while an admin checks the payment. The category and town need 8 listed businesses first. A super admin changes the price and that number under **Plans**.
- **Fair places:** 3 at the same moment for a category and town, and 2 weeks in any 4 for one owner. Who stands first changes every day; paying more does not change it. Normal results keep their order.
- **A week that did not run is not lost:** when the payment was checked too late, or foreventsPh cancelled the week before its start, the owner chooses another week at no cost or asks for a refund.
- **After the week** the owner reads how many profile views came from it. These views stay out of the rankings, as before.
- **Admins** see the category, town, dates and state on each payment, a filter "Refund asked", a suggested refund amount, and the income from weeks per month. Weeks that suppliers bought are marked on the Featured page.
- Migration `2026_12_29_100000_add_featured_weeks` only adds columns and lets a payment exist without a plan.

## 2026-12-25 - Pro saves work (WP-4.8)

Design: `docs/superpowers/specs/2026-12-25-paid-plans-worth-buying-design.md`. Plan: `docs/superpowers/plans/2026-12-25-wp-4.8-pro-saves-work.md`.

- **Saved replies (Pro):** up to 30 answers a business writes once and uses again in inquiries and leads. Choosing one puts it in the message box with the customer's name; it is never sent by itself. Copy is there for Messenger.
- **Quotations (Pro):** a picture with the business's logo, prices and total, made from an inquiry, a sent offer, a package or nothing. Download or share it. Free can fill one in and see a preview with a watermark.
- **Free trial:** 14 days of Pro, once per business and once per owner. No payment details. It ends by itself, and paying during it loses no days.
- **"Introducing Pro" window** on the dashboard: opens by itself at most once per business, then only from "See what Pro does". It shows the supplier's own photo, logo and numbers.
- **Plan page:** features are grouped as "Save time", "Look professional" and "Know what works".
- After a paid plan ends, replies and quotations stay and can be read and deleted.
- **Privacy:** quotations are deleted 12 months after their last change, and with the business. When a customer's name is erased from an inquiry or offer, it leaves the quotation too.
- Migration `2026_12_28_100000_add_pro_tools_and_trial` only adds.

## 2026-12-25 - Profiles say when a supplier is not yet verified (WP-9.8)

- **Owner decision:** published suppliers that are not verified stay in search results.
- **Added:** their profile says "Not yet verified by foreventsPh" and what Verified means. Search cards do not change.

## 2026-12-25 - Back closes the photo viewer at once

- **Fix:** Back pressed in the first instant after the photo viewer opened could act on the page instead of closing the viewer.

## 2026-12-25 - Fair billing, two plans (WP-4.7)

Owner decisions 2026-12-25 (OD-04, OD-05, BR-233). Design: `docs/superpowers/specs/2026-12-25-paid-plans-worth-buying-design.md`.

- **Two plans:** Free, and Pro at ₱399 a month or ₱3,990 a year with every limit Premium had. Premium is no longer offered; a business that has it keeps it until its end date.
- **No lost days:** a payment always adds its full month or year after the time the business already has, paid or given. Before, changing the plan or the period dropped the days left.
- **Refunds:** a super admin who refunds the latest payment in full can take back the time it paid for. The supplier is told.
- **Payments** shows confirmed payments minus refunds per month.
- **Promo templates by ranking** open only for the top 3 of a list with at least 20 suppliers. Before, any top 10 rank was enough. Designs already made stay.
- The plan comparison no longer lists service areas.
- Migration `2026_12_27_100000_make_pro_the_only_paid_plan` changes only plan values an admin has not edited. API: `GET /admin/payments/summary`, `take_back` on refunds, `take_back_ends_at` on admin payments.

## 2026-12-25 - Search that understands and helps (WP-9.8)

How it works, what was checked and what is open: `docs/SEARCH.md`.

- **Misspelled searches** are put right and say so: "Showing results for photography", with "Search instead for photograpy". An uncertain guess is only asked: "Did you mean …?" Filters stay as they are.
- **Suggestions while typing** in every search box: words, categories and suppliers. An empty box offers recent searches (kept in the browser only) and popular ones.
- **Nothing found** now offers real suppliers from the same search in other places or without the other filters, and related categories.
- **Order:** exact names first, then services, categories, related words and descriptions (BR-091). Suppliers that match equally take turns, day by day (BR-098). Plans still change nothing.
- **Paid places** show only when they match the search.
- **New filter:** suppliers with packages only.
- **Admins:** **Search words** (local words, short forms, misspellings) and **Search report** (what customers look for, what they do not find, what a search leads to).
- **Privacy:** a search gets a random number, so a profile visit or an inquiry can be counted for it. Nothing says who searched.
- One additive migration: table `search_terms`, new columns on `search_logs`. No new packages.

## 2026-12-25 - Last small audit items (WP-9.7)

- **Matching:** a business whose members are all suspended or closed no longer gets leads. The admin page shows "No member can sign in to answer" as the reason.
- **Contact details in notes:** "name (at) gmail dot com" and phone numbers written as words are now hidden from suppliers too, like normal emails and numbers.
- **Guest inquiries** tell the supplier that foreventsPh did not check the contact details.
- **Event planner:** a service with only "Suggested" suppliers, as in a copied plan, still counts as open, so suggestions for it stay.
- No new tables, packages or endpoints.

## 2026-12-25 - Second sign-in step for super admins (WP-9.6)

Owner decision 2026-12-25. It replaces the password-only decision of 2026-12-22 for super admins; plain admins still sign in with a password only.

- **Super admins enter a code** from an authenticator app (such as Google Authenticator) after the password, at every sign-in.
- **Setup comes first:** the next sign-in of a super admin without it opens the setup page, and the rest of the admin area stays closed until it is done. Setup shows eight recovery codes, each good for one sign-in without the phone.
- **Phone and recovery codes both lost:** `php artisan app:reset-admin-two-factor <email>` on the server.
- **Audit log:** turned on, wrong code after a right password, recovery code used, turned off on the server.
- An account that set up two-factor before 2026-12-22 is asked for the code from that same app entry.
- Uses Laravel Fortify and the existing `users.two_factor_*` columns. No migration, new package or outside service.

## 2026-12-25 - Ready for search engines at launch (WP-9.5)

Search engines are still kept out until the owner approves the launch.

- **One launch setting:** `SEARCH_ENGINES_ALLOWED` (default `false`) opens `robots.txt` and the robots tag together, for public pages only. Account, supplier and admin pages stay out. `public/robots.txt` is now answered by the app.
- **Sitemap:** `/sitemap.xml` lists visible businesses, categories and places with at least one business, listed event plans and published "Best of the month" pages. Event plans shared only by link are not in it.
- **Business facts on profiles** for search engines (schema.org): name, town, categories, areas served, pictures and public links. No ratings, phone number or email address.
- No new tables or packages.

## 2026-12-25 - Admins are no longer locked out by others (WP-9.4)

- **Admin sign-in:** wrong passwords sent by someone else no longer keep an admin out of a browser they signed in from in the last 90 days. The password is still needed, and each known browser has its own limit of 10 wrong passwords in 15 minutes.
- **On a new device** during such an attack, resetting the password by email lets the admin in. Browsers known before the reset are forgotten.
- One new cookie, `admin_device`, for admins only: encrypted, and it signs nobody in. No new tables, packages or endpoints.

## 2026-12-25 - Without a connection (WP-9.3)

The offline part of WP-5.3. Push notifications are not part of it.

- **A bar under the header** says "You're offline. Some content may be outdated." while the device has no connection.
- **A link that cannot open its page** now says so. Before, nothing happened.
- **Opening or reloading a page offline** shows a small foreventsPh page with **Try again**, once a visitor has been on the site before.
- Pages and API data are still never stored on the device. No new tables, packages or endpoints.

## 2026-12-25 - Small leftovers of the audit (WP-9.2)

- **Photos:** a large batch no longer stops at 10 photos a minute. It waits a minute and goes on by itself while the page stays open.
- **Album credits:** an invitation links to the album, so a supplier can look before answering.
- **Event plans:** a reminder for someone whose account is suspended or closed goes to the plan's owner.
- **Plan invitations:** a person who signs up as a business returns to the invitation after the welcome step.
- **Google sign-in:** the button fits narrow phones.
- **Page titles** use one format, "Page | foreventsPh". A shared page without its own picture shows the site's icon.
- **Admins:** a search in **Users** is recorded in the audit log, without the name or email that was typed.
- No new tables. API: `album.url` on `GET /supplier/businesses/{supplier}/collaborations`.

## 2026-12-25 - Fresh-eye UX pass (WP-9.1)

The whole site was used as a new visitor, a returning customer, an organizer, a supplier and an admin, and improved where it was unclear. Findings, changes and checks: `docs/audits/`.

- **Customers:** account pages share one menu, and **Your account** opens with new offers, messages and the next event. The request form is now called **Ask for offers**. Filters in use show above the results and can be removed there. Two suppliers or offers fit side by side on a phone. An inquiry's messages start with what the customer wrote.
- **Supplier profile on phones:** the work starts on the first screen, with one **Message** button that stays in view.
- **Suppliers:** put photos in order by dragging, by touch or with the arrow keys; uploads show progress and can be tried again; unread messages show in the tabs and in **What's next**; a suspended business sees why and what to do.
- **Admins:** the overview shows waiting work first, and the next item opens after a decision. A suspended business can be opened in Publication review again. Actions with real effect ask first.
- **Everywhere:** one kind of short message after an action, one date format ("20 Dec 2026"), teal tabs, larger touch targets, and a clear error when a save fails without a connection.
- `GET /me/inquiries` returns the customer's own `message`. The supplier's inquiry and lead lists return `meta.unread_messages`. No new tables, packages or routes.

## 2026-12-25 - Smoother admin review (WP-8.5)

- **Reports** has a search by business or event plan name. It also finds a deleted business.
- **Reports** and **Users** keep their search, filters and page after Back or a reload.
- A downloaded evidence file is named after the business and opens by its type, for example `bloom-studio-evidence.pdf`. Before, every file was saved as `business-evidence` without a type.
- The counts next to the review pages refresh every minute while the admin area is open.
- `GET /admin/reports` takes `q`. No new tables.

## 2026-12-25 - Compare saved suppliers (WP-8.4)

- **Saved suppliers** has **Compare**: tick two to four suppliers and see them side by side, without an event plan. The ticks stay after a look at a profile.
- The comparison shows what each supplier offers with prices, the lowest price first. A supplier without packages shows its services.
- The comparison inside an event plan uses the same table, so it shows the offers too.
- No new tables or endpoints.

## 2026-12-25 - Questions about an offer (WP-8.3)

Customers and suppliers can ask each other questions about an offer before any contact details are shared, as the blueprint promised (§8.5).

- **Customers:** an offer has **Ask a question**. The comparison of offers shows which ones have new messages.
- **Suppliers:** a lead with a sent proposal has **Message the customer**, and the list of leads shows new messages.
- **Private as before:** the supplier does not see the customer's name. Phone numbers and email addresses in the customer's messages stay hidden until the customer shares their contact with that supplier.
- Messages stay open after an offer expires while the request is still open, so a question can lead to a new offer. They close when the offer is declined or withdrawn.
- A message on an offer can be reported like any other message.
- The customer now gets a notice when a supplier withdraws an offer and when an offer expires.
- **Download my data** now has the offers received, their messages and the event plans the person takes part in.
- One additive migration: `2026_12_26_120000_add_offer_messages`. Rule: BR-176.

## 2026-12-25 - Open jobs (WP-8.1)

Owner request: suppliers can look for work themselves, not only wait for a match.

- **Customers:** the event request form has **Get more offers (optional)**, off by default. It lets other verified suppliers apply. Account → Event requests shows how many applied, and **Stop applications** ends it; offers already received stay. An offer from such a supplier says "Applied to your request".
- **Suppliers:** Leads has a switch, **Your leads** and **Open jobs**. Open jobs lists requests for the services the business offers, with filters for service and town, and the places left. Every business can look; a verified, published business can apply with a proposal, free on every plan.
- **Private as before:** a job never shows the customer's name, contact details, notes or event plan. Contact details are shared only when the customer chooses the supplier.
- Five applicants per service, on top of the matched suppliers. A place is taken when the proposal is sent, not when the form is opened.
- Applications do not change the response rate, the points or the response KPIs.
- On a phone, the details of an event request use the full width.
- One additive migration: `2026_12_26_110000_add_open_applications`. One new consent text, still a draft for the legal review (OD-11). Rules: BR-162 to BR-168.

## 2026-12-25 - Full event packages (WP-8.2)

Owner request: a platform for people who offer a whole event and are in charge of all suppliers.

- **Offer:** a package can say that it covers a whole event. The business chooses the event type and an album of such an event. The album's photos and credited suppliers show with the package, and those suppliers are told.
- **Full packages** (`/full-packages`): packages of verified businesses, with filters for event type, town, price and guests.
- **Compare:** Budget in a plan has **Compare with full packages**. Pick a package, tick what it covers, and see how much more or less it costs than your own plan. Nothing is saved or sent.
- **Start the event:** after an inquiry about a full package, the customer can start a plan with the organizer. The customer owns it; the organizer can manage it until the customer removes them.
- **Client events:** My plans shows an organizer the events they run for clients, the next event first.
- The Event planner page explains the three ways: plan it yourself, hire one organizer, or ask several suppliers.
- An inquiry now keeps the exact package that was picked, also when a service has the same name.
- One additive migration: `2026_12_26_100000_add_full_event_packages`.

## 2026-12-25 - Public event plans go live at once (WP-7.3)

Owner decision; it replaces the review before publishing in BR-353 and ADR-0008 §4.

- **Share → Everyone → Publish** puts a plan in Discover Event Plans at once. Nobody has to approve it.
- A plan that an admin took down still needs an admin before it comes back.
- Unchanged: texts with phone numbers, emails or links are refused, visitors can report a plan, and admins can hide a plan or stop an account from publishing.
- Admin → Event plans opens with the newest shared plans, so admins can check them afterwards. It says when a plan waits for review.
- A plan that was waiting for review before this change still waits. An admin can approve it, or its owner can publish it again.

## 2026-12-25 - Fair billing, paid places and small fixes from the audit (WP-7.2)

**Plans and payments**
- **A payment that waits keeps the plan.** When a business sends its payment before the end of the grace days, the plan stays on until an admin confirms or rejects it. Confirmed after the grace days, the paid time starts on that day, so a late check costs the business nothing. The plan page says when withdrawing the payment ends the plan, and a rejection during the grace days says until when to pay again.
- **A changed plan stays a paid plan.** When a super admin moves a paying business to another plan, the period still ends with grace days and can be renewed, at the price of the new plan. A given plan stays given. A plan without a price for the same period (month or year) is refused.
- The business is told in the app when a refund is recorded. A refund still does not end the plan.
- Team members who are not the owner see payments without the receipt number.
- Admins can list ended plans too (**Payments**, Subscriptions, **Show**: All).

**Paid places**
- A place sold for a category or town shows before general places, so they no longer push it out.
- Three places are allowed at the same moment. Places that follow each other no longer count as three.
- Profile views from a paid place count on the supplier's dashboard, but not in "Most viewed" or "Rising" (BR-251). The mark leaves the address once counted, so a copied link counts as a normal visit.

**Suppliers**
- On a plan with a photo limit, hiding or deleting a photo shows the next one the plan had hidden, and the order decides which photos show. The same happens when an album is deleted, or linked to a service. Sorting works above 100 photos. **Move to first** puts a photo in front in one step.
- An iPhone photo that cannot be read says to save it as JPEG. An inquiry without any contact details says so. The profile tabs load only when they are opened.

**Customers and planner**
- A request made from a plan has the services the plan still needs ticked, up to five, without those already asked for in an open request.
- People who share a plan are told when its owner deletes it, or closes their account; they then have 30 days to save what they need.
- An open message thread shows new messages by itself, and screen readers say so. A plan says why a supplier has no **Message** button.

**Admins**
- Verification review links to the profile review. A search for a business that fails says so. Each admin can send ten messages to suppliers an hour. "Too many requests" is a page in our own design. **Payments** no longer scrolls sideways on tablets and small laptops.

API: `plan_held` on `GET /billing`; `ref: featured` on `POST /suppliers/{slug}/views`; `ended_at` on subscriptions; `payer_reference` is `null` for members who are not the owner. **After pulling:** `php artisan migrate` (one new column, `supplier_daily_stats.featured_views`; no data changes), then `npm run build`.

## 2026-12-25 - Launch fixes from the independent audit (WP-7.1)

**Customers**
- The request form uses Manila's date, takes a budget with commas and asks before typed text is lost. After sending, it says where proposals appear.
- When an accepted supplier leaves foreventsPh, another proposal for that service can be accepted.
- Town names on a profile lead to the page of that town.

**Event planner**
- Settings keeps the saved town when the list of towns does not load, sends only what this person changed, and can change the event type. A new plan starts with no event type chosen.
- **Save to plan** on an accepted proposal sets the supplier to Selected and writes the price in the budget, unless a quote is already there.
- Dialogs ask before typed text is lost. A program entry cannot end before it starts, but may pass midnight. Guest files may say "Coming", "Yes" or "Not coming".

**Suppliers**
- **Filtered inquiries:** what the spam check held back can be read and moved to the inbox. Reading it tells the sender nothing.
- The package a customer picked is saved, so "inquiries per package" counts it.
- Uploads get five minutes instead of the short general limit. Unsaved photos, verification files and replies are kept or asked about before they are lost. Each profile tab has its own page title.

**Matching and rankings**
- Matching that runs again gives the place of a supplier that declined to another one. Nobody is asked twice.
- Best of the month counts appreciations by the same account rules as the supplier rankings, and leaves out suppliers an admin took out of the rankings.

**Admins**
- Publication review shows the logo, cover, address, service areas, descriptions, video links, large photos and the people behind the business, with a link to their account. It can search **All** statuses and **Draft**.
- Sign-ins of admins, failed ones too, are in the audit log. The team's activity list still shows names, read from the accounts.
- Payments link to the review page, which exists for suspended businesses too.

**Every page**
- A page that fails shows a way on instead of an empty screen, and a page left open during a release reloads itself once. Screen readers hear the name of the new page. Input borders have more contrast.
- Signed-in people get 300 API requests a minute instead of 60. An `.env` with `API_RATE_LIMIT_PER_MINUTE=60` keeps the old number until it is changed.

API: new `POST /supplier/businesses/{supplier}/inquiries/{inquiry}/inbox`, `?filtered=1` and `meta.filtered` on the inquiry list; more fields on `GET /admin/suppliers/{supplier}`; `GET /admin/suppliers` without a status now includes drafts. No migration. **After pulling:** `npm run build`.

## 2026-12-25 - Launch blockers from the independent audit

- **Shared links open again:** a link shared to Facebook or Messenger leads to the profile or ranking. The page's own security policy had blocked the redirect.
- **Cancelled requests cost suppliers nothing:** a request cancelled before a proposal was sent no longer counts for the monthly lead cap or the response rate. Admins can still reject a cancelled request as spam.
- **Renamed businesses are looked at:** when a published business without the Verified badge changes its name or Facebook Page, admins get an automatic content report. The business stays online meanwhile. The "possible duplicate" warning also finds the same or a similar name.
- **Sign-in inside Facebook and Messenger:** the sign-in page explains how to open it in Chrome or Safari, with a **Copy link** button.
- **No promise of emails:** customer pages say that foreventsPh does not send emails yet and that answers appear on the site.
- **Suspended businesses** no longer see customers' names, email addresses or mobile numbers in inquiries and leads; phone numbers and addresses inside messages are masked. Everything returns when the business is reinstated.
- **Team activity** stores ids, not names or email addresses, and a deleted account's team invites are removed. Entries written before this change are not rewritten.
- **`php artisan deploy:check`** fails on unsafe production settings: debug mode, cookies without HTTPS, a missing hash key, or trusting every proxy. `.env.example` no longer suggests `TRUSTED_PROXIES=*`.
- No migration. **After pulling:** `npm run build`.

## 2026-12-25 - A visual event planner (WP-6.8)

- **Every plan has a picture:** a supplier's photo from its inspiration board, with credit, or paper flags in the event's own colors. The date shows as a calendar page.
- **Overview:** progress as a ring, budget and guests as bars with every value written out, chosen suppliers as photos and open services as buttons that lead to suggestions for that service.
- **Less text:** the timeline shows each day once, budget items without an amount are small buttons instead of rows of "Not set", and services without a supplier share one line. Tabs, services, event types and files have icons.
- **New plan:** the event type and the services are chosen from picture tiles.
- **Shared plans and Share:** timeline and event day as lines side by side, the planned budget as bars, and "Always shared" next to "Never shared".
- Fixed: the reply, status and role menus took a full line of their own on desktop.
- API: `GET /me/event-plans` also returns `colors` and `cover`. No migration. **After pulling:** `npm run build`.

## 2026-12-25 - Event organizer (WP-6.2 to WP-6.7, ADR-0009)

- **Every event type:** weddings, birthdays, debuts, christenings, anniversaries, graduations (new), corporate and other events each start with their own checklist, dates and budget lines. A plan can also note its venue, style, setting, colors and the services it needs, or start empty.
- **Event day:** a program with times, places and the person in charge, also past midnight. A published plan shows the times and titles only.
- **Budget:** quoted amounts and payments people write down. The payment status and what is still to pay follow from them. foreventsPh takes and checks no payments.
- **Guests:** a private list with seats, replies, food needs, tables and arrivals, and CSV import that names the wrong rows. We never message guests.
- **Documents:** quotations, contracts and receipts on the private disk (PDF, JPG, PNG, WebP, DOCX, XLSX; 10 MB each, 100 MB per plan). Every download is authorized and audited. No virus scan.
- **Proposals in the plan:** ask for proposals with the plan's details filled in, compare them and save a supplier to the plan. Suppliers do not learn about the plan. Proposals can now say what is not included, whether the supplier is free on the date, and show up to six photos of their work.
- **People:** "Can manage" lets somebody invite and remove editors and viewers. Only the owner makes administrators, shares or deletes the plan.
- **Admin:** Event types → **Starter lists** changes what new plans of a type start with, or puts the standard lists back.
- One independent review found 1 high (a wrong sentence in ADR-0009), 3 medium and 6 lower points; all are fixed. Results and limits: `docs/qa/EVENT_ORGANIZER_COMPLETION.md`.
- **After pulling:** `php artisan migrate` (six additive migrations), `php artisan db:seed --class=EventTypeSeeder` (adds Graduation), `npm run build`. Backups must include `storage/app/private`.

## 2026-12-25 - Event planner, Discover Event Plans and "Use this plan" (WP-6.1, ADR-0008)

- **My plans:** customers plan a wedding with a checklist, budget, suppliers, inspiration board and timeline, alone or with people they invite as editor or viewer. Only a title is needed to start. Dates follow the event date until someone sets them.
- **Suppliers in a plan** are references with a private status and notes. "Selected" is a note, not a booking. **Add to plan** is on supplier profiles and photos. An inquiry sent from a plan marks the supplier as contacted; the supplier does not see the plan.
- **Recommendations** explain why each supplier fits. Weights are set by admins. Paid plans, views, likes and copies do not count, and paid places are shown apart with their label. Search and rankings are unchanged.
- **Publishing** shares a fixed version the owner previews and agrees to: unlisted at once, public after an admin approves it. It never includes the event date, people, notes, spending, payments or inquiries.
- **Discover Event Plans** (`/event-plans`) and **Use this plan:** makes an independent copy with new dates and rechecked suppliers. Later changes to the original never reach it.
- **Admin:** Event plans (review, hide, restore, stop someone from publishing), reports on plans, and an Event planner report with CSV export.
- Supplier profile, photo viewer, inquiry form, content reports, account export and the daily purges know about plans. Weddings are the only event type for now.
- **After pulling:** `php artisan migrate` (additive), `php artisan db:seed --class=PlatformSettingSeeder`, `npm run build`. The scheduler sends plan reminders at 08:00.
- Two security reviews and a UX audit are done; no critical or high finding is open. Results, tests and limits: `docs/qa/EVENT_PLANNER_COMPLETION.md`.

## 2026-12-25 - A fuller About page

- `/about` explains how foreventsPh works in four steps for customers and four for businesses, what "Verified" and "Featured" mean, who sees contact details, and answers common questions. The wording follows the business rules and was reviewed for plain language (2026-12-25); it now also says that a supplier who gets a direct inquiry sees the contact details the customer entered. No migration. **After pulling:** `npm run build`.

## 2026-12-25 - The Team page is removed

- Suppliers have no Team page or tab any more (owner decision), so nobody can invite editors in the app. The plan comparison and plan notices no longer mention team size. No business had an editor or a waiting invite.
- The server side stays: the team API, the editor role, invite links and the plan limit `team.max_members`. An accepted invite and the two team notices now open the business's own pages.
- No migration. **After pulling:** `npm run build`.

## 2026-12-25 - Facebook Page and website open from the supplier's own profile

- Both rows on the supplier's own profile are links that open in a new tab; they were plain text. No migration. **After pulling:** `npm run build`.

## 2026-12-25 - Suppliers see how Free, Pro and Premium differ

- **Plan page:** each plan has its own look (Free plain, Pro teal outline, Premium charcoal) and a table compares every feature, with the supplier's own plan marked. On phones each card lists what is and is not included. Suppliers also read what their current plan includes.
- The list now also names top work and inquiries per package, the CSV download and matched leads, which the plans already gave. A featured place is marked "paid separately": Premium only makes it possible.
- A plan label shows next to the business name on the supplier's own pages. Customers never see it.
- Prices, limits and ranking are unchanged. `GET .../billing` also returns `limits.leads_matching` per plan. Design: `docs/superpowers/specs/2026-12-25-plan-comparison-design.md`.
- No migration. **After pulling:** `npm run build`.

## 2026-12-25 - Faster pages before launch (branch `optimize-production`)

Measured with made-up volume data (600 suppliers, 14,400 photos, 60,000 appreciations) on a throwaway MySQL 8. What pages show is unchanged.

- **Supplier rankings:** the top list took 17 s without its cache, now 0.8 s; the rankings hub 0.5 s, now 0.2 s. The supplier's own Rankings tab did not finish in 90 s, now 1.5 s. The counting rules are the same.
- **Supplier list and search** (`GET /api/v1/suppliers`): 256 ms, now 45 ms.
- **Photos appear sooner.** Home, category, town and supplier pages name their first API requests in the HTML, and Home its first picked photo, so the browser fetches them while the scripts load. The first photos in a row are sent before the ones further down. Main content on a slow phone line (1.6 Mbps): Home 4.4 to 4.0 s, supplier page 3.8 to 3.7 s, category page 4.8 to 4.6 s. On a normal mobile line all three are under the 2.5 s target (Home 2.5 to 2.2 s).
- `docs/DEPLOYMENT.md` (draft): browser cache for photos, better compression, OPcache and MySQL memory settings.
- No migration. **After pulling:** `npm run build`.

## 2026-12-25 - Status documents match the code again

- Documents only. The roadmap overview shows Phase 4 as mostly built, and old Phase 0 and 1 rows show their real result. `HANDOFF.md` no longer calls merged branches unmerged, and its lost launch section (§6) is back with today's open decisions. `IMPLEMENTATION_STATUS.md` is marked as a Phase 0 and 1 record.

## 2026-12-25 - Teal replaces blue as the brand color

- The accent is teal `#0F766E` instead of blue `#0057FF` (owner decision, ADR-0005 amended): buttons, links, selected items, focus ring, charts, the "Ph" in the wordmark, the browser and app icons. Darker teal `#115E59` for hover and text links. Layout, spacing, type and features are unchanged.
- Pictures the site draws (supplier share cards, ranking cards, the website ranking badge) use teal too and are drawn again on their next request. Copies already shared elsewhere stay blue.
- The selected **All** and **For you** chips on Home, and the current page in the top bar (Explore or About, with its underline), are teal instead of charcoal (owner request).
- Promo Studio templates and the color choices suppliers pick from keep their own colors, including Blue.
- No migration. **After pulling:** `npm run build`.

## 2026-12-25 - A password reset also closes open admin pages (branch `admin-reset-ends-sessions`)

- After an admin's password reset, their other sessions could no longer load data or change anything, but could still open admin pages without data. Now those pages go to the sign-in page too.
- Admins who are signed in when this is installed must sign in once more. Suppliers and customers stay signed in.
- No migration and no build.

## 2026-12-25 - Remaining security audit findings (branch `audit-findings`)

- **Pages only load code from this site and Google's sign-in script** (Content-Security-Policy). Photos, videos, HEIC conversion and Google sign-in work as before. A new outside source must be added in `SecurityHeaders`; every browser test fails when a page breaks the policy. Pages also give up the camera, microphone, location, payment and USB.
- **Shorter Google sign-ins:** 30 days instead of 400. Signing out on one device now signs the account out on all its devices; Account settings says so.
- **Google sign-in** no longer opens an account whose email differs only by accents, which MySQL treats as the same. The person is asked to contact support.
- `GET /api/v1/health` no longer shows the environment name (`environment`), and writes its test file at most once a minute.
- The 4 npm advisories in build tools are gone (newer `glob` for `workbox-build`). CI now also runs `composer audit` and `npm audit`, so it can fail when a package gets a published vulnerability.
- `docs/DEPLOYMENT.md` describes one app on one address, with `SESSION_DOMAIN=null` and `IDENTIFIER_HASH_KEY` in the launch checklist. The server parts are still an untested draft.
- No migration. **After pulling:** `npm install`, then `npm run build`.

## 2026-12-25 - Stricter admin sign-in, and one IPv6 connection counts as one visitor (branch `admin-sign-in-hardening`)

- **Admin sign-in (BR-313), still without two-factor:** an admin is signed out after 30 minutes without a request. "Remember me" no longer exists for admins, and cookies from before stop working. Suppliers and customers stay signed in as before.
- After 10 wrong passwords in 15 minutes for one account, from any number of addresses, that account cannot sign in until the 15 minutes are over, even with the right password. Before, only attempts from one address were limited.
- A new admin password needs at least 12 characters (was 8). Existing passwords keep working until they are changed.
- **IPv6:** one connection can use a whole block of addresses (/64). View counts, all limits per address, the hourly inquiry limit and the check for repeated reports now count that block as one visitor. IPv4 is unchanged.
- No migration. **After pulling:** `npm run build`.

## 2026-12-25 - Browser tests pass on GitHub again (branch `e2e-inquiry-limit`)

- Every GitHub Actions run on `main` had failed since 2026-12-24 18:04 on one browser test (E2E-13, phone). One address may save 5 inquiries an hour, and the desktop and phone tests together save 6. The phone tests now visit from their own address.
- Tests only: the app and its limit are unchanged. No migration and no build.
## 2026-12-25 - Loading shapes on every page (branch `skeleton-loading`)

- While a page loads, it shows grey shapes in the layout of the content that is coming, with a soft moving light. Before, many pages showed one line of text and then jumped. With reduced motion on, the shapes stand still.
- A new page, sort or filter keeps the earlier results on screen, dimmed, until the next ones arrive. Results of one business never show under another.
- A failed refresh no longer removes what is already on screen. Failed loads offer **Try again**, now also in topics, the supplier welcome page, the notification menu and the admin matching limits.
- The team invite page called every error an invalid link. Now only a link that really does not exist says so; other errors offer **Try again**.
- Featured suppliers and Editor's picks load beside the supplier results and appear together with them. If they fail or hang, the results show without them after a short wait. Labels and order are unchanged.
- Photos that cannot load show a quiet grey block on more pages.
- Until the scripts arrive, a page shows its top bar instead of a blank screen, and after 10 seconds a message with a link to reload.
- The footer appears together with the content above it.
- No API change and no migration. The Home, category and location pages get a little more data from the server (`hasPicks`, `category`, `location`). **After pulling:** `npm run build`.

## 2026-12-25 - Database rights that protect the audit log, ready for hosting (branch `audit-log-grants`)

- **O-14 (BR-312):** `database/production/app-user-grants.sql` writes the rights of the database user that the live app will use. That user can add to and read the audit log, but not change, delete or empty it. Until now only the app's own code prevented that.
- **Not in force yet.** There is no server. The script is run there once hosting is approved, and again after every migration that adds a table. The steps are at the top of the file.
- The live app needs two database users: one for the running app and one for migrations. The deployment draft no longer allows a single user for both.
- Nothing changes locally: no migration, no build, and the local database user keeps its rights.

## 2026-12-25 - "Direct inquiries" is no longer a plan setting (branch `direct-inquiry-entitlement`)

- **O-13:** the plan editor had a "Direct inquiries" switch that did nothing. It is gone. Direct inquiries stay open on every plan, also Free (BR-110, BR-235), exactly as before.
- `GET /supplier/businesses/{supplier}/entitlements` no longer has `features.inquiries_direct`.
- **After pulling:** `php artisan migrate` (deletes the feature `inquiries.direct` and its value on each plan; nothing else), then `npm run build`.

## 2026-12-25 - Requests stuck in matching finish by themselves (branch `stuck-matching`)

- **O-12 (BR-161):** an event request whose matching job failed or was lost is now matched again every hour, until it succeeds or the event date passes. Before, it stayed in "matching" until an admin opened it and ran matching again.
- Requests that were matched and found nobody get no late leads from this. An admin can still run matching again for them.
- One request that keeps failing does not hold up the others; the error is in the log each time.
- This needs the Laravel scheduler to run (`php artisan schedule:run` every minute on the server, `php artisan schedule:work` locally). By hand: `php artisan event-requests:match --stuck`. No migration and no build.

## 2026-12-25 - A pause after a declined album credit (branch `credit-cooldown`)

- **O-11 (BR-070):** a supplier that declined or left a credit on an album cannot be asked again for that album for 30 days. Before, the album owner could send the request again at once, with a notice each time.
- Removing the declined credit and inviting again does not get around it. The owner reads the date from which they can ask again.
- A request that the owner takes back and sends again before it is answered (to correct the role, for example) still works, but sends no second notice within 30 days.
- Another album is another event and is not affected. No migration and no build.

## 2026-12-25 - Feed turns in every order, Best of per category (branch `feed-fairness`)

- **O-10 (BR-100):** suppliers now also take turns in the "Most appreciated" and "Most viewed" feed orders. Before, one popular supplier could fill the first screen. First comes every supplier's most liked photo, from the highest count down, then everyone's second. Photos nobody appreciated or viewed yet come last. The default order is unchanged.
- **O-10 (BR-101):** "Best of the month" also has a list per category: the top three suppliers, one work each. Before, a category with many photos could fill the whole top 10. A supplier counts in its main category only. A category with appreciated work from fewer than three suppliers has no list.
- The admin page previews these lists, and publishing freezes them together with the top 10. Suppliers on a category list are told their place. The overall top 10, the share picture and the recap caption are unchanged. Months already published keep only their top 10.
- A category that is on a published list can be deactivated but not deleted. Its list is then hidden.
- **After pulling:** `php artisan migrate` (new column `monthly_ranking_entries.supplier_category_id`), then `npm run build`.

## 2026-12-24 - Retention periods and the daily purge (branch `data-retention`)

- **O-09 (BR-291):** the proposed retention periods are now enforced by a daily job, `retention:purge`. Before, guest inquiries, event requests and the data of deleted businesses were kept with no end date.
- **12 months after the event:** inquiries, their messages and event requests are made anonymous: names, contact details, texts, the link to the account and the hashed IP address go. This includes guest inquiries and inquiries a supplier kept after the customer deleted their account. An inquiry without an event date counts from the day it was sent. Dates, town, numbers and proposal amounts stay for statistics. Customers no longer see these in their lists.
- **30 days after a business is deleted:** its contact details, texts, services, packages, promo designs, team invites, verification notes and photo files are erased. The name and payment records stay. Verification documents keep their own 90-day rule.
- Session rows of erased accounts are deleted.
- An open report postpones the erasure until it is decided. `--dry-run` only counts. Each run that erased something is in the audit log, with counts only.
- The draft Privacy Notice, the delete-account text and the delete-business text say this.
- **The legal review (OD-11) still has to confirm the periods.** Content reports, audit logs and payment records have no period yet.
- **After pulling:** `php artisan migrate` (`event_requests.customer_user_id` may be empty; new column `suppliers.purged_at`), then `npm run build`. Nothing is erased until the scheduler runs or someone runs the command. **Erasing cannot be undone.**

## 2026-12-24 - One lead per owner (branch `one-lead-per-owner`)

- **O-08 (owner decision, BR-160):** one person may still own several businesses in the same category, but for each requested service only one of them receives an event request. Before, three businesses of one owner could take three of the five places. The place goes to the owner's highest-ranked business that is under its monthly cap; the places this frees go to other owners.
- Businesses of one owner with different services each still get their own lead. Sharing an editor does not matter, only the owner does.
- **Suppliers** who own more than one business read this on the Leads page. **Admins** see "Another business of the same owner has this request" as the reason in the request's list of matched suppliers.
- Leads already sent stay. No migration; after pulling: `npm run build`.

## 2026-12-24 - Plans and refunds need a super admin (branch `finance-permissions`)

- **O-07 (owner decision, BR-237):** only a super admin changes plans, prices, limits, the payment instructions and the grace days, records a refund, and gives, changes, extends or ends a plan by hand. Before, every admin could. This is what blueprint §3.1 already said about plans.
- **Admins** still see payments and subscriptions, and confirm or reject payments. The Plans page and the buttons they cannot use are hidden, and the Payments page says who can do the rest.
- New permission `payments.adjust`; `plans.manage` moves from `admin` to `super_admin`.
- **After pulling:** `php artisan migrate` (moves the permissions; no table changes), then `npm run build`. An install that has only plain admins needs a super admin first: `php artisan app:create-admin {email} --super`, with an email address that has no account yet.

## 2026-12-24 - Reasons for featured places and Best of the month (branch `placement-reasons`)

- **O-06 (owner decision, BR-256):** scheduling a featured place needs a written reason, and a payment reference or the choice "No payment for this place". Ending one early needs a reason. The Featured page lists the payment reference. Places scheduled before this change show "None recorded".
- **O-06 (BR-310, BR-316):** leaving a photo out of a month's Best of list, and unpublishing a month, need a reason. Counting a photo again does not.
- **Suppliers are told in the app:** when they get a featured place and why one ended early; when a photo is left out or counted again; and when a published month is taken down, published again, or published again without them. Before, a published list could change without a word. Suppliers read the reasons, except the one for scheduling a featured place, which only admins see.
- **After pulling:** `php artisan migrate` (one new column, `featured_placements.payment_reference`), then `npm run build`.

## 2026-12-24 - Limits after a downgrade (branch `downgrade-limits`)

- **O-04 (owner decision, BR-062):** when a plan ends or its limit is lowered, service areas over the limit are hidden like photos. Customers do not find the business in those places, and event requests from there are not sent to it. Nothing is deleted; they come back on upgrade, or when the supplier removes another place. The base town stays first, then the places added first.
- **O-04 (owner decision, BR-032):** editors over the plan's team size stay on the team but can only view. Owners and the editors who joined first keep working.
- **Suppliers** see which places are hidden in the profile editor, "view only" in the Team tab, and a line on top of every supplier page when they can only view. The cancel question and the "Your plan ended" notice say what changes.
- **Admins** are asked first when they lower the photo, service area or team limit of a plan. The service area limit cannot be 0, because that would take every business on the plan offline. Opening or closing a place chooses again which places count.
- **After pulling:** `php artisan migrate` (one new column, `supplier_service_areas.hidden_by_plan`), then `npm run build`. Service areas of a business that is over its limit today are not hidden by the migration, but the next time its plan, its places, its base town or a photo or service area limit of the plan changes. The team rule applies at once: on the Free plan, which has room for the owner only, every editor becomes view only.

## 2026-12-24 - Only real replies count (branch `responded-count`)

- **O-03 (owner decision, BR-275):** the response rate counts an inquiry as answered only when the supplier replied in Messages. "Mark as responded" stays as the supplier's own note and still tells the customer, but no longer counts. Leads count as before: a sent proposal.
- Unanswered inquiries that cannot be answered in Messages no longer count against a supplier: guest inquiries, and those from accounts since closed or suspended.
- **O-03 (BR-343):** inquiry points need a reply in Messages: 10 within 24 hours, 5 later. The button alone earns nothing. The weekly cap of 50 already existed. Points already earned stay.
- **KPI report:** the median first response uses the first reply in Messages instead of the button.
- **Suppliers** read on each open inquiry that only a reply in Messages counts, also when they answered in Messenger, and on a guest inquiry that it does not affect their response rate.
- The last 90 days are recalculated with the new rule: an inquiry that was only marked as responded and then closed now counts as unanswered.
- No migration. **After pulling:** `npm run build`. Response rates change at the next nightly run, or right away with `php artisan suppliers:refresh-views`.

## 2026-12-24 - Leads take turns among good profiles (branch `lead-rotation`)

- **O-02 (owner decision, BR-155):** when more suppliers match an event request than can receive it, a completeness of 80 and above now counts as equal, and activity means "active in the last 30 days" instead of the exact date. Among equal suppliers the one with the fewest leads in the last 7 days goes first. Before, one more point or one newer day sent every lead to the same few suppliers.
- Unchanged: who is eligible, guest fit and price before profile, 5 suppliers per category, 20 leads a month, and paid plans never change the order. Supplier search order is unchanged. Leads already sent stay.
- No migration and no build needed. A long-running `queue:work` worker needs a restart; `composer dev` does not.

## 2026-12-24 - Penalty reasons and review requests (branch `penalty-reasons`)

- **O-05 (owner decision, BR-316):** a supplier reads why on the dashboard when a business is rejected, unpublished or suspended, a photo or badge is removed, or it is left out of rankings. A suspended person reads why when they try to sign in with Google.
- **New notices:** badge removed or given back, left out of rankings or back in, account reinstated, review request answered. The person whose message is removed reads the reason in the notice.
- **O-05 (owner decision, BR-317):** the owner, or the suspended person, can ask for one review of each decision, also while suspended. A rejected submission is changed and submitted again instead.
- **Admin:** new page Review requests with a waiting count. Undo the decision on its own page, or keep it with an answer. Dialogs now say who reads the reason. A content report asks for two texts: a note for admins and a reason for the supplier or sender.
- Reasons written before this change stay hidden, because they were written for admins only.
- **Fixed on the way:** removing the same badge or excluding the same supplier twice is refused instead of recorded again.
- **After pulling:** `php artisan migrate` (one new table, `moderation_actions`; nothing existing changes), then `npm run build`.

## 2026-12-24 - Owner-only contact details and duplicate warning (branch `owner-only-contact`)

- **O-01 (owner decision, BR-030):** only an owner can change the business name, profile link, public email, phone, website and social pages. Editors see these fields as read-only and keep editing the rest, the address included.
- **O-01 (owner decision, BR-031):** Verification review and Publication review warn an admin when another business has the same Facebook Page or public phone, and say when both have the same owner. The warning blocks nothing.
- This closes O-01. No migration. **After pulling:** `npm run build`.

## 2026-12-24 - Verified badge is checked again after a rename (branch `verified-recheck`)

- **O-01 (owner decision, BR-029):** when a verified business changes its name or Facebook Page, it goes back to admin review and the Verified badge is hidden until an admin approves. Letter case, spaces and another address of the same Page do not count.
- **Suppliers:** a warning next to both fields before saving, and a notice to the whole team that names who made the change.
- **Admin:** the business returns to Verification review with the last verified name and Page next to the current ones.
- **Admin:** approving is refused when the name or Page changed after the page was opened. A button opens the earlier submission with its evidence.
- **Fixed on the way:** a profile edit locks the business first, so it cannot slip past a decision made at the same moment. Facebook links that resolve to another Page (`/page/../other`) are refused.
- No migration. **After pulling:** `npm run build`.

## 2026-12-24 - Full-system quality audit (branch `full-system-quality`)

Report with every finding, evidence, measurements and open decisions: `docs/audit/2026-12-24-full-system-quality-audit.md`. No new migration, no product rule changed.

- **Privacy and sign-out:** private data of the last user is cleared when a session starts, ends or changes in another tab. A form never keeps one person's details for another. A failed sign-out says so. Unsaved work is asked about before signing out.
- **Security:** rate limits on inquiries (per supplier) and messages hold against parallel requests; password reset is limited per connection; links with a user name, password or port are refused; a suspended business's photo files stay offline. `spomky-labs/pki-framework` 1.6.5 fixes an advisory.
- **Admin:** a repeated payment reference is shown before confirming. Search and filters on payments, review queues and the audit log. Closing a category or place says how many suppliers go offline. "Not showing" marks a placement visitors cannot see. Pending payments have a count.
- **Suppliers:** renewing starts at the interval and price already paid. Typed proposals, albums, services and packages are asked about before they are lost. Clearer upload, limit and plan messages. Compact header on phones.
- **Visitors:** a phone profile shows the work sooner and keeps the Message button in reach. Focus, keyboard and announcement fixes across dialogs, tabs and menus.
- **Fairness:** saving a profile without a change, or a visit to an old photo, no longer counts as new activity or points.
- **Speed:** the home feed takes about 100 ms instead of 470 ms with 14,400 photos on MySQL 8. Visitors no longer download admin and supplier pages in the background.
- **Fixed for MySQL 8:** migration `2026_12_22_150000` can be rolled back. The PHP suite now passes on MySQL 8 as well as SQLite.
- **After pulling:** `composer install` and `npm run build`.

## 2026-12-24 - System integrity and fairness audit (branch `integrity-audit`)

Report: `docs/audit/2026-12-24-system-integrity-fairness-audit.md` (six read-only audits; no CRITICAL finding). No migration, no API shape change, no frontend change.

- **Lead order:** exact-town coverage no longer ranks above province-wide coverage. Listing towns one by one needs a paid service-area limit, and paid plans never change order (blueprint §7.4 [R]). Requester's own businesses never get their request. Leads from requests marked `rejected_spam` no longer use up the monthly cap or count in the response rate.
- **Activity:** saving the profile with no change no longer refreshes `last_activity_at`.
- **Views:** guests are counted once per IP per day (the user agent no longer makes a new visitor). Photo views skip crawlers and admins. Profile views, share visits and photo views all follow this.
- **Plans:** a paid plan stops granting its limits once its period end (plus grace) has passed, even if `subscriptions:advance` did not run.
- **Rankings:** Best of the month and `/rankings` count only appreciations and saves from active accounts with no pending deletion.
- **Featured strip:** shows only businesses that match the searched category and place.
- **Smaller:** a member cannot send an inquiry to their own business (422). Editors no longer see verification evidence or the owner's note. Evidence upload checks ownership before validation (404). Ownership transfer only to an active member. Republishing keeps the first `published_at`. A suspended business cannot change inquiry status (409).
- **Waiting for the owner:** O-01 to O-14 in the report, first O-01 (Verified badge survives a rename or Facebook-link change) and O-05 (penalty reasons and appeals).

## 2026-12-24 - Recognition tab and engagement perks (owner approved 2026-12-24, branch `perks`)

- **Recognition tab** `/supplier/{slug}/recognition` (tab after Dashboard): Your level, Your rankings, Badges, Activity, Your shares, one column. The Dashboard keeps one summary card (level, best rank now or "Not in a top 10 yet", points this week, "See all").
- **Share visits (perk 1):** share links carry `?ref=share-rank|bestof|profile|badge`. The public profile posts `POST /api/v1/suppliers/{slug}/share-visits`; counted per supplier per Manila day in the new `supplier_daily_stats.share_visits` (migration `2026_12_24_620000`, additive), once per visitor and day, without members, admins or bots (same rules as profile views). Admin KPI report: "Visits from shared links". Never public.
- **Shared links keep visitors (perk 2):** a rank share link with a ref now lands on the supplier's profile (a plain one still goes to the list); a profile opened with a share ref shows "More top … in …": up to 4 other suppliers from that ranking list (else Most appreciated in the supplier's category and town, widening), and "Browse suppliers". Hidden when no list has anyone else.
- **Website badge (perk 3):** Recognition tab → each held rank → "Add a badge to your website" with the HTML to copy. `/rankings/badge/{token}.svg` is a dated SVG ("#3 Most appreciated photography suppliers · City of Kabankalan · Jan 2027 · foreventsPh"), `404` once the rank is gone, cached 1 hour, no cookie.
- **Monthly recap kit (perk 4):** Admin → Best of the month → "Monthly recap": download links for the month's pictures and the current #1 of each list, and a caption with real names and links to copy. Nothing is posted automatically. Admin copy and Facebook links now use `?ref=share-bestof`.
- **Premium templates while ranked (perk 5):** while the business holds any top-10 rank now, Promo Studio treats premium templates as available ("Unlocked by your ranking"). Computed live; losing the rank closes them for new use, saved designs are kept (locked, as after a plan ends). Search and rankings are not touched.
- **"Ranked" label (perk 6):** each Best of the month entry shows "Ranked #N, Best of {month}. Never paid for."; each held rank on the Recognition tab shows "Ranked · {dated period}"; rank cards were already dated.
- **Thank-you line (perk 7):** "Your shares": "Thank you. Your shared links brought N visits in the last 30 days." from `share_visits`; at 0 a hint instead of a zero.
- **Owner, after merging:** `php artisan migrate` (adds one column). Not run on the shared dev database from the worktree.

## 2026-12-24 - Points: honest inquiry, proposal and dating rules; abuse loops closed (branch `points-fix`)

- **Owner decision 2026-12-24 (BR-343 updated):** inquiry within 24 hours (10) needs a real supplier message in Messages within 24 hours of the inquiry; the "mark responded" button alone, or a later reply, earns 5. Inquiry awards wait until the inquiry is 24 hours old, skip spam-flagged or closed-as-spam inquiries, and share a cap of 50 a week. Proposal points are once per lead (send, withdraw, send again earns once). Service or package edits are 1 point, max 5 a week, once per item per week.
- **No self-dealing:** inquiries and event requests from a member of the business, or of any business sharing a member with it (by account or contact email), earn nothing.
- **Dating:** the first run for a supplier dates history truthfully (server timestamps); every later award that comes from a past week lands in the current week, so a streak cannot be rebuilt. Work and offer edits earn only for something done this week, so capped items are not banked for later weeks. The nightly run moves to 23:50 Manila so Sunday's actions stay in their week.
- **Abuse loops closed:** the same photo (checksum) or video link earns once, even after delete and upload again; work an admin removes gives its points back (documented exception to "never lost"); suspended businesses earn nothing; awards run under a lock on the supplier row; the dashboard endpoint awards at most every 5 minutes per business.
- **Migration `2026_12_24_610000`:** moves existing proposal rows onto their lead; a second row for the same lead (from the loop) is dropped.

## 2026-12-24 - Points: private supplier points and weekly streaks (branch `points`)

- **Owner decision 2026-12-24 (BR-343):** points and streaks are visible to the supplier only, earned only from real actions, never lost, and never affect search, rankings, badges, levels or plan. No leaderboard.
- **Ledger:** table `supplier_point_events` (migration `2026_12_24_600000`), one row per source, so awards are idempotent and auditable. `SupplierPoints::KINDS`: public work 5 (max 20 a week), profile at 100% 20 (once), verified 30 (once), inquiry answered within 24 hours 10 or later 5 (spam left out), proposal sent 5, service or package edited 2 (max 5 a week; once per item per week). Removing content keeps its points; a removed item cannot earn again.
- **Streak:** consecutive Asia/Manila weeks (Monday to Sunday) with at least one point. This week counts once it has points; a whole missed week resets the current streak without any warning. Best streak is kept.
- **Awarding:** `php artisan suppliers:award-points`, nightly at 00:30 Manila; the dashboard endpoint also awards before reading.
- **Dashboard:** an "Activity" card under "Your level and badges": total, this week, weekly and best streak, the last 5 awards, and "Points are private and only show your own activity. They don't change your ranking or search position."
- **API:** `GET /supplier/businesses/{supplier}/points` (members only).
- **Owner, after pulling:** `php artisan migrate`, then `php artisan suppliers:award-points` once. The once-only "profile at 100%" award is dated the first run that sees it (no earlier timestamp exists).

## 2026-12-24 - Supplier rankings (owner request, branch `rankings`)

- **Owner changed D-2:** rankings no longer wait for launch. D-4 kept: a list shows only when at least 5 rankable suppliers are compared; otherwise the page says there are not enough suppliers yet. A list where nobody scores shows nothing.
- **Lists** (`/rankings`, `/rankings/{top|rising|most-viewed|most-engaged}?category=&town=`): Most appreciated (last 90 days, by category, town or both), Rising this month (profile view growth ratio vs last Manila month; on foreventsPh 30+ days, 20+ views this month, 10+ last month), Most viewed (`views_30d`), Most engaged (appreciations + saves, last 30 days). Top 10, computed from live tables and cached 1 hour; pages throttled. Each page states its rules in plain sentences. Pages show ranks, names, category, town and photos only; no view or appreciation counts.
- **Fairness (owner decisions):** appreciations and saves count only from accounts with a verified email that were 7+ days old at the time; never from the business's team (any role) or an account using its public email; at most once per account, supplier and Manila week, and toward at most 20 suppliers per account per week; anything taken back no longer counts. Score is the square root of counted appreciations (Most engaged adds counted saves). Profile views already count once per visitor per day without members, admins or bots (WP-2.8).
- **Abuse review:** `rankings:flag-spikes` (hourly) writes a `ranking.spike_flagged` audit entry when a week's counted appreciations are 15+ and above 3x the previous 4-week average; nothing is removed automatically. Admin → Rankings review (`/admin/rankings`) lists flags and lets an admin leave a business out of all rankings, or restore it, with a reason (audited). A supplier suspended, unpublished or left out drops out of cached lists at once. Migration `2026_12_24_600000_add_rankings_exclusion_to_suppliers` (additive).
- **Never paid:** featured placement, plans, badges, levels and points play no part (a test checks the ranking code), and rankings never change search or feed order (§7.4).
- **Supplier dashboard "Your rankings":** ranks held now ("#3 in …", else "Not in a top 10 yet"), how each list is counted, plain links (add work, answer N open inquiries, finish profile), "Your plan, badges and points never change your rank." No countdowns, drop alerts or competitor numbers.
- **Share card:** PNG 1200x630 / 1080x1080 (business, logo, rank, list, dated period, wordmark, profile address) at `/rankings/{list}/share/{slug}/image.png`, and a share page with Open Graph tags at `/rankings/{list}/share/{slug}`. Both 404 as soon as the rank is no longer held, and that business's cached pictures are deleted. Dashboard: Download image, Copy link, Share on Facebook. No level card (D-3).
- Home: a "Supplier rankings" link beside the Best of the month link. Not built: a Best of the month card per ranked work.

## 2026-12-24 - Recognition UI polish (owner request)

- **Dashboard "Your level and badges":** a five-step level track (reached steps filled, current marked, later ones muted), "Next: level" with the real "N of M done", each missing requirement as a row with a one-line reason and a button to the screen that fixes it (time-only ones get none), met ones folded under "Done". Earned badges as pills with their icon and rule; badges not earned yet shown muted with "To earn: rule". "Share your profile" and "Update your services and prices" are plain links, never marked done (not tracked).
- **API:** `GET /supplier/businesses/{supplier}/recognition` also returns `levels` (names) and `to_earn` (badges not earned, without "New on foreventsPh" and without badges an admin removed). Read-only, no new rule.
- **Supplier cards:** badges are compact rounded pills with the same icons as the profile chips; at most two, Verified first.
- **Editor's picks and Best of the month:** tidier headings; Best of the month shows the rank as a numeral beside the supplier name and says so when no work made the list.
- Not built: rating badges (Top Rated, Customer Favorite, Most Recommended) wait for reviews (OD-14); category and town rankings, rising and most-viewed lists wait for launch (D-2, D-4); no points, streaks or countdowns. No migration.

## 2026-12-24 - Plan value rounds 1-2, team members, Best of the month (branch `plan-value-fixes`)

- **Plan limits (owner decision):** portfolio photos Free 12 / Pro 30 / Premium 60; new plan features `catalog.max_photos` (10 / 30 / 60: photos in albums linked to a service, a before/after pair is one slot) and `team.max_members` (1 / 2 / 5). Uploads stop at twice the combined limits. Lowering a limit hides, never deletes. No email alerts: Messenger already reaches suppliers.
- **Analytics:** dashboard daily trend, top work, inquiries by package and a 365-day CSV export on plans with advanced analytics (`GET /supplier/businesses/{supplier}/stats.csv`). Every plan keeps the previous-period comparison.
- **Promo:** 1080x1920 story shape, ready-made captions, transportation templates. Existing installs: `php artisan db:seed --class=PromoTemplateSeeder`.
- **Transportation category** with vehicle type, driver, fuel and passenger attributes.
- **Team members:** owner and editor roles. The owner copies a single-use invite link (7 days, hashed, the invited Google email must match); no email is sent. Remove, leave, audited ownership transfer (type the business name), owner-only activity log. Seats come from `team.max_members`; after a downgrade members stay but new invites stop. Legacy `staff` members become `editor`.
- **Best of the month (owner request):** admins preview a month's ranking of public photos by appreciations received in that Asia/Manila month (top 10, at most 2 per supplier, zero left out), leave works out, publish once the month has ended, and unpublish. Publishing freezes the list, notifies each ranked supplier once in-app, and opens `/best-of/{YYYY-MM}` with Open Graph tags and a share image (1200x630 / 1080x1080). Home links last month's list. Never sold; search and feed order do not change. **Owner to confirm:** appreciations were "display only"; this list is the one place they rank.
- **Inquiry close rule:** closing never counts as a reply; the close form's "I already replied" box marks it responded (owner to confirm, supersedes BR-275 note below).
- **Badges:** quieter pills with an icon per badge; the rule opens in a small popover.
- **Owner, after pulling:** `php artisan migrate` (migrations `2026_12_24_300000` to `2026_12_24_500000`, all additive except `staff` to `editor`), then the Promo seeder above. Team invite row locking is untested on MySQL (tests use SQLite).
- Checks on the merged branch: `php artisan test` 645 passed; `npx vitest run` 449 passed; pint, typecheck, lint clean; `npm run build` ok. Browser tests not run.

## 2026-12-24 - Subscription audit R8: faster inquiry handling

- **Short inbox (owner feedback):** inquiries are one-line rows (customer, event and date, status, received date, a line of the message, unread messages). Tapping a row opens its details, messages and actions; one is open at a time. A notification link opens its inquiry.
- **Viewed on open:** opening a new inquiry's row marks it viewed (the customer gets the same "Supplier saw your inquiry" notice as before). The "Mark as viewed" button is gone. On the New filter the row stays in view until the page is left.
- **One-step close:** a viewed inquiry can be closed at once, with an optional outcome (Booked, Not booked, No response). "Mark as responded" stays for suppliers who want it.
- **Rule change for the owner (BR-275):** closing as Booked or Not booked counts as a reply in the response rate, because the supplier talked to the customer. No response or no outcome does not. **Superseded by the merge into `plan-value-fixes`:** closing never counts as a reply; the close form's "I already replied to this customer" box marks it responded instead (owner to confirm).
- **Unread counts:** the Inquiries and Leads tabs show how many are new, from the same counts as the dashboard.
- No migration. Tests: `SupplierInquiryApiTest`, `supplier-inquiries.test.tsx`, E2E-08 updated.

## 2026-12-24 - WP-2.18: Supplier recognition: levels, badges, editorial spotlight (owner request)

- **Level and badges on the dashboard (R-1):** a "Your level and badges" section shows the level (Newcomer, Emerging, Established, Professional, Elite), progress to the next one, each missing requirement as a link to the screen that fixes it, and earned badges with their rule. Only the supplier sees the level (D-3). Endpoint `GET /supplier/businesses/{supplier}/recognition`.
- **Level rules (provisional, D-6; owner to tune from real data):** Emerging = published and 60% complete; Established = 100% complete, verified, 3 months published; Professional = 6 months, 12 public photos or videos, 80% response rate (only once the response sample is met); Elite = 1 year, 24 works, 90% response rate, active in the last 30 days. Not uploads alone and never the plan.
- **Badges (R-2):** Verified, Complete profile (100%), Active (edited in 30 days), New on foreventsPh (published under 60 days), 1 year on foreventsPh (and active). Profiles show them as chips that explain their rule on hover or tap; cards show at most two, Verified first. No rating badges until reviews exist (OD-14). Badges and levels never change search order (D-5) and no plan can buy them.
- **Admin removal (D-7):** Publication review → Inspect profile → Badges lists each badge as Earned, Not earned or Removed by admin; Remove and Restore need a reason, recorded in the audit log. Verified is withdrawn only by revoking the verification. Migration `2026_12_24_210000_add_revoked_badges_to_suppliers` (additive JSON column).
- **Editorial spotlight (R-3):** Admin → Best of has a Supplier spotlight section: pick a public business as "Supplier of the week" or "New supplier spotlight" (published in the last 90 days) for a time window, with a reason; at most 3 at once; End needs a reason. The unfiltered supplier list shows them as "Editor's picks", labeled "Chosen by the foreventsPh team. Never paid for, and not a quality guarantee." Open to every plan. Work of the month is the existing Best of. Migration `2026_12_24_220000_create_editorial_picks_table` (additive).
- **Owner, after pulling:** `php artisan migrate`, then `php artisan suppliers:refresh-completeness` (from R4). Run both migrations on a MariaDB/MySQL copy before deploying.
- **Not built (owner decisions D-2, D-4):** category rankings, trending, most-favorited and challenges wait for launch with real suppliers (a ranking shows only with at least 5 eligible suppliers per category and town); review badges and review moderation wait for Phase 5. Badge thresholds are code constants, not admin settings yet.

## 2026-12-24 - Subscription audit R3 and R4: publish card, honest completeness and photo limit

- **R3 publish card:** "Submit for review" now sits on the dashboard, on the own profile's Work view and on the Verification tab (one shared `PublishCard`), only while the business is a draft or was sent back. It lists what is missing with links to the right edit section. "What's next" no longer repeats it.
- **R4 completeness:** the score now needs **a logo** (6) and **at least 3 photos or videos** (16), so an empty portfolio can no longer reach 100%. Other weights were lowered to keep the total at 100 (tagline 6, description 12, base location 6, categories 12, service areas 12, Facebook Page 8, events 6, services 8, packages 8). A logo upload now recomputes the score. The checklist links Logo to the edit dialog and Photos to Manage photos.
- **R4 photo limit:** at the plan's limit, Manage photos says "You've used all N photo and video slots on your plan. Remove or hide one to add another, or see plans." No countdown or pressure.
- **Owner, after pulling:** run `php artisan suppliers:refresh-completeness` once, so stored scores (used by search order and lead matching) follow the new rule. It does not mark suppliers as recently active.
- No migration and no new dependency. Owner decisions on the recognition audit (`docs/audit/2026-12-24-supplier-recognition-audit.md`): approved as proposed (D-1 to D-7).

## 2026-12-24 - WP-2.17: Event collaborators (owner request)

- **Album credits:** on Manage photos, each event album has **Credits**. The owner searches public suppliers (name, category filter), gives each a role (default: their main category) and invites them; statuses Pending, Accepted, Declined. The owner can remove a credit. Up to 10 credits per album (code constant, not a plan limit). Credits are attribution only: a credited supplier can never edit, hide or delete the album.
- **Invitations:** the credited supplier gets an in-app notice and a **Collaborations** section at the top of Manage photos to accept or decline, and to leave an accepted credit. The owner hears when a credit is accepted, declined or left. Accepted collaborators hear when the owner changes the album's title, description, event, town, month or category. No email (OD-16 open).
- **Public:** an album with accepted credits shows "Owner + N ▾" under its card; the list (owner first, marked) has each supplier's logo, name and role, a link to their profile and **Contact**, which opens their inquiry form (`/suppliers/{slug}?inquire=1`). Feed cards show the same. A credited supplier's Work tab has a **Collaborations** section of those albums, labelled "by {owner}" and linked to the owner's profile. Only accepted credits of publicly eligible suppliers show; a hidden album, a suspended owner or collaborator, or a deleted album drops out.
- **Data:** migration `2026_12_24_200000_create_portfolio_album_collaborators_table` (additive): one row per album and supplier (unique), role as category or free text, status, inviter, response time. No media is copied; credits never count toward plan photo limits and never change ranking. Every invite, accept, decline, removal and leave is audited (`supplier.collaborator.*`).
- Owner decisions 2026-12-24 ("continue until it done"): free on every plan; credits stay when the album changes, with a notice. Spec `docs/superpowers/specs/2026-12-24-event-collaborators-design.md`, plan `docs/superpowers/plans/2026-12-24-event-collaborators.md`.
- Not built: the photo viewer does not show the credits list; on phones the list is a viewport-wide popover, not a bottom sheet.
- **Audit fixes (same day):** the album dialog has **Photos in this album**: tap a photo to add it, take it out, or move it from another album (saves at once, same as the Album menu under each photo). A new album stays open as Edit album after its first save so its photos can be chosen. **Credits** warns when the album is hidden or has no public photo, because credits show nowhere until it has one. Browser test E2E-17 covers both.

## 2026-12-24 - Supplier profile side column, Behance profile pattern (owner request)

- **Message supplier**, **Save** and **Share** are stacked full-width buttons.
- **No Services tab** (tabs are Work · About). A **Packages** box in the side column (named "Menus & packages" or "Catalog" for those suppliers) lists up to four packages with their price, plus "See all packages and services" (or "Packages from …" / "Price on request" when there are no packages). A click opens one dialog at that package: Packages, then Services ("priced on their own, outside the packages"), in the same row style (name, price, details). Every package and service has its own **Send inquiry**, which opens the Messenger inquiry form with it already chosen. Old `?tab=services` links open the dialog. Menu and catalog suppliers now open on Work too.
- **Packages under their service:** in the dialog, a package linked to a listed service shows under that service ("Wedding packages · Ready-made bundles of this service"); packages without a listed service stay under Packages. Catalog suppliers are unchanged.
- **Supplier editor:** a package without inclusions says "No inclusions yet. Customers compare packages by what's included." with **Add what's included**, which opens the package for editing.
- **Inquiry form:** a package and a service with the same name ("Wedding") each keep their own choice, labelled "(package)" or "(service)" with their price; before, the package was dropped. The API still receives the plain name; the Messenger text names the kind and price when names clash.
- A stats list shows the real totals the API already returned: Portfolio items, Photo views, Appreciations, Saves. Each is hidden at 0; display only, never ranking.
- "On foreventsPh since …" shows the publish date.
- **Work tab:** a uniform 4:3 grid with larger tiles (1 / 2 / 3 columns, 3 from 1280px) instead of masonry; under each tile its caption and real appreciation and view counts (hidden at 0). The photo viewer still shows each photo whole. The supplier's own editor keeps masonry.
- No API, schema or migration change.

## 2026-12-23 - WP-2.15: Design polish of the promo templates (owner request)

- All 44 templates, in all three shapes: supporting text, labels and buttons are larger and shrink more slowly than the headline when a design is full.
- An old price, such as "(was ₱10,000)", is set smaller beside or under the new price and is no longer split over two lines.
- More room between labels, headlines and the text below them; script headlines stay inside the margin; the intro card has a slimmer arch and the wide ticket stands clear of the contact details.
- Only the drawing code changed: no new templates, no wording, no migration and no seeder. Sample pictures are redrawn by themselves (`PromoRenderer::VERSION` 2).

## 2026-12-23 - Shorter, easier admin and Promo Studio screens (owner request)

- **Payments:** Give a plan opens in a dialog. **Plans:** each plan is one line that opens for editing. Shorter intros and hints on both, and on Featured and Promo templates.
- **Promo Studio:** "Use this template" comes before the details, so phones show it without scrolling. The editor counts characters only near the limit, and "Call to action" is now "Button text".
- **Plan tab:** a plan given by foreventsPh says "Active until", not "Paid until".

## 2026-12-23 - Promo Studio: discounts and seasonal promos (owner request)

- The promo editor has **Add a discount or seasonal promo** on every template with a headline and a short line: occasion, percent or pesos off, regular price and last day. It writes the headline, short line and price, and works out the new price. The supplier can still change every text.
- It only fills in the picture's texts: nothing is stored apart from the design, and prices on the profile do not change. No migration and no API change.

## 2026-12-23 - Prices without ".00" (owner request)

- Every peso amount shows centavos only when there are any: "₱199", "₱1,250.50". The plan cards, checkout, payment history, admin plans, payments and refund amounts now use the same formatter as service and package prices (`lib/format/price.ts`). The refund limit message follows the same rule. API values are unchanged (decimal strings such as `"199.00"`).

## 2026-12-23 - Admin: find a business by name (owner feedback)

- **Give a plan** (Admin, Payments) and **Schedule a featured place** (Admin, Featured) now search a business by name instead of asking for its address. The list shows each business's address, so two with the same name can be told apart.
- **Change plan** on a subscription (Admin, Payments) moves a business between Pro and Premium in one step: at once, same end date, no charge. The old subscription and its payments stay on record. New: `POST /admin/subscriptions/{id}/change`.
- A **Give a plan** button at the top of Payments jumps to the form.
- `GET /admin/supplier-messages/suppliers` also returns `slug`. No migration.
- Fixed: **Give a plan** saved the plan but showed "Unexpected error.", because the reply had `cancel_at_period_end: null` for a just-created plan. It is now `false`.

## 2026-12-23 - WP-2.15 Promo Studio: free and premium templates (owner request)

The request extends a "Supplier Promo Studio" that did not exist (only share cards, WP-2.14), so the studio itself is part of this work. Spec: `docs/superpowers/specs/2026-12-24-promo-studio-design.md`.

- **Promo Studio tab** on the supplier's own profile: template library with tier, category and text filters, preview with the supplier's own details, editor, saved designs, and PNG or JPG download in square (1080 × 1080), portrait (1080 × 1350) and landscape (1200 × 630).
- **44 templates on 27 layouts:** 19 free and 25 premium. Free and premium share no layout. All 12 supplier categories have a premium design made for them. Christmas, Valentine's and other seasons appear only in their months.
- **Real content only:** name, logo, category, place and contacts come from the profile; texts can start from a real service or package; photos only from the supplier's public work. A photo hidden later disappears from saved designs too. No template contains a price, claim or testimonial.
- **Access is decided on the server.** Pictures are drawn by GD after the plan check. Without premium access a premium template gives a 720 px watermarked preview; saving, changing and exporting answer `403 PREMIUM_REQUIRED`.
- **Plans decide:** premium templates need the new plan feature `promo.premium_templates`, read from the supplier's Phase 4 subscription (WP-4.2). Pro and Premium include it (owner decision 2026-12-23), Free does not; admins can change it per plan. When a plan ends, saved premium designs stay, locked, and work again when access returns.
- **Upgrade path:** the button opens the supplier's plan page once an offered plan includes premium templates and payment instructions are set. Until then the studio says premium is not open yet and records the interest. After a new plan starts, a notification leads back to the wanted template.
- **Admin, Promo templates:** create, edit with live preview, duplicate, publish and unpublish, seasons, collections, library picture and background artwork (private disk), and recorded use. Every change is audited. New permission `promo-templates.manage`.
- **Recorded use:** views, selections, upgrade clicks, designs created and exports, per template and business. Creations and exports are recorded by the server only.
- Four more open-licence fonts (Great Vibes, Abril Fatface, Italiana, Monoton). No new package and no paid service. `CardCanvas` now draws other sizes too; share cards are unchanged.
- **Not built:** testimonial templates (no genuine reviews before Phase 5, BR-260).
- **Migrations:** `2026_12_24_110000_create_promo_studio_tables` (new tables only) and `2026_12_24_110001_add_premium_templates_feature` (adds the feature: on for Pro and Premium, off for other plans).

## 2026-12-23 - Phase 4 monetization: WP-4.1, WP-4.2, WP-4.4 (owner decision)

Owner decision 2026-12-23: the §20.4 validation gate is waived; build with the blueprint seed values. Plan and provisional defaults P4-1…P4-10: `docs/superpowers/plans/2026-12-23-phase-4-monetization.md`. API §5.19.

- **WP-4.1 plans:** Pro (₱199/month) and Premium (₱399/month) seeded with the §10.2 limits, **not offered** until an admin turns on "Offered to suppliers". Admin **Plans** page edits names, prices, offering and every limit; changes are audited and a new photo limit is re-applied to that plan's businesses. Entitlements now come from the business's active or grace-period subscription. Pro photos are seeded 12, the same as Free since AUD-2 (P4-2): raise it before offering Pro.
- **WP-4.2 subscriptions with manual payment (OD-06 default):** the owner chooses a plan on the new **Plan** tab, pays outside foreventsPh using the payment instructions an admin enters (empty = no checkout; nothing is invented), and sends the reference number. Admin **Payments** page: confirm, reject with a reason, refund (partial or full), and for subscriptions extend, end or give a plan. Hourly `subscriptions:advance`: period end → past due with grace (`subscription_grace_days`, 7) → expired; cancel at period end. Downgrade or expiry hides photos over the limit as `hidden_by_plan` (lowest-ordered visible stay) and an upgrade brings them back; nothing is deleted. Dashboard history: Pro up to 90 days, Premium up to a year. Deleting a business ends its plan and voids a waiting payment; payment history stays. Idempotency keys on checkout and refunds; an append-only `payment_transactions` ledger.
- **WP-4.4 featured placements (OD-07 provisional):** an admin schedules up to 3 placements per category and place for Premium businesses (**Featured** page); they show in a labeled "Featured suppliers" strip above supplier results. Organic results keep their order and still include the featured business.
- Dashboard **upgrade band** lists only real differences (photos, service areas, dashboard history, featured eligibility), shown only when a higher plan is offered and payments are open.
- Fix found by the browser test: featured start and end times sent with `+08:00` were stored as UTC wall time (8 hours late); now converted to UTC.
- Migrations: `2026_12_24_100000_seed_paid_subscription_plans` (data, inserts only), `…100001_create_supplier_subscriptions_and_payments`, `…100002_create_featured_placements_table` (additive). Run on SQLite in tests; **not yet run on MySQL/MariaDB** (generated `current_lock` column and CHECKs).
- Not built: payment gateway (WP-4.3, separate approval), lead credits (WP-4.5, deferred), proration, receipts or invoices and tax treatment (legal review), terms update (OD-11), email notices (OD-16), payment proof upload.
- Tests: `BillingApiTest` (10), `FeaturedPlacementApiTest` (3), Vitest `supplier-plan`, `admin-billing`, `featured-strip`, browser `phase4.pw.ts` (E2E-11, E2E-12). PHP 515, Vitest 362, browser 105, all passed.

## 2026-12-23 - Production readiness and completeness audit (owner request)

Four read-only audits (security, backend data, dead or fake functionality, production readiness), then fixes. No migration, no new dependency.

- **Hidden photos go offline:** a photo the supplier hides moves to private storage, so links people already have stop working; showing it again brings it back. The supplier still sees it through a one-hour signed address. A photo hidden or removed by an admin while it was still processing goes straight to private storage. An admin restoring a removed photo that the supplier had hidden keeps it private.
- **Inquiry outcome:** closing an inquiry can record Booked, Not booked or No response, so the admin KPI "Self-reported bookings" can count.
- **Delete business:** owners delete their business at the end of Edit profile info by typing its name (the endpoint existed without a screen). The account page points there instead of a support address that does not exist yet (OD-11).
- **Lead notifications** open that lead (`?lead=`). The admin reports filter no longer offers "In review", which no action sets. Home and the Filter panel show a retry when their lists fail to load.
- **Server:** security headers on every response (nosniff, `X-Frame-Options: SAMEORIGIN`, Referrer-Policy, HSTS over HTTPS); trusted proxies from `TRUSTED_PROXIES` (empty: none); branded pages for 403, 500 and 503 on page loads (404 unchanged); an expired session on a form goes back to the page; failed jobs pruned after 30 days; `model:prune` without overlap.
- **Data:** verification evidence files are deleted when a submission rolls back; the customer's proposal list checks accepted categories in one query instead of one per proposal.
- **`.env.example`:** `SANCTUM_STATEFUL_DOMAINS` is commented out (the default already covers `APP_URL`); `SESSION_DOMAIN` stays null (one origin, ADR-0007); `TRUSTED_PROXIES`, `CORS_ALLOWED_ORIGINS`, `LOG_DAILY_DAYS` listed; a commented production block.
- **Not changed, waiting on decisions:** media backup and the S3 switch (OD-09; `infrastructure/README.md` now names `storage/app` in the backup), mail provider (OD-16), the health check's `environment` field (open in API §, owner decision), the 30-day "Most viewed" window (kept as tested: today plus the 29 days before).
- **Suspension takes files offline:** suspending a business moves its photos, logo and cover to private storage; reinstating brings back the logo, cover and photos that were public before (visible or hidden by the plan, not removed). Photos the supplier hid stay private.
- **Health check** (`GET /api/v1/health`): `checks.storage` (private disk writable; failing makes it 503) and `checks.queue` (`delayed` when a job waited over 10 minutes; informational).
- Photos hidden before this change keep their files on the public disk until they are hidden again (no data migration).
- **Checked, nothing to fix:** `composer audit` and `npm audit --omit=dev` find no advisories. `npm audit` lists 4 moderate advisories in build tooling only (`vite-plugin-pwa` → `workbox-build` → `glob`/`minimatch`); nothing of it ships to the browser, and the offered fix is a major downgrade, so it waits for an upstream release. axe-core (WCAG 2.1 A/AA, run once with a temporary install, not added to the project) on 24 pages at 1440 and 360 px: 0 violations; 11 items it could not decide (text over photos, tabs scrolled out of view, an empty KPI table).
- Tests: `ProductionHardeningTest`, `HiddenPhotoFilesTest`, `HealthQueueApiTest`, and new cases in the inquiry, profile, leads, Home, reports, lead matching, contact share and proposal tests. PHP 502, Vitest 343, browser 103, all passed.

## 2026-12-23 - Supplier workspace and admin UX pass (owner request)

Front end only (`docs/audit/2026-12-23-workspace-admin-ux.md`): checklist in the page flow on phones, sticky edit-dialog header, Manage photos without nested cards, verification badge; admin confirm before hiding a used category or place, active places first with Show all, waiting count on the phone menu, masked emails in the users list.

## 2026-12-23 - WP-2.14 Social share cards (owner request)

- Suppliers turn their profile (**Share profile** on the profile, **Share** on the public page when it is their own) or one work (**Share** on a portfolio photo) into a 1200 × 630 promo card. Five designs: Editorial, Minimalist, Modern, Luxury, Bold. The main category changes the photo size, shape, side, accent and the suggested design (for example arch photos for florists, dark slanted layout for sounds and lights).
- In the dialog: choose a design and the photo, then **Download image** (PNG), **Share** (Web Share API with the picture where supported), **Copy link** or **Post to Facebook**. Messenger: paste the link; its preview is the card.
- The card is the `og:image` of the profile page and of share links (`GET /share/suppliers/{slug}/card`, API §5.2b). It holds only public data: name, category, logo, photo, tagline, location, foreventsPh wordmark, call to action, QR code and address.
- Drawn on the server with GD (already needed for photos), bundled open-licence fonts (OFL) and `bacon/bacon-qr-code` (MIT). No browser, no paid service. Cached on the local disk; `share-cards:prune` runs daily and deletes cards older than 30 days.
- Fixes after the audit: on Bold, a work's photo now has its own side, with no type over it; the printed address wraps to a second line instead of shrinking to the site name. `ShareCardRenderer::VERSION` 2 redraws cached cards.
- Tests: `ShareCardTest` (8: every design for profile, wide and tall work, no photo; hidden, removed and other suppliers' photos never reach a card; most liked and chosen photo; category styles; cache, ETag and `304`; prune), `SharePreviewTest` updated (`og:image` is the card); `share-card-dialog.test.tsx` (5).
- Not built: a direct Messenger button (needs a Facebook App ID, an outside service), card designs for visitors (they share the plain link).

## 2026-12-23 - UX/UI motion and interaction round (owner request)

Gap audit against Behance-quality creative platforms, then built (front end only; no migration, API change or dependency). Findings: `docs/audit/UX_UI_AUDIT.md` (second part, G-1 to G-18); inventory: `docs/audit/INTERACTION_INVENTORY.md`; standard: `docs/audit/MOTION_DESIGN_GUIDELINES.md` (UI_UX_GUIDELINES v1.2.0 §14 points to it); results: `docs/audit/UXUI_IMPROVEMENT_ROADMAP.md`.
- Photo viewer: swipe on touch screens, neighbours preloaded, fade-in, "n of N", photo tools below the photo on phones, press feedback.
- Skeletons instead of loading text on Home, the Suppliers tab, profiles, More Like This and six list pages.
- Images fade in when loaded; a failed image shows a grey block with an icon instead of the browser's broken image.
- One hover rule for photo cards (1.02 scale, light wash), supplier card hover and a visible "Opening…" on Message, category chip hover.
- Category chips and Best of: edge fade and scroll buttons from `lg`.
- Header marks the current page; header menus fade in.
- Phone Home shows work higher: shorter heading, switch beside Filter and Sort.
- Reduced motion also stops script scrolling.
- **Owner decision (G-18): the place reads "City of Kabankalan"** (its official name) in titles, descriptions, About, the legal drafts, the sign-in card, empty texts and share cards. Share cards drop their "Kabankalan City" rewrite; `ShareCardRenderer::VERSION` 3 redraws cached cards.

## 2026-12-23 - Functionality and UX audit (owner request)

Findings and blocked items: `docs/audit/2026-12-23-functionality-ux-audit.md` (1 to 42) and `docs/audit/AUDIT_REPORT.md` (43 to 81).

### Release round (79 to 81)
- Home feed: suppliers now take turns through the whole feed, not only within a page. A `cursor` from another order gives `422`.
- Lead ranking counts a price only in the requested category. A proposal links to its supplier only when that page is public.
- Release notes: `docs/RELEASE_NOTES.md`.

### Second fresh-eyes round (59 to 78)
- **Migration `2026_12_23_180000_allow_large_portfolio_originals`**: run `php artisan migrate`. Without it, photos over 10 MB fail on MySQL.
- **Search rewritten** (`SearchIntent`, replaces `SearchWords`): offers, events, places and business names are understood together, for example "photographer in Kabankalan", "debut" or "photobooth".
- Budget and guests: per-head prices are multiplied by the guests, and only packages of the requested category count, in search and in lead matching.
- Proposals: unsent drafts never reach the customer; a new proposal is possible after the last one expired while the request is open.
- Inquiries: Close as spam in one step without a notice; answers in Messages count toward the response rate (BR-275).
- Profile links: old public links redirect; a supplier with several businesses stays on the one they renamed.
- Publishing checks everything the public page needs. Services keep a category an admin closed. Province-wide suppliers appear in town filters.
- Supplier forms ask before discarding typed text, stay open while saving and show errors where they can be seen.
- Guests may make 300 API requests a minute per address (`API_GUEST_RATE_LIMIT_PER_MINUTE`), accounts 60.
- Removed the unused packages `qrcode-generator` and the direct requirement on `pragmarx/google2fa` (Fortify still installs it).

### Fresh-eyes round
- **Home feed: diversified newest first (owner decision).** Suppliers take turns through the whole feed, also from page to page: first the newest photo of every supplier, then everyone's second newest. A few large uploads no longer fill the first pages. Not random; Most appreciated and Most viewed are unchanged.
- Search also understands everyday and Filipino words ("food", "flowers", "planner", "kasal"), event types and places. A category named in the search still decides.
- The review page lists what is missing before a profile can be submitted, with links that open that section (`?edit=`). The dashboard's next step does the same.
- Prices may be typed as "25,000" and links without `https://`. The edit dialog fits phones.
- Caterers and cake makers fill in "Menu and inclusions", the same words customers see. Venues are told where their guest number comes from.
- The audit log names the supplier, photo or account each entry is about (`subject`), also after deletion.
- Upload, catalog and supplier card clean-up. New tests: E2E-13 and access to every admin route.

### Added
- **Admin users** (M33): `/admin/users` with `GET /admin/users`, `GET /admin/users/{user}`, `POST …/suspend` and `POST …/reinstate` (permission `users.manage`). A reason is required and audited; opening an account is audited too. Only a super admin changes admin accounts, nobody changes their own, and an account its owner deleted cannot be reinstated.
- Supplier, category and location pages say "not found" only when that is true; a lost connection or server error shows the error and Try again.
- **Search understands categories:** "photographer", "caterers" or "florist" finds suppliers in that category even if they never wrote the word; "DJ", "emcee" or "lechon" finds those who chose it in their category details. A business name that starts with the search still comes first. Wrong sort, page or number values in a link are ignored.
- Phones: the search field has its own row, and the filter panel ends with Show results, and all photo viewer actions fit the screen. Sign-up has a Back button after choosing the business account.
- Portfolio upload shows a preview of each chosen photo, can drop one, retries failed ones, and pauses at the limit of 10 uploads a minute.
- Public packages show the guest range the supplier entered.
- **Remove and restore a photo or video** in Publication review, without waiting for a report. Before, only a reported photo could be removed, and a mistaken removal could not be undone. A reason is required and audited; the supplier is told.
- Supplier dashboard: next steps from real data (new inquiries, new leads, photos, profile, publication, verification) and the plan with used limits.
- **Back closes the photo viewer** instead of leaving the page. A guest who taps Appreciate finishes it after signing in.
- The inquiry form keeps what was typed when it is closed or stopped by the spam check. Only saved inquiries count toward the limits (still 5 an hour per IP and 3 a day per contact).
- Admins can publish a supplier again that was taken offline.
- Category **Souvenirs & Giveaways** (`souvenirs`, catalog layout) with item type, personalization, minimum order and days needed. Existing databases: run `php artisan db:seed --class=SupplierCategorySeeder`, then `--class=CategoryAttributeSeeder`; both only add missing rows.

### Fixed
- **Privacy:** deleting a business takes its photos, logo and cover off the public disk, and verification evidence without a decision is purged 90 days after the deletion.
- Supplier forms name the field that failed. A deactivated service, closed place or old category no longer blocks saving. An open lead no longer disappears from the "New" list.
- Deleting a category or event type that anything still uses returns `409 TAXONOMY_IN_USE` instead of a server error. The verification queue and the audit log open after a business was deleted or a category edited. `/me` returns only active topics.
- Facebook links to photos, people or scripts are refused as a Page link; `web.facebook.com` is accepted.
- A failed next page keeps the loaded work and offers Try again. Long notes no longer cut the contact details from the Messenger message.
- A stopped image job ends as failed; `DB_QUEUE_RETRY_AFTER` now defaults to 180 seconds.
- A suspended user is signed out when opening a page, not only when loading data.
- Suppliers waiting for review, rejected or suspended no longer read "Draft".
- The inquiry form shows the consent text stored in the database (`inquiry_consent` on the public profile), the same version that is saved with the inquiry.

### Changed
- A profile without a cover has a low flat grey band instead of the blue gradient. The floating checklist starts closed. Publication comes first on the review page.
- The floating profile checklist appears only on the profile, not over the work tabs. Work tabs have a low banner, and on phones the tab bar starts at the open tab.
- Home shows one search box. Supplier results show paging only when there is more than one page. "Packages from Price on request" now reads "Price on request".
- No migration.

## 2026-12-23 - Owner approved the built defaults

- Accepted as built, no code change: no daily lead cap (BR-153); budget bands shown to suppliers (BR-172); no withdrawal after acceptance (BR-187); one accepted proposal per service per request, no undo (BR-188); response rate over 90 days from 5 inquiries and leads (BR-275); search logs kept 90 days (BR-276); a supplier without a response rate ranks as 50%; inquiry limits (BR-112); edits to a published profile go live without re-review (BR-008).
- Admin sign-in stays password-only (confirms the 2026-12-22 decision). BR-313, the security guidelines and the roles matrix no longer require two-factor; the leftover `AdminTwoFactor` class is replaced by `User::isAdmin()`.

## 2026-12-23 - Security fixes from the Phase 2 and 3 review (owner approved)

### Security
- Password-reset and email-verification links use the `APP_URL` host, never the request's `Host` header. Outside local and tests, only the `APP_URL` host and its subdomains are answered (`trustHosts`), so `APP_URL` must be correct on the server.
- Password sign-in: at most 20 tries a minute per IP address on top of 5 per email; accented spellings of an email share one limit and no longer match the account. Customers cannot sign in with a password (ADR-0006).
- A suspended supplier cannot save or send proposals and cannot receive a customer's contact details. It can still read its leads (default, owner to confirm).
- The limit of 5 event requests a day is also checked under a lock, and matching counts leads after the supplier locks are granted, so requests sent at the same moment can no longer pass either limit. Checked on MariaDB: with a cap of 1, five runs at once gave 5 leads before and 1 after.
- A photo removed by an admin leaves the public disk, so a saved link stops working. The files stay on the private disk until the supplier deletes the item.
- Sign-in redirects with tabs or line breaks are refused (they could lead to another site).

### Fixed
- Two private-use characters in a customer's notes crashed the supplier's lead list. Phone numbers written with dots (0917.123.4567) are now masked.
- The supplier's own photo screens build image addresses from the current host, not the one stored when the photo was processed.
- Account and Event requests said suppliers never see the customer's contact; they now say when suppliers do. The delete dialog says details are erased after 30 days and that suppliers keep inquiries already sent.

### Not changed
- "Most viewed" can still be raised by a visitor who changes browser identity (guest views are counted per IP address and browser). Counting by IP address alone would merge real visitors who share a mobile network.
- No migration.

## 2026-12-23 - WP-0.9 CI workflow and stable browser tests

### Added
- `.github/workflows/ci.yml`: on pull requests and pushes to `main`, three parallel jobs: PHP tests and Pint (PHP 8.4); lint, typecheck, Vitest and build (Node 24); Playwright in Edge. Read-only permissions, SQLite only, a throwaway `APP_KEY`, no secrets, no deployment. Actions are pinned to commit SHAs. A failed browser run uploads the HTML report with traces for 7 days. Not run on GitHub yet: it needs a push.
- `tests/e2e/support/serve.mjs` starts the browser-test server. It loads opcache only when PHP does not have it already (built in on 8.5, a separate file on 8.4), and stops PHP when Playwright is killed, so the port is free for the next run.

### Fixed
- Browser tests timed out. Cause: every SQLite write waited for the disk (about 170 ms each on a hard disk), and one PHP process serves all tests. The throwaway database no longer waits (`synchronous=OFF`). The PWA worker, which downloaded about 100 files again in every test, is blocked in browser tests, and the first page is loaded before the tests start. Same machine, 2 workers: 4 failures in 5.7 minutes before, 88 passed in under 2 minutes in every run after. No retries or longer timeouts.
- Playwright uses 2 workers by default instead of half the CPU cores. No application code changed.
- After the first GitHub run: Vitest no longer loads the Laravel Vite plugin, which refuses to start when `CI` is set, and failed browser tests are named on the run page.
- The site header made pages scroll sideways on phones narrower than 348 px, and at 360 px until the web font loaded (found by the GitHub run). Phone spacing is tighter, and below 360 px "For suppliers" moves into the menu. The substitute font is now Arial instead of the device font, which is much wider on some systems. New browser test at 320 px, and at 360 px without the web font, for every role.

## 2026-12-23 - WP-2.6 Inquiry messages

### Decided
- Owner override of rule 10 for this work. **Provisional defaults, owner to confirm:** 30 saved messages an hour per account (the value API_DOCUMENTATION already proposed); one notice until the other side opens the thread; no new messages once the inquiry is closed, the supplier is suspended or the customer account is not active.
- **Proposal for OD-11:** on account purge the messages follow their inquiry (Q-05): the supplier keeps the thread and only the link to the account is cleared. No retention period was set.

### Added
- Customers and suppliers exchange short text messages inside an inquiry (**Messages** on `/account/inquiries` and the supplier's Inquiries tab). Up to 2,000 characters, no files. Inquiries sent without an account have no messages.
- In-app notice to the other side, without the message text and without email (OD-16). It opens that one inquiry (`?inquiry=` on both lists).
- **Report message** for messages received. Admin Reports shows who sent it; the text loads only through **Read message**, which is audited. New action **Remove message**: both sides see "Message removed by foreventsPh". A supplier can be suspended only for a message the supplier sent.
- `/me/export`: messages under each inquiry, `message_id` on filed reports.
- Migration `2026_12_23_190000_create_inquiry_messages_table` (additive: `inquiry_messages`, `content_reports.inquiry_message_id`). Not run on the local database.
- Tests: `InquiryMessagesApiTest` (16), message secrets in `Phase2LeakageApiTest`, `inquiry-messages.test.tsx` (7), one admin reports test, and a message exchange in E2E-08.

## 2026-12-23 - Admin UI polish (owner request)

### Changed
- Admin shell: sidebar grouped (Review, Engage, Directory, Insights) with icons and real waiting counts for the four queues; it stays in view while scrolling. Below `lg` a menu button opens the same links in a side sheet (UI_UX_GUIDELINES §8) instead of a sideways-scrolling row.
- Overview starts with the four review queues and their counts, then everything else (Best of, KPI report and Audit logs were missing).
- One look for all admin pages: shared header, filters, status pills, loading skeletons, empty states, pagination and success messages (`resources/js/components/admin`). Tables become stacked cards below `md` (§7). Dates read "20 Dec 2026" in Manila time (§16).
- Publication review: a supplier's profile opens in place of the list (it used to open below the table), with tagline, social links and package prices. Verification review: on phones the submission replaces the list.
- Every decision dialog names the supplier affected and uses an explicit verb instead of "Confirm" (§12). Matching limits moved below the event request list.

### Fixed
- Audit logs, Publication review and Verification review showed only the first page (50 / 20 / 20 rows) with no way to reach the rest; they now have pagination.
- Removing evidence used a browser prompt that ignored a too-short reason silently; it is now a dialog. A failed evidence download now shows an error.
- The event request follow-up dialog could be taller than the screen without scrolling.

### Added
- Tests: `admin-shell.test.tsx` (7). No API, database or permission change.

## 2026-12-23 - WP-3.6 Phase 3 QA

### Decided
- Owner override of rule 10: WP-3.6 is done in code; owner real-data check and lead-quality review pending. Phase 3 exit gate: code complete; owner real-data check + lead-quality review pending.
- **Ranking default (provisional default, owner to confirm 2026-12-23):** in supplier relevance a supplier without a response rate (below the BR-275 sample) ranks as a neutral 0.5, so a measured low rate (even 0%) ranks below it and a high rate above it.
- All calendar dates for analytics and caps are Asia/Manila dates: stat dates, search-log dates, dashboard and KPI periods, KPI months, the nightly refresh window and the monthly lead cap (`App\Support\LocalDate`).
- An account deletion request cancels the customer's live event requests at once, so their leads and pending proposals expire then, not at the purge 30 days later.

### Fixed
- Relevance put a measured 0% response rate above "no data" (`SupplierDiscoveryController`).
- `supplier_daily_stats.stat_date`, `search_logs.searched_on` and the dashboard/KPI periods used UTC days while the nightly job and the cap used Manila.
- Leads of a customer who asked to delete the account stayed live for 30 days (`AccountController::destroy`).
- `/account/event-requests` scrolled sideways once a request had proposals (`min-w-0` on the comparison wrappers).

### Added
- `docs/qa/PHASE_3_QA.md`: matching rule → test map, contact-harvesting matrix, fixes, open owner items.
- Fix: event-request date validation and expiry, inquiry event dates, and proposal `valid_until` validation, expiry and acceptance use the Manila calendar day (`LocalDate::today()`), not the UTC day (they ran up to 8 hours late); the proposal editor's date minimum follows.
- Tests: `LeadMatchingApiTest` +2 (fairness spread over 20 requests; Manila month boundary of the cap), `AnalyticsApiTest` +2 (neutral ranking; new-year stat-date edge), `LeadInboxApiTest` +1 (deletion request expires leads and proposals), `Phase3LeakageApiTest` +1 (notices and both exports after a share; suspended customer); E2E-10 (WP-3.6) "Share my contact" with layout checks for the comparison, the proposal page and the Leads tab.

## 2026-12-23 - WP-3.5 Lead and profile analytics; admin KPI report

### Decided
- Owner override of rule 10: WP-3.5 is done in code; owner real-data check pending.
- **BR-275 provisional default (owner to confirm, OD-21):** response rate over the trailing 90 days, shown and used in ranking only from a sample of 5 inquiries + leads. Formula: (inquiries marked responded, also when closed afterwards, + leads with a sent proposal) / (non-spam inquiries received + leads delivered).
- **BR-276 provisional default (owner to confirm):** `search_logs` kept 90 days.
- "Most viewed" (§7.4, BR-096/BR-271) uses `suppliers.views_30d`, the trailing 30 days of profile views (Asia/Manila), refreshed nightly. The default order is unchanged; response rate joins relevance (§7.4 step 5) only for suppliers over the minimum sample.
- KPI report shows real recorded data only (BR-278): no targets, benchmarks or projections; a figure with nothing to count shows "Not enough data". Search → profile click-through is not measured (search logs carry no visitor link). No external analytics (BR-279).

### Added
- Migration `2026_12_23_180000_add_response_rate_and_search_logs` (additive): `suppliers.response_rate`, `suppliers.response_sample`, index on `views_30d`; `search_logs`.
- `php artisan suppliers:refresh-views` (daily 00:15 Asia/Manila, `withoutOverlapping`); `App\Services\Analytics\ResponseRate`; `SearchLog` (Prunable, 90 days).
- `GET /suppliers?sort=most_viewed` (and the category/location listings); Home Suppliers sort menu "Most viewed".
- Supplier dashboard: lead cards for the last 30 days (Leads received, Leads viewed, Leads declined, Proposals sent, Proposals accepted, Contact shares; hidden when zero in both periods, comparison only with a previous number) and "Response rate N% · last 90 days · based on N inquiries and leads" once the sample is met.
- Admin **KPI report** at `/admin/kpis` (`GET /api/v1/admin/kpis?days=30|90`, permission `analytics.platform`): supply, demand and lead quality, discovery (§20.1–20.2).
- Tests: `AnalyticsApiTest` (11), `SupplierStatsApiTest` updated; Vitest `admin-kpis.test.tsx` (3), `supplier-dashboard-stats.test.tsx` +2, `home-explore.test.tsx` +1; E2E layout check for `/admin/kpis`.

### Not built
- CSV export; search → profile click-through; monthly unique visitors (§20.2) and business KPIs (§20.3, Phase 4); Pro analytics levels.

## 2026-12-23 - WP-3.4 Proposal comparison, acceptance and "Share my contact"

### Decided
- Owner override of rule 10: WP-3.4 is done in code; owner real-data check pending.
- **BR-188 provisional default (owner to confirm):** at most one accepted proposal per requested service per event request. Accepting a second one for the same service is refused (`409 CATEGORY_ALREADY_ACCEPTED`); there is no undo.
- **BR-187 provisional default (owner to confirm):** once accepted, the supplier cannot withdraw the proposal (`409 PROPOSAL_ACCEPTED`); accepted proposals do not expire.
- The contact share follows DATABASE_DESIGN: it is stored on the supplier's lead (`lead_distributions.contact_shared_at`, `contact_shared_via` = `proposal_accepted` | `customer_shared`, `contact_shared_by_user_id`) plus `contact_share_consent_text_id` for the consent wording version (BR-171, §14.3). One per request and supplier (the lead's unique key). The first share is kept; it cannot be undone.
- No contact data is copied. While a share exists, the supplier sees the customer's current account name, email and mobile number (`user_profiles.mobile_number`). Nothing is shown once the customer asks to delete the account, and the 30-day purge deletes the request with its leads, so the share goes too.
- New consent wording `proposal.share_contact_with_supplier` (`draft-v1`, legal review OD-11) shown in the Accept and Share dialogs; the box must be ticked (`consent` accepted).
- Accept needs a `sent`/`viewed` proposal, valid until today or later (BR-184) and a live request (BR-189). Share needs a live lead for that supplier on the customer's own request (not declined or expired).
- Copy: Accept dialog says "This is not a booking or payment. You and the supplier agree the details directly."; after accepting, "You accepted {Supplier}'s proposal. This is not a booking or payment — confirm details and payment directly with the supplier." (FUNCTIONAL_REQUIREMENTS copy). Never "Book".
- Notices (in-app only, no contact data): supplier `proposal.accepted` ("Your proposal for {service} was accepted — the customer shared their contact details."), supplier `lead.contact_shared`.

### Added
- Migration `2026_12_23_170000_add_contact_share_and_proposal_acceptance` (additive; MySQL CHECK pairing the share columns) and `supplier_proposals.accepted_at`.
- `ProposalStatus::Accepted`, `ContactShareReason`, `ContactShareService` (row locks: request, lead, proposal), `AcceptProposalRequest`, `ShareContactRequest`; audit `proposal.accepted`, `lead.contact_shared` (ids only).
- Customer API: `POST /me/proposals/{ulid}/accept`, `POST /me/event-requests/{ulid}/share-contact`; `MyProposal` gains `can_accept`, `can_share_contact`, `contact_shared_at`, `accepted_at`. Supplier `Lead` gains `shared_contact` (null until shared); `SupplierProposal` gains `accepted_at`.
- `/me/export` gains `contact_shares` (request, supplier, reason, time, consent version).
- Customer: Account → Event requests compares proposals per service (one column per proposal, three fit, more scroll sideways; rows supplier, total, inclusions, validity, status, actions) with **Accept** and **Share my contact**; the proposal page has both too. Supplier: Leads detail shows a **Contact details** card once shared; withdraw is hidden after acceptance.
- Tests: `ContactShareApiTest` (8), `Phase3LeakageApiTest` +2 (contact-harvesting checks); Vitest `customer-proposals.test.tsx` +2, `supplier-leads.test.tsx` +2; E2E-10 completed (two suppliers, compare, accept, contact for that supplier only). E2E fixtures add a second matched supplier "Rival Studio" with its own owner.

### Not built
- Undoing an acceptance or a share; choosing which contact fields to share (the account contact is shared as a whole); proposals for direct inquiries; email notices (OD-16).

## 2026-12-23 - WP-3.3 Proposals and proposal items

### Decided
- Owner override of rule 10: WP-3.3 is done in code; owner real-data check pending.
- Tables follow DATABASE_DESIGN names: `supplier_proposals`, `proposal_items`. Lead-based proposals only: `supplier_inquiry_id`, `accepted_at` and the item category are not added until a work package writes them (rule 8). FKs cascade (as `lead_distributions` does) so the account purge keeps working.
- One proposal per lead that is not withdrawn (DATABASE_DESIGN); after withdrawing, the supplier may write a new one. A declined or expired proposal ends it.
- States `draft` → `sent` → `viewed` → `declined` | `expired` | `withdrawn` (BR-182). `accepted` is WP-3.4.
- The lead becomes `responded` when a proposal is sent and goes back to `viewed` if the supplier withdraws it (so the supplier may decline the lead afterwards).
- Totals are computed on the server in integer centavos, half-up per line (BR-183); any total the client sends is ignored. Limits: 1–30 items, quantity > 0 and ≤ 10,000 (2 decimals), unit price ₱0–₱999,999.99, title ≤ 150, summary ≤ 5,000, terms ≤ 2,000.
- Valid until: from today to the event date. Sent proposals past that date expire daily (`proposals:expire`, BR-184). When a request stops being live, its draft and unanswered proposals expire with its leads (BR-189).
- The customer may decline with an optional reason (≤ 255 characters); the supplier sees the reason with contact details masked.
- Lead notes (and decline reasons) shown to suppliers mask emails and phone-like numbers as "[contact removed]" on output; the stored text is unchanged.
- Notices (in-app only): customer `proposal.received`; supplier `proposal.declined`. No notice on viewed, withdrawn or expired (the docs define none).

### Added
- Migration `2026_12_23_160000_create_supplier_proposals_tables`: `supplier_proposals`, `proposal_items` (MySQL CHECKs on amounts), `lead_distributions.responded_at`.
- `ProposalStatus`, `LeadDistributionStatus::Responded`, `SupplierProposal`, `ProposalItem`, `ProposalService` (row locks: request, then lead), `ContactMask`, command `proposals:expire` (daily, without overlapping), rate limiter `proposals` (30 sends per hour per user).
- Supplier API: `PUT /supplier/businesses/{ulid}/leads/{ulid}/proposal`, `POST …/proposal/send`, `POST …/proposal/withdraw`; the lead now carries `responded_at` and `proposal`.
- Customer API: `GET /me/event-requests/{ulid}/proposals`, `GET /me/proposals/{ulid}` (marks viewed), `POST /me/proposals/{ulid}/decline`.
- Supplier Leads tab: **Send a proposal** editor (optional start from a package, items with qty × unit price and a live total, valid until, terms, Save draft / Send proposal, Withdraw). Customer: proposals per service under each event request, and `/account/proposals/{ulid}` with **Decline proposal**.
- Fixed: on a 360 px phone, Account → Event requests scrolled sideways when a request showed "Shared with 1 supplier, 1 declined" beside **Cancel request** (they now wrap).
- Tests: `ProposalsApiTest` (8), `ContactMaskTest` (9), `Phase3LeakageApiTest` +1; Vitest `customer-proposals.test.tsx` (2), `supplier-leads.test.tsx` +1; E2E-10 (part: send, view, decline).

### Not built
- Accept, comparison view and "Share my contact" (WP-3.4); proposals for direct inquiries; editing or deleting a draft from a separate list; email notices (OD-16).

## 2026-12-23 - WP-3.2 Lead inbox and status tracking

### Decided
- Owner override of rule 10: WP-3.2 is done in code; owner real-data check pending.
- Lead states use the DATABASE_DESIGN names: `delivered` (was `sent` in WP-3.1; the migration renames existing rows), `viewed`, `declined`, `expired`. `responded` waits for proposals (WP-3.3), `invalidated` for the refund rule (Phase 4). No "interested" state (not in the docs).
- What a supplier sees follows §8.5 / BR-170 exactly: event type, full event date, town, guest count, budget band, requested services and notes. Budget bands are placeholders until the owner sets them (BR-172 TBD): under ₱10,000, ₱10,000–₱29,999, ₱30,000–₱49,999, ₱50,000–₱99,999, ₱100,000–₱199,999, ₱200,000 and up.
- Decline reasons (optional): not available, outside area, budget too low, not a fit, other. Declining is free.
- A request that is cancelled, closed, expired, rejected as spam or deleted expires its open leads; a supplier's decline is kept.
- The customer sees how many suppliers declined (a count, never which). No customer notice on view or decline (none in the docs).
- `lead_matches` keys on (request, category, supplier) instead of `event_request_service_id`, matching `lead_distributions`; no scalar `score` column (ranking is an ordered tuple, stored in `criteria`).

### Added
- Migration `2026_12_23_150000_create_lead_matches_and_lead_inbox_columns`: `lead_matches`; `lead_distributions.viewed_at`, `declined_at`, `decline_reason`, index (supplier, status); status default `delivered`.
- `LeadMatchingService` upserts one `lead_matches` row per supplier offering each requested category, with the first failed criterion (`location`, `budget`, `guests`, `not_published`, `not_verified`, `entitlement`, `already_holding`, `lead_cap`, `cap_reached`) or selected, in the matching transaction.
- Supplier API: `GET /supplier/businesses/{ulid}/leads`, `GET …/leads/{ulid}` (marks viewed), `POST …/leads/{ulid}/decline`. `LeadInboxService`, `SupplierLeadResource` (allowlist), `DeclineLeadRequest`.
- Supplier profile **Leads** tab (`/supplier/{slug}/leads`; `/supplier/leads` now opens it): list with status filters, detail, Decline dialog, "Customer contact details are shared only if the customer chooses you."
- Admin event request detail: lead status and a **Candidates considered** table.
- Event request form: notes hint "Matched suppliers see these notes. Don't add your name, phone or email here."
- Tests: `LeadInboxApiTest` (6), `Phase3LeakageApiTest` (1), shared `Tests\Concerns\MatchingFixtures`; Vitest `supplier-leads.test.tsx` (4); E2E-07/E2E-09 extended (supplier opens the lead from the notice and declines).

### Not built
- Daily lead cap (OD-15 set none), availability (`unavailable`), proposals (`responded`, WP-3.3), contact reveal (WP-3.4), admin invalidate.

## 2026-12-23 - WP-3.1 Matching engine and lead distribution

### Decided
- Owner started Phase 3 before the Phase 2 owner check and exit gate (owner override of rule 10). WP-3.1 is done in code; owner real-data check pending.
- **OD-15 (owner, 2026-12-23):** at most 5 suppliers per requested category per event request; each supplier at most 20 matched leads per calendar month (Asia/Manila); both admin-editable in the database. MASTER_BLUEPRINT §21 still lists OD-15 as open; this entry records the decision.
- Owner approved using the frozen `platform_settings` table and `PlatformSetting` for these values (rule 8). Keys: `lead_max_suppliers_per_category` (already seeded, 5) and new `lead_monthly_cap_per_supplier` (20). No daily cap (BR-153's daily cap not set by the owner).
- One lead per (request, supplier), per §8.3.6 "not already holding this request" and BR-157: a supplier offering two requested services receives the request once, under the first requested category it matches.
- No match: the request goes back to `submitted` with `matched_at` set, stays in the admins' Submitted list, and the customer gets the FUNCTIONAL_REQUIREMENTS §5.2 wording per unmatched service (BR-158).

### Added
- `lead_distributions` table and `event_requests.matched_at` (migration `2026_12_23_130000_create_lead_distributions_table`, additive).
- `LeadMatchingService`, queued `MatchEventRequest` job (dispatched on submit, unique per request) and `php artisan event-requests:match {ulid?}`. §8.3 criteria: category; town or its whole province; budget (cheapest package ≤ budget × `lead_budget_tolerance` when both have prices); published, Facebook Page, not suspended, verified (`matching_require_verified`); `leads.matching` entitlement; monthly cap; not already holding the request. Availability is unknown for everyone (`supplier_unavailable_dates` not built). Guests mirror discovery.
- Ranking per §7.4 (no keyword): guests fit, priced within budget, exact town before province-wide, completeness, verified, last activity (by day); ties → fewest leads in the last 7 days, then a stable per-request hash. Paid plans do not change order.
- In-app notices: matched supplier members "New event request lead for {category} in {town}." linking to `/supplier/leads?business=` (redirects to the dashboard until WP-3.2); customer "Suppliers found…" with the real count or the honest no-match text. No contact data.
- Admin: event request detail lists matched suppliers and has **Run matching again**; super admins edit **Matching limits** on the Event requests page (`settings.manage`, audited).
- Customer copy: "Suppliers can't see it yet" replaced; Account shows "Shared with N suppliers" and unmatched services.
- Tests: `LeadMatchingApiTest` (16); E2E-07 extended with E2E-09's matching part (supplier sees the notice).

### Not built
- `lead_matches` (every candidate with score and reason, BR-156/REQ-M21-03), daily caps, supplier lead inbox (WP-3.2).

## 2026-12-23 - WP-2.9 Phase 2 QA

### Decided
- Owner override of rule 10: WP-2.9 is recorded as done in code; owner real-data check and the OD-11 privacy sign-off are pending. Phase 2 exit gate: code complete, those two pending.

### Fixed
- `/me/export` now includes `notifications` (in-app notices) and `content_reports` (reports the user filed while signed in; never the admin's resolution note).
- `account:purge-deleted` clears `reporter_user_id` and `reporter_email` on the content reports the account filed; the reports stay for moderation history.
- Part 1 (merged earlier into `main`): favorites idempotency, deleted suppliers in Saved, Save/Unsave flicker.

### Added
- `Phase2LeakageApiTest` covers reports, contact clicks, category details and `guests`/`attr` filters, album tags (feed and supplier list), videos, service specs, the public write endpoints and the customer's own `/me` lists; more private keys (`reporter_email`, `reporter_ip_hash`, `resolution_note`, `visitor_hash`, spam fields, `outcome`, budgets).
- E2E: E2E-06 settings, data download and account deletion (separate `leaver-*` fixture customers); E2E-08 signed-in inquiry, supplier marks viewed and responded, customer sees the status and notifications (inquiry messages are not built). Layout checks for notifications, category, location, supplier dashboard, admin messages and admin categories pages.
- `docs/qa/PHASE_2_QA.md`: results, privacy review and open findings for the owner and OD-11 (inquiry and event-request retention, Q-05 vs BR-291, out-of-date privacy doc §4, no retention for content reports, upload consent wording).

## 2026-12-23 - WP-2.7 In-app notifications

### Decided
- Owner (2026-12-23): WP-2.7 is **in-app only, no email** (OD-16 still open; the WP-2.7a admin supplier email is unchanged). Owner override of rule 10: done in code, owner real-data check pending.

### Added
- `App\Notifications\InAppNotice` on Laravel's `database` channel and the existing `notifications` table (no migration). Sent synchronously inside the same transaction as the change. `data` = type key, display text, relative link; never contact details, messages, budgets, admin reasons or IPs.
- Events: supplier members (active, accepted only) on a new inquiry (not spam-flagged), publication decisions (published, unpublished, rejected, suspended, reinstated; no reason, as the supplier area does not show it), verification decisions (verified, needs info, rejected, revoked) and a moderation photo removal. Linked active customers when the supplier marks their inquiry seen or replied, and when their event request is closed (a spam rejection also reads as closed) or expires.
- API `/me/notifications` (20 per page, allowlisted), `/unread-count`, `/{id}/read`, `/read-all`; own rows only, others `404`. See `docs/API_DOCUMENTATION.md` §5.17.
- Header bell for signed-in customers and suppliers: unread count as text ("Notifications, N unread"), menu with the latest 10, mark read on click, **Mark all as read**, **See all notifications**; count polled every 60 s only while the tab is visible. Page `/account/notifications` with paging; avatar menus link to it.
- Retention: `App\Models\Notification` (mass-prunable via the daily `model:prune`): read notices after 90 days, all after 180. `account:purge-deleted` deletes the user's notices.

### Not built
- Email notifications (OD-16), preferences, push, realtime. Admins get no notices.

## 2026-12-23 - WP-2.5 Event requests

### Decided
- Owner (2026-12-23), **PRD Q-03:** after a customer submits an event request it is saved; the customer sees "Request received" and its status in Account; admins see the list and follow up by hand; **no supplier sees requests until Phase 3 matching.** The owner also waived CLAUDE.md rule 10 for this WP: done in code, owner real-data check pending.

### Added
- Migration `2026_12_23_120000_create_event_requests_tables` (additive): `event_requests` (ULID, customer, event type, active Negros city/municipality, date, guests, optional `budget_total`, notes ≤2000, `status`, `consent_text_id` + `consent_given_at` (BR-132), admin-only `admin_note`, soft deletes) and `event_request_services` (request ↔ category, unique pair; the unique index is named `event_request_services_request_category_unique`). The table name follows `docs/DATABASE_DESIGN.md`; per-service budgets are not built.
- Enum `EventRequestStatus` with all §8.2 states; Phase 2 only moves `submitted` → `cancelled` (customer), `closed` / `rejected_spam` (admin, note required) and `expired` (scheduler). `draft`, `matching`, `open` wait for Phase 3.
- Customer API `/me/event-requests` (list, create, show, cancel; customers only; 1–5 active categories; date today or later; consent required; limiter `event-requests` 5 saved requests per day per account). A spam rejection reads as `closed` to the customer; the admin note is never shown to them.
- Daily `event-requests:expire` (scheduled with `withoutOverlapping`): live requests whose event date has passed become `expired` (BR-134).
- Admin API and page **Event requests** (`event-requests.moderate`, already seeded for admin and super admin): filters by status, service, town and event date; Follow up dialog with the customer's name, email and mobile (each view audited as `event_request.contact_viewed`); Mark closed / Reject as spam with an admin-only note. Audit rows carry ids and states only.
- Pages `/account/event-requests` (status badges, Cancel request) and `/account/event-requests/new` ("Plan an event"; the consent wording is the current `event_request.share_with_matched_suppliers` text, passed as a page prop). Success copy: "Request received — Suppliers can't see it yet; our team may follow up." Entry points: Home footer bar **Plan an event**, customer avatar menu **Event requests**, an Account section.
- Data export includes `event_requests`; `account:purge-deleted` deletes the account's event requests (no supplier holds a copy in Phase 2).
- API: see `docs/API_DOCUMENTATION.md` §5.16.

### Not built
- BR-291 anonymization of event details 12 months after the event date for accounts that stay active (`shortcut:` in `PurgeDeletedAccounts`); per-service budgets; drafts; customer "close"; matching and distribution (Phase 3).

## 2026-12-23 - WP-2.13 Catalog specs, album tags and before/after

### Added
- Migration `2026_12_23_110000_create_album_tags_and_offering_specs` (additive): `portfolio_album_attribute_values` (album, attribute, option; unique per album/attribute/option; index option + album; the option FK is named `album_attribute_values_option_foreign` because the default name is over 64 characters) and nullable JSON `specs` on `supplier_services` and `supplier_packages`.
- Category details now have four scopes (category architecture §4 rule 5): **business** (as in WP-2.12), **album tag** (single/multi choices only; may be a filter and counts toward the 3-filter cap), **service spec** and **package spec** (display only, never filters). New value type **short text** (≤120 characters) for service and package specs only. Admin Details dialog: "Shown on" select and the Short text type.
- `CategoryAttributeSeeder` (firstOrCreate, never overwrites; definitions only): Event Styling album tag **Theme** (rustic, boho, classic and elegant, modern, kiddie or character, Filipiniana, garden; a filter), Hair & Makeup album tag **Look** (natural, glam, bridal, debut, airbrush; not a filter), Rentals service specs **Quantity available** (number, pcs) and **Size or dimensions** (short text), Sounds & Lights service specs **Good for up to** (number, pax) and **Power requirement** (short text), Catering package spec **Number of courses** (number).
- Supplier: album dialog **Layout** (Gallery / Before & after) and tag chips for the album's category (or all the business's categories when the album has none); service and package forms show the category's spec fields. Changing a service's or package's category without new specs clears its specs; changing an album's category keeps only the tags that still apply.
- Public profile: album cards show tags and "Before & after"; a before/after album opens the viewer two items at a time (1st = Before, 2nd = After, side by side on desktop, stacked on phones; an odd last item alone). **Catalog** presentation: a grid of service cards (cover from a linked visible album, name, unit price, specs) before packages. **Menu** presentation: inclusions as a "Menu" list; "per head" only when the linked service is priced per head. Specs are shown as stated, labeled from the active definitions; stale keys are hidden.
- Filters: album tags marked as filters appear under "{Category} details"; on the Work feed a photo matches when its visible album carries the tag, on the Suppliers list a supplier matches when one of its visible albums does. Tags never change the order.
- API: see `docs/API_DOCUMENTATION.md` §5.15.

### Changed
- Portfolio and video rights checkbox and the server message now also state consent from the people shown (category architecture §5.6). Copy only; the final wording is an **OD-11** legal item.

## 2026-12-23 - WP-2.12 Category details, filters and presentation

### Added
- Category **Rentals & Equipment** (`rentals`, icon `chair`, presentation `catalog`) in `SupplierCategorySeeder`; gowns and attire are a Rentals specialty (CAT-1).
- `supplier_categories.presentation` (`gallery`, `menu`, `venue`, `catalog`, `performer`; enum `CategoryPresentation`), set for catering and cakes (menu), venues (venue), sounds-lights and rentals (catalog), hosts-entertainment (performer). Admins change it in the category dialog ("Profile emphasis").
- Category details: `category_attributes`, `category_attribute_options`, `supplier_attribute_values` (category architecture §5.1–5.2). `CategoryAttributeSeeder` seeds the proposed specialty and filter lists for all 11 categories as admin-editable definitions (CAT-4), at most 3 filters per category; no values for any supplier. Admin **Details** button on Categories: add a detail (several choices, one choice, yes, number), rename, use as filter, deactivate; add or deactivate choices. Nothing is deleted.
- Supplier editor: **Details for {category}** sections in Edit profile info (chips, number with unit, switch), saved per category, labelled "as stated by you"; a venue is reminded to show its address. Checklist item "Add details for {main category}" (not scored).
- Public: profile highlights (chips in the info column, "As stated by the supplier"), a Details list on About, default tab **Menus & packages** (menu) or **Catalog** (catalog) instead of Work, supplier card line "Category · one highlight", menu and catalog category pages open on Suppliers.
- Filters: **Guests** (menu and venue categories, coordinators) and **{Category} details** (one category selected; collapsed on phones) in the Filter panel; URL params `guests` and `attr=key:option,…` on suppliers and the feed. Suppliers without guest numbers stay listed after matches; details only narrow the list and never change the order.
- API: see `docs/API_DOCUMENTATION.md` §5.14.
- Migration `2026_12_23_100000_create_category_attributes_tables` (additive; adds index `supplier_packages(supplier_id, is_active, max_guests)`).

### Changed
- Removing a category from a business deletes its detail values in the same transaction.
- Icon hints no longer say Lucide (icons are Dafyn).

### Decided
- Owner (2026-12-23): CAT-1 gowns and attire = a Rentals specialty; CAT-2 WP-2.12 approved; CAT-3 video links count toward the cap (built in WP-2.10); CAT-4 the proposed lists are admin-editable seeds.

### Not built (WP-2.13)
- Album-scope details (theme tags, `portfolio_album_attribute_values`), service/package `specs`, the catalog grid, before/after `pairs` layout. (Built in WP-2.13, see above.)

## 2026-12-22 - WP-2.11 Content reports

### Added
- **Report** in the photo viewer rail and **Report this profile** on the profile About tab open a dialog: reason (copyright, impersonation, inappropriate, spam, fraud, something else), details (required for "something else"), optional email for guests. Signed-in users are recorded by account. The answer is "Thanks — an admin will review this."; no email is sent.
- `POST /api/v1/reports` (public, new `reports` limiter 5/hour per IP and per signed-in user, HMAC IP hash). Only publicly visible photos/videos and profiles can be reported (404 otherwise). A repeat from the same reporter on a target with an unresolved report adds no second row.
- Admin page **Reports** (`/admin/reports`, admin menu; open count on the admin overview): status filter, cards with thumbnail, supplier link, reason, details, reporter email and the number of open reports on the same target; **Dismiss**, **Remove photo** and **Suspend supplier**, each needing a note. Resolving one report resolves every unresolved report on the same target with the same outcome.
- API (`suppliers.moderate`): `GET /api/v1/admin/reports`, `POST /api/v1/admin/reports/{ulid}/dismiss`, `POST /api/v1/admin/reports/{ulid}/action`. Remove sets the item's `moderation_status = removed` (it leaves the feed and profile through the existing scope); Suspend reuses the existing suspend transition. Audited with ids only (`content_report.dismissed` / `content_report.actioned`, `portfolio.removed`, `supplier.suspended`).
- Supplier Manage photos shows a removed item as "Removed by foreventsPh"; it still uses a slot until the supplier deletes it.

### Decided
- Owner: build R-6 content reports and unfreeze `content_reports` for it (CLAUDE.md rule 8). No migration: the Phase 1 table is used as is. `platform_settings` stays frozen.


### Added
- Admin page **Message suppliers** (`/admin/messages`, admin menu): send a plain-text service notice to all suppliers, those with verification pending (`pending`, `needs_info`), verified suppliers, those whose profile is not submitted (`draft`), or one supplier found by name. A group can be narrowed by **Category** and **Area** (where the supplier serves; a province includes its towns). **Send** first shows "This will email N suppliers." and needs **Confirm send**. Owner request; first slice of WP-2.7, taken ahead of WP-2.6.
- Recipients are the active member accounts of non-deleted suppliers in the audience, at their Google-verified sign-in email; a person who belongs to several matching suppliers gets one email. Each person gets their own queued `SupplierMessage` email (no shared To/CC). Each send is audited as `suppliers.messaged` with audience, category/area when used, subject and recipient count only (no addresses, no body).
- API (`suppliers.moderate`): `GET /api/v1/admin/supplier-messages/suppliers?q=`, `GET /api/v1/admin/supplier-messages/count`, `POST /api/v1/admin/supplier-messages`.

### Not changed
- Mail still uses the `log` mailer (owner decision 2026-12-22): emails are written to `storage/logs/laravel.log`, not delivered, until OD-16 picks a provider. No in-app notifications, no push, no promotional mail (needs a supplier opt-in first). No new tables.

## 2026-12-22 - WP-2.6 Customer inquiry history

### Added
- A signed-in customer's inquiry is linked to their account: `POST /suppliers/{slug}/inquiries` sets `customer_user_id` when the request has an active account with the customer role. Guests, supplier-only and admin accounts stay unlinked.
- `GET /api/v1/me/inquiries` (signed in, active, 20 per page): own rows only; allowlisted fields (inquiry id, supplier name / slug / logo, event type, event date, sent date, status). Status is mapped `new → sent`, `viewed → seen`, `responded → replied`, `closed → closed`; a spam-flagged inquiry shows as `sent`. A supplier that is no longer listed shows by name only (no slug, no logo). Never returns the IP hash, spam score or flag, the supplier's outcome or any contact details.
- Page `/account/inquiries` (signed in): supplier logo and name (linked while listed), event type and date, sent date and a text status badge ("Sent", "Seen by supplier", "Supplier marked as replied", "Closed"); empty state "You haven't sent any inquiries yet." with **Explore suppliers**; Previous/Next paging. Linked from Account settings and the avatar menu next to Saved ("My inquiries" in the supplier menu).
- The inquiry dialog pre-fills name, email and mobile number from a signed-in customer's account; all stay editable.
- `GET /me/export` adds `inquiries[]`: what the customer entered (supplier name, contact fields they typed, event type, date, location, guests, budget, message), status and sent date.
- Migration `2026_12_22_160000_add_customer_user_id_to_supplier_inquiries` (additive): nullable FK `users`, null on delete, index `(customer_user_id, created_at)`.

### Decided
- Q-05 (owner, 2026-12-22): on account deletion the supplier keeps the inquiry; `account:purge-deleted` clears `customer_user_id`; the existing 30-day anonymization still applies. Needs OD-11 legal review before launch.

### Not built
- Inquiry messages (chat), customer inquiry detail and customer-reported outcome stay out of scope.

### Verification
- `php artisan test` 255 passed; `vendor/bin/pint --test` passed; `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` 205 passed (32 files); `npm run build` passed; `npm run test:e2e` 50 passed.

## 2026-12-22 - WP-2.10 Event albums and video links

### Added
- Event albums (owner decision AUD-1; ADR-0005 amended). On Manage photos a supplier creates albums in a dialog (title, description, event type, event month, town, category, service shown, visibility), edits them (including the cover photo), reorders them with ↑/↓ and deletes them; each photo or video has an **Album** select. Deleting an album keeps its items as loose work.
- Public profile Work tab: album cards first (4:3 cover, title, event type · month, item count), then the loose items under **More work**. A card opens the photo viewer scoped to that album with the album title in the header.
- Video links (BR-068, owner decision CAT-3): **Add video link** accepts YouTube, Vimeo and Facebook video links with a rights confirmation. A video counts toward the plan's portfolio limit. On the profile it shows as a branded play tile (no third-party thumbnail) and plays in a lazy, titled embed (`youtube-nocookie.com`, `player.vimeo.com`, Facebook video plugin) only when opened. Videos stay out of the Home photo feed and supplier card previews.
- API: `GET/POST /supplier/businesses/{supplier}/albums`, `PATCH/DELETE …/albums/{album}`, `PATCH …/albums/reorder`, `POST …/portfolio/videos`; `PATCH …/portfolio/{item}` accepts `album`. Profile `GET /suppliers/{slug}` adds `albums[]` and per-item `type`, `video`, `album`; feed items add `album: { title } | null`. Audit actions `supplier.portfolio.album.*` and `supplier.portfolio.video_added` (ids only).
- Migration `2026_12_22_150000_add_category_service_layout_to_portfolio_albums` (additive): `portfolio_albums.supplier_category_id` and `supplier_service_id` (nullable FKs, null on delete), `layout` (varchar 16, default `gallery`; `pairs` comes with WP-2.13) and an index on `event_type_id`.

### Changed
- Free plan seed `portfolio.max_photos` 6 → 12 (owner decision AUD-2; OD-05 partly decided). `SubscriptionCatalogueSeeder` seeds 12, and data migration `2026_12_22_150001_raise_free_plan_portfolio_photos_to_twelve` changes the default plan's stored value only where it is still `6` (its rollback only where it is `12`). MASTER_BLUEPRINT §2.3/§10.2 still show the old seed of 6; this entry records the change.
- Feed `event` filter is per photo: a photo in a visible album with an event type matches on that type; other photos fall back to the supplier serving the event type.

### Not changed
- No Content-Security-Policy header is set by the app today, so there is no `frame-src` to extend. When a CSP is added (hosting), allow `https://www.youtube-nocookie.com`, `https://player.vimeo.com` and `https://www.facebook.com` in `frame-src`.

### Verification
- `php artisan test` 248 passed; `vendor/bin/pint --test` passed; `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` 198 passed (31 files); `npm run build` passed; `npm run test:e2e` 48 passed.

## 2026-12-22 - WP-2.8 Supplier dashboard numbers

### Added
- Supplier Dashboard tab: a **Last 30 days** section with Profile views, Photo views, Messenger opens and Inquiries (with a status breakdown), plus Saves and Appreciations totals. A card shows a change against the previous 30 days only when that number is above 0; a card with 0 now and 0 before is hidden; with nothing to show the section says "Numbers appear here once customers visit your profile." Real recorded data only, no benchmarks or projections (BR-278). Owner moved WP-2.8 ahead of WP-2.5–2.7 (AUD-3).
- Profile views and Messenger opens are recorded: the public profile sends one view per load; the inquiry dialog sends a Messenger open when it opens Messenger and when **Open Messenger** is used. Each counts at most once per visitor, per supplier, per day (same keyed daily hash as photo views, nothing raw stored). Members of the supplier, platform admins and detectable bots are not counted; share-preview crawler hits never count. Photo views now also add to the supplier's daily photo-view count.
- Migrations (additive): `2026_12_22_140000_create_supplier_profile_views_table` (de-dup rows, `kind` `view`/`contact`, pruned after 2 days) and `2026_12_22_140001_create_supplier_daily_stats_table` (daily `profile_views`, `photo_views`, `contact_clicks` per supplier, pruned after 13 months, owner decision AUD-4). Both models are picked up by the daily `model:prune`.
- API: `POST /api/v1/suppliers/{slug}/views` (throttle `views`), `POST /api/v1/suppliers/{slug}/contact-clicks` (new limiter `contact-clicks`, 60/min), `GET /api/v1/supplier/businesses/{supplier}/stats?days=30` (members only; Free plan allows 30 days only, other values 422).

### Not changed
- `suppliers.views_30d` stays unused until the Phase 3 "Most viewed" sort. No traffic `source` column (Phase 4, WP-4.4).

## 2026-12-22 - Admin two-factor sign-in removed

### Removed
- Owner decision: admin two-factor sign-in is gone (MASTER_BLUEPRINT §13 updated). Admins sign in with email and password only; role and permission checks are unchanged. An admin who had set up two-factor is no longer asked for a code.
- Removed: Fortify's two-factor feature, `POST /two-factor-challenge`, `POST /api/v1/admin/two-factor` and `/confirm`, the `admin.2fa` / `admin.2fa.page` middleware, the `two-factor` rate limiter, the `/admin/two-factor` page and nav item, the code step on `/admin/login`, `php artisan app:reset-admin-two-factor`, the `ADMIN_TWO_FACTOR_REQUIRED` setting, and `two_factor_enabled` / `two_factor_setup_required` from `Me`.
- Kept: the `users.two_factor_*` columns (frozen schema, CLAUDE.md rule 8) and the `2026_12_22_120000_convert_two_factor_secrets_for_fortify` migration (history).

## 2026-12-22 - WP-2.4 "Best of foreventsPh"

### Added
- Admins pick portfolio photos for a labeled **Best of foreventsPh** row on Home, above the Work grid. The row shows only on the plain Work tab (no search, filter, category or sort) and only when at least one pick exists; it never says "Featured" (reserved for paid placement, BR-251, BR-253). Picks are never sold and do not change the default feed order or any ranking.
- Migration `2026_12_22_130000_add_curation_to_portfolio_items` (additive): `portfolio_items.curated_at` (nullable, indexed) and `curated_by_user_id` (nullable FK users, null on delete).
- API: `POST` / `DELETE /api/v1/admin/portfolio/{item}/curate` (`suppliers.moderate`, admin 2FA), idempotent, audited as `portfolio.curated` / `portfolio.uncurated` (ids only). Picking a photo that is not publicly visible returns `422 PHOTO_NOT_PUBLIC`. `GET /api/v1/portfolio?curated=1` lists picks that are still publicly visible, newest pick first; a pick whose supplier is no longer public drops out by itself. Admin supplier detail `portfolio[]` adds `publicly_visible` and `curated`.
- Admin: an **Add to Best of** / **In Best of** toggle on each public photo in Publication review, and a new **Best of foreventsPh** page (`/admin/best-of`) listing current picks with Remove.

### Verification
- `php artisan test` 224 passed; `vendor/bin/pint --test` passed; `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` 188 passed (29 files); `npm run build` passed; `npm run test:e2e` 48 passed.

## 2026-12-22 - WP-2.3a UX and trust fixes

### Added
- Public profile: "N years in business" and "Events: …" in the info column; a **Share** button next to Save (Web Share, else copies the `/share/suppliers/{slug}` link and says "Link copied" or "Copy failed").
- Supplier inbox: status chips (All · New · Viewed · Responded · Closed) and Previous/Next paging over the existing paginated API; each card shows its own "Updating…" state.
- Admin publication review shows thumbnails of every photo (hidden ones included) and asks for reasons in a dialog with a text box instead of browser prompts. The admin overview links to both review queues.
- Supplier photos: several files can be chosen at once; they upload one after another with a status per file. Captions and alternative text are edited in place; delete asks in a dialog.
- API (additive): `srcset` on feed `image`, profile `portfolio[]` and `preview_photos[]`, built from the real widths of the `thumb`/`card`/`large` variants; admin `GET /admin/suppliers/{supplier}` `portfolio[]` adds `id` and `thumb_url`.

### Changed
- Photo cap (owner decision 2026-12-22): photos the supplier hid no longer count toward `portfolio.max_photos`; visible and hidden-by-plan photos still do. Showing a hidden photo again re-checks the cap under the supplier row lock and returns 422 when the plan is full. The usage shown to the supplier uses the same count.
- The inquiry dialog uses the Radix dialog: focus stays inside, Escape closes it, focus returns to the button that opened it, and it fills the screen on phones. The Messenger handoff is unchanged.
- Header account menus close on Escape and on a click outside; admins get a Sign out on public pages. Header search, checklist buttons, viewer avatar and photo-manager buttons are at least 44 px.
- Category and location pages use Home's toolbar (Filter panel, search with Work | Suppliers, Sort) with their own category or location fixed. A real location with no suppliers says "No suppliers serve {name} yet." instead of "Location not available".
- Home names the open area from the active locations (one active city or municipality, else "Negros") instead of a fixed "Kabankalan City".
- Images: `srcset` and `sizes` on Home cards, supplier-card strips, profile Work tiles, More Like This and the photo viewer (which also gets width, height and `decoding="async"`); the feed-card logo loads lazily.
- Supplier dashboard shows the active business; profile links go straight to the slug URLs; the tagline row shows the Plus icon only while empty.

### Removed
- `components/public/discovery-filters.tsx` (replaced by Home's Filter panel), `components/system/api-status.tsx` (unused), the unused `masonry` FeedCard variant, and the unused `listCategorySuppliers`/`listLocationSuppliers` client calls. The Home tests formerly in `api-status.test.tsx` now live in `home-page.test.tsx`.

### Fixed
- The inbox empty state no longer mentions a "contact verification" step that does not exist (OD-03).
- Profile Work tiles use the photo id as their React key.

### Verification
- `php artisan test` 216 passed; `vendor/bin/pint --test` passed; `npm run lint` clean; `npm run typecheck` passed; `npx vitest run` 181 passed (28 files); `npm run build` passed; `npm run test:e2e` 46 passed.

## 2026-12-22 - One Laravel app with React through Inertia (ADR-0007)

### Changed
- Architecture: the separate React SPA (`foreventsph-frontend/`) and Laravel API (`foreventsph-api/`) are now one Laravel application at the repository root. React pages live in `resources/js/pages` and render through Inertia (no SSR); page loads get their data as Inertia props, in-page actions call the same app's `/api/v1` from the same origin. Supersedes ADR-0002 §2.
- Page access is checked by Laravel before a page renders: signed-in pages redirect to `/sign-in?redirect=…`, supplier pages to `/supplier/login`, admin pages to `/admin/login`, and admins without 2FA to `/admin/two-factor`. The React route guards are gone.
- Page titles, descriptions, canonical and Open Graph tags are rendered by Laravel (`resources/views/app.blade.php`); the build-time prerender script is gone. Unknown pages and unpublished suppliers return HTTP 404 with the "Page not found" page.
- Sign-in, admin two-factor and password reset use Laravel Fortify: `POST /login`, `/two-factor-challenge`, `/logout`, `/forgot-password`, `/reset-password` replace the `/api/v1/auth/…` versions. Messages and rules are unchanged. Migration `2026_12_22_120000_convert_two_factor_secrets_for_fortify` re-encrypts stored 2FA secrets (additive, reversible).
- PWA: the service worker and manifest are built by Vite and served at `/sw.js` and `/manifest.webmanifest`.
- Browser tests run against the real app on :8001 with a throwaway SQLite database and synthetic fixtures, not a mocked API.
- `composer dev` runs the server, the queue worker and Vite. CORS now allows no origin by default; `FRONTEND_URL`, `CORS_ALLOWED_ORIGINS` and `VITE_API_*` are retired.

### Fixed
- Saved suppliers showed "No longer available": the list sent unloaded supplier relations as `{}`, which the page rejected (WP-2.2).

### Verification
- `php artisan test` 209 passed; Vitest 172 passed; `npx playwright test` 46 passed; Pint, oxlint and `tsc -b` clean; `npm run build` passed.
## 2026-12-21 - WP-2.3 Appreciations, view counts and Behance-style cards

### Added
- API: `PUT`/`DELETE /me/appreciations/{item}` (signed-in, one per user per photo, `422 OWN_BUSINESS` for the supplier's own members) and `POST /portfolio/{item}/views` (one per visitor per photo per day; a keyed daily hash, no IP or user agent stored; rows pruned after 2 days by `model:prune`, which runs once hosting has a scheduler). Tables `portfolio_appreciations`, `portfolio_views`; counters `portfolio_items.appreciations_count`, `views_count`.
- API: feed items add `appreciations`, `views`, `appreciated`, `supplier.logo_url`; public suppliers add `appreciations`, `saves`, `views`, `preview_photos`; profile portfolio items add `appreciations`, `views`, `appreciated`. No ordering reads them.
- SPA: Appreciate button in the photo viewer; views counted when a photo opens. Work card shows the supplier logo and the photo's appreciations and views. Supplier card copies Behance's People card: four photos, large logo, town, Verified and category badges, Appreciations · Saves · Photo views, and Message.

### Changed
- Account: `GET /me/export` lists the photos the user appreciated; the 30-day purge deletes the user's appreciations and lowers the photos' counts (Data Privacy Act).
- Supplier save totals are shown on supplier cards (aggregate only; owner decision 2026-12-20). The supplier card no longer shows a price.
- Header: Explore, the wordmark and the phone search icon scroll to the top and reload the first page of work, even on Home. The photo viewer shows the supplier logo and puts the action rail beside the photo.

### Verification
- See `progress/HANDOFF.md` §3.

## 2026-12-20 - WP-2.2c Home laid out like Behance's Explore

### Added
- API: `GET /share/suppliers/{slug}?photo={ulid}` returns a link-preview page with Open Graph tags, which then redirects to the SPA. The photo viewer's Share button now shares this URL, so Facebook can show a picture and title. Previews need a public `APP_URL`; Facebook cannot read `localhost`.
- SPA: toolbar with the Filter button, a full-width search pill with the Work | Suppliers switch inside it, and a Sort menu (Work: Newest only). Filter side panel with collapsible Category, Location, Event type, Budget and Verified sections that apply at once; Escape closes it.
- SPA: photo category chips (a real photo of the category), heading row with Personalize your feed for signed-in users, uniform 4:3 grid with the supplier's initial and name, and endless scroll (`useLoadMoreOnScroll`, with a Load more fallback).

### Changed
- SPA: the inquiry form opened from the photo viewer showed white text on white (it inherited the viewer's `text-white`); it now uses the normal text color.
- Home's footer is a slim bar fixed at the bottom with "List your business"; the "For suppliers" band left Home. Other pages keep their footer.
- `UI_UX_GUIDELINES.md`: Home uses a uniform grid with endless scroll instead of masonry with Load more (owner decision 2026-12-20). No API change.

### Verification
- See `progress/HANDOFF.md` §3.

## 2026-12-20 - WP-2.2b Explore merged into Home

### Added
- API: `GET /portfolio` accepts `q`, `location`, `event`, `max_price`, `verified` with the same rules as `GET /suppliers`. `Supplier::scopeMatchingDiscovery` holds those conditions for both endpoints, so a photo matches when its supplier matches.
- SPA: Home search pill with a **Work | Suppliers** switch, a **Filter** button (location, event type, budget, verified; sort on Suppliers) and the category chips, all in URL params. The Suppliers tab shows the supplier list and its total. For you pauses while a search or filter is active.

### Changed
- `/explore` redirects to `/?view=suppliers` with its filters; the directory page and its prerendered page are removed. The header search and links point to Home. `UI_UX_GUIDELINES.md` Home row updated (owner decision 2026-12-20).

### Verification
- See `progress/HANDOFF.md` §3.

## 2026-12-20 - WP-2.2 favorites, photo viewer and More Like This

### Added
- API: `favorites` table (migration `2026_12_21_100000_create_favorites_table`, additive); `GET /me/favorites`, `PUT`/`DELETE /me/favorites/{slug}` (idempotent, throttle `favorites` 60/min). Unpublished saved suppliers show by slug only (US-M16-01); saving your own business returns `422 OWN_BUSINESS`. Data export lists favorites; `account:purge-deleted` removes them.
- API: `GET /portfolio?exclude_supplier={slug}` for More Like This. `Supplier::scopeWithPublicCard` shares the card eager loads between discovery and favorites.
- SPA: Behance-style `PhotoViewer` opened from Home feed photos and profile Work tiles: More Like This and Copy link on the photo; Profile, Message, Save and Share in the side rail; page scroll locked while open.
- SPA: full-width **Save** under **Message supplier** on profiles; guests sign in and return with `?save=1`, which saves once. `/account/saved` page and **Saved** in the avatar menus. Hover details (caption, supplier) on profile Work tiles.

### Changed
- `UI_UX_GUIDELINES.md` FeedCard: a click opens the viewer in place (owner decision). `SchemaTest` no longer lists `favorites` as a later-phase table.

### Verification
- API `php artisan test` 175 passed; `vendor/bin/pint --test` passed.
- Frontend `npm run lint` clean, `npm run typecheck` passed, `npx vitest run` 125 passed (24 files), `npm run build` + prerender passed, `npx playwright test` 44 passed (E2E-06 save flow added).

## 2026-12-20 - Phase 2 scope: favorites, More Like This, appreciations and views

Owner decisions after the WP-2.1 check passed.

### Changed
- WP-2.2 favorites now also covers a Behance-style **Save** button (profile sidebar, photo viewer, supplier cards) and a **More Like This** panel in the photo viewer. Design: `docs/superpowers/specs/2026-12-20-wp-2-2-favorites-design.md`.
- New **WP-2.3 portfolio appreciations and view counts** (real counts only, display only, never change ranking). Former WP-2.3…WP-2.7 are renumbered WP-2.4…WP-2.8 in `DEVELOPMENT_ROADMAP.md`.
- ADR-0005 item 5 amended to record both changes.
- New **WP-2.4 "Best of foreventsPh"**: admin-picked photos in a curated Home section, never sold. Former WP-2.4…WP-2.8 renumbered WP-2.5…WP-2.9. The "Upgrade to Pro" band is noted under WP-4.1; paid Featured slots stay WP-4.4 (OD-04…OD-07).

## 2026-12-20 - Icons: Dafyn replaces Lucide

Owner decision: use Dafyn icons (https://dafynicons.cv/, npm `dafyn` 0.4.0, MIT).

### Changed
- SPA: every icon now comes from `dafyn` (React components, `currentColor`, `line` style). `lucide-react` is removed. Category `icon_key` values stay the same; `CategoryIcon` maps them to Dafyn icons (sparkles → Stars, building-2 → Buildings, mic → Microphone).
- The shadcn `dialog` close button uses Dafyn `CloseIcon`. Frontend `CLAUDE.md` notes to swap the Lucide import that new shadcn components bring in (`components.json` still says `lucide`).
- `UI_UX_GUIDELINES.md` empty-state row says Dafyn. ADR-0002's stack list (Lucide) is historical.
- Only imported icons are bundled (`sideEffects: false`); the npm install itself is large (about 45 MB, 22k files).

### Verification
- Frontend: lint clean; typecheck passed; `npx vitest run` 96 passed; build passed; `npx playwright test` 40 passed; screenshots of the public and own supplier profile checked.

## 2026-12-20 - WP-2.1: onboarding steps and "For you" feed

Owner request: Behance-style onboarding after the first Google sign-in, and topic picks that target the feed.

### Added
- API: `user_category_interests` table (migration `2026_12_20_200000`), `PUT /me/interests` (active category slugs, max 20), `Me.interests`. `GET /portfolio` accepts `categories` (comma-separated slugs). Interests are in the data export and removed by the purge. They filter only the user's own feed; organic ranking is unchanged.
- SPA:
  - `/sign-in` first sign-in: welcome card (Google name/email, Terms) → "I'm planning an event" / "I run an event business" / "I'll do both" → business name for suppliers (then the existing category step).
  - `/topics`: topic tiles with up to three real portfolio photos each, then a "Building your feed" overlay while the feed loads.
  - Home: "For you" chip (default when the user has topics) and "All" (`/?feed=all`). Account settings links to "Edit topics".
  - Shared `WelcomeCard`; the supplier sign-up card uses it with our own wording.
- Not added: date of birth and country (not needed; data minimisation).

### Verification
- API: `php artisan test` 165 passed; `vendor/bin/pint --test` passed. Local DB: `php artisan migrate` ran the new additive migration.
- Frontend: lint clean; typecheck passed; `npx vitest run` 96 passed; build passed; `npx playwright test` 40 passed (customer layout checks added).

## 2026-12-20 - WP-2.1: customer accounts (Google only)

Owner decision: customers sign in with Google only, like suppliers (ADR-0006, amends REQ-M15-01).

### Added
- API:
  - `POST /auth/google` takes `account_type: "customer"`. First sign-in needs Terms/Privacy consent and creates a customer-only account (audit `account.registered`, `account_type: customer`).
  - One account can hold both roles (REQ-M15-03): a supplier signing in as customer gets the `customer` role; a customer signing in as supplier is asked for a business name and gets a draft business.
  - Deactivated (deleted) accounts get `403 ACCOUNT_DELETED` on Google sign-in.
  - `PATCH /me` (name, Philippine mobile number in `user_profiles`), `GET /me/export` (JSON download, audited), `DELETE /me` (confirm; blocked with `409` for supplier members and admins).
  - `account:purge-deleted`, scheduled daily: anonymizes and soft-deletes accounts 30 days after the deletion request.
  - `Me` adds `mobile_number`. The frozen `user_profiles` table now has its owning feature (only `mobile_number` is used).
- SPA:
  - Customer sign-in page `/sign-in` (Google button, consent step for new accounts, link to supplier sign-in).
  - Account settings page `/account`: profile form, "Download my data", delete account with a confirmation dialog.
  - Header: guest "Sign in" goes to `/sign-in`. Signed-in customers get an account menu (Account settings, Sign out). The supplier menu adds "Account settings".
  - The Terms/Privacy checkbox is now a shared `TermsCheckbox` component.

### Verification
- API: `php artisan test` 163 passed (8 new in `CustomerAccountApiTest`); `vendor/bin/pint --test` passed.
- Frontend: lint clean; typecheck passed; `npx vitest run` 95 passed (5 new in `customer-account.test.tsx`); build passed; `npx playwright test` 32 passed.
- Not yet checked in a browser with a real Google account.

## 2026-12-20 - Launch prep: admin two-factor sign-in (TOTP)

Owner request (launch preparation). MASTER_BLUEPRINT §13 requires TOTP for admins in production.

### Added
- API:
  - `pragmarx/google2fa` (TOTP library) and `AdminTwoFactor` service. The secret and recovery codes use the `encrypted` cast on the existing `users.two_factor_*` columns, so there is no migration; the frozen columns now have their owning feature.
  - Login returns `two_factor_required` for admins with two-factor on. The new `POST /auth/two-factor-challenge` takes an authenticator code or a one-time recovery code and needs a password step in the last 5 minutes.
  - Setup: `POST /admin/two-factor` and `POST /admin/two-factor/confirm`, which returns 8 recovery codes.
  - Enforcement: the `admin.2fa` middleware returns `403 TWO_FACTOR_SETUP_REQUIRED` on admin routes when `ADMIN_TWO_FACTOR_REQUIRED` is on (default in production).
  - `Me` adds `two_factor_enabled` and `two_factor_setup_required`.
  - Lockout command `app:reset-admin-two-factor {email}`, and a `two-factor` rate limiter (5/min).
  - Audit actions `admin.two_factor.enabled`, `.recovery_code_used`, `.reset`.
- SPA:
  - The admin login has a code step.
  - New **Two-factor sign-in** page (`/admin/two-factor`, admin nav): QR code (`qrcode-generator`) plus the manual key, confirm with a code, and recovery codes shown once.
  - Admins who must set it up are sent there first.
- Known limit: a code can be reused within its 30–90 s window (no last-used timestep stored). Noted in code as a shortcut.

### Verification
- API: `php artisan test` 155 passed (7 new in `AdminTwoFactorApiTest`); `vendor/bin/pint --test` passed.
- Frontend: lint clean; typecheck passed; `npx vitest run` 90 passed (2 new in `admin-two-factor.test.tsx`); build passed; `npx playwright test` 32 passed.
- Browser against the local API: admin sign-in without two-factor still works, and the setup page loads. Setup with a real phone is left to the owner.

## 2026-12-20 - Decision: Phase 1 signed off

The owner signed off Phase 1 (MVP marketplace, Kabankalan City). This is not a deploy: going live still needs OD-11, OD-01, OD-09, OD-12 and a push/deploy approval. Phase 2 has not started; it waits for owner approval.

## 2026-12-20 - Phase 1 real-data run passed; ready for owner sign-off

- Real-data run (CLAUDE.md rule 10) with the owner's real supplier and a local admin:
  - Profile built, then published and verified by the admin (audit `supplier.verification.verified`).
  - A guest search by Photography + City of Kabankalan finds the business, including with `verified=1`.
  - Inquiries reached Messenger and appear in the supplier's Inquiries tab.
- The admin approve flow was confirmed in a browser against the local API (`POST /admin/verifications/{id}/approve` returned 200).
- Phase 1 is marked **ready for owner sign-off** in the roadmap and HANDOFF. Not a deploy: going live still needs OD-11, OD-01, OD-09, OD-12 and separate approval.

## 2026-12-20 - Fix: logo and cover upload status did not update (owner report)

### Fixed
- After uploading a logo or cover, the dialog kept saying "Processing" until a page reload. The worker had already finished.
- The business query now re-checks every 2.5 s while a logo or cover is pending or processing (same pattern as the portfolio).
- The section says "Uploading cover photo…", then "Uploaded. Processing, it appears here in a few seconds.", then "Uploaded. It now shows on your profile."

### Verification
- Frontend: lint clean; typecheck passed; `npx vitest run` 88 passed (logo test now checks the confirmation after processing); build passed; `npx playwright test` 32 passed.
- The inquiries tab was confirmed by the owner in the real-data run.

## 2026-12-20 - Fix: website pasted into the profile-link field (owner report)

### Fixed
- The slug field was labelled "Web address", so a supplier pasted their website there and got a regex error.
  - It is now **foreventsPh profile link**. The hint shows the full profile URL and says the website goes under Contact and links.
  - Input containing `.`, `/` or `:` gets the message "This is your foreventsPh profile link, not your website. Add your website under Contact and links." and is not saved.

### Verification
- Frontend: lint clean; typecheck passed; `npx vitest run` 88 passed (new test for a pasted website); build passed.

## 2026-12-20 - WP-1.10: professional Messenger inquiry text (owner request)

### Changed
- The prepared Messenger message, built in `src/lib/public/inquiry-message.ts`, now reads as a polite note:
  - a greeting, then one opening line naming the chosen service and event and asking about availability and rates;
  - grouped **Event details** (long date, ₱ budget), **Notes** (only if written) and **Contact details**;
  - a closing line, the customer's name, then `Ref: … (sent via foreventsPh)`.
- Empty fields and sections are left out. What the API stores is unchanged.

### Verification
- Frontend: lint clean; typecheck passed; `npx vitest run` 87 passed (new `inquiry-message.test.ts`); build passed; `npx playwright test` 32 passed.

## 2026-12-20 - WP-1.10: inquiry form picks a service, message optional, Messenger pre-filled (owner request)

### Changed
- API `POST /suppliers/{slug}/inquiries`:
  - `message` is optional (max 5000).
  - New optional `interest` must match one of the supplier's active service or package names; otherwise 422.
  - The stored message starts with "Interested in: …". No migration.
- Inquiry form:
  - New "Service or package (optional)" select lists the supplier's services and packages with prices.
  - The message is optional.
  - The prepared text adds "Interested in" and drops the empty "Message:" section.
- Messenger:
  - The link carries the prepared text as `?text=` (`https://m.me/{page}?text=…`, capped at 1500 characters), both in the tab that opens after saving and in the **Open Messenger** `href`.
  - The text is still copied to the clipboard as a fallback.
  - Not verified on real Messenger: whether Messenger honours `?text=` varies by app and device. The copy tells the customer to paste if the box is empty.

### Verification
- API: `php artisan test` 148 passed (new test: optional message and a validated service); `vendor/bin/pint --test` passed.
- Frontend: lint clean; typecheck passed; `npx vitest run` 85 passed; build passed; `npx playwright test` 32 passed (E2E-05 now checks the `?text=` link).

## 2026-12-20 - Fix: one price wording on supplier and public pages (owner report)

### Fixed
- Prices were shown three ways: "₱15,000.00" in the supplier tab, "₱50,000" on the public profile, and no service price on the public profile.
- One formatter, `src/lib/format/price.ts`, is now used by the supplier Services tab, the public profile, supplier cards and the inquiry inbox. Centavos show only when present.
  - Services read "₱15,000 – ₱30,000 per event" or "From ₱800 per head".
  - Packages read "₱50,000" (fixed), "From ₱20,000" (starting at), "₱20,000 – ₱35,000" (range) or "Price on request".
- The public Services list now shows each service's price.

### Verification
- Frontend: lint clean; typecheck passed; `npx vitest run` 85 passed (new `price-format.test.ts`); build passed; `npx playwright test` 32 passed.

## 2026-12-20 - `composer dev` also runs the queue worker

### Changed
- `composer dev` now runs `scripts/dev.php`. It starts `php artisan serve --port=8000` and `php artisan queue:listen --tries=1` together, with `[server]`/`[queue]` prefixes. If one stops, the other stops too; Ctrl+C stops both. It needs no new dependency (Symfony Process ships with Laravel).
- Publishing is unchanged. Uploaded photos appear in Explore and the Home feed only after an admin publishes the business (BR-001).

### Verification
- `php scripts/dev.php` started both processes, and nothing was left running after it stopped. `vendor/bin/pint --test` passed.

## 2026-12-20 - Fix: uploads failed on Windows with `php artisan serve`

### Fixed
- `php artisan serve` passes only a short list of environment variables to its PHP server. Windows `TEMP`/`TMP` were missing, so PHP could not store any uploaded file ("unable to create a temporary file"). It answered with an HTML warning and no CORS headers, and the SPA showed "Cannot reach the foreventsPh server". `AppServiceProvider` now adds `TEMP` and `TMP` to the list. This affects local development only.

### Verification
- A 6 MB multipart request to a temporary `artisan serve` reached Laravel (JSON 401 without sign-in) instead of the PHP warning.
- `php artisan test` 147 passed; `vendor/bin/pint --test` passed.
- Photos still need `php artisan queue:listen` running to finish processing.

## 2026-12-20 - WP-1.12: Phase 1 browser checks (Playwright)

Owner decision: start WP-1.12 now and keep QA light. The admin judges supplier identity by hand during verification, so no extra identity checks were added.

### Added
- `@playwright/test` (dev dependency), `playwright.config.ts` and `npm run test:e2e`. The checks run in the installed Microsoft Edge at 1440 and 360 px. The API is mocked in the browser with synthetic fixtures (`tests/e2e/support/mock-api.ts`), so nothing reaches Laravel or the database.
- `tests/e2e/phase1.pw.ts`:
  - **E2E-01:** a signed-in supplier lands on `/supplier/{slug}`.
  - **E2E-02:** profile tabs work, `/supplier/portfolio` redirects to Photos, and the Free limit shows.
  - **E2E-03:** the supplier's verification tab and the admin's publication and verification queues load.
  - **E2E-04:** a guest searches What + Where, opens the profile and the photo viewer; an unpublished supplier shows "Supplier not found".
  - **E2E-05:** a guest sends an inquiry with consent, Messenger opens, the copied message has no blank-line gaps, and the supplier inbox lists the inquiry.
  - Layout checks on 11 pages: no sideways scroll, one H1, every image has alt text.
- Server-side steps (Google sign-in, uploads, admin decisions with audit) and API leakage stay covered by the existing `php artisan test` suites.

### Verification
- `npx playwright test`: 32 passed (16 per viewport).
- Frontend: lint clean; typecheck passed; `npx vitest run` 82 passed; build passed.

### Not done
- Full-stack E2E against a real API and test database, and automated axe accessibility scans (left out to keep QA light).
- Exit gate: the real-data run and owner sign-off.

## 2026-12-20 - WP-1.11: draft Terms of Use and Privacy Notice (owner decision)

The owner chose to show draft legal pages now; the privacy (DPO) contact stays TBD (OD-11).

### Added
- `/terms` and `/privacy` replace the "being finalised" page. Each shows a visible **"Draft, pending legal review"** notice.
- The text is based on MASTER_BLUEPRINT §14, BUSINESS_RULES and the data the API actually collects: Google sign-in data, business profiles, verification evidence (deleted 90 days after the decision), inquiry fields, consent with its wording version, and the hashed IP. It covers RA 10173 rights and NPC breach notice within 72 hours. Retention periods are marked proposed.
- No contact address is shown. The pages say the privacy contact will be published before launch.

### Still gated
- OD-11 legal review and a named privacy contact are still required before real users (BR-294, BR-298). The consent wording stays `draft-v1`.

### Verification
- Frontend: lint clean; typecheck passed; `npx vitest run` 82 passed (2 new legal-page tests); build passed.
- Browser: `/privacy` at 360 px and `/terms` at 1440 px; no sideways scroll.

## 2026-12-20 - UI gaps closed; photo uploads inside the profile (owner request)

### Fixed (HANDOFF §0 gaps 2–7, UI_UX_GUIDELINES §7–§14)
- Home: "What + Where" search in the intro (`/explore?q=&location=`) and a "For suppliers" band before the footer.
- Phones: top bar has a search icon and a Menu (Sign in, About, Contact) and fits at 360 px; Explore text shows from `sm`.
- Errors: `FormAlert` shows the error reference and a **Try again** button (profile, tabs, Home feed, admin queues, audit log).
- Public profile tab is in the URL (`?tab=services|about`); feed cards open the profile scrolled to the photo (`#photo-{id}`).
- Phones: the profile info column is hidden while a tab is open; category chips and footer links are 44 px.
- Photo uploads stay inside the profile: **Manage photos** is the Work tab at `/supplier/{slug}/photos`; `/supplier/portfolio` redirects there.
- API: public portfolio items include `id` (item ULID).

### Verification
- Frontend: lint clean; typecheck passed; `npx vitest run` 80 passed; build passed (precache 52 entries).
- API: `php artisan test` 147 passed; `vendor/bin/pint --test` passed.
- Browser (mocked API): 360/390/1440 px, no sideways scroll on Home; `?tab=services` opens Services; photos page renders inside the profile.

## 2026-12-20 - Decision: Facebook Page required (Direct Inquiry Workflow)

The owner confirmed the **Direct Inquiry Workflow – Facebook Messenger Deep Link + Clipboard API** (already built in WP-1.10: "Message supplier" → inquiry form with consent → saved with spam screening and rate limits → inquiry copied with `navigator.clipboard.writeText` → supplier's `m.me` link opens; the customer pastes and sends) and decided every supplier **must** have a Facebook Page.

### Changed
- API: submit-for-review returns `422` on `facebook_url` without a Page URL that converts to Messenger; public eligibility (BR-001) requires `facebook_url`; a submitted/published business cannot clear it; the profile checklist item is now "Add your Facebook Page link (required …)".
- SPA: profile shows a required "Add your Facebook Page" row (website is its own row); the field reads "Facebook Page (required to publish)"; brand spelling fixed in its hint; the copied Messenger message no longer has blank lines for skipped fields.

### Verification
- API: `php artisan test` 147 passed; `vendor/bin/pint --test` passed.
- Frontend: lint clean; typecheck passed; `npm test` 79 passed; build passed.
- Browser (mocked API, 1440 and 390 px): Message supplier → form → submit → Messenger tab opened at `https://m.me/…`, clipboard holds the formatted inquiry.

## 2026-12-20 - UX audit fixes and installable PWA (owner request)

### Fixed (end-to-end UI sweep at 360/390/1440 px, UI_UX_GUIDELINES)
- Phones: the top bar scrolled sideways on every public and supplier page ("Share work"/"About" showed on mobile because a shared class overrode `hidden`).
- `/supplier/portfolio` had no page container (content touched the left edge); now contained, with **Back to profile**.
- Profile tabs had two H1s (§15): tab titles are H2; the Dashboard tab no longer repeats the business name and its out-of-date "inquiry form still in development" copy is replaced.
- Home feed uses 4 columns from 1280 px (§9); "Message supplier" in sentence case (§16); the profile checklist starts collapsed on phones so it does not cover the page.

### Added
- PWA (`vite-plugin-pwa`): web manifest (foreventsPh, standalone, white theme), provisional blue "fP" icons 192/512/maskable/apple-touch (final logo OD-13), auto-updating service worker that precaches the app shell only; API, `/sanctum` and `/storage` always go to the network; the 3 MB HEIC converter is not precached. Favicon recoloured to the ADR-0005 blue.

### Verification
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npm test` 79 passed; `npm run build` passed (precache 52 entries, 1022 KiB) + prerender.
- `vite preview` + Edge: service worker active, manifest served, all icons 200.
- `npm audit`: 4 moderate advisories in `glob`, a build-time dependency of `workbox-build`; nothing shipped to browsers.

## 2026-12-20 - WP-1.14 follow-up: supplier top bar replaces the sidebar

### Changed
- Supplier area uses the public Behance-style top bar (Explore, About, search) plus a **Share work** pill and an avatar menu (business name → own profile, Services and packages, Manage photos, Inquiries, Verification, Dashboard, Sign out) instead of the dashboard sidebar. The supplier's sections are profile tabs: Work · Services · Inquiries | Verification · Dashboard. The admin area keeps the sidebar.
- One shared top bar (`SiteHeader`) for public and supplier pages: a signed-in supplier now sees their avatar menu and **Share work** on Home, Explore and About instead of "Sign in" (the session was never lost; the public header just ignored it). Admins see an Admin link.
- Supplier sections open as tabs inside the own profile (banner and info column stay): `/supplier/{slug}/services`, `/inquiries`, `/verification`, `/dashboard`. Old addresses (`/supplier`, `/supplier/services-packages`, `/supplier/inquiries`, `/supplier/verification`) redirect to the matching tab.
- The supplier's own profile lives at `/supplier/{business-slug}` (e.g. `/supplier/my-business`); `/supplier/profile` and `?business=` links redirect there. Sign-in and onboarding now land on it instead of the dashboard. Page title is the business name.

### Verification
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npm test` 78 passed (15 files); `npm run build` passed.
- Seen in a browser at 1440 px and 390 px with a mocked API (no real supplier account yet).

## 2026-12-20 - WP-1.15 Masonry portfolio feed on Home

### Added
- API `GET /api/v1/portfolio` (`PortfolioFeedController`): ready, approved, visible portfolio photos of published suppliers, newest first, cursor pagination (`per_page` 1–48, default 24), optional `category` slug. Explicit field allowlist: photo ULID, caption, alt text, card/large WebP URLs and size, supplier slug/name/first category.
- Home: headline, Explore suppliers / List your business pills, category chips (only categories with published suppliers), masonry `FeedCard`s linking to the supplier profile, **Load more**, honest empty state.

### Verification
- API: `php artisan test` 146 passed; `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npm test` 78 passed (15 files); `npm run build` passed (prerender 3 routes).
- Home seen in a browser at 1440 px with the live API (empty state; no published supplier yet).

## 2026-12-20 - WP-1.14 Behance-style supplier profile and editor

### Changed
- Shared `ProfileLayout` (`src/components/profile/`): full-width banner (cover photo or blue gradient), round logo overlapping it, left info column, underlined tabs, CSS-columns `Masonry`.
- Public `/suppliers/{slug}`: banner, logo, name, Verified line, info rows (categories, base location, service areas, website), "Packages from", **Message Supplier** pill; tabs Work (masonry portfolio + lightbox) · Services · About.
- Own `/supplier/profile`: same layout as the public page plus edit controls: "Upload a cover photo · best at 3200 × 600 px" pill and camera button on the logo (open the logo/cover dialog), grey "+ Add …" rows that open **Edit profile info** at the right section, Edit profile info pill (all profile sections in a dialog), View public profile (when published), **Get the Verified badge** card, Work tab with an empty state ("Upload your first photos" → Add photos), Services and Inquiries tabs, floating **Profile checklist** with a progress ring from the API's completeness score.
- Removed the unused `CompletenessPanel`; test setup stubs `scrollIntoView` (jsdom).

### Verification
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npm test` 77 passed (15 files); `npm run build` passed.
- Not run: the pages in a browser with a real supplier (no supplier account yet).

## 2026-12-20 - WP-1.13 Behance visual refresh

### Changed
- Tokens (`src/index.css`): brand and primary blue `#0057FF` (hover `#0046CC`), blue focus ring and washes, neutral greys, 8px base radius. Olive removed.
- Font: Source Sans 3 Variable (`@fontsource-variable/source-sans-3`) replaces Geist (package removed).
- `Button`: pill shape, semibold, 40px default height (44px `lg`), blue primary with darker hover.
- Public header: bold wordmark and links (Explore, About), search pill that opens `/explore?q=…`, "Sign in" and blue "For suppliers" pill. Footer restyled.
- Frontend `CLAUDE.md` rule updated to the ADR-0005 look.

### Verification
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npm test` 77 passed (15 files); `npm run build` passed. Home and sign-in checked in Edge at 1440px (screenshots).
- Found: Google reports "The given origin is not allowed for the given client ID" on `http://localhost:5173`; the owner must add that origin to the OAuth client.

## 2026-12-20 - Decision: Behance-style look, feed and supplier profile (ADR-0005)

### Changed (docs only)
- ADR-0005 accepted: copy Behance's UX patterns and visual style (never its name, logo, assets, text, Adobe fonts or code). Accent blue `#0057FF` replaces Bright Olive; Source Sans 3 replaces Geist (provisional, OD-13).
- `UI_UX_GUIDELINES.md` v1.1.0: new tokens and button rules (§1–3), masonry feed and FeedCard (§9), Behance-style supplier profile (§9), supplier profile editor mapped from Behance's own-profile page with what is and is not applicable (§11.1), onboarding (§11.2).
- `DEVELOPMENT_ROADMAP.md`: WP-1.13 visual refresh, WP-1.14 supplier profile and editor, WP-1.15 masonry feed (`GET /api/v1/portfolio`).
- CLAUDE.md / AGENTS.md product rule updated to the new colors.
- No code changes; the app still shows the olive v1.0.0 tokens until WP-1.13.

## 2026-12-20 - Supplier onboarding in two steps (Behance-style pattern)

### Changed
- First Google sign-in now shows a "Welcome to foreventsPh — complete your account" card (Google name and email, business name, Terms/Privacy consent) beside a brand panel, then a new **category picker** at `/supplier/welcome`: large tiles with the category icon, multi-select (up to 5; the first pick is the main category), a live count, "Skip for now" and "Continue to my dashboard". It saves through the existing `PUT /supplier/businesses/{supplier}/categories`. No API changes.
- The layout follows the owner's Behance onboarding screenshots as a UX pattern only; no Behance code, images or branding are used.
- `MAX_CATEGORIES` moved to `src/lib/supplier/api.ts` (shared by profile and onboarding); category icons come from a small `icon_key` → Lucide map.

### Verification
- Frontend: lint clean; typecheck passed; `npm test` 77 passed (15 files).
- Not run: the flow in a real browser with Google.

## 2026-12-20 - HEIC/HEIF photo uploads (iPhone)

### Added
- Supplier portfolio, logo and cover inputs accept HEIC/HEIF. The browser converts them to JPEG (quality 0.9) before upload with `heic-to` 1.6.7 (LGPL-3.0, unmodified, loaded as a separate lazy chunk only when a HEIC file is chosen: 3.2 MB, 809 kB gzip). The API still accepts JPEG/PNG/WebP only; the server's GD cannot decode HEIC.
- `src/lib/supplier/prepare-image.ts` with unit tests (HEIC detected by MIME type or by `.heic`/`.heif` extension, because Windows browsers report an empty type).

### Verification
- Frontend: lint clean; typecheck passed; `npm test` 76 passed (15 files); `npm run build` passed (main bundle unchanged at 615 kB).
- Not run: a real iPhone HEIC file in a browser.

## 2026-12-20 - Larger photo uploads, originals deleted after compression

### Changed
- Portfolio, logo and cover uploads: limit raised from 10 MB / 8,000 px per side / 24 MP to 50 MB / 100 MP (no per-side limit), so any normal phone photo is accepted. The 100 MP cap stays as protection against decompression bombs.
- `ProcessPortfolioImage` raises its memory limit to 1024M, and deletes the private original once the WebP variants (400/800/1600 px) are saved. Only compressed images are kept.
- Supplier upload copy and the client-side size check now say 50 MB.
- Local PHP: `upload_max_filesize = 50M`, `post_max_size = 55M` (machine php.ini, not in the repo). Hosting needs the same, plus the web server body limit.

### Verification
- API: `php artisan test` 144 passed (930 assertions); `vendor/bin/pint --test` passed.
- Frontend: lint clean; typecheck passed; `npm test` 73 passed (14 files).
- Not run: a real large phone photo through a live queue worker.

## 2026-12-20 - Google-only supplier sign-in (ADR-0004)

### Changed
- Suppliers sign up and sign in with Google only. New `POST /api/v1/auth/google` (Google ID token checked through Google's tokeninfo endpoint; `google-sign-in` limiter, 10/min per IP). The first sign-in asks for business name and consent, then creates the account, draft supplier and owner membership; the email is marked verified and no password is set.
- Removed `POST /auth/register`, `RegisterController`, `RegisterSupplierRequest` and the SPA register form. `/supplier/register` now shows the Google sign-in page.
- Password sign-in (`POST /auth/login`) now rejects supplier accounts; admins keep it.
- Migration `2026_12_20_100000_add_google_id_to_users_table`: `users.google_id` (unique, nullable); `users.password` nullable. Run on local MariaDB.
- Config: `GOOGLE_CLIENT_ID` (API) and `VITE_GOOGLE_CLIENT_ID` (SPA), both public client ids.

### Verification
- API: `php artisan test` 144 passed (929 assertions); `vendor/bin/pint --test` passed.
- Frontend: `npm run lint` clean; `npm run typecheck` passed; `npm test` 73 passed (14 files); `npm run build` + prerender passed.
- Not run: a real Google sign-in (no OAuth client id yet).

## 2026-12-20 - Negros locations imported (KI-008)

### Added
- `database/seeders/data/psgc-negros.csv`: 60 locations extracted from the official PSA PSGC 3Q 2026 Publication Datafile with `php artisan locations:import-psgc --release=2026-Q3` (Negros Island Region, 2 provinces, 19 cities, 38 municipalities). No code changes.
- Seeded locally with `LocationSeeder`; only Kabankalan City is active.
- Checked and rejected `github.com/bkintanar/psgc-api` as a source: its newest data is June 2021, uses 9-digit codes and predates the Negros Island Region.

## 2026-12-19 - Supplier logo and cover upload (KI-015)

### Added
- `POST /supplier/businesses/{supplier}/logo` and `/cover` (multipart, `uploads` limiter, rights attestation). They reuse the portfolio pipeline: same image validation (now shared through `StoreSupplierImageRequest::imageRules()`), private originals, queued WebP variants, supplier row lock, suspension check and audit. Each upload replaces the previous image and deletes its files after commit.
- Supplier business resource now returns `logo` / `cover` (`null` or `{ processing_status, url }`).
- Supplier profile page: "Logo and cover photo" section; file inputs stay disabled until the supplier confirms image rights.
- `ProcessPortfolioImage` writes variants under the asset's collection folder (portfolio paths unchanged).
- Marked KI-012 resolved (inquiries shipped in WP-1.10).

### Verification
- API: `php artisan test` 143 passed (909 assertions); `vendor/bin/pint --test` passed. Live: new routes listed; unauthenticated `POST .../logo` returns 401.
- Frontend: lint 0 warnings; typecheck passed; `npm test` 75 passed (14 files); build + prerender passed.
- Not run: a real upload through the browser with a signed-in supplier (no approved test account) and a live queue worker.

## 2026-12-19 - Phase 1 WP-1.11 About and Contact pages (partial)

### Added
- `/about`: positioning, what customers and suppliers can do, "no bookings or payments", and the approved Verified-badge wording. Copy is taken only from confirmed blueprint/UI-guideline text; owner review pending. Prerendered as a static route.
- `/contact`: points supplier questions to the profile inquiry button; states that the support/privacy (DPO) contact will be published before launch. No contact address is shown until OD-11 is decided.
- Footer links to About and Contact. Terms and Privacy remain on the pending page until OD-11 legal approval.

### Decision
- Owner chose to start WP-1.11 before the rule-10 real-data run, because the official PSGC file is not yet available. The real-data run stays required before Phase 1 exit (WP-1.12). Admin account creation was approved; the owner will supply the email and run `php artisan app:create-admin` (interactive password).

### Verification
- Frontend: lint 0 warnings; typecheck passed; `npm test` 74 passed (14 files); build + prerender passed (3 routes: /, /explore, /about). Main JS 616.37 kB (193.87 kB gzip).

## 2026-12-19 - Scope audit: lean-down and process rules

### Changed
- Lazy-loaded all supplier and admin SPA routes and their layouts (`foreventsph-frontend/src/routes.tsx`), so public visitors no longer download dashboard code. Main JS 728.19 kB → 613.53 kB (224.36 → 193.30 kB gzip). KI-004 stays open for the shared-library remainder.
- Added CLAUDE.md/AGENTS.md working rules 7–10: real commit messages naming the WP; build only for the current WP (unused `content_reports`, `platform_settings`, `user_profiles`, `users.two_factor_*` are frozen, not dropped); docs follow code (per-WP doc set limited); prove each phase with real owner-approved data before the next feature WP.
- Marked Phase 2–5 parts of `docs/DATABASE_DESIGN.md` and `docs/DEPLOYMENT.md` §3 onward as unmaintained drafts. Fixed the stale "29 migrations on MariaDB" line (30 are applied).
- Synced AGENTS.md with CLAUDE.md (OD-02 approved wording, HANDOFF pointer).
- Roadmap/HANDOFF: a real-data end-to-end run of the Phase 1 loop now comes before WP-1.11.

### Verification
- Frontend: `npm run lint` 0 warnings/errors; `npm run typecheck` passed; `npm test` 72 passed (14 files); `npm run build` + prerender passed (2 routes; local data still empty, KI-008).
- No API, schema, database, product-scope or blueprint change.

## 2026-12-19 - Phase 1 WP-1.10 guest inquiry and Messenger handoff (browser-verified; legal gate open)

### Added
- Added supplier-scoped inquiry list, detail and status-update API endpoints. Non-spam inquiries are returned without requiring customer email/OTP verification; accepted supplier membership is enforced and inquiry IDs are ULIDs.
- Added a strict supplier inquiry API resource that returns only contact and event fields needed by the addressed supplier; internal IDs, IP hashes and spam metadata are excluded.
- Added forward-only inquiry status transitions (new → viewed → responded → closed), row locking and audit events that do not record customer contact data.
- Added the responsive supplier inquiry inbox at /supplier/inquiries and a lazy-loaded route/navigation entry.
- Added guest `POST /suppliers/{slug}/inquiries` with published-supplier eligibility checks, consent-version capture, optional customer email/mobile, hashed IP, spam scoring and the named `inquiries` limiter.
- Reused the existing supplier `facebook_url` field and added a shared converter for supported Facebook Page vanity URLs to `m.me` destinations. Unsupported profile/legacy URLs are not guessed; no database migration or extra Messenger field was added.
- Added the public supplier inquiry dialog, formatted clipboard message, Messenger popup handoff and manual copy/open fallback. The customer still manually pastes and taps Send; no customer email/OTP or email notification is used.
- Added API and frontend tests for guest submission, consent capture, spam screening, unsupported profile URLs, unpublished supplier rejection and the Messenger handoff states. Updated the blueprint, requirements, API docs, business rules and UI guidance.

### Verification
- API full suite: **139 passed (877 assertions)**; Pint `--test` passed for all 208 PHP files.
- Frontend full suite: **72 passed (14 files)**; typecheck passed; oxlint **0 warnings / 0 errors**; production build and prerender passed. Main JS 728.19 kB (224.36 kB gzip); existing KI-004 bundle warning remains.
- Synthetic Edge browser workflow passed at 390×844 and 1440×900 using a local fixture API only: CTA/dialog, form submission, real browser clipboard write/read, Messenger destination handoff, manual fallback when popup is blocked, and manual-copy fallback when clipboard permission is denied. No real Messenger account/session was opened; popup behavior was intercepted in the test harness. No local MariaDB data was read or changed.
- No new migration or local MariaDB data change. Automated consent uses the existing draft seed and is not approved for real customer use until OD-11 legal/DPO review. No external email provider, live customer data, commit, push or deployment.
- Remaining: OD-11 DPO/legal consent/privacy sign-off and owner review of provisional inquiry limits (5/hour per IP; 3/day per contact per supplier). Customer email/OTP verification and email notification are out of scope.

## 2026-12-19 - Phase 1 WP-1.9 completion: SEO prerender and browser QA

### Added
- Added foreventsph-frontend/scripts/prerender.mjs and wired it into the production build. It fetches only public WP-1.8 API data and writes static HTML for the homepage, directory, categories with published suppliers, locations with public supplier results, and published supplier profiles.
- Static pages include route-specific title, description, Open Graph metadata and semantic page content. Canonical and og:url tags are emitted only when VITE_PUBLIC_SITE_URL is set after the public origin is approved. The existing noindex, nofollow remains in place.
- Documented API reachability/build environment and prerendered route-directory behavior in docs/DEPLOYMENT.md.

### Verification
- Populated synthetic API fixture generated 5 prerendered routes; raw HTML checks and Chrome headless with JavaScript disabled passed for category, location and supplier pages.
- Chrome headless browser checks passed for home, explore, category, location and supplier SPA routes against the synthetic fixture API.
- Final production build was regenerated against the actual local API. It correctly emitted only homepage and directory because the local database has no published suppliers or imported locations (KI-008); no fake supplier rows/accounts were inserted.
- Existing frontend tests: 67 passed (12 files); typecheck passed; oxlint passed with 0 warnings/errors; production build + prerender passed. KI-017 resolved. KI-004 bundle warning remains. No database changes, commit, push or deployment.


## 2026-12-19 — Phase 1 WP-1.7: verification and publication review

### Owner decision — OD-02 approved
- Suppliers provide flexible evidence that demonstrates the business is real and actively operating. The administrator manually reviews the evidence and accepts or rejects the verification.
- Government ID is not required or accepted as verification evidence. The supplier form explicitly warns against uploading PhilSys, passport, driver's license or other identity documents.

### Added — foreventsPh API
- Supplier verification endpoints: status, submission of up to 10 evidence items (private PDF/JPEG/PNG/WebP files or HTTPS links), and business publication submission.
- Verification lifecycle: pending → verified / needs_info / rejected; verified records can be revoked. Supplier owners can resubmit after needs-info, rejection or revocation.
- Admin verification queue and detail, permission-checked private evidence download, audited evidence removal, approve/request-info/reject/revoke actions with required reasons where applicable.
- Publication lifecycle is independent of verification: suppliers submit draft/rejected profiles for review; admins publish, reject, unpublish, suspend or reinstate with audit reasons for adverse actions.
- Admin audit-log viewer with action/date filters and page pagination.
- Private evidence is purged 90 days after a decision unless disputed. Added verification:evidence-purge and daily Laravel scheduler registration.
- Reused the existing verification/evidence/media tables and added an additive migration to give each evidence row a public ULID (avoids exposing sequential IDs). The additive migration was applied to XAMPP MariaDB after owner approval; all 30 migrations now report Ran.

### Added — foreventsPh frontend
- Supplier /supplier/verification page for evidence upload/link submission, status feedback and publication submission.
- Admin /admin/verifications, /admin/publication-review and /admin/audit-logs screens, including evidence inspection/download/removal and publication profile inspection.
- Sidebar navigation for the new supplier and admin workflows.

### Verification
- API: 121 passed (781 assertions); Pint passed.
- Frontend: 66 passed (11 files); typecheck, oxlint and production build passed.
- php artisan schedule:list confirms the daily evidence-purge task is registered.
- Main JS 719.28 kB (KI-004 warning remains). Migration applied. Live API health/public/protected-route and Vite SPA route smoke checks passed; authenticated supplier/admin actions remain pending approved test accounts. WP-1.7 is committed as 308109b; no deployment.

## 2026-12-19 — Phase 1 WP-1.4: supplier business profile

### Added — `foreventsph-api`
- `/supplier/businesses` API (API_DOCUMENTATION §5.7): list, create (verified email), read, update, owner-only soft delete with typed-name confirmation; replace categories, service areas and event types; entitlements with usage.
- `SupplierPolicy`: members only, non-members get 404; staff cannot delete.
- Slug changes create redirects; returning to an old slug removes its redirect.
- Service areas limited by `service_areas.max` (Free 3) through `EntitlementService`, checked under a row lock.
- `ProfileCompleteness` with a "still to do" list; score stored on every change.
- New error codes `EMAIL_NOT_VERIFIED`, `SUPPLIER_SUSPENDED`, `BUSINESS_LIMIT_REACHED`.
- Proposals [R] recorded as BR-047 … BR-050 (5 categories, 5 businesses per account, no edits while suspended, completeness weights).
- Tests: 89 passed (560 assertions); Pint passed.

### Added — `foreventsph-frontend`
- Shared dashboard shell for the supplier and admin areas; supplier sidebar with Overview and Business profile.
- `/supplier/profile`: completeness panel, business details, location and contact, categories with main category, service areas with the plan limit shown, events served, business switcher for accounts with several businesses.
- Tests: 57 passed (8 files); lint, typecheck and build passed.

### Moved
- Logo and cover upload ship with the media pipeline instead of WP-1.4.

## 2026-12-19 — Phase 1 WP-1.3: taxonomy

### Added — `foreventsph-api`
- Public `GET /categories`, `/categories/{slug}` (404 when empty or inactive), `/event-types`, `/locations`, `/locations/{slug}` (API_DOCUMENTATION §5.6).
- Admin (`taxonomy.manage`): categories and event types list/create/update/delete, location list and activation. Slugs are fixed after creation; deleting an item suppliers use returns `409 TAXONOMY_IN_USE`. Every change is audited with before/after values.
- Decision [R]: admins activate locations but cannot add or rename them; places come only from the PSGC import.
- Tests: 75 passed (441 assertions); Pint passed.

### Added — `foreventsph-frontend`
- `/admin/login` (refuses non-admin accounts), admin shell with sidebar, `/admin` overview, category and event type management with dialogs, location activation with URL filters.
- Tests: 47 passed (7 files); lint, typecheck and build passed.

### Fixed
- Two migrations produced index names longer than MySQL's 64-character limit (`subscription_limits`, `supplier_category_assignments`). They now use short explicit names, and `SchemaTest` guards the limit. SQLite tests could not catch this.

### Infrastructure (local)
- The `foreventsph` database user was created on the local XAMPP MariaDB 10.11 (port 3306) with the owner's approval; all migrations, rollback and seeders verified there.

## 2026-12-19 — Phase 1 WP-1.2: supplier accounts

### Added — `foreventsph-api`
- Endpoints `POST /auth/register|login|logout|forgot-password|reset-password|email/verification-notification`, `GET /auth/email/verify/{user}/{hash}`, `GET /me` (API_DOCUMENTATION §5.5).
- Registration creates the user (role `supplier`), a draft supplier and the owner membership in one transaction, and records the consent text version in the audit log.
- `active` middleware and `ACCOUNT_SUSPENDED` (403) error code; named limiters `login`, `register`, `password-reset`, `verification-resend` with hashed keys.
- `AuditLogger` (HMAC-hashed IP via `IDENTIFIER_HASH_KEY`, request id, truncated user agent).
- `php artisan app:create-admin {email} [--super]`.
- Password rule 8–72 characters; breached-password check implemented but **off** (`AUTH_CHECK_BREACHED_PASSWORDS=false`) pending owner approval of the external call.
- Tests: 62 passed (350 assertions); Pint passed.

### Added — `foreventsph-frontend`
- Screens: supplier register and sign in, forgot/reset password, verify email, guarded supplier overview (verification banner, resend, sign out), Terms and Privacy placeholders that say the texts are being finalised.
- `lib/auth` (Zod-parsed API calls, form schemas, server-error mapping, safe redirect), `useMe` hook, `RequireSupplier` guard.
- Tests: 30 passed (6 files); lint, typecheck and build passed.

## 2026-12-19 — Phase 1 WP-1.1: database foundation

### Added — `foreventsph-api`
- 29 migrations for the Phase 1 tables (`DATABASE_DESIGN.md` §11.1): users extension (ULID, status, 2FA, soft deletes), Spatie permission tables, locations, taxonomy, consent texts, platform settings, plan catalogue, suppliers and their memberships, categories, event types, service areas, services, packages, media assets, user profiles, verifications and evidence, portfolio albums and items, direct inquiries, notifications, audit logs, content reports, and MySQL FULLTEXT indexes. CHECK constraints and the one-default-plan generated column are MySQL-only.
- Models with enums; status and verification fields are not mass-assignable; audit logs are append-only; `Supplier::publiclyEligible()` scope (invariant I-01).
- `EntitlementService`: typed plan limits from the database; Phase 1 resolves every supplier to the default Free plan; fails closed.
- Reference seeders: roles and permissions, 10 categories, 7 event types, draft consent texts (`draft-v1`, legal review pending), platform settings, the Free plan (6 photos, 3 service areas). No users or suppliers are seeded.
- `php artisan locations:import-psgc`: builds the Negros location extract from the official PSGC datafile; only Kabankalan City is active at launch.
- Dependency: `spatie/laravel-permission` 8.6.
- Tests: 43 passed (231 assertions) on SQLite; Pint passed. Not yet run on MySQL (KI-001).

### Blocked
- Negros locations need the official PSGC datafile (KI-008). Local MySQL access is denied (KI-001).

## 2026-12-19 — Phase 0 foundation

### Decisions
- **ADR-0003 accepted:** the whole workspace is one public GitHub repository, `github.com/Yhob2x/foreventsph` (resolves OD-17). Frontend and API remain separate apps that talk only over `/api/v1`. Commits use the owner's GitHub no-reply identity.
- **Phase 0 approved by the owner**; Phase 1 WP-1.1 started.
- **ADR-0002 accepted:** the owner's Laravel + React/Vite + MySQL master prompt supersedes `MASTER_BLUEPRINT.mb` v1.0.3 and the Next.js/Supabase direction.
- **Market scope:** Kabankalan City first, then Negros-wide. **No expansion beyond Negros** (owner decision; MASTER_BLUEPRINT §1.3, OD-19).
- **Folder naming follows the owner's `cpsu-student-marketplace` repo** (folder/file wording only; the two separate repos are kept): `documentation/` → `docs/` with UPPERCASE core names (`UI_UX_GUIDELINES.md`, `DATABASE_DESIGN.md`, `API_DOCUMENTATION.md` …), `MASTER_BLUEPRINT.md` at the workspace root, new `progress/`, `infrastructure/`, `scripts/`, `docs/qa/`, `docs/superpowers/`. Frontend files are kebab-case with tests in `tests/frontend/{behavior,fixtures,support}` and `tests/e2e/`; API controllers are in `Controllers/Api` and tests are named `tests/Feature/Api/*ApiTest.php`. URLs are unchanged (`/api/v1`).
- Old root `d:\project\CLAUDE.md` removed at the owner's request; archived byte-identical in `archive/`. The blueprint `.mb` was archived as a copy; the original file remains in `d:\project` but no longer governs.

### Tooling (owner request)
- Claude Code plugins installed at **project scope** (`.claude/settings.json`): superpowers 7.1.0, ui-ux-pro-max 2.15.0, caveman 5.1.0, ponytail 5.4.0, example-skills (anthropics/skills). graphify 0.9.130 skill installed for the user (it also created a 3-line `~/.claude/CLAUDE.md` pointer).

### Added — `foreventsph-api` (Laravel 13.48.0)
- Sanctum (`install:api`), `statefulApi()` for SPA cookie authentication, `HasApiTokens` on `User`.
- `GET /api/v1/health` (DB check; 200 `ok` / 503 `degraded`, never leaks connection details).
- Standard error envelope `{error:{code,message,details,requestId}}` for all API errors; `X-Request-Id` on every response.
- CORS allowlist from env (credentials on, no wildcard); default `api` rate limiter (60/min); `Model::shouldBeStrict()` outside production.
- Blade/Vite frontend tooling removed from the API; `/` returns a JSON service identity.
- `.env.example` documented for MySQL, Sanctum, CORS, session, storage, mail, queue; local script `database/local/create-local-mysql.sql`.
- Error renderer: `HttpResponseException` passed through, `BAD_REQUEST` (400) code, rate-limit headers preserved on 429.
- Tests: 16 passed (63 assertions); Pint passed.

### Added — `foreventsph-frontend` (React 19.3 + Vite 8.4 + TypeScript 7.0)
- Tailwind CSS 4.3, shadcn/ui 4.24 (radix-nova), React Router 8.5, TanStack Query 5.108, Axios 1.22, React Hook Form 7.94, Zod 4.6, Lucide.
- Brand tokens (white / Bright Olive / charcoal) with computed WCAG contrast; provisional Geist font; reduced-motion and focus styles.
- Axios client (credentials + XSRF, normalized `ApiError`), Zod-validated env, public layout with skip link, home placeholder with live API status, 404 page.
- Tests: 13 passed in 4 files (Vitest + Testing Library); oxlint clean; typecheck and production build pass (531 kB JS chunk warning noted for Phase 1 code-splitting).

### Documentation
- `MASTER_BLUEPRINT.md` 2.0.2, `UI_UX_GUIDELINES.md` 1.0.0, ADR-0002 and supporting technical documents created.

### Known gaps / blockers
- Official PSGC datafile not yet supplied; the location tables remain empty locally (KI-008).
- Oracle MySQL 8 authenticated migration/compatibility run remains pending if required by the production target (KI-001); local development uses XAMPP MariaDB 10.11.20.
- CI workflows are not yet configured. GitHub repository exists (ADR-0003); workflow setup remains a separate task.
- Real email delivery remains pending OD-16; local mail uses the log mailer.
- WP-1.6 local storage junction is created; the database queue worker must be running for asynchronous image processing.
- Supplier business-profile logo and cover upload endpoints remain separate work (KI-015); WP-1.6 implements portfolio-item uploads only.


### 2026-12-19 — WP-1.5 services and packages

- Added supplier-scoped API endpoints for listing, creating, updating and soft-deleting services and packages.
- Enforced accepted membership, 404 cross-business scoping, suspended-business write protection, active assigned categories, package/service link integrity, decimal-string pricing and exact money comparison.
- Recalculate `suppliers.min_package_price` transactionally from active priced packages; audit every write using field names only.
- Added the lazy-loaded supplier dashboard page `/supplier/services-packages` with service/package catalogues, create/edit dialogs, activation controls, delete confirmation, package inclusions and guest ranges.
- Rebalanced BR-050 profile completeness weights to 100, including 10 points each for at least one active service and package.
- Verification: API suite 101 passed (634 assertions), Pint passed; frontend suite 60 passed (9 files), typecheck/lint/build passed. No database migration, commit, push or deployment.

### 2026-12-19 — WP-1.6 portfolio upload pipeline

- Added supplier-scoped portfolio list, upload, metadata/visibility update, complete-list reorder and soft-delete endpoints. Uploads require an explicit rights/consent attestation, actual image MIME validation, a 10 MB limit, 8,000 px side limits and a 24 MP pixel cap.
- Originals are stored privately at server-generated paths. A queued GD job auto-orients JPEGs using the EXIF orientation tag (without depending on the optional EXIF extension), re-encodes public `thumb`/`card`/`large` WebP variants, and strips source metadata/EXIF/GPS. Failures are tracked and partial public variants are cleaned up.
- Enforced the Free-plan six-photo cap for all non-deleted items under a supplier row lock; added a 10/min upload limiter, audit events and safeguards for hidden-by-plan items.
- Added lazy-loaded `/supplier/portfolio` supplier UI for upload, captions/alt text, status, visibility, reordering and deletion. Created and verified the local `public/storage` junction.
- Raised local CLI PHP upload settings to 12M / 16M and memory to 256M (with a dated php.ini backup) so the 10 MB API limit is reachable in local development.
- Added API tests for private originals, queued job and WebP output, EXIF orientation/stripping, MIME rejection, rights attestation, plan limits, management and tenant isolation; added frontend portfolio page tests.
- Verification: API 110 passed (710 assertions), Pint passed; frontend 63 passed (10 files), typecheck/lint/build passed. `git diff --check` passed after final docs updates. No migrations, database reset, commit, push or deployment.


## 2026-12-19 — Phase 1 WP-1.8: public supplier discovery API

### Added — foreventsPh API
- Public directory search and supplier detail endpoints, plus category-scoped and location-scoped supplier listings.
- MySQL FULLTEXT supplier/service search with name-prefix support; SQLite LIKE fallback for feature tests.
- Category, service-area/location, event type, max-price and verified filters; relevance, newest, price-low and price-high sorting; pagination default 12, maximum 50.
- Public eligibility requires published status, active category and active service area. Verification remains an independent trust attribute, not a publication requirement.
- Explicit public resource allowlist for supplier details, active offerings, contact fields, service areas and ready/approved/visible portfolio variants. Street address is exposed only when show_address is enabled; internal moderation, numeric IDs, private evidence and private media paths are excluded.

### WP-1.7 local smoke verification
- Applied the additive evidence-ULID migration to XAMPP MariaDB 10.11.20 after owner approval; all 30 migrations now report Ran.
- Live API health/database and public taxonomy endpoints return 200; protected verification endpoints return 401 without authentication. Supplier/admin SPA routes return 200 from Vite.
- Authenticated supplier/admin decision and evidence workflows remain untested live because no local admin account or approved supplier test credentials/evidence are available. No accounts or fabricated businesses were created.

### Verification
- Discovery feature tests: 5 passed. Full API suite: 126 passed (827 assertions); Pint passed.
- Frontend typecheck/lint passed; 66 tests passed (11 files); production build passed (KI-004 bundle warning remains).
- Local MariaDB directory, FULLTEXT search, sorting and category-listing requests returned 200. No public supplier data or PSGC location data exists locally; directory results are empty and location lookup requires KI-008 to be resolved.
- WP-1.8 committed as `9100c45`; no deployment.

## 2026-12-19 — Phase 1 WP-1.9: public SPA discovery pages

### Added — foreventsPh frontend
- Replaced the Phase 0 home placeholder with the portfolio-first public homepage, live category links with nonzero published-supplier counts, and a recently published section that renders only when real API results exist.
- Added lazy-loaded `/explore`, `/categories/{slug}`, `/locations/{slug}` and `/suppliers/{slug}` pages using the existing WP-1.8 supplier discovery endpoints and public taxonomy endpoints. No backend routes, API response contracts, database schema or supplier eligibility rules were changed.
- Added URL-backed keyword, category, location, event type, max-price, verified-only and sort filters; paginated supplier cards; supplier profile tabs for portfolio, packages and about; and a keyboard-operable portfolio image viewer.
- Added client-side title, description and Open Graph metadata. The provisional text wordmark and Geist font remain in place per OD-13. `index.html` remains `noindex, nofollow` until launch gates are approved.
- Direct inquiry/booking CTAs are intentionally omitted; inquiry workflow remains WP-1.10.

### Verification
- Frontend typecheck passed; oxlint: 0 warnings / 0 errors; 67 tests passed (12 files); production build passed.
- Direct Vite SPA navigation returned HTTP 200 for `/`, `/explore`, `/categories/photography`, `/locations/kabankalan-city` and `/suppliers/sample-supplier`. API health, supplier directory, categories and locations endpoints returned HTTP 200.
- Local database has no public supplier records and no imported locations (KI-008); therefore real populated category/location/profile browser flows could not be verified with local data. No fabricated suppliers or accounts were added.
- Build-time prerendering required by OD-08 remains open (KI-017). No API changes, database migrations, commit, push or deployment.
