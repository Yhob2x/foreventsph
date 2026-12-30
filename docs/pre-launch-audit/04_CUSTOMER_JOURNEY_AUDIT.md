# 04. Customer journey audit

> **Update, 30 December 2026 (WP-9.33):** the remaining findings that code can fix were handled. See [document 15](15_REMEDIATION_REPORT_2.md) for each one, and for what was left and why.

**Result:** a customer can find a supplier, judge the work and send an inquiry without an account. Two problems can cost real inquiries: people on the same mobile network share one hourly limit (H-06), and a slow connection can create the same inquiry twice (M-01).

## Journey

| Step | Result | Note |
|---|---|---|
| Understand the site in five seconds | Pass | "Find the people behind your best celebrations." with search, categories and real work directly below |
| Browse work | Pass | |
| Search and filter | Pass | An empty result offers a way out |
| Open a supplier profile | Pass | Verified text, category, town, save, share and a fixed Message button |
| Compare suppliers | Partial | Cards do not show a starting price (E-01) or that a business is unverified (L-02) |
| Send an inquiry as a guest | Pass, with H-06 and M-01 | Only a name and one contact are required; event details are optional |
| Continue in Messenger | Pass up to opening it | The text is copied and the customer taps Send. Real Messenger was not used |
| Sign in with Google | UNVERIFIED | No Google client in the test copy; test sign-in was used |
| Follow inquiries in the account | Pass | |
| Ask for offers, compare, accept | Pass | See document 10 for the browser test |
| Plan an event | Pass | See document 10 |
| Report, get support, export data, delete the account | Pass | PHP tests |

## Personas

These are reasoned walkthroughs of the real screens, not interviews with real people.

| Persona | Likely outcome | What gets in the way |
|---|---|---|
| Bride comparing photographers on a phone | Succeeds | Must open each profile to see a price |
| Parent planning a debut, not confident online | Succeeds | Copying text into Messenger is an unfamiliar step, but the screen explains it |
| Office coordinator who needs five services | Succeeds with "Ask for offers" | That feature is less visible than search |

The supplier and admin personas are in documents 05 and 06.

## Findings

### H-06. Everyone behind one internet address shares five inquiries an hour

> **Update, 30 December 2026 (WP-9.32):** fixed. The original finding stays below as it was written. See [document 14](14_REMEDIATION_REPORT.md).

| Field | Detail |
|---|---|
| Severity | High |
| Affected user | Customers on mobile data, office or event Wi-Fi |
| Page or component | Inquiry form; `SupplierInquiryController.php:30` and `:188`; `AppServiceProvider.php:183-203` |
| Evidence | Reproduced on the local copy: different people with different contacts, from one address, got "429 You have sent several inquiries already" after five saved inquiries. Philippine mobile networks commonly put many customers behind one address. The limit applies to signed-in customers too. An earlier audit listed it as P-05 |
| Reproduction | From one address, send five valid inquiries with different names and contacts, then a sixth |
| Expected | The sixth person's first inquiry is accepted |
| Actual | It is refused, with a message that is untrue for that person |
| Recommended solution | Count signed-in customers by account. For guests, raise the address limit (for example to 30 an hour) and keep the limit of three a day per contact and supplier. Tell the person when to try again |
| Launch impact | Loses the platform's main result, silently. Fix before any beta |
| Complexity | Small. It changes an approved business rule (BR-112), so the owner must agree |

Failed forms do not count towards the limit, which is right.

### M-01. A repeated send creates a second inquiry

> **Update, 30 December 2026 (WP-9.32):** fixed by comparing the content, without the key and the migration recommended here. The original finding stays below as it was written. See [document 14](14_REMEDIATION_REPORT.md).

| Field | Detail |
|---|---|
| Severity | Medium |
| Affected user | Customer and supplier |
| Page or component | Inquiry form and event request form |
| Evidence | Reproduced: the same inquiry sent twice returned 201 twice, with two rows and two notices. The browser gives up after 15 seconds (`resources/js/lib/http.ts`), so on a slow network a customer can see an error although the first one was saved. Event requests have no protection either (code review) |
| Reproduction | Send the same valid inquiry twice |
| Expected | The second request returns the first inquiry |
| Actual | Two inquiries. It also uses up the shared limit in H-06 |
| Recommended solution | Create one random key when the form opens, send it with the form, and make it unique in the database. Payments already work this way |
| Launch impact | Fix before or early in the beta |
| Complexity | Small to medium (one migration) |

### Low and enhancements

| ID | Severity | Finding | Recommended solution | Complexity |
|---|---|---|---|---|
| L-02 | Low | An unverified business is not marked on cards or in the inquiry window; only the badge is missing | Add a quiet "Not verified yet" line in the inquiry window | Small |
| E-01 | Enhancement | Cards do not show "From ₱X" even when the supplier entered prices | Show it when it exists | Small |
| E-03 | Enhancement | Guests get no copy of their inquiry by email | Send one if an email was given, after H-05 | Small |
| E-04 | Enhancement | "Full packages" is in the main menu even when there are none | Show it when at least one exists | Small |
