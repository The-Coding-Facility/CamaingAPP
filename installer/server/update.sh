#!/usr/bin/env bash
# Installs a new War-Forge server package: sudo warforge update warforge-server-linux-x64.tar.gz
# Makes a backup first, keeps config, data and edited game modes, and rolls back if the new version does not start.
set -euo pipefail

PKG_FILE="${1:?Usage: update.sh <warforge-server-linux-x64.tar.gz>}"
OPT=/opt/warforge
DATA=/var/lib/warforge
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
say() { printf '\033[1;31m==>\033[0m %s\n' "$*"; }

[ "$(id -u)" = 0 ] || { echo "Please run with sudo." >&2; exit 1; }
tar -xzf "$PKG_FILE" -C "$TMP"
NEW="$TMP/warforge-server"
[ -f "$NEW/app/server.js" ] || { echo "This is not a War-Forge server package." >&2; exit 1; }
say "Updating $(cat "$OPT/VERSION" 2>/dev/null || echo '?') → $(cat "$NEW/VERSION")"

say "Backup"
/usr/local/bin/warforge backup

say "Replacing program files"
systemctl stop warforge
rm -rf "$OPT"/{bin,app,installer}.prev
for d in bin app installer; do mv "$OPT/$d" "$OPT/$d.prev"; cp -r "$NEW/$d" "$OPT/$d"; done
cp "$OPT/VERSION" "$OPT/VERSION.prev" 2>/dev/null || true
cp "$NEW/VERSION" "$OPT/VERSION"
rm -rf "$OPT/modes-default"
cp -r "$NEW/modes" "$OPT/modes-default"
for dir in "$NEW"/modes/*/; do
  name="$(basename "$dir")"
  [ -d "$OPT/modes/$name" ] || cp -r "$dir" "$OPT/modes/$name"
done

systemctl start warforge
ok=0
for _ in $(seq 1 30); do
  if curl -fsS http://127.0.0.1:8080/api/v1/health > /dev/null 2>&1; then ok=1; break; fi
  sleep 1
done
if [ "$ok" != 1 ]; then
  say "The new version did not start — rolling back"
  systemctl stop warforge
  for d in bin app installer; do rm -rf "${OPT:?}/$d"; mv "$OPT/$d.prev" "$OPT/$d"; done
  mv "$OPT/VERSION.prev" "$OPT/VERSION" 2>/dev/null || true
  systemctl start warforge
  echo "Rolled back. Logs: sudo warforge logs" >&2
  exit 1
fi
systemctl restart warforge-caddy
rm -rf "$OPT"/{bin,app,installer}.prev "$OPT/VERSION.prev"
say "Done. Changed game modes? Compare $OPT/modes with $OPT/modes-default."
echo "Database backups: $DATA/backups"
