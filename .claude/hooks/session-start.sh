#!/usr/bin/env bash
# SessionStart hook for Claude Code cloud sessions.
# Contract: does nothing unless CLAUDE_CODE_REMOTE=true, and always exits 0,
# because a SessionStart hook's output reaches the session only on exit 0.
# Failed steps are collected and named in the printed summary instead.
set -uo pipefail

[[ "${CLAUDE_CODE_REMOTE:-}" == "true" ]] || exit 0

failures=()
hook_path="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"

if ! cd "${CLAUDE_PROJECT_DIR:-.}"; then
  echo "session-start: cannot enter project dir '${CLAUDE_PROJECT_DIR:-.}'; skipping setup."
  exit 0
fi

# npm ci runs only when package.json, package-lock.json or this hook changed since
# the last successful install; the stamp is written only after npm ci succeeds.
stamp="node_modules/.session-start.sha256"
want="$(cat package.json package-lock.json "$hook_path" 2>/dev/null | sha256sum | cut -d' ' -f1)"
have="$(cat "$stamp" 2>/dev/null || true)"
if [[ "$want" == "$have" ]]; then
  echo "session-start: dependencies match the lockfile; skipping npm ci."
else
  echo "session-start: running npm ci."
  rm -f "$stamp"
  if npm ci --ignore-scripts --no-audit --no-fund >&2; then
    { mkdir -p node_modules && printf '%s\n' "$want" > "$stamp"; } || failures+=("writing $stamp")
  else
    failures+=("npm ci")
  fi
fi

# Installs the Chromium revision the pinned Playwright expects; a no-op when present.
echo "session-start: ensuring the pinned Playwright Chromium is installed."
if ! npx --no-install playwright install chromium >&2; then
  failures+=("npx playwright install chromium")
fi

if [[ -n "${FOUNDRY_USERNAME:-}" && -n "${FOUNDRY_PASSWORD:-}" && -n "${FOUNDRY_LICENSE_KEY:-}" ]]; then
  foundry_credentials="set"
else
  foundry_credentials="missing, so take Foundry evidence from CI"
fi

cat <<SUMMARY

Cloud session capabilities:
- Runs here: npm test, lint, build, and the visual-parity harness against a downloaded capture.
- Runs here after setup: the Foundry smoke suite, the View Lab and the harvested-chrome test arms. See "Cloud sessions" in CLAUDE.md; start with: source scripts/cloud-foundry.sh
- Published visual evidence comes from CI: the PR capture job, or a REST dispatch of the parity capture.
- Foundry credentials: ${foundry_credentials}.
- GitHub: gh GraphQL and porcelain commands are refused; use gh api REST calls only.
SUMMARY

if [[ "${#failures[@]}" -gt 0 ]]; then
  echo
  echo "SETUP FAILED: ${failures[*]}."
  echo "Chromium-rendered suites will report 'cancelled' until this is fixed; a cancelled test is a failure."
fi

exit 0
