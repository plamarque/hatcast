# Development guide (HatCast)

**Location:** Repository root. Development setup is project-wide; root makes it easy to find next to README and other normative docs.

How to run locally, run tests, build, and deploy. For architecture and product intent, see ARCH.md and SPEC.md.

---

## Prerequisites

- **Node.js** 20.x (recommended; matches Cloud Functions runtime). Check: `node -v`.
- **npm** (e.g. from Node install). Install deps: `npm ci` or `npm install`.
- **Firebase:** Optional for local UI-only; required for Functions and full E2E. Install Firebase CLI if you deploy: `npm install -g firebase-tools` (or use npx).

---

## Environment and secrets

- **Local:** Copy `.env.example` to `.env.local` (or `.env`). Fill in Firebase and other keys. All client config uses `VITE_*` so Vite can inject it. Do not commit `.env.local` or `.env`.
- **Variables used in app (see CI and configService):**  
  `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, `VITE_FIREBASE_MEASUREMENT_ID`,  
  `VITE_ENVIRONMENT`, `VITE_FIRESTORE_DATABASE`, `VITE_STORAGE_PREFIX`.  
  Optional: `VITE_GOOGLE_MAPS_API_KEY`, `VITE_HTTPS_CERT_PATH`, `VITE_HTTPS_KEY_PATH`.
- **Secrets:** Never commit secrets. CI uses GitHub Actions secrets (e.g. `FIREBASE_API_KEY`, ...) and writes a `.env` at build time. Functions use Firebase/Google Cloud config (e.g. `defineSecret` if used).

---

## Assets

- **Static images:** Put them in `legacy/public/img/` and reference them as `/img/filename` (e.g. `/img/slide-1.jpg`). Full convention in [ARCH.md](ARCH.md) (Static assets).

---

## Run locally

- **Dev server (default):**  
  `npm run dev`  
  Serves the app (default port 5173). Uses `.env.local` / `.env` for Vite env.

- **Dev server (network / mobile):**  
  `npm run dev -- --host`  
  Serves on all interfaces (e.g. https://192.168.x.x:5173 if HTTPS is set). HTTPS needs cert/key; see [`legacy/vite.config.js`](legacy/vite.config.js) (cert paths default to PEM files at repo root) and project rules (e.g. `.cursor/rules/dev-server.mdc`).

- **Preview production build:**  
  `npm run build` then `npm run preview`  
  Serves the built `legacy/dist` locally.

### V2 — API Spring + client Angular (OAuth Google)

Stack : [`services/api/`](services/api/) (Kotlin / Spring Boot) et [`apps/web/`](apps/web/) (**Angular 21** + Material, démo OAuth sur la route par défaut). Ne modifie pas la V1 sous `legacy/`.

1. Créer un client OAuth **Web** dans Google Cloud Console ; ajouter l’origine JavaScript **`https://localhost:4200`** (dev Angular avec TLS par défaut, voir `apps/web/angular.json` → `serve.options.ssl`). Ajouter d’autres origines si vous utilisez `127.0.0.1`, le réseau local (`--host`), ou du HTTP sans SSL.
2. **Neon (V2)** : créer ou utiliser la branche **`local`** dans le projet Neon ; renseigner `HATCAST_DATASOURCE_URL`, `HATCAST_DATASOURCE_USERNAME`, `HATCAST_DATASOURCE_PASSWORD` dans **`.env`** (voir [`.env.example`](.env.example)). Cette branche est **distincte** de **`development`**, utilisée par Cloud Run `hatcast-v2-dev` — voir [ADR-0009](docs/adr/0009-neon-postgres-environments.md).
   - **Coût Free / scale-to-zero (OPS-12)** : le plan Free limite à **100 CU-h/mois** et **0,5 Go** ; scale-to-zero est forcé. Hikari est réglé (`minimum-idle: 0`, `idle-timeout: 60s`) pour laisser Neon passer Idle après ~5 min sans SQL — détail [DEPLOY_V2_CLOUD_RUN.md](docs/v2/technical/DEPLOY_V2_CLOUD_RUN.md) §5.2.1. Pour ne **pas** brûler de CU-h sur le poste, préférer **`--offline`** (H2). Sur Cloud Run, garder l’URL JDBC **poolée** Neon (§5.2).
3. **API** : `cd services/api && export HATCAST_GOOGLE_OAUTH_WEB_CLIENT_ID="…" && ./gradlew bootRun` (port **8080**). Pour **email / mot de passe (Identity Platform)**, renseigner aussi `GOOGLE_APPLICATION_CREDENTIALS` (compte de service GCP) dans `.env` — voir [DEPLOY_V2_CLOUD_RUN.md](docs/v2/technical/DEPLOY_V2_CLOUD_RUN.md) §6.1.

**Identity Platform — config client Angular (Google + email sur `/connexion`)** : le SPA lit la config au **build** (`environment.*.ts`), pas le `.env` à l’exécution. Deux chemins :

| Mode | Fichier | Comment le remplir |
|------|---------|-------------------|
| Dev classique (`./scripts/start-dev.sh`, `ng serve`) | `apps/web/src/environments/environment.development.ts` | Éditer `googleOAuthWebClientId` + bloc `firebase` (`apiKey`, `authDomain`, `projectId`) |
| Recette prod locale (`--with-push`) | `apps/web/src/environments/environment.production.local.ts` (**gitignored**) | `.env` : `HATCAST_GOOGLE_OAUTH_WEB_CLIENT_ID`, `HATCAST_FIREBASE_*`, etc. — `start-dev.sh` injecte ce fichier via [`inject-google-client-id.mjs`](apps/web/scripts/inject-google-client-id.mjs) puis build `production-local` ; **`environment.ts` versionné inchangé** |
| Cloud Run / CI | `environment.ts` (build Docker) | Secrets GitHub `GOOGLE_OAUTH_WEB_CLIENT_ID`, `HATCAST_FIREBASE_*` — voir [DEPLOY_V2_CLOUD_RUN.md](docs/v2/technical/DEPLOY_V2_CLOUD_RUN.md) |

**Web Push (V2, story 8.1 + 8.3)** : renseigner `HATCAST_WEB_PUSH_VAPID_PUBLIC_KEY` et `HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY` dans `.env` (même paire que V1 / Firebase Console). L’API expose la clé publique via `GET /v1/config/public`. Le mode dev standard (`ng serve` development) **désactive** le service worker → pas de push. Pour recetter push, PWA, **et** auth email comme en prod :

```bash
# .env : HATCAST_WEB_PUSH_VAPID_* + HATCAST_FIREBASE_* + HATCAST_GOOGLE_OAUTH_WEB_CLIENT_ID
# optionnel : HATCAST_NOTIFICATION_EMAIL_ENABLED=true (Mailpit)
./scripts/start-dev.sh --with-push
```

Équivalent : `HATCAST_START_DEV_WITH_PUSH=1`. Alias : `--push-test`. Le front : **build Angular production + watch** vers `dist/`, servi en **HTTPS statique** (port assigné, service worker actif) — pas `ng serve`. Mailpit reste géré comme d’habitude si l’email est activé. Déclencheur MEP : **Publier le spectacle** (`open-availability`), pas la seule création brouillon. Voir [DEPLOY_V2_CLOUD_RUN.md](docs/v2/technical/DEPLOY_V2_CLOUD_RUN.md).

**Installation PWA en local** : recetter l’install native sur l’URL HTTPS locale affichée par le script (même commande `--with-push`). Sur une URL Tailscale `*.ts.net` ou `.local`, Chrome peut afficher « Non sécurisé » et bloquer l’invite native : le client ouvre alors uniquement le dialog d’étapes manuelles (pas de message « Note importante » côté membre). Détail : [ISSUES.md](ISSUES.md) **LIMIT-003**.

**Invitations fictives.** Avec `./scripts/start-dev.sh --offline --offline-mailpit`, seules les invitations sont capturées en SMTP sur le Mac. Ouvrir l’URL Mailpit affichée au démarrage (port du front + 11000). Le lien reçu ouvre le front local sur le Mac. Le conteneur et ses messages disparaissent à l’arrêt. Sans cette option, l’aperçu offline reste dans HatCast.

**Notifications email (V2, story 8.3)** : dans `.env`, `HATCAST_NOTIFICATION_EMAIL_ENABLED=true` (+ optionnel `HATCAST_NOTIFICATION_EMAIL_FROM`). Avec **`./scripts/start-dev.sh`** (recommandé) : le script démarre **Mailpit** via Docker, force `SPRING_MAIL_HOST=127.0.0.1:1025` pour l’API, attend le SMTP, arrête uniquement le conteneur qu’il a créé à la fin. Si le nom ou les ports sont occupés, le lancement échoue ; choisir un nom et des ports distincts via `HATCAST_MAILPIT_CONTAINER_NAME`, `HATCAST_MAILPIT_SMTP_PORT` et `HATCAST_MAILPIT_UI_PORT`. Le mode offline désactive les notifications email et les clés push, même si le `.env` partagé les active. UI de recette : **http://127.0.0.1:8025**. Pas de `SPRING_MAIL_*` local requis (les lignes Gmail du `.env` sont ignorées par le script). **`npm run dev:api` seul** ne démarre pas Mailpit — utiliser `start-dev.sh` pour tester l’envoi email. Staging/prod : secrets GitHub `SPRING_MAIL_*` (Gmail), pas Mailpit.
4. **Client** : dans `apps/web`, éditer `src/environments/environment.development.ts` et renseigner `googleOAuthWebClientId` (même valeur publique que l’API) et, pour email/mot de passe, le bloc `firebase`, puis `npm install && npm run dev` (port **4200** en **HTTPS** ; le proxy envoie `/v1` et `/actuator` vers l’API en HTTP, voir `proxy.conf.json`). Routes : **`/`** redirige selon la session ; **`/connexion`** (Google + email si config Firebase présente) ; **`/accueil`** une fois connecté. Au premier chargement, le navigateur peut avertir sur le certificat de dev — accepter pour localhost.

**Tout-en-un (recommandé) :** `./scripts/start-dev.sh` à la racine — démarre l’API puis le client Angular en HTTPS sur `127.0.0.1`. Dans un worktree, il recharge le `.env` du checkout `v2` si le worktree n’en a pas, et réutilise le certificat mkcert `localhost` partagé sous `v2/.local/hatcast-dev-certs/`; ces fichiers locaux ne sont pas versionnés. Les variables `HATCAST_WEB_SSL_CERT` et `HATCAST_WEB_SSL_KEY` permettent de fournir un autre couple certificat/clé. **E2E :** arrêter ce script puis `./scripts/run_e2e.sh` (voir § Tests).

### Ports des stacks locales par worktree

`./scripts/v2/story-branch.sh start STORY_KEY` réserve une paire de ports pour le worktree. Pour un worktree existant, `python3 scripts/v2/worktree-ports.py reserve` la réserve à la demande ; `python3 scripts/v2/worktree-ports.py inspect` affiche `FRONT_PORT` et `API_PORT`. `./scripts/start-dev.sh --offline` vérifie leur disponibilité et affiche les URL réelles. Si un autre processus occupe un des deux ports, une nouvelle paire libre est attribuée ; aucun processus étranger n’est arrêté. Une réservation reste associée au worktree après l’arrêt de la stack et devient réutilisable après sa suppression. Le registre partagé ignoré est reconstruit depuis les métadonnées ignorées des worktrees enregistrés ; un état incohérent bloque l’allocation. La réservation ne peut empêcher une application extérieure de prendre un port ultérieurement. Un verrou empêche deux lancements simultanés dans le même worktree ; après une interruption brutale, examiner le verrou `.local/worktree-stack.lock` et son propriétaire avant toute suppression manuelle.

Le front Angular et le serveur statique `--with-push` écoutent uniquement sur `127.0.0.1`, y compris avec `--no-tailscale`. Si Tailscale est disponible et connecté, le script essaie de créer une route HTTPS dédiée au port du front et affiche l’URL explicite `https://<machine>.<tailnet>.ts.net:<port>`. Utiliser cette URL sur un téléphone du tailnet ; `--no-tailscale` désactive cette étape. La création et le retrait utilisent la LocalAPI macOS system-extension avec une version ETag : si l’accès conditionnel est indisponible ou si la configuration change simultanément, la route est conservée et l’accès mobile n’est pas confirmé. À l’arrêt, seule une route créée par cette stack et toujours identique est retirée. L’authentification Google nécessite une origine autorisée correspondante ; le mode offline utilise les comptes seed.

Les tests E2E gardent leurs ports fixes 4200 et 8080 : le diagnostic `story-worktree-runtime.sh inspect` vérifie séparément leur disponibilité. La clôture locale ne déclenche ni push ni déploiement.

### Recette manuelle V2 depuis un worktree

Pour remettre une URL à une personne afin qu’elle teste un développement V2, démarrer la **stack complète** depuis le worktree :

```bash
./scripts/start-dev.sh --offline
```

Ce mode est le défaut sûr pour une recette locale : il démarre l’API Spring en profil `dev,offline`, une base H2 gitignorée propre au worktree et le front HTTPS sur le port attribué au worktree et affiché au démarrage. Il ne demande ni `.env`, ni Neon, ni Identity Platform réel. Pour les comptes seed, utiliser l’adresse complète `prenom@seed.improbots.test` — par exemple `patrice@seed.improbots.test` / `patricep`.

`npm run dev:web:v2` et `ng serve` ne démarrent que le front et son proxy `/v1` : ils sont utiles uniquement si une API **compatible et déjà vérifiée** écoute sur `127.0.0.1:8080`. Ne pas les utiliser seuls pour une recette humaine, sinon la connexion et les actions métier échouent avec une indisponibilité du service.

Avant de transmettre l’URL, vérifier la chaîne complète : le front doit répondre sur `/connexion`, `/actuator/health` doit répondre sur l’API et `/v1/auth/me` doit répondre `401` avant connexion. Garder le processus `start-dev.sh` actif pendant la recette. S’il faut libérer les ports attribués, n’arrêter que la stack locale identifiée comme appartenant au même worktree.

### Clôturer une story

Une demande explicite de clôture suit la politique locale définie dans [AGENTS.md](AGENTS.md#clôture-dune-story). Elle met à jour le tracker par son contrôleur, intègre dans `v2`, puis retire seulement le worktree et la branche locale dédiés, une fois l'intégration vérifiée. Push, déploiement et suppression distante restent des autorisations séparées.

**Mode offline (sans Neon / sans internet)** : si la branche Neon `local` est injoignable (train, avion, etc.), **ou** pour éviter de consommer des CU-h Free, lancer avec une base H2 locale et les seeds Les Improbots :

```bash
./scripts/start-dev.sh --offline
# équivalent : HATCAST_START_DEV_OFFLINE=1 ./scripts/start-dev.sh
```

- Base H2 fichier : `.local/hatcast-offline/` (gitignored) — persiste entre redémarrages API.

Pour activer l’aperçu Avent dans ce seul environnement isolé, fournir les variables au lancement :

```bash
HATCAST_ADVENT_TEST_ENABLED=true \
HATCAST_ADVENT_TROUPE_ID=a0000001-0000-4000-8000-000000000001 \
HATCAST_ADVENT_EXCLUDED_USER_IDS="$ADVENT_DEMO_EXCLUDED_IDS" \
HATCAST_ADVENT_TEST_ALLOWED_EMAILS="$ADVENT_DEMO_OPERATOR_EMAILS" \
HATCAST_ADVENT_CLOCK_OFFSET_SECONDS="$ADVENT_DEMO_OFFSET_SECONDS" \
./scripts/start-dev.sh --offline
```

Le quiz du jour est disponible lorsqu’un quiz valide a été préparé en base. Les flèches avancent ou reculent la date simulée propre à l’onglet opérateur, sans écriture de date en base ni effet sur les autres membres ; le résultat révélable non vu le plus récent est prioritaire. Le reset ciblé redémarre la partie. La démonstration locale utilise le catalogue préparé et les portraits locaux privés ; en leur absence les fixtures fictives et le lutin générique peuvent être utilisés. Préparer le contenu selon [la procédure du catalogue](docs/v2/technical/AVENT_CATALOGUE.md).

Cet UUID correspond à la troupe seed **Les Improbots** ; utiliser un compte seed membre actif de cette troupe. La route `/avent` donne accès à la partie commune avec confirmation et révélation différée. Les deux opérateurs vérifiés ont le rejeu personnel. Le résultat non vu le plus récent est présenté en priorité ; une interruption avant l’accusé peut conduire à le revoir. Le classement de test inclut toutes les réponses enregistrées, même non révélées, et peut donc donner un indice sur les points en attente. Le calendrier complet et l’entrée automatique ne sont pas inclus ; les opérateurs et membres ordinaires partagent le même état et la même route. La base H2 doit rester dans le répertoire hors ligne du worktree, sans lien symbolique sur `.local`, `hatcast-offline` ou le fichier de base. Ne proposer aucune démonstration humaine avant d’avoir vérifié l’isolation effective des données, des notifications et de l’analytics.

- Connexion : `/connexion` avec un compte seed `@seed.improbots.test` (ex. `charlene@seed.improbots.test` / `charlene`, ou `patrice@seed.improbots.test` / `patricep` si slug < 8 caractères) — voir § Les Improbots ci-dessous.
- **Indisponible offline** : Google OAuth, Identity Platform (email réel), Neon, `--with-push`.
- Reset données : `rm -rf .local/hatcast-offline/` puis relancer `--offline`.
- Prérequis : `npm install` et dépendances Gradle déjà en cache (première install nécessite internet).
- Polices et icônes Material : embarquées dans le build Angular (plus de chargement depuis Google Fonts).

Scripts racine optionnels : `npm run dev:api`, `npm run dev:web:v2` (front seul : voir les préconditions de recette ci-dessus). Détail : [services/api/README.md](services/api/README.md), [apps/web/README.md](apps/web/README.md), [docs/v2/technical/V2_GOOGLE_OAUTH_SETUP.md](docs/v2/technical/V2_GOOGLE_OAUTH_SETUP.md).

**Trois troupes en local (`./scripts/start-dev.sh`, profil `dev`, Neon branche `local`) :**

| Troupe | UUID (suffixe) | Source | Cible du bouton « Rejoindre la démo » |
|--------|----------------|--------|--------------------------------------|
| **Les Improbots** | `…000001` | Flyway dev (voir ci-dessous) | Non |
| **Démo** | `…000099` | `db/migration` V33+ (tous profils incl. cloud) | Oui (`environment.demoTroupeId` / `DEMO_TROUPE_ID`) |
| **La Malice** | variable | migration V1 réelle | Non (jamais seed Flyway) |

#### Les Improbots — seeds dev Flyway

Données fictionnelles pour recette locale, tests H2/e2e et reset Neon branche **`local`**. **Absent du profil `cloud`** (staging/prod — [ADR-0014](docs/adr/0014-v2-preprod-migration-no-seed.md)).

| Emplacement | Rôle |
|-------------|------|
| `db/seed/V3_1`, `V4` | Troupe + saison (portable H2/PostgreSQL, idempotent) |
| `db/seed/V30`, `V31`, `V47`, … | Compléments dev (context switcher, QA drafts, etc.) |
| `db/seed/V6`, `V17`, `V19`, `V22`, `V26`, `V48`, `V49` | **Stubs no-op** — conservés pour l’historique Flyway (`SELECT 1 WHERE 1 = 0`) |
| **`db/seed-postgresql/R__seed_improbots_dev_demo.sql`** | **Seed unique** : ~30 spectacles, roster, dispos, compositions, MVP pilot, Historique — inserts idempotents (`NOT EXISTS`), schéma courant (`slug`, `season_participant_id`, `availability.id`, preset match `coach: 1`, etc.) |

**Profils Spring** (`dev`, `test`, `e2e`) : Flyway charge `db/migration` + `db/seed` + **`db/seed-postgresql`**. Le profil `dev` active `out-of-order: true` et `repair-on-migrate: true` (checksums après regénération).

**Regénérer** (après édition de `members.csv` à la racine — gitignored, PII) :

```bash
npm run generate:improbots-dev-seed
# alias : npm run generate:improbots-seed | generate:malice-seed
```

Écrit `R__seed_improbots_dev_demo.sql` + met à jour les stubs versionnés. Sans `members.csv`, le générateur relit le SQL existant (`R__seed_improbots_dev_demo.sql`).

**Reset Neon branche `local`** (schéma prod cloné, sans données Improbots) : reset branche → `./scripts/start-dev.sh` → Flyway applique migrations prod, stubs versionnés, puis le **`R__`** (repeatable, après toutes les versionnées). Pas de patch out-of-order par seed historique.

Recette MVP pilot (Patrice) : [scripts/v2/MVP-PILOT-RECETTE.md](scripts/v2/MVP-PILOT-RECETTE.md). Générateur : [scripts/v2/generate-improbots-seed-sql.js](scripts/v2/generate-improbots-seed-sql.js).

**Connexion comptes seed Les Improbots (profil API `dev` uniquement)** : sur `/connexion` en local (`localhost`, build prod `--with-push` inclus), email `prenom@seed.improbots.test` (ex. `charlene@seed.improbots.test`, `pierrick@seed.improbots.test`) et mot de passe = colonne **`users.slug`** du seed (`charlene`, `pierrick`, …). Si le slug fait moins de 8 caractères, il est **répété** jusqu’à 8 (`angie` → `angieang`). Pas de compte Firebase requis pour ces adresses ; l’API accepte un jeton mock `dev-seed-idp|…` (voir `DevIdpIdTokenVerifier`). **Alertes orga** : prefs opt-in **OFF** par défaut — chaque compte doit activer **E-mail** dans `/compte/notifications` → section **Alertes organisateur**.

**Troupe Démo prod (ADR-0015) :** bootstrap idempotent Flyway `V33`–`V37` + repeatable `R__bootstrap_demo_admin_memberships.sql` (`db/migration`, profil `cloud` inclus). UUID `a0000001-0000-4000-8000-000000000099`. Les liens `TROUPE_ADMIN` pour `patrice.lamarque@gmail.com` / `impropick@gmail.com` sont appliqués idempotent à chaque migrate Flyway dès que les comptes `users` existent (première connexion Google sur Neon vide incluse). Smoke manuel après join : `/saison/demo/saison-2026-2027` — checklist opérateur dans [docs/v2/technical/DEPLOY_V2_CLOUD_RUN.md](docs/v2/technical/DEPLOY_V2_CLOUD_RUN.md) § Post-deploy smoke.

**Déploiement V2 (Cloud Run, Neon, GitHub Actions)** : [docs/v2/technical/DEPLOY_V2_CLOUD_RUN.md](docs/v2/technical/DEPLOY_V2_CLOUD_RUN.md) ; workflow Git (promote / release) : [docs/v2/technical/DEPLOYMENT_WORKFLOW.md](docs/v2/technical/DEPLOYMENT_WORKFLOW.md) ; branches / environnements : [docs/shared/technical/BRANCH_ENVIRONMENTS.md](docs/shared/technical/BRANCH_ENVIRONMENTS.md).

### Perf DB — observabilité latence Neon (PERF-16)

Mesure le RTT réseau vs temps d’exécution SQL pour prioriser PERF-10/11/15. **Neon** (Frankfurt `aws-eu-central-1`) ↔ **Cloud Run** EU (~8–18 ms RTT/requête).

**Variables** : `HATCAST_DATASOURCE_URL` (+ username/password) — résolues comme pour les migrations (`resolveHatcastDatasourceUrl` dans [`scripts/migrate-malice-load.mjs`](scripts/migrate-malice-load.mjs)). Profil API `dev` : proxy JDBC actif ; log SQL opt-in via `HATCAST_DB_QUERY_LOG=true` (jamais sur profil `cloud`).

**`pg_stat_statements` (Flyway V64)** : migration idempotente sur Postgres/Neon. Si un tier Neon refuse l’extension (deploy Flyway bloqué), **waiver accepté** : documenter dans la story + utiliser **Neon Query Insights** (console) à la place de `audit-db-latency.mjs pg-stat` ; le script renvoie déjà un message d’erreur explicite si la vue est absente.

**RTT baseline (10× `SELECT 1`)** :

```bash
# Poste local → Neon branche local (pooler)
node scripts/v2/audit-db-latency.mjs rtt --source=local

# Depuis Cloud Shell europe-west1 (proche prod) — même .env ou URL staging
node scripts/v2/audit-db-latency.mjs rtt --source=cloud-shell --region=europe-west1
```

**Rapport complet** (RTT + `pg_stat_statements` + EXPLAIN hot paths + probe API optionnel) :

```bash
# API locale avec stack dev ; cookie session depuis DevTools (HATCAST_SESSION)
HATCAST_PERF_SESSION_COOKIE='HATCAST_SESSION=…' node scripts/v2/audit-db-latency.mjs report
# → .local/perf-profile/db-latency-*.json
```

Corréler avec le profil front in-app : `node scripts/v2/profile-web-performance.mjs --in-app` (PERF-14).

**Gate NFR-P2 prod-like** (10× GET `/v1/me/agenda` contre API Neon, pas H2 seul) :

```bash
HATCAST_PERF_SESSION_COOKIE='HATCAST_SESSION=…' node scripts/v2/neon-perf-agenda-gate.mjs
# échec si p95 > 500 ms ; waiver : HATCAST_NEON_PERF_WAIVER=1 ; H2 local : HATCAST_NEON_PERF_ALLOW_H2=1
# requiert HATCAST_DATASOURCE_URL neon.tech (ou override ci-dessus) + en-têtes X-Hatcast-Sql-* (profil dev)
```

Test Gradle opt-in : `HATCAST_NEON_PERF_TEST=true ./gradlew test --tests NeonAgendaPerformanceIntegrationTest` (`@Tag("neon-perf")`).

**Actuator** (dev) : `/actuator/metrics` authentifié — Hikari (`hikaricp.connections.acquire`) et JDBC pool. En-têtes hot path : `X-Hatcast-Sql-Count`, `X-Hatcast-Sql-Total-Ms`, `X-Hatcast-Http-Total-Ms`.

---

## Tests

- **V2 (API + Angular) :** `./scripts/run-tests.sh` à la racine (Gradle puis `ng test` sans watch).

- **V2 E2E (Playwright, profil API `e2e`, H2 + seeds)** : `./scripts/run_e2e.sh` à la racine. Playwright boot l’API et le front automatiquement — **vérifiez que ses ports fixes 8080 / 4200 sont libres** (réutiliser une autre API provoque des 401 sur les fixtures). Raccourcis : `--smoke` (auth + fixtures), `--gate` (E1 mobile + orga), suite complète sans option (= CI `e2e-smoke.yml`). Sélecteurs et dépannage : [apps/web/e2e/README.md](apps/web/e2e/README.md). Contournement : `--reuse-servers` (API déjà en profil `e2e` uniquement).

- **V2 API (Spring, `services/api/`) seule :**  
  `cd services/api && ./gradlew test`

- **Minimal smoke:** The default `npm test` runs all Playwright specs; the baseline smoke set is in [`legacy/tests/basic.spec.js`](legacy/tests/basic.spec.js) (home page load, navigation, critical route `/seasons`). Use this to confirm the app and routes respond.

- **Playwright (default):**  
  `npm test`  
  Runs Playwright e2e tests. Playwright starts the dev server automatically (see [`legacy/playwright.config.js`](legacy/playwright.config.js) `webServer`) unless disabled. Requires a free port (default 5173).

- **When the dev server is already running (e.g. port in use, or you use `npm run dev -- --host`):**  
  Start the app yourself (e.g. `npm run dev -- --host`), then in another terminal run:  
  `npm run test:no-server`  
  This uses `SKIP_WEBSERVER=1` so Playwright does not start a second server; the base URL is taken from `legacy/playwright.config.js` or `legacy/playwright.config.local.js` (e.g. `https://192.168.1.134:5173`).  
  Alternatively, `npm run test:with-server` uses `BASE_URL=https://localhost:5173` if your app is reachable on localhost.

- **CI:**  
  The deploy workflows (`.github/workflows/deploy-staging.yml`, `deploy-production.yml`) do **not** run Playwright; they only build and deploy. To run tests in CI, add a job that installs deps, creates `.env`, runs the dev server in the background, then runs `npm run test:ci` (uses `BASE_URL=http://localhost:5173`). Do not disable or remove existing tests to fix CI; fix the test or the behaviour.

- **Other scripts:**  
  `test:ui`, `test:headed`, `test:email`, `test:full`, `test:all`, `test:audit-config`, etc. See root `package.json` / `legacy/package.json` and [`legacy/tests/README.md`](legacy/tests/README.md). Global setup/teardown: [`legacy/tests/global-setup.js`](legacy/tests/global-setup.js), [`legacy/tests/global-teardown.js`](legacy/tests/global-teardown.js).

- **Known limitation:** State-dependent E2E tests are currently sensitive to base content; a fixture re-architecture is tracked in ISSUES.md (LIMIT-001) for later.

---

## Build

- **Production build:**  
  `npm run build`  
  Output: **`legacy/dist/`**. Includes Vite bundle and PWA assets (manifest, service worker from `legacy/src/service-worker.js`). No server-side build; Firebase Hosting serves `legacy/dist` as static files (see [`firebase.json`](firebase.json)).

- **Functions (Firebase):**  
  From repo root, deploy with Firebase CLI; the Functions runtime builds as needed. Config: `functions/package.json`, `firebase.json` (source: `functions`, runtime Node 20).

---

## Deploy

- **Primary:** Firebase Hosting (+ optional Functions). Push to the configured branch (e.g. `staging` or `main`) triggers CI (see `.github/workflows/deploy-staging.yml`, `deploy-production.yml`). CI runs `npm ci`, builds env from secrets, `npm run build`, then `firebase deploy`. Two hosting targets (production, staging) are defined in `firebase.json`.

- **Local deploy (manual):**  
  Configure Firebase project (`firebase use`), then `firebase deploy`. Ensure `.env` or env vars match the target (e.g. staging DB name for staging).

- **GitHub Pages:** Workflow `pages.yml` exists (workflow_dispatch). Secondary to Firebase Hosting; see README or PLAN.md for current status.

---

## Release / version

### V1 (Firebase — branche `staging`)

- **Commande (depuis la racine du repo) :**  
  `./scripts/release-version.sh [--dry-run] [--major|--minor|--patch]`  
  Script principal pour créer une nouvelle version V1 (bump de `package.json`, mise à jour des changelogs, tag Git, merge vers `main`, etc.). Détails dans [scripts/release-version.sh](scripts/release-version.sh).

- **Options :**
  - `--patch` : 0.43.1 → 0.43.2
  - `--minor` : 0.43.1 → 0.44.0
  - `--major` : 0.43.1 → 1.0.0
  - `--dry-run` : simulation sans modification des fichiers ni création de tag

- **Changelog :** [scripts/generate-changelog.js](scripts/generate-changelog.js) peut être utilisé pour générer le changelog ; voir [scripts/README.md](scripts/README.md).

### V2 (Cloud Run — branche `staging-v2`)

- **Promotion staging :** `./scripts/deploy_staging.sh` (E2E locaux puis merge + push ; `--skip-e2e` pour contourner)
- **Release production (tag-first) :** `./scripts/deploy_prod.sh` (E2E locaux puis tag prod ; `--skip-e2e` pour contourner)
- Implémentation : `./scripts/v2/promote-to-staging.sh`, `./scripts/v2/promote-tag-to-prod.sh`
- Guide : [docs/v2/technical/DEPLOYMENT_WORKFLOW.md](docs/v2/technical/DEPLOYMENT_WORKFLOW.md)

---

## Commits

Commit messages must follow the [Commit Message Guidelines](docs/shared/technical/COMMIT_MESSAGE_GUIDELINES.md) (Conventional Commits, in English). Example: `git commit -m "docs: Document release command in DEVELOPMENT.md"` or `feat(auth): Add password reset flow`.

---

## Lint / format

- No shared lint/format script was observed in package.json. Use editor/IDE defaults or add eslint/prettier and wire scripts in a later slice (see PLAN.md). Do not disable or skip tests to satisfy a linter.

### Réinitialiser la partie Avent de développement

Cette action est réservée aux deux opérateurs vérifiés sur une instance de développement isolée. Dans `/avent`, sélectionner « Réinitialiser la partie de développement » puis confirmer. La commande efface les réponses et tentatives de tous les membres de la partie commune sans modifier le décalage de base configuré. Elle conserve les quiz, les utilisateurs et les anciennes tables `advent_test_*`. Une ancienne session reçoit une erreur 409 et doit être rechargée. La production refuse ces commandes. Vérifier séparément les frontières de date réelles.

### Données fictives Avent pour la recette hors ligne

La base H2 isolée utilise le catalogue `advent_quizzes` et, après autorisation, les portraits privés de `.local/hatcast-avent-test/`. Les fixtures ne créent un quiz fictif que si le jour est absent et ne possède aucune réponse historique de l’un ou l’autre jeu ; elles ne modifient aucun quiz existant. Les anciennes réponses de test restent conservées séparément, sans fusion automatique. Les portraits de production restent dans le bucket privé autorisé.

Pour le classement et la capacité opérateur, configurer `HATCAST_ADVENT_EXCLUDED_USER_IDS` avec exactement deux UUID `users.id` distincts, séparés par une virgule, correspondant aux deux comptes exclus dans la base isolée utilisée. Identifier ces comptes à partir des identités vérifiées, puis relever leurs UUID dans cette base ; ne pas utiliser les identifiants d’une autre base ni les comptes fictifs comme équivalents des comptes réels. Aucun UUID réel n’est fourni dans le dépôt. Une configuration absente, mal formée ou correspondant à des comptes inexistants rend le classement indisponible ; elle n’empêche pas les quiz ni la révélation. Pour une recette avec fixtures, créer deux comptes fictifs et configurer leurs UUID propres à cette base.

### Démonstration locale du parcours membre Avent

Dans le worktree isolé, définir `HATCAST_ADVENT_TROUPE_ID` pour la troupe seed, `HATCAST_ADVENT_EXCLUDED_USER_IDS` pour deux UUID distincts de comptes fictifs de cette base, et `HATCAST_ADVENT_CLOCK_OFFSET_SECONDS` pour amener l’horloge Avent à une date de décembre 2026. Démarrer ensuite `./scripts/start-dev.sh --offline` et ouvrir `/avent` avec un membre actif. Le décalage est une configuration d’opérateur, pas une commande membre. La base H2 doit être celle du worktree, sans liens symboliques ; pour une démonstration jetable, utiliser uniquement des quiz et portraits fictifs. Le reset explicite de développement efface les réponses de cette partie commune ; les anciennes tables de test restent conservées sans fusion.

Pour un environnement non local, configurer explicitement `HATCAST_ADVENT_TROUPE_ID`, `HATCAST_ADVENT_EXCLUDED_USER_IDS`. Les portraits utilisent par défaut le bucket privé partagé `impro-selector-avent-content-private`. Les identités exclues doivent être les UUID vérifiés dans la base concernée ; aucune valeur réelle n’est fournie dans le dépôt. Sans cette configuration, l’accès ou le classement échoue fermé. Le décalage est refusé en environnement non vérifié et ignoré en production. Ne pas déployer ni modifier de données distantes au titre de cette recette.

`HATCAST_ADVENT_RACE_PORTRAITS` associe des UUID de comptes aux noms de fichiers du catalogue privé, au format `UUID=portrait.png,UUID=autre.png`. Renseigner uniquement des associations vérifiées et approuvées pour l’environnement. Le serveur sert le portrait après la révélation du quiz qui le référence, aux membres actifs autorisés. Avant la révélation ou en l’absence d’association ou de fichier, la course affiche le lutin générique. Pour Cloud Run, renseigner le secret GitHub du même nom dans l’environnement concerné. Laisser ce réglage vide pour une recette entièrement fictive.


### Transition locale vers la partie Avent commune

Avant d’utiliser cette version sur une base hors ligne existante, arrêter son API et conserver une copie de sauvegarde de son fichier H2 dans un emplacement privé. La migration est additive : les réponses `advent_member_*` deviennent la partie commune ; les anciennes réponses `advent_test_*` et les quiz de chaque jeu restent présents et ne sont ni copiés ni fusionnés. Vérifier les identités et la base cible avant toute action de reset : cette commande efface les réponses de la partie commune pour tous ses membres, sans toucher aux anciennes réponses de test ni aux quiz. Une restauration de la sauvegarde requiert l’arrêt de l’API et perdrait les réponses créées après cette sauvegarde ; les conserver séparément avant toute restauration. Si une ancienne réponse membre est liée à un quiz fictif différent du catalogue ou à un quiz manquant, la migration marque ce jour comme ambigu et l’API refuse son contenu et le classement en offline : conserver les données et décider explicitement de leur rapprochement avant toute correction. Aucun reset ou migration de données distantes n’est effectué automatiquement.

Pour la prévisualisation Avent, configurer `HATCAST_ADVENT_PREVIEW_ALLOWED_EMAILS` avec exactement deux adresses distinctes correspondant aux comptes exclus de la base cible. Utiliser les adresses Improbots pour une recette offline et les adresses vérifiées des deux organisateurs pour la production ; une configuration absente ou invalide refuse la prévisualisation.
