#!/usr/bin/env bash
# Démarre la stack de développement locale **V2** : API Spring + client Angular (proxy /v1 → API).
#
# Usage (depuis la racine du dépôt) :
#   ./scripts/start-dev.sh
#   ./scripts/start-dev.sh --with-push   # build prod + watch + serve dist HTTPS (SW, push, recette MAJ PWA)
#   ./scripts/start-dev.sh --with-push --no-tailscale
#   ./scripts/start-dev.sh --no-tailscale   # sans Tailscale Serve (accès mobile MagicDNS)
#   ./scripts/start-dev.sh --offline   # sans Neon : base H2 locale + comptes seed Improbots
#   ./scripts/start-dev.sh --human-smoke-owner=MARKER  # marqueur non secret du contrôleur smoke
#   ./scripts/start-dev.sh --legacy   # ancien comportement : seulement le serveur V1 (Vue / Vite)
#
# Prérequis : `npm install` à la racine ; JDK 21 pour Gradle.
# Variables : fichier `.env` à la racine du dépôt est chargé automatiquement (toutes les clés `KEY=value`
# reconnues, commentaires `#` ignorés). Utile pour `HATCAST_*`, `VITE_*` (mode --legacy), etc.
#   HATCAST_SKIP_TAILSCALE_SERVE=1 — équivalent à --no-tailscale
#   HATCAST_START_DEV_WITH_PUSH=1 — équivalent à --with-push
#   HATCAST_START_DEV_OFFLINE=1 — équivalent à --offline (H2 local, pas de Neon)
#   HATCAST_NOTIFICATION_EMAIL_ENABLED=true — démarre Mailpit (Docker), force SMTP local pour l’API,
#   désactive CLOUDFLARE_* du .env (Mailpit prioritaire), arrête Mailpit à la fin du script ; voir `.env.example`.
#   --with-push + EMAIL_ENABLED : push (VAPID dans .env) et emails (Mailpit) en parallèle pour story 8.3.
#   --with-push : injecte environment.production.local.ts (gitignored) depuis .env via inject-google-client-id.mjs
#   — environment.ts versionné n’est pas modifié ; build Angular en configuration production-local.
#
# URLs : API http://127.0.0.1:${API_PORT} — front https://localhost:${FRONT_PORT} (TLS, `ng serve --host`).
#   Accès mobile (tailnet) : `tailscale up` si déconnecté, puis Serve → https://<machine>.<tailnet>.ts.net
#   OAuth Google : origine MagicDNS sans :${FRONT_PORT} — voir docs/v2/technical/V2_GOOGLE_OAUTH_SETUP.md
# API : PostgreSQL (Neon) par défaut — exporter HATCAST_DATASOURCE_URL, HATCAST_DATASOURCE_USERNAME,
# HATCAST_DATASOURCE_PASSWORD dans `.env` (Flyway + Spring Session sur cette base).
# Mode --offline : base H2 fichier sous .local/hatcast-offline/ (pas de Neon requis).
# TLS : tous les worktrees réutilisent le certificat mkcert localhost sous le
# checkout v2 (`.local/hatcast-dev-certs/`). HATCAST_WEB_SSL_CERT et
# HATCAST_WEB_SSL_KEY permettent de fournir un autre couple certificat/clé.

set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
# shellcheck source=load-dotenv.sh
source "$ROOT/scripts/load-dotenv.sh"

v2_worktree_root() {
  local path=""
  while IFS= read -r line; do
    case "$line" in
      'worktree '*) path="${line#worktree }" ;;
      'branch refs/heads/v2') printf '%s\n' "$path"; return 0 ;;
    esac
  done < <(git -C "$ROOT" worktree list --porcelain)
  return 1
}

load_worktree_env() {
  local shared_root shared_env
  if [[ -f "$ROOT/.env" ]]; then
    load_dotenv "$ROOT/.env"
    return
  fi
  shared_root="$(v2_worktree_root 2>/dev/null || true)"
  shared_env="${shared_root:+$shared_root/.env}"
  if [[ -n "$shared_env" && -f "$shared_env" ]]; then
    echo "→ Configuration locale partagée depuis le checkout v2"
    load_dotenv "$shared_env"
  fi
}

ensure_shared_web_tls() {
  local shared_root cert_dir cert key
  if [[ -n "${HATCAST_WEB_SSL_CERT:-}" || -n "${HATCAST_WEB_SSL_KEY:-}" ]]; then
    [[ -n "${HATCAST_WEB_SSL_CERT:-}" && -n "${HATCAST_WEB_SSL_KEY:-}" && -r "$HATCAST_WEB_SSL_CERT" && -r "$HATCAST_WEB_SSL_KEY" ]] || {
      echo "✗ HATCAST_WEB_SSL_CERT et HATCAST_WEB_SSL_KEY doivent désigner deux fichiers lisibles." >&2
      return 1
    }
    return
  fi
  shared_root="$(v2_worktree_root 2>/dev/null || true)"
  [[ -n "$shared_root" ]] || shared_root="$ROOT"
  cert_dir="${HATCAST_WEB_SSL_DIR:-$shared_root/.local/hatcast-dev-certs}"
  cert="$cert_dir/localhost.pem"
  key="$cert_dir/localhost-key.pem"
  if [[ ! -f "$cert" || ! -f "$key" ]]; then
    command -v mkcert >/dev/null 2>&1 || {
      echo "✗ mkcert est requis pour créer le certificat localhost partagé." >&2
      return 1
    }
    echo "→ Création du certificat HTTPS localhost partagé…"
    mkdir -p "$cert_dir"
    mkcert -cert-file "$cert" -key-file "$key" localhost 127.0.0.1 ::1
  fi
  export HATCAST_WEB_SSL_CERT="$cert"
  export HATCAST_WEB_SSL_KEY="$key"
}

load_worktree_env
ensure_shared_web_tls

cd "$ROOT"

SKIP_TAILSCALE_SERVE="${HATCAST_SKIP_TAILSCALE_SERVE:-0}"
WITH_PUSH="${HATCAST_START_DEV_WITH_PUSH:-0}"
OFFLINE="${HATCAST_START_DEV_OFFLINE:-0}"
OFFLINE_MAILPIT=0
HUMAN_SMOKE_OWNER_MARKER=""
for arg in "$@"; do
  case "$arg" in
    --no-tailscale) SKIP_TAILSCALE_SERVE=1 ;;
    --with-push | --push-test) WITH_PUSH=1 ;;
    --offline) OFFLINE=1 ;;
    --offline-mailpit) OFFLINE=1; OFFLINE_MAILPIT=1 ;;
    --human-smoke-owner=*)
      HUMAN_SMOKE_OWNER_MARKER="${arg#--human-smoke-owner=}"
      [[ "${HUMAN_SMOKE_OWNER_MARKER}" =~ ^[A-Za-z0-9-]+$ ]] || { echo "Erreur : marqueur smoke invalide." >&2; exit 2; }
      ;;
  esac
done
# Give each launched job its own process group. Both direct signals and the
# smoke controller's group signal reach this shell, which cleans up its jobs.
set -m
if [[ "${HATCAST_SPRING_PROFILE:-}" == *offline* ]]; then
  OFFLINE=1
fi

configure_offline_dev() {
  [[ "$OFFLINE" == "1" ]] || return 0
  if [[ "$WITH_PUSH" == "1" ]]; then
    echo "  ⚠ Mode --with-push ignoré en offline (push/PWA nécessitent le réseau)."
    WITH_PUSH=0
  fi
  echo "→ Mode offline : base H2 locale (.local/hatcast-offline/), pas de Neon"
  unset HATCAST_DATASOURCE_URL HATCAST_DATASOURCE_USERNAME HATCAST_DATASOURCE_PASSWORD
  export HATCAST_SPRING_PROFILE=dev,offline
  export HATCAST_AVATAR_LOCAL_BASE_PATH="$ROOT/.local/hatcast-offline/avatars"
  # A shared .env must never activate notifications in an offline seed stack.
  export HATCAST_NOTIFICATION_EMAIL_ENABLED=false
  export HATCAST_OFFLINE_MAILPIT=false
  if [[ "$OFFLINE_MAILPIT" == 1 ]]; then
    MAILPIT_CONTAINER_NAME="hatcast-invitations-$FRONT_PORT"
    MAILPIT_SMTP_PORT=$((FRONT_PORT + 10000))
    MAILPIT_UI_PORT=$((FRONT_PORT + 11000))
    MAILPIT_UI_URL="http://127.0.0.1:$MAILPIT_UI_PORT"
    export HATCAST_OFFLINE_MAILPIT=true
    export HATCAST_WEB_PUBLIC_ORIGIN="https://localhost:$FRONT_PORT"
  fi
  unset HATCAST_WEB_PUSH_VAPID_PUBLIC_KEY HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY \
    CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_EMAIL_SENDING_API_TOKEN 2>/dev/null || true
  mkdir -p "$ROOT/.local/hatcast-offline"
}

if [[ "${1:-}" == "--legacy" ]]; then
  exec npm run dev -- --host
fi

# Serialize launches within one worktree. A stale lock requires inspection;
# removing an unknown process or guessing ownership would be unsafe.
mkdir -p "$ROOT/.local"
STACK_LOCK="$ROOT/.local/worktree-stack.lock"
if ! mkdir "$STACK_LOCK" 2>/dev/null; then
  echo "✗ Stack déjà lancée ou verrou à examiner : $STACK_LOCK" >&2
  exit 1
fi
printf '%s\n' "$$" >"$STACK_LOCK/owner"
release_stack_lock() {
  if [[ -f "$STACK_LOCK/owner" && ! -L "$STACK_LOCK/owner" && "$(cat "$STACK_LOCK/owner")" == "$$" ]]; then
    rm -f "$STACK_LOCK/owner"
    rmdir "$STACK_LOCK" 2>/dev/null || true
  fi
}
trap release_stack_lock EXIT

# The controller emits only numeric assignments. The reservation remains after exit.
PORT_ASSIGNMENT="$(python3 "$ROOT/scripts/v2/worktree-ports.py" start --worktree "$ROOT" --owner "$$")"
FRONT_PORT="$(sed -n 's/^FRONT_PORT=//p' <<<"$PORT_ASSIGNMENT")"
API_PORT="$(sed -n 's/^API_PORT=//p' <<<"$PORT_ASSIGNMENT")"
[[ "$FRONT_PORT" =~ ^[0-9]+$ && "$API_PORT" =~ ^[0-9]+$ ]] || { echo "Invalid port assignment" >&2; exit 1; }
[[ -z "$HUMAN_SMOKE_OWNER_MARKER" ]] || printf 'HUMAN_SMOKE_PORTS=%s:%s:%s\n' "$HUMAN_SMOKE_OWNER_MARKER" "$FRONT_PORT" "$API_PORT"
export SERVER_PORT="$API_PORT" HATCAST_WEB_PORT="$FRONT_PORT" HATCAST_API_ORIGIN="http://127.0.0.1:$API_PORT"
export SERVER_ADDRESS=127.0.0.1 SERVER_SERVLET_SESSION_COOKIE_NAME="HATCAST_SESSION_${FRONT_PORT}"
export HATCAST_CORS_ALLOWED_ORIGINS="http://localhost:$FRONT_PORT,https://localhost:$FRONT_PORT,http://127.0.0.1:$FRONT_PORT,https://127.0.0.1:$FRONT_PORT"
export HATCAST_CORS_ALLOWED_ORIGIN_PATTERNS="https://*.ts.net:$FRONT_PORT"
python3 - "$ROOT/.local/worktree-proxy.json" "$API_PORT" <<'PYCODE'
import json,sys
with open(sys.argv[1], 'w') as f:
    json.dump({path: {'target': 'http://127.0.0.1:'+sys.argv[2], 'secure': False, 'changeOrigin': path != '/v1'} for path in ('/v1','/actuator')}, f)
PYCODE
API_PID=""
CLEANUP_RAN=0
TAILSCALE_SERVE_URL=""

# LocalAPI If-Match prevents concurrent changes between inspection and update.
TAILSCALE_OWNED=0
TAILSCALE_HOST=""
ensure_tailscale_serve() {
  [[ "$SKIP_TAILSCALE_SERVE" == 1 ]] && return 0
  command -v tailscale >/dev/null 2>&1 || { echo "⚠ Tailscale indisponible : accès mobile non activé."; return 0; }
  local host
  host="$(tailscale status --json 2>/dev/null | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["Self"]["DNSName"].rstrip("."))' 2>/dev/null || true)"
  [[ -n "$host" ]] || { echo "⚠ Tailscale déconnecté : accès mobile non activé."; return 0; }
  if python3 "$ROOT/scripts/v2/tailscale-serve-route.py" create "$host" "$FRONT_PORT"; then
    TAILSCALE_OWNED=1
    TAILSCALE_HOST="$host"
    TAILSCALE_SERVE_URL="https://${host}:${FRONT_PORT}"
    echo "✓ Mobile (tailnet) : $TAILSCALE_SERVE_URL"
  else
    echo "⚠ Route Tailscale non créée ou état incertain : accès mobile non confirmé."
  fi
}
stop_tailscale_serve() {
  [[ "$TAILSCALE_OWNED" == 1 ]] || return 0
  if ! python3 "$ROOT/scripts/v2/tailscale-serve-route.py" remove "$TAILSCALE_HOST" "$FRONT_PORT"; then
    echo "⚠ Route Tailscale modifiée ou inaccessible ; elle est conservée."
  fi
}

MAILPIT_CONTAINER_ID=""
MAILPIT_CONTAINER_NAME="${HATCAST_MAILPIT_CONTAINER_NAME:-hatcast-mailpit}"
MAILPIT_SMTP_PORT="${HATCAST_MAILPIT_SMTP_PORT:-1025}"
MAILPIT_UI_PORT="${HATCAST_MAILPIT_UI_PORT:-8025}"
MAILPIT_UI_URL="http://127.0.0.1:${MAILPIT_UI_PORT}"

mailpit_enabled() {
  [[ "$OFFLINE_MAILPIT" == 1 || "${HATCAST_NOTIFICATION_EMAIL_ENABLED:-false}" == "true" ]]
}

warn_push_vapid_config() {
  [[ "$WITH_PUSH" == "1" ]] || return 0
  local missing=0
  if [[ -z "${HATCAST_WEB_PUSH_VAPID_PUBLIC_KEY:-}" ]]; then
    echo "  ⚠ HATCAST_WEB_PUSH_VAPID_PUBLIC_KEY absent — opt-in push (/compte) impossible."
    missing=1
  fi
  if [[ -z "${HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY:-}" ]]; then
    echo "  ⚠ HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY absent — envoi push serveur (story 8.3) ignoré."
    missing=1
  fi
  if [[ "$missing" -eq 0 ]]; then
    echo "✓ Clés VAPID Web Push présentes (.env)"
  fi
}

# Met à jour version.local.txt (gitignored) pour le dev local — ne pas toucher version.txt versionné.
patch_local_version_txt() {
  # shellcheck source=scripts/v2/lib/version-txt.sh
  source "$ROOT/scripts/v2/lib/version-txt.sh"
  local version_txt="$ROOT/apps/web/public/version.txt"
  local version_local_txt="$ROOT/apps/web/public/version.local.txt"
  local version build_date git_hash build_time
  version="$(head -1 "$version_txt" 2>/dev/null | tr -d '\r\n' || true)"
  [[ -n "$version" ]] || version="0.0.0-SNAPSHOT"
  build_date="$(date +%Y-%m-%d)"
  git_hash="$(git -C "$ROOT" rev-parse --short HEAD 2>/dev/null || echo unknown)"
  build_time="$(date '+%Y-%m-%dT%H:%M:%S%z')"
  write_version_txt "$version" "$build_date" "$git_hash" "$build_time" local "$version_local_txt"
  echo "✓ version.local.txt (${git_hash}, canal local) — version.txt inchangé"
}

# Régénère environment.production.local.ts (gitignored) depuis .env — build prod local --with-push.
inject_web_prod_environment() {
  [[ "$WITH_PUSH" == "1" ]] || return 0

  if [[ -z "${GOOGLE_OAUTH_WEB_CLIENT_ID:-}" && -n "${HATCAST_GOOGLE_OAUTH_WEB_CLIENT_ID:-}" ]]; then
    export GOOGLE_OAUTH_WEB_CLIENT_ID="$HATCAST_GOOGLE_OAUTH_WEB_CLIENT_ID"
  fi

  if [[ -z "${GOOGLE_OAUTH_WEB_CLIENT_ID:-}" ]]; then
    echo "  ✗ GOOGLE_OAUTH_WEB_CLIENT_ID ou HATCAST_GOOGLE_OAUTH_WEB_CLIENT_ID requis dans .env pour le build prod (--with-push)."
    exit 1
  fi

  local fb_missing=0
  for v in HATCAST_FIREBASE_WEB_API_KEY HATCAST_FIREBASE_AUTH_DOMAIN HATCAST_FIREBASE_PROJECT_ID; do
    if [[ -z "${!v:-}" ]]; then
      fb_missing=1
    fi
  done
  if [[ "$fb_missing" -eq 1 ]]; then
    echo "  ⚠ HATCAST_FIREBASE_* incomplet — formulaire email/mot de passe masqué (Google seul)."
  else
    echo "✓ Config Firebase Identity Platform (.env) → injection dans environment.production.local.ts"
  fi

  echo "→ Injection environment.production.local.ts pour build production-local (inject-google-client-id.mjs)…"
  HATCAST_ENV_OUTPUT=environment.production.local.ts node "$ROOT/apps/web/scripts/inject-google-client-id.mjs"
}

# start-dev pilote Mailpit : SMTP local pour bootRun (ignore SPRING_MAIL_* Gmail et CLOUDFLARE_* du .env).
configure_local_mailpit_smtp() {
  mailpit_enabled || return 0
  export SPRING_MAIL_HOST=127.0.0.1
  export SPRING_MAIL_PORT="${MAILPIT_SMTP_PORT}"
  unset SPRING_MAIL_USERNAME SPRING_MAIL_PASSWORD \
    SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH \
    SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE \
    CLOUDFLARE_ACCOUNT_ID CLOUDFLARE_EMAIL_SENDING_API_TOKEN 2>/dev/null || true
}

ensure_mailpit() {
  mailpit_enabled || return 0

  if ! command -v docker >/dev/null 2>&1; then
    echo "  ✗ Docker introuvable — Mailpit isolé indisponible." >&2
    return 1
  fi

  if ! docker info >/dev/null 2>&1; then
    echo "  ✗ Docker daemon indisponible — Mailpit isolé indisponible." >&2
    return 1
  fi

  # Existing containers or occupied ports can belong to another stack. Never
  # reuse or restart them: fail closed before configuring this API's SMTP.
  if docker ps -a --format '{{.Names}}' | grep -qx "$MAILPIT_CONTAINER_NAME"; then
    echo "✗ Mailpit ${MAILPIT_CONTAINER_NAME} existe déjà ; choisissez un nom et des ports libres pour cette stack." >&2
    return 1
  fi
  if mailpit_smtp_port_open || (command -v nc >/dev/null 2>&1 && nc -z 127.0.0.1 "$MAILPIT_UI_PORT" >/dev/null 2>&1); then
    echo "✗ Un port Mailpit est occupé ; choisissez des ports libres pour cette stack." >&2
    return 1
  fi
  echo "→ Démarrage Mailpit (SMTP :${MAILPIT_SMTP_PORT}, UI :${MAILPIT_UI_PORT})…"
  if ! MAILPIT_CONTAINER_ID="$(docker run --rm -d \
    --name "$MAILPIT_CONTAINER_NAME" \
    -p "127.0.0.1:${MAILPIT_SMTP_PORT}:1025" \
    -p "127.0.0.1:${MAILPIT_UI_PORT}:8025" \
    axllent/mailpit)"; then
    echo "✗ Impossible de démarrer Mailpit isolé ; la stack n’est pas lancée." >&2
    return 1
  fi
  [[ "$MAILPIT_CONTAINER_ID" =~ ^[a-f0-9]{12,64}$ ]] || { echo "✗ Identité Mailpit invalide." >&2; return 1; }
  echo "✓ Mailpit démarré — UI ${MAILPIT_UI_URL}"

  wait_for_mailpit_smtp
}

mailpit_smtp_port_open() {
  if command -v nc >/dev/null 2>&1; then
    nc -z 127.0.0.1 "$MAILPIT_SMTP_PORT" >/dev/null 2>&1
    return $?
  fi
  (echo >/dev/tcp/127.0.0.1/"$MAILPIT_SMTP_PORT") >/dev/null 2>&1
}

stop_mailpit() {
  [[ -n "$MAILPIT_CONTAINER_ID" ]] || return 0
  command -v docker >/dev/null 2>&1 || return 0
  echo "→ Arrêt du Mailpit créé par cette stack…"
  docker stop "$MAILPIT_CONTAINER_ID" >/dev/null 2>&1 || true
}

wait_for_mailpit_smtp() {
  mailpit_enabled || return 0

  local i
  for ((i = 0; i < 40; i++)); do
    if mailpit_smtp_port_open; then
      [[ "$i" -gt 0 ]] && echo "✓ Mailpit SMTP prêt (:${MAILPIT_SMTP_PORT})"
      return 0
    fi
    sleep 0.25
  done
  echo "  ✗ Mailpit SMTP :${MAILPIT_SMTP_PORT} injoignable après 10 s." >&2
  return 1
}

stop_api_tree() {
  [[ -z "$API_PID" ]] && return 0
  if ! kill -0 "$API_PID" 2>/dev/null; then
    return 0
  fi
  # Tuer le groupe de processus (Gradle wrapper + JVM enfant).
  if kill -TERM -"$API_PID" 2>/dev/null; then
    :
  else
    kill -TERM "$API_PID" 2>/dev/null || true
  fi
  local i
  for ((i = 0; i < 40; i++)); do
    kill -0 "$API_PID" 2>/dev/null || break
    sleep 0.5
  done
  if kill -0 "$API_PID" 2>/dev/null; then
    kill -KILL -"$API_PID" 2>/dev/null || kill -KILL "$API_PID" 2>/dev/null || true
  fi
  wait "$API_PID" 2>/dev/null || true
}

WEB_WATCH_PID=""
WEB_SERVE_PID=""
WEB_BUILD_PID=""

stop_web_job() {
  local pid="$1"
  [[ -n "$pid" ]] || return 0
  kill -0 "$pid" 2>/dev/null || return 0
  # With job control enabled this child owns its process group. Restrict the
  # signal to jobs still tracked by this shell, avoiding reused unrelated PIDs.
  if jobs -pr | grep -Fxq "$pid"; then
    kill -TERM -- "-$pid" 2>/dev/null || kill -TERM "$pid" 2>/dev/null || true
    local i
    for ((i = 0; i < 20; i++)); do
      jobs -pr | grep -Fxq "$pid" || break
      sleep 0.25
    done
    if jobs -pr | grep -Fxq "$pid"; then
      kill -KILL -- "-$pid" 2>/dev/null || kill -KILL "$pid" 2>/dev/null || true
    fi
    wait "$pid" 2>/dev/null || true
  fi
}

stop_web_stack() {
  stop_web_job "$WEB_SERVE_PID"
  stop_web_job "$WEB_WATCH_PID"
  stop_web_job "$WEB_BUILD_PID"
  WEB_SERVE_PID=""
  WEB_WATCH_PID=""
  WEB_BUILD_PID=""
}

cleanup() {
  local ec=$?
  [[ "$CLEANUP_RAN" -eq 1 ]] && exit "$ec"
  CLEANUP_RAN=1
  echo ""
  echo "Arrêt de la stack…"
  stop_tailscale_serve
  stop_web_stack
  stop_api_tree
  stop_mailpit
  release_stack_lock
  exit "$ec"
}
trap cleanup EXIT INT TERM

if [[ ! -x "$ROOT/services/api/gradlew" ]]; then
  echo "Erreur : services/api/gradlew introuvable ou non exécutable."
  exit 1
fi

configure_offline_dev
patch_local_version_txt
ensure_mailpit
configure_local_mailpit_smtp
if [[ "$WITH_PUSH" == "1" ]]; then
  echo "→ Mode notifications push (--with-push) : build production + watch + serve HTTPS statique (MAJ PWA recette)."
  warn_push_vapid_config
fi
echo ""

echo "→ Démarrage de l’API Spring (port ${API_PORT})…"
(
  cd "$ROOT/services/api"
  exec ./gradlew bootRun --no-daemon
) &
API_PID=$!

# Gradle --no-daemon still creates a single-use daemon in a separate process
# group. Verify the listener's parent chain reaches the wrapper we launched.
api_is_descendant() {
  local pid="$1" parent depth
  for ((depth=0; depth<64; depth++)); do
    [[ "$pid" == "$API_PID" ]] && return 0
    [[ "$pid" =~ ^[0-9]+$ && "$pid" -gt 1 ]] || return 1
    parent="$(ps -o ppid= -p "$pid" 2>/dev/null | tr -d '[:space:]')"
    [[ "$parent" =~ ^[0-9]+$ && "$parent" != "$pid" ]] || return 1
    pid="$parent"
  done
  return 1
}

# A health endpoint alone is not proof: a foreign listener can win the bind
# race after reservation. Every listener must descend from the API wrapper.
api_listener_state() {
  local listeners rc pid
  command -v lsof >/dev/null 2>&1 || { echo unknown; return; }
  if listeners="$(lsof -nP -tiTCP:"$API_PORT" -sTCP:LISTEN 2>/dev/null)"; then rc=0; else rc=$?; fi
  [[ "$rc" == 1 ]] && { echo free; return; }
  [[ "$rc" == 0 && -n "$listeners" ]] || { echo unknown; return; }
  kill -0 "$API_PID" 2>/dev/null || { echo unknown; return; }
  while IFS= read -r pid; do
    [[ "$pid" =~ ^[0-9]+$ ]] || { echo unknown; return; }
    api_is_descendant "$pid" || { echo foreign; return; }
  done <<<"$listeners"
  echo owned
}

echo "→ Attente de actuator/health…"
ready=0
for _ in $(seq 1 120); do
  if ! kill -0 "$API_PID" 2>/dev/null; then
    echo "✗ L’API s’est arrêtée avant d’être prête (voir les logs ci-dessus)."
    exit 1
  fi
  listener_state="$(api_listener_state)"
  case "$listener_state" in
    foreign) echo "✗ Le port API est utilisé par un autre processus ; aucune action ne lui est envoyée." >&2; exit 1 ;;
    unknown) echo "✗ Impossible de vérifier le propriétaire du port API ; démarrage arrêté." >&2; exit 1 ;;
    owned)
      if curl -sf "http://127.0.0.1:${API_PORT}/actuator/health" >/dev/null 2>&1; then
        [[ "$(api_listener_state)" == owned ]] || { echo "✗ Le propriétaire du port API a changé." >&2; exit 1; }
        ready=1
        break
      fi
      ;;
    free) ;;
    *) echo "✗ État du port API invalide." >&2; exit 1 ;;
  esac
  sleep 1
done

if [[ "$ready" -ne 1 ]]; then
  echo "✗ Timeout : l’API n’a pas répondu sur http://127.0.0.1:${API_PORT}/actuator/health"
  exit 1
fi

echo "✓ API prête : http://127.0.0.1:${API_PORT}"
echo ""
ensure_tailscale_serve
echo ""
if [[ "$WITH_PUSH" == "1" ]]; then
  echo "→ Démarrage du front (build production + watch + serve dist HTTPS, port ${FRONT_PORT})…"
else
  echo "→ Démarrage du client Angular (ng serve, port ${FRONT_PORT} par défaut)…"
fi
echo ""
echo "  Stack V2 :"
echo "    • API   : http://127.0.0.1:${API_PORT}"
if [[ "$WITH_PUSH" == "1" ]]; then
  echo "    • Front : https://localhost:${FRONT_PORT}  (TLS ; dist/ statique + ng build --watch ; SW + recette MAJ PWA)"
  echo "      Attendre ~30 s après chargement pour l’enregistrement du SW ; activer push sur /compte."
else
  echo "    • Front : https://localhost:${FRONT_PORT}  (TLS ; ng serve --host 127.0.0.1 ; mode dev, pas de push)"
  echo "      Push local : relancer avec --with-push (voir DEVELOPMENT.md)."
fi
if [[ -n "$TAILSCALE_SERVE_URL" ]]; then
  echo "    • Mobile : $TAILSCALE_SERVE_URL  (Tailscale Serve ; OAuth : même origine dans Google Cloud)"
fi
if mailpit_enabled; then
  echo "    • Mailpit : ${MAILPIT_UI_URL}  (SMTP 127.0.0.1:${MAILPIT_SMTP_PORT} ; conteneur ${MAILPIT_CONTAINER_NAME})"
fi
if [[ "$OFFLINE" == "1" ]]; then
  echo "    • Offline : connexion seed sur /connexion — ex. charlene@seed.improbots.test / charlene"
  echo "      Reset base : rm -rf .local/hatcast-offline/ puis relancer --offline"
  echo "      Google OAuth et Identity Platform réels indisponibles sans réseau."
fi
echo ""
echo "  Ctrl+C arrête le front, l’API et Mailpit (la route Tailscale créée est retirée)."
echo ""

cd "$ROOT"
# `--` obligatoire : transmet les flags à `ng serve` (pas à npm intermédiaire).
if [[ "$WITH_PUSH" == "1" ]]; then
  inject_web_prod_environment
  echo "→ Build production initial (ngsw.json + SW)…"
  npm run build -w @hatcast/web -- --configuration=production &
  WEB_BUILD_PID=$!
  wait "$WEB_BUILD_PID"
  WEB_BUILD_PID=""
  echo "→ Watch rebuild production (dist/)…"
  npm run build:watch:prod -w @hatcast/web &
  WEB_WATCH_PID=$!
  echo "→ Front HTTPS statique depuis dist/ (port ${FRONT_PORT}, proxy /v1 → API)…"
  npm run serve:dist:https -w @hatcast/web &
  WEB_SERVE_PID=$!
  wait "$WEB_SERVE_PID"
else
  npm run dev -w @hatcast/web -- --host 127.0.0.1 --port "$FRONT_PORT" --proxy-config "$ROOT/.local/worktree-proxy.json" \
    --ssl-cert "$HATCAST_WEB_SSL_CERT" --ssl-key "$HATCAST_WEB_SSL_KEY" &
  WEB_SERVE_PID=$!
  wait "$WEB_SERVE_PID"
fi
