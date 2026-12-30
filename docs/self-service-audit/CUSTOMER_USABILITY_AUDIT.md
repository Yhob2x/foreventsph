# Customer usability audit

**Persona:** a first-time visitor who has never used a marketplace and has only a phone.

**Result:** the visitor can reach a supplier and send an inquiry without an account and without help. The uncertainty starts after sending.

## The journey

| Task | Alone? | What the visitor sees |
|---|---|---|
| Understand foreventsPh | Yes | "Find the people behind your best celebrations. … message them for free." |
| Find suppliers by category | Yes | Categories stand on the first screen |
| Search and filter by town, date, budget | Yes | Search accepts local words; filters are plain lists |
| Recover from no results | Yes | "Try other words, or remove a filter", one button, related categories |
| Understand "Verified" | Yes | Explained under the badge, with what it does not mean |
| Look at photos, services, packages | Yes | SS-15 when a supplier has no package |
| Compare suppliers | Partly | Open profiles one by one, or use Ask for offers to compare prices |
| Send an inquiry | Yes | The form says what is needed and what happens. SS-08, SS-13 |
| Continue in Messenger | Yes | The message is filled in and copied; the page says that it is sent only after tapping Send |
| Know what happens next | **Partly** | SS-07 |
| Read the reply later | **Partly** | SS-01, SS-06 |

## Findings

### SS-01. Three pages say that no emails are sent (High)

- **Evidence:** "We do not send emails yet, so come back here" in `account-inquiries.tsx:52`, `account-event-requests.tsx:45` and `account-event-request-new.tsx:106`. A new offer (`proposal.received`) is on the list of emailed notices in `InAppNotice.php`.
- **Effect:** a customer may think that the email about an offer is fake, or never look for it.
- **Fix:** on the two event request pages: "We email you when an offer arrives." On inquiries, say what is true after the decision on SS-06.

### SS-06. A reply to an inquiry is not emailed (Medium)

- **Evidence:** `InquiryMessageService::notify()` sends an in-app notice only.
- **Effect:** a signed-in customer who does not come back misses the answer.
- **Fix:** one email for the first unread reply, none for the next until it is read. It uses the Gmail limit, so the owner decides.

### SS-07. After sending, a guest does not know what to expect (Medium)

- **Evidence:** the window says "Your inquiry is sent" and explains Messenger. It does not name the number or email where the reply arrives. A guest has no page to look at later.
- **Fix:** add two lines: "{Supplier} replies in Messenger, or to 0917 …" and "No answer after two days? Message another supplier, or use Ask for offers." Use the contact just entered. No promise about the supplier's speed.

### SS-08. A wrong mobile number is reported far from the field (Medium)

- **Evidence:** with "12345" as number, "Enter a mobile number like 0917 123 4567" appears above the Send button. The field is several screens higher on a phone, is not marked, and is not connected to the message for screen readers.
- **Fix:** show answers of the server at their field and move there, as the other forms do.

### SS-13. Not every town is in the inquiry form (Low)

- **Evidence:** the list holds the supplier's service areas (`supplier-inquiry-dialog.tsx:113`). Somebody with an event elsewhere does not find the town and is not told why.
- **Fix:** a line under the field: "Towns {supplier} serves. Another town? Write it in your message."

### SS-15. An empty packages window (Low)

- **Evidence:** `/suppliers/{name}?tab=services` opens "No public packages listed." with only a Close button. The profile hides this tab when it is empty, so it happens only through a link.
- **Fix:** "{Supplier} has not listed packages yet. Ask for a price." with the Message button.

## Checked and fine

- Browsing and inquiries need no account.
- Sending with no name, no contact or no agreement is stopped with a clear message.
- A date the supplier marked as taken is said before sending.
- An inquiry held back as spam says so, and how to correct it.
- The same inquiry sent twice is saved once.
- Consent is written in one plain paragraph.
