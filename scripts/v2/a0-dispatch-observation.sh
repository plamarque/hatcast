#!/usr/bin/env bash
# Start an observation only; this does not deploy or authorize promotion.
set -euo pipefail
if [[ $# != 2 || ! "$1" =~ ^[a-f0-9]{40}$ || "$2" != 'staging-v2' ]]; then
  echo 'A0: invalid candidate or staging branch' >&2
  exit 2
fi
command -v gh >/dev/null 2>&1 || { echo 'A0: gh unavailable' >&2; exit 1; }
gh workflow run deploy-v2-cloud-run.yml --ref "$2" -f operation=a0-finalize -f "a0_runtime_digest=$1"
