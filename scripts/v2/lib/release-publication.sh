# The annotated RC stores the starting point for recovery after a partial push.
release_remote_state() {
  local refs
  refs="$(git ls-remote --refs origin "$STAGING_REF" "$RC_REF" "refs/tags/v$NEW_VERSION")" || return 1
  REMOTE_STAGING="$(awk -v ref="$STAGING_REF" '$2 == ref { print $1 }' <<< "$refs")"
  REMOTE_RC="$(awk -v ref="$RC_REF" '$2 == ref { print $1 }' <<< "$refs")"
  local prod
  prod="$(awk -v ref="refs/tags/v$NEW_VERSION" '$2 == ref { print $1 }' <<< "$refs")"
  if [[ -z "$REMOTE_STAGING" || -n "$prod" ]]; then
    echo "Préproduction indisponible ou version déjà publiée en production." >&2
    return 1
  fi
}

publish_release_candidate() {
  local candidate tag_object already_published=false profile
  candidate="$(git rev-parse --verify "$RC_REF^{commit}")"
  tag_object="$(git rev-parse --verify "$RC_REF")"
  [[ "$(git cat-file -t "$tag_object")" == tag && "$(git rev-parse HEAD)" == "$candidate" ]]
  profile="$(git log -1 --format='%(trailers:key=Hatcast-Tests,valueonly)' "$candidate")"
  if [[ "$profile" == calendrier ]]; then
    if [[ "${APPROVED_TESTS:-}" != "$candidate" ]]; then
      echo "Validation des tests requise pour le SHA complet du candidat." >&2
      return 1
    fi
    node "$SCRIPT_DIR/release-light.mjs" scope "$candidate" "$NEW_VERSION" || return 1
  elif [[ -n "$profile${APPROVED_TESTS:-}" ]]; then
    echo "Profil ou validation incompatible avec le candidat." >&2
    return 1
  fi
  git merge-base --is-ancestor "$STAGING_BASE" "$candidate"
  release_remote_state
  if [[ "$REMOTE_STAGING" != "$STAGING_BASE" && "$REMOTE_STAGING" != "$candidate" ]]; then
    echo "La préproduction a changé. Vérifier la release en cours avant de reprendre." >&2
    return 1
  fi
  if [[ -n "$REMOTE_RC" && "$REMOTE_RC" != "$tag_object" ]]; then
    echo "Le tag distant diffère du tag préparé. Publication interrompue." >&2
    return 1
  fi
  if [[ "$REMOTE_STAGING" == "$candidate" && "$REMOTE_RC" == "$tag_object" ]]; then
    already_published=true
  elif [[ "$REMOTE_STAGING" == "$candidate" ]]; then
    git push origin "$RC_REF:$RC_REF"
  else
    if [[ "$profile" != calendrier ]]; then
      echo "Tests locaux sur le candidat final $candidate"
      "$HATCAST_V2_PROJECT_ROOT/scripts/run_e2e.sh"
    fi
    hatcast_v2_assert_clean
    [[ "$(git rev-parse HEAD)" == "$candidate" && "$(git rev-parse "$RC_REF")" == "$tag_object" ]]
    # Only the branch has a lease. Its expected tip is a verified ancestor.
    git push --atomic --force-with-lease="$STAGING_REF:$STAGING_BASE" origin \
      "$candidate:$STAGING_REF" "$RC_REF:$RC_REF"
  fi
  release_remote_state
  if [[ "$REMOTE_STAGING" != "$candidate" || "$REMOTE_RC" != "$tag_object" ]]; then
    echo "Publication incomplète. Vérifier les références avant de reprendre." >&2
    return 1
  fi
  if [[ "$already_published" == true ]]; then
    echo "Candidat déjà publié. Vérifier le rapport A0 existant avant toute relance."
  elif [[ "$profile" == calendrier ]]; then
    echo "Contrôles ciblés et suite complète indépendante sur GitHub pour $candidate."
  elif bash "$SCRIPT_DIR/a0-dispatch-observation.sh" "$candidate" "$HATCAST_V2_BRANCH_STAGING"; then
    echo "Vérification automatique A0 lancée pour $RELEASE_TAG_NAME ($candidate)."
  else
    echo "⚠️ A0 non lancé pour $candidate. Preuves manquantes à signaler avant production." >&2
  fi
  hatcast_v2_sync_release_artifacts_to_dev "$candidate" "$RELEASE_TAG_NAME"
}
