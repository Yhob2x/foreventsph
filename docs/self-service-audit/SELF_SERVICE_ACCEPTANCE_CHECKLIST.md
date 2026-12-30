# Self-service acceptance checklist

State on 31 December 2026, **before** WP-9.34. A ticked item was seen in this audit or is proved by the automated tests.

| | Criterion | State | Open |
|---|---|---|---|
| [x] | Every important page has a clear purpose | Met | |
| [x] | Every important action has understandable instructions | Met | |
| [ ] | Every major form has contextual guidance | Nearly | SS-08, SS-13 |
| [ ] | Every important workflow handles success and failure | Nearly | SS-04, SS-07 |
| [ ] | Every empty page explains the next action | Nearly | SS-15 |
| [x] | Customers complete the inquiry journey alone | Met in simulation | Real people (roadmap, step 4) |
| [ ] | Suppliers manage their profile alone | Nearly | SS-11 |
| [ ] | People find answers in the help center | **Not met** | SS-02, SS-03, SS-14 |
| [ ] | Admin work is minimal | Partly | SS-05, SS-09, SS-10 |
| [x] | Sensitive decisions stay protected | Met | |
| [x] | Phone users complete the same essential tasks | Met | |
| [ ] | What the pages say is true | **Not met** | SS-01 |

**Result: 5 of 12 met.** The brief had 11 criteria; the last one was added, because a wrong sentence is worse than a missing one.

## After the improvements

Ticked: checked by an automated test or by reading the code after WP-9.34 and WP-9.35. The others wait for a later step or for real people.

- [x] No page says that emails are not sent
- [x] A guest reads where the reply arrives
- [x] A wrong mobile number is marked at its field, on a phone and for a screen reader
- [x] Both waiting pages name a time
- [ ] The owner keeps these times
- [x] `/help` works without an account and on a phone
- [ ] `/help` was used with only a keyboard and with a screen reader
- [x] Search in Help finds "refund", "verify", "photo" and "Messenger"
- [x] Each link names an answer that exists (checked by the type check)
- [x] The answers were compared with the app
- [ ] The owner read the answers
- [x] A reminder is sent once, never again for the same step
- [x] A profile preview is not visible to other people or search engines
- [x] All existing tests pass
- [ ] Five real people finished their task without help
