# Audit report

Fresh-eyes audit, 2026-12-23. This is the index; the other files hold the detail.

- `FUNCTIONALITY_AUDIT.md`: workflows run through the real screens, and what broke.
- `UX_UI_AUDIT.md`: design and wording findings, per supplier type.
- `TESTING_REPORT.md`: commands, results and what was not tested.
- `2026-12-23-functionality-ux-audit.md`: findings 1 to 42 from the two earlier rounds.

- `2026-12-24-full-system-quality-audit.md`: the latest full audit (all areas, with performance and production readiness).
- `2026-12-24-system-integrity-fairness-audit.md`: rankings, leads, points and plan rules.

## Result

The five scenarios (customer finds a supplier, caterer joins, venue joins, supplier manages a portfolio, admin moderates) work from start to finish on desktop and phone. No critical (P0) or major (P1) defect was found in this round. Eleven moderate (P2) and four minor (P3) defects were found and fixed.

| # | Severity | Problem | Root cause | Correction |
|---|---|---|---|---|
| 43 | P2 | A price typed as "25,000" was refused with "Please match the requested format" | Price boxes took digits only | Commas and ₱ are accepted, also in proposals |
| 44 | P2 | On a phone, the Edit profile info dialog was wider than the screen and cut off text | The dialog's grid column grew with its widest field | Columns may shrink; "Saved." wraps |
| 45 | P2 | A supplier learned what was missing for review one failed attempt at a time; on a phone the page had no way to the editor | Only the server knew the requirements | The review page lists what is missing, each a link that opens the right section |
| 46 | P2 | "facebook.com/mypage" was refused | The form demanded `https://` | It is added automatically |
| 47 | P2 | A caterer's "What's included" list was shown to customers as "Menu" | Two names for one field | "Menu and inclusions" on both sides |
| 48 | P2 | "birthday", "Kabankalan", "food", "flowers", "event planner" or "kasal" found nobody | Search ignored event types, places and everyday words | They match what suppliers declared. A named category still decides |
| 49 | P2 | A venue was never told where its capacity comes from | It is read from the package's maximum guests | Explained in the package form and the venue details |
| 50 | P2 | The audit log did not say which supplier, photo or account an entry was about | The name was not sent to the page | "About" column, also for deleted records |
| 51 | P2 | After an upload, a second copy of every photo stayed above the gallery | Finished uploads were never cleared | Count and a link to Your photos |
| 52 | P2 | The dashboard's "Next: …" step opened the profile, not the field | No address for a section | Opens the section (`?edit=`) |
| 53 | P2 | No test proved that every admin address refuses other roles (they all do) | Tests covered single endpoints | One test covers all current and future admin routes |
| 54 | P3 | Large empty boxes above catalog services without a photo | Placeholder always drawn | Drawn only beside services that have a photo |
| 55 | P3 | A blank gap in supplier cards without numbers | Space was reserved | Removed |
| 56 | P3 | A support reference under errors people can fix themselves | Shown for every error | Hidden for form errors |
| 57 | P3 | Upload examples were about photographing a couple | Written for photographers | Examples fit any supplier |

## Second fresh-eyes round: five parallel auditors

Functionality, UX, customer, supplier and technical auditors worked separately and could not change code. Each finding was checked again in the code or by a test before it was fixed. A sixth reviewer then checked the fixes and found two mistakes in them (a search ignored unknown words next to a place; a catering price blocked photography leads); both are fixed and tested. The browser tests found a third: the new "not saved" question also appeared right after pressing Save. A second independent review found three more, also fixed: correcting an item in a closed category wiped its details, one business named "… Photo Studio" hid other photographers from "photo studio", and Clear filters led nowhere in an empty category.

| # | Severity | Problem | Root cause | Correction |
|---|---|---|---|---|
| 59 | P1 | Changing the profile link of a second business opened the supplier's other business, so later edits could go to the wrong one | The page still held the old link and fell back to the first business | The same business stays open; old bookmarks lead to it |
| 60 | P1 | Old public profile links stopped working after a link change, although the form promises they keep working | Redirects were stored but never used | Permanent redirect, with the photo in the link kept |
| 61 | P1 | A customer could read a proposal the supplier had never sent, after cancelling the request | Drafts became "expired", a status customers see | Only sent proposals are shown |
| 62 | P1 | Photos between 10 and 50 MB failed on the real database | The database still had the old 10 MB limit; tests use SQLite, which had none | Migration raises it to 50 MB; checked with an 11 MB photo on MariaDB |
| 63 | P1 | Common searches found nothing or the wrong suppliers ("debut", "corporate", "photobooth", "photographer in Kabankalan", a business name containing a town) | Words were matched one by one | Search rewritten: it recognises offers, events, places and names, and tries them in that order |
| 64 | P2 | A caterer at ₱450 per head matched a ₱10,000 budget for 200 guests | Per-head prices were compared as totals | Multiplied by the guests |
| 65 | P2 | Guest limits of one service counted for another service of the same business | No category in the comparison | Only packages of the requested category count |
| 66 | P2 | After a proposal expired, the supplier could not send another, though the request was open | One proposal per lead, expired included | A new proposal is possible |
| 67 | P2 | Suppliers who answered in Messages counted as not responding | Only the status was counted | Messages count |
| 68 | P2 | Spam had to be marked viewed and answered before it could be closed, and the customer was told "replied" | Strict status order | Close as spam in one step, without a notice |
| 69 | P2 | A profile could be published and still be invisible (no active service area or Facebook Page) | Publishing checked less than the public page does | Publishing names what is missing |
| 70 | P2 | Services in a category an admin closed could not be corrected | The category had to be active | An item keeps its category |
| 71 | P2 | Suppliers serving the whole province were missing from town filters | Only direct towns matched | Included |
| 72 | P2 | Many visitors on one mobile carrier shared 60 requests a minute | One limit for guests and accounts | 300 a minute per address for guests |
| 73 | P2 | Errors appeared outside the visible part of long forms; on phones a tapped lead opened below the list | No scrolling to the result | Both come into view |
| 74 | P2 | Closing a form lost typed text without a question; a slow save closed the next form | No check | Asks first; a form stays open while it saves |
| 75 | P2 | A failed load looked like "not submitted" on Verification, or like an empty list elsewhere | Errors were not shown | Error with Try again |
| 76 | P3 | Two quick moves of a photo lost one; actions on items changed in another window left the old list on screen | The list reloaded late, and only after success | Waits for the new list, and reloads after a refusal |
| 77 | P3 | YouTube live links were refused, unlisted Vimeo links lost their key, Facebook share links got an unhelpful message | Narrow link rules | Accepted, kept, explained |
| 78 | P3 | Smaller fixes: very tall photos, stored files left after a failed upload, odd input giving a server error, negative prices, "a anniversary", closed details in old links, small touch targets, wording | Various | Fixed |

Left alone: security headers (set at hosting), no screen to create a second business, and reordering more than 100 photos at once.

## Release round

Two independent reviewers read the second round before it was published, and a third read the new feed order. No P0 or P1 was found. Three P2 findings were fixed before the merge (one business name hid every other photographer from "photo studio"; editing an item in a closed category erased its details; Clear filters led back to the same empty page). Fixed after it:

| # | Severity | Problem | Root cause | Correction |
|---|---|---|---|---|
| 79 | P2 | A few bulk uploads could still fill the first pages of Home | Suppliers took turns only within a page of 24 | Turns run through the whole feed (58) |
| 80 | P3 | A supplier with a price in another category was ranked ahead for a lead | The rank read the lowest price of any category | Only a price in the requested category counts |
| 81 | P3 | A proposal could link to a supplier page that no longer opens | Only the published status was checked | Same rule as the public page |

Known and left, all P3:
- Escape while a save is running closes the dialog; if the server then refuses the save, the text is lost. Asking there was tried and undone: it also asked everyone who presses Save and then Close.
- A space at the end of a saved text can leave the form marked as not saved.
- Searching "tables" also finds caterers with a grazing table and cake makers with a dessert table.
- A card filtered by a supplier's second category shows the guest number of its main category.
- An inquiry a supplier closes as spam leaves the response-rate sample (BR-273). Changing that is the owner's decision.

## Decided by the owner

- **Home feed order (58, P2).** One supplier uploading 12 photos filled the first screen. The owner chose a diversified chronological feed on 2026-12-23: newest first, with suppliers taking turns. The first version did this within each page only; since the owner's release request of the same day the turns run through the whole feed, so every supplier's newest photo comes before anyone's second. Built and tested.

## Needs the owner

- Paid plans and admin subscription management (Phase 4, OD-04 to OD-07), legal text and privacy contact (OD-11), email (OD-16), domain and hosting (OD-01, OD-09), logo (OD-13).
- Proof with real suppliers and customers. Every result here comes from synthetic data.
