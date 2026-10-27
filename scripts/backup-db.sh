#!/usr/bin/env bash
set -euo pipefail

# Glome Automated MongoDB Backup Script (INF-008)
# Performs mongodump with gzip compression, timestamps, and 7-day archive rotation.

BACKUP_DIR="${BACKUP_DIR:-/var/backups/glome}"
MONGO_URI="${MONGO_URI:-mongodb://127.0.0.1:27019/glome}"
DATE=$(date +"%Y%m%d_%H%M%S")
ARCHIVE_NAME="glome_backup_${DATE}.gz"
RETENTION_DAYS="${RETENTION_DAYS:-7}"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR" 2>/dev/null || true

echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Starting Glome MongoDB backup..."

if command -v mongodump >/dev/null 2>&1; then
  mongodump --uri="$MONGO_URI" --archive="${BACKUP_DIR}/${ARCHIVE_NAME}" --gzip
  echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Backup saved to: ${BACKUP_DIR}/${ARCHIVE_NAME}"
elif command -v docker >/dev/null 2>&1 && docker ps --format '{{.Names}}' | grep -q "^glome-mongo$"; then
  docker exec glome-mongo mongodump --uri="$MONGO_URI" --archive="/tmp/${ARCHIVE_NAME}" --gzip
  docker cp "glome-mongo:/tmp/${ARCHIVE_NAME}" "${BACKUP_DIR}/${ARCHIVE_NAME}"
  docker exec glome-mongo rm -f "/tmp/${ARCHIVE_NAME}"
  echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Docker backup saved to: ${BACKUP_DIR}/${ARCHIVE_NAME}"
else
  echo "[!] Error: Neither host mongodump nor running glome-mongo container was found." >&2
  exit 1
fi

# Rotate backups older than retention threshold
echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Purging backups older than ${RETENTION_DAYS} days..."
find "$BACKUP_DIR" -name "glome_backup_*.gz" -type f -mtime +"$RETENTION_DAYS" -exec rm -f {} + 2>/dev/null || true

echo "[$(date -u +"%Y-%m-%dT%H:%M:%SZ")] Backup and rotation complete."
