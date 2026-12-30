# Supplier onboarding audit

**Persona:** a small event supplier with limited technical knowledge and only a smartphone.

**Result:** the supplier can sign up, fill in the profile and send it alone. The steps are short, saved each time, and need little typing. The supplier is left alone while waiting, and when the work stops halfway.

## The journey

| Task | Alone? | Note |
|---|---|---|
| Understand the benefit | Yes | "What you get" and "Have these ready" on the sign-up page |
| Register | Yes | One Google button. SS-14 without a Google account |
| Choose categories and towns | Yes | "Choose at least one category." when skipped |
| Add the Facebook link | Yes | Accepts a page or a personal profile, with an example, and links to help for making a page |
| Add profile picture and cover | Yes | Formats and size are stated; iPhone photos work |
| See what is missing | Yes | The Review step lists each open step with a button |
| Submit | Yes | |
| Know how long the check takes | **No** | SS-04 |
| Preview the profile | **Partly** | SS-11 |
| Add services and packages | Yes | Examples per category, suggestions to tap, a preview of the package |
| Upload photos and make albums | Yes | |
| Understand verification | Yes | Examples of proof, and "Government ID is not required" |
| Track verification | Yes | Status on the page and in the notices |
| Correct a refusal | Yes | The reason is on the dashboard, and the profile can be sent again |
| Ask for a review of a decision | Yes | Once per decision |
| Change the profile, pause it, bring it back | Yes | Without an admin |
| Answer inquiries and leads | Yes | SS-09 |
| Pay for Pro, renew, cancel | Yes | SS-12 |

## Findings

### SS-04. Waiting has no length (High)

- **Evidence:** "An admin is checking your profile" and "An admin is checking your business" (`verification.tsx:34` and `:147`), and "We check it before it is published" on the dashboard. None says how long. This is the most likely question to support.
- **Fix:** one sentence with a time the owner can keep, for example "Usually within one working day. We tell you here and by email." Publication, and a refusal of either check, are already emailed. An approved verification is told in the app only, so its text must not promise an email.
- **Needed from the owner:** the number of days for publication and for verification.

### SS-05. Reminders do not reach those who left (High)

- **Evidence:** `suppliers:remind-next-step` writes to a business once after three quiet days. The notices `supplier.reminder_go_live` and `verification.reminder` are not on the emailed list, so only a supplier who comes back sees them.
- **Fix:** email both. Each step has one reminder, so the number of emails is small.

### SS-09. An unanswered inquiry stays unanswered (Medium)

- **Evidence:** the supplier is told once when an inquiry arrives. The only later reminder asks, after the event, whether the supplier was hired.
- **Fix:** one reminder after two days for an inquiry still marked New. The app does not know about answers in Messenger, so the text must ask: "Already answered in Messenger? Mark it as replied."

### SS-11. No preview of the whole profile (Medium)

- **Evidence:** "View public profile" appears only after publishing (`profile.tsx:200`). Before that, the supplier sees the editing page. Packages do have a preview.
- **Fix:** a "Preview my profile" button on the Review step and while waiting. It must be visible to members of the business only and stay out of search engines and statistics.

### SS-12. Two unclear words on the plan page (Low)

- **Evidence:** "Catalog item photos" and "Matched leads" have no explanation, although they are part of what a supplier compares before paying.
- **Fix:** "Photos in albums linked to a service" (this is what the limit counts) and "Customer requests that fit you".

## Checked and fine

- Service and package forms show errors at their field, for example a highest price below the starting price.
- A verification without proof is stopped with a clear message.
- Changing the business name warns first that the Verified badge is hidden until a new check.
- Going over a plan limit hides photos and deletes nothing.
- The dashboard lists the next actions in order: waiting customers first.
