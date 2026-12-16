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
printf '#!/bin/sh\nexec "%s" "$@"\n' "$(command -v node)" > "$PKG/bin/node" && chmod 755 "$PKG/bin/node"
printf '#!/bin/sh\necho "caddy (test stub)"\n' > "$PKG/bin/caddy" && chmod 755 "$PKG/bin/caddy"
cp "$ROOT/apps/server/dist/server.js" "$ROOT/apps/server/dist/cli.js" "$PKG/app/"
echo '<!doctype html><title>War-Forge</title>' > "$PKG/app/public/index.html"
for dir in "$ROOT"/modes/*/; do
  [ -f "$dir/mode.yaml" ] || continue
  mkdir -p "$PKG/modes/$(basename "$dir")"
  cp "$dir"*.yaml "$PKG/modes/$(basename "$dir")/"
  for v in "$dir"versions/*/; do
    [ -f "$v/mode.yaml" ] || continue
    mkdir -p "$PKG/modes/$(basename "$dir")/versions/$(basename "$v")"
    cp "$v"*.yaml "$PKG/modes/$(basename "$dir")/versions/$(basename "$v")/"
  done
done
cp -R "$ROOT/installer/server" "$PKG/installer"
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
# 0.12.0: archived mode versions are installed next to the newest one.
for v in "$PKG"/modes/*/versions/*/; do
  rel="${v#"$PKG"/modes/}"
  [ -f "$PREFIX/opt/warforge/modes/$rel/mode.yaml" ] || fail "archived version $rel not installed"
done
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
grep -q "0.0.0-test" <<< "$("$PREFIX/usr/local/bin/warforge" version)" || fail "warforge version"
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

echo "==> update renders units and the command, adds new modes, keeps edits"
NEWPKG="$TMP/pkg2/warforge-server"
mkdir -p "$TMP/pkg2"
cp -R "$PKG" "$NEWPKG"
echo "0.0.1-test" > "$NEWPKG/VERSION"
echo "# rendered by 0.0.1-test" >> "$NEWPKG/installer/warforge.service"
echo "# command of 0.0.1-test" >> "$NEWPKG/installer/warforge"
echo "# update script of 0.0.1-test" >> "$NEWPKG/installer/update.sh"
mkdir -p "$NEWPKG/modes/zz-test-mode"
cp "$PKG"/modes/crowns-and-blades/*.yaml "$NEWPKG/modes/zz-test-mode/"
sed -i 's/^id: crowns-and-blades/id: zz-test-mode/' "$NEWPKG/modes/zz-test-mode/mode.yaml"
tar -czf "$TMP/update.tar.gz" -C "$TMP/pkg2" warforge-server
bash "$PREFIX/opt/warforge/installer/update.sh" "$TMP/update.tar.gz" --prefix "$PREFIX" --skip-system > "$TMP/update.log" 2>&1 || { cat "$TMP/update.log"; fail "update exited with an error"; }
UNIT="$PREFIX/etc/systemd/system/warforge.service"
[ "$(cat "$PREFIX/opt/warforge/VERSION")" = "0.0.1-test" ] || fail "VERSION not updated"
grep -q "# rendered by 0.0.1-test" "$UNIT" || fail "update did not render the service unit"
grep -q "$PREFIX/opt/warforge/app/server.js" "$UNIT" || fail "update left placeholders in the service unit"
grep -q "# command of 0.0.1-test" "$PREFIX/usr/local/bin/warforge" || fail "update did not render the warforge command"
grep -q "# update script of 0.0.1-test" "$PREFIX/opt/warforge/installer/update.sh" || fail "update did not install the new update script"
grep -q "# my house rule" "$RULES" || fail "update overwrote edited rules.yaml"
[ -f "$PREFIX/opt/warforge/modes/zz-test-mode/mode.yaml" ] || fail "update did not add the new mode"
for v in "$PKG"/modes/*/versions/*/; do
  rel="${v#"$PKG"/modes/}"
  cmp -s "$v/mode.yaml" "$PREFIX/opt/warforge/modes/$rel/mode.yaml" || fail "update did not keep the shipped archived version $rel"
done
if ls "$PREFIX"/etc/systemd/system/*.prev "$PREFIX"/usr/local/bin/*.prev > /dev/null 2>&1; then fail "update left .prev files"; fi
grep -q "0.0.1-test" <<< "$("$PREFIX/usr/local/bin/warforge" version)" || fail "warforge version after update"
[ "$(grep -c "Updating" "$TMP/update.log")" = 1 ] || fail "the update ran more than once"
"$PREFIX/usr/local/bin/warforge" validate-modes > "$TMP/validate.log" 2>&1 || { cat "$TMP/validate.log"; fail "warforge validate-modes after update"; }

echo "PASS: installer"
