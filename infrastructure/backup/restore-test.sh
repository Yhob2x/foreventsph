#!/usr/bin/env bash
# Proves that a backup can be read: loads it into a separate database, counts, and removes that database again.
# The real database is not touched. Installed as "foreventsph-restore-test".
#   sudo foreventsph-restore-test <db-….sql.gz.age> <file with the age private key>
set -euo pipefail

FILE=${1:?Usage: foreventsph-restore-test <backup file> <private key file>}
KEY=${2:?Usage: foreventsph-restore-test <backup file> <private key file>}
TEST=foreventsph_restore_test
[ "$(id -u)" -eq 0 ] || { echo 'Run this with sudo.' >&2; exit 1; }
trap 'mysql -e "DROP DATABASE IF EXISTS $TEST"' EXIT # it holds personal data

mysql -e "DROP DATABASE IF EXISTS $TEST; CREATE DATABASE $TEST CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
age -d -i "$KEY" "$FILE" | gunzip | mysql $TEST
printf '%-22s %10s %10s\n' table backup now
for table in migrations users suppliers supplier_inquiries media_assets audit_logs; do
    printf '%-22s %10s %10s\n' $table "$(mysql -Ne "SELECT COUNT(*) FROM $TEST.$table")" "$(mysql -Ne "SELECT COUNT(*) FROM foreventsph.$table")"
done
[ "$(mysql -Ne "SELECT COUNT(*) FROM $TEST.migrations")" -gt 0 ]
echo 'The backup can be restored.'
