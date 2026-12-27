#!/usr/bin/env bash
# Exercise the real BMad 7 controller on a disposable Git repository.
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
tmp="$(mktemp -d "${TMPDIR:-/tmp}/hatcast-story-status.XXXXXX")"
trap 'rm -rf "${tmp}"' EXIT
cd "${tmp}"
git init -q
git config user.name "HatCast fixture"
git config user.email test@example.invalid
cp -R "${root}/_bmad" .
mkdir -p scripts/v2
cp "${root}/scripts/v2/story-status-sync.py" scripts/v2/
tree="_bmad-output/initiative-hatcast"
folder="${tree}/tickets/epic-23"
mkdir -p "${folder}/tickets"
printf '%s\n' '---' 'type: initiative' 'title: Fixture' '---' > "${tree}/initiative-hatcast.md"
printf '%s\n' '---' 'type: epic' 'title: Fixture' '---' > "${folder}/epic-23.md"
printf '%s\n' '[[epic]]' 'id = 23' 'slug = "epic-23"' 'title = "Fixture"' > "${tree}/tickets/tickets.toml"
cat > "${folder}/tickets/tickets.toml" <<'TOML'
[[entry]]
id = "3a"
type = "story"
title = "Préparer les rôles"
v6_key = "23-3a-préparer-les-rôles"
[[entry]]
id = 4
type = "story"
title = "Suite"
after = ["3a"]
[[entry]]
id = 5
type = "story"
title = "En attente"
unknown = "Confirmer le périmètre"
TOML
printf 'raise SystemExit(1)\n' > scripts/v2/story-checks.py
git add .
git commit -qm "test: Create ticket fixture"
key=23-3a-preparer-les-roles
plan="${folder}/tickets/story-3a-plan.md"
controller() { python3 scripts/v2/story-status-sync.py "$@"; }
reject() { if controller "$@" >/dev/null 2>&1; then echo "Unexpected success: $*" >&2; exit 1; fi; }
reject --check-key 23-4-suite
reject --check-key 23-5-en-attente
reject --check-key 23-3a-wrong
reject --story-key "${key}"
git switch -qc "feat/${key}"
git config "hatcast.story.${key}.baseline" "$(git rev-parse HEAD)"
controller --story-key "${key}" | grep -Fx 'TRACKING=added'
controller --story-key "${key}" | grep -Fx 'TRACKING=present'
grep -Fx "feature_branch: feat/${key}" "${plan}"
grep -Fx "baseline_revision: $(git rev-parse HEAD)" "${plan}"
reject --set-status "${key}=done"
controller --set-status "${key}=built"
before="$(shasum -a 256 "${plan}")"
reject --set-status "${key}=done"
test "${before}" = "$(shasum -a 256 "${plan}")"
printf 'raise SystemExit(0)\n' > scripts/v2/story-checks.py
controller --set-status "${key}=done"
grep -Fx 'status: done' "${plan}"
reject --check-key "${key}"
controller --check-key 23-4-suite
echo "PASS: story status synchronization"
