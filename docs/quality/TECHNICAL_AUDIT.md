# Technical audit

One Laravel 13 application with Inertia and React 19 (ADR-0007), MySQL 8. About 520 PHP files in `app`, 460 TypeScript files, 111 migrations and 453 routes.

**Assessment:** the structure follows its own rules. Rules live in services and form requests, access in policies, prices and limits in the database. No rewrite is needed and none was done.

## Backend

| ID | P | Finding | Status |
|---|---|---|---|
| TE-01 | P3 | The limits search inquiries by mobile number without an index, so each message reads the whole table | Fixed: index on `(contact_mobile, created_at)`. **New migration** |
| TE-02 | P3 | The jobs for reminders, expiry and photo limits have no protection per row, as the erasing job has. One bad row could stop the rest of that run. Not seen in practice | Fixed in WP-9.57: `App\Support\EachRow` |
| TE-03 | P3 | Contact, Help, Terms, Privacy and the sign-in pages all had the title of Home until the page had loaded | Fixed: own title, description and address from the server |

## Frontend

| ID | P | Finding | Status |
|---|---|---|---|
| TE-04 | P1 | Cause of UX-01: Inertia's own listener for the Back button ran before the one of the form. On `window` even a capture listener runs in the order of registration | Fixed: the question is asked in the one listener that is installed before Inertia |
| TE-05 | P3 | The preview of a supplier's calendar could show old dates after a change | Fixed |
| TE-06 | P4 | `fetchHealth` is exported and not used | Removed in WP-9.57 |
| TE-07 | P4 | After the browser's Forward button and "stay", the page stands one step later in the history. Nothing is lost | Accepted, noted in the code |

Findings that are also functional (FN-01, FN-03) are described there.

## Outside the code

CI runs PHP on SQLite and MySQL 8, the frontend tests, the browser tests and a full server set-up. The migration in this work package only adds an index, so going back one version does not need a database change.
