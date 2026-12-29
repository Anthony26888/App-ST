#!/bin/sh
set -e

# Đồng bộ node_modules khi package-lock.json thay đổi (tránh volume cũ thiếu module mới)
MARKER="/app/node_modules/.deps-lock-hash"
if [ -f /app/package-lock.json ]; then
  HASH=$(sha256sum /app/package-lock.json | awk '{print $1}')
  CURRENT=""
  if [ -f "$MARKER" ]; then
    CURRENT=$(cat "$MARKER" 2>/dev/null || true)
  fi
  if [ "$CURRENT" != "$HASH" ]; then
    echo "[entrypoint] package-lock.json thay đổi -> cài lại node_modules..."
    npm install
    echo "$HASH" > "$MARKER"
  fi
fi

exec "$@"
