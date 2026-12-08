#!/usr/bin/env bash
# Create GitHub issues (and the labels they use) from .github/wave-issues/*.md
#
# Usage:
#   scripts/create-issues.sh OWNER/REPO            # dry run: prints what would be created
#   scripts/create-issues.sh OWNER/REPO --create   # actually create them
#
# Requires the GitHub CLI (`gh`), authenticated for the target repo.
# Note: this script intentionally does NOT add the "Stellar Wave" label. After the repository
# is approved into the Stellar Wave Program, add issues through the Drips Wave dashboard or by
# applying that label, so you can set the right complexity and stay inside your points budget.
set -euo pipefail

REPO="${1:?usage: $0 OWNER/REPO [--create]}"
MODE="${2:-}"
DIR="$(cd "$(dirname "$0")/.." && pwd)/.github/wave-issues"

if [[ "$MODE" == "--create" ]]; then
  command -v gh >/dev/null || { echo "gh CLI not found" >&2; exit 1; }
  declare -A COLORS=(
    ["good first issue"]="7057ff" ["help wanted"]="008672" ["bug"]="d73a4a"
    ["complexity: trivial"]="c2e0c6" ["complexity: medium"]="fbca04" ["complexity: high"]="e99695"
  )
  for name in "${!COLORS[@]}"; do
    gh label create "$name" --repo "$REPO" --color "${COLORS[$name]}" --force >/dev/null
  done
fi

for file in "$DIR"/[0-9]*.md; do
  title="$(sed -n 's/^title: "\(.*\)"$/\1/p' "$file" | head -1)"
  labels="$(sed -n 's/^labels: \[\(.*\)\]$/\1/p' "$file" | head -1)"
  body_file="$(mktemp)"
  # body = everything after the closing front-matter delimiter
  awk 'BEGIN{c=0} /^---$/{c++; next} c>=2{print}' "$file" > "$body_file"

  if [[ "$MODE" != "--create" ]]; then
    echo "[dry run] $title   (labels: $labels)"
    rm -f "$body_file"
    continue
  fi

  args=(--repo "$REPO" --title "$title" --body-file "$body_file")
  IFS=',' read -ra arr <<< "$labels"
  for l in "${arr[@]}"; do
    l="$(echo "$l" | sed 's/^ *//; s/ *$//')"
    # area:* labels are created on demand
    gh label create "$l" --repo "$REPO" --color "ededed" >/dev/null 2>&1 || true
    args+=(--label "$l")
  done
  gh issue create "${args[@]}"
  rm -f "$body_file"
  sleep 1
done
