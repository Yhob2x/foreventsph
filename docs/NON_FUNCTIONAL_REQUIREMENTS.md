# foreventsPh — Non-Functional Requirements

| | |
|---|---|
| Status | Draft for owner review |
| Source | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) §6.2. **The blueprint governs.** If the two differ, the blueprint wins; fix this file. |
| Related | [`TESTING_STRATEGY.md`](TESTING_STRATEGY.md), [`DEPLOYMENT.md`](DEPLOYMENT.md), [`SECURITY_GUIDELINES.md`](SECURITY_GUIDELINES.md), [`UI_UX_GUIDELINES.md`](UI_UX_GUIDELINES.md) |

All values are targets [R] until the owner approves them. "Status" says what is verified today (2026-12-19, Phase 0).

| ID | Requirement | How it is verified | Status |
|---|---|---|---|
| NFR-01 | Mobile-first: usable from 360 px to 1440 px and at 200% zoom | Responsive QA matrix | Not verified. Phase 0 layout only |
| NFR-02 | WCAG 2.2 AA on critical flows | Automated checks plus keyboard and screen-reader passes | Tokens chosen for contrast (`UI_UX_GUIDELINES.md`); landmarks and skip link tested. No automated a11y suite yet |
| NFR-03 | Public pages: LCP ≤ 2.5 s, CLS ≤ 0.1, INP ≤ 200 ms at p75 | Lab measurement now, field data after launch | Not measured. The 531 kB JS chunk (KNOWN_ISSUES KI-004) must be split in Phase 1 |
| NFR-04 | API p95 ≤ 500 ms for public reads under pilot load | Load test (k6 or similar) | Not measured. No public read endpoints yet |
| NFR-05 | 99.5% monthly availability after stabilization | Uptime monitor on `/api/v1/health` | Not deployed (OD-01, OD-12) |
| NFR-06 | Backups: RPO ≤ 24 h, RTO ≤ 8 h | Timed restore drill | Planned (`DEPLOYMENT.md`) |
| NFR-07 | No private data (contacts, event details) on public endpoints | API leakage tests | Health check does not leak connection details (tested). Leakage tests are added per endpoint from Phase 1 |
| NFR-08 | Every list endpoint paginated with a bounded page size (≤ 50) | API tests | No list endpoints yet |
| NFR-09 | No N+1 queries on list endpoints | `Model::shouldBeStrict()` in dev and tests | Enabled outside production |
| NFR-10 | Frontend and API build, test and deploy independently | CI per app (path-filtered) | Separate apps and test suites exist in one repository (ADR-0003). CI not set up yet |
