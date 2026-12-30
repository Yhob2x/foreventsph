#!/usr/bin/env bash
# Puts one version of foreventsPh online, or goes back to the one before. Installed as "foreventsph-deploy".
#   sudo foreventsph-deploy <tag, commit or main>
#   sudo foreventsph-deploy --rollback      code only; the database stays as it is
# The old version stays online until the new one has passed every step. YES=1 skips the question about the database.
set -euo pipefail

WHAT=${1:?Usage: foreventsph-deploy <tag, commit or main> | --rollback}
[ "$(id -u)" -eq 0 ] || { echo 'Run this with sudo.' >&2; exit 1; }
APP=/var/www/foreventsph
REPO=${REPO:-https://github.com/Yhob2x/foreventsph.git}
KEEP=5
export COMPOSER_NO_INTERACTION=1
exec 9> /run/foreventsph-deploy.lock
flock -n 9 || { echo 'Another deploy is running.' >&2; exit 1; }
cd $APP # a folder that every user may read
step() { printf '\n== %s\n' "$*"; }
as() { local user=$1; shift; runuser -u "$user" -- env HOME="$(getent passwd "$user" | cut -d: -f6)" "$@"; }

go_live() {
    ln -sfn "$1" "$APP/current.tmp"
    mv -T "$APP/current.tmp" "$APP/current"
    systemctl reload php8.4-fpm # PHP keeps compiled files until this
    (cd "$APP/current" && as www-data php8.4 artisan queue:restart)
    systemctl enable --now --quiet foreventsph-queue
}

# Asked over HTTPS on this machine, so it tests Nginx, PHP and the database together.
healthy() {
    local host
    host=$(sed -n 's|^APP_URL=https://||p' "$APP/shared/.env")
    curl -fsSk --retry 5 --retry-delay 2 --retry-all-errors --resolve "$host:443:127.0.0.1" "https://$host/api/v1/health" && echo
}

NOW=$(readlink -e "$APP/current" || true) # empty before the first deploy
if [ "$WHAT" = --rollback ]; then
    BEFORE=$(find "$APP/releases" -mindepth 2 -maxdepth 2 -name .ready -printf '%h\n' | sort | awk -v now="$NOW" '$0 < now' | tail -1)
    [ -n "$BEFORE" ] || { echo 'There is no older version.' >&2; exit 1; }
    step "Back to $BEFORE"
    go_live "$BEFORE"
    healthy
    exit
fi

NEW=$APP/releases/$(date -u +%Y%m%dT%H%M%SZ)
step "Download $WHAT"
as deploy git clone --quiet "$REPO" "$NEW"
cd "$NEW"
as deploy git checkout --quiet "$WHAT"
as deploy git log -1 --format='%h %s'

step 'Install packages and build the pages'
as deploy php8.4 /usr/bin/composer install --no-dev --optimize-autoloader --no-progress --prefer-dist --quiet
# Only these two settings go into the pages. The build never sees the secrets.
VITE_GOOGLE_CLIENT_ID=$(sed -n 's/^GOOGLE_CLIENT_ID=//p' "$APP/shared/.env" | tr -d '"')
export VITE_GOOGLE_CLIENT_ID VITE_APP_NAME=foreventsPh
as deploy npm ci --no-audit --no-fund --silent
as deploy npm run build --silent
rm -rf node_modules storage .git
ln -s "$APP/shared/storage" storage
ln -s "$APP/shared/.env" .env
ln -s "$APP/shared/storage/app/public" public/storage
chown -R www-data:www-data bootstrap/cache

step 'Database'
setting() { sed -n "s/^$1=//p" /etc/foreventsph/migrate.cnf; }
migrate() (
    DB_USERNAME=$(setting user) DB_PASSWORD=$(setting password)
    export DB_USERNAME DB_PASSWORD
    as www-data php8.4 artisan "$@"
)
migrate migrate:status --pending || true # a new database has no list yet
if [ -z "${YES:-}" ]; then
    echo 'A change that drops or renames something needs the owner'"'"'s approval first.'
    read -rp 'Make a backup and change the database? Type yes: ' answer
    [ "$answer" = yes ] || { echo 'Stopped. Nothing changed; the old version is still online.'; rm -rf "$NEW"; exit 1; }
fi
[ -z "$NOW" ] || foreventsph-backup --database-only
migrate migrate --force
[ -n "$NOW" ] || migrate db:seed --force # first time: towns, categories, plans and consent texts; no people
mysql -N foreventsph < database/production/app-user-grants.sql | mysql # new tables need new rights

step 'Check the settings'
as www-data php8.4 artisan optimize
as www-data php8.4 artisan deploy:check

step 'Go online'
touch .ready
go_live "$NEW"
if ! healthy; then
    echo "The new version does not answer correctly." >&2
    rm -f "$NEW/.ready"
    [ -z "$NOW" ] || { echo "Going back to $NOW" >&2; go_live "$NOW"; healthy; }
    exit 1
fi

# Keep the newest versions, and never remove the one that is online.
find "$APP/releases" -mindepth 1 -maxdepth 1 -type d ! -path "$NEW" | sort | head -n -$((KEEP - 1)) | xargs -r rm -rf
echo "Online: $WHAT"
