# Self-service audit

**Date:** 31 December 2026. **Code:** commit `bf1ec30`. **Changed by the audit:** nothing.

> **Update, same day:** the owner approved roadmap steps 1 and 2. They are built in WP-9.34: SS-01 to SS-04, SS-07, SS-08 and SS-12 to SS-15. Step 3 is built in WP-9.35: SS-05, SS-06, SS-09 and SS-11. Open: SS-10. The text below describes the state before.

## Answer

**Can people use foreventsPh without asking somebody? Mostly yes.** A customer can find a supplier and send an inquiry alone. A supplier can go from sign-up to a submitted profile alone. Forms, errors and empty pages usually say what to do next.

Four things still make people ask:

1. **There is no real help center.** Help holds five short answers. Nothing covers photos, packages, inquiries, payment, account problems or troubleshooting.
2. **Some pages say something untrue.** Three customer pages say "We do not send emails yet", but offers are emailed.
3. **People who wait are not told how long,** or what happens next.
4. **Reminders for suppliers who stopped halfway stay inside the app,** where a person who left does not see them.

The largest admin task, publishing each profile by hand, can already be automated. The switch exists and is off.

## How it was checked

- About 70 screens and form states were opened on a phone-size browser (360 px), as a visitor, a customer, a new supplier, a published supplier and an admin, with sample data on a separate copy. Their text and fields were read as a first-time user would.
- Forms were sent empty and with wrong values.
- Each suspicion was then checked in the code.
- Results of the [pre-launch audit](../pre-launch-audit/01_EXECUTIVE_SUMMARY.md) were reused for accessibility, security and complete journeys.

**Limits.** No real person was observed. This is a simulation by the auditor. Google sign-in and Messenger were replaced by stand-ins. Five short sessions with real people are still needed (roadmap, step 4).

## Findings

| ID | Priority | Finding | Who is stuck | Detail |
|---|---|---|---|---|
| SS-01 | High | Three pages say "We do not send emails yet". Offers are emailed | Customer | [Customer](CUSTOMER_USABILITY_AUDIT.md) |
| SS-02 | High | No searchable help center; five answers only | Everyone | [Help](CONTEXTUAL_HELP_AUDIT.md) |
| SS-03 | High | Pages do not link to the answer that belongs to them | Everyone | [Help](CONTEXTUAL_HELP_AUDIT.md) |
| SS-04 | High | Review and verification do not say how long they take | Supplier | [Supplier](SUPPLIER_ONBOARDING_AUDIT.md) |
| SS-05 | High | Reminders to finish a profile or send proof are not emailed | Supplier | [Supplier](SUPPLIER_ONBOARDING_AUDIT.md) |
| SS-06 | Medium | A customer is not emailed when a supplier writes back to an inquiry | Customer | [Customer](CUSTOMER_USABILITY_AUDIT.md) |
| SS-07 | Medium | After sending, a guest is not told where the reply arrives or what to do without one | Customer | [Customer](CUSTOMER_USABILITY_AUDIT.md) |
| SS-08 | Medium | A wrong mobile number is reported at the bottom of the inquiry form, not at the field | Customer | [Customer](CUSTOMER_USABILITY_AUDIT.md) |
| SS-09 | Medium | Nobody reminds a supplier of an inquiry without an answer | Customer, supplier | [Supplier](SUPPLIER_ONBOARDING_AUDIT.md) |
| SS-10 | Medium | Automatic publishing exists but is off | Admin, supplier | [Admin](ADMIN_AUTOMATION_AUDIT.md) |
| SS-11 | Medium | A supplier cannot preview the whole profile before it is published | Supplier | [Supplier](SUPPLIER_ONBOARDING_AUDIT.md) |
| SS-12 | Low | "Catalog item photos" and "Matched leads" are not explained on the plan page | Supplier | [Supplier](SUPPLIER_ONBOARDING_AUDIT.md) |
| SS-13 | Low | The inquiry form lists only the towns the supplier serves, without saying so | Customer | [Customer](CUSTOMER_USABILITY_AUDIT.md) |
| SS-14 | Low | A person without a Google account finds no explanation | Everyone | [Help](CONTEXTUAL_HELP_AUDIT.md) |
| SS-15 | Low | A link to a supplier's packages can open an empty window with no next step | Customer | [Customer](CUSTOMER_USABILITY_AUDIT.md) |

## Pages

Good means: the purpose and the next action are clear, and mistakes can be corrected.

| Page | Result |
|---|---|
| Home, category, search without results | Good. No results offers other categories and one button to clear |
| Filters | Good |
| Supplier profile | Good. "Verified" is explained in place; Message stays on screen |
| Packages window | SS-15 when empty |
| Inquiry form, and after sending | SS-07, SS-08, SS-13 |
| About, Contact | Good. They share the five answers of Help |
| Event planner, full packages, guides, rankings, shared plans | Good. Each empty page explains itself and offers another way |
| Sign in, page not found | Good; SS-14 |
| Account, saved, notifications, support | Good |
| My inquiries, event requests, Ask for offers | SS-01 |
| Supplier sign-up, category choice | Good. It says what to have ready |
| Go live (five steps) | Good, except SS-04 |
| Services, packages, photos, unavailable dates | Good. Examples, suggestions and a package preview |
| Verification | Good on what to send; SS-04 |
| Dashboard, inquiries, leads, recognition, Promo Studio | Good |
| Plan | SS-12 |
| Admin overview and queues | Good. Each queue says when nothing waits |

## Not recommended

- **Tutorial windows, a chatbot or AI.** The gaps are missing answers and wrong sentences.
- **Prices on supplier cards, removing Full packages from the menu, a side-by-side comparison.** The owner decided the first two; nothing here shows that the third is needed.
- **A redesign of any page.**
- **Automatic verification or payment confirmation.** Trust and money stay with a person.
