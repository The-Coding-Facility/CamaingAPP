#!/usr/bin/env bash
# Builds every guide in docs/guides: <name>.md → <name>.pdf (pandoc → HTML with guide.css → Chrome print to PDF).
# Pass guide names to build only those, e.g. `scripts/build-guide.sh editing-modes`.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DIR="$ROOT/docs/guides"
CHROME="${CHROME:-$(command -v google-chrome || command -v chromium || command -v chromium-browser)}"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

if [ "$#" -gt 0 ]; then NAMES=("$@"); else NAMES=(); for f in "$DIR"/*.md; do NAMES+=("$(basename "$f" .md)"); done; fi
for name in "${NAMES[@]}"; do
  pandoc "$DIR/$name.md" --standalone --embed-resources --css "$DIR/guide.css" --metadata lang=en -o "$TMP/$name.html"
  "$CHROME" --headless --disable-gpu --no-sandbox --no-pdf-header-footer \
    --print-to-pdf="$DIR/$name.pdf" "file://$TMP/$name.html" 2> /dev/null
  echo "Wrote $DIR/$name.pdf"
done
