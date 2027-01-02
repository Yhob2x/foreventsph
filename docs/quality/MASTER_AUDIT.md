# Master audit

**Work package:** WP-9.55, 2 January 2027. **Start:** commit `24c0e22`. **Branch:** `wp-9.55-release-candidate`.

This file is the index of the release-candidate audit. Each finding is written once, in the report of its own area, with an ID. Other files only refer to the ID.

| Report | IDs | Contents |
|---|---|---|
| [UX_UI_AUDIT.md](UX_UI_AUDIT.md) | UX-, UI- | Journeys and visual design |
| [FUNCTIONAL_AUDIT.md](FUNCTIONAL_AUDIT.md) | FN- | What works, what did not |
| [SECURITY_AUDIT.md](SECURITY_AUDIT.md) | SE- | Access, abuse, privacy |
| [TECHNICAL_AUDIT.md](TECHNICAL_AUDIT.md) | TE- | Laravel, database, React |
| [PERFORMANCE_AUDIT.md](PERFORMANCE_AUDIT.md) | PE- | Measured speed |
| [ACCESSIBILITY_AUDIT.md](ACCESSIBILITY_AUDIT.md) | AC- | axe, keyboard, focus |
| [IMPROVEMENT_BACKLOG.md](IMPROVEMENT_BACKLOG.md) | all | What is still open, in order |
| [IMPLEMENTATION_LOG.md](IMPLEMENTATION_LOG.md) | all | What was changed and why |
| [REGRESSION_REPORT.md](REGRESSION_REPORT.md) | | Commands and results |
| [RELEASE_READINESS.md](RELEASE_READINESS.md) | | Release checklists A to N |
| [REMAINING_RISKS.md](REMAINING_RISKS.md) | | Blockers and risks at launch |

## How it was done

1. All test suites and a browser sweep of 93 pages at three widths, before any change.
2. Five separate reviews: security, backend, React, customer journey, supplier and admin journey, plus a visual review of the screenshots. Operations files were read as well.
3. Every reported fault was checked in the code or in a browser before it was fixed.
4. An independent reviewer who did not write the changes read the whole diff and tried it in a browser. Its findings were fixed and everything ran again.

Earlier audits (`docs/audits`, `docs/pre-launch-audit`, `docs/security`, `docs/self-service-audit`) were used as a starting point. Their closed findings are not repeated here.

## Result

| Priority | Found | Fixed | Open |
|---|---|---|---|
| P0 critical | 0 | 0 | 0 |
| P1 high | 1 | 1 | 0 in code |
| P2 and P3 | See the area reports | Most | See the backlog |

The one P1 was UX-01: pressing Back in a form with unsaved changes and then choosing to stay lost everything that was typed.

The launch itself is still blocked by five matters that code cannot solve: server, domain, mail, legal approval and a live test of each outside service. See [REMAINING_RISKS.md](REMAINING_RISKS.md).

## Limits of this audit

- No live service was used: no real email, Google sign-in, Messenger, Google Drive or payment.
- No real phone, no iOS Safari and no screen reader was used. Browser checks ran in Microsoft Edge on a computer.
- All data was made-up test data. The loop with real suppliers (CLAUDE.md rule 10) still has to be shown by the owner.
- No person outside the project tried the site.
