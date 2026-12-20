#!/usr/bin/env bash
set -euo pipefail
source "$(dirname "$0")/notification-delivery-env.sh"
output=''
append_env() { output+="$1=$2"$'\n'; }
fail() { echo "FAIL: $*" >&2; exit 1; }
for TARGET_ENV in development staging production; do
  output=''
  HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY=example-private-key
  HATCAST_NOTIFICATION_EMAIL_ENABLED=true
  configure_notification_delivery
  if [[ "$TARGET_ENV" == development || "$TARGET_ENV" == staging ]]; then
    [[ "$output" == *$'HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY=\n'* ]] || fail "$TARGET_ENV push not disabled"
    [[ "$output" == *$'HATCAST_NOTIFICATION_EMAIL_ENABLED=false\n'* ]] || fail "$TARGET_ENV email not disabled"
    [[ "$HATCAST_NOTIFICATION_EMAIL_ENABLED" == false ]] || fail 'subsequent checks see the wrong email state'
    [[ "$output" != *example-private-key* ]] || fail "$TARGET_ENV inherited the private key"
  else
    [[ "$output" == *$'HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY=example-private-key\n'* ]] || fail "$TARGET_ENV push changed"
    [[ "$output" == *$'HATCAST_NOTIFICATION_EMAIL_ENABLED=true\n'* ]] || fail "$TARGET_ENV email changed"
  fi
  for cron in HATCAST_NOTIFICATION_REMINDER_CRON \
    HATCAST_NOTIFICATION_AVAILABILITY_PENDING_REMINDER_CRON \
    HATCAST_NOTIFICATION_ORGANIZER_SLA_REMINDER_CRON \
    HATCAST_NOTIFICATION_COMPOSITION_INCOMPLETE_REMINDER_CRON \
    HATCAST_NOTIFICATION_COMPOSITION_INCOMPLETE_J7_CRON SPRING_SESSION_JDBC_CLEANUP_CRON; do
    if [[ "$TARGET_ENV" == staging ]]; then
      [[ "$output" == *"$cron=-"$'\n'* ]] || fail "$cron not disabled in staging"
    else
      [[ "$output" != *"$cron="* ]] || fail "$cron changed in $TARGET_ENV"
    fi
  done
done
printf '%s\n' 'PASS: development and staging block notification delivery; production keeps its own settings'
