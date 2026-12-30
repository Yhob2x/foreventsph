# Contextual help audit

**Result:** help inside forms is good. Help outside forms is almost missing.

## What exists

| Element | State | Example |
|---|---|---|
| Explanation at a field | Good | "Your business Page or your personal profile. For example facebook.com/yourname" |
| Example content | Good | Package examples per category; examples in empty fields |
| Default values | Good | Known details are filled in for signed-in customers |
| Errors at the field | Good, one gap | SS-08 |
| Progress | Good | Five Go live steps, profile checklist with percent |
| Empty pages | Good, one gap | SS-15 |
| Confirmation before deleting | Good | Says what is lost and what stays |
| Live preview | Partly | Packages, quotations and promo pictures; not the profile (SS-11) |
| Loading and "try again" | Good | |
| Small explanations (tooltips) | None, and none needed | They work badly on phones. A line of text is better |
| Help center | **Missing** | SS-02 |
| Links from a page to its answer | **Missing** | SS-03 |

## SS-02. No help center (High)

- **Evidence:** `resources/js/lib/common-questions.ts` holds five answers: is it free, do I need an account, cost of listing, verification, places. They appear in Help, About and Contact. There is no search and no address to send to somebody.
- **Effect:** every other question becomes a ticket for a person.
- **Fix:** one public page, `/help`, with a search box and the answers in groups. Keep the answers in one file in the code, as now. They then change together with the feature, and no admin screen or table is needed. Search in the browser is enough for about 50 answers.

### Answers to write

Each one describes something that exists today.

| Group | Questions |
|---|---|
| Getting started | What is foreventsPh? Is it free? Do I need an account? Which places? I have no Google account (SS-14) |
| Customer guide | How do I find a supplier for my date and budget? What does Verified mean? What is the difference between Message and Ask for offers? How do I plan an event? |
| Supplier guide | How do I list my business? What do I need? How long does the check take? Why can customers not find me? |
| Profile | How do I change my name, link or towns? How do I pause? How do I add another business or a team member? |
| Portfolio | Which photos can I upload? How do albums work? Why is a photo hidden? How do I add a video? |
| Services and packages | Service or package? Which price type? What is a whole-event package? How do I mark a date as taken? |
| Verification | What proof can I send? Why was it refused? Why did my badge disappear? |
| Inquiries | Where is my inquiry? The supplier does not answer. Messenger did not open. What is a lead, and what is an open job? |
| Subscription | What does Pro add? How do I pay? When does it start? How do I cancel? What happens when it ends? Refunds |
| Account and security | How do I download or delete my data? My account is suspended. Who sees my number? How do I report something? |
| Troubleshooting | My photo does not upload. I do not get emails. The page does not load. I found a mistake |

**Subscription answers** must match the draft Terms, section 8. The refund answer waits for the owner's decision.

## SS-03. Pages do not lead to their answer (High)

- **Evidence:** Help opens only from the menu and the bottom of public pages, and always with the same five answers.
- **Fix:** one small link at the place where the question comes up, opening that answer.

| Page | Link to |
|---|---|
| Inquiry sent | The supplier does not answer |
| Ask for offers | Message or Ask for offers? |
| Go live, Review step | How long does the check take? |
| Verification | What proof can I send? |
| Services and packages | Service or package? |
| Manage photos | Why is a photo hidden? |
| Leads | What is a lead? |
| Plan | How do I pay, and when does it start? |
| Sign in | I have no Google account |

## SS-14. No Google account (Low)

- **Evidence:** customers and suppliers sign in with Google only (ADR-0004, ADR-0006). The page does not say what a person without an account can do.
- **Fix:** an answer: "You can browse and send inquiries without an account. To sign in, make a free Google account; it also works with an email address you already have." No change to sign-in.

## Rules for the texts

- Plain English, short sentences, one answer per question.
- The answer first, then the steps, with the names of the buttons as they are on the screen.
- A changed feature changes its answer in the same work package.
- No answer about something that does not exist.
