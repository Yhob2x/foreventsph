# foreventsPh — Local Development and Deployment

> **One app (ADR-0007).** Laravel serves the pages and the API from the repository root, on one address. For local setup follow the quick start in `README.md`. Rewritten for one app on 2026-12-25; the server parts are still an untested draft.

| | |
|---|---|
| Date | 2026-12-19 |
| Status | **Local setup: in use. Staging/production: PLANNED, not provisioned** |
| Governed by | [`MASTER_BLUEPRINT.md`](../MASTER_BLUEPRINT.md) §16, §17, §21 · [`architecture.md`](./architecture.md) |

> **Draft, not maintained (2026-12-19).** Only the local setup (§2) is kept current. §3 onwards stays a draft until OD-01 (domain) and OD-09 (hosting) are approved; rewrite it then against the chosen host instead of updating it now.
>
> **Approval gate.** Everything in §3 onwards (servers, domains, TLS, CI deploys, backups, monitoring) is **PLANNED** and **requires explicit owner approval** before anyone acts on it. This includes choosing the VPS/storage provider (OD-09), the domain (OD-01), the mail provider (OD-16), monitoring (OD-12) and the GitHub owner (OD-17). Never deploy, push, create credentials, run destructive database commands or enable paid/external services without that approval.
> `{domain}` is a placeholder. No production domain exists.
> Tags: **[C]** confirmed, **[R]** recommended, **[TBD]** open decision (OD id from blueprint §21).

---

## 1. Environments

| Environment | Purpose | Data | Status |
|---|---|---|---|
| `local` | Developer machine (the owner's Windows 11 PC) | Fake/seed data only | Exists |
| `staging` | Pre-production check of each release on the same stack as production | Never real personal data | PLANNED, after OD-01/OD-09 |
| `production` | Public foreventsPh | Real data under RA 10173 | PLANNED, after Phase 1 exit gate and owner approval |

Each environment has its own secrets, `APP_KEY`, database, database user and storage bucket [R]. Nothing is copied between them except code.

---

## 2. Local development

### 2.1 Prerequisites

Verified on the owner's machine on 2026-12-19:

| Tool | Version found | Required | Notes |
|---|---|---|---|
| PHP | 8.4.28 | ≥ 8.3 (`composer.json`) | `pdo_mysql`, `mbstring`, `openssl`, `fileinfo`, `zip`, `curl`, `gd` (WebP), `intl`; local upload limits configured for WP-1.6 |
| Composer | 2.11.4 | 2.x | |
| Node.js | 26.13.0 | current LTS or newer | |
| npm | 11.20.0 | | Use npm (a `package-lock.json` is committed). Bun 1.4.4 is installed but **not used** |
| MySQL Server | 8.0.46, Windows service `MySQL80` | 8.0+ | `mysql.exe` is in `C:\Program Files\MySQL\MySQL Server 8.0\bin` and **not on PATH** |
| XAMPP MariaDB (current local database) | 10.11.20, Windows service `mysql`, **127.0.0.1:3306** | — | Used for local development since 2026-12-19 (database and user `foreventsph`). MySQL 8 remains the target; verify on it before staging (KNOWN_ISSUES KI-001) |
| Git | 2.56.0 | | One repository for the workspace (ADR-0003) |
| Python | 3.14 | not required | |
| Laravel installer, GitHub CLI (`gh`) | not installed | not required | |

### 2.2 Enable the `gd` and `intl` PHP extensions

`gd` is required for Phase 1 portfolio image decoding and WebP variants; `intl` is used by Laravel for number, currency and locale formatting. Both extensions are enabled and verified in the current local PHP 8.4 environment. Confirm both are enabled in the target PHP-FPM runtime before deployment. Photo uploads also need `upload_max_filesize` of at least 50M, `post_max_size` of at least 55M and `memory_limit` of at least 256M; the local CLI PHP configuration now meets these values.

**Windows**

1. Find the active `php.ini`:
   ```powershell
   php --ini
   ```
   Look at "Loaded Configuration File". If it says `(none)`, copy `php.ini-development` from the PHP folder to `php.ini` in the same folder first.
2. Open that `php.ini` in an editor (as Administrator if it is under `C:\Program Files`).
3. Make sure the extension directory is set. Uncomment it if needed:
   ```ini
   extension_dir = "ext"
   ```
4. Ensure these extension and upload directives are set (uncomment existing lines or add them if missing):
   ```ini
   extension=gd
   extension=intl
   upload_max_filesize = 50M
   post_max_size = 55M
   memory_limit = 256M
   ```
5. `intl` loads ICU DLLs (`icu*.dll`) that ship in the PHP folder itself. The PHP folder must be on `PATH`. It already is if `php` runs from any directory.
6. Close and reopen the terminal, then verify:
   ```powershell
   php -m | Select-String -Pattern '^(gd|intl)$'
   ```
   Both names must be listed. If `intl` fails with "unable to load dynamic library", the ICU DLLs are not next to `php.exe` or the PHP folder is not on `PATH`.
7. Restart `php artisan serve` if it is running.

**Ubuntu/Debian**

```bash
sudo apt install php8.4-gd php8.4-intl
php -m | grep -E '^(gd|intl)$'
```

The exact package prefix depends on how PHP 8.4 was installed. Some Ubuntu releases need the `ondrej/php` PPA for 8.4.

**macOS (Homebrew)**

Homebrew's `php` formula already includes `gd` and `intl`. Check with `php -m | grep -E '^(gd|intl)$'`.

### 2.3 Create the local MySQL database and user (owner action, once)

The script `database/local/create-local-mysql.sql` creates:
- the `foreventsph` and `foreventsph_testing` databases (`utf8mb4_unicode_ci`);
- the user `foreventsph` for `localhost` and for `127.0.0.1`, with privileges only on those two databases.

The password is the owner's choice. **Do not commit it**, and do not save the edited script inside the repository.

**Windows (PowerShell).** PowerShell does not support `<` input redirection, so use `source`:

```powershell
# in the repository root

# 1. Copy the script outside the repository and set your password in the copy
Copy-Item .\database\local\create-local-mysql.sql "$env:TEMP\create-local-mysql.sql"
notepad "$env:TEMP\create-local-mysql.sql"   # replace both CHANGE_ME_LOCAL_PASSWORD, save

# 2. Run it as the MySQL root user (prompts for the root password)
$mysql = 'C:\Program Files\MySQL\MySQL Server 8.0\bin\mysql.exe'
& $mysql -u root -p -e "source $($env:TEMP -replace '\\','/')/create-local-mysql.sql"

# 3. Delete the copy that contains the password
Remove-Item "$env:TEMP\create-local-mysql.sql"
```

MySQL Workbench works too: open the copied file, replace the placeholder, and execute it as root.

**Linux/macOS**

```bash
cp database/local/create-local-mysql.sql /tmp/create-local-mysql.sql
${EDITOR:-nano} /tmp/create-local-mysql.sql       # set the password (both places)
mysql -u root -p < /tmp/create-local-mysql.sql    # Ubuntu default: sudo mysql < /tmp/create-local-mysql.sql
rm /tmp/create-local-mysql.sql
```

Then put the same password in `.env` as `DB_PASSWORD=`.

### 2.4 App setup

Follow the quick start in `README.md`, then once:

```powershell
# Negros locations, from the official PSA PSGC datafile saved as CSV; see KNOWN_ISSUES KI-008:
php artisan locations:import-psgc C:\path\to\psgc.csv --release=2025-Q1
php artisan db:seed --class=LocationSeeder
# edit .env: IDENTIFIER_HASH_KEY=<random 32+ characters> (hashes IPs in audit logs; never commit it)
php artisan app:create-admin you@example.com --super   # first super admin; prompts for name and password; the first sign-in sets up an authenticator app
```

- `composer dev` starts the server on port 8000, the queue worker and Vite. Open http://localhost:8000. Use `localhost`, not `127.0.0.1`: Google sign-in only accepts its authorized origins.
- `php artisan migrate` is only for the **local** database. Staging and production follow §5.
- Optional: run `php artisan schedule:work` in a second terminal.
- Mail is written to `storage/logs/laravel.log` (`MAIL_MAILER=log`).
- The commands for tests and checks are in `CLAUDE.md`; details are in [`TESTING_STRATEGY.md`](./TESTING_STRATEGY.md).

### 2.9 Troubleshooting

| Symptom | Likely cause |
|---|---|
| Pages are blank | `public/hot` was left by a Vite server that no longer runs. Start `composer dev`, or delete the file and run `npm run build` |
| `419 CSRF_TOKEN_MISMATCH` | The page is opened on another host than `APP_URL`, or the session expired. Reload the page |
| Health `503 degraded` | MySQL service stopped (`Get-Service MySQL80`), database/user missing (§2.3), or wrong `DB_PASSWORD` |

---

## 3. Staging/production target — PLANNED (requires owner approval)

| Item | Plan | Decision |
|---|---|---|
| Host | One Linux VPS, current **Ubuntu LTS**, sized after pilot load tests | Provider [TBD] OD-09 |
| Domain | One address for pages and API: `{domain}` | [TBD] OD-01 |
| Web server | Nginx with one site | [C] |
| PHP | PHP-FPM, same minor version as development (8.4). Use distro packages if the LTS ships 8.4, otherwise the `ondrej/php` PPA. Check this when provisioning | [R] |
| Database | MySQL 8 on the same VPS, bound to `127.0.0.1` | [C]/[R] |
| Media | S3-compatible bucket per environment | Provider [TBD] OD-09 |
| Mail | Transactional provider | [TBD] OD-16 |
| TLS | Let's Encrypt (certbot) | [C] |
| Monitoring | Uptime + error tracking | [TBD] OD-12 |

Market scope is Kabankalan, then Negros-wide only [C]. A single VPS is the intended long-term topology (see `architecture.md` §10).

---

## 4. Server setup — PLANNED

### 4.1 Base hardening

1. Create a **non-root deploy user** (e.g. `deploy`) with SSH key login and limited `sudo` (reloading PHP-FPM/Nginx and restarting the queue service).
2. Disable SSH password and root login in `/etc/ssh/sshd_config`:
   ```
   PermitRootLogin no
   PasswordAuthentication no
   KbdInteractiveAuthentication no
   ```
   Then run `sudo systemctl reload ssh`. Before closing your current session, test a second SSH session using the key.
3. Firewall (`ufw`):
   ```bash
   sudo ufw default deny incoming
   sudo ufw default allow outgoing
   sudo ufw allow OpenSSH            # or restrict: sudo ufw allow from <admin-ip> to any port 22
   sudo ufw allow 'Nginx Full'       # 80 + 443
   sudo ufw enable
   ```
   Port 3306 is **never** opened.
4. Enable `unattended-upgrades` for security updates. Optionally add `fail2ban` for SSH [R].
5. Set the server timezone to UTC. The app stores UTC and displays Asia/Manila.

### 4.2 Directory layout and permissions

```
/var/www/foreventsph/
├── releases/<UTC timestamp>/        code + vendor/ + public/build/ (bootstrap/cache inside each release)
├── shared/.env                      chmod 640, owner deploy, group www-data
├── shared/storage/                  logs, framework cache/sessions, private and public files
└── current -> releases/<…>
```

Each release symlinks `.env` → `shared/.env` and `storage/` → `shared/storage/`, and needs `php artisan storage:link`. The `deploy` user owns the code. PHP-FPM runs as `www-data`, which may write only to `shared/storage` and the release's `bootstrap/cache`.

### 4.3 Security headers

The app sends them on every page and API answer (`app/Http/Middleware/SecurityHeaders.php`), including the Content-Security-Policy. Do **not** repeat them in Nginx: a browser applies two policies together, so an older copy here would block Google sign-in, videos or photos. Nginx only adds `nosniff` to the files it serves itself (§4.4).

### 4.4 Nginx

```nginx
server {
    listen 80;
    listen [::]:80;
    server_name {domain};
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl;
    listen [::]:443 ssl;
    http2 on;
    server_name {domain};

    ssl_certificate     /etc/letsencrypt/live/{domain}/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/{domain}/privkey.pem;

    root  /var/www/foreventsph/current/public;
    index index.php;

    client_max_body_size 55m;          # photos up to 50 MB + form overhead
    server_tokens off;

    gzip on;
    gzip_vary on;
    gzip_comp_level 5;
    gzip_min_length 1024;
    # Both names for JavaScript: the one Nginx sends depends on its mime.types
    gzip_types text/css application/javascript text/javascript application/json application/manifest+json image/svg+xml;

    # Vite output: content-hashed file names → cache for a year
    location /build/assets/ {
        add_header X-Content-Type-Options "nosniff" always;
        add_header Cache-Control "public, max-age=31536000, immutable" always;
        try_files $uri =404;
    }

    # Uploaded photos: static files, never run as PHP. Signed links to private photos have no file here; Laravel answers them
    # A new upload always gets a new file name, so browsers may keep a photo for 30 days
    location ^~ /storage/ {
        add_header X-Content-Type-Options "nosniff" always;
        add_header Cache-Control "public, max-age=2592000";
        try_files $uri /index.php?$query_string;
    }

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }

    # Only the front controller runs
    location = /index.php {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/run/php/php8.4-fpm-foreventsph.sock;
        # $realpath_root resolves the "current" symlink, so a new release is picked up atomically
        fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
        fastcgi_param DOCUMENT_ROOT   $realpath_root;
        fastcgi_hide_header X-Powered-By;
    }

    location ~ \.php$ {
        return 404;
    }

    location ~ /\.(?!well-known).* {
        deny all;
    }
}
```

### 4.5 Visitor addresses

Nginx talks to PHP-FPM over FastCGI, so `REMOTE_ADDR` is the real client IP. If a CDN or load balancer is ever placed in front, set `TRUSTED_PROXIES` to its addresses, or everyone behind it shares one rate limit. Never set it to `*` while the server can also be reached directly: a visitor could then invent an address for every request.

Search engines are kept out by `robots.txt` and a `noindex, nofollow` tag, both controlled by `SEARCH_ENGINES_ALLOWED`. Turning it on is a launch task that needs owner approval.

### 4.6 PHP-FPM and php.ini

Packages: `php8.4-fpm php8.4-cli php8.4-mysql php8.4-mbstring php8.4-xml php8.4-curl php8.4-zip php8.4-gd php8.4-intl php8.4-bcmath php8.4-opcache`.

Dedicated pool, `/etc/php/8.4/fpm/pool.d/foreventsph.conf`:

```ini
[foreventsph]
user = www-data
group = www-data
listen = /run/php/php8.4-fpm-foreventsph.sock
listen.owner = www-data
listen.group = www-data
pm = dynamic
pm.max_children = 10          ; ≈ (RAM reserved for PHP) / (~60 MB per worker); measure and adjust
pm.start_servers = 3
pm.min_spare_servers = 2
pm.max_spare_servers = 5
pm.max_requests = 500
request_terminate_timeout = 60s
```

Production `php.ini` overrides for FPM:

```ini
expose_php = Off
display_errors = Off
log_errors = On
memory_limit = 256M
upload_max_filesize = 50M
post_max_size = 55M
max_execution_time = 60
opcache.enable = 1
opcache.memory_consumption = 192
opcache.interned_strings_buffer = 16
opcache.max_accelerated_files = 20000   ; app + vendor have about 10,300 PHP files
opcache.validate_timestamps = 0   ; requires `systemctl reload php8.4-fpm` on every deploy
realpath_cache_size = 4096K
realpath_cache_ttl = 600
```

### 4.7 MySQL

- In `/etc/mysql/mysql.conf.d/mysqld.cnf`, set `bind-address = 127.0.0.1` and `mysqlx = OFF`. Run `mysql_secure_installation`.
- Defaults: `character-set-server = utf8mb4`, `collation-server = utf8mb4_unicode_ci`, `default-time-zone = '+00:00'`. Turn on the slow query log (`long_query_time = 1`). Set `innodb_buffer_pool_size` to about a quarter of the server's memory (the default is 128 MB), and check it after the pilot load test [R].
- **Least-privilege users** [R]. Use a separate password for each, stored only on the server:

  | User | Privileges | Used by |
  |---|---|---|
  | `foreventsph_app@localhost` | `SELECT, INSERT, UPDATE, DELETE` on each table, but only `SELECT, INSERT` on `audit_logs` (BR-312). Nothing on `foreventsph.*`. Written by `database/production/app-user-grants.sql` | Runtime `.env` |
  | `foreventsph_migrate@localhost` | `SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES, CREATE TEMPORARY TABLES, LOCK TABLES` on `foreventsph.*` | Deploy step `migrate --force` only (passed via `DB_USERNAME`/`DB_PASSWORD` env for that one command) |
  | `foreventsph_backup@localhost` | `SELECT, SHOW VIEW, TRIGGER, EVENT, LOCK TABLES` on `foreventsph.*`, plus `PROCESS` globally (or dump with `--no-tablespaces`) | Nightly backup |

  Run `app-user-grants.sql` again after every migration that adds a table; without it the app cannot read the new table. The runtime and migration users must stay separate: one user with rights on `foreventsph.*` could rewrite the audit log. Never use root, and never grant global privileges.
- Staging uses its own database and users, ideally on its own VPS.

### 4.8 Queue worker (systemd)

`/etc/systemd/system/foreventsph-queue.service`:

```ini
[Unit]
Description=foreventsPh queue worker
After=network.target mysql.service

[Service]
User=www-data
Group=www-data
WorkingDirectory=/var/www/foreventsph/current
ExecStart=/usr/bin/php artisan queue:work database --sleep=3 --tries=3 --max-time=3600 --max-jobs=500
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now foreventsph-queue
```

`--max-time` and `--max-jobs` recycle the worker so memory leaks stay bounded. `php artisan queue:restart` signals the worker to exit after its current job, and systemd starts it again on the new release. Supervisor is an equivalent alternative (`autorestart=true`, `stopwaitsecs=3600`). Failed jobs go to the `failed_jobs` table; check them with `php artisan queue:failed`.

### 4.9 Scheduler (cron)

`/etc/cron.d/foreventsph`:

```
* * * * * www-data cd /var/www/foreventsph/current && php artisan schedule:run >> /dev/null 2>&1
# Only when photos go to Google Drive (ADR-0010). Any time works; 18:00 UTC is 02:00 in the Philippines
0 18 * * * www-data cd /var/www/foreventsph/current && php artisan photos:to-drive >> /dev/null 2>&1
```

The Laravel scheduler runs `verification:evidence-purge` daily. This task deletes private verification evidence 90 days after a decision unless the record is marked disputed. Configure the cron entry above in each deployed environment; verify it with `php artisan schedule:list`.

### 4.10 TLS (Let's Encrypt)

```bash
sudo apt install certbot python3-certbot-nginx
sudo certbot --nginx -d {domain}
sudo certbot renew --dry-run          # verify the automatic renewal timer
```

Certificate expiry is added to monitoring (§8).

### 4.11 Production `.env` rules

Create the file on the server (`shared/.env`, mode 640). Never commit it, and never copy it from a developer machine.

| Key | Required production value |
|---|---|
| `APP_ENV` | `production` |
| `APP_DEBUG` | `false` (no exception messages leak; `ApiErrorRenderer` returns generic text) |
| `APP_KEY` | generated once on the server: `php artisan key:generate --show`. Keep a copy in the owner's password manager. Losing it invalidates sessions and encrypted data |
| `APP_URL` | `https://{domain}`. Links in emails and the hosts the app answers to come from it |
| `IDENTIFIER_HASH_KEY` | random 32+ characters, not the `APP_KEY`. Without it the audit log stores no IP hash (KI-010) |
| `GOOGLE_CLIENT_ID` | the client whose authorized origins include `https://{domain}` |
| `TRUSTED_PROXIES` | empty, unless a proxy is in front (§4.5) |
| `CORS_ALLOWED_ORIGINS`, `SANCTUM_STATEFUL_DOMAINS` | leave unset: pages and API share one origin |
| `SESSION_DRIVER` | `database` (the `sessions` table already has a migration) |
| `SESSION_DOMAIN` | `null`. Any other value sends the sign-in cookie to every subdomain too |
| `SESSION_SECURE_COOKIE` | `true` |
| `SESSION_SAME_SITE` | `lax` |
| `SESSION_ENCRYPT` | `true` [R] |
| `CACHE_STORE` | `database` (the `cache` table already has a migration) or `redis` |
| `QUEUE_CONNECTION` | `database` |
| `LOG_STACK` / `LOG_LEVEL` | `daily` / `warning` [R] |
| `DB_*` | the least-privilege runtime user (§4.7) |
| `FILESYSTEM_DISK`, `AWS_*` | leave as in `.env.example`: they do nothing for photos yet. Photos and proof files are always written to `storage/app` on the server, so that folder must be on a disk that survives a release and a restart (`shared/storage`, §5.1). Object storage needs a code change first (OD-09) |
| `GOOGLE_DRIVE_*` | client id, secret and refresh token for `photos:to-drive` (ADR-0010); empty: photos stay on the server |
| `MAIL_*` | approved provider (OD-16). `MAIL_FROM_NAME=foreventsPh`, sender on the approved domain |

After any `.env` change, run `php artisan config:cache` and reload PHP-FPM.

`VITE_*` values (`VITE_GOOGLE_CLIENT_ID`, `VITE_APP_NAME`) are read when `npm run build` runs, and are public.

---

## 5. Deploying a release — PLANNED

### 5.1 Release steps

Run from `/var/www/foreventsph` as `deploy`:

1. **Get the code** into `releases/<timestamp>/` (git archive of the approved tag, or a CI artifact).
2. **Install dependencies:**
   ```bash
   composer install --no-dev --optimize-autoloader --no-interaction --prefer-dist
   ```
3. **Link shared files:** `.env` → `../../shared/.env`, `storage` → `../../shared/storage`; run `php artisan storage:link`. Then build the pages with `npm ci && npm run build` (or copy `public/build` from a build made with the same `VITE_*` values), and make sure `public/hot` does not exist.
4. **Back up the database** (§7.1, an on-demand run of the nightly script). Confirm the dump file exists and is not empty.
5. **Migrate, only with approval.** Run `php artisan migrate --force` only when:
   - the release's migrations were reviewed;
   - the backup from step 4 succeeded;
   - the owner approved this deploy.

   If a migration added a table, run `database/production/app-user-grants.sql` right after it (§4.7).

   **Destructive** migrations (dropping or renaming columns or tables, data rewrites) need **separate explicit owner approval**. Prefer backward-compatible "expand → deploy → contract" migrations so the old release keeps working until the symlink switches. For a change that is not backward-compatible, wrap it in `php artisan down --retry=60` … `php artisan up`.
   **First install only,** right after the first migration: load the starting data and make the first admin. Without them there are no categories, towns, plans or consent texts, and nobody can send an inquiry.
   ```bash
   php artisan db:seed --force
   php artisan app:create-admin you@example.com --super
   ```
   Seeding holds no users or suppliers. Running it again is safe: it does not overwrite what an admin changed.
6. **Warm caches** (they are written into the release's own `bootstrap/cache`):
   ```bash
   php artisan config:cache
   php artisan route:cache
   php artisan event:cache
   ```
   `php artisan optimize` runs these plus `view:cache`. Then run `php artisan deploy:check`; stop the release if it fails.
7. **Switch atomically:** `ln -sfn releases/<timestamp> current.tmp && mv -T current.tmp current`.
8. **Reload PHP-FPM** to reset OPcache: `sudo systemctl reload php8.4-fpm`.
9. **Restart the workers:** `php artisan queue:restart`.
10. **Smoke test:**
    ```bash
    curl -fsS https://{domain}/api/v1/health
    ```
    Expect HTTP 200 and `"status":"ok"`. Check that `X-Request-Id` and `Content-Security-Policy` are present, then open the home page and sign in with Google once.
11. Keep the last 5 releases; delete older ones.

The release directories and symlink give a **zero-downtime** deploy. Nginx uses `$realpath_root`, so requests already in flight finish on the old release. A simpler in-place deploy (`git pull` + steps 2, 5, 6, 8, 9) is acceptable for staging only.

### 5.2 Rollback

| Layer | How |
|---|---|
| Code | Point `current` back to the previous release (same `ln -sfn … && mv -T` command; its caches are inside its own `bootstrap/cache`), then `sudo systemctl reload php8.4-fpm` and `php artisan queue:restart`. Re-run the health check |
| Database | Prefer a **forward fix**. Use `php artisan migrate:rollback --step=<n>` only if the `down()` methods are known to keep data, and only with owner approval. **Last resort:** restore the step-4 backup (§7.3). Anything written after the backup is lost, so this needs owner approval and a note in `CHANGELOG.md` |

Record every production deploy and rollback in `CHANGELOG.md`: version, time, who approved it and the result.

---

## 6. CI with GitHub Actions

`.github/workflows/ci.yml` runs on every push to `main` and every pull request: Pint, PHP tests, lint, typecheck, Vitest, build, Playwright, `composer audit` and `npm audit --audit-level=high`. It uses no secrets and deploys nothing. The PHP tests run on SQLite; run them against MySQL by hand before staging (`TESTING_STRATEGY.md` §7).

**Deploy workflows** need the host and domain (OD-01, OD-09) and explicit owner approval. Until then, deployment is manual per §5. Deploy secrets (SSH key, host) are added as GitHub environment secrets only after approval, with required reviewers on the `production` environment.

---

## 7. Backups and recovery — PLANNED

Targets (NFR-06): **RPO ≤ 24 h, RTO ≤ 8 h.**

### 7.1 Nightly database backup

- **When:** daily at 02:00 Asia/Manila (18:00 UTC), plus on demand before every migration (§5.1 step 4).
- **How:**
  ```bash
  mysqldump --defaults-extra-file=/etc/foreventsph/backup.cnf \
    --single-transaction --quick --routines --triggers --events \
    --no-tablespaces --default-character-set=utf8mb4 foreventsph \
    | gzip | age -r <backup-public-key> > /var/backups/foreventsph/db-$(date -u +%Y%m%dT%H%M%SZ).sql.gz.age
  ```
  `--single-transaction` takes a consistent snapshot of InnoDB without locking tables. Credentials sit in a `chmod 600` options file, never on the command line. Encryption uses `age` or `gpg` with a public key; **the private key is not stored on the server**.
- **Off-site:** after each run, upload the encrypted file to a separate bucket or provider from the media bucket (OD-09), with versioning or object lock if available.
- **Retention:** **14 daily + 8 weekly** copies (the Sunday dump is kept as the weekly copy). Older copies are deleted by a lifecycle rule or the backup script.
- **Media:** copy `shared/storage/app` off-site after each database backup, encrypted like the dumps: it holds the photos and the private proof files. A database backup alone does not bring photos back. Photos moved to Google Drive are not in this folder: copy the Drive folder too. If media moves to object storage (OD-09), enable versioning on the bucket instead.
- **Secrets:** the production `.env`/`APP_KEY` and the backup decryption key go in the owner's password manager, **not** next to the dumps.

### 7.2 Restore drill

Run one before launch, then every quarter (blueprint §17):

1. Download a recent dump from off-site storage to a non-production machine (or the staging VPS).
2. Decrypt it and load it into a scratch database (e.g. `foreventsph_restore_test`).
3. Point a copy of the app at it and run `php artisan migrate:status`. All migrations must show "Ran". Spot-check row counts of key tables against production.
4. Time the whole process. It must fit inside the 8 h RTO.
5. Record the date, the dump used, the duration and any problems in `CHANGELOG.md`. Then drop the scratch database, because it contains personal data.

### 7.3 Full rebuild after server loss

Provision a new VPS with §4 → restore the latest dump → restore `.env` from the password manager → deploy the last good release (§5) → re-point DNS → check health and run a manual smoke test → inform the owner. Optional [R]: enable MySQL binary logs for point-in-time recovery, if a 24 h RPO turns out to be too loose.

---

## 8. Monitoring and maintenance — PLANNED (tools TBD, OD-12)

| What | How | Tool |
|---|---|---|
| Uptime | External check every 1–5 min on `https://{domain}/api/v1/health` (expects 200 `ok`) and `https://{domain}/` | [TBD] OD-12 (a free tier is acceptable pending approval) |
| Application errors | Laravel logs (`daily`, rotated) with `request_id` in every entry; error tracking service optional | [TBD] OD-12 |
| Queue health | `failed_jobs` count, oldest pending job age | Scheduled check + alert |
| Server | Disk space, memory, CPU, MySQL slow query log | [TBD] |
| TLS | Certificate expiry ≥ 14 days | Uptime tool or certbot timer check |
| Backups | Alert if no new off-site dump in 26 h | Backup script exit status |
| Dependencies | `composer audit` and `npm audit` on every push (§6); monthly package and OS updates | §6 |

No external analytics or monitoring service is enabled without owner approval.

---

## 9. Launch checklist (production) — PLANNED

- [ ] OD-01 domain, OD-09 providers, OD-11 privacy contact and legal review, OD-16 mail approved
- [ ] Privacy notice and terms published before collecting real personal data (blueprint §14.3)
- [ ] `APP_DEBUG=false`, `SESSION_SECURE_COOKIE=true`, `SESSION_DOMAIN=null`, `IDENTIFIER_HASH_KEY` set (§4.11); `config:cache` done
- [ ] Backups running off-site; **restore drill passed**
- [ ] Uptime and error monitoring active (OD-12)
- [ ] Phase 1 E2E exit gate green (`TESTING_STRATEGY.md` §8)
- [ ] `SEARCH_ENGINES_ALLOWED=true`, only with owner approval, then `config:cache` again. It opens `robots.txt` and the robots tag of the public pages together. Until then only Facebook's preview reader (`facebookexternalhit`) may read pages, so shared links show a picture. Check `/robots.txt` and `/sitemap.xml`, and that no `public/robots.txt` file exists
- [ ] Owner sign-off recorded in `CHANGELOG.md`
