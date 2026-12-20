#!/usr/bin/env bash
# Run the mobile e2e suite against a PR branch WITHOUT touching it:
#   scripts/run-pr.sh pr4 redesign/01-crash-screen [playwright args, e.g. --project=iphone]
# Needs the emulators running (npm run emulators) in another terminal.
# Checks the branch out in a throwaway worktree, overlays the test files + the emulator
# switch for src/firebase/config.js, installs deps, runs, and saves recordings to
# recordings/<label>-<device>/ in this repo.
set -euo pipefail
LABEL=$1; BRANCH=$2; shift 2
HERE=$(cd "$(dirname "$0")/.." && pwd)
WT="${TMPDIR:-/tmp}/ftfc-wt-$LABEL"
git -C "$HERE" fetch origin "$BRANCH" --quiet
rm -rf "$WT"; git -C "$HERE" worktree prune
git -C "$HERE" worktree add --detach "$WT" "origin/$BRANCH" --quiet
cp -R "$HERE/e2e" "$HERE/scripts" "$HERE/playwright.config.js" "$WT/"
cp "$HERE/src/firebase/config.js" "$WT/src/firebase/config.js"
cd "$WT"
npm ci --silent
npm i --no-save --silent @playwright/test firebase-admin
export PR=$LABEL RECORDINGS_DIR="$HERE/recordings"
npx playwright test "$@" || true     # failures are findings, not script errors
git -C "$HERE" worktree remove --force "$WT"
