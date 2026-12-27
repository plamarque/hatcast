# Called by the Cloud Run deploy step after defining append_env.
configure_calendar() {
  local origin key
  case "$TARGET_ENV" in
    development) return 0 ;;
    staging) origin=https://hatcast-v2-staging-730278491306.europe-west9.run.app ;;
    production) origin=https://hatcast.app ;;
    *) return 1 ;;
  esac
  for key in HATCAST_CALENDAR_CLIENT_ID HATCAST_CALENDAR_CLIENT_SECRET HATCAST_CALENDAR_ENCRYPTION_KEY; do
    if [[ -z "${!key:-}" ]]; then
      echo "::error::Missing $key in $TARGET_ENV" >&2
      return 1
    fi
  done
  if [[ "${HATCAST_CALENDAR_REDIRECT_URI:-}" != "$origin/v1/me/google-calendar/callback" ]]; then
    echo "::error::Unexpected Google Calendar callback for $TARGET_ENV" >&2
    return 1
  fi
  if [[ ! "$HATCAST_CALENDAR_ENCRYPTION_KEY" =~ ^[A-Za-z0-9+/]{43}=$ ]]; then
    echo "::error::Expected a 32-byte Base64 Calendar encryption key" >&2
    return 1
  fi
  case "${HATCAST_CALENDAR_SHARING_ENABLED:-}" in
    true|false) ;;
    *) echo "::error::Missing Google Calendar sharing setting" >&2; return 1 ;;
  esac
  for key in HATCAST_CALENDAR_CLIENT_ID HATCAST_CALENDAR_CLIENT_SECRET HATCAST_CALENDAR_ENCRYPTION_KEY HATCAST_CALENDAR_REDIRECT_URI HATCAST_CALENDAR_SHARING_ENABLED; do
    append_env "$key" "${!key}"
  done
}
