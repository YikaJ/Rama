#!/usr/bin/env bash
# Run from a clean checkout or from its parent in a Codex Cloud workspace.
set -eo pipefail
cd "$(dirname "$0")/.."
if ! node -e 'const [major,minor]=process.versions.node.split(".").map(Number);process.exit(Number(major<22||major===22&&minor<13))' 2>/dev/null; then
  nvm_dir="${NVM_DIR:-$HOME/.nvm}"
  if [[ ! -s "$nvm_dir/nvm.sh" ]]; then
    echo 'Install Node.js 22.13+ or 24 LTS, then rerun this script.' >&2
    exit 1
  fi
  source "$nvm_dir/nvm.sh" --no-use
  nvm install 22
  nvm use 22
fi
node --version
npm ci --include=dev --no-audit --no-fund --prefer-offline
# Precomputed lighting and character assets ship with the checkout.
for file in public/rama/{park,hall}.rgi public/rama/park/grove.glb public/characters/mannequin.glb; do
  test -s "$file" || { echo "Missing game asset $file" >&2; exit 1; }
done
npm run build
