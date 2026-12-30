#!/usr/bin/env bash
# Prepares one empty Ubuntu 24.04 server for foreventsPh. Run it once, as root. Running it again is safe: it keeps the
# passwords, the .env file and the database.
#   sudo bash infrastructure/setup-server.sh <domain> <email for certificate warnings>
# The domain must already point to this server. SELF_SIGNED=1 makes a test certificate instead (for a trial server).
set -euo pipefail

DOMAIN=${1:?Usage: setup-server.sh <domain> <email>}
EMAIL=${2:?Usage: setup-server.sh <domain> <email>}
[ "$(id -u)" -eq 0 ] || { echo 'Run this with sudo.' >&2; exit 1; }
[[ $DOMAIN =~ ^[a-z0-9.-]+\.[a-z]+$ ]] || { echo "Not a domain name: $DOMAIN" >&2; exit 1; }
# shellcheck source=/dev/null
[ "$(. /etc/os-release && echo "$ID $VERSION_ID")" = 'ubuntu 24.04' ] || { echo 'This script is written for Ubuntu 24.04.' >&2; exit 1; }

HERE=$(cd "$(dirname "$0")" && pwd)
APP=/var/www/foreventsph
ETC=/etc/foreventsph
export DEBIAN_FRONTEND=noninteractive
step() { printf '\n== %s\n' "$*"; }

step 'Packages'
apt-get update -q
apt-get install -yq software-properties-common curl ca-certificates gnupg
add-apt-repository -y ppa:ondrej/php # Ubuntu 24.04 itself has PHP 8.3; the app is tested on 8.4
curl -fsSL https://deb.nodesource.com/setup_24.x | bash -
apt-get install -yq nginx mysql-server git unzip age rclone certbot ufw unattended-upgrades composer nodejs \
    php8.4-{fpm,cli,mysql,mbstring,xml,curl,zip,gd,intl,bcmath}
update-alternatives --set php /usr/bin/php8.4 # composer may bring a newer one along
timedatectl set-timezone UTC

if [ -z "$(swapon --noheadings)" ]; then
    step 'Swap, so that building the pages does not run out of memory'
    fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

step 'Folders'
id deploy &>/dev/null || useradd --system --create-home --shell /usr/sbin/nologin deploy # builds releases; nobody signs in as it
install -d -m 755 "$APP" /var/www/letsencrypt
install -d -o deploy -g deploy "$APP/releases"
install -d -o www-data -g www-data "$APP"/shared "$APP"/shared/storage/{,app,app/private,app/public,framework,framework/cache,framework/cache/data,framework/sessions,framework/views,logs}
install -d -m 700 "$ETC" /var/backups/foreventsph

step 'Database'
install -m 644 "$HERE/deploy/mysql.cnf" /etc/mysql/mysql.conf.d/zz-foreventsph.cnf
systemctl restart mysql
# One user per job (docs/DEPLOYMENT.md §4.7): only the migration user can change tables, and the app cannot rewrite the audit log.
if [ ! -f "$ETC/migrate.cnf" ]; then
    password() { openssl rand -hex 24; }
    APP_PASSWORD=$(password) MIGRATE_PASSWORD=$(password) BACKUP_PASSWORD=$(password)
    mysql <<SQL
CREATE DATABASE IF NOT EXISTS foreventsph CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE USER IF NOT EXISTS 'foreventsph_app'@'localhost', 'foreventsph_migrate'@'localhost', 'foreventsph_backup'@'localhost';
ALTER USER 'foreventsph_app'@'localhost' IDENTIFIED BY '$APP_PASSWORD';
ALTER USER 'foreventsph_migrate'@'localhost' IDENTIFIED BY '$MIGRATE_PASSWORD';
ALTER USER 'foreventsph_backup'@'localhost' IDENTIFIED BY '$BACKUP_PASSWORD';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES, CREATE TEMPORARY TABLES, LOCK TABLES ON foreventsph.* TO 'foreventsph_migrate'@'localhost';
GRANT SELECT, SHOW VIEW, TRIGGER, LOCK TABLES ON foreventsph.* TO 'foreventsph_backup'@'localhost';
SQL
    umask 077
    sed -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__APP_KEY__|base64:$(openssl rand -base64 32)|" -e "s|__DB_PASSWORD__|$APP_PASSWORD|" \
        -e "s|__HASH_KEY__|$(openssl rand -hex 32)|" "$HERE/deploy/production.env.example" > "$APP/shared/.env"
    chown root:www-data "$APP/shared/.env" && chmod 640 "$APP/shared/.env"
    printf '[client]\nuser=foreventsph_backup\npassword=%s\n' "$BACKUP_PASSWORD" > "$ETC/backup.cnf"
    printf '[client]\nuser=foreventsph_migrate\npassword=%s\n' "$MIGRATE_PASSWORD" > "$ETC/migrate.cnf" # last: marks this step as done
    umask 022
fi

step 'PHP, queue worker and daily jobs'
install -m 644 "$HERE/deploy/php-pool.conf" /etc/php/8.4/fpm/pool.d/foreventsph.conf
install -m 644 "$HERE/deploy/php.ini" /etc/php/8.4/fpm/conf.d/99-foreventsph.ini
[ ! -f /etc/php/8.4/fpm/pool.d/www.conf ] || mv /etc/php/8.4/fpm/pool.d/www.conf /etc/php/8.4/fpm/pool.d/www.conf.off
systemctl restart php8.4-fpm
install -m 644 "$HERE/deploy/foreventsph-queue.service" /etc/systemd/system/foreventsph-queue.service
systemctl daemon-reload
install -m 755 "$HERE/deploy/deploy.sh" /usr/local/sbin/foreventsph-deploy
install -m 755 "$HERE/backup/backup.sh" /usr/local/sbin/foreventsph-backup
install -m 755 "$HERE/backup/restore-test.sh" /usr/local/sbin/foreventsph-restore-test
install -m 644 "$HERE/deploy/foreventsph.cron" /etc/cron.d/foreventsph

step 'Web server and HTTPS'
site() { sed -e "s|__DOMAIN__|$DOMAIN|g" -e "s|__CERT_DIR__|$CERT_DIR|g" "$HERE/nginx/$1.conf" > "/etc/nginx/sites-available/$1" && ln -sf "/etc/nginx/sites-available/$1" /etc/nginx/sites-enabled/; }
if [ -n "${SELF_SIGNED:-}" ]; then
    CERT_DIR=$ETC/test-certificate
    install -d -m 700 "$CERT_DIR"
    openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj "/CN=$DOMAIN" -addext "subjectAltName=DNS:$DOMAIN" \
        -keyout "$CERT_DIR/privkey.pem" -out "$CERT_DIR/fullchain.pem" 2>/dev/null
else
    CERT_DIR=/etc/letsencrypt/live/$DOMAIN
fi
rm -f /etc/nginx/sites-enabled/default
site foreventsph-http
nginx -t && systemctl reload-or-restart nginx
ufw allow OpenSSH
ufw allow 'Nginx Full'
ufw --force enable
[ -n "${SELF_SIGNED:-}" ] || certbot certonly --non-interactive --agree-tos -m "$EMAIL" --webroot -w /var/www/letsencrypt \
    -d "$DOMAIN" --keep-until-expiring --deploy-hook 'systemctl reload nginx'
site foreventsph-https
nginx -t && systemctl reload nginx

step 'Done'
cat <<TXT
Next:
  1. Fill in the TODO lines:   sudo nano $APP/shared/.env
  2. Set up the backup key:    see infrastructure/README.md, step 5
  3. Put the app online:       sudo foreventsph-deploy main
TXT
