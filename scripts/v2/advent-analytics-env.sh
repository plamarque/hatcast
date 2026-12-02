#!/usr/bin/env bash
# Caller supplies append_env. Never emit credentials to logs.
configure_advent_analytics() {
  if [[ "${TARGET_ENV:-}" != production || "${ADVENT_ANALYTICS_ENABLED:-}" != true ]]; then return 0; fi
  if [[ ! "${ADVENT_ANALYTICS_OPERATOR_ID:-}" =~ ^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$ ]] || [[ -z "${ADVENT_POSTHOG_PROJECT_TOKEN:-}" ]]; then
    echo "::error::Advent analytics enabled without operator ID and project token" >&2
    return 1
  fi
  append_env HATCAST_ADVENT_ANALYTICS_OPERATOR_ID "$ADVENT_ANALYTICS_OPERATOR_ID"
  append_env HATCAST_ADVENT_POSTHOG_PROJECT_TOKEN "$ADVENT_POSTHOG_PROJECT_TOKEN"
}
