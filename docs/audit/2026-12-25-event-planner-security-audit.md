# foreventsPh — Event Planner Security Audit (WP-6.1)

**Date:** 2026-12-25 · **Branch:** `event-planner`.
**Method:** an independent reviewer who wrote none of the feature read the backend and wrote `tests/Feature/Api/EventPlanSecurityTest.php` against it, without changing application code. The author of the feature then fixed the findings. Tests ran on in-memory SQLite and on a scratch MariaDB database with synthetic data only. No server, production data or external service was used.

**Result: no critical and no high findings.** 4 medium and 9 low findings and 4 design points. All medium findings and 8 low findings are fixed; one low finding is accepted.

## 1. Covered

Authorization per role and per endpoint (stranger, other supplier, admin, viewer, editor, owner), object references of another plan, mass assignment, suspended and deleted accounts, invite links, the public snapshot, moderation bypass, publishing suspension, copy counts and view counts, rate limits, CSRF, escaping of typed text, search input, account export, account purge and retention.

## 2. Findings

| ID | Sev. | Issue | Status |
|---|---|---|---|
| M1 | Medium | The creator's name stayed in other people's copies when the original plan was purged before the account. | **Fixed.** Copies keep `source_creator_id` (never shown), and the account purge clears the name by it. |
| M2 | Medium | The public address held the plan's title, so a title with a name or number stayed in it after a correction or refusal. | **Fixed.** The address is `{event type}-plan-{random}`. |
| M3 | Medium | Contact details passed the publishing check when spelled with unusual spaces, dashes or slashes, or as a link. | **Fixed.** Those spellings and links are refused when publishing. The shared `ContactMask` is unchanged. |
| M4 | Medium | Plans could be made and deleted without end, and deleted rows are kept for 30 days. | **Fixed.** 20 new plans an hour for each account. |
| L1 | Low | A stranger's invalid request got a validation error instead of 404, which confirmed that a plan exists. | **Fixed.** The form requests ask `EventPlanPolicy` before validating. |
| L2 | Low | The activity list told viewers which suppliers had been contacted. | **Fixed.** Viewers do not get those entries. The status "Contacted" on a supplier stays visible to everyone in the plan. |
| L3 | Low | Viewers saw payment dates in the timeline and activity. | **Fixed.** Payment entries and activity on spending and dates are for editors and the owner. |
| L4 | Low | Activity and account export named a copied supplier that is no longer public. | **Fixed.** The name is left out. |
| L5 | Low | A copy that was deleted and purged after 30 days counts again when the same person copies again. | **Accepted.** Preventing it needs a permanent record of who copied what. The count is display only and does not rank anything except "Most copied". |
| L6 | Low | An anonymized inquiry still pointed to the plan, and through it to the customer. | **Fixed.** The link is erased with the rest. |
| L7 | Low | The notice "joined your plan" showed the account name of the person who accepted. | **Fixed.** The notice has no name; the member list in the plan shows it. |
| L8 | Low | A helper could change the plan between the owner's preview and publication, so the owner agreed to another version than was shared. | **Fixed.** Publishing needs the `preview_key` of the preview; a changed plan answers 409 `PLAN_CHANGED`. |
| L9 | Low | An inquiry sent from a full plan added a supplier past the limit. | **Fixed.** The inquiry is sent; the list does not grow. |

## 3. Design points

| ID | Point | Decision |
|---|---|---|
| D1 | A rejected public version can still be shared by link. | Kept: links are not reviewed (ADR-0008 §4). Admins can now hide any plan, also one that is not live, and the reject dialog says so. |
| D2 | Unlisted plans are readable by anyone who has the link. | Kept and shown to the owner. The random part of the address cannot be guessed, and search engines are told to stay away. |
| D3 | Editors can read and change everything except people, publishing and deletion. | Kept; the invite form says so. |
| D4 | A supplier could publish plans that suggest their own business. | **Changed.** Businesses run by the owner or members of a plan are left out of its published version. |

## 4. Evidence

- `EventPlanSecurityTest` before the fixes: 50 tests, 30 passed, 20 failed (each failure is a finding above). After the fixes: 50 of 50 passed.
- The L5 test changed its expectation, because that finding is accepted.
- `EventPlanApiTest`, `EventPlanPublishingApiTest` and `EventPlanSecurityTest` on MariaDB: 108 of 108 passed.
- Simultaneous requests on MariaDB (copy, publish, unpublish, edit): no deadlock, no lost change, one plan for six identical copies.

## 5. Not covered

- No penetration test of a deployed server; hosting is not approved yet.
- Contact details written as words ("zero nine one seven") are not detected. An admin reads every public plan; plans shared by link rely on reports.
