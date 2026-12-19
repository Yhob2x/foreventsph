# foreventsPh API — agent instructions

This is the **Laravel REST API** of foreventsPh (event supplier discovery and lead-generation marketplace for Kabankalan City, then Negros-wide). The React frontend is a separate app in `../foreventsph-frontend` (same repository, ADR-0003); never import across the two folders.

**Before planning or editing, read the workspace documentation** (when this repo sits inside the `foreventsph` workspace): `../MASTER_BLUEPRINT.md`, and in `../docs/`: `API_DOCUMENTATION.md`, `DATABASE_DESIGN.md`, `SECURITY_GUIDELINES.md`, `USER_ROLES_PERMISSIONS.md`, and `../CLAUDE.md` for workflow and approval rules.

## Rules for this repository
- API only: JSON under `/api/v1`. No Blade pages, no Inertia, no frontend build tooling.
- Thin controllers in `app/Http/Controllers/Api`. Validation in Form Requests, authorization in Policies/Gates, responses via API Resources, business logic in services/actions, DB transactions for critical operations.
- Errors always use the envelope from `app/Support/ApiErrorRenderer.php`. Never return exception messages or private fields.
- MySQL 8 InnoDB. Migrations reviewed before running. No destructive migration or production DB change without owner approval.
- Never commit `.env`, credentials or keys. Never change database credentials without approval.
- Prices, plan limits and entitlements come from the database, never constants.
- Every change: `php artisan test` and `vendor/bin/pint --test` must pass. Report exact results.

Laravel Boost (Laravel's AI-agent tooling) is **not installed**. Installing it is an open owner decision (MASTER_BLUEPRINT OD-18).
