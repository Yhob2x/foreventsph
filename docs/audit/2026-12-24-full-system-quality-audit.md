# Full-system quality audit

2026-12-24, branch `full-system-quality`, from `main` at `a8f23cb`. Audit of the public pages, supplier workspace, admin area, API, database, permissions and journeys, followed by fixes, tests and independent reviews.

## 1. Result

The system was sound to begin with: no critical (P0) defect was found, and all 700 PHP and 466 frontend tests passed before any change. The audit found four high (P1) problems, and a review found a fifth in the audit's own changes (RV-5). All are fixed. The four:

- After signing out on a shared device, the next person could still see private data of the last user (FE-1).
- One payment reference could be confirmed for two suppliers without a warning (SEC-1).
- Renewing an annual plan could replace it and lose the time already paid (JR-1).
- Deleting a business with a live placement broke an admin page (AD-1).

The code is ready for the owner's check on real data. It is **not ready for production**: section 7 lists what is missing, most of it owner decisions made before this audit.

## 2. Method

1. **Discover:** five read-only audits (admin workflow; supplier and customer journeys; frontend and accessibility; security against the parts of OWASP ASVS that apply; backend and database), and screenshots of 49 pages on desktop and phone.
2. **Fix:** four builders on separate files, plus the orchestrator. The tables name the check behind each fix; a few were checked only in screenshots or by reading, and say so.
3. **Review:** independent reviewers who did not write the code. Their findings are in 3.6.
4. **Verify:** full suites on SQLite and MySQL 8, browser tests, new screenshots on desktop, tablet and phone, and timing before and after.

The brief asked for a skill named "REA" as orchestrator. It is not installed here, so the built-in agents were used. All work used throwaway databases with synthetic data. The owner's database was not read or changed. Nothing was pushed or deployed.

**Where each requested document lives** (existing files are updated instead of adding duplicates):

| Requested | File |
|---|---|
| FULL_SYSTEM_AUDIT, USER_JOURNEY, ADMIN_WORKFLOW, SUPPLIER_WORKFLOW, CODE_QUALITY, SECURITY_REMEDIATION, PERFORMANCE, BUG_TRACKER, FINAL_ACCEPTANCE_REPORT | This report (sections 1, 3, 4, 6, 7) |
| UX_UI_AUDIT | `UX_UI_AUDIT.md` (design rules and earlier findings) and section 3.4 |
| SECURITY_THREAT_MODEL | `../SECURITY_GUIDELINES.md` section 2 |
| TEST_RESULTS | `TESTING_REPORT.md` |
| IMPLEMENTATION_CHANGELOG | `../CHANGELOG.md` |

## 3. Findings

Severity: P0 critical, P1 high, P2 medium, P3 low. Every row was found in the code or reproduced before it was fixed. "Test" names the automated check that covers the fix.

### 3.1 Security and privacy (threat model: `docs/SECURITY_GUIDELINES.md`)

| ID | Sev. | Module | Problem and evidence | Fix | Verified by |
|---|---|---|---|---|---|
| FE-1 | P1 | Sign-in, sign-out | Only the `me` query was reset. Inquiries, notifications, saved suppliers, supplier and admin data of the last user stayed in memory for the next person on a shared device | One shared session helper clears all cached data when a session starts or ends, also when another tab changed the account | supplier-auth, auth-helpers |
| FE-2 | P2 | Sign-out | A failed sign-out (offline, 5xx) looked successful while the session was still open | Only success, 401 and 419 count as signed out; anything else shows an error | auth tests |
| SEC-2 | P2 | Photos | An image job that finished after a suspension published the photo files of the suspended business | The job takes the files offline when the supplier is suspended | HiddenPhotoFilesTest |
| SEC-3 | P2 | Inquiries, messages | Rate limits were counted after the response, so parallel requests could pass them | Limits are counted again in the database under a row lock (5 an hour per connection, 3 a day per contact and supplier, 30 messages an hour) | Tests; 14 and 12 truly parallel requests on MySQL 8 stopped exactly at 30 and 5 |
| SEC-4 | P2 | Password reset | No limit per connection, only per email | 20 per 15 minutes per IP | AuthApiTest |
| SEC-6 | P3 | Google sign-in | An outage at Google was reported as a bad credential | 503 `GOOGLE_UNAVAILABLE` | AuthApiTest |
| SEC-7 | P3 | Rankings | Asking for a rank a supplier does not hold deleted its cached pictures | Deleted only when the supplier is no longer public | SupplierRankingTest |
| SEC-8 | P3 | Profile links | `https://user:pw@instagram.com/x` and `https://instagram.com:8443/x` were accepted and shown. The link still went to the real site; look-alike hosts were already refused | A user name, password or port in the link is refused | SupplierProfileApiTest |
| SEC-1 / AD-2 | P1 | Payments | The same GCash or bank reference could be confirmed for two suppliers without any warning | A warning with the other payments in the list and in the Confirm dialog. Confirming is not blocked (owner decision Q-2) | BillingApiTest, admin-billing |
| RV-3 | P3 | Messages | Messages removed by an admin gave the sender hourly quota back | Removed messages still count | InquiryMessagesApiTest |

Checked and found sound (by reading the code): Google sign-in checks, session handling on suspension and reset, redirects, access to nested supplier records and owner-only actions, team invites, mass assignment, raw SQL, HTML output, video embeds, upload checks and re-encoding (EXIF and GPS removed), private verification evidence, consent before contact details are shared, row locks on billing, caps and points, and error output. A pattern search of the tracked files found no secrets. This is a code review with tests, not a penetration test, and does not prove that no other weakness exists.

Known and accepted before this audit: admins have no second sign-in factor; the content security policy is to be set at the hosting. Photos in a hidden album stay public unless each photo is hidden too (documented behavior).

### 3.2 Admin workflow

| ID | Sev. | Module | Problem and evidence | Fix | Verified by |
|---|---|---|---|---|---|
| AD-1 / BE-1 | P1 | Featured, Spotlight | Deleting a business with a live placement made the whole admin list fail (500) until the placement ended | Lists include deleted businesses; deleting a business ends its placements and picks | FeaturedPlacementApiTest, EditorialSpotlightApiTest |
| AD-3 | P2 | Overview, menu | Pending payments had no count, and six pages could not be reached from the overview | Count, card and badge; every menu page is on the overview | admin-shell |
| AD-4 | P2 | Categories, places | Deactivating one took suppliers offline without saying so | The dialog says how many go offline completely; Publication review shows "Published, not visible" and what is missing | TaxonomyApiTest, SupplierVerificationApiTest |
| AD-5 | P2 | Featured, Spotlight | "Live" was shown for placements that visitors could not see | "Not showing" | Both API tests, spotlight |
| AD-6 | P2 | Plans | Unticking "Unlimited" saved 0; a lower photo limit hid photos without a warning | Empty required field; a confirm step; only changed fields are sent | admin-billing |
| AD-7, AD-8 | P2 | Audit log | Records without names, raw action codes, dates in UTC (BE-4) | Names, plain labels, filters by person and Manila dates. Gap: "Evidence removed" stays unnamed | DeletedBusinessAndTaxonomyTest, admin-shell |
| AD-9 | P2 | Review queues | No search, and no link from a user or a report to the business | Name search, filters in the address, direct links | SupplierVerificationApiTest, admin-shell |
| AD-10, AD-11 | P2 | Payments | No search; the note and refund reason were saved but never shown | Search by reference or business; both shown | BillingApiTest, admin-billing |
| AD-12, FE-16 | P2 | Best of the month | The recap stayed stale after publishing; a slow save could land under another month | Refreshed; saved under its own month | best-of-month |
| AD-13 to AD-19 | P3 | Reports, rankings, users, event requests, messages | Unclear who sees a reason; dead links for deleted businesses; stale rows after a refusal; newest first in waiting queues; no sign of services without a match; no recipient count | Plain wording, "Business deleted", refresh after a refusal, oldest first, "No match yet", "This will email N people" | The tests of each page |
| RV-1 | P2 | Review queues | The new search sent one request per letter and could use up the admin's rate limit (found in review) | Asks once, after typing pauses | admin-shell |

### 3.3 Supplier workflow and customer journeys

| ID | Sev. | Module | Problem and evidence | Fix | Verified by |
|---|---|---|---|---|---|
| JR-1, JR-2 | P1 (rated P2 by the auditor, raised because it costs suppliers money) | Plan | Renewing opened at the monthly interval, so an annual plan could be replaced and its remaining time lost, and it showed another price than the one recorded | Opens at the interval and price already paid; any other choice warns what is lost | supplier-plan |
| FE-5 | P2 | Plan | After "Yes, cancel at period end" the same button became "Yes, keep it", so a second click undid the cancellation | Separate controls | supplier-plan (failed before the fix) |
| FE-3 | P2 | Proposals, albums | Typed work was lost without a question | Asks first; "Draft saved" is announced | supplier-leads, supplier-portfolio |
| FE-4 | P2 | All workspace pages | A failed background refresh replaced open forms with an error | The page stays while data is present | Page tests |
| FE-6, JR-4 | P2 | Workspace | "This account has no business yet" flashed on every load and stayed if `/me` failed | Loading and error states; "Add your business" only when true | supplier-next-steps |
| FE-7 | P2 | Account pages | Blank when `/me` failed | Error with retry | account tests |
| FE-8 | P2 | Work tab | A failed load said "Upload your first photos"; videos said "Processing…" forever | Error, video tile, refresh while photos process | supplier-profile |
| FE-9 | P2 | Albums | An album could not be saved after its cover photo was removed from it | The cover is cleared | supplier-portfolio (failed before the fix) |
| JR-3 | P2 | Team | Editors saw forms that only the owner may use | Status plus "only the owner can…" | supplier-verification |
| JR-5 to JR-8, JR-14 | P2/P3 | Uploads, limits, proposals | Generic or technical error messages; plan links while no plan is sold; "Upgrade" where nothing can be bought | Messages for the exact field and item; links only when they lead somewhere | supplier-portfolio, supplier-team, ProposalsApiTest |
| JR-9 | P3 | Contact consent | The dialog said the mobile number is shared when the account has none | Says exactly what is shared | customer-proposals |
| JR-10, JR-11 | P3 | Event requests | A supplier who also plans events could not find them | Menu entry; a note about using the same Google account | event-requests |
| JR-12 | P2 | Public profile | A business could try to message itself (the API refuses) | No Message button; "Edit your profile" instead | supplier-profile-trust |
| JR-13, JR-15 to JR-18 | P3 | Wording | Mobile number format, who cancelled a plan, inquiry no longer available, wrong account on an invite, "in Kabankalan" in the title of every profile | Plain and correct wording | API and page tests |
| BE-2 | P2 | Fairness | Saving the same categories, places, event types or details again counted as activity (lead order tie-break, "Active" badge) | Only a real change counts | SupplierProfileApiTest |
| BE-3 | P2 | Points | Visits and appreciations changed the date of a photo, so old work earned points again | Counters no longer touch the date | SupplierPointsApiTest |

### 3.4 UX, accessibility and frontend

| ID | Sev. | Area | Problem and evidence | Fix | Verified by |
|---|---|---|---|---|---|
| UX-1 | P2 | Profile on phones | About three screens of buttons, packages and numbers before the first photo | Save and Share side by side, packages as one row, numbers in one line, a Message bar that stays in reach | Screenshots, supplier-profile-trust |
| UX-3 | P3 | Supplier dashboard | Five number cards left a hole in the grid | Cards fill the row | Screenshots |
| UX-5 | P3 | Category and place pages | Two search bars | The header one is hidden there, as on Home | Screenshots, home-explore |
| UX-7 | P3 | Manage photos | The browser's raw file control | A labelled drop area | Screenshots, supplier-portfolio |
| UX-8 | P2 | Workspace on phones | Banner, avatar and name repeated on every tab: work started about 290 px down | Compact header on management tabs | Screenshots |
| UX-9 | P2 | Workspace on phones | The active tab was cut off ("Te" for Team) | Scrolled fully into view | Screenshots |
| FE-10, FE-11, FE-14, FE-21, FE-22 | P2 | Accessibility (WCAG 2.2 AA) | Focus lost when a dialog closes; results not announced; tab roles without keyboard support; a switch at 1.81:1 contrast; move buttons with the same name | Focus returns, status and alert roles, full keyboard patterns or plain links, contrast tokens, named buttons | Component tests |
| FE-12, FE-18, FE-20, FE-24, FE-25 | P2/P3 | Feedback | Silent save failures, hidden load errors, one-click withdrawal of a payment, "none yet" while loading, raw dates | Messages, confirm steps, loading states, Manila dates | Page tests |
| FE-13 | P2 | Admin password reset | Ended on the Google-only supplier page | Goes to the admin sign-in with a confirmation | auth tests |

### 3.5 Backend and database

| ID | Sev. | Module | Problem and evidence | Fix | Verified by |
|---|---|---|---|---|---|
| BE-5, BE-6, BE-7 | P2 | Lead matching, Featured, proposals | Queries per row | Loaded once (section 4) | Query counts, existing tests |
| BE-8 | P3 | Rankings | A deleted business stopped the hourly spike check for everyone after it | Deleted businesses are left out | SupplierRankingTest |
| BE-10 | P2 | Home feed | MySQL repeated the category and place checks for every photo | The matching suppliers are found once, first (section 4) | PortfolioFeedApiTest on SQLite and MySQL |
| BE-12 | P3 | Team seats, Subscriptions list | The invite was read before the lock; pages without a stable order | Read before the transaction; ordered by id too | SupplierTeamApiTest |
| BE-13 | P3 | Migration `2026_12_22_150000` | Could not be rolled back on MySQL 8 (error 1553) | The foreign key is dropped with the index and made again | Up, down and up again on MySQL 8 |
| RV-2 | P3 | Messages | Sending and changing the status of an inquiry took their locks in opposite order (possible deadlock); two team members could cause two notices | One order, before any other read | Parallel run on MySQL 8 without errors |
| RV-4 | P3 | Featured, Spotlight | Ending a window in the second it started stored an empty window, which MySQL refuses | Whole seconds | FeaturedPlacementApiTest |

### 3.6 Found by the independent reviews and the browser tests

Every change was reviewed by an agent that did not write it. These are the defects in this audit's own changes, or next to them, that the reviews and Playwright found. All are fixed.

| ID | Sev. | Module | Problem and evidence | Fix | Verified by |
|---|---|---|---|---|---|
| RV-5 | P1 | Sign-out | With unsaved work open, the session ended first and the question came after; "Cancel" left an empty page | Asks before signing out | supplier-auth |
| RV-6 | P2 | Public profile on phones | Share was pushed off the screen (654 px wide on a 360 px phone) | Save and Share share the row | Playwright layout test |
| RV-7 | P2 | Albums | Cancel did nothing while the lists reloaded after a save | The save no longer waits for the reload | supplier-portfolio, Playwright E2E-17 |
| RV-8 | P2 | Home | Guests waited for the account request before the feed started | Only signed-in visitors wait | home-explore |
| RV-9 | P2 | Public profile on phones | The fixed Message bar could cover the control with keyboard focus (WCAG 2.4.11) | Scroll padding while the bar is shown | By reading; not measured in a browser |
| RV-10 | P2 | Photo viewer | While the inquiry form was downloading, Escape did nothing and Tab left the viewer | Escape or Back cancels the download | on-demand |
| RV-11 | P2 | Account pages | Empty page after the session ended | "You are signed out" with a sign-in link | supplier-auth |
| RV-12 | P2 | Leads | Switching business, or a save that failed after choosing another lead, lost a typed proposal silently | Asks first in both cases | supplier-leads |
| RV-13 | P2 | Messages | "Show earlier messages" failed silently | Error with "Try again" | inquiry-messages |
| RV-14 | P2 | Proposal page | Said the supplier sees only name and email while the account was still loading, although the mobile number may be shared too | Never claims less than may be visible | customer-proposals |
| RV-15 | P2 | Plan | A past-due plan that is off sale said "Renew by", and the notice asked to renew it | "Ends on"; the notice says it is no longer on sale | supplier-plan, BillingApiTest |
| RV-16 | P2 | Installed app | The service worker downloaded every page's code, admin and supplier pages included, on a visitor's first visit | Only the shell is stored in advance (section 4) | Build output |
| RV-17 | P3 | Several | A second business from a second click when the reload failed; focus lost after a plan action; a question about changes nobody made in an album; a chosen evidence file could not be taken out; a failed sign-out hidden with its menu; a failed removal on Saved was silent; "Price on request" for a business with priced services | Fixed one by one | The tests of each page |
| RV-18 | P2 | Account, Topics, Plan an event | When another tab signed in someone else, the form kept the first person's name and mobile number, and saving wrote them into the second account | The form starts again for the new person | customer-account (Plan an event: by reading) |
| RV-19 | P2 | Session check | Coming back to a tab checked who is signed in only when the last check was over a minute old | Checked on every return | customer-account |
| RV-20 | P3 | Topics, Proposal, Admin | Empty page or an error without a way out after the session ended in another tab | "You are signed out" with a sign-in link | customer-account (Topics); the others by reading |
| RV-21 | P3 | Plan | An old "Payment withdrawn." stayed above a new payment; a button could be used again while the plan reloaded; "Renew by" was shown while payments are closed | Cleared, kept disabled (a running action also keeps its error when another starts), and "Ends on" with a matching notice that names the date | supplier-plan, BillingApiTest |
| RV-22 | P3 | Services, packages, albums | Reopening an item right after saving could show the old values, and saving again would restore them | The saved item is shown at once | supplier-services-packages (packages and albums by reading) |
| RV-23 | P3 | Add business, Messages | After a timeout the page did not show that the server had saved the business or message, which invited a second one | The page reloads its data after any error | By reading |
| DEP-1 | P2 | Dependency | `spomky-labs/pki-framework` 1.6.4 has a published denial-of-service advisory (PKSA-5fcg-ymjr-sx1z, 2026-12-23) | 1.6.5 | `composer audit` clean, full PHP suite |


## 4. Performance

Measured on one Windows machine. API: MySQL 8.0.46 with 600 suppliers and 14,400 photos, best of 3, old and new code run in turn on the same data.

| What | Before | After |
|---|---|---|
| Home feed | 463 to 477 ms | 97 to 101 ms |
| Feed, one category | 128 to 133 ms | 40 to 41 ms |
| Feed, most appreciated | 358 ms | 80 to 84 ms |
| Category list | 14 ms | 128 ms once per 5 minutes, then cached. It now carries the photo of each chip, which took one feed request per category before |
| Admin categories, places, suppliers | 4 to 11 ms | 12 to 23 ms (they now count who goes offline) |
| Queries, lead matching, 6 to 18 suppliers | 84 to 119 | 68 to 67 |
| Queries, featured strip, 6 to 18 | 25 to 61 | 10 to 10 |
| Queries, proposals, 6 to 18 | 15 to 27 | 10 to 10 |

Page code, gzip:

| What | Before | After |
|---|---|---|
| Main file | 221 kB | 194 kB |
| All code for Home | 282 kB | 267 kB |
| All code for the sign-in page | 241 kB | 219 kB |
| All code for Admin payments | 233 kB | 242 kB |
| Stored in advance by the installed app | 680 kB (142 files) | 237 kB (3 files) |

Not measured: real phones and networks, Core Web Vitals, and load with many users at once.

## 5. Tests

Commands and results are in `TESTING_REPORT.md`. The PHP suite ran on MySQL 8 for the first time. It exposed one real defect (BE-13, a rollback that failed) and about 20 tests that assumed SQLite.

Not done: a penetration test, a screen reader, Safari or Firefox, real devices, an automated accessibility scan (no such tool is installed), and Google sign-in, email or payments against the real services.

## 6. Owner decisions

Nothing here was changed. Decisions O-01 to O-14 of `2026-12-24-system-integrity-fairness-audit.md` are still open too.

| ID | Question | Now |
|---|---|---|
| Q-1 | Should the public inquiry answer stop returning `spam_flagged`? It tells a spammer that the filter noticed | Returned |
| Q-2 | Should a payment with a reference that was already confirmed be blocked? | Warned, not blocked |
| Q-3 | Should replacing or extending a plan credit the time left, and can an admin extend a given plan? | Not credited; the supplier is warned |
| Q-4 | Notify suppliers when a closed category or place takes them offline? | The admin is told how many; suppliers are not |
| Q-5 | Show partial matches in the event-request queue? | Only services without any match |
| Q-6 | Does a supplier reply that an admin removed still count for the response rate? | Yes |
| Q-7 | Best of the month counts new and unverified accounts; the rankings do not. Same rule for both? | Different |
| Q-8 | Notify when a proposal is withdrawn or expires? | No notice |
| Q-9 | Link `/rankings` more visibly for visitors? | One link on Home |
| Q-10 | Export payments as CSV? | Not available |
| Q-11 | Drop two FULLTEXT indexes that no query uses? | Kept (schema change) |

## 7. Production readiness

**Not ready, for reasons outside this branch:**

- Hosting is not approved: no server, TLS, backups with a tested restore, monitoring, or security headers.
- Email is not configured (OD-16, KI-013), so an admin cannot reset a password.
- Terms and Privacy are drafts (OD-11).
- `noindex` is still on, on purpose, until launch.
- Admins have no second sign-in factor (accepted by the owner; worth another look before launch, because an admin can open private evidence and confirm payments).

**Known small issues left open:**

- A new business or message has no duplicate check on the server. After a timeout the page now shows what was saved, but sending again before that creates a second one.
- A half-typed proposal is lost when the session ends in another tab.
- A guest who signs in with an inquiry form open starts it again. Carrying the text over was tried and taken out: on a shared device it could show one person's message to another.
- The past-due notice does not look at a payment that is already waiting for confirmation.
- The inquiry limit is locked per supplier. Parallel inquiries from one address to different suppliers can still pass the hourly limit together.
- Times on inquiries, leads, notifications and event requests use the time zone of the device. This matters only outside the Philippines.
- A profile section that fails to save after its dialog was closed says nothing.
- The browser's Back button closes the profile dialog without asking about unsaved text.
- "Evidence removed" records in the audit log do not name the business.
- Reports offers "Suspend" for a draft business, which the API refuses.
- Four moderate advisories in build-time packages (`vite-plugin-pwa` depends on old `glob` and `minimatch`). They run only when building; the offered fix is an older major version. `npm audit --omit=dev` finds nothing.

**Before this branch goes live:** run `composer install` (one package changed) and `npm run build`. There is no new migration.
