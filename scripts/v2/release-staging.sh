#!/usr/bin/env bash
# Release staging V2 : bump semver produit, changelog, tag RC vX.Y.Z-rc.N sur staging-v2.
# Le déploiement Cloud Run staging reste déclenché par le push sur staging-v2 (CI).

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=lib/git-branches.sh
source "${SCRIPT_DIR}/lib/git-branches.sh"
# shellcheck source=lib/version-txt.sh
source "$SCRIPT_DIR/lib/version-txt.sh"
source "$SCRIPT_DIR/lib/release-publication.sh"
# shellcheck source=../lib/version-changelog.sh
source "${SCRIPT_DIR}/../lib/version-changelog.sh"

hatcast_v2_detect_project_root

DRY_RUN=false
VERSION_BUMP=""
EXPLICIT_VERSION=""
bump_flag_count=0
RESUME=""
APPROVED_TESTS=""
MANDATE=""
NOTES=""
STAGING_REF="refs/heads/$HATCAST_V2_BRANCH_STAGING"

ROOT_PACKAGE="package.json"
WEB_PACKAGE="apps/web/package.json"
VERSION_TXT="apps/web/public/version.txt"
CHANGELOG_JSON="apps/web/public/changelog.json"
NO_USER_CHANGELOG=false

usage() {
  cat << EOF
Usage: $(basename "$0") [OPTIONS]

Release staging HatCast V2 depuis v2. Merge, version et notes avant les tests locaux et la publication.
Bump version produit (racine + apps/web), CHANGELOG, tag annoté vX.Y.Z-rc.N, push staging-v2 + tag.
Le déploiement staging est assuré par GitHub Actions sur push de staging-v2 (pas sur le tag seul — OPS-5).

Façade développeur : ./scripts/release_version.sh [--patch|--minor|--major]

Sans option de bump : incrémente uniquement le numéro RC (ex. v2.0.0-rc.2 → v2.0.0-rc.3).
Avec --patch|--minor|--major : bump la semver de base et repart à rc.1.

Première RC cutover (arbre encore en X.Y.Z-SNAPSHOT, aucun tag RC) :
  ./scripts/v2/release-staging.sh --version=2.0.0

Lancer depuis $HATCAST_V2_BRANCH_DEV propre et synchronisée avec origin.

Options:
  --dry-run, -n       Simulation en dépôt temporaire isolé
  --approve-tests=SHA Avec --resume, confirmer les tests du candidat exact
  --mandate=SHA       Mandat production sur ce SHA de v2, préparation et publication staging
  --notes=PATH        Notes FR/EN préparées hors du dépôt pour ce mandat
  --resume=TAG        Reprendre le RC préparé sans recalculer la version
  --patch             Bump patch + rc.1
  --minor             Bump minor + rc.1
  --major             Bump major + rc.1
  --version=X.Y.Z     Version de base explicite + rc.1
  --no-user-changelog Ne pas modifier apps/web/public/changelog.json
  --help, -h          Aide

Notes utilisateur : fichier cutover requis —
  scripts/v2/changelog-entries/vX.Y.Z-cutover.json
  (skill Cursor hatcast-v2-release ou rédaction manuelle ; plus de OpenAI en release)

Configuration : scripts/v2/branches.env
EOF
}

for arg in "$@"; do
  case "${arg}" in
    --dry-run|-n) DRY_RUN=true ;;
    --approve-tests=*) APPROVED_TESTS="${arg#*=}" ;;
    --mandate=*) MANDATE="${arg#*=}" ;;
    --notes=*) NOTES="${arg#*=}" ;;
    --resume=*) RESUME="${arg#*=}" ;;
    --major) VERSION_BUMP="major"; bump_flag_count=$((bump_flag_count + 1)) ;;
    --minor) VERSION_BUMP="minor"; bump_flag_count=$((bump_flag_count + 1)) ;;
    --patch) VERSION_BUMP="patch"; bump_flag_count=$((bump_flag_count + 1)) ;;
    --version=*) EXPLICIT_VERSION="${arg#*=}" ;;
    --no-user-changelog) NO_USER_CHANGELOG=true ;;
    --help|-h)
      usage
      exit 0
      ;;
    *)
      echo "❌ Option inconnue : ${arg}" >&2
      usage >&2
      exit 1
      ;;
  esac
done

if [[ "${bump_flag_count}" -gt 1 ]]; then
  echo "❌ Options bump incompatibles: utilisez une seule option parmi --patch/--minor/--major." >&2
  exit 1
fi

if [[ -n "${EXPLICIT_VERSION}" && -n "${VERSION_BUMP}" ]]; then
  echo "❌ Options incompatibles: --version ne peut pas être combiné avec --patch/--minor/--major." >&2
  exit 1
fi

if [[ -n "$RESUME" && ( "$DRY_RUN" == true || -n "$EXPLICIT_VERSION$VERSION_BUMP" || "$NO_USER_CHANGELOG" == true ) ]]; then
  echo "Utiliser --resume seul avec le tag du candidat préparé." >&2
  exit 1
fi

if [[ -n "$MANDATE" && ( ! "$MANDATE" =~ ^[a-f0-9]{40}$ || -n "$RESUME$APPROVED_TESTS" || "$DRY_RUN" == true || "$NO_USER_CHANGELOG" == true ) ]]; then
  echo "Mandat invalide : SHA complet de v2 requis pour une nouvelle préparation." >&2
  exit 1
fi
if [[ -n "$NOTES" && ( -z "$MANDATE" || "$NOTES" != /* || ! -f "$NOTES" || "$NOTES" == "$HATCAST_V2_PROJECT_ROOT/"* ) ]]; then
  echo "Fichier de notes absolu et mandat requis." >&2
  exit 1
fi
if [[ -n "$APPROVED_TESTS" && -z "$RESUME" ]]; then
  echo "Utiliser --resume=TAG --approve-tests=SHA après accord." >&2
  exit 1
fi

read_product_version_hint() {
  local from_file from_web
  from_file=""
  if [[ -f "${VERSION_TXT}" ]]; then
    from_file="$(head -1 "${VERSION_TXT}" | tr -d '\n\r')"
  fi
  from_web="$(hatcast_read_package_version "${WEB_PACKAGE}")"

  if [[ -n "${from_web}" && -n "${from_file}" ]]; then
    local web_base file_base
    web_base="$(hatcast_strip_prerelease_suffix "${from_web}")"
    file_base="$(hatcast_strip_prerelease_suffix "${from_file}")"
    if [[ "${web_base}" != "${file_base}" ]]; then
      echo "⚠️  Divergence version détectée (web=${from_web}, version.txt=${from_file}) — priorité à apps/web/package.json." >&2
    fi
  fi

  if [[ -n "${from_web}" ]]; then
    echo "${from_web}"
  else
    echo "${from_file}"
  fi
}

align_v2_package_versions() {
  local root_v web_v root_major web_base
  root_v="$(hatcast_read_package_version "${ROOT_PACKAGE}")"
  web_v="$(hatcast_read_package_version "${WEB_PACKAGE}")"

  if [[ "${root_v}" == "${web_v}" ]]; then
    return 0
  fi

  root_major="${root_v%%.*}"
  web_base="$(hatcast_strip_prerelease_suffix "${web_v}")"

  if [[ "${root_major}" == "0" && "${web_base}" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
    echo "ℹ️  Alignement racine (${root_v}) sur version web V2 ${web_base}…"
    hatcast_set_package_json_version "${ROOT_PACKAGE}" "${root_v}" "${web_base}"
    hatcast_set_package_json_version "${WEB_PACKAGE}" "${web_v}" "${web_base}"
    return 0
  fi

  echo "❌ Versions divergentes : racine=${root_v} apps/web=${web_v}" >&2
  echo "   Alignez manuellement ou corrigez avant release." >&2
  exit 1
}

assert_package_versions_match() {
  local root_v web_v
  root_v="$(hatcast_read_package_version "${ROOT_PACKAGE}")"
  web_v="$(hatcast_read_package_version "${WEB_PACKAGE}")"
  if [[ "${root_v}" != "${web_v}" ]]; then
    echo "❌ Versions divergentes : racine=${root_v} apps/web=${web_v}" >&2
    exit 1
  fi
}

bump_both_package_json() {
  local old_version="$1" new_version="$2"
  hatcast_set_package_json_version "${ROOT_PACKAGE}" "${old_version}" "${new_version}"
  local web_old
  web_old="$(hatcast_read_package_version "${WEB_PACKAGE}")"
  hatcast_set_package_json_version "${WEB_PACKAGE}" "${web_old}" "${new_version}"
  assert_package_versions_match
}

hatcast_v2_assert_branch "$HATCAST_V2_BRANCH_DEV"
if [[ "$DRY_RUN" == true ]]; then
  # The clone owns its refs even if the source is itself a linked worktree.
  sandbox="$(mktemp -d "${TMPDIR:-/tmp}/hatcast-rc.XXXXXXXX")"
  trap 'rm -rf "$sandbox"' EXIT
  source_root="$HATCAST_V2_PROJECT_ROOT"
  git clone --quiet --shared --no-checkout "$source_root" "$sandbox"
  cd "$sandbox"
  git fetch --quiet origin "refs/remotes/origin/$HATCAST_V2_BRANCH_STAGING:refs/remotes/origin/$HATCAST_V2_BRANCH_STAGING"
  hatcast_changelog_sync_repo_root_from_git
else
  hatcast_v2_assert_clean
  hatcast_v2_fetch
  hatcast_v2_remember_current_branch
  trap 'if [[ -z "$(git status --porcelain)" ]]; then hatcast_v2_restore_remembered_branch; fi' EXIT
fi

if [[ -n "$RESUME" ]]; then
  [[ "$RESUME" =~ ^v[0-9]+\.[0-9]+\.[0-9]+-rc\.[1-9][0-9]*$ ]] || exit 1
  RELEASE_TAG_NAME="$RESUME"
  RC_REF="refs/tags/$RESUME"
  read -r NEW_VERSION RC_NUM <<< "$(hatcast_parse_rc_tag "$RESUME")"
  STAGING_BASE="$(git for-each-ref --format='%(contents:trailers:key=Staging-base,valueonly)' "$RC_REF")"
  [[ "$STAGING_BASE" =~ ^[a-f0-9]{40}$ ]] || { echo "Base de reprise A1 absente." >&2; exit 1; }
  git checkout --detach "$RC_REF^{commit}"
  [[ "$(hatcast_read_package_version "$ROOT_PACKAGE")" == "$NEW_VERSION" ]]
  assert_package_versions_match
  publish_release_candidate
  exit 0
fi

INTEGRATION="$(git rev-parse --verify "refs/heads/$HATCAST_V2_BRANCH_DEV^{commit}")"
STAGING_BASE="$(git rev-parse --verify "refs/remotes/origin/$HATCAST_V2_BRANCH_STAGING^{commit}")"
if [[ "$DRY_RUN" == false && "$INTEGRATION" != "$(git rev-parse "refs/remotes/origin/$HATCAST_V2_BRANCH_DEV")" ]]; then
  echo "v2 locale et distante divergent. Vérifier le cumul avant la release." >&2
  exit 1
fi
if [[ -n "$MANDATE" && "$INTEGRATION" != "$MANDATE" ]]; then
  echo "Le SHA de v2 a changé depuis le mandat." >&2
  exit 1
fi
if ! git merge-base --is-ancestor "$STAGING_BASE" "$INTEGRATION"; then
  echo "Réconcilier la préproduction avec v2 avant de préparer la release." >&2
  exit 1
fi
git checkout --detach "$STAGING_BASE"
git merge --no-ff "$INTEGRATION" -m "chore(v2): Merge integration for release"
FILE_HINT="$(read_product_version_hint)"
FILE_HINT_BASE="$(hatcast_strip_prerelease_suffix "${FILE_HINT}")"

read -r NEW_VERSION RC_NUM RELEASE_TAG_NAME <<< "$(hatcast_resolve_staging_rc_release "${VERSION_BUMP}" "${EXPLICIT_VERSION}" "${FILE_HINT_BASE}" "${FILE_HINT}")"

BUILD_DATE="$(date +%Y-%m-%d)"
GIT_HASH="$(git rev-parse --short HEAD)"
BUILD_TIME="$(date '+%Y-%m-%dT%H:%M:%S%z')"
COMMIT_RANGE="$(hatcast_staging_changelog_range "${NEW_VERSION}" "${RC_NUM}")"
USER_CHANGELOG_RANGE="$(hatcast_staging_changelog_user_json_range "${NEW_VERSION}" "${RC_NUM}")"

echo "📋 Version produit : ${NEW_VERSION}"
echo "📋 Tag RC : ${RELEASE_TAG_NAME} (rc.${RC_NUM})"
echo "📋 Plage CHANGELOG : ${COMMIT_RANGE}"
if [[ "${USER_CHANGELOG_RANGE}" != "${COMMIT_RANGE}" ]]; then
  echo "📋 Plage changelog.json (utilisateur) : ${USER_CHANGELOG_RANGE}"
fi

if [[ -n "$MANDATE" ]]; then
  echo "Mandat production sur $MANDATE : préparation de $RELEASE_TAG_NAME."
elif [[ "${DRY_RUN}" == true ]]; then
  echo "🤔 Confirmation release ${RELEASE_TAG_NAME} : oui (dry-run)"
else
  read -r -p "🤔 Confirmer la préparation locale de ${RELEASE_TAG_NAME} ? (y/N) " -n 1 reply
  echo ""
  [[ "${reply}" =~ ^[Yy]$ ]] || exit 1
fi

RC_REF="refs/tags/$RELEASE_TAG_NAME"
if git show-ref --verify --quiet "$RC_REF" || git show-ref --verify --quiet "refs/tags/v$NEW_VERSION"; then
  echo "Tag déjà présent. Vérifier le candidat ou reprendre avec --resume=$RELEASE_TAG_NAME." >&2
  exit 1
fi
if [[ "$DRY_RUN" == false ]]; then
  release_remote_state
  [[ "$REMOTE_STAGING" == "$STAGING_BASE" && -z "$REMOTE_RC" ]] || exit 1
else
  cutover="$(hatcast_cutover_entry_path "$NEW_VERSION")"
  relative_cutover="${cutover#"$sandbox"/}"
  if [[ -f "$source_root/$relative_cutover" ]]; then
    mkdir -p "$(dirname "$cutover")"
    cp "$source_root/$relative_cutover" "$cutover"
  fi
fi

align_v2_package_versions
CURRENT_PKG="$(hatcast_read_package_version "${ROOT_PACKAGE}")"
bump_both_package_json "${CURRENT_PKG}" "${NEW_VERSION}"
if [[ "$(hatcast_read_package_version "${ROOT_PACKAGE}")" != "${NEW_VERSION}" ]]; then
  echo "❌ Échec du bump package.json" >&2
  exit 1
fi
write_version_txt "${NEW_VERSION}" "${BUILD_DATE}" "${GIT_HASH}" "${BUILD_TIME}" staging "${VERSION_TXT}"

echo "📝 Génération CHANGELOG complet ($USER_CHANGELOG_RANGE)…"
hatcast_generate_changelog_md "$NEW_VERSION" "$BUILD_DATE" "$USER_CHANGELOG_RANGE"
hatcast_mirror_changelog_fr "${NEW_VERSION}" "${BUILD_DATE}"

if [[ -n "$NOTES" ]]; then
  jq -e --arg version "$NEW_VERSION" '
    .version == $version and
    ([.changes, .changes_en] | all(type == "array" and length > 0 and all(type == "string" and length > 0)))
  ' "$NOTES" >/dev/null || { echo "Notes FR/EN invalides pour $NEW_VERSION." >&2; exit 1; }
  cutover="$(hatcast_cutover_entry_path "$NEW_VERSION")"
  if [[ -e "$cutover" ]]; then
    cmp -s "$NOTES" "$cutover" || { echo "Notes existantes différentes du mandat." >&2; exit 1; }
  else
    mkdir -p "$(dirname "$cutover")"
    cp "$NOTES" "$cutover"
  fi
fi
if [[ "${NO_USER_CHANGELOG}" == true ]]; then
  echo "⏭️  ${CHANGELOG_JSON} inchangé (--no-user-changelog)"
else
  hatcast_generate_changelog_json_for_release "${NEW_VERSION}" "${BUILD_DATE}" "${USER_CHANGELOG_RANGE}" "false"
fi

if [[ -f CHANGELOG.md ]]; then
  echo ""
  echo "📄 Extrait CHANGELOG :"
  awk "/^## \\[${NEW_VERSION}\\]/,/^---$/{if(/^---$/) exit; print}" CHANGELOG.md || true
  echo ""
fi

COMMIT_MSG="chore(v2): Release staging ${RELEASE_TAG_NAME}"

release_files=("$ROOT_PACKAGE" "$WEB_PACKAGE" "$VERSION_TXT" CHANGELOG.md)
if [[ -f CHANGELOG_FR.md ]]; then
  release_files+=(CHANGELOG_FR.md)
fi
if [[ "$NO_USER_CHANGELOG" != true ]]; then
  CUTOVER_FILE="$(hatcast_cutover_entry_path "$NEW_VERSION")"
  jq -e --arg version "$NEW_VERSION" '
    .version == $version and
    ([.changes, .changes_en] | all(type == "array" and length > 0 and all(type == "string" and length > 0)))
  ' "$CUTOVER_FILE" >/dev/null || { echo "Notes FR/EN invalides pour $NEW_VERSION." >&2; exit 1; }
  release_files+=("$CHANGELOG_JSON" "${CUTOVER_FILE#"$HATCAST_V2_PROJECT_ROOT"/}")
fi
if [[ "$DRY_RUN" == true ]]; then
  echo "Simulation : $RELEASE_TAG_NAME, préparation locale puis validation du périmètre avant publication."
  exit 0
fi

git add -- "${release_files[@]}"
selection="$(node "$SCRIPT_DIR/release-light.mjs" select "$INTEGRATION" "$NEW_VERSION")"
read -r profile base <<< "$selection"
mandate_trailer=""
if [[ -n "$MANDATE" ]]; then
  mandate_trailer=$'\n'"Hatcast-Mandate: $MANDATE"
fi
git commit -m "$COMMIT_MSG" -m "Hatcast-Tests: $profile
Hatcast-Base: $base
Hatcast-Integration: $INTEGRATION$mandate_trailer"
node "$SCRIPT_DIR/release-light.mjs" scope "$(git rev-parse HEAD)" "$NEW_VERSION"
git tag -a "$RELEASE_TAG_NAME" -m "Staging RC $RELEASE_TAG_NAME ($BUILD_DATE, $GIT_HASH)" \
  -m "Staging-base: $STAGING_BASE"
if [[ -n "$MANDATE" ]]; then
  APPROVED_TESTS="$(git rev-parse HEAD)"
  publish_release_candidate
else
  echo "En attente de validation du périmètre. Après accord : --resume=$RELEASE_TAG_NAME --approve-tests=$(git rev-parse HEAD)"
fi
