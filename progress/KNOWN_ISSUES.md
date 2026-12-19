# Known issues

Severity: **critical** blocks MVP or security · **high** blocks launch readiness · **medium** degrades a required feature · **low** hygiene.
Status: open unless stated.

| ID | Sev | Issue | Impact | Suggested fix |
|---|---|---|---|---|
| KI-001 | high | Local MySQL database `foreventsph` and user `foreventsph` do not exist yet | `/api/v1/health` reports `degraded`; migrations cannot run against MySQL | Owner edits the password in `foreventsph-api/database/local/create-local-mysql.sql`, runs it as MySQL root, then sets `DB_PASSWORD` in `foreventsph-api/.env` and runs `php artisan migrate` |
| KI-002 | medium | PHP `gd` and `intl` extensions are not enabled | Phase 1 image processing (WebP variants, EXIF stripping) and locale formatting will fail | Enable `extension=gd` and `extension=intl` in your `php.ini` (find it with `php --ini`) (DLLs must exist in `ext/`), then verify with `php -m` |
| KI-003 | medium | No git identity configured, so there are no commits yet | Work exists only as staged files; no history | Owner sets `git config --global user.name "…"` and `user.email "…"`, then the initial commits are made |
| KI-004 | low | Frontend production JS is one 531 kB chunk (170 kB gzip) | Slower first load on mobile | Phase 1: lazy-load routes with `React.lazy` / route-level code splitting |
| KI-005 | low | Font family (Geist) and favicon are provisional | Brand not final | Owner decision OD-13 |
| KI-006 | low | `/up` (Laravel's built-in health route) renders an HTML page for browsers and does not check the database | Could be confused with `/api/v1/health` | Use `/api/v1/health` for monitoring. Optionally remove `/up` in Phase 1 |
| KI-007 | low | Laravel skeleton advertised Laravel Boost in its CLAUDE.md/AGENTS.md | Replaced with project instructions; Boost not installed | Owner decision OD-18 |
