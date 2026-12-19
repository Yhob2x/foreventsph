# foreventsPh API

Laravel 13 REST API for **foreventsPh**, an event supplier discovery and lead-generation marketplace (Kabankalan City first, then Negros-wide). The user interface lives in the separate `foreventsph-frontend` repository.

## Stack
PHP ≥ 8.3 · Laravel 13 · Sanctum (SPA cookie auth) · MySQL 8 (InnoDB, utf8mb4) · PHPUnit · Pint

## Setup (local)
```bash
# Create the local database and user once (edit the password inside first):
mysql -u root -p < database/local/create-local-mysql.sql

cp .env.example .env      # set DB_PASSWORD
composer install
php artisan key:generate
php artisan migrate --seed   # Phase 1 tables + reference data (no users or suppliers)
php artisan serve         # http://localhost:8000
```
Check: `curl http://localhost:8000/api/v1/health` returns `{"status":"ok", …}` (503 `degraded` if MySQL is unreachable).

PHP extensions: `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `curl`, `zip`; **`gd` (or `imagick`) and `intl` are required from Phase 1** (image processing, formatting).

## Commands
| Task | Command |
|---|---|
| Dev server | `php artisan serve` (or `composer dev`) |
| Tests | `php artisan test` (SQLite in-memory by default) |
| Code style | `vendor/bin/pint` (check only: `composer lint`) |
| Routes | `php artisan route:list --path=api` |

## API conventions
- Base path `/api/v1`, JSON only. Every response has an `X-Request-Id` header.
- Errors: `{"error":{"code":"…","message":"…","details":{…},"requestId":"…"}}`.
- Browser auth: `GET /sanctum/csrf-cookie`, then requests with credentials and the `X-XSRF-TOKEN` header.
- CORS: only origins in `CORS_ALLOWED_ORIGINS`.

Full reference: `../docs/API_DOCUMENTATION.md`.

## Branches
`main` (always releasable) · `feature/*` · `fix/*` · `hotfix/*`. Pull requests need passing tests and Pint, migration review and no secrets.
