#!/usr/bin/env bash
# Runs the server installer into a temporary prefix (no systemd, no users, no firewall)
# and checks the result. Usage: bash installer/server/test-install.sh
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
fail() { echo "FAIL: $*" >&2; exit 1; }

# Build the parts a release package contains, then lay them out like the package.
(cd "$ROOT" && npm run build -w apps/server > /dev/null)
PKG="$TMP/pkg/warforge-server"
mkdir -p "$PKG/bin" "$PKG/app/public" "$PKG/modes"
ln -s "$(command -v node)" "$PKG/bin/node"
printf '#!/bin/sh\necho "caddy (test stub)"\n' > "$PKG/bin/caddy" && chmod 755 "$PKG/bin/caddy"
cp "$ROOT/apps/server/dist/server.js" "$ROOT/apps/server/dist/cli.js" "$PKG/app/"
echo '<!doctype html><title>War-Forge</title>' > "$PKG/app/public/index.html"
for dir in "$ROOT"/modes/*/; do
  [ -f "$dir/mode.yaml" ] || continue
  mkdir -p "$PKG/modes/$(basename "$dir")"
  cp "$dir"*.yaml "$PKG/modes/$(basename "$dir")/"
done
cp -r "$ROOT/installer/server" "$PKG/installer"
echo "0.0.0-test" > "$PKG/VERSION"

PREFIX="$TMP/root"
run_install() {
  WF_DOMAIN=campaign.example.com WF_ADMIN_EMAIL=boss@example.com WF_ADMIN_PASSWORD='a long admin secret' WF_ADMIN_NAME=Boss \
    bash "$PKG/installer/install.sh" --non-interactive --skip-system --prefix "$PREFIX" > "$TMP/install.log" 2>&1 || { cat "$TMP/install.log"; fail "installer exited with an error"; }
}

echo "==> first install"
run_install
CONFIG="$PREFIX/etc/warforge/config.yaml"
[ -f "$CONFIG" ] || fail "config.yaml missing"
grep -q "publicUrl: https://campaign.example.com" "$CONFIG" || fail "publicUrl not set"
grep -q "campaign.example.com {" "$PREFIX/etc/warforge/Caddyfile" || fail "Caddyfile has no site block"
RULES="$PREFIX/opt/warforge/modes/crowns-and-blades/rules.yaml"
[ -f "$RULES" ] || fail "modes not installed"
[ -f "$PREFIX/opt/warforge/modes-default/crowns-and-blades/rules.yaml" ] || fail "modes-default missing"
[ -x "$PREFIX/usr/local/bin/warforge" ] || fail "warforge command missing"
[ -f "$PREFIX/etc/systemd/system/warforge.service" ] || fail "service unit missing"
grep -q "$PREFIX/opt/warforge/app/server.js" "$PREFIX/etc/systemd/system/warforge.service" || fail "service unit paths not filled in"
grep -q "OnCalendar=\*-\*-\* 03:30:00" "$PREFIX/etc/systemd/system/warforge-backup.timer" || fail "backup timer not daily 03:30"
[ "$(stat -c %a "$CONFIG")" = "640" ] || fail "config.yaml must be mode 640"

ADMINS="$(node -e '
  const { DatabaseSync } = require("node:sqlite");
  const db = new DatabaseSync(process.argv[1]);
  console.log(db.prepare("SELECT count(*) AS n FROM users WHERE role = ? AND email = ?").get("admin", "boss@example.com").n);
' "$PREFIX/var/lib/warforge/warforge.db" 2>/dev/null)"
[ "$ADMINS" = "1" ] || fail "admin account not created"

echo "==> wrapper commands"
"$PREFIX/usr/local/bin/warforge" version | grep -q "0.0.0-test" || fail "warforge version"
"$PREFIX/usr/local/bin/warforge" validate-modes > /dev/null || fail "warforge validate-modes"
"$PREFIX/usr/local/bin/warforge" backup > /dev/null || fail "warforge backup"
ls "$PREFIX"/var/lib/warforge/backups/warforge-*.db > /dev/null 2>&1 || fail "no backup file written"

echo "==> second install keeps config, data and edited modes"
echo "# my house rule" >> "$RULES"
echo "# my config note" >> "$CONFIG"
run_install
grep -q "# my house rule" "$RULES" || fail "edited rules.yaml was overwritten"
grep -q "# my config note" "$CONFIG" || fail "config.yaml was overwritten"
[ -f "$PREFIX/var/lib/warforge/warforge.db" ] || fail "database lost"

echo "PASS: installer"
