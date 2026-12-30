# foreventsPh documentation

| Document | Purpose |
|---|---|
| [MASTER_BLUEPRINT.md](../MASTER_BLUEPRINT.md) | **Governing** product and technical blueprint: scope, business rules, behavior, open decisions (§21) |
| [UI_UX_GUIDELINES.md](UI_UX_GUIDELINES.md) | **Governing** design system: tokens, components, layouts, UX writing, accessibility |
| [SYSTEM_OVERVIEW.md](SYSTEM_OVERVIEW.md) | Orientation for new developers and agents |
| [FUNCTIONAL_REQUIREMENTS.md](FUNCTIONAL_REQUIREMENTS.md) | User stories and acceptance criteria per module |
| [NON_FUNCTIONAL_REQUIREMENTS.md](NON_FUNCTIONAL_REQUIREMENTS.md) | Performance, accessibility, availability and privacy targets |
| [MVP_SCOPE.md](MVP_SCOPE.md) | What Phase 1 includes and excludes |
| [BUSINESS_RULES.md](BUSINESS_RULES.md) | Numbered, testable business rules |
| [architecture.md](architecture.md) | Architecture, request lifecycle, folder conventions, environment config |
| [DATABASE_DESIGN.md](DATABASE_DESIGN.md) | Table catalogue and ERD (proposed; migrations written per phase) |
| [API_DOCUMENTATION.md](API_DOCUMENTATION.md) | REST API conventions, implemented and planned endpoints |
| [SEARCH.md](SEARCH.md) | How search works, what was checked, open points |
| [USER_ROLES_PERMISSIONS.md](USER_ROLES_PERMISSIONS.md) | Roles, permission matrix, policies |
| [SECURITY_GUIDELINES.md](SECURITY_GUIDELINES.md) | Security controls, threat model, Data Privacy Act compliance |
| [privacy-and-retention.md](privacy-and-retention.md) | Personal data inventory and retention periods |
| [DEPLOYMENT.md](DEPLOYMENT.md) | Local setup, VPS target, CI/CD, backups |
| [TESTING_STRATEGY.md](TESTING_STRATEGY.md) | Test strategy, suites, latest results |
| [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md) | Phases, work packages and status |
| [CHANGELOG.md](CHANGELOG.md) | Significant changes and decisions |
| [adr/](adr/) | Architecture/product decision records |
| [qa/](qa/) | QA reports and checklists (empty until Phase 1 QA) |
| [self-service-audit/](self-service-audit/SELF_SERVICE_AUDIT.md) | Audit of 2026-12-31: can people use the site without help, with a roadmap (steps 1 and 2 are built, WP-9.34) |
| [superpowers/](superpowers/) | Agent plans and specs (`plans/`, `specs/`) |
| [archive/](archive/) | Superseded documents. **Historical only, do not follow** |

**Precedence:** owner decisions recorded in ADRs → `MASTER_BLUEPRINT.md` (scope/behavior) and `UI_UX_GUIDELINES.md` (UI) → everything else. Report conflicts instead of silently choosing one side.
