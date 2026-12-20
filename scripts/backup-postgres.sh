#!/usr/bin/env bash
set -euo pipefail

if [[ -z "${DATABASE_URL:-}" ]]; then
  echo "DATABASE_URL is required" >&2
  exit 1
fi

BACKUP_DIR="${BACKUP_DIR:-./backups}"
mkdir -p "$BACKUP_DIR"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
OUT="$BACKUP_DIR/blackclover-$STAMP.dump"

if ! command -v pg_dump >/dev/null 2>&1; then
  echo "pg_dump was not found. Install PostgreSQL client tools first." >&2
  exit 1
fi

pg_dump --format=custom --no-owner --no-acl "$DATABASE_URL" --file "$OUT"
echo "Backup created: $OUT"
