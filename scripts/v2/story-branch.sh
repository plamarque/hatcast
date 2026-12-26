#!/usr/bin/env bash
# HatCast V2 — isolated Git worktrees for manual BMad story delivery.
#
# Usage:
#   ./scripts/v2/story-branch.sh start STORY_KEY   # create or reopen an adjacent unit worktree
#   ./scripts/v2/story-branch.sh assert STORY_KEY  # verify this checkout owns the unit
#   ./scripts/v2/story-branch.sh merge STORY_KEY   # local merge into v2, without push or cleanup
#   ./scripts/v2/story-branch.sh integrate STORY_KEY # approved merge, push, verify, and local cleanup
#   ./scripts/v2/story-branch.sh status STORY_KEY  # print stable unit metadata

set -euo pipefail

_script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/git-branches.sh
source "${_script_dir}/lib/git-branches.sh"

usage() {
  cat <<EOF
Usage: $(basename "$0") <command> <story-key>

Commands:
  start STORY_KEY   Create or reopen the adjacent feat/STORY_KEY unit worktree from origin/\${HATCAST_V2_BRANCH_DEV}
  assert STORY_KEY  Verify this checkout is the unit worktree for feat/STORY_KEY
  merge STORY_KEY   Merge feat/STORY_KEY locally into \${HATCAST_V2_BRANCH_DEV} from clean integration
  integrate STORY_KEY  Merge, push, verify origin/\${HATCAST_V2_BRANCH_DEV}, then remove the local unit and branch
  status STORY_KEY  Print stable branch, baseline, and worktree metadata

Exemple:
  ./scripts/v2/story-branch.sh start 17-43-event-detail-contexte-infos

The current checkout must be the clean \${HATCAST_V2_BRANCH_DEV:-v2} integration worktree for start, merge, and integrate.
EOF
}

require_story_key() {
  local story_key="$1"
  if [[ ! "${story_key}" =~ ^[a-z0-9]+(-[a-z0-9]+)*$ ]]; then
    echo "ERROR: story_key must use lowercase letters, digits, and single hyphens." >&2
    exit 1
  fi
}

unit_path_for() {
  printf '%s-%s\n' "$1" "$2"
}

baseline_config_key() {
  local branch="$1"
  printf 'hatcast.story.%s.baseline\n' "${branch#feat/}"
}

persist_creation_baseline() {
  local branch="$1" dev_ref="$2"
  git config --local "$(baseline_config_key "${branch}")" "$(git rev-parse "${dev_ref}")"
}

read_creation_baseline() {
  local branch="$1" dev_ref="$2" baseline path metadata
  while IFS= read -r path; do
    [[ "${path}" == *.md ]] || continue
    metadata="$(git show "${branch}:${path}" 2>/dev/null || true)"
    baseline="$(awk -v expected="${branch}" '
      /^---$/ { delimiters++; next }
      delimiters == 1 && $0 == "feature_branch: " expected { matched = 1 }
      delimiters == 1 && /^baseline_(commit|revision): / { baseline = $2 }
      delimiters == 2 && matched && baseline != "" { print baseline; exit }
    ' <<<"${metadata}")"
    baseline="${baseline#\'}"
    baseline="${baseline%\'}"
    baseline="${baseline#\"}"
    baseline="${baseline%\"}"
    if [[ -n "${baseline}" ]]; then
      printf '%s\n' "${baseline}"
      return
    fi
  done < <(git grep -l -F "feature_branch: ${branch}" "${branch}" -- \
    '_bmad-output/initiative-hatcast/tickets/**/*.md' '_bmad-output/implementation-artifacts/**/*.md' |
    sed "s|^${branch}:||")
  baseline="$(git config --local --get "$(baseline_config_key "${branch}")" 2>/dev/null || true)"
  if [[ -n "${baseline}" ]]; then
    printf '%s\n' "${baseline}"
  fi
}

worktree_path_for_branch() {
  git worktree list --porcelain | awk -v wanted="refs/heads/$1" '
    /^worktree / { path = substr($0, 10) }
    $1 == "branch" && $2 == wanted { print path; exit }
  '
}

is_valid_worktree_path() {
  local path="$1"
  [[ -d "${path}" && "$(git -C "${path}" rev-parse --show-toplevel 2>/dev/null || true)" == "${path}" ]]
}

assert_integration_worktree() {
  local dev="$1" current
  current="$(git rev-parse --abbrev-ref HEAD)"
  if [[ "${current}" != "${dev}" ]]; then
    echo "ERROR: start, merge, and integrate must run from the ${dev} integration worktree, not ${current}." >&2
    exit 1
  fi
  hatcast_v2_assert_clean
}

assert_integration_matches_remote() {
  local dev_ref="$1"
  hatcast_v2_fetch
  if [[ "$(git rev-parse HEAD)" != "$(git rev-parse "${dev_ref}")" ]]; then
    echo "ERROR: local ${HATCAST_V2_BRANCH_DEV} differs from ${dev_ref}; resolve it with the human before integrate. No unit was cleaned up." >&2
    exit 1
  fi
}

print_metadata() {
  local branch="$1" dev_ref="$2" path="$3" baseline
  printf 'FEATURE_BRANCH=%s\n' "${branch}"
  printf 'WORKTREE_PATH=%s\n' "${path}"
  printf 'DEV_REF=%s\n' "${dev_ref}"
  if git rev-parse --verify "${dev_ref}" >/dev/null 2>&1; then
    baseline="$(read_creation_baseline "${branch}" "${dev_ref}")"
    printf 'BASELINE_COMMIT=%s\n' "${baseline:-unavailable}"
  else
    printf 'BASELINE_COMMIT=unavailable\n'
    printf 'DEV_REF_STATUS=unavailable\n'
  fi
}

sync_story_status() {
  local story_key="$1" unit_path="$2" sync_output tracking pre_status changed_paths tracking_path

  pre_status="$(git -C "${unit_path}" status --porcelain)"
  if [[ -n "${pre_status}" ]]; then
    echo "ERROR: tracking synchronization requires a clean unit worktree." >&2
    exit 1
  fi

  if ! sync_output="$(python3 "${unit_path}/scripts/v2/story-status-sync.py" --project-root "${unit_path}" --story-key "${story_key}")"; then
    echo "ERROR: BMad tracking synchronization refused; the unit was preserved without a metadata commit." >&2
    exit 1
  fi
  tracking="$(sed -n 's/^TRACKING=//p' <<<"${sync_output}")"
  case "${tracking}" in
    present)
      printf '%s\n' "${sync_output}"
      return 0
      ;;
    added)
      tracking_path="$(sed -n 's/^TRACKING_PATH=//p' <<<"${sync_output}")"
      changed_paths="$(git -C "${unit_path}" status --porcelain --untracked-files=all)"
      if [[ ! "${tracking_path}" =~ ^_bmad-output/initiative-hatcast/tickets/epic-[0-9]+/tickets/story-[0-9a-z]+-plan\.md$ ]] ||
         [[ "${changed_paths}" != "?? ${tracking_path}" && "${changed_paths}" != " M ${tracking_path}" ]] ||
         ! git -C "${unit_path}" diff --cached --quiet; then
        echo "ERROR: tracking changed but the unit is not otherwise clean; no metadata commit was created." >&2
        exit 1
      fi
      git -C "${unit_path}" add -- "${tracking_path}"
      if ! git -C "${unit_path}" commit -m "chore(bmad): Bind ticket for ${story_key}"; then
        echo "ERROR: BMad tracking metadata commit failed; the unit was preserved." >&2
        exit 1
      fi
      if [[ -n "$(git -C "${unit_path}" status --porcelain)" ]] || [[ "$(git -C "${unit_path}" log -1 --format=%s)" != "chore(bmad): Bind ticket for ${story_key}" ]]; then
        echo "ERROR: BMad tracking metadata commit verification failed; the unit was preserved." >&2
        exit 1
      fi
      printf '%s\n' "${sync_output}"
      printf 'TRACKING_COMMIT=created\n'
      ;;
    *)
      echo "ERROR: BMad tracking synchronization returned an invalid result." >&2
      exit 1
      ;;
  esac
}

start_story_branch() {
  local story_key="$1" branch dev dev_ref integration_root unit_path existing_path created=false

  require_story_key "${story_key}"
  hatcast_v2_detect_project_root
  integration_root="${HATCAST_V2_PROJECT_ROOT}"
  dev="${HATCAST_V2_BRANCH_DEV}"
  dev_ref="$(hatcast_v2_dev_ref)"
  branch="$(hatcast_v2_story_branch_name "${story_key}")"
  unit_path="$(unit_path_for "${integration_root}" "${story_key}")"
  assert_integration_worktree "${dev}"
  if ! git merge-base --is-ancestor "${dev_ref}" HEAD; then
    echo "ERROR: integration is behind or diverged from ${dev_ref}." >&2
    exit 1
  fi
  dev_ref="refs/heads/${dev}"
  python3 "${_script_dir}/story-status-sync.py" --project-root "${integration_root}" --check-key "${story_key}"

  existing_path="$(worktree_path_for_branch "${branch}")"
  if [[ -e "${unit_path}" && "${existing_path}" != "${unit_path}" ]]; then
    echo "ERROR: unit path already exists and is not the requested ${branch} worktree: ${unit_path}" >&2
    exit 1
  fi
  if [[ -n "${existing_path}" && "${existing_path}" != "${unit_path}" ]]; then
    echo "ERROR: ${branch} is already checked out in another worktree: ${existing_path}" >&2
    exit 1
  fi

  hatcast_v2_fetch
  if ! git rev-parse --verify "${dev_ref}" >/dev/null 2>&1; then
    echo "ERROR: ${dev_ref} is unavailable after fetch." >&2
    exit 1
  fi

  if [[ "${existing_path}" == "${unit_path}" ]]; then
    if ! is_valid_worktree_path "${unit_path}"; then
      echo "ERROR: ${branch} is registered but its unit worktree cannot be validated: ${unit_path}" >&2
      exit 1
    fi
    echo "REOPENED_UNIT_WORKTREE=${unit_path}"
    if bash "${_script_dir}/story-worktree-bootstrap.sh" --verify "${unit_path}"; then
      sync_story_status "${story_key}" "${unit_path}"
      python3 "${_script_dir}/worktree-ports.py" reserve --worktree "${unit_path}"
      print_metadata "${branch}" "${dev_ref}" "${unit_path}"
      return 0
    fi
  elif git show-ref --verify --quiet "refs/heads/${branch}"; then
    git worktree add "${unit_path}" "${branch}"
  elif git show-ref --verify --quiet "refs/remotes/origin/${branch}"; then
    git worktree add -b "${branch}" "${unit_path}" "origin/${branch}"
  else
    git worktree add -b "${branch}" "${unit_path}" "${dev_ref}"
    created=true
  fi

  if [[ "${created}" == true ]]; then
    persist_creation_baseline "${branch}" "${dev_ref}"
  fi

  if ! is_valid_worktree_path "${unit_path}"; then
    echo "ERROR: created or reopened unit path is not a valid Git worktree: ${unit_path}" >&2
    exit 1
  fi
  if ! bash "${_script_dir}/story-worktree-bootstrap.sh" --allow-network "${unit_path}"; then
    echo "ERROR: BMad bootstrap failed; the unit worktree was preserved for inspection: ${unit_path}" >&2
    exit 1
  fi
  sync_story_status "${story_key}" "${unit_path}"
  python3 "${_script_dir}/worktree-ports.py" reserve --worktree "${unit_path}"
  print_metadata "${branch}" "${dev_ref}" "${unit_path}"
}

assert_story_branch() {
  local story_key="$1" branch root actual_path
  require_story_key "${story_key}"
  hatcast_v2_detect_project_root
  root="${HATCAST_V2_PROJECT_ROOT}"
  branch="$(hatcast_v2_story_branch_name "${story_key}")"
  actual_path="$(worktree_path_for_branch "${branch}")"
  if [[ "$(git rev-parse --abbrev-ref HEAD)" != "${branch}" || "${actual_path}" != "${root}" ]]; then
    echo "ERROR: run manual BMad work from the ${branch} unit worktree. From clean ${HATCAST_V2_BRANCH_DEV}, run: ./scripts/v2/story-branch.sh start ${story_key}" >&2
    exit 1
  fi
  bash "${_script_dir}/story-worktree-bootstrap.sh" --verify "${root}"
  print_metadata "${branch}" "$(hatcast_v2_dev_ref)" "${root}"
}

merge_story_branch() {
  local story_key="$1"
  local branch dev unit_path merge_msg

  require_story_key "${story_key}"
  hatcast_v2_detect_project_root
  branch="$(hatcast_v2_story_branch_name "${story_key}")"
  dev="${HATCAST_V2_BRANCH_DEV}"
  assert_integration_worktree "${dev}"
  unit_path="$(worktree_path_for_branch "${branch}")"
  if [[ -z "${unit_path}" ]] || ! is_valid_worktree_path "${unit_path}"; then
    echo "ERROR: no valid unit worktree exists for ${branch}. Review it before integration." >&2
    exit 1
  fi
  if [[ -n "$(git -C "${unit_path}" status --porcelain)" ]]; then
    echo "ERROR: unit worktree is not clean; commit or stash its changes before integration: ${unit_path}" >&2
    git -C "${unit_path}" status --short >&2
    exit 1
  fi
  merge_msg="feat(story): merge ${story_key}"

  if ! git show-ref --verify --quiet "refs/heads/${branch}"; then
    echo "❌ Branche locale ${branch} introuvable — rien à merger." >&2
    exit 1
  fi

  hatcast_v2_fetch
  git pull --ff-only origin "${dev}"

  echo "Merging ${branch} into ${dev} locally; no push or unit checkout change..."
  git merge --no-ff "${branch}" -m "${merge_msg}"
  echo "MERGED_BRANCH=${branch}"
  echo "INTEGRATION_BRANCH=${dev}"
  echo "NEXT_ACTION=Push ${dev} manually after any required checks. The unit worktree was kept at ${unit_path}."
}

integrate_story_branch() {
  local story_key="$1"
  local branch dev unit_path integration_head

  require_story_key "${story_key}"
  hatcast_v2_detect_project_root
  branch="$(hatcast_v2_story_branch_name "${story_key}")"
  dev="${HATCAST_V2_BRANCH_DEV}"
  assert_integration_worktree "${dev}"
  assert_integration_matches_remote "$(hatcast_v2_dev_ref)"
  unit_path="$(worktree_path_for_branch "${branch}")"
  if [[ -z "${unit_path}" ]] || ! is_valid_worktree_path "${unit_path}"; then
    echo "ERROR: no valid unit worktree exists for ${branch}. Review it before integration." >&2
    exit 1
  fi
  if [[ -n "$(git -C "${unit_path}" status --porcelain)" ]]; then
    echo "ERROR: unit worktree is not clean; commit or stash its changes before integration: ${unit_path}" >&2
    git -C "${unit_path}" status --short >&2
    exit 1
  fi

  merge_story_branch "${story_key}"
  integration_head="$(git rev-parse HEAD)"
  echo "Pushing ${dev}; local unit cleanup waits for remote verification..."
  if ! git push origin "${dev}"; then
    echo "ERROR: ${dev} push was rejected; the local merge, unit, and feature branch were kept. Resolve it with the human before integrate." >&2
    exit 1
  fi
  hatcast_v2_fetch
  if ! git merge-base --is-ancestor "${integration_head}" "$(hatcast_v2_dev_ref)"; then
    echo "ERROR: origin/${dev} does not contain the integrated HEAD; keeping ${unit_path} and ${branch} for recovery." >&2
    exit 1
  fi

  if ! git worktree remove "${unit_path}"; then
    echo "ERROR: remote verification passed but unit cleanup failed; ${unit_path} and ${branch} were kept for recovery." >&2
    exit 1
  fi
  if ! git branch -d "${branch}"; then
    echo "ERROR: unit cleanup succeeded but local branch ${branch} remains; resolve it with the human." >&2
    exit 1
  fi
  echo "INTEGRATED_BRANCH=${branch}"
  echo "INTEGRATION_BRANCH=${dev}"
  echo "REMOTE_VERIFIED_HEAD=${integration_head}"
  echo "REMOVED_UNIT_WORKTREE=${unit_path}"
  echo "REMOVED_LOCAL_BRANCH=${branch}"
  echo "REMOTE_FEATURE_BRANCH=unchanged"
}

status_story_branch() {
  local story_key="$1"
  local branch dev_ref path

  require_story_key "${story_key}"
  hatcast_v2_detect_project_root
  branch="$(hatcast_v2_story_branch_name "${story_key}")"
  dev_ref="$(hatcast_v2_dev_ref)"
  path="$(worktree_path_for_branch "${branch}")"
  printf 'STORY_KEY=%s\n' "${story_key}"
  if [[ -z "${path}" ]]; then
    printf 'UNIT_WORKTREE=absent\n'
    return 0
  fi
  if ! is_valid_worktree_path "${path}"; then
    echo "ERROR: ${branch} is registered but its unit worktree cannot be validated: ${path}" >&2
    exit 1
  fi
  if ! bash "${_script_dir}/story-worktree-bootstrap.sh" --verify "${path}"; then
    echo "ERROR: ${branch} worktree exists but its BMad runtime validation failed: ${path}" >&2
    exit 1
  fi
  print_metadata "${branch}" "${dev_ref}" "${path}"
}

main() {
  local cmd="${1:-}"
  local story_key="${2:-}"

  case "${cmd}" in
    start) start_story_branch "${story_key}" ;;
    assert) assert_story_branch "${story_key}" ;;
    merge) merge_story_branch "${story_key}" ;;
    integrate) integrate_story_branch "${story_key}" ;;
    status) status_story_branch "${story_key}" ;;
    -h | --help | help | "") usage; exit 0 ;;
    *)
      echo "❌ Commande inconnue : ${cmd}" >&2
      usage >&2
      exit 1
      ;;
  esac
}

main "$@"
