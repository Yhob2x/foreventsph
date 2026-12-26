# ADR-0003 — One GitHub repository for the whole workspace

| | |
|---|---|
| Status | **Accepted** (owner, 2026-12-19); visibility changed to private (owner, 2026-12-26) |
| Amends | ADR-0002 (repository layout only); resolves OD-17 |
| Remote | `https://github.com/Yhob2x/foreventsph` (public, branch `main`) |

## Context

ADR-0002 and the master prompt asked for two separate git repositories (`foreventsph-frontend`, `foreventsph-api`). Both were initialized locally but never committed. The docs, blueprint and progress files sat outside either repository, so they would not have been backed up or versioned. When approving Phase 0, the owner gave a single GitHub repository and chose to keep everything in it, the same shape as their `cpsu-student-marketplace` repository.

## Decision

1. The workspace folder `foreventsph/` is **one git repository** containing `foreventsph-frontend/`, `foreventsph-api/`, `docs/`, `progress/`, `infrastructure/`, `scripts/` and `MASTER_BLUEPRINT.md`.
2. The two applications **stay separate applications**: separate dependencies, configuration, tests and builds, and they communicate **only** through the documented REST API (`/api/v1`). No shared code, no imports across the two folders.
3. CI (when added) runs per application with path filters, so each app still builds, tests and deploys independently (NFR-10).
4. The two empty inner `.git` folders were removed (no commits existed, nothing was lost). Each app keeps its own `.gitignore`.
5. Commits use the owner's GitHub no-reply identity (`Yhob2x <Yhob2x@users.noreply.github.com>`), set for this repository only.
6. The repository is **public** (owner decision, 2026-12-27). It was public from 2026-12-19, then private for a short time (confirmed 2026-12-26). The rule stays the same: never commit `.env` files, credentials, real personal data or machine-specific paths.

## Consequences

- One `git status` at the workspace root covers everything; agents no longer check two repositories.
- A change touching both apps can be reviewed in one commit, but must still respect the API boundary.
- Deployment stays per app (static SPA build, PHP API) as in `DEPLOYMENT.md`.
- Everything pushed to the public repository may have been copied. Making it private again would not take that back, so a secret found in the history must be replaced, not only removed.
- GitHub pages and API calls for this repository, including CI results, need a signed-in account with access.

## Rollback

Split with `git subtree split --prefix=foreventsph-api` (and the same for the frontend) into new repositories if the owner later wants separate repositories. History is preserved for each prefix.
