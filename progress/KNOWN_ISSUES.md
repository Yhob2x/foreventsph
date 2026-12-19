# Known issues

Severity: **critical** blocks MVP or security · **high** blocks launch readiness · **medium** degrades a required feature · **low** hygiene.
Status: open unless stated.

| ID | Sev | Issue | Impact | Suggested fix |
|---|---|---|---|---|
| KI-001 | high | Local MySQL rejects the `foreventsph` user (`Access denied`, checked 2026-12-19): the script has not been run, or the password in `.env` differs from the one in the script | `/api/v1/health` reports `degraded`; the WP-1.1 migrations, CHECK constraints, generated column and FULLTEXT indexes have only been verified on SQLite | Owner edits the password in `foreventsph-api/database/local/create-local-mysql.sql`, runs it as MySQL root, then sets `DB_PASSWORD` in `foreventsph-api/.env` and runs `php artisan migrate` |
| KI-002 | medium | PHP `gd` and `intl` extensions are not enabled | Phase 1 image processing (WebP variants, EXIF stripping) and locale formatting will fail | Enable `extension=gd` and `extension=intl` in your `php.ini` (find it with `php --ini`) (DLLs must exist in `ext/`), then verify with `php -m` |
| KI-003 | — | **Resolved 2026-12-19.** Repository identity set to the owner's GitHub no-reply address (repository only); pushed to `github.com/Yhob2x/foreventsph` (ADR-0003) | — | — |
| KI-004 | low | Frontend production JS is one 531 kB chunk (170 kB gzip) | Slower first load on mobile | Phase 1: lazy-load routes with `React.lazy` / route-level code splitting |
| KI-005 | low | Font family (Geist) and favicon are provisional | Brand not final | Owner decision OD-13 |
| KI-006 | low | `/up` (Laravel's built-in health route) renders an HTML page for browsers and does not check the database | Could be confused with `/api/v1/health` | Use `/api/v1/health` for monitoring. Optionally remove `/up` in Phase 1 |
| KI-007 | low | Laravel skeleton advertised Laravel Boost in its CLAUDE.md/AGENTS.md | Replaced with project instructions; Boost not installed | Owner decision OD-18 |
| KI-008 | high | Negros locations are not loaded: the official PSGC datafile is needed. psa.gov.ph blocks automated downloads (HTTP 403), and the public mirror psgc.gitlab.io is out of date (9-digit codes, Negros still in Region VI/VII, before the Negros Island Region) | No locations, so no Kabankalan City for supplier base locations, service areas or search (blocks WP-1.4 onward) | Owner (data steward, DB-05) downloads the latest PSGC publication datafile from psa.gov.ph, saves the PSGC sheet as CSV (UTF-8) and runs `php artisan locations:import-psgc <file.csv> --release=<e.g. 2025-Q1>` in `foreventsph-api`, then `php artisan db:seed --class=LocationSeeder`. Commit the generated `database/seeders/data/psgc-negros.csv` |
| KI-009 | medium | The breached-password check (Have I Been Pwned range API) is off (`AUTH_CHECK_BREACHED_PASSWORDS=false`) | Leaked passwords are accepted at registration and reset | Owner approves the external call, then set the flag to `true` |
| KI-010 | medium | `IDENTIFIER_HASH_KEY` is empty in local `.env` files, so audit logs store no IP hash | Less abuse forensics in development | Set a random 32+ character value per environment (never commit it); required before staging |
