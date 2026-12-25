# foreventsPh: Independent Fresh Audit

- **Date:** 2026-12-25
- **Code audited:** `main` at `fdc2593`
- **Method:** source reading, the project's own test suites, new probe tests, a real browser, and a throwaway MySQL 8.0.46 database, all in a separate copy of the repository. No source file, database record, setting or commit of the project was changed. This report is the only file added.
- **Status of the product:** not deployed. Payments are closed and paid plans are hidden by default.

> **Handling note.** This report lists weaknesses that are still open. The repository is public, so committing this file publishes them. Fix M-01, M-02 and S-01 to S-07 first, or keep the file out of the public repository until then.

## Contents

1. [Executive summary](#1-executive-summary)
2. [Readiness](#2-readiness)
3. [Module-by-module results](#3-module-by-module-results)
4. [Customer workflow](#4-customer-workflow)
5. [Supplier workflow](#5-supplier-workflow)
6. [Event organizer workflow](#6-event-organizer-workflow)
7. [Admin workflow](#7-admin-workflow)
8. [UX and UI audit](#8-ux-and-ui-audit)
9. [Security and privacy](#9-security-and-privacy)
10. [Fairness and abuse](#10-fairness-and-abuse)
11. [Architecture and code](#11-architecture-and-code)
12. [Performance and reliability](#12-performance-and-reliability)
13. [Missing and incomplete functionality](#13-missing-and-incomplete-functionality)
14. [Prioritized backlog](#14-prioritized-backlog)
15. [Implementation sequence](#15-implementation-sequence)
16. [Testing and verification requirements](#16-testing-and-verification-requirements)
17. [Unverified areas and limitations](#17-unverified-areas-and-limitations)
18. [Audit coverage matrix](#18-audit-coverage-matrix)
19. [Final auditor verdict](#19-final-auditor-verdict)

### How to read a finding

**Severity.** Critical: data loss, account takeover or exposure of private data. High: breaks a main workflow, or lets one party seriously harm another. Medium: a real problem with a limited effect or a workaround. Low: small or rare.

**Evidence status.**

| Word | Meaning |
|---|---|
| Browser | Seen in a real browser (Edge) |
| Probe | Shown by a test written for this audit |
| Code | The whole code path was read; nothing was run |
| Potential | The cause was read, but the effect depends on something not tested. The entry says what would confirm it |

**Type.** Defect, abuse risk, vulnerability, missing feature, design recommendation, architectural risk, or business opportunity.

**IDs.** A = whole system, S = security, M = marketplace, P = planner and customer, F = frontend and admin. Numbers have gaps where duplicates were merged (M-17 into P-02, M-25 into A-02, P-30 into A-01).

---

## 1. Executive summary

The engineering is strong. All automated tests pass, the core flows work, no way to read another account's data was found, and Free suppliers are not pushed down by paying ones. No Critical finding was made.

It is still not ready for the public, for three reasons:

1. **Several links in the main loop break in practice.** Shared supplier links stop on a blank page (S-01). Customers are never told outside the site that offers arrived (P-01). An accepted supplier who backs out blocks that service for good (P-02).
2. **Two cheap attacks work today.** Four accounts can use up a rival's monthly leads in one day (M-01). A published business can take a competitor's name and point customers to its own Messenger (M-02).
3. **The operating side does not exist yet.** There is no hosting, backup, monitoring or real mail, the legal texts are drafts, and the request-to-contact loop has never run with real data (A-07 to A-09).

Most of the code fixes are small. The operating and legal work is what decides the launch date.

| Severity | Count | Note |
|---|---|---|
| Critical | 0 | |
| High | 10 | 7 in the product (one is Potential: F-01), 3 about launch operations |
| Medium | 50 | 7 of these concern paid plans and matter only once payments open |
| Low | 69 | |
| Info | 6 | |

**Decision: CONDITIONALLY READY.** The conditions are in [section 19](#19-final-auditor-verdict).

---

## 2. Readiness

| Area | State | Why |
|---|---|---|
| Automated quality | Ready | 1,017 PHP tests, 682 frontend tests and 178 browser tests pass; build, types and style are clean |
| Discovery and portfolio | Nearly ready | Works well; shared links are broken (S-01) |
| Guest inquiry | Nearly ready | Short and usable; address-based limit is tight (P-05) |
| Event planner | Nearly ready | Broad and private; some data-loss bugs in forms (P-06, P-07, P-13) |
| Requests, leads and proposals | Not ready | No outside notice, no replacement suppliers, no undo (P-01, M-04, P-02), never proven with real data |
| Admin moderation | Usable with care | The review page does not show everything that goes public (F-02) |
| Paid plans | Not ready | One sold feature never works, other benefits are weak (M-03, M-08, M-11 to M-15) |
| Security code | Good | No cross-account access found; audit trail and admin sign-in need work |
| Operations | Not started | A-07 |
| Legal | Not ready | A-08 |

### Test results

| Check | Result |
|---|---|
| `phpunit` (8 parallel parts, SQLite) | 1,017 passed, 15,008 assertions |
| `vitest` | 682 passed |
| Playwright (run in parts, not in one piece) | 178 passed, 1 skipped |
| `npm run build` with type check, lint, Pint | Clean |
| `composer audit`, `npm audit` | No known vulnerabilities |
| Migrations and seeders on MySQL 8.0.46 | Work; 93 tables |
| Audit probes (three suites) | All ran again at the end of the audit with the same results |

One browser-test part first failed to start because three parts shared one storage folder on Windows. That came from the audit setup, not the product. It passed when run separately.

---

## 3. Module-by-module results

| Module | Works | Main problems | Result |
|---|---|---|---|
| Home, feed, search | Yes | F-12, F-13, M-22, M-23 | Good |
| Supplier profile | Yes | S-01, A-10, A-11 | Good, except shared links |
| Rankings and awards | Yes | M-06, M-07, M-26 | Fair counting is not applied everywhere |
| Guest inquiry | Yes | P-05, P-17, M-27 | Good |
| Customer account | Yes | P-28, P-29 | Good |
| Event planner | Yes | P-06, P-07, P-09 to P-14 | Strong, with data-loss bugs |
| Published event plans | Yes | P-20 | Very good |
| Event requests and matching | Partly | M-01, M-04, P-04, P-11 | Works on the ideal path only |
| Proposals and contact sharing | Partly | P-01, P-02, P-03, P-08 | Works on the ideal path only |
| Supplier onboarding and profile | Yes | F-01, M-02 | Good |
| Portfolio and albums | Yes | F-06, F-07, F-15 to F-17, M-14 | Good on fast connections |
| Promo Studio | Yes | M-08, S-14 | Good |
| Verification | Yes | F-07, F-19 | Good |
| Plans and manual payments | Closed | M-03, M-11 to M-15, M-18 | Not ready to sell |
| Featured placements | Closed | M-11, M-24, A-02 | Not ready to sell |
| Admin | Yes | F-02 to F-05, S-02 | Usable |
| Account export and deletion | Yes | S-05, S-10, P-09, P-28 | Works; leaves some personal data |

---

## 4. Customer workflow

Step counts come from reading the code. They are taps on the shortest path, not a user test.

### Scenario 1. Customer looking for a wedding photographer
- **Objective:** find a photographer and make contact.
- **Expected:** search, look at work, check price and trust, send a message.
- **Actual:** Home, "Photography", open a photo or profile, "Message supplier", type a name, consent, Messenger opens, tap Send. About 7 taps, no account needed.
- **Friction:** wedding is a filter, not a visible choice. Supplier cards show no starting price (A-11). On a phone the first profile screen shows details and buttons before any photo (A-10).
- **Missing:** customer reviews, planned for Phase 5 (BR-260).
- **Errors:** a shared profile link stops on a blank page (S-01). The sixth inquiry in an hour from one address is refused (P-05).
- **Improve:** S-01, P-05, A-11.

### Scenario 2. Customer planning an entire wedding
- **Objective:** go from nothing to a full plan with suppliers.
- **Expected:** one plan holds tasks, budget, suppliers and offers.
- **Actual:** "New plan", a name, "Create plan now" gives 19 tasks, 5 dates and budget lines. This start is excellent. Asking for offers takes about 9 taps for up to 5 services.
- **Friction:** a wedding has 11 services, so it needs three requests (P-11). "Plan an event" opens the request form, not the planner (P-15).
- **Missing:** outside notices (P-01), messages on a proposal (P-08), accepted offers flowing into the plan (P-12).
- **Errors:** saving settings can erase the town (P-06) or undo a partner's change (P-07). Escape loses typed text (P-13).
- **Improve:** P-01, P-06, P-07, P-11, P-13.

### Scenario 3. Customer comparing suppliers
- **Objective:** choose between three suppliers.
- **Expected:** select three anywhere and see them side by side.
- **Actual:** needs an account and a plan. Add each supplier to the plan, tick "Compare", open the table. About 17 taps.
- **Friction:** not possible from Saved suppliers or search (P-16).
- **Missing:** packages, inclusions, capacity and quoted amounts in the table.
- **Errors:** none found. The separate comparison of proposals inside one request is good.
- **Improve:** P-16.

### Scenario 4. Customer copying a wedding plan
- **Objective:** start from someone else's published plan.
- **Expected:** copy it in one step without receiving private data.
- **Actual:** "Use this plan", "Make my copy". Two taps when signed in. The dialog says what is copied. No private value planted in a test plan reached the public copy.
- **Friction:** a copy for an event in 10 days puts all 19 tasks on one day (P-20). Copied suppliers arrive as "Suggested", which closes those services in the suggestions (P-21).
- **Missing:** nothing important.
- **Errors:** none.
- **Improve:** P-20, P-21. This is the best workflow in the product.

---

## 5. Supplier workflow

### Scenario 6. Supplier trying to attract a first customer
- **Objective:** get a first real inquiry.
- **Expected:** publish quickly, be visible, share the profile, answer.
- **Actual:** Google sign-in, profile, photos, admin review, public. Free includes inquiries, matched leads, rankings and verification.
- **Friction:** among equal suppliers, the one who edited last goes first (M-22), so a new supplier can sink without knowing why.
- **Missing:** no rotation that gives every equal supplier a turn at the top of search results.
- **Errors:** the shared link breaks for every visitor (S-01). Sign-in may be blocked inside the Facebook app (F-01). An honest "no" counts like silence (M-10).
- **Improve:** S-01, F-01, M-10, M-22.

### Scenario 7. Supplier uploading multiple projects
- **Objective:** publish several albums of real work.
- **Expected:** select many photos, leave the page alone, arrange the result.
- **Actual:** photos go one by one, and a failed photo stays in the list for a retry. Broken files, metadata and rotation are handled well.
- **Friction:** 10 uploads a minute, then the batch stops (F-17). Moving photo 40 to the front takes 39 taps (F-15).
- **Missing:** percentage and cancel per photo.
- **Errors:** a request stops after 60 seconds although 50 MB is allowed (F-06). Leaving the page drops waiting photos without a question (F-07).
- **Improve:** F-06, F-07, F-15, F-17.

### Scenario 8. Supplier deciding whether to subscribe
- **Objective:** judge if Pro (₱199) or Premium (₱399 a month) is worth it.
- **Expected:** clear benefits that work and lead to more business.
- **Actual:** the plan page is clear, but more photos is the only benefit that clearly works.
- **Friction:** the service-area limit means little, because one province covers all its towns (M-15).
- **Missing:** a published price for featured places, and proof of value such as inquiries gained.
- **Errors:** "inquiries per package" never fills (M-03). Upgrading loses paid time (M-13).
- **Improve:** launch with Free only. See [section 10](#is-the-subscription-fair-and-worth-paying-for).

### Scenario 9. Supplier collaborating with another owner
- **Objective:** credit another business on a shared project.
- **Expected:** invite, check, accept, appear on both profiles.
- **Actual:** album credits work, with invitation, acceptance and leaving. The invited supplier gets a notice.
- **Friction:** the invited supplier cannot open the album before accepting (F-31).
- **Missing:** sharing one business between two people. The Team page was removed by owner decision, but its routes and texts remain (F-32).
- **Errors:** none in the credit flow.
- **Improve:** F-31, F-32.

---

## 6. Event organizer workflow

### Scenario 5. Organizer recruiting suppliers for a client
- **Objective:** find suppliers for a client's event and keep the client involved.
- **Expected:** make a plan, invite the client, approach chosen suppliers, compare offers together, hand over.
- **Actual:** the organizer creates the plan and invites the client by link, or is invited with "Can manage". Tasks, budget, payments, guests, documents and the event-day program work, and access rules hold.
- **Friction:** suppliers are chosen by matching rules. The organizer cannot send a request to a named supplier (P-08).
- **Missing:** the client cannot see the proposals, even as plan owner. The page says so and it follows from the consent rule (BR-363). Plans cannot be handed over (P-09).
- **Errors:** the same as scenario 2, and more likely here because several people edit one plan (P-07).
- **Improve:** P-07, P-08, P-09. A client-visible proposal view needs new consent wording and legal review first.

**Result:** useful for planning, only partly useful for recruiting.

---

## 7. Admin workflow

### Scenario 10. Admin handling a suspicious supplier
- **Objective:** check a report, stop the business, stop the person, keep a record.
- **Expected:** all from the report.
- **Actual:** the business can be suspended in one screen. The action is recorded.
- **Friction:** the owner's name is not shown, so the admin must guess it in Users (F-04). Finding a business needs its status first (F-03). Reports cannot be filtered by business (F-24).
- **Missing:** a warning when a published business changes its name or Page (M-02).
- **Errors:** the suspended business can still read customers' names, emails and mobile numbers (S-06).
- **Improve:** S-06, M-02, F-03, F-04.

| Admin job | Possible? | Finding |
|---|---|---|
| Approve a business with full knowledge | No: cover, logo, video, areas and descriptions are not shown | F-02 |
| Approve verification | Yes, by downloading evidence | F-19 |
| Suspend a business | Yes, one screen | |
| Suspend the person behind it | Only by searching the name | F-04 |
| Learn that a request found no supplier | Only by opening the list | P-04 |
| Confirm, reject or refund a payment | Yes | M-19, M-20, M-35 |
| See total income | No | M-18 |
| Explain why a plan ended | No list | F-22 |
| Add or demote an admin | Command line only | F-05 |

---

## 8. UX and UI audit

### What the browser showed
About 50 pages for guest, customer, supplier and admin were opened at 1440 and 360 px, and 58 pages at 768 px.

- One main heading on every page, no script errors.
- No sideways scrolling, except Admin > Payments at 768 px (A-06).
- No WCAG A or AA violation from the automated checker (axe) at 1440 and 360 px. Automated checks find only part of all problems; F-08, F-09 and F-11 were found by reading.
- Consistent white canvas, teal accent and clear type. Empty states explain what to do next.

### Compared with other products
Principles only. No name, asset, text or code should be copied. The product descriptions come from public pages found by search, not from use of the products.

| Product type | Adopt | Improve on it | Avoid |
|---|---|---|---|
| Behance (portfolio) | Work first on the profile. Paid visibility kept separate and labeled: its help pages say Pro adds visibility only through boosted projects | Show price range, town and event type beside the work, which a portfolio site does not need | A phone profile that opens with details instead of work (A-10) |
| Wedding platforms (The Knot, WeddingWire) | Starting prices on storefronts; filters by town, category and price; one place to compare | Requests that share event details but not contact details. foreventsPh already does this better | Awards or badges without a published rule |
| Philippine directories (eKasal, Eventory, Bride and Breakfast) | Human check of every business | Depth in one area: real Negros suppliers, towns and prices | Competing on national size |
| Service marketplaces (Thumbtack) | A clear rule for bad or cancelled leads | Do not count cancelled leads at all (M-01) | Charging for leads that were never real, a frequent complaint in its community forum |
| SaaS tools | Autosave or a leave warning; undo; notice by email | | Data lost by one tap outside a dialog (P-13) |

### High

#### F-01 Google sign-in may be blocked inside Facebook and Messenger
- **Category:** Defect. **Severity:** High. **Status:** Potential.
- **Location:** `resources/js/components/auth/google-sign-in-button.tsx:39-62`
- **Evidence:** Google is the only sign-in for customers and suppliers. Google announced that it blocks sign-in inside embedded browsers. Nothing in the code detects one.
- **Problem:** a person who opens a link inside Messenger may see no button, or a Google error the site does not explain.
- **Impact:** Facebook and Messenger are the main traffic path, so sign-up could fail for many people.
- **Recommendation:** detect the in-app browser and show "Open this page in Chrome or Safari to sign in" with a Copy link button.
- **Verification:** open `/supplier/register` from a Messenger chat on a real Android phone and a real iPhone.

### Medium

#### F-06 Uploads stop after 60 seconds although 50 MB is allowed
- **Category:** Defect. **Severity:** Medium. **Status:** Code; the duplicate photo is Potential.
- **Location:** `resources/js/lib/supplier/portfolio-api.ts:58`, `resources/js/lib/supplier/api.ts:364`
- **Evidence:** the time limit is 60,000 ms. At 1 Mbps that carries about 7.5 MB. Verification uploads already use 300,000 ms.
- **Problem:** a large photo on slow data can never finish, and the message blames the connection.
- **Impact:** suppliers on mobile data cannot build a portfolio. A retry after a late success may store the photo twice.
- **Recommendation:** use 300,000 ms for photos, logo and cover. Later, shrink photos in the browser first.
- **Verification:** upload a 20 MB photo at 1 Mbps.

#### F-07 No warning when leaving during an upload or with unsent text
- **Category:** Defect. **Severity:** Medium. **Status:** Code.
- **Location:** `resources/js/pages/supplier/portfolio.tsx:130-168`, `resources/js/pages/supplier/verification.tsx:55-56`, `resources/js/components/inquiry-thread.tsx:19-36`, `resources/js/pages/admin/messages.tsx:33-34`
- **Evidence:** `useLeaveWarning` exists and is used elsewhere, but not in these files.
- **Problem:** closing the page drops the photos still waiting. Hiding a message thread clears the draft.
- **Impact:** lost work without a message.
- **Recommendation:** use the existing hook in these places. Hide the thread without unmounting it.
- **Verification:** start five uploads and press Back; a question appears.

#### F-08 Every supplier tab has the same browser title
- **Category:** Defect (WCAG 2.4.2). **Severity:** Medium. **Status:** Code.
- **Location:** `resources/js/pages/supplier/profile.tsx:97`, `resources/js/hooks/use-page-title.ts`
- **Evidence:** the parent page writes its title after the tab does.
- **Problem:** Inquiries, Leads and Plan all read "<Business> · foreventsPh".
- **Impact:** history, browser tabs and screen readers cannot tell them apart. Home, supplier view and empty search also share one title.
- **Recommendation:** let the parent set "<Tab> · <Business>".
- **Verification:** a browser test on the title of two tabs.

#### F-09 Field borders are almost invisible
- **Category:** Defect (WCAG 1.4.11). **Severity:** Medium. **Status:** Code, contrast computed.
- **Location:** `resources/css/app.css:106`
- **Evidence:** `#d6d6d6` on white is 1.45:1. The project's own guideline asks for 3:1.
- **Problem:** fields have no fill, so the border is the only sign of where to type.
- **Impact:** hard to use with low vision or in sunlight.
- **Recommendation:** change the one token to about `#8c8c8c`.
- **Verification:** compute the ratio again and look at forms, filters and outline buttons.

#### F-10 No error boundary and no handling of page files that fail to load
- **Category:** Defect. **Severity:** Medium. **Status:** Code (absence); the exact screen is Potential.
- **Location:** `resources/js/app.tsx`
- **Evidence:** no error boundary and no `vite:preloadError` listener exist.
- **Problem:** one render error empties the page. After a new release, an open tab may ask for files that are gone.
- **Impact:** a blank page or a dead link, with no message.
- **Recommendation:** one error boundary with "Reload", and one automatic reload on a failed page file.
- **Verification:** throw an error in a test page; delete one page file from a build copy and click its link.

#### F-11 Moving between pages is silent for screen readers
- **Category:** Defect (accessibility). **Severity:** Medium. **Status:** Code (absence); needs a screen reader test.
- **Location:** `resources/js/app.tsx`, `resources/js/layouts/`
- **Evidence:** no live region and no focus change after navigation.
- **Problem:** nothing is announced, and focus stays on a removed link.
- **Impact:** blind users do not know that the page changed.
- **Recommendation:** after navigation, move focus to the main heading.
- **Verification:** follow a header link with NVDA.

#### F-14 The supplier workspace loads all nine tabs at once
- **Category:** Defect (speed). **Severity:** Medium. **Status:** Code and build output.
- **Location:** `resources/js/pages/supplier/profile.tsx:35-43`
- **Evidence:** about 347 KB of compressed script before the workspace starts, against about 271 KB for Home.
- **Problem:** every tab is part of the first load.
- **Impact:** a slow start on mid-range phones for the people who use the site most.
- **Recommendation:** load tabs when opened. Do F-10 first.
- **Verification:** compare the build output.

#### F-15 Reordering photos takes one request per step
- **Category:** Design recommendation. **Severity:** Medium. **Status:** Code.
- **Location:** `resources/js/pages/supplier/portfolio.tsx:179-186`
- **Evidence:** each arrow press swaps two photos and waits for the server.
- **Problem:** photo 40 needs 39 presses to become first.
- **Impact:** large portfolios stay badly ordered.
- **Recommendation:** add "Move to first". The API already accepts a full order. Keep the arrows for keyboard use.
- **Verification:** move the last photo to first with one press.

#### P-15 "Plan an event" does not open the event planner
- **Category:** Design recommendation (the name is recorded in ADR-0008). **Severity:** Medium. **Status:** Code and Browser.
- **Location:** `resources/js/layouts/public-layout.tsx:22-36`, `resources/js/pages/account-event-request-new.tsx`
- **Evidence:** the Home bar shows "Plan an event" (a request form) next to "Event planner".
- **Problem:** the most natural words lead to a form that sends details to suppliers.
- **Impact:** first-time customers take the wrong path.
- **Recommendation:** rename it "Get offers from suppliers".
- **Verification:** ask five new people where they would click to make a checklist.

#### P-16 Comparison only inside a plan and mostly by starting price
- **Category:** Design recommendation. **Severity:** Medium. **Status:** Code.
- **Location:** `resources/js/components/planner/suppliers-tab.tsx:18, 40-52`
- **Evidence:** no compare action in search, profile or Saved. The table has no packages, capacity or quoted amounts.
- **Problem:** the comparison the site promises needs an account and a plan.
- **Impact:** customers compare in browser tabs instead.
- **Recommendation:** add "Compare" to Saved suppliers with the same table, plus package names and prices.
- **Verification:** compare two saved suppliers without a plan.

---

## 9. Security and privacy

**No Critical security finding and no cross-account access.** Signed-in routes, foreign record ids, plan roles, uploads, cross-site scripting and SQL were tested or read and hold. S-01 is a security header that breaks a feature, not a weakness.

### High

#### S-01 Every shared supplier and ranking link stops on a blank page
- **Category:** Defect. **Severity:** High. **Status:** Browser.
- **Location:** `app/Http/Middleware/SecurityHeaders.php:41`, `app/Http/Controllers/SharePreviewController.php:63`, `app/Http/Controllers/RankingController.php:79`
- **Evidence:** `/share/suppliers/{slug}` stayed on an unstyled white page with one text link. The console says the content security policy blocked the inline script. The existing test only checks that the script text is present.
- **Problem:** the page forwards people with an inline script that the site's own policy forbids.
- **Impact:** everyone who opens a link made with the Share buttons. Sharing is the main free growth channel.
- **Recommendation:** use an escaped `<meta http-equiv="refresh">` or a script file. Check that Facebook still reads the preview from this page.
- **Verification:** a browser test opens the share address and ends on the profile.

### Medium

#### S-02 Admin sign-ins and failures are not recorded
- **Category:** Vulnerability (missing audit trail). **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Providers/FortifyServiceProvider.php:33-42`
- **Evidence:** after 10 wrong passwords, a lockout and one sign-in, the audit log was empty. `docs/SECURITY_GUIDELINES.md:132` says these are logged.
- **Problem:** an attack on an admin account leaves no record.
- **Impact:** a stolen admin session cannot be traced.
- **Recommendation:** record sign-in, failure and lockout for admin accounts.
- **Verification:** repeat the probe and expect the rows.

#### S-03 Admins sign in with a password only
- **Category:** Vulnerability; recorded owner decision. **Severity:** Medium. **Status:** Code.
- **Location:** `app/Providers/FortifyServiceProvider.php:75-98`
- **Evidence:** no second step. The leaked-password check is off (KI-009).
- **Problem:** one stolen password or mailbox gives full admin access.
- **Impact:** customer contacts, evidence files and all moderation.
- **Recommendation:** ask the owner to reconsider a second step for super admins. If not, protect the admin mailbox with one, switch the leaked-password check on and fix S-02.
- **Verification:** sign-in without the second step is refused, or the three substitutes are in place.

#### S-04 Anyone who knows an admin's email can lock that admin out
- **Category:** Vulnerability; known trade-off. **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Providers/AppServiceProvider.php:84`
- **Evidence:** 10 wrong passwords from 3 addresses, then the right one from a fourth: refused. It worked after 16 minutes.
- **Problem:** the account limit also blocks the real person.
- **Impact:** a few requests every 15 minutes keep the only admin out.
- **Recommendation:** use an admin email that is not public and keep a second super admin. Later, exempt devices that signed in before.
- **Verification:** a known device can sign in during a lockout.

#### S-05 Names and emails remain in the audit log after erasure
- **Category:** Vulnerability (privacy). **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/Suppliers/SupplierTeamService.php:158, 178, 193, 220`, `app/Console/Commands/PurgeDeletedAccounts.php:24`
- **Evidence:** after the purge, audit rows still held the person's name and email, and the invite row still held the email.
- **Problem:** the purge says only an anonymous id remains. The log is meant never to be edited, so this is hard to repair later.
- **Impact:** an erasure request is not fully met for people invited to a supplier team.
- **Recommendation:** store ids only, and delete the person's invites in the purge. Do this before real data exists.
- **Verification:** the probe finds no rows.

#### S-06 A suspended business can still read customers' contact details
- **Category:** Vulnerability (privacy). **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Http/Controllers/Api/Supplier/InquiryController.php:31, 64, 160`, `app/Http/Controllers/Api/Supplier/LeadController.php:26, 53`
- **Evidence:** with the status suspended, the inbox returned name, email and mobile.
- **Problem:** suspension blocks editing, not reading. No recorded decision covers this.
- **Impact:** a business suspended for fraud keeps access to everyone who wrote to it.
- **Recommendation:** hide contact fields while suspended (owner decision).
- **Verification:** the same request returns empty contact fields.

#### S-07 Visitor limits depend on one proxy setting
- **Category:** Architectural risk. **Severity:** Medium. **Status:** Potential.
- **Location:** `app/Providers/AppServiceProvider.php:57-59`, `.env.example` (`TRUSTED_PROXIES`)
- **Evidence:** a forged address header was ignored with the empty setting, which is right. The template also offers `*`.
- **Problem:** with `*`, visitors can choose their own address. Left empty behind a proxy, all guests share one address.
- **Impact:** either no limits, or five inquiries an hour for the whole site.
- **Recommendation:** remove `*` from the template and list the proxy's addresses.
- **Verification:** on staging, send a forged header directly and through the proxy.

### Low and information

| ID | Category, status | Location | Evidence and problem | Impact | Recommendation | Verification |
|---|---|---|---|---|---|---|
| S-08 | Vulnerability, Probe | `app/Models/AuditLog.php:24-25` | Audit rows can be changed by a query. The script that prevents it exists but is not applied | Trail can be altered by a code fault | Apply `database/production/app-user-grants.sql` at launch | Step 4 of that file |
| S-09 | Vulnerability, Probe | `SupplierInquiryController.php:150` | The answer returns `spam_flagged: true` to the sender | Spammers can tune their text | Remove the field | Key is absent |
| S-10 | Vulnerability, Code | `PurgeOldPersonalData.php` | Guest reporter emails, unused invites and audit rows have no end date | Data kept too long | Add periods | Extend the retention test |
| S-11 | Vulnerability, Code | `Admin/UserController.php:33`, `PaymentController.php:21` | Lists of personal data are not logged, only single records | Copying the user list leaves no trace | One audit row per search | A list call adds a row |
| S-12 | Defect, Probe | `AccountController.php:238-255` | A plan stays open to members for 30 days after its owner asks for deletion | Unclear to both sides | Tell members (with P-09) | Notice exists |
| S-13 | Vulnerability, Probe | `Resources/Billing/PaymentResource.php:30` | An editor sees the owner's payment reference | Small leak | Return it to the owner only | Null for an editor |
| S-14 | Architectural risk, Potential | `PromoStudioService.php:203`, `ProcessPortfolioImage.php:50` | One web render may use 512 MB, one photo job 1 GB | A small server can run out of memory | Limit workers to the memory available | Load test on the host |
| S-15 | Vulnerability, Code | `Admin/SupplierMessageController.php:42` | Any admin can email all suppliers, with no special limit | A stolen session can send phishing | A few sends an hour | Next send gives 429 |
| S-16 | Vulnerability, Code | `SupplierInquiryController.php:109-135` | A guest can use another person's contact details | False inquiries | Label "contact not confirmed" | Label is visible |
| S-17 | Vulnerability, Potential | `FortifyServiceProvider.php:79` | No useful time difference was measured here; a slower server could show one | Admin emails could be guessed | Raise the fixed delay, queue the reset mail | Measure on the host |
| S-18 | Info | `config/filesystems.php:36` | An unused private-file route is registered; it refused both requests | None found | Set `serve` to false | Route is gone |
| S-19 | Info | `.env.example` | Debug on, insecure cookie and empty hash key are the template values | Easy to copy to production | A deploy check that refuses them | Deploy fails with them |
| S-20 | Info | `VisitorCounter.php:25` | The application key is also used for visitor hashes | Changing the key resets counts | Use the separate key | Code review |
| S-21 | Info | `GoogleIdToken.php:30-46` | No one-time value in Google sign-in | A stolen token works until it expires | Add one later | Replay is refused |
| S-22 | Info | Git history | Two early public commits show a personal email as author | Small privacy matter | Owner may accept it | None |

---

## 10. Fairness and abuse

**No plan value enters the default search order, lead matching or planner suggestions.** Featured results are separate and labeled. In the photo feed, suppliers take turns. The one leak is M-06.

### High

#### M-01 Cancelled fake requests use up a rival's leads and ruin its response rate
- **Category:** Abuse risk. **Severity:** High. **Status:** Probe, confirmed by code.
- **Location:** `app/Services/EventRequests/LeadMatchingService.php:302-309`, `app/Services/Analytics/ResponseRate.php:76-86`, `app/Services/EventRequests/EventRequestService.php:79-82, 121-127`
- **Evidence:** 4 accounts each sent and cancelled 5 requests. The rival held 20 leads, the monthly limit. The next real request reached nobody. The rival's response rate became 0. An admin could no longer mark the requests as spam (409).
- **Problem:** cancelled leads still count, the supplier cannot answer them, and nobody can repair it.
- **Impact:** one person can shut the verified suppliers of a small category out for a month. Honest cancellations do the same harm in small amounts.
- **Recommendation:** ignore leads cancelled before the supplier answered, in both counts. Allow admins to mark a cancelled request as spam.
- **Verification:** after 20 cancelled requests, the real one still arrives and the rate stays empty.

#### M-02 A published business can take a competitor's name and Page without review
- **Category:** Abuse risk. **Severity:** High. **Status:** Probe, confirmed by code.
- **Location:** `app/Services/Suppliers/SupplierVerificationService.php:142-146`, `app/Services/Suppliers/SupplierProfileService.php:100-148`
- **Evidence:** an unverified published business took an existing name and set its own Page. It stayed public, nobody was notified, and an inquiry led to the impostor's Messenger.
- **Problem:** a new check after a rename happens only for verified businesses.
- **Impact:** customers may pay a deposit to the wrong person.
- **Recommendation:** send such changes to the admin queue with old and new values, and show a "same or similar name" hint.
- **Verification:** the same rename creates a review item.

#### M-03 The paid table "inquiries per package" never works
- **Category:** Defect. **Severity:** High before payments open, Low until then. **Status:** Probe, confirmed by code.
- **Location:** `app/Http/Controllers/Api/Public/SupplierInquiryController.php:109-132`, `app/Http/Controllers/Api/Supplier/StatsController.php:192-203`, `resources/js/lib/supplier/billing.ts:136`
- **Evidence:** 3 inquiries that chose a package were counted as "No package chosen". No code writes `supplier_package_id`.
- **Problem:** the package is never saved with the inquiry.
- **Impact:** paying suppliers get false information.
- **Recommendation:** save the package id when the chosen interest is one of the supplier's packages.
- **Verification:** the table shows the package with 3.

### Medium: matching and ranking

#### M-04 When the first suppliers decline, nobody else is asked
- **Category:** Defect. **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/EventRequests/LeadMatchingService.php:94, 138`
- **Evidence:** 5 suppliers declined while 2 more were available. "Run matching again" returned 200 and sent nothing.
- **Problem:** declined leads keep their places.
- **Impact:** a customer with a real event is stuck while willing suppliers hear nothing.
- **Recommendation:** do not count declined leads when an admin runs matching again. Automatic replacement can follow.
- **Verification:** the two free suppliers receive the request.

#### M-06 Paid featured traffic raises "Most viewed"
- **Category:** Defect against BR-251. **Severity:** Medium. **Status:** Code.
- **Location:** `app/Http/Controllers/Api/Public/SupplierActivityController.php:25-65`, `resources/js/components/public/discovery.tsx:116-152`
- **Evidence:** views from featured cards are counted like all others.
- **Problem:** a paid place improves an organic ranking.
- **Impact:** weakens the promise that rank is not for sale.
- **Recommendation:** tag featured links and leave those views out of rankings.
- **Verification:** a tagged view does not change the 30-day count.

#### M-07 "Best of the month" skips the fair-count rules
- **Category:** Abuse risk. **Severity:** Medium. **Status:** Probe, confirmed by code.
- **Location:** `app/Services/Rankings/MonthlyRankingService.php:84-109`
- **Evidence:** 3 accounts made the same day put a photo first. The supplier rankings counted them as 0. The business was even excluded from rankings.
- **Problem:** the other rankings filter weak votes; this one does not.
- **Impact:** a few new accounts can win the most visible award.
- **Recommendation:** use the same counting query and skip excluded suppliers.
- **Verification:** the same setup gives an empty list.

#### M-09 Closing inquiries as "spam" improves the response rate
- **Category:** Abuse risk (known, O-03). **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/Analytics/ResponseRate.php:67`
- **Evidence:** 5 unanswered inquiries gave 0. After closing them as spam the rate was empty, which ranks as neutral.
- **Problem:** hiding inquiries ranks better than leaving them open.
- **Impact:** the figure customers see is unreliable.
- **Recommendation:** ignore an inquiry only when the filter or an admin agrees that it is spam.
- **Verification:** the rate stays 0.

#### M-10 An honest "no" counts like silence
- **Category:** Business rule problem (BR-275). **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/Analytics/ResponseRate.php:76-86`
- **Evidence:** 5 quick declines gave a rate of 0.
- **Problem:** a fully booked supplier ranks below one with no history.
- **Impact:** rewards empty proposals over honest answers.
- **Recommendation:** count a decline as an answer.
- **Verification:** 5 declines give 100%.

#### M-16 A supplier can collect rivals' prices with fake requests
- **Category:** Abuse risk. **Severity:** Medium. **Status:** Probe for delivery, Code for the prices.
- **Location:** `app/Services/EventRequests/LeadMatchingService.php:220-223`
- **Evidence:** a business owner's own request reached both rivals.
- **Problem:** only the sender's own businesses are left out.
- **Impact:** up to 5 priced offers per service, and used-up lead limits.
- **Recommendation:** flag such requests for admins. Do not block them; suppliers also hold events.
- **Verification:** the flag appears in the admin list.

### Medium: plans and payments
These have no victims while payments are closed. Fix them before payments open.

#### M-08 One view unlocks all premium promo templates
- **Category:** Business rule problem. **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/Promo/PromoStudioService.php:48-71`
- **Evidence:** with 5 suppliers in a list, one guest view gave a Free business all templates.
- **Problem:** lists of ten open at 5 suppliers, so nearly everyone is "ranked".
- **Impact:** at launch almost everybody gets what Pro sells.
- **Recommendation:** unlock for the top 3 of lists with at least 20 suppliers (owner decision).
- **Verification:** the same setup stays locked.

#### M-11 A paid category place can be sold and never shown
- **Category:** Defect. **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/Billing/FeaturedPlacementService.php:44-52, 114-148`
- **Evidence:** with 3 general places active, a category place was accepted but not shown. The admin list said "showing".
- **Problem:** the limit is checked per scope, but all scopes compete for three slots.
- **Impact:** a supplier pays for nothing.
- **Recommendation:** show category places before general ones, and compute "showing" the same way.
- **Verification:** the paid business appears in its category.

#### M-12 A renewal paid on time is lost if the admin is slow
- **Category:** Defect. **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/Billing/SubscriptionService.php:405-459`
- **Evidence:** a payment sent in the grace period was still waiting when the plan fell back to Free.
- **Problem:** expiry ignores waiting payments.
- **Impact:** photos and areas disappear for a customer who paid.
- **Recommendation:** do not expire while a payment sent in time is waiting. Show the oldest waiting payment on the overview.
- **Verification:** the plan stays until the admin decides.

#### M-13 Upgrading loses time already paid for
- **Category:** Business rule problem; recorded decision, BR-233 open. **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/Billing/SubscriptionService.php:156-181`
- **Evidence:** annual Pro, then monthly Premium after 30 days: about 11 paid months were lost. The page does warn.
- **Problem:** the best customers are punished.
- **Impact:** refund requests and distrust.
- **Recommendation:** turn unused value into extra days. Until then, send annual upgrades to an admin.
- **Verification:** the new end date includes the credit.

#### M-14 After a downgrade the supplier cannot choose the visible photos
- **Category:** Defect. **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/Suppliers/PortfolioService.php:152-156, 192-262`
- **Evidence:** 12 of 15 photos stayed visible. After deleting one, 11 were visible and 3 stayed hidden.
- **Problem:** free places are not refilled, and hidden photos cannot be chosen.
- **Impact:** less than the Free plan promises.
- **Recommendation:** apply the limit again after delete, hide and reorder.
- **Verification:** 12 photos are visible after the delete.

#### M-15 The service-area limit has almost no effect
- **Category:** Business rule problem. **Severity:** Medium. **Status:** Code.
- **Location:** `app/Services/Suppliers/SupplierProfileService.php:48, 214-246`
- **Evidence:** a province uses one place and covers all its towns. Two places cover all of Negros.
- **Problem:** "3 / 10 / Unlimited" is sold as a benefit.
- **Impact:** some buyers pay for nothing.
- **Recommendation:** remove the row from the plan table. Keep province coverage; it helps customers.
- **Verification:** the plan table lists only benefits that work.

#### M-18 Billing cannot answer "how much did we earn?"
- **Category:** Missing feature. **Severity:** Medium. **Status:** Probe and Code.
- **Location:** `app/Http/Controllers/Api/Admin/FeaturedPlacementController.php:113-133`, `app/Http/Controllers/Api/Admin/KpiController.php`
- **Evidence:** featured places store no amount. No total by month or plan exists.
- **Problem:** part of the income leaves no record.
- **Impact:** no basis for tax or business decisions.
- **Recommendation:** store the amount and show one monthly total.
- **Verification:** the total equals confirmed payments minus refunds.

### Low

| ID | Category, status | Location | Evidence and problem | Impact | Recommendation | Verification |
|---|---|---|---|---|---|---|
| M-05 | Defect, Probe | `Admin/UserController.php:81-108` | Suspending the only owner leaves the business public and in matching. The dialog says so | Leads nobody can answer | Leave such businesses out of matching | No lead is sent |
| M-19 | Defect, Probe | `Admin/PaymentController.php:52-76` | One payment reference was confirmed three times. BR-232 says the database forbids it | Double credit | Correct the rule; require a note | Note is required |
| M-20 | Defect, Probe | `SubscriptionService.php:231-272` | A full refund leaves the plan active and sends no notice | Confusion | Ask "End the plan now?" | Notice exists |
| M-21 | Business rule, Probe | `SubscriptionService.php:156-180` | Letting a plan lapse gives 7 free days each time | Small loss | Accept or note it | None |
| M-22 | Defect, Probe | `SupplierDiscoveryController.php:157` | One small edit moves a supplier ahead of equals | Rewards busywork | Daily rotation among equals | An edit changes nothing |
| M-23 | Abuse risk, Probe | `SupplierDiscoveryController.php:146` | A name that starts with the search word goes first | Keyword names win | Skip this step for category words | Normal order |
| M-24 | Defect, Probe | `FeaturedPlacementService.php:44-52` | Three places in a row block a fourth that would fit | Lost sales | Count the highest number at one time | Fourth is accepted |
| M-26 | Abuse risk, Code | `VisitorCounter.php:19-26` | One guest view per address per day counts, also the owner's own | Inflated views | Watch for jumps in views | Jump is flagged |
| M-27 | Defect, Code | `Supplier/InquiryController.php:179` | Inquiries caught by the filter are shown to nobody | A real customer waits in vain | A "Filtered" tab | Item is visible |
| M-28 | Business rule, Code | `SubscriptionService.php:81` | A draft or rejected business can pay | Pays while invisible | Allow published only | Checkout is refused |
| M-29 | Defect, Code | `SupplierVerificationService.php:142-176` | Renaming a verified business also stops leads; the notice does not say so | Surprise | One sentence | Read the notice |
| M-30 | Defect, Code | `SubscriptionService.php:350-400` | A plan changed by an admin loses its grace period | Early end | Keep the paid type | Grace remains |
| M-31 | Defect, Code | `SupplierVerificationService.php:382` | A report cannot suspend a draft or rejected business | Extra steps | Allow it | Suspend works |
| M-32 | Defect, Code | `ContactMask.php:17-26` | "name (at) gmail" and spelled numbers pass | Customer's own notes only | Add patterns | Unit test |
| M-33 | Business rule, Code | `SupplierRecognition.php:32` | The Elite level needs 24 works; Free allows 12 + 10 | Nearly needs a paid plan | Lower the number | Free can reach it |
| M-34 | Abuse risk, Potential | Known, O-08 | Two Google accounts pass the one-place-per-owner rule | Double chances | Keep the admin hints | Manual check |
| M-35 | Abuse risk, Code | `SubscriptionService.php:141-211` | An admin can confirm a payment for their own business | Conflict of interest | Refuse it | 403 |
| M-36 | Business rule, Code | `PortfolioFeedController.php:178-194` | More photos give more places deep in the feed; first places are equal | Small | Accept | None |

### Is the subscription fair and worth paying for?

**Fair: yes.** Free includes inquiries, leads, messages, verification, rankings and photos.

**Worth paying for: not yet.**

| Benefit sold | Value today |
|---|---|
| 30 or 60 photos instead of 12 | Works; the only clear reason to pay |
| More service areas | Almost none (M-15) |
| Premium promo templates | Free to nearly everyone at launch (M-08) |
| Inquiries per package | Does not work (M-03) |
| Longer statistics and export | Works, but there is little to see at low traffic |
| Right to be featured | No published price; may not show (M-11) |

**Business opportunity (opinion):** open with Free only. When suppliers have received real inquiries, sell time savings and labeled visibility. For example, include one labeled featured week a month in Premium. Ask ten Kabankalan suppliers before setting the price.

---

## 11. Architecture and code

One Laravel application with React pages through Inertia suits this team and market. Nothing found supports microservices or a second backend.

**Strong points**
- Business rules sit in services, access rules in policies, prices and limits in the database.
- Row locks and repeat keys protect critical writes, and they held under parallel tests.
- Tests are about as large as the application code, with one browser journey per main workflow.
- Decisions are written down in ADRs, and most limits are named honestly.

**Risks**
- **Size against proof.** About 33,000 lines of PHP, 29,000 of frontend code and 93 tables exist before the first real customer request. Rule 10 of the project says to prove each loop first. New features should stop until A-09 is done.
- **Unused parts.** Seven team routes and some others have no caller (F-32, F-33). The frozen tables are documented.
- **Documents.** Some claims no longer match the code; see [section 13](#documents-that-do-not-match-the-code).
- **Icon package.** 56 files import `dafyn` 0.4.0, a young package. It is pinned, MIT-licensed, has no install script, and no network call was found in its React files. Keep it pinned and read changes before an update (Info, A-12).

| ID | Category, severity, status | Location | Evidence and problem | Impact | Recommendation | Verification |
|---|---|---|---|---|---|---|
| A-02 | Defect, Low, Probe | `FeaturedPlacementService.php:30-73` | 7 bookings at the same moment on MySQL: 3 saved, which is right, but one failed with a deadlock that is not retried | An admin may see a server error | Give the transaction 3 attempts | Repeat the parallel test |
| A-03 | Defect, Low, Code | `PublicSupplierResource.php:97`, `PackageController.php:71` | A package update may store empty inclusions as null. The public page needs a list and fails to load | Only the owner's own page, and only by a direct API call; the site's form always sends a list | `?? []`, as the private resource already does | Update with null, open the page |
| A-12 | Info | `package.json:22` | See "Icon package" above | None today | Keep the version pinned | None |

---

## 12. Performance and reliability

### Measurements
Test data: 1,012 suppliers, 30,015 photos and 60,015 appreciations on MySQL 8. PHP's built-in server on one computer, so use the numbers for comparison, not as a promise.

| Request, one at a time | Typical | Slowest of 4 |
|---|---|---|
| Home page | 52 ms | 129 ms |
| Supplier page | 75 ms | 172 ms |
| Supplier search | 87 to 130 ms | |
| Photo feed | 271 ms | 318 ms |
| Photo feed by appreciations | 303 ms | 493 ms |
| Photo feed with search words | 336 ms | 403 ms |
| Rankings, cached / not cached | 64 to 77 ms / about 1.3 s | |
| Admin monthly rankings | 783 ms | 855 ms |

| Parallel requests, 4 PHP workers | Requests a second | Middle | 95% within | Errors |
|---|---|---|---|---|
| 4 at a time | 24.9 | 113 ms | 413 ms | 0 |
| 16 at a time | 27.8 | 584 ms | 986 ms | 0 |

The mix was home, feed, supplier page, search and supplier data, for 15 seconds each. This is enough for a start in Kabankalan.

| Largest content visible, phone at 360 px | Slow 4G (1.6 Mbps, slow processor) | Normal 4G (9 Mbps) |
|---|---|---|
| Home | 4.2 to 4.6 s | 1.5 to 1.6 s |
| Supplier profile | 3.3 to 3.5 s | 1.1 to 1.3 s |
| Supplier list | 2.8 to 3.7 s | 0.9 s |
| Event planner | 2.3 to 2.4 s | 0.8 s |

Layout movement was 0.012 or less. A common target is 2.5 s. The test images were light synthetic pictures, so real photos may be slower.

### Parallel writes on MySQL

| Test | Result |
|---|---|
| 10 event requests at once, limit 5 | 5 saved |
| 10 matching runs, limit 3 leads | Every supplier got exactly 3 |
| 8 accepts at once | 1 accepted |
| 8 confirmations of one payment | One active plan, one audit entry |
| 7 featured bookings, limit 3 | 3 saved, one deadlock (A-02) |

### Findings

#### A-07 No hosting, backup, monitoring or tested deployment
- **Category:** Architectural risk. **Severity:** High for launch. **Status:** Code and project records.
- **Location:** `infrastructure/`, `docs/DEPLOYMENT.md`, OD-01, OD-09, OD-12, KI-013
- **Evidence:** the backup, deploy and nginx folders are empty. Hosting, domain, mail and monitoring are undecided.
- **Problem:** nothing shows that the system can be installed, watched or restored outside a development computer.
- **Impact:** one disk failure would lose all supplier work and customer data. Admins cannot reset a password without mail.
- **Recommendation:** choose hosting. Then set up HTTPS, the queue worker, the scheduler, daily off-site backups of database and files, error alerts and real mail.
- **Verification:** a full restore on a second machine, and one alert received for a forced error.

#### A-08 Terms, Privacy and consent texts are unreviewed drafts
- **Category:** Missing (legal). **Severity:** High for launch. **Status:** Project records.
- **Location:** `/terms`, `/privacy`, OD-11, BR-298
- **Evidence:** both pages are labeled drafts. Consent wordings, retention periods and the privacy contact are open.
- **Problem:** real people would agree to texts that may change.
- **Impact:** risk under the Philippine Data Privacy Act. This audit is not legal advice.
- **Recommendation:** have a lawyer review them, name a privacy contact, then raise the consent version.
- **Verification:** final texts are live and the draft labels are gone.

#### A-09 The request, offer and contact loop was never run with real data
- **Category:** Architectural risk (process). **Severity:** High for launch. **Status:** Project records.
- **Location:** `progress/HANDOFF.md` section 0, project rule 10
- **Evidence:** the handoff says the owner's database holds no event request yet.
- **Problem:** tests prove the code, not that real suppliers answer.
- **Impact:** the main promise of the site is unproven.
- **Recommendation:** run it with 10 to 20 real suppliers and 5 to 10 real events.
- **Verification:** at least 3 requests reach contact sharing without help from a developer.

#### A-01 Signed-in people have a five times lower request limit than guests
- **Category:** Defect. **Severity:** Medium. **Status:** Browser.
- **Location:** `app/Providers/AppServiceProvider.php:69-75`, `config/app.php:79`
- **Evidence:** 60 a minute signed in, 300 as a guest. One full page load costs 8 to 10 requests. A signed-in person who viewed one photo every 1.4 seconds was refused after 47 seconds; at one every 2 seconds there was no refusal. Normal clicking through the admin and supplier menus stayed under the limit.
- **Problem:** six or seven reloads or tabs in a minute reach the limit. Several phones on one account at guest check-in could too.
- **Impact:** the most active people see errors.
- **Recommendation:** raise it to at least the guest limit. Strict limits for sign-in, inquiries and uploads stay as they are.
- **Verification:** 10 page loads in a minute without a refusal.

#### A-04 First view on slow phones is slow
- **Category:** Defect (speed). **Severity:** Medium. **Status:** Browser.
- **Location:** main script, 639 KB (198 KB compressed); known as KI-004
- **Evidence:** 4.2 to 4.6 s on Home with slow 4G. Scripts are about 274 of 369 KB.
- **Problem:** photos wait until the scripts have loaded and asked for data.
- **Impact:** visitors on weak mobile data leave early.
- **Recommendation:** send the first photos with the page data and preload the first image. Then reduce shared scripts.
- **Verification:** under 3 s on the same test.

| ID | Category, severity, status | Location | Evidence and problem | Impact | Recommendation | Verification |
|---|---|---|---|---|---|---|
| A-05 | Architectural risk, Low, measured | `PortfolioFeedController.php`, `SupplierRankingService.php` | Feed queries read 60,000 to 90,000 rows, uncached rankings about 271,000. Both grow with all photos | None at Negros launch size | Store the feed order in a table when photos pass about 100,000 | Measure again at that size |
| A-06 | Defect, Low, Browser | `resources/js/pages/admin/payments.tsx` | The page is 26 px too wide at 768 px | Tablet admins scroll sideways | Let the header wrap | No overflow at 768 px |

---

## 13. Missing and incomplete functionality

### High

#### P-01 Nothing reaches a customer outside the website
- **Category:** Missing feature (OD-16 open). **Severity:** High. **Status:** Probe, confirmed by code.
- **Location:** `app/Notifications/InAppNotice.php:26-29`
- **Evidence:** a request, two proposals and an acceptance sent no email. The only mail class is for admin messages to suppliers.
- **Problem:** offers, messages and reminders show only as a number on the bell.
- **Impact:** a customer closes the page and never learns that offers came. Offers expire and suppliers lose interest.
- **Recommendation:** choose a mail provider and send three mails only: matching result, new offer, new message. Until then say "Come back here; we do not send email."
- **Verification:** a new offer queues one mail without price or contact details.

#### P-02 A customer cannot leave an accepted offer
- **Category:** Missing feature; recorded decision BR-187 and BR-188. Includes M-17. **Severity:** High. **Status:** Probe, confirmed by code.
- **Location:** `app/Services/Proposals/ContactShareService.php:61-66`, `app/Services/Proposals/ProposalService.php:127-134`
- **Evidence:** after accepting A: A cannot withdraw, the customer cannot decline A, and accepting B is refused (`CATEGORY_ALREADY_ACCEPTED`). B is never told that A was chosen.
- **Problem:** the page says accepting "is not a booking", but the choice is final.
- **Impact:** if A is unavailable, the customer must cancel the whole request, including other services.
- **Recommendation:** add "This did not work out" to an accepted offer, which frees the service. Tell the other suppliers when one is chosen.
- **Verification:** accept A, release A, accept B.

### Medium: requests and offers

#### P-03 A deleted accepted supplier vanishes but still blocks the service
- **Category:** Defect. **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/Proposals/ProposalService.php:154`, `app/Services/Proposals/ContactShareService.php:62-66`
- **Evidence:** only B is listed, and B cannot be accepted. A's offer page gives 404.
- **Problem:** the list ignores deleted suppliers; the check counts them.
- **Impact:** no way forward, no reason shown, and the agreed price is lost.
- **Recommendation:** ignore deleted suppliers in the check, and keep their offers in the list as "No longer on foreventsPh".
- **Verification:** B can be accepted.

#### P-04 A request that found nobody is never tried again
- **Category:** Missing feature (no retry is BR-161). **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/EventRequests/LeadMatchingService.php:183-196, 312-324`
- **Evidence:** a matching supplier joined later; the hourly job sent nothing. The customer reads "Our team can see your request", but admins get no notice. The admin list does show such requests.
- **Problem:** follow-up depends on someone opening that list.
- **Impact:** early customers, who meet few verified suppliers, get silence.
- **Recommendation:** notify admins, and match again when a supplier in that service becomes verified.
- **Verification:** one notice is created, and one lead is sent after verification.

#### P-05 Five inquiries an hour are shared by everyone on one address
- **Category:** Business rule problem (BR-112). **Severity:** Medium. **Status:** Probe for the limit, Potential for how often it happens.
- **Location:** `app/Http/Controllers/Api/Public/SupplierInquiryController.php:29`
- **Evidence:** the sixth inquiry was refused, and so was the first of another signed-in customer on the same address.
- **Problem:** mobile networks can put many people behind one address.
- **Impact:** normal comparison shopping is blocked.
- **Recommendation:** count signed-in customers by account, raise the guest number, and say when to try again.
- **Verification:** a second customer on the same address is not affected.

#### P-08 No message on an offer, no invitation, no edit of a request
- **Category:** Missing feature. **Severity:** Medium. **Status:** Code.
- **Location:** `routes/api.php` (`me/event-requests`, `me/proposals`)
- **Evidence:** no such routes exist. BR-171 and REQ-M22-03 describe a message thread on proposals.
- **Problem:** a simple question means giving away contact details first.
- **Impact:** customers lose privacy or lose interest.
- **Recommendation:** a short text thread on an offer first. Inviting a chosen supplier needs an owner decision because of fair rotation.
- **Verification:** a message reaches that supplier only and shows no contact details.

#### P-11 A request takes 5 services; the wedding list has 11
- **Category:** Missing feature. **Severity:** Medium. **Status:** Probe and Browser.
- **Location:** `app/Http/Requests/Api/StoreEventRequestRequest.php:25`, `resources/js/pages/account-event-request-new.tsx:20, 50`
- **Evidence:** six services are refused. Opened from a plan, no service is ticked.
- **Problem:** one wedding needs three requests out of five a day.
- **Impact:** more work, and services are forgotten.
- **Recommendation:** tick the plan's open services, show those already asked, and consider a higher limit.
- **Verification:** a new wedding plan opens the form with services ticked.

#### P-17 A guest inquiry needs only a name
- **Category:** Design recommendation (blueprint §9.1). **Severity:** Medium. **Status:** Code.
- **Location:** `app/Http/Controllers/Api/Public/SupplierInquiryController.php:38-52`
- **Evidence:** the inquiry is saved before the customer sends anything in Messenger.
- **Problem:** if they never tap Send, the supplier cannot answer.
- **Impact:** dead inquiries that look like ignored customers.
- **Recommendation:** label them "No contact given; the customer may write in Messenger".
- **Verification:** the supplier sees the label.

### Medium: planner

#### P-06 Saving plan settings can erase the town
- **Category:** Defect. **Severity:** Medium. **Status:** Probe, confirmed by code.
- **Location:** `resources/js/components/planner/event-fields.tsx:45-53`, `resources/js/components/planner/settings-tab.tsx:44-47`
- **Evidence:** with the town list not loaded, changing only the name also sent `location: null`.
- **Problem:** the saved town is not in the list, so the form sees an empty box as a change.
- **Impact:** silent data loss on weak connections.
- **Recommendation:** always include the plan's own town in the list.
- **Verification:** only the name is sent.

#### P-07 A second save undoes another member's change
- **Category:** Defect. **Severity:** Medium. **Status:** Probe, confirmed by code.
- **Location:** `resources/js/components/planner/settings-tab.tsx:18-22, 44-47`
- **Evidence:** changing the guest count also sent back the old setting and colors.
- **Problem:** the form compares old boxes with the newest plan.
- **Impact:** couples and organizers overwrite each other while the page says "Plan saved."
- **Recommendation:** compare with the values the form opened with, and reset the form after each save.
- **Verification:** the second save sends only the guest count.

#### P-09 Members lose a plan without warning
- **Category:** Defect and missing feature. **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/EventPlans/EventPlanService.php:146-153`, `app/Console/Commands/PurgeDeletedAccounts.php:64`
- **Evidence:** when the owner deleted the plan or the account, members got no notice. The account page does not mention shared plans.
- **Problem:** a plan has one owner and cannot be handed over.
- **Impact:** guest lists, payments and contracts disappear for the partner or organizer.
- **Recommendation:** notify members, name shared plans before deletion, and allow a handover.
- **Verification:** members are notified, and a handed-over plan survives.

#### P-10 A chosen supplier that leaves loses its name in the plan
- **Category:** Defect. **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Http/Resources/EventPlans/EventPlanResource.php:281-293`
- **Evidence:** the row says only "No longer available". The data export does show the name.
- **Problem:** the customer cannot see whom they chose.
- **Impact:** serious when a deposit was paid.
- **Recommendation:** show the name with "(no longer listed)". Check it against US-M16-01 first.
- **Verification:** name shown, no other detail.

#### P-12 Accepting an offer changes nothing in the plan
- **Category:** Missing feature. **Severity:** Medium. **Status:** Probe.
- **Location:** `app/Services/Proposals/ContactShareService.php:70-84`, `resources/js/components/planner/proposals-tab.tsx:33-45`
- **Evidence:** after accepting ₱18,000, the plan had no supplier and the same budget.
- **Problem:** the customer types everything again.
- **Impact:** the plan is wrong until they do.
- **Recommendation:** let "Save to plan" set "Selected" and offer to fill in the amount.
- **Verification:** both are filled after one press.

#### P-13 Typed text in planner dialogs is lost without a question
- **Category:** Defect. **Severity:** Medium. **Status:** Probe.
- **Location:** `resources/js/components/planner/item-dialog.tsx:83`
- **Evidence:** Escape closed a dialog with a typed note, without asking.
- **Problem:** the same happens with a tap outside or Cancel.
- **Impact:** one wrong tap on a phone loses a long note.
- **Recommendation:** use the existing `confirmDiscard()`.
- **Verification:** the dialog asks and stays open.

#### P-14 Event type cannot be changed
- **Category:** Defect. **Severity:** Medium. **Status:** Code.
- **Location:** `resources/js/components/planner/settings-tab.tsx:18`, `resources/js/pages/account-plan-new.tsx:166, 172`
- **Evidence:** the wizard says "You can change all of this later" and chooses the first type in advance. Settings leaves the type out. The server would accept it.
- **Problem:** a birthday can start with a wedding checklist and stay so.
- **Impact:** the person must start again.
- **Recommendation:** start with no type chosen, and add the type to Settings.
- **Verification:** both work.

### Medium: admin and search engines

#### F-02 Publication review does not show everything that becomes public
- **Category:** Defect. **Severity:** Medium. **Status:** Code.
- **Location:** `app/Http/Controllers/Api/Admin/SupplierReviewController.php:64-107`, `resources/js/pages/admin/publication-queue.tsx:95-150`
- **Evidence:** logo, cover, video link and service areas are not in the answer. Address and descriptions are, but are not shown.
- **Problem:** the only human check is made without them.
- **Impact:** unsuitable content can go public.
- **Recommendation:** add and show them, with larger photos on click.
- **Verification:** every public field of a test business is visible to the admin.

#### F-03 An admin cannot search all suppliers at once
- **Category:** Missing feature. **Severity:** Medium. **Status:** Code and Browser.
- **Location:** `resources/js/pages/admin/publication-queue.tsx:230, 289-296`
- **Evidence:** search runs inside one status, "Pending review" at first. There is no "All" or "Draft".
- **Problem:** one lookup can take five searches.
- **Impact:** slow support and slow reaction to abuse.
- **Recommendation:** add both choices. The API already supports them.
- **Verification:** find a suspended business from the first view.

#### F-04 No path from a business to its owner's account
- **Category:** Missing feature. **Severity:** Medium. **Status:** Code.
- **Location:** `app/Http/Controllers/Api/Admin/SupplierReviewController.php:66-107`
- **Evidence:** members are loaded but not returned.
- **Problem:** the admin must guess the person's name.
- **Impact:** the person behind a fraud stays active longer.
- **Recommendation:** show the owner with a link to Users.
- **Verification:** two clicks from a report to the account.

#### F-05 Admin accounts and roles have no screen
- **Category:** Missing feature (known). **Severity:** Medium. **Status:** Code.
- **Location:** `routes/api.php:528-531`
- **Evidence:** admins are made with a server command. Nothing demotes one.
- **Problem:** staff changes need server access.
- **Impact:** small with one or two admins.
- **Recommendation:** write and test the steps in the launch guide. A page can wait.
- **Verification:** someone else follows the guide.

#### F-12 No sitemap or structured data
- **Category:** Missing feature. **Severity:** Medium. **Status:** Code.
- **Location:** `resources/views/app.blade.php:19-35, 63`, `public/robots.txt`
- **Evidence:** neither exists. The block on search engines before launch is intended. Without JavaScript the page body is empty.
- **Problem:** the site depends on search engines running its scripts.
- **Impact:** weak visibility for a discovery site.
- **Recommendation:** a sitemap of public pages and business data on profiles. Remove the search block in the same launch step.
- **Verification:** the sitemap lists public profiles only.

#### F-13 Town pages have no link
- **Category:** Defect. **Severity:** Medium. **Status:** Code.
- **Location:** `routes/web.php:33`, `resources/js/pages/public/location.tsx`
- **Evidence:** no link to `/locations/` exists anywhere.
- **Problem:** finished pages cannot be reached.
- **Impact:** lost local search traffic.
- **Recommendation:** link the town on each profile and add the pages to the sitemap.
- **Verification:** reach the page from a profile.

### Low: customer and planner

| ID | Category, status | Location | Evidence and problem | Impact | Recommendation | Verification |
|---|---|---|---|---|---|---|
| P-18 | Missing, Code | `ProposalService.php:127-145, 202-223` | No notice when an offer is withdrawn or expires | Customer finds out too late | A notice for both | Notices exist |
| P-19 | Defect, Probe | `RemindEventPlans.php` | A reminder for a suspended member reaches nobody; late tasks never remind | Missed tasks | Send it to the owner | Owner is notified |
| P-20 | Design, Probe | `app/Models/EventPlan.php:69-78` | Copy for an event in 10 days: 19 tasks on one day | No order of work | Spread them until the event | Order is kept |
| P-21 | Design, Probe | `PlanRecommendationService.php:96-104` | Suggestions stop once one supplier is only "Suggested" | Less choice | Stop at "Selected" | Group remains |
| P-22 | Defect, Probe | `EventPlanGuestService.php:180` | Guest import refuses "Coming" and "Yes", words the page itself uses | Failed import | Accept them | Import works |
| P-23 | Defect, Probe | `SaveEventPlanItemRequest.php` | An entry from 14:00 to 13:00 is accepted | Wrong program | Refuse, but allow past midnight | 22:00 to 01:00 works |
| P-24 | Defect, Code | `pages/public/event-planner.tsx:10` | Says "Weddings are open first"; all types are open | Turns others away | Delete the sentence | Read the page |
| P-25 | Defect, Code | `suppliers-tab.tsx:28` | The Message button is missing without a reason | Confusion | One line of text | Text is shown |
| P-26 | Design, Probe | `EventPlanService.php:177-197` | Two edits of one note: the last wins | Rare loss | Later, warn on conflict | 409 on conflict |
| P-27 | Defect, Code | `account-event-request-new.tsx:23-24` | Phone clock used for "today", no leave warning, no commas in budget | Small errors | Use the planner's helpers | "250,000" works |
| P-28 | Missing, Code | `AccountController.php:56-236` | Export leaves out offers received and joined plans | Incomplete copy | Add both | Check the export |
| P-29 | Defect, Code | `pages/auth/sign-in.tsx:71` | Signing up as a business loses the invite page | Organizer must find the link again | Pass the page along | Ends on the invite |

### Low: supplier, admin and design

| ID | Category, status | Location | Evidence and problem | Impact | Recommendation | Verification |
|---|---|---|---|---|---|---|
| A-10 | Design, Browser | Supplier profile on phones; `public-layout.tsx` | First screen has no photos. "For suppliers" is the strongest header button for customers | Weak first impression | Show 3 photos under the name; a quieter supplier link | Look at 360 px |
| A-11 | Design, Code | `components/public/supplier-card.tsx` | Cards show no starting price | More clicks to compare | Add "From ₱…" when known | Card shows it |
| F-16 | Defect, Code | `portfolio.tsx:145-156` | A failed HEIC photo says "Unexpected error." | No next step | "Save it as JPEG" | Upload a damaged file |
| F-17 | Design, Code | `portfolio.tsx:149-154` | The batch stops at 10 a minute | 40 photos take four rounds | Wait and continue | 15 photos with one press |
| F-18 | Defect, Code | `inquiry-thread.tsx:38-52` | An open thread does not show new messages | Late answers | Refresh while open | Two browsers |
| F-19 | Defect, Code | `lib/admin/review-api.ts:71-80` | Every evidence file is saved under the same name | Mix-ups | Use the real name | Download two files |
| F-20 | Missing, Code | `verification-queue.tsx:136` | No link from verification to profile review | Extra search | Add the link | One click |
| F-21 | Defect, Code | `pages/admin/payments.tsx:52` | Links to a public page that may not exist | 404 | Link to the review page | Suspended business opens |
| F-22 | Missing, Code | `lib/admin/billing.ts:91-92` | Ended plans are not listed | Support cannot explain | Add "All" | Ended plan is found |
| F-23 | Defect, Code | `reports.tsx:104-105`, `users.tsx:94-96` | Filters and page are lost on Back | Repeated work | Keep them in the address | Back returns |
| F-24 | Missing, Code | `reports.tsx:127` | Reports cannot be searched by business | Patterns are missed | Add a filter | Filter works |
| F-25 | Defect, Code | `pages/admin/messages.tsx:46-50` | A failed search shows nothing | Confusion | Use the existing picker | Error is shown |
| F-26 | Defect, Code | `hooks/use-admin-queues.ts` | Queue counts go stale | Late reaction | Refresh every minute | Count changes |
| F-27 | Defect, Code | `overview.tsx:61-64` | Cache names differ | Numbers up to 30 s old | One name | Unit test |
| F-28 | Defect, Code | `profile.tsx:232, 257` | Business switcher hidden on phones | Rare today | Show it above the tabs | 390 px |
| F-29 | Defect, Potential | `google-sign-in-button.tsx:47, 62` | Fixed 320 px width, empty while loading | May overflow | Fit the space | 320 px |
| F-30 | Defect, Potential | `proposal-editor.tsx:24` | Small text can make iPhones zoom | Jumping form | 16 px on phones | Real iPhone |
| F-31 | Missing, Code | `collaborations-section.tsx` | Album cannot be opened from the invitation | Blind acceptance | Link it | Opens |
| F-32 | Defect, Code | `supplier-layout.tsx:17`, `routes/api.php:335-341` | Team page removed, but texts and routes remain | Dead ends | Remove or restore | Search "editor" |
| F-33 | Defect, Code | `routes/api.php` | About 13 routes have no caller | More to secure | Remove unplanned ones; keep `/health` | Tests pass |
| F-34 | Defect, Code | `lib/admin/format.ts` and others | Mixed date formats, some in the phone's time zone | Different times abroad | One helper, Manila time | Test in UTC |
| F-35 | Defect, Code | `PageController.php:63-169` | Titles use both "\|" and "·" | Title changes on load | One sign | Compare |
| F-36 | Missing, Code | `app.blade.php:32` | Many shared pages have no picture; category text always says Kabankalan | Plain links | A default image, neutral text | Facebook debugger |
| F-37 | Defect, Code | `bootstrap/app.php:88-96` | "Too many requests" page has no branding or retry | Looks broken | Add it to the list | 61 requests |
| F-38 | Design, Code | Several | Small differences in icons, delete buttons and field classes | Untidy | Fix when touched | None |

### Documents that do not match the code

| Claim | Source | Code |
|---|---|---|
| In-app and email notices | REQ-M19-01 | In-app only |
| Mail is needed only for admin password reset | KI-013 | Customers need it too (P-01) |
| Message thread on proposals | BR-171, REQ-M22-03 | None |
| Suppliers may answer an inquiry with a proposal | BR-180 | Leads only |
| Unavailable dates are excluded | US-M21-02, BR-097 | Not built |
| Budget per service in a request | REQ-M17-01, BR-131 | Total only |
| Admin sign-ins are logged | `SECURITY_GUIDELINES.md:132` | Not logged (S-02) |
| The database forbids a repeated payment reference | BR-232 | It is allowed (M-19) |
| Photo limits 6, 12, 20 | Blueprint §10.2 | 12, 30, 60 |

### Not built by decision
Customer reviews (Phase 5), an online payment gateway, bookings, and server rendering. None blocks a small beta. Reviews become important for trust once real events have taken place.

---

## 14. Prioritized backlog

Effort: S = a small change with a test, M = several files, L = a work package or outside work. Regression risk: how likely the fix is to break something else.

### P0: before any real user

| Item | Why now | Effort | Depends on | Regression risk |
|---|---|---|---|---|
| A-08 Legal texts and consent | Real personal data | L (outside) | Lawyer, owner | Low |
| A-07 Hosting, backup, restore test, mail, alerts, with S-07, S-08, S-19 | Nothing can run or be recovered without it | L | Owner decisions OD-01, 09, 12, 16 | Low |
| S-01 Share links | Main free growth channel | S | None | Low |
| M-01 Cancelled leads | Cheap attack, no repair | S | None | Medium: counts change |
| M-02 Rename review | Fraud against customers | M | None | Low |
| F-01 In-app browser | Sign-up may fail | S | Test on two phones | Low |
| P-01 Notices by mail, or an honest text | The loop fails without it | M | Mail provider | Low |
| S-05 Personal data in the audit log | Hard to repair after real data exists | S | None | Low |
| S-06 Suspended business reads contacts | Privacy | S | Owner decision | Low |

### P1: during the beta, before a public launch

| Item | Effort | Depends on | Regression risk |
|---|---|---|---|
| A-09 Prove the loop with real people | L | All P0 | None |
| P-02, P-03 Leave an accepted offer | M | Owner changes BR-188 | Medium |
| M-04, P-04 Replacement suppliers and alerts | M | M-01 | Medium |
| P-05, A-01 Request limits | S | S-07 | Low |
| P-06, P-07, P-13 Lost data in the planner | S | None | Low |
| F-06, F-07 Uploads | S | None | Low |
| F-02, F-03, F-04 Admin review and search | M | None | Low |
| F-10 Error boundary | S | None | Low |
| S-02, S-03, S-04 Admin sign-in | S to M | Owner decision on S-03 | Medium |
| M-07, M-09, M-10 Fair counting | S | Owner approval for M-10 | Medium: rates change |
| M-27 Filtered inquiries | S | None | Low |
| F-09 Field borders | S | None | Low |
| F-12, F-13 Sitemap and town links | M | Domain | Low |

### Gate: before payments open
M-03, M-06, M-08, M-11 to M-15, M-18 to M-20, M-28, M-35, A-02, plus receipts and tax advice.

### P2: after launch
P-08 to P-12, P-14 to P-17, M-16, F-05, F-08, F-11, F-14, F-15, A-04, A-10, A-11, and S-09 to S-17. F-08 and F-11 are accessibility defects; do them first in this group.

### P3: when the code is touched
All other Low and Info items.

---

## 15. Implementation sequence

1. **Stop adding features** until step 5 is done.
2. **Small, independent fixes:** S-01, M-01, S-05, S-06, F-01, then P-06, P-07, P-13, F-06, F-07, F-10, A-01.
3. **Owner decisions, in parallel:** hosting, domain, mail provider, legal review, BR-188 (leaving an accepted offer), contacts of suspended businesses, second step for admins.
4. **Production setup:** hosting, backup and restore test, mail, alerts, database grants. Then M-02, P-01, S-02 and F-02 to F-04.
5. **Controlled beta in Kabankalan:** invited suppliers and customers, Free plan only, search engines still blocked.
6. **Fix what the beta shows,** and finish P1.
7. **Public launch for Kabankalan:** remove the search block, add the sitemap. Negros-wide follows after that.
8. **Payments** only after the payment gate and proof that suppliers get real inquiries.

---

## 16. Testing and verification requirements

**Add these tests**
- Browser: a share link ends on the profile (S-01).
- Matching: cancelled leads do not count; declined places are filled (M-01, M-04).
- Rename of a published, unverified business creates a review (M-02).
- Offers: accept, release, accept another; the same with a deleted supplier (P-02, P-03).
- Planner settings: failed town list, and a second save after another member's change (P-06, P-07).
- Privacy: no name or email in any table after the purge (S-05); no contact for a suspended business (S-06).
- Audit: admin sign-in, failure and lockout (S-02).
- Monthly ranking uses fair counting (M-07).

**Before the beta**
- Full test suite, and the browser tests in one piece as in CI.
- Test on a real Android phone and iPhone, from Messenger, on mobile data.
- Restore a backup on a second machine.
- Repeat the parallel-write tests on the chosen database version.
- Load test on the real host with real photo sizes, including memory use (S-14).

**During the beta, measure**
- Share of requests that get at least one offer within 24 hours.
- Share of offers opened by the customer.
- Share of inquiries answered by suppliers.
- Refusals by request limits (429) per day.

---

## 17. Unverified areas and limitations

- **Not tested at all:** real Google sign-in, real Messenger, real email, a real phone, a screen reader, HTTPS, a proxy, object storage, and offline use of the installed app.
- **People:** no real user took part. Step counts come from code. Views on price and appeal are opinions.
- **Browser tests** ran in parts, not in one piece. The state of GitHub CI was not checked.
- **Speed** was measured on one development computer with synthetic pictures. The load test was short, read-only and used PHP's built-in server.
- **Databases:** most probes ran on SQLite. Five parallel-write cases ran on MySQL 8. The owner's MariaDB was not used.
- **Read only in part:** promo drawing code, recognition and ranking cards, admin analytics pages, some admin review pages.
- **Accessibility** was checked automatically at 1440 and 360 px only.
- **Legal:** nothing here is legal advice.
- **Comparison with other products** is based on public search results, not on using them. Thumbtack points come from its user forum.
- **Corrected during the audit:** an early result suggested signed-in people hit the request limit after 31 seconds of viewing photos. Faulty test data had doubled the requests. A-01 has the corrected numbers.

External sources: [Google on embedded browsers](https://developers.googleblog.com/en/upcoming-security-changes-to-googles-oauth-20-authorization-endpoint-in-embedded-webviews/), [Behance Pro FAQ](https://help.behance.net/hc/en-us/articles/23707936129947-Behance-Pro-FAQ), [The Knot on finding vendors](https://helpcenter.theknot.com/hc/en-us/articles/46635549990548-How-do-I-find-local-wedding-vendors), [WeddingWire listing with starting prices](https://www.weddingwire.com/c/ca-california/summerland/wedding-vendors/605-vendors.html), [eKasal on directories](https://www.ekasal.com/ideas-and-advice/how-online-wedding-directories-simplify-planning.html), [Eventory](https://brideandbreakfast.ph/2023/07/18/eventory-easy-way-to-book-suppliers/), [Bride and Breakfast directory](https://brideandbreakfast.ph/2022/12/14/wedding-suppliers-directory-list/), [Thumbtack community on refunds](https://community.thumbtack.com/discussion/1732/thumbtack-s-refund-policy-is-a-lie).

---

## 18. Audit coverage matrix

"Tested" means run during this audit, by the project's own tests (T), new probes (P), a browser (B) or parallel runs on MySQL (C).

| Module | Inspected | Tested | Findings | Status |
|---|---|---|---|---|
| Home, feed, search, filters | Yes | T, P, B | M-22, M-23, A-04, A-05 | Works |
| Supplier public profile | Yes | T, B | S-01, A-03, A-10, A-11 | Share links broken |
| Rankings, awards | Mostly | T, P, B | M-06, M-07, M-26, M-33 | Works, unfair in places |
| Guest inquiry and messages | Yes | T, P | P-05, P-17, M-27, S-09, S-16, F-18 | Works |
| Google sign-in | Yes | T | F-01, S-21, F-29, P-29 | Real sign-in not tested |
| Admin sign-in and reset | Yes | T, P | S-02 to S-04, S-17 | Works; real mail not tested |
| Customer account, saved, notices | Yes | T, B | P-01, P-28 | Works |
| Event planner | Yes | T, P, B | P-06, P-07, P-09 to P-14, P-19 to P-27 | Works, with data-loss bugs |
| Published plans and copying | Yes | T, P, B | P-20 | Works well |
| Event requests and matching | Yes | T, P, C | M-01, M-04, M-16, P-04, P-11 | Ideal path only |
| Proposals and contact sharing | Yes | T, P, C | P-02, P-03, P-08, P-18 | Ideal path only |
| Supplier onboarding and profile | Yes | T, P, B | M-02, M-15, F-08, F-14, F-28 | Works |
| Portfolio, albums, credits | Yes | T, P, B | F-06, F-07, F-15 to F-17, F-31, M-14 | Works |
| Services and packages | Yes | T, B | A-03 | Works |
| Promo Studio | Partly | T, B | M-08, S-14 | Works; drawing code not read |
| Verification | Yes | T, P, B | M-29, F-07, F-19, F-20 | Works |
| Plans, payments, featured | Yes | T, P, B, C | M-03, M-11 to M-13, M-18 to M-21, M-24, M-28, M-30, M-35, A-02, S-13 | Not ready to sell |
| Admin review and moderation | Mostly | T, B | F-02 to F-05, F-21 to F-26, M-05, M-31 | Usable |
| Admin analytics, content lists | Partly | T, B | A-06 | Opened, not studied |
| Export, deletion, retention | Yes | T, P | S-05, S-10, S-12, P-09, P-28 | Leaves some data |
| Access between accounts | Yes | T, P | None | Holds |
| Uploads and private files | Yes | T, P | S-14, S-18 | Holds; memory not tested |
| Accessibility | Partly | B | F-08, F-09, F-11 | No screen reader test |
| Speed and load | Partly | B, short load test | A-01, A-04, A-05 | Development computer only |
| Installed app, offline | Code only | No | None | Not tested |
| Deployment, backup, monitoring | Yes | Nothing to test | A-07 | Does not exist |

---

## 19. Final auditor verdict

| # | Question | Answer |
|---|---|---|
| 1 | Ready for customers? | **No, not for the public.** Browsing and inquiries work. Offers arrive without the customer knowing (P-01), and legal texts are drafts |
| 2 | Ready for suppliers? | **Nearly, for invited ones.** Profile, portfolio and Free plan are good. Fix S-01, M-01, M-02 and F-01 first |
| 3 | Is discovery competitive? | **In design and fairness, yes.** The number of real suppliers will decide it. Prices on cards and reviews are missing |
| 4 | Is planning complete? | **Mostly.** Tasks, budget, guests, payments and event day are there. The link from accepted offers to the plan is weak |
| 5 | Is the organizer workflow functional? | **Partly.** Shared planning works. Recruiting named suppliers, client view of offers and handover do not exist |
| 6 | Is the subscription fair and valuable? | **Fair, yes. Valuable, not yet.** Launch with Free only |
| 7 | Is security sufficient? | **Good enough for a small invited beta** once S-05, S-06 and the production settings are done. S-02 to S-04 before a public launch |
| 8 | Is it maintainable? | **Yes.** Clear structure, strong tests, written decisions. The risk is more features before proof |
| 9 | Does it support initial growth? | **Yes, by the measurements here,** for about 1,000 suppliers and 30,000 photos. To be confirmed on the real host |
| 10 | Five most important fixes? | See below |

### The five most important fixes before launch
1. **Operate and protect it:** hosting, tested backups, mail, alerts, and reviewed legal texts (A-07, A-08).
2. **Repair sharing and sign-in from Facebook and Messenger** (S-01, F-01).
3. **Close the two cheap attacks:** fake cancelled requests and name theft (M-01, M-02).
4. **Make the offer loop work in real life:** tell customers outside the site, let them leave an accepted offer, ask other suppliers after declines (P-01, P-02, M-04).
5. **Prove that loop with real suppliers and events** before any new feature (A-09).

### Status

> # CONDITIONALLY READY

The product is **not ready for a public launch**. It can enter a controlled, invited beta in Kabankalan, on the Free plan only, when all P0 items in section 14 are closed. It can go public when the P1 items are closed and the beta has shown real requests ending in contact between customer and supplier.

No Critical security or data-integrity issue was found. If one appears, it overrides this status.
