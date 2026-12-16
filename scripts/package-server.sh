#!/usr/bin/env bash
# Builds the self-contained Linux server package:
#   warforge-server/
#     bin/node      Node.js 24 LTS (linux-x64), resolved from nodejs.org/dist/index.json
#     bin/caddy     Caddy web server (HTTPS), pinned release
#     app/          server.js, cli.js, public/ (web app)
#     modes/        editable game modes (YAML)
#     installer/    install.sh, update.sh, warforge command, service and config templates
#     install.sh    shortcut for installer/install.sh
#     VERSION
# Output: dist/warforge-server-linux-x64.tar.gz
set -euo pipefail

CADDY_VERSION="2.10.2"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

VERSION="$(node -p "require('./package.json').version")"
OUT="$ROOT/dist/warforge-server"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

echo "==> Building web app and server (version $VERSION)"
npm run build -w apps/client
npm run build -w apps/server

rm -rf "$OUT" "$ROOT/dist/warforge-server-linux-x64.tar.gz"
mkdir -p "$OUT/bin" "$OUT/app" "$OUT/modes"

echo "==> Downloading Node.js 24 LTS"
NODE_VERSION="$(curl -fsSL https://nodejs.org/dist/index.json | node -e '
  let s = ""; process.stdin.on("data", (d) => (s += d)).on("end", () => {
    const v = JSON.parse(s).find((r) => r.version.startsWith("v24."));
    if (!v) { console.error("no Node 24 release found"); process.exit(1); }
    process.stdout.write(v.version);
  });')"
curl -fsSL "https://nodejs.org/dist/${NODE_VERSION}/node-${NODE_VERSION}-linux-x64.tar.xz" -o "$TMP/node.tar.xz"
tar -xJf "$TMP/node.tar.xz" -C "$TMP"
cp "$TMP/node-${NODE_VERSION}-linux-x64/bin/node" "$OUT/bin/node"

echo "==> Downloading Caddy ${CADDY_VERSION}"
curl -fsSL "https://github.com/caddyserver/caddy/releases/download/v${CADDY_VERSION}/caddy_${CADDY_VERSION}_linux_amd64.tar.gz" -o "$TMP/caddy.tar.gz"
tar -xzf "$TMP/caddy.tar.gz" -C "$TMP" caddy
cp "$TMP/caddy" "$OUT/bin/caddy"
chmod 755 "$OUT/bin/node" "$OUT/bin/caddy"

echo "==> Copying app, modes and installer"
cp apps/server/dist/server.js apps/server/dist/cli.js "$OUT/app/"
cp -R apps/client/dist "$OUT/app/public"
for dir in modes/*/; do
  name="$(basename "$dir")"
  [ -f "$dir/mode.yaml" ] || continue
  mkdir -p "$OUT/modes/$name"
  cp "$dir"*.yaml "$OUT/modes/$name/"
  # 0.12.0: archived versions (versions/<version>/*.yaml)
  for v in "$dir"versions/*/; do
    [ -f "$v/mode.yaml" ] || continue
    mkdir -p "$OUT/modes/$name/versions/$(basename "$v")"
    cp "$v"*.yaml "$OUT/modes/$name/versions/$(basename "$v")/"
  done
done
[ -f modes/README.md ] && cp modes/README.md "$OUT/modes/"
cp -R installer/server "$OUT/installer"
rm -f "$OUT/installer/test-install.sh"
chmod 755 "$OUT"/installer/*.sh "$OUT/installer/warforge"
# Convenience entry point: sudo ./install.sh
# shellcheck disable=SC2016 # written literally into the package
printf '#!/usr/bin/env bash\nexec bash "$(dirname "$0")/installer/install.sh" "$@"\n' > "$OUT/install.sh"
chmod 755 "$OUT/install.sh"
echo "$VERSION" > "$OUT/VERSION"
echo "node ${NODE_VERSION}, caddy ${CADDY_VERSION}" > "$OUT/COMPONENTS"

tar -czf "$ROOT/dist/warforge-server-linux-x64.tar.gz" -C "$ROOT/dist" warforge-server
echo "==> dist/warforge-server-linux-x64.tar.gz"
