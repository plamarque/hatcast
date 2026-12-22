#!/usr/bin/env bash
# Sourced by Cloud Run deployment, after append_env is defined.
# Do not send real notifications from non-production copies of member data.
configure_notification_delivery() {
  if [ "${TARGET_ENV}" = "development" ] || [ "${TARGET_ENV}" = "staging" ]; then
    append_env HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY ""
    append_env HATCAST_NOTIFICATION_EMAIL_ENABLED false
    # Keep subsequent workflow checks consistent with the actual deployment.
    HATCAST_NOTIFICATION_EMAIL_ENABLED=false
    if [ "${TARGET_ENV}" = "staging" ]; then
      # Keep the rehearsal database isolated from automatic reminder and cleanup jobs.
      append_env HATCAST_NOTIFICATION_REMINDER_CRON "-"
      append_env HATCAST_NOTIFICATION_AVAILABILITY_PENDING_REMINDER_CRON "-"
      append_env HATCAST_NOTIFICATION_ORGANIZER_SLA_REMINDER_CRON "-"
      append_env HATCAST_NOTIFICATION_COMPOSITION_INCOMPLETE_REMINDER_CRON "-"
      append_env HATCAST_NOTIFICATION_COMPOSITION_INCOMPLETE_J7_CRON "-"
      append_env SPRING_SESSION_JDBC_CLEANUP_CRON "-"
    fi
    return
  fi
  if [ -n "${HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY}" ]; then
    append_env HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY "${HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY}"
  else
    echo '::warning::HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY not set — server push send disabled until configured'
  fi
  if [ -n "${HATCAST_NOTIFICATION_EMAIL_ENABLED}" ]; then
    append_env HATCAST_NOTIFICATION_EMAIL_ENABLED "${HATCAST_NOTIFICATION_EMAIL_ENABLED}"
  fi
}
