#!/usr/bin/env bash
# War-Forge server installer for Ubuntu 24.04 / 26.04 (x86_64).
#
#   sudo ./install.sh                      interactive
#   sudo WF_DOMAIN=… WF_ADMIN_EMAIL=… WF_ADMIN_PASSWORD=… WF_ADMIN_NAME=… ./install.sh --non-interactive
#
# Optional e-mail (SMTP): WF_SMTP_HOST, WF_SMTP_PORT, WF_SMTP_SECURE (true|false), WF_SMTP_USER,
# WF_SMTP_PASSWORD, WF_SMTP_FROM.
# Test options: --prefix <dir> (install everything below <dir>), --skip-system (no users, systemd, firewall).
#
# Re-running is safe: existing config, data and edited game modes are kept.
set -euo pipefail

INTERACTIVE=1
SKIP_SYSTEM=0
PREFIX=""
while [ $# -gt 0 ]; do
  case "$1" in
    --non-interactive) INTERACTIVE=0 ;;
    --skip-system) SKIP_SYSTEM=1 ;;
    --prefix) PREFIX="${2:?--prefix needs a folder}"; shift ;;
    -h | --help) sed -n '2,13p' "$0"; exit 0 ;;
    *) echo "Unknown option: $1" >&2; exit 2 ;;
  esac
  shift
done

PKG="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
OPT="$PREFIX/opt/warforge"
DATA="$PREFIX/var/lib/warforge"
ETC="$PREFIX/etc/warforge"
UNITS="$PREFIX/etc/systemd/system"
BIN="$PREFIX/usr/local/bin/warforge"
PORT=8080
VERSION="$(cat "$PKG/VERSION" 2>/dev/null || echo unknown)"

say() { printf '\033[1;31m==>\033[0m %s\n' "$*"; }
die() { printf '\033[1;31mError:\033[0m %s\n' "$*" >&2; exit 1; }
ask() { # ask <variable> <question> [default] [secret]
  local var="$1" q="$2" def="${3:-}" secret="${4:-}" val=""
  if [ -n "${!var:-}" ]; then return; fi
  [ "$INTERACTIVE" = 1 ] || return 0
  if [ -n "$secret" ]; then read -r -s -p "$q: " val; echo; else read -r -p "$q${def:+ [$def]}: " val; fi
  printf -v "$var" '%s' "${val:-$def}"
}
fill() { # fill <template> <target>: replaces @PLACEHOLDERS@
  sed -e "s|@OPT@|$OPT|g" -e "s|@DATA@|$DATA|g" -e "s|@ETC@|$ETC|g" -e "s|@BIN@|$BIN|g" -e "s|@PORT@|$PORT|g" \
    -e "s|@PUBLIC_URL@|${PUBLIC_URL:-}|g" -e "s|@SITE@|${SITE:-}|g" -e "s|@ACME_EMAIL@|${ACME_EMAIL:-}|g" -e "s|@PREFIX@|$PREFIX|g" \
    -e "s|@VERSION@|$VERSION|g" "$1" > "$2"
}
cli() { "$OPT/bin/node" --disable-warning=ExperimentalWarning "$OPT/app/cli.js" "$@" --config "$ETC/config.yaml"; }

say "War-Forge server installer (version $VERSION)"

# ---------- checks ----------
for f in bin/node bin/caddy app/server.js app/cli.js app/public/index.html installer/warforge; do
  [ -e "$PKG/$f" ] || die "The package is incomplete: $f is missing. Download it again."
done
if [ "$SKIP_SYSTEM" = 0 ]; then
  [ "$(id -u)" = 0 ] || die "Please run with sudo: sudo ./install.sh"
  [ "$(uname -m)" = "x86_64" ] || die "This package is for x86_64 (amd64) servers."
  if [ -r /etc/os-release ]; then
    # shellcheck disable=SC1091
    . /etc/os-release
    [ "${ID:-}" = "ubuntu" ] || say "Warning: tested on Ubuntu, found ${PRETTY_NAME:-unknown}. Continuing."
  fi
  for p in 80 443; do
    if grep -q . <<< "$(ss -ltnH "sport = :$p" 2>/dev/null)" && ! systemctl is-active --quiet warforge-caddy; then
      die "Port $p is already in use by another program (for example nginx or apache). Stop it first."
    fi
  done
fi

# ---------- questions ----------
EXISTING_CONFIG=0
[ -f "$ETC/config.yaml" ] && EXISTING_CONFIG=1
if [ "$EXISTING_CONFIG" = 1 ]; then
  say "Existing installation found — keeping config.yaml and all data."
  PUBLIC_URL="$(grep -E '^\s*publicUrl:' "$ETC/config.yaml" | head -1 | sed -E 's/^\s*publicUrl:\s*//; s/["'\'']//g')"
  WF_DOMAIN="${WF_DOMAIN:-$(printf '%s' "$PUBLIC_URL" | sed -E 's#^https?://##; s#/.*$##')}"
else
  ask WF_DOMAIN "Domain for War-Forge (e.g. campaign.example.com; leave empty to use the server IP without HTTPS)"
fi
WF_DOMAIN="${WF_DOMAIN:-}"
if [ -n "$WF_DOMAIN" ] && ! grep -Eq '^([A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}$' <<< "$WF_DOMAIN"; then
  die "\"$WF_DOMAIN\" is not a valid domain name."
fi
if [ -n "$WF_DOMAIN" ]; then
  SITE="$WF_DOMAIN"
  PUBLIC_URL="https://$WF_DOMAIN"
else
  [ "$INTERACTIVE" = 1 ] || [ "$EXISTING_CONFIG" = 1 ] || die "WF_DOMAIN is required with --non-interactive."
  SITE=":80"
  IP="$(hostname -I 2>/dev/null | awk '{print $1}')"
  PUBLIC_URL="${PUBLIC_URL:-http://${IP:-localhost}}"
fi

ADMIN_MARKER="$DATA/.admin-created"
if [ ! -f "$ADMIN_MARKER" ]; then
  ask WF_ADMIN_NAME "Admin display name" "Admin"
  ask WF_ADMIN_EMAIL "Admin e-mail"
  ask WF_ADMIN_PASSWORD "Admin password (at least 8 characters)" "" secret
  [ -n "${WF_ADMIN_EMAIL:-}" ] || die "WF_ADMIN_EMAIL is required."
  ADMIN_PW="${WF_ADMIN_PASSWORD:-}"
  [ "${#ADMIN_PW}" -ge 8 ] || die "The admin password needs at least 8 characters."
  WF_ADMIN_NAME="${WF_ADMIN_NAME:-Admin}"
fi
ACME_EMAIL="${WF_ADMIN_EMAIL:-admin@${WF_DOMAIN:-localhost}}"

if [ "$INTERACTIVE" = 1 ] && [ -z "${WF_SMTP_HOST:-}" ] && [ "$EXISTING_CONFIG" = 0 ]; then
  read -r -p "Set up e-mail (SMTP) for password resets now? [y/N]: " yn
  if [ "${yn,,}" = "y" ]; then
    ask WF_SMTP_HOST "SMTP host (e.g. smtp.example.com)"
    ask WF_SMTP_PORT "SMTP port (465 = SSL, 587 = STARTTLS)" "587"
    ask WF_SMTP_USER "SMTP user name"
    ask WF_SMTP_PASSWORD "SMTP password" "" secret
    ask WF_SMTP_FROM "Sender (e.g. War-Forge <noreply@example.com>)" "War-Forge <${WF_SMTP_USER:-noreply@localhost}>"
  fi
fi

# ---------- system user ----------
if [ "$SKIP_SYSTEM" = 0 ] && ! id warforge > /dev/null 2>&1; then
  say "Creating system user warforge"
  useradd --system --home-dir "$DATA" --shell /usr/sbin/nologin warforge
fi

# ---------- files ----------
say "Installing files to $OPT"
mkdir -p "$OPT" "$DATA/backups" "$ETC" "$UNITS" "$(dirname "$BIN")"
rm -rf "$OPT/bin.new" "$OPT/app.new" "$OPT/installer.new"
cp -R "$PKG/bin" "$OPT/bin.new"
cp -R "$PKG/app" "$OPT/app.new"
cp -R "$PKG/installer" "$OPT/installer.new"
for d in bin app installer; do rm -rf "${OPT:?}/$d"; mv "$OPT/$d.new" "$OPT/$d"; done
cp "$PKG/VERSION" "$OPT/VERSION"

# Game modes: the editable copy is never overwritten; modes-default always holds the shipped version.
rm -rf "$OPT/modes-default"
cp -R "$PKG/modes" "$OPT/modes-default"
mkdir -p "$OPT/modes"
for dir in "$PKG"/modes/*/; do
  name="$(basename "$dir")"
  [ -d "$OPT/modes/$name" ] || cp -R "$dir" "$OPT/modes/$name"
  # Archived versions are not for editing: always the shipped ones (0.12.0).
  if [ -d "$dir/versions" ]; then rm -rf "$OPT/modes/$name/versions"; cp -R "$dir/versions" "$OPT/modes/$name/versions"; fi
done

# ---------- config ----------
if [ "$EXISTING_CONFIG" = 0 ]; then
  say "Writing $ETC/config.yaml"
  fill "$OPT/installer/config.example.yaml" "$ETC/config.yaml"
fi
chmod 640 "$ETC/config.yaml"
if [ ! -f "$ETC/Caddyfile" ]; then
  fill "$OPT/installer/Caddyfile.tmpl" "$ETC/Caddyfile"
fi
if [ -n "${WF_SMTP_HOST:-}" ]; then
  say "Saving e-mail settings"
  printf '%s\n' "${WF_SMTP_PASSWORD:-}" | cli configure-mail --host "$WF_SMTP_HOST" --port "${WF_SMTP_PORT:-587}" --secure "${WF_SMTP_SECURE:-$([ "${WF_SMTP_PORT:-587}" = 465 ] && echo true || echo false)}" \
    --user "${WF_SMTP_USER:-}" --password-stdin --from "${WF_SMTP_FROM:-War-Forge <${WF_SMTP_USER:-noreply@localhost}>}" > /dev/null
fi

# ---------- admin ----------
if [ ! -f "$ADMIN_MARKER" ]; then
  say "Creating admin account $WF_ADMIN_EMAIL"
  printf '%s\n' "$WF_ADMIN_PASSWORD" | cli create-admin --email "$WF_ADMIN_EMAIL" --password-stdin --name "$WF_ADMIN_NAME" > /dev/null
  date -u +%FT%TZ > "$ADMIN_MARKER"
fi

# ---------- command + services ----------
fill "$OPT/installer/warforge" "$BIN"
chmod 755 "$BIN"
for unit in warforge.service warforge-caddy.service warforge-backup.service warforge-backup.timer; do
  fill "$OPT/installer/$unit" "$UNITS/$unit"
done

if [ "$SKIP_SYSTEM" = 0 ]; then
  chown -R warforge:warforge "$DATA"
  chown root:warforge "$ETC/config.yaml" "$ETC/Caddyfile"
  chmod 640 "$ETC/Caddyfile"
  say "Starting services"
  systemctl daemon-reload
  systemctl enable --now warforge.service warforge-caddy.service warforge-backup.timer > /dev/null
  systemctl restart warforge.service warforge-caddy.service

  if command -v ufw > /dev/null; then
    say "Firewall: allowing SSH (22), HTTP (80) and HTTPS (443)"
    ufw allow 22/tcp > /dev/null
    ufw allow 80/tcp > /dev/null
    ufw allow 443/tcp > /dev/null
    if ! grep -q "Status: active" <<< "$(ufw status)"; then ufw --force enable > /dev/null; fi
  fi

  say "Waiting for the server"
  ok=0
  for _ in $(seq 1 30); do
    if curl -fsS "http://127.0.0.1:$PORT/api/v1/health" > /dev/null 2>&1; then ok=1; break; fi
    sleep 1
  done
  [ "$ok" = 1 ] || die "The server did not start. See: sudo warforge logs"
fi

cat <<DONE

  War-Forge $VERSION is installed.

  Open:            $PUBLIC_URL
  Admin:           ${WF_ADMIN_EMAIL:-(unchanged)}
  Edit game modes: $OPT/modes   (check with: sudo warforge validate-modes)
  E-mail setup:    sudo warforge configure-mail
  Status / logs:   sudo warforge status   |   sudo warforge logs
  Backups:         daily at 03:30 in $DATA/backups (last 14 kept)

DONE
if [ -n "$WF_DOMAIN" ] && [ "$SKIP_SYSTEM" = 0 ]; then
  echo "  HTTPS: the certificate is requested automatically once the DNS record of $WF_DOMAIN points to this server."
fi
