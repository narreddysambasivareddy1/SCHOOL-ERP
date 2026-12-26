#!/usr/bin/env bash
# School ERP deployment helper for Linux servers (cloud VM or on-prem).
# Usage: scripts/deploy.sh install | upgrade | backup | restore <file> | status
# It never edits or deletes .env, never pushes anything, and never drops a database.
set -euo pipefail

cd "$(dirname "$0")/.."
BACKUP_DIR="${BACKUP_DIR:-$HOME/school-erp-backups}"
COMPOSE="docker compose"

need_env() {
  if [ ! -f .env ]; then
    echo "Missing .env. Copy .env.example to .env and fill in POSTGRES_PASSWORD and JWT_SECRET first." >&2
    exit 1
  fi
}

load_env() {
  # Read only the keys we need; values are never printed.
  POSTGRES_USER="$(grep -E '^POSTGRES_USER=' .env | cut -d= -f2- || true)"; POSTGRES_USER="${POSTGRES_USER:-schoolerp}"
  POSTGRES_DB="$(grep -E '^POSTGRES_DB=' .env | cut -d= -f2- || true)"; POSTGRES_DB="${POSTGRES_DB:-schoolerp}"
}

backup() {
  need_env; load_env
  mkdir -p "$BACKUP_DIR"
  local out="$BACKUP_DIR/schoolerp-$(date +%Y-%m-%d_%H%M%S).dump"
  $COMPOSE exec -T db pg_dump -U "$POSTGRES_USER" -Fc "$POSTGRES_DB" > "$out"
  [ -s "$out" ] || { echo "Backup is empty; stopping." >&2; rm -f "$out"; exit 1; }
  echo "Database backup written to $out"
  # Uploaded files live in the uploads volume; copy them too.
  local files="$BACKUP_DIR/uploads-$(date +%Y-%m-%d_%H%M%S).tar.gz"
  $COMPOSE exec -T api tar -czf - -C /app private-uploads > "$files" 2>/dev/null || echo "No uploads to back up yet."
  echo "Keep these files off this server as well (another disk, share or cloud bucket)."
}

case "${1:-}" in
  install)
    need_env
    $COMPOSE up -d --build
    echo "Started. The first start creates the tables and demo data. Check: scripts/deploy.sh status"
    ;;
  upgrade)
    need_env
    backup
    git pull --ff-only
    $COMPOSE up -d --build api frontend
    $COMPOSE restart nginx || true
    echo "Upgraded. Database changes are applied automatically when the API starts."
    ;;
  backup)
    backup
    ;;
  restore)
    need_env; load_env
    file="${2:?Give the .dump file to restore}"
    [ -f "$file" ] || { echo "No such file: $file" >&2; exit 1; }
    echo "Restore replaces data in the running database with the contents of $file."
    read -r -p "Type RESTORE to continue: " answer
    [ "$answer" = "RESTORE" ] || { echo "Cancelled."; exit 1; }
    backup
    $COMPOSE exec -T db pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --clean --if-exists --no-owner < "$file"
    $COMPOSE restart api
    ;;
  status)
    $COMPOSE ps
    ;;
  *)
    echo "Usage: scripts/deploy.sh install | upgrade | backup | restore <file> | status"
    exit 1
    ;;
esac
