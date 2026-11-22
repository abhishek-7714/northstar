#!/bin/sh
# Hosts such as Render mount persistent disks root-owned. Fix ownership, then drop to the unprivileged user.
mkdir -p /app/.data
chown -R node:node /app/.data 2>/dev/null || true
# One-shot engine reset: set NORTHSTAR_RESET_ENGINE_DB=<any new value> to back up and clear the news database on the next boot.
# Human decisions (state.json) are untouched. The marker stops it repeating on later restarts, so remove the variable afterwards.
if [ -n "$NORTHSTAR_RESET_ENGINE_DB" ] && [ "$(cat /app/.data/.reset-marker 2>/dev/null)" != "$NORTHSTAR_RESET_ENGINE_DB" ]; then
  B="/app/.data/backup-$(date -u +%Y%m%dT%H%M%SZ)"
  mkdir -p "$B" && cp /app/.data/northstar.db* "$B"/ 2>/dev/null
  rm -f /app/.data/northstar.db /app/.data/northstar.db-shm /app/.data/northstar.db-wal
  echo "$NORTHSTAR_RESET_ENGINE_DB" > /app/.data/.reset-marker
  chown -R node:node /app/.data 2>/dev/null || true
  echo "[northstar] engine DB reset; previous database backed up to $B"
fi
exec runuser -u node -- node server.js
