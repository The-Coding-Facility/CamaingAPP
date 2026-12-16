#!/usr/bin/env bash
# Installs a new War-Forge server package: sudo warforge update warforge-server-linux-x64.tar.gz
# Makes a backup first, keeps config, data and edited game modes, renders the systemd units and the
# warforge command from the new package (0.10.0), and rolls back if the new version does not start.
# Test options: --prefix <dir> (an installation below <dir>), --skip-system (no systemctl, no health check).
set -euo pipefail

PKG_FILE="${1:?Usage: update.sh <warforge-server-linux-x64.tar.gz>}"
shift
PREFIX=""
SKIP_SYSTEM=0
while [ $# -gt 0 ]; do
  case "$1" in
    --prefix) PREFIX="${2:?--prefix needs a folder}"; shift ;;
    --skip-system) SKIP_SYSTEM=1 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done
OPT="$PREFIX/opt/warforge"
DATA="$PREFIX/var/lib/warforge"
ETC="$PREFIX/etc/warforge"
UNITS="$PREFIX/etc/systemd/system"
BIN="$PREFIX/usr/local/bin/warforge"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
say() { printf '\033[1;31m==>\033[0m %s\n' "$*"; }
system() { [ "$SKIP_SYSTEM" = 1 ] || "$@"; }
fill() { # fill <template> <target>: the placeholders of the command and the units (see install.sh)
  sed -e "s|@OPT@|$OPT|g" -e "s|@DATA@|$DATA|g" -e "s|@ETC@|$ETC|g" -e "s|@BIN@|$BIN|g" -e "s|@PREFIX@|$PREFIX|g" "$1" > "$2"
}

[ "$SKIP_SYSTEM" = 1 ] || [ "$(id -u)" = 0 ] || { echo "Please run with sudo." >&2; exit 1; }
tar -xzf "$PKG_FILE" -C "$TMP"
NEW="$TMP/warforge-server"
[ -f "$NEW/app/server.js" ] || { echo "This is not a War-Forge server package." >&2; exit 1; }

# The new package's own update script knows what the new version needs: let it do the work.
if [ -z "${WF_UPDATE_FROM_PACKAGE:-}" ] && [ -f "$NEW/installer/update.sh" ] && ! cmp -s "$NEW/installer/update.sh" "${BASH_SOURCE[0]}"; then
  NEXT="$(mktemp --suffix=-warforge-update.sh)"
  cp "$NEW/installer/update.sh" "$NEXT"
  rm -rf "$TMP"
  trap - EXIT
  args=("$PKG_FILE")
  [ -n "$PREFIX" ] && args+=(--prefix "$PREFIX")
  [ "$SKIP_SYSTEM" = 1 ] && args+=(--skip-system)
  WF_UPDATE_FROM_PACKAGE=1 exec bash "$NEXT" "${args[@]}"
fi
[ -n "${WF_UPDATE_FROM_PACKAGE:-}" ] && rm -f "${BASH_SOURCE[0]}"

say "Updating $(cat "$OPT/VERSION" 2>/dev/null || echo '?') → $(cat "$NEW/VERSION")"

say "Backup"
"$BIN" backup

say "Replacing program files"
system systemctl stop warforge
rm -rf "$OPT"/{bin,app,installer}.prev "$BIN.prev"
for d in bin app installer; do mv "$OPT/$d" "$OPT/$d.prev"; cp -R "$NEW/$d" "$OPT/$d"; done
cp "$OPT/VERSION" "$OPT/VERSION.prev" 2>/dev/null || true
cp "$NEW/VERSION" "$OPT/VERSION"
rm -rf "$OPT/modes-default"
cp -R "$NEW/modes" "$OPT/modes-default"
for dir in "$NEW"/modes/*/; do
  name="$(basename "$dir")"
  [ -d "$OPT/modes/$name" ] || cp -R "$dir" "$OPT/modes/$name"
  # Archived versions are not for editing: always the shipped ones (0.12.0).
  if [ -d "$dir/versions" ]; then rm -rf "$OPT/modes/$name/versions"; cp -R "$dir/versions" "$OPT/modes/$name/versions"; fi
done

say "Service files and the warforge command"
mkdir -p "$UNITS"
for unit in warforge.service warforge-caddy.service warforge-backup.service warforge-backup.timer; do
  [ -f "$UNITS/$unit" ] && cp "$UNITS/$unit" "$UNITS/$unit.prev"
  fill "$OPT/installer/$unit" "$UNITS/$unit"
done
cp "$BIN" "$BIN.prev"
fill "$OPT/installer/warforge" "$BIN"
chmod 755 "$BIN"
system systemctl daemon-reload

ok=1
if [ "$SKIP_SYSTEM" = 0 ]; then
  systemctl start warforge
  ok=0
  for _ in $(seq 1 30); do
    if curl -fsS http://127.0.0.1:8080/api/v1/health > /dev/null 2>&1; then ok=1; break; fi
    sleep 1
  done
fi
if [ "$ok" != 1 ]; then
  say "The new version did not start — rolling back"
  systemctl stop warforge
  for d in bin app installer; do rm -rf "${OPT:?}/$d"; mv "$OPT/$d.prev" "$OPT/$d"; done
  for unit in warforge.service warforge-caddy.service warforge-backup.service warforge-backup.timer; do
    [ -f "$UNITS/$unit.prev" ] && mv "$UNITS/$unit.prev" "$UNITS/$unit"
  done
  mv "$BIN.prev" "$BIN"
  mv "$OPT/VERSION.prev" "$OPT/VERSION" 2>/dev/null || true
  systemctl daemon-reload
  systemctl start warforge
  echo "Rolled back. Logs: sudo warforge logs" >&2
  exit 1
fi
system systemctl restart warforge-caddy
rm -rf "$OPT"/{bin,app,installer}.prev "$OPT/VERSION.prev" "$BIN.prev" "$UNITS"/*.prev
say "Done. Changed game modes? Compare $OPT/modes with $OPT/modes-default."
echo "Database backups: $DATA/backups"
