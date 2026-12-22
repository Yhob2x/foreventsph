# foreventsPh

Event supplier discovery and lead-generation marketplace for **Kabankalan City first, then all of Negros**.

> *Discover trusted event suppliers. Showcase your work. Connect with customers.*

**Status:** see [`docs/DEVELOPMENT_ROADMAP.md`](docs/DEVELOPMENT_ROADMAP.md).

## Workspace

One Laravel application (ADR-0007) at the repository root: Laravel 13, React 19 + TypeScript pages rendered through Inertia (no SSR), Fortify for sign-in and two-factor, Sanctum session cookies for the same-origin JSON API (`/api/v1`), MySQL 8.

| Folder | What |
|---|---|
| `app/`, `routes/`, `database/`, `config/` | Laravel MVC: controllers, models, policies, services, migrations |
| `resources/js/` | React pages (`pages/`), components, hooks (Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod) |
| `resources/views/app.blade.php` | The HTML shell: meta tags, Vite assets, Inertia root |
| `tests/` | PHPUnit (`Feature/`, `Unit/`), Vitest (`frontend/`), Playwright (`e2e/`) |
| [`MASTER_BLUEPRINT.md`](MASTER_BLUEPRINT.md) | Governing product and technical blueprint |
| [`docs/`](docs/) | Design system (`UI_UX_GUIDELINES.md`), architecture, database design, API, security, ADRs |
| [`progress/`](progress/) | Development log, implementation status, known issues |
| [`infrastructure/`](infrastructure/), [`scripts/`](scripts/) | Deployment configs (placeholders) and helper scripts |

## Quick start (local)

Prerequisites: PHP ≥ 8.3 with `pdo_mysql`, `gd` and `intl`, Composer 2, Node ≥ 22 with npm, MySQL 8.

```bash
# 1. Database (once): edit the password in the script, then run it as a MySQL admin
mysql -u root -p < database/local/create-local-mysql.sql

# 2. App
cp .env.example .env            # set DB_PASSWORD and GOOGLE_CLIENT_ID
composer install
npm install
php artisan key:generate
php artisan migrate --seed
php artisan storage:link
composer dev                    # server :8000 + queue worker + Vite
```

Open http://localhost:8000. Use `localhost`, not `127.0.0.1`: Google sign-in only accepts its authorized origins.
## Documentation

Start with [`docs/README.md`](docs/README.md). Agents start with [`CLAUDE.md`](CLAUDE.md) / [`AGENTS.md`](AGENTS.md).
