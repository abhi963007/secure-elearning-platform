#!/usr/bin/env bash
# Nightly PostgreSQL backup with 14-day retention.
# Cron (as the deploy user):  15 2 * * *  /opt/elearning/deploy/backup.sh >> /var/log/elearning-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."
DEST="deploy/backups"
mkdir -p "$DEST"
STAMP=$(date +%Y-%m-%d_%H%M)
docker compose exec -T postgres sh -c 'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" --format=custom --no-owner' > "$DEST/elearn_$STAMP.dump"
find "$DEST" -name 'elearn_*.dump' -mtime +14 -delete
echo "[backup] wrote $DEST/elearn_$STAMP.dump"
# Restore: docker compose exec -T postgres pg_restore -U elearn -d elearn --clean < deploy/backups/<file>.dump
