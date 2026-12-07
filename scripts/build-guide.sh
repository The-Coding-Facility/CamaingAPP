#!/usr/bin/env bash
# Builds docs/guides/server-setup.pdf from server-setup.md (pandoc → HTML with guide.css → Chrome print to PDF).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR="$ROOT/docs/guides"
CHROME="${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser)}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

pandoc "$DIR/server-setup.md" --standalone --embed-resources --css "$DIR/guide.css" \
  --metadata lang=en --metadata pagetitle="War-Forge Server Setup Guide" -o "$TMP/server-setup.html"
"$CHROME" --headless --disable-gpu --no-sandbox --no-pdf-header-footer \
  --print-to-pdf="$DIR/server-setup.pdf" "file://$TMP/server-setup.html" 2> /dev/null
echo "Wrote $DIR/server-setup.pdf"
