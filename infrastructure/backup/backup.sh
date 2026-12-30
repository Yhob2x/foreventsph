#!/usr/bin/env bash
# Encrypted backup of the database, and a copy of the uploaded files. Runs every night; installed as "foreventsph-backup".
#   sudo foreventsph-backup [--database-only]
# Needs /etc/foreventsph/backup.pub (age public key). /etc/foreventsph/backup.env may hold REMOTE=<rclone remote>, a place
# outside this server. Use an rclone "crypt" remote: the files include private proof of suppliers.
set -euo pipefail
umask 077

DIR=/var/backups/foreventsph
ETC=/etc/foreventsph
REMOTE=
# shellcheck source=/dev/null
[ ! -f $ETC/backup.env ] || . $ETC/backup.env
[ -s $ETC/backup.pub ] || { echo "No backup: $ETC/backup.pub is missing (infrastructure/README.md, step 5)." >&2; exit 1; }
trap 'echo "$(date -u +%FT%TZ) BACKUP FAILED" >&2' ERR

STAMP=$(date -u +%Y%m%dT%H%M%SZ)
FILE=$DIR/db-$STAMP.sql.gz.age
mysqldump --defaults-extra-file=$ETC/backup.cnf --single-transaction --quick --triggers --no-tablespaces \
    --default-character-set=utf8mb4 foreventsph | gzip | age -R $ETC/backup.pub > "$FILE.part"
mv "$FILE.part" "$FILE" # only a complete backup gets the real name

# 14 days, and the Sunday ones for 8 weeks.
for old in "$DIR"/db-*.age; do
    day=${old##*/db-} day=${day%%T*} age_days=$(( ($(date -u +%s) - $(date -u -d "$day" +%s)) / 86400 ))
    if [ $age_days -gt 56 ] || { [ $age_days -gt 14 ] && [ "$(date -u -d "$day" +%u)" != 7 ]; }; then rm -f "$old"; fi
done

if [ -z "$REMOTE" ]; then
    echo "$STAMP database saved on this server only. WARNING: set REMOTE in $ETC/backup.env, or everything is lost with the server." >&2
    exit 0
fi
rclone sync "$DIR" "$REMOTE/database" --include 'db-*.age'
if [ "${1:-}" != --database-only ]; then
    # A file that is deleted here moves to files-deleted/<day> there, and goes for good after 30 days.
    rclone sync /var/www/foreventsph/shared/storage/app "$REMOTE/files" --exclude '/private/share-cards/**' --backup-dir "$REMOTE/files-deleted/${STAMP%%T*}"
    limit=$(date -u -d '30 days ago' +%Y%m%d)
    { rclone lsf --dirs-only "$REMOTE/files-deleted" 2>/dev/null || true; } | tr -d / | while read -r day; do
        [ "$day" -ge "$limit" ] || rclone purge "$REMOTE/files-deleted/$day"
    done
fi
echo "$STAMP backup finished"
