#!/usr/bin/env bash
# HatCast V2 — configuration des branches et helpers Git partagés.

set -euo pipefail

_hatcast_v2_lib_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
_hatcast_v2_scripts_dir="$(cd "${_hatcast_v2_lib_dir}/.." && pwd)"

# Variables déjà exportées avant l’appel du script (tests / CI) priment sur branches.env.
_hatcast_v2_env_dev="${HATCAST_V2_BRANCH_DEV-}"
_hatcast_v2_env_staging="${HATCAST_V2_BRANCH_STAGING-}"

_branches_env="${_hatcast_v2_scripts_dir}/branches.env"
if [[ -f "${_branches_env}" ]]; then
  # shellcheck source=/dev/null
  source "${_branches_env}"
elif [[ -f "${_hatcast_v2_scripts_dir}/branches.env.example" ]]; then
  # shellcheck source=/dev/null
  source "${_hatcast_v2_scripts_dir}/branches.env.example"
else
  echo "❌ Fichier branches.env introuvable dans ${_hatcast_v2_scripts_dir}" >&2
  exit 1
fi

[[ -n "${_hatcast_v2_env_dev}" ]] && HATCAST_V2_BRANCH_DEV="${_hatcast_v2_env_dev}"
[[ -n "${_hatcast_v2_env_staging}" ]] && HATCAST_V2_BRANCH_STAGING="${_hatcast_v2_env_staging}"

HATCAST_V2_BRANCH_DEV="${HATCAST_V2_BRANCH_DEV:-v2}"
HATCAST_V2_BRANCH_STAGING="${HATCAST_V2_BRANCH_STAGING:-staging-v2}"

for _var in HATCAST_V2_BRANCH_DEV HATCAST_V2_BRANCH_STAGING; do
  _val="${!_var}"
  if [[ -z "${_val}" || "${_val}" =~ [[:space:]] ]]; then
    echo "❌ ${_var} invalide : « ${_val} »" >&2
    exit 1
  fi
done

hatcast_v2_detect_project_root() {
  local root
  root="$(git -C "${_hatcast_v2_scripts_dir}" rev-parse --show-toplevel 2>/dev/null)" || {
    echo "❌ Ce dépôt n’est pas un clone Git" >&2
    exit 1
  }
  if [[ ! -f "${root}/package.json" ]]; then
    echo "❌ package.json introuvable à la racine du dépôt" >&2
    exit 1
  fi
  cd "${root}"
  export HATCAST_V2_PROJECT_ROOT="${root}"
}

hatcast_v2_fetch() {
  echo "📡 git fetch origin…"
  git fetch origin
  echo "📡 git fetch --tags origin…"
  git fetch --tags origin
}

hatcast_v2_assert_clean() {
  if [[ -n "$(git status --porcelain)" ]]; then
    echo "❌ L’arbre de travail n’est pas propre :" >&2
    git status
    exit 1
  fi
}

hatcast_v2_assert_branch() {
  local expected="$1"
  local current
  current="$(git rev-parse --abbrev-ref HEAD)"
  if [[ "${current}" != "${expected}" ]]; then
    echo "❌ Branche courante : ${current} — attendu : ${expected}" >&2
    exit 1
  fi
}

hatcast_v2_origin_ref() {
  local branch="$1"
  echo "origin/${branch}"
}

hatcast_v2_dev_ref() {
  hatcast_v2_origin_ref "${HATCAST_V2_BRANCH_DEV}"
}

# Branche Git dédiée à une user story BMad (convention HatCast).
hatcast_v2_story_branch_name() {
  local story_key="$1"
  if [[ -z "${story_key}" || "${story_key}" =~ [[:space:]] ]]; then
    echo "❌ story_key invalide pour hatcast_v2_story_branch_name" >&2
    exit 1
  fi
  echo "feat/${story_key}"
}

hatcast_v2_github_repo_slug() {
  local remote slug
  remote="$(git config --get remote.origin.url 2>/dev/null || true)"
  slug="$(echo "${remote}" | sed -E 's#.*github\.com[:/]([^/]+/[^/.]+)(\.git)?$#\1#')"
  if [[ -n "${slug}" && "${slug}" != "${remote}" ]]; then
    echo "${slug}"
  fi
}

hatcast_v2_github_actions_url() {
  local slug
  slug="$(hatcast_v2_github_repo_slug)"
  if [[ -n "${slug}" ]]; then
    echo "https://github.com/${slug}/actions"
  else
    echo "(voir l’onglet Actions du dépôt GitHub)"
  fi
}

hatcast_v2_github_repo_url() {
  local slug
  slug="$(hatcast_v2_github_repo_slug)"
  if [[ -n "${slug}" ]]; then
    echo "https://github.com/${slug}"
  fi
}

hatcast_v2_github_release_url() {
  local tag="$1"
  local repo_url
  repo_url="$(hatcast_v2_github_repo_url)"
  if [[ -n "${repo_url}" ]]; then
    echo "${repo_url}/releases/tag/${tag}"
  fi
}

HATCAST_V2_ORIGINAL_BRANCH=""

hatcast_v2_remember_current_branch() {
  HATCAST_V2_ORIGINAL_BRANCH="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
}

hatcast_v2_restore_remembered_branch() {
  local current
  if [[ -z "${HATCAST_V2_ORIGINAL_BRANCH}" ]]; then
    return 0
  fi
  current="$(git rev-parse --abbrev-ref HEAD 2>/dev/null || true)"
  if [[ "${current}" == "${HATCAST_V2_ORIGINAL_BRANCH}" ]]; then
    return 0
  fi
  echo "↩️  Retour sur ${HATCAST_V2_ORIGINAL_BRANCH}…"
  git checkout "${HATCAST_V2_ORIGINAL_BRANCH}" 2>/dev/null || true
}

# Sync only the published candidate, even if staging or v2 has advanced.
hatcast_v2_sync_release_artifacts_to_dev() {
  local candidate="$1" release_tag_name="$2"
  local dev_ref="refs/remotes/origin/$HATCAST_V2_BRANCH_DEV"
  git checkout "$HATCAST_V2_BRANCH_DEV"
  git fetch origin "$HATCAST_V2_BRANCH_DEV"
  git merge --ff-only "$dev_ref"
  if [[ "$(git rev-parse HEAD)" != "$(git rev-parse "$dev_ref")" ]]; then
    # A previous sync may have created its merge before the push failed.
    # Only retry that exact merge, never publish unrelated local commits.
    if [[ "$(git show -s --format=%P HEAD)" == "$(git rev-parse "$dev_ref") $candidate" &&
          "$(git show -s --format=%s HEAD)" == "chore(v2): Sync $release_tag_name to $HATCAST_V2_BRANCH_DEV" ]]; then
      git push origin "HEAD:refs/heads/$HATCAST_V2_BRANCH_DEV"
      return
    fi
    echo "v2 locale en avance : vérifier les commits avant la synchronisation." >&2
    return 1
  fi
  if git merge-base --is-ancestor "$candidate" HEAD; then
    echo "v2 contient déjà $release_tag_name."
    return 0
  fi
  git merge --no-ff "$candidate" -m "chore(v2): Sync $release_tag_name to $HATCAST_V2_BRANCH_DEV"
  git push origin "HEAD:refs/heads/$HATCAST_V2_BRANCH_DEV"
}
