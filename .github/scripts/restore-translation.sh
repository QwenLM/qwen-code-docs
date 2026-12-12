#!/usr/bin/env bash
set -euo pipefail

# A rerun checks out the original SHA, even after another batch has merged.
if (( ${GITHUB_RUN_ATTEMPT:-1} > 1 )); then
  git fetch --no-tags origin refs/heads/main
  if ! git diff --quiet HEAD FETCH_HEAD -- website/content website/last-sync.json; then
    echo "::error::Translation inputs on main changed. Dispatch a new run on main."
    exit 1
  fi
fi

if [[ "${FRESH_START:-}" == true && -z "${ORPHAN:-}" ]]; then
  echo "Skipping checkpoint recovery by request. A fresh batch may use model quota." >> "$GITHUB_STEP_SUMMARY"
  exit 0
fi

# Only post-quarantine patches from this workflow on main are resumable.
# The ordinary translation-output archive also exists after a failed preflight.
repo="repos/$GITHUB_REPOSITORY"
artifact="$(gh api "$repo/actions/artifacts?name=translation-checkpoint&per_page=100" |
  jq -r --argjson repo "$GITHUB_REPOSITORY_ID" '
    [.artifacts[] | select(.name == "translation-checkpoint" and
      .workflow_run.head_repository_id == $repo and .workflow_run.head_branch == "main")]
    | max_by(.id) | select(.expired == false) | .workflow_run.id')"
[[ -n "$artifact" ]] || exit 0

run="$(gh api "$repo/actions/runs/$artifact")"
base="$(jq -r --argjson repo "$GITHUB_REPOSITORY_ID" --arg id "$GITHUB_RUN_ID" '
  select(.path == ".github/workflows/daily-translate.yml" and
    .head_repository.id == $repo and .head_branch == "main" and
    (.event == "schedule" or .event == "workflow_dispatch") and
    (.conclusion == "failure" or .conclusion == "cancelled" or
      ((.id | tostring) == $id and .run_attempt > 1))) | .head_sha' <<< "$run")"
[[ "$base" =~ ^[0-9a-f]{40}$ ]] || exit 0
git merge-base --is-ancestor "$base" HEAD || exit 0
if ! git diff --quiet "$base" HEAD -- website/content website/last-sync.json; then
  echo "Content or baseline has advanced since run $artifact. Starting a fresh batch."
  exit 0
fi

dir="$(mktemp -d "$RUNNER_TEMP/translation.XXXXXX")"
gh run download "$artifact" --repo "$GITHUB_REPOSITORY" \
  --name translation-checkpoint --dir "$dir"
git apply --index --whitespace=nowarn --include='website/content/**' \
  --include='website/last-sync.json' "$dir/translation.patch"
if git diff --cached --quiet; then
  echo "::error::The translation checkpoint contained no publishable changes."
  exit 1
fi
echo "source=$artifact" >> "$GITHUB_OUTPUT"
echo "Restored the verified translation batch from run $artifact without model calls." >> "$GITHUB_STEP_SUMMARY"
