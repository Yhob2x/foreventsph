# foreventsPh

Event supplier discovery and lead-generation marketplace for **Kabankalan City first, then all of Negros**.

> *Discover trusted event suppliers. Showcase your work. Connect with customers.*

**Status:** Phase 0 (project foundation) complete, awaiting owner review. No marketplace features are implemented yet. See [`docs/DEVELOPMENT_ROADMAP.md`](docs/DEVELOPMENT_ROADMAP.md).

## Workspace

| Folder | What | Repository |
|---|---|---|
| [`foreventsph-frontend/`](foreventsph-frontend/) | React + TypeScript + Vite SPA (Tailwind CSS, shadcn/ui, React Router, TanStack Query, Axios, React Hook Form, Zod, Lucide) | Separate app |
| [`foreventsph-api/`](foreventsph-api/) | Laravel 13 REST API (`/api/v1`), Sanctum, MySQL 8 | Separate app |
| [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) | Governing product and technical blueprint | |
| [`docs/`](docs/) | Design system (`UI_UX_GUIDELINES.md`), architecture, database design, API, security, ADRs | |
| [`progress/`](progress/) | Development log, implementation status, known issues | |
| [`infrastructure/`](infrastructure/), [`scripts/`](scripts/) | Deployment configs and helper scripts (placeholders) | |

This parent folder is intentionally **not** a git repository, so the two app repositories stay independent.

## Quick start (local)

Prerequisites: PHP ≥ 8.3 with `pdo_mysql` (plus `gd` and `intl` from Phase 1), Composer 2, Node ≥ 22 with npm, MySQL 8.

```bash
# 1. Database (once): edit the password in the script, then run it as a MySQL admin
mysql -u root -p < foreventsph-api/database/local/create-local-mysql.sql

# 2. API
cd foreventsph-api
cp .env.example .env            # set DB_PASSWORD to the password you chose
composer install
php artisan key:generate
php artisan migrate
php artisan serve               # http://localhost:8000  → /api/v1/health

# 3. Frontend (second terminal)
cd foreventsph-frontend
cp .env.example .env.local
npm install
npm run dev                     # http://localhost:5173
```

Open http://localhost:5173. The "API connection" panel shows whether the frontend can reach the API and whether the API can reach MySQL.

## Documentation

Start with [`docs/README.md`](docs/README.md). Agents start with [`CLAUDE.md`](CLAUDE.md) / [`AGENTS.md`](AGENTS.md).
