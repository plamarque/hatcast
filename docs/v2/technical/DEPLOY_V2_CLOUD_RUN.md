# Déploiement HatCast V2 (Cloud Run — option A)

Ce guide complète la configuration **Google Cloud**, **Neon** (PostgreSQL managé) et **GitHub Actions** pour des services **Cloud Run** distincts par environnement : image Docker (Nginx + Angular statique + Spring Boot), alignée avec le plan option A.

## 1. APIs Google Cloud à activer

Dans **APIs & Services > Library**, activer au minimum :

- **Artifact Registry API**
- **Cloud Run Admin API**
- **IAM API**
- **Secret Manager API** (recommandé pour mots de passe applicatifs si vous sortez les secrets du dépôt GitHub)

Neon étant hébergé hors GCP, **Cloud SQL Admin API** et le rôle **Cloud SQL Client** sur le compte d’exécution Cloud Run **ne sont pas requis** pour la base V2.

## 2. Artifact Registry

1. **Artifact Registry > Repositories > Create**  
   - Format : **Docker**  
   - Région : ex. `europe-west1`  
   - Nom : ex. `hatcast-v2`

L’URL d’image sera du type :

`europe-west1-docker.pkg.dev/PROJECT_ID/hatcast-v2/hatcast-api:TAG`

## 3. Comptes de service et Workload Identity Federation (GitHub)

Éviter les clés JSON longue durée : lier **GitHub Actions** à GCP via **OIDC**.

### 3.1 Pool de charge de travail (Workload Identity Pool)

1. **IAM & Admin > Workload Identity Federation**  
2. Créer un **pool** (ex. `github-pool`) et un **fournisseur** **OIDC** :
   - Issuer : `https://token.actions.githubusercontent.com`
   - Audiences : `https://token.actions.githubusercontent.com`
3. Mapper l’attribut (ex. `attribute.repository` = `OWNER/REPO`) pour restreindre au dépôt HatCast.

### 3.2 Compte de service pour la CI (push + deploy)

1. Créer un compte de service, ex. `github-deploy-hatcast-v2`
2. Rôles typiques :
   - **Artifact Registry Writer** (push d’images)
   - **Service Account User** sur le compte d’exécution utilisé par Cloud Run (si distinct)
   - **Cloud Run Admin** (ou rôle minimal `roles/run.developer` + permissions déploiement)
3. **Accorder au pool WIF** l’impersonation de ce SA :  
   *IAM > Compte de service > Permissions* : principal `principalSet://iam.googleapis.com/projects/PROJECT_NUMBER/locations/global/workloadIdentityPools/github-pool/attribute.repository/OWNER/REPO` → rôle **Workload Identity User** sur le SA.

### 3.3 Environnements GitHub et secrets

Créer **trois environnements** dans **Settings > Environments** : `development`, `staging`, `production`.

**Mapping trigger git → environnement → service Cloud Run (recommandé)** :

| Trigger git | Environnement GitHub | Branche Neon (voir §5) | Exemple de nom de service Cloud Run |
|-------------|----------------------|-------------------------|-------------------------------------|
| `v2` (push) | `development` | `development` ou `dev` | `hatcast-v2-dev` |
| `staging-v2` (push) + `vX.Y.Z-rc.N` (tag RC) | `staging` | `staging` | `hatcast-v2-staging` |
| `vX.Y.Z` (tag prod) | `production` | branche **primary** (prod) | `hatcast-v2` |

La branche git **`staging`** reste dédiée au déploiement **V1** (Firebase Hosting, workflow [`.github/workflows/deploy-staging.yml`](../../.github/workflows/deploy-staging.yml)). Pour la V2, utiliser **`staging-v2`** : même environnement GitHub `staging` et mêmes secrets, sans déclencher ni mélanger les pipelines legacy.

Le workflow [`.github/workflows/deploy-v2-cloud-run.yml`](../../.github/workflows/deploy-v2-cloud-run.yml) applique cet environnement selon la branche ; les secrets ci-dessous doivent être **définis dans chaque environnement** (valeurs différentes par cible).

**Notifications en environnements de test :** le workflow désactive systématiquement l'envoi de notifications push et email pour `development` et `staging` : la clé privée push n'est pas transmise au service et l'email est forcé à `false`, même si des secrets existent. Cela protège notamment les destinataires réels quand les données de production sont copiées en dev. La configuration de production n'est pas modifiée. Ce garde-fou n'efface pas les abonnements ni les journaux de notification.

#### Gate CI E2E avant déploiement staging Cloud Run

Sur **`staging-v2` uniquement**, le workflow de déploiement exécute d’abord le smoke Playwright ([`.github/workflows/e2e-smoke.yml`](../../.github/workflows/e2e-smoke.yml), profil API `e2e`, recette 3.19 S2–S5). Le job **deploy** ne démarre que si ce smoke est **vert**.

| Trigger | Cloud Run cible | Gate E2E avant deploy |
|---------|-----------------|------------------------|
| `v2` (push) | `hatcast-v2-dev` (development) | **Non** |
| `staging-v2` (push) | `hatcast-v2-staging` | **Oui** |
| `vX.Y.Z-rc.N` (tag RC) | `hatcast-v2-staging` | **Oui** |
| `vX.Y.Z` (tag prod) | `hatcast-v2` (production) | **Non** |

Le même workflow `e2e-smoke.yml` reste aussi déclenché en **standalone** sur les PR et les push vers `v2` (palier 2 CI, sans bloquer le deploy dev cloud).

#### Environnement GitHub `staging` — branche de déploiement

Dans **Settings → Environments → staging → Deployment branches**, choisir **Selected branch** et indiquer **`staging-v2`** (pas `staging`, réservée à la V1). Les secrets `HATCAST_DATASOURCE_*` et le reste du tableau « par environnement » restent sur l’environnement nommé `staging`.

Créer la branche git (point de départ = ligne V2 actuelle, en général `v2`) :

```bash
git fetch origin
git checkout v2
git pull origin v2
git checkout -b staging-v2
git push -u origin staging-v2
```

Ensuite, les merges habituels vers la préprod V2 se font sur **`staging-v2`** (ex. `v2` → `staging-v2`), sans toucher à **`staging`** (V1).

#### Secrets au niveau **dépôt** (réutilisés pour tous les déploiements)

| Nom | Description |
|-----|-------------|
| `GCP_PROJECT_ID` | ID du projet GCP |
| `GCP_ARTIFACT_REGISTRY` | ex. `europe-west1-docker.pkg.dev/PROJECT/hatcast-v2/hatcast-api` (sans tag) |
| `GCP_WORKLOAD_IDENTITY_PROVIDER` | Ressource WIF complète, ex. `projects/123/locations/global/workloadIdentityPools/github-pool/providers/github-provider` |
| `GCP_SERVICE_ACCOUNT` | Email du SA CI, ex. `github-deploy-hatcast-v2@PROJECT.iam.gserviceaccount.com` |
| `GOOGLE_OAUTH_WEB_CLIENT_ID` | Client ID Web — **build Angular** (même valeur que le client utilisé par le runtime si un seul client multi-origines) |

#### Secrets **dépôt** (optionnels — Identity Platform / email–mot de passe dans le SPA)

Ces valeurs sont aussi présentes côté client une fois le SPA déployé ; les stocker en **secrets** GitHub reste une bonne pratique pour ne pas les exposer dans l’UI des variables dépôt et pour aligner le stockage avec le reste des identifiants CI.

Le workflow les passe en `--build-arg` Docker ; le script [`apps/web/scripts/inject-google-client-id.mjs`](../../apps/web/scripts/inject-google-client-id.mjs) les injecte dans `environment.ts` au build (`HATCAST_FIREBASE_*`, `HATCAST_WEB_PUSH_VAPID_PUBLIC_KEY` depuis les secrets d’environnement). Alignez-les sur la **même** appli Web / projet GCP qu’Identity Platform.

| Nom | Description |
|-----|-------------|
| `HATCAST_FIREBASE_WEB_API_KEY` | `apiKey` (config Web GCP / Identity Platform) |
| `HATCAST_FIREBASE_AUTH_DOMAIN` | ex. `mon-projet.firebaseapp.com` |
| `HATCAST_FIREBASE_PROJECT_ID` | ID du projet GCP (souvent identique à `GCP_PROJECT_ID`) |

Si ces secrets sont absents ou vides, le bloc `firebase` reste vide : **Google (GIS)** fonctionne si le Client ID est correct ; le formulaire **email / mot de passe** reste masqué jusqu’à configuration.

#### Variables d’environnement **par environnement GitHub** (recommandé)

| Nom | Description |
|-----|-------------|
| `CLOUD_RUN_SERVICE_NAME` | Nom du service Cloud Run pour **cet** env (ex. `hatcast-v2-dev`, `hatcast-v2-staging`, `hatcast-v2`) |
| `GCP_REGION` | (Optionnel) Région ; défaut `europe-west1` si absent |

#### Secrets **par environnement GitHub** (base + CORS + OAuth runtime)

Google Agenda utilise deux clients OAuth Web dédiés. Dans chaque environnement GitHub `staging` et `production`, définir les secrets `HATCAST_CALENDAR_CLIENT_ID`, `HATCAST_CALENDAR_CLIENT_SECRET` et `HATCAST_CALENDAR_ENCRYPTION_KEY` (32 octets en Base64, stable et propre à chaque environnement). Les variables `HATCAST_CALENDAR_SHARING_ENABLED=true` et `HATCAST_CALENDAR_REDIRECT_URI` configurent le partage et le retour OAuth. L’adresse doit être enregistrée à l’identique chez Google.

- Préproduction `https://hatcast-v2-staging-730278491306.europe-west9.run.app/v1/me/google-calendar/callback`
- Production `https://hatcast.app/v1/me/google-calendar/callback`

Le workflow vérifie les paramètres avant le déploiement. Chaque admin active ensuite le module pour sa troupe. Les consentements du membre et de l’admin sont distincts.


Pour la récupération des quatre réadoptions, le secret GitHub de l’environnement production `HATCAST_AVATAR_VERIFIED_REPEAT_KEYS` contient les clés vérifiées séparées par des virgules. Le workflow le transmet uniquement à la production. Vérifier les 19 portraits dans La Malice après déploiement.

| Nom | Description |
|-----|-------------|
| `HATCAST_GOOGLE_OAUTH_WEB_CLIENT_ID` | Client ID Web validé côté API (`aud` du jeton Google) — souvent **identique** dans les trois env si un seul client OAuth avec plusieurs origines |
| `HATCAST_DATASOURCE_URL` | JDBC Postgres Neon pour **cette** branche (voir §5) |
| `HATCAST_DATASOURCE_USERNAME` | Utilisateur Neon |
| `HATCAST_DATASOURCE_PASSWORD` | Mot de passe Neon |
| `HATCAST_CORS_ALLOWED_ORIGINS` | Origine **exacte** du service Cloud Run **de cet env** (schéma `https://`, sans chemin), ex. `https://hatcast-v2-dev-xxxxx-ew.a.run.app` |
| `HATCAST_SUPER_ADMIN_EMAILS` | Emails opérateurs séparés par des virgules — admin plateforme (menu Membres, join policy, routes `/v1/admin/*`). **Obligatoire** sur l’environnement GitHub **`production`** (gate CI tag `vX.Y.Z`). Injecté sur Cloud Run par le workflow ; **ne jamais** committer les adresses dans le dépôt. |
| `HATCAST_MIGRATION_API_KEY` | **Staging uniquement** — clé longue aléatoire pour l’orchestrateur `migrate:v2:run` ([ADR-0017](../adr/0017-v2-migration-api-key.md)). Jamais activé en prod sans décision explicite. |
| `HATCAST_MIGRATION_OPERATOR_EMAIL` | **Staging uniquement** — email d’un `UserEntity` existant (super-admin plateforme) utilisé comme opérateur CLI. Pair avec `HATCAST_MIGRATION_API_KEY`. |
| `HATCAST_WEB_PUSH_VAPID_PUBLIC_KEY` | Clé VAPID **publique** Web Push (opt-in navigateur, story 8.1). Même valeur que V1 (`legacy/src/services/configService.js`). Exposée au SPA via `GET /v1/config/public`. **Recommandé** dans les trois environnements GitHub (`development`, `staging`, `production`). |
| `HATCAST_WEB_PUSH_VAPID_PRIVATE_KEY` | Clé VAPID **privée** — **story 8.3** (envoi `web-push`). Non présente dans le dépôt V1 (FCM Admin SDK). Récupérer dans **Firebase Console → Project settings → Cloud Messaging → Web configuration** (paire associée à la clé publique). Ne pas committer. |
| `HATCAST_WEB_PUSH_VAPID_SUBJECT` | (Optionnel) Claim VAPID `sub` — défaut `mailto:contact@hatcast.app` dans `application.yml`. |
| `HATCAST_NOTIFICATION_EMAIL_ENABLED` | `true` ou `false` — active l’envoi email story **8.3** (défaut API : `false`). |
| `HATCAST_NOTIFICATION_EMAIL_FROM` | En-tête From, ex. `HatCast <noreply@hatcast.app>`. Pas de guillemets dans l’UI GitHub Secrets. |
| `CLOUDFLARE_ACCOUNT_ID` | ID compte Cloudflare — **OPS-10** envoi via [Email Sending](https://developers.cloudflare.com/email-service/api/send-emails/rest-api/) (recommandé staging/prod). |
| `CLOUDFLARE_EMAIL_SENDING_API_TOKEN` | Token API permission **Email Sending: Edit** (dashboard → Connect to Email Service → Create Email Sending token). |
| `SPRING_MAIL_HOST` | (Legacy / secours) Hôte SMTP — **local Mailpit** via `start-dev.sh` ; plus requis en prod si `CLOUDFLARE_*` est défini. |
| `SPRING_MAIL_PORT` | Port SMTP (legacy). |
| `SPRING_MAIL_USERNAME` | Utilisateur SMTP (legacy). |
| `SPRING_MAIL_PASSWORD` | Mot de passe SMTP (legacy). |
| `SPRING_MAIL_PROPERTIES_MAIL_SMTP_AUTH` | `true` pour Gmail (legacy). |
| `SPRING_MAIL_PROPERTIES_MAIL_SMTP_STARTTLS_ENABLE` | `true` pour Gmail sur port 587 (legacy). |

Le workflow [`.github/workflows/deploy-v2-cloud-run.yml`](../../.github/workflows/deploy-v2-cloud-run.yml) injecte ces secrets (s’ils existent) dans `--set-env-vars` à chaque déploiement Cloud Run. **Push seul :** VAPID publique + privée suffisent. **Email (OPS-10) :** `HATCAST_NOTIFICATION_EMAIL_ENABLED=true` **et** `CLOUDFLARE_ACCOUNT_ID` + `CLOUDFLARE_EMAIL_SENDING_API_TOKEN` (prioritaire sur `SPRING_MAIL_*`).

**Staging / prod (Cloudflare Email Sending — OPS-10)** :

| Secret | Valeur type |
|--------|-------------|
| `HATCAST_NOTIFICATION_EMAIL_ENABLED` | `true` |
| `HATCAST_NOTIFICATION_EMAIL_FROM` | `HatCast <noreply@hatcast.app>` |
| `CLOUDFLARE_ACCOUNT_ID` | ID compte (dashboard Cloudflare) |
| `CLOUDFLARE_EMAIL_SENDING_API_TOKEN` | Token Email Sending |

Runbook ops (Routing `info@` / `noreply@`, DNS) : [_bmad-output/implementation-artifacts/ops-10-email-hatcast-app.md](../../_bmad-output/implementation-artifacts/ops-10-email-hatcast-app.md). Vérification DNS : `./scripts/ops-10-check-mail-dns.sh`.

**Local (`.env`)** : guillemets doubles si la valeur contient des espaces (`SPRING_MAIL_PASSWORD="…"`, `HATCAST_NOTIFICATION_EMAIL_FROM="HatCast <…>"`). **GitHub Secrets** : coller la valeur brute, sans guillemets.

**Local dev — Mailpit (poste, `./scripts/start-dev.sh` uniquement)** : ne pas confondre avec staging/prod.

| Cible | SMTP | Mailpit |
|-------|------|---------|
| `./scripts/start-dev.sh` + `HATCAST_NOTIFICATION_EMAIL_ENABLED=true` | Script force `127.0.0.1:1025` | Docker auto (`hatcast-mailpit`), UI http://127.0.0.1:8025, arrêt à la fin du script |
| `./scripts/start-dev.sh` + `HATCAST_NOTIFICATION_EMAIL_ENABLED=false` | — | Non démarré |
| `npm run dev:api` / `bootRun` seul | Variables `.env` telles quelles | Non géré par le script |
| Cloud Run (dev/staging/prod) | Secrets `CLOUDFLARE_*` (OPS-10) ou legacy `SPRING_MAIL_*` | N/A |

Dans `.env` local, **`HATCAST_NOTIFICATION_EMAIL_ENABLED=true`** suffit pour la recette email via `start-dev.sh` — pas besoin de `SPRING_MAIL_*` local (le script écrase vers Mailpit). Voir [DEVELOPMENT.md](../../../DEVELOPMENT.md) et [`.env.example`](../../../.env.example).

**Ne pas définir** `HATCAST_SEED_TROUPE_ID` (supprimé en story 18.5). L’onboarding « Rejoindre la troupe de démonstration » cible la troupe **Démo** (`a0000001-0000-4000-8000-000000000099`, Flyway) ; **Les Improbots** (`…000001`) est un seed dev uniquement.

Le workflow utilise `google-github-actions/auth` avec `workload_identity_provider` et `service_account` (secrets dépôt).

## 4. Cloud Run — accès public (IAM) et origines OAuth

### 4.1 Accès public au service (`403 Forbidden`)

Le workflow passe `--allow-unauthenticated` à `gcloud run deploy`, mais le compte de service CI peut **ne pas avoir** le droit d’appliquer la policy IAM (`Setting IAM policy failed` dans les logs GitHub). Symptôme : le service est **vert** dans la console, mais le navigateur affiche **403 Forbidden** — *Your client does not have permission to get URL / from this server*.

**Après le premier déploiement réussi** (ou si le warning IAM apparaît), accorder **Invoquer Cloud Run** au public :

```bash
gcloud run services add-iam-policy-binding "${SERVICE_NAME}" \
  --region "${GCP_REGION}" \
  --member="allUsers" \
  --role="roles/run.invoker"
```

Exemple staging :

```bash
gcloud run services add-iam-policy-binding hatcast-v2-staging \
  --region europe-west9 \
  --member="allUsers" \
  --role="roles/run.invoker"
```

Alternative : console Cloud Run → service → **Sécurité** / **Permissions** → principal **`allUsers`** → rôle **Cloud Run Invoker**.

Le workflow CI tente aussi ce binding après chaque deploy (avertissement GitHub Actions si échec — policy org ou droits SA insuffisants).

> Une **policy d’organisation** peut interdire `allUsers` ; dans ce cas, documenter l’alternative (IAP, accès authentifié GCP, etc.).

### 4.2 Mémoire JVM (OOM au démarrage)

Spring Boot + Nginx dans la même image peuvent dépasser **512 Mi** au cold start (Flyway, parsing JPQL). Symptôme : logs **`Java heap space`** pendant la création des beans JPA, révision Cloud Run en échec « port 8080 ».

Recommandation **production / development** : **1 Gi** RAM minimum. **Staging** : **2 Gi** (cold start Spring + Flyway + Nginx — 1 Gi peut OOM au démarrage).

Le workflow CI applique `--memory 2Gi` sur **development**, **staging** et **production** (`--cpu 1` partout) — voir [`.github/workflows/deploy-v2-cloud-run.yml`](../../.github/workflows/deploy-v2-cloud-run.yml). La production a été portée à 2 Gio le 18 décembre 2026 après des arrêts pour dépassement mémoire pendant le chargement de l’Avent (BUG-191).

Ajustement manuel **hors CI** (écrasé au prochain deploy workflow) :

```bash
gcloud run services update "${SERVICE_NAME}" \
  --region "${GCP_REGION}" \
  --memory 2Gi \
  --cpu 1
```

### 4.3 Origines OAuth (une par environnement)

Après chaque **premier** déploiement sur un environnement, récupérer l’URL HTTPS du service (console Cloud Run ou `gcloud run services describe`).

1. Dans **Google Cloud Console > APIs & Credentials > Client OAuth Web**, ajouter chaque URL en **Authorized JavaScript origins** (schéma `https://`, **sans** chemin, **sans** slash final).  
   Ex. staging : `https://hatcast-v2-staging-730278491306.europe-west9.run.app`  
   Sans cette entrée : **Error 400: origin_mismatch** au clic « Continuer avec Google ».
2. **Identity Platform / Firebase Auth** → **Authorized domains** : ajouter le **hostname** seul (ex. `hatcast-v2-staging-730278491306.europe-west9.run.app`).
3. Mettre à jour le secret **`HATCAST_CORS_ALLOWED_ORIGINS`** de **l’environnement** GitHub correspondant avec **exactement** la même origine que (1), puis redeployer ou `gcloud run services update … --update-env-vars`.

Voir [V2_GOOGLE_OAUTH_SETUP.md](V2_GOOGLE_OAUTH_SETUP.md) pour le détail multi-environnements.

## 5. PostgreSQL sur Neon (un projet, quatre branches)

- Créer un **projet Neon** ([console](https://console.neon.tech)).
- **Branche primary** : données de **production** (alignée avec les déploiements depuis le tag prod `vX.Y.Z`).
- Branches enfant (depuis la primary ou selon votre politique Neon) :
  - **`staging`** — recette V2 (`staging-v2` → Cloud Run staging).
  - **`development`** — **cloud dev seulement** (`v2` → `hatcast-v2-dev`, secrets GitHub `development`). Profil Spring **`cloud`** : Flyway **`db/migration` uniquement** (ADR-0014) — pas de seeds Les Improbots.
  - **`local`** — **poste développeur uniquement** (`.env` → `HATCAST_DATASOURCE_*`, jamais dans GitHub Actions). Profil Spring **`dev`** : Flyway `db/migration` + `db/seed` (Les Improbots, MVP, context switcher).

| Cible | Branche Neon | Profil Spring | Flyway | Credentials |
|-------|--------------|---------------|--------|-------------|
| `./scripts/start-dev.sh` | **`local`** | `dev` | migration + seed | `.env` local |
| `hatcast-v2-dev` (push `v2`) | **`development`** | `cloud` | migration seule | GitHub env `development` |
| `hatcast-v2-staging` | **`staging`** | `cloud` | migration seule | GitHub env `staging` |
| `hatcast-v2` (prod) | **primary** | `cloud` | migration seule | GitHub env `production` |

**Pourquoi séparer `local` et `development` ?** Le dev local exécute les scripts `db/seed` et peut regénérer Les Improbots ; le cloud dev ne charge pas ces scripts. Partager une branche provoquait des échecs Flyway au démarrage Cloud Run (`Detected applied migration not resolved locally`) et couplait les resets seed locaux au service déployé. Voir [ADR-0009](../../adr/0009-neon-postgres-environments.md).

Chaque branche Neon fournit sa propre **chaîne de connexion** (hôte `*.neon.tech` distinct dans le tableau de bord).

### 5.1 JDBC et TLS

La valeur **`HATCAST_DATASOURCE_URL`** doit être au format JDBC Postgres attendu par Spring ([`application-cloud.yml`](../../services/api/src/main/resources/application-cloud.yml)) :

`jdbc:postgresql://HOST:5432/NOM_BASE?sslmode=require`

- Remplacez `HOST`, `NOM_BASE`, utilisateur et mot de passe par ceux affichés pour **la branche** ciblée dans Neon.
- **`sslmode=require`** (ou équivalent selon la doc Neon) est attendu pour TLS.

### 5.2 Poolé vs direct (Cloud Run)

- Pour l’**application** sur Cloud Run (scale-to-zero, nombreuses connexions courtes), privilégiez l’endpoint **poolé** (« Pooled connection » / PgBouncer) proposé par Neon dans la console, s’il est disponible pour votre projet.
- Pour **Flyway** ou migrations nécessitant des fonctionnalités session complètes, utilisez l’endpoint **direct** si Neon le recommande pour ces opérations.

### 5.2.1 HikariCP et Neon scale-to-zero (OPS-12 / BUG-013)

Sans réglage explicite, HikariCP garde `minimumIdle == maximumPoolSize` : après suspend Neon (~5 min sans SQL), le housekeeper **rouvre** des connexions et empêche l’Idle durable (facture compute always-on / épuisement Free).

Profils **`cloud`** et **`dev`** (`application-cloud.yml` / `application-dev.yml`) :

| Propriété | Valeur | Rôle |
|-----------|--------|------|
| `minimum-idle` | `0` | Pool autorisé à se vider — **critique** pour scale-to-zero |
| `idle-timeout` | `60000` ms | Connexions idle libérées avant la fenêtre Neon |
| `connection-timeout` | `20000` ms | Marge cold start Neon |
| `maximum-pool-size` | `5` | Adapté à Cloud Run 1 instance |
| `max-lifetime` | `280000` ms | Sous la durée de vie typique des connexions poolées |

- **Ne pas** activer `keepalive-time` > 0 (ping SQL qui maintiendrait Neon awake).
- **`management.health.db.enabled: false`** sous `cloud` / `dev` : `/actuator/health` ne fait pas de ping JDBC (les probes Cloud Run utilisent déjà `/` Nginx côté startup ; le wait Docker interne sur health reste non-SQL).
- **`spring.session.jdbc.cleanup-cron`** : défaut Spring = **chaque minute** (SQL) → empêcherait l’Idle ; réglé à **`0 30 3 * * *`** (une fois / jour) sous `cloud` / `dev`.
- **Plan Free Neon** : 100 CU-h / projet / mois, 0,5 Go storage, scale-to-zero forcé. Sans `minimum-idle: 0`, un wake permanent peut épuiser le quota mid-month.
- **Poste local** : préférer `./scripts/start-dev.sh --offline` (H2) si le poste ne doit pas consommer de CU-h Neon ; sinon branche `local` avec la même politique idle.

### 5.5 Schéma Flyway vs seeds (staging / production)

Sur Cloud Run (`HATCAST_SPRING_PROFILE=cloud`), Flyway n’applique que `classpath:db/migration` — **pas** les scripts sous `db/seed` (données Les Improbots / MVP). Voir [ADR-0014](../../adr/0014-v2-preprod-migration-no-seed.md) et le runbook [preprod-reset-and-migrate.md](../migration/preprod-reset-and-migrate.md) pour alimenter staging depuis **Firestore V1 production** (`default`).

**Symptôme :** l’UI charge (Nginx) mais l’API ne répond pas ; logs Cloud Run `FlywayValidateException: Detected applied migration not resolved locally` (versions 3.1, 4, 6, 17, … — scripts `db/seed`), puis `exited: api (exit status 1)` en boucle.

**Cause :** la branche Neon **`development`** (cloud dev) avait reçu des migrations **`db/seed`** (profil `dev` ou ancienne config partagée avec le poste local). Le déploiement `cloud` ne charge plus ces scripts.

**Prévention (2026-05-28) :** branche Neon **`local`** pour le poste (`dev` + seeds) ; branche **`development`** réservée à `hatcast-v2-dev` (`cloud`, schéma seul). Ne plus pointer `.env` vers `development`.

**Correctif ops :** reset de la branche Neon concernée (`development`, `staging`, …) puis redeploy — ou purge ciblée des lignes seed dans `flyway_schema_history`. **Pas** de contournement Flyway côté app : le profil `cloud` doit échouer au démarrage si l’historique ne correspond pas au classpath (fail-fast).

### 5.3 Réseau

La connexion s’établit en **TCP/TLS** depuis Cloud Run vers Neon sur Internet. Si vous activez une **allowlist** d’IPs côté Neon, documentez les contraintes (Cloud Run n’expose pas d’IP sortante fixe par défaut) ou désactivez l’allowlist pour ces environnements.

### 5.4 Mots de passe

Vous pouvez garder les mots de passe dans les **secrets d’environnement GitHub** ou les externaliser vers **GCP Secret Manager** et `--set-secrets` sur `gcloud run deploy` (évolution hors scope du workflow actuel documenté ici).

## 6. Compte d’exécution Cloud Run

Le service Cloud Run s’exécute avec un **service account** (par défaut ou dédié). Avec Neon, **aucun** rôle Cloud SQL Client n’est requis pour la couche données V2.

### 6.1 Identity Platform — `POST /v1/auth/idp` (email / mot de passe)

L’API initialise **Firebase Admin** pour vérifier les ID tokens côté serveur ([ADR-0010](../../adr/0010-v2-auth-identity-platform.md)).

- **Sur Cloud Run**, on ne passe en général **pas** de fichier JSON dans l’image : le workflow définit **`GOOGLE_CLOUD_PROJECT`** (identique au projet GCP où Identity Platform est activé). L’API utilise les **Application Default Credentials** du **compte de service d’exécution** du service Cloud Run.
- Accordez à ce compte de service au minimum un rôle permettant l’administration Auth / Identity Platform sur le projet, par ex. **Administrateur Authentication Firebase** (`roles/firebaseauth.admin`) ou, en environnement restreint, le rôle minimal documenté par Google pour le SDK Admin selon votre politique IAM.
- Le **build Angular** pour cet environnement doit exposer la **même** config Web (`apiKey`, `authDomain`, `projectId`) que ce projet GCP : secrets dépôt `HATCAST_FIREBASE_*` (voir tableau ci-dessus) + `GOOGLE_OAUTH_WEB_CLIENT_ID` dans le workflow.
- En secours, vous pouvez monter un secret fichier et définir **`GOOGLE_APPLICATION_CREDENTIALS`** sur le service Cloud Run (`gcloud run deploy` / Secret Manager) si vous ne souhaitez pas utiliser ADC.

### 6.2 Mot de passe oublié (réinitialisation par email)

L’envoi du mail et le lien avec `oobCode` sont gérés par **Identity Platform / Firebase Auth** (SDK client `firebase/auth`), pas par l’API Spring.

- **Domaines autorisés :** dans la console GCP (Identity Platform) ou la console Firebase liée au projet, ajoutez le **hostname** du front déployé (ex. `hatcast-xxx.run.app` ou votre domaine custom) dans **Authorized domains**, comme pour les autres flux Auth.
- **URL de continuation :** le SPA construit une URL absolue vers `/reinitialiser-mot-de-passe` sur **le même origine** que l’utilisateur (`window.location.origin`). Cette origine doit correspondre à un domaine autorisé ; sinon le clic sur le lien email peut échouer côté client.
- Après définition du nouveau mot de passe, la session applicative HatCast repose toujours sur **`POST /v1/auth/idp`** (échange ID token → cookie), comme pour une connexion classique.

#### Gestionnaire d’actions e-mail (console Firebase)

Le **domaine au début du lien** dans l’e-mail (variable `%LINK%` du modèle, hors `continueUrl`) est défini par la **configuration Auth du projet**, pas par le code Angular.

- **Console Firebase** → **Authentication** → **Settings** (Paramètres) : repérer la section qui fixe l’**URL du gestionnaire d’actions** pour les e-mails (réinitialisation du mot de passe, etc.) — le libellé exact peut varier selon la version de la console.
- Utiliser l’URL **hébergée par Firebase** pour les actions par e-mail, typiquement  
  `https://<PROJECT_ID>.firebaseapp.com/__/auth/action`  
  (ex. projet HatCast V2 : `impro-selector` → `https://impro-selector.firebaseapp.com/__/auth/action`), plutôt qu’un **ancien domaine applicatif** (ex. site V1 sur Firebase Hosting) si ce domaine servait encore de point d’entrée unique et envoyait les utilisateurs vers une page incompatible avec le flux V2.
- Après changement, vérifier un envoi réel : le lien doit passer par ce gestionnaire, avec le **`continueUrl`** (localhost, origine Cloud Run, etc.) correctement pris en compte une fois le domaine d’origine **autorisé** (voir puces ci-dessus).
- Référence : [Create custom email action handlers](https://firebase.google.com/docs/auth/custom-email-handler) (Firebase) — le comportement par défaut du gestionnaire `__/auth/action` suffit en général pour HatCast V2.

## 7. Vérifications post-déploiement

### Post-deploy smoke (Epic 18 / NFR-R1)

Checklist manuelle après déploiement couplé SPA + API (staging ou production) :

1. Ouvrir l’URL du service → se connecter (Google ou email).
2. Aller sur `/troupes` (ou CTA vide sur `/agenda`).
3. Cliquer **Rejoindre la troupe de démonstration**.
4. Vérifier la redirection vers **`/saison/demo/saison-2026-2027`** et le fil d’Ariane **Démo › Saison 2026-2027** (sans chip badge).
5. Ouvrir un spectacle **en préparation** (ex. événement seed bootstrap si visible) → renseigner une première disponibilité → enregistrer.
6. (Optionnel) Avec `HATCAST_SUPER_ADMIN_EMAILS` incluant l’email opérateur, vérifier l’accès aux surfaces admin plateforme.

### Vérifications techniques

- Pas de **403 Forbidden** sur `/` (IAM `run.invoker` pour `allUsers`, §4.1).
- `https://<service-url>/` charge l’SPA Angular.
- Navigation directe vers `/accueil` ou `/connexion` : pas de 404 (fallback SPA via Nginx).
- Connexion Google sans **`origin_mismatch`** (origine OAuth §4.3 + CORS alignés sur cet env).
- `GET /v1/auth/me` après login.
- Après déploiement : tester **email / mot de passe** sur `/connexion` ; si **503** sur `POST /v1/auth/idp`, vérifier IAM du compte d’exécution Cloud Run (§6.1) et les logs JVM.
- Parcours **mot de passe oublié** : `/mot-de-passe-oublie` → email reçu → lien vers `/reinitialiser-mot-de-passe?...` (domaine autorisé, §6.2).

### 502 sur `/v1/...` (`connect() failed (111: Connection refused)` vers `127.0.0.1:8081`)

Souvent **Nginx** est prêt avant que **Spring** n’écoute sur `HATCAST_SERVER_PORT` (cold start, Flyway/Neon lent). L’image attend jusqu’à **240 s** que `http://127.0.0.1:8081/actuator/health` réponde avant de lancer Nginx ; variable optionnelle **`WAIT_FOR_API_SECONDS`** sur le service Cloud Run pour ajuster. Si l’API ne démarre pas (Neon injoignable, OOM, erreur Flyway), consulter les **logs** du révision Cloud Run (sortie Java + Nginx).

## 7. Prod custom domain `hatcast.app` (OPS-8, V2.0.0)

**Scope :** production uniquement (`hatcast-v2`, environnement GitHub **`production`**, trigger tag **`vX.Y.Z`**). **Staging** (`hatcast-v2-staging`) et **dev cloud** (`hatcast-v2-dev`) restent en **`europe-west9`** avec leurs URLs `*.run.app` — pas de migration.

**Registrar / DNS :** **`hatcast.app`** chez **Cloudflare** (Registrar + zone DNS). **Prod Cloud Run :** région **`europe-west1`** (domain mapping natif — **non** disponible en `europe-west9`).

### 7.1 GitHub Environment `production`

| Paramètre | Valeur |
|-----------|--------|
| `GCP_REGION` | `europe-west1` |
| `GCP_ARTIFACT_REGISTRY` | `europe-west1-docker.pkg.dev/PROJECT/hatcast-v2/hatcast-api` (sans tag) |
| `HATCAST_CORS_ALLOWED_ORIGINS` | `https://hatcast.app` (exact, sans slash final) |

Ne pas modifier les secrets des environnements **`staging`** / **`development`** (west9).

### 7.2 Cloud Run domain mapping + Cloudflare

1. Vérifier le domaine dans **Google Search Console** si demandé par GCP.
2. **Cloud Run** (`hatcast-v2`, `europe-west1`) → **Manage custom domains** → `hatcast.app` (et `www` si redirection vers apex).
3. Créer les enregistrements DNS dans **Cloudflare** (valeurs affichées par GCP).
4. **SSL/TLS** Cloudflare : **Full (strict)**.
5. **Provisioning certificat Google :** enregistrements en **DNS only (nuage gris)** jusqu’à mapping **Active** (~10–30 min), puis **Proxied (orange)**.
6. Règles cache : **bypass** `/v1/*`, `/actuator/*` ; prudence sur `index.html` / `ngsw.json` (PWA).

### 7.3 Auth (prod)

- **OAuth Web** : origine JavaScript `https://hatcast.app`.
- **Identity Platform / Firebase Auth** : domaine autorisé `hatcast.app`.
- Aligner **`HATCAST_CORS_ALLOWED_ORIGINS`** (§4.3).

Recette : § vérifications techniques ci-dessus sur `https://hatcast.app` ; `BASE_URL=https://hatcast.app ./scripts/check-pwa.sh`.

### 7.4 Suivi V2.0.0 (non bloquant M4)

| ID | Sujet |
|----|--------|
| **OPS-9** | PostHog EU — voir **§7.5** |
| **OPS-10** | E-mail `@hatcast.app` — voir **§7.6** |

Story : [_bmad-output/implementation-artifacts/ops-8-prod-domain-hatcast-app.md](../../_bmad-output/implementation-artifacts/ops-8-prod-domain-hatcast-app.md). PLAN § Wave V2.0.0 Wave F ; SCP amend. 2026-06-03.

### 7.6 Courriel `@hatcast.app` (OPS-10)

**Réception (Email Routing)** : `info@hatcast.app` → boîte Gmail opérateur ; `noreply@hatcast.app` → **Drop** (pas de boîte). DNS : MX/SPF/DKIM routing sur `@` — vérifier avec `./scripts/ops-10-check-mail-dns.sh`.

**Envoi applicatif (Email Sending)** : notifs API story **8.3** via REST Cloudflare (`noreply@hatcast.app`). Secrets Cloud Run : `CLOUDFLARE_ACCOUNT_ID`, `CLOUDFLARE_EMAIL_SENDING_API_TOKEN`, `HATCAST_NOTIFICATION_EMAIL_ENABLED=true`, `HATCAST_NOTIFICATION_EMAIL_FROM=HatCast <noreply@hatcast.app>`.

**Reset mot de passe (story 1.3)** : toujours **Firebase / Identity Platform** côté client — pas l’API Spring ; s’assurer que les domaines autorisés incluent `hatcast.app` (OPS-8).

**Local** : `./scripts/start-dev.sh` + `HATCAST_NOTIFICATION_EMAIL_ENABLED=true` → **Mailpit** (pas d’appel Cloudflare sauf test manuel).

Détail dashboard (phases A–B) : [_bmad-output/implementation-artifacts/ops-10-email-hatcast-app.md](../../_bmad-output/implementation-artifacts/ops-10-email-hatcast-app.md).

### 7.5 PostHog EU + proxy `e.hatcast.app` (OPS-9 / FR47)

**Installation, mises à jour et nouveautés (11.5)** : [contrat lifecycle et provisionnement CI](PWA_LIFECYCLE_POSTHOG.md), avec référence de release automatique, suivi nominatif autorisé et snapshot technique à l’ouverture des notes. L’adoption PWA/Web reste le sujet séparé 11.6.

Analytics produit **MVP** : opérateurs via le projet PostHog uniquement (pas d’UI dans l’app). Événements workflow anonymisés côté `apps/web` (`posthog-js`).

#### Configuration SDK (SPA Angular)

Init dans `apps/web/src/app/core/analytics/posthog-browser.client.ts` :

- `api_host: https://e.hatcast.app`, `ui_host: https://eu.posthog.com`
- `person_profiles: 'identified_only'` (pas de profil personne avant `identify`)
- `capture_pageview: 'history_change'` — autocapture **`$pageview`** à chaque navigation Angular (History API) ; requis pour le health check **Web analytics → Installation Health**
- Événements métier FR47 en plus (`availability_first_submission`, etc.) via `ProductAnalyticsService`

#### Identify & person properties (Story 11.2 — cutover M4 La Malice)

Après `GET /v1/auth/me`, `ProductAnalyticsService.identifyUser` appelle `posthog.identify` avec :

- **`distinct_id`** : UUID interne HatCast (`user.id`) — **jamais** l’email comme distinct_id
- **Person properties** (dérogation M4 uniquement) : `email` ← `user.email`, `name` ← `user.displayName` (omises si vides)

**Gouvernance :** accès projet PostHog EU **restreint** (opérateurs produit / PO — pas admins troupe). Les captures FR47 restent **anonymisées** (ids + timestamps) ; **ne pas** exporter `email` / `name` sur les événements workflow. Filtre dashboard **`is_demo_troupe != true`** inchangé.

#### Parcours organisateur (Story 11.4)

Chaque événement organisateur porte un `actor_scope` **local à l'événement** : `platform_admin`, `troupe_admin`, `season_organizer`, `event_organizer`, puis `member` (dans cet ordre de précédence). Ce n'est pas une propriété People ni une autorisation persistée. Le seul trait People supplémentaire permis est `has_ever_organized: true` lorsqu'il est explicitement pris en charge par la façade.

Catalogue borné : `composition_workspace_opened` (une fois par événement/session, `lifecycle` = `draft`/`validated`/`published`), `composition_mutation_completed` (`action` et `outcome` bornés ; `operation` de créneau = `assign`/`unassign`/`remove_slot`/`restore_slot`) et `availability_reminder_sent` (`outcome`, plus une tranche de volume `0`/`1`/`2_5`/`6_20`/`21_plus` seulement en cas de succès). Les événements FR47 du détail conservent leur nom et leurs propriétés, avec `actor_scope` lorsque le contexte chargé le permet.

Le détail de cote ajoute `chance_breakdown_opened` uniquement après le succès API et l'ouverture effective du composant Material, avec `entry_point` parmi `dispos_poll`, `equipe_slot_picker`, `equipe_pool_preview`, `equipe_draw_step`, `equipe_slot_chance` et `presentation=bottom_sheet|dialog`. L'activation explicite de « Comprendre le tirage en général » émet `chance_breakdown_help_opened` avec le même `entry_point`, sans `presentation`. Ces événements réutilisent seulement `event_id`, `season_id`, `troupe_id`, `is_demo_troupe` et l'éventuel `actor_scope`; ils permettent aux opérateurs autorisés de filtrer les replays existants par surface sans modifier la capture Replay ni créer d'objet PostHog.

`action=publish` correspond au succès de « Publier » : la composition devient visible et la fenêtre d'annonce s'ouvre. `action=announce` mesure les choix dans cette fenêtre : `outcome=succeeded` et `announcement_channel=copy|whatsapp` au clic, sans présumer l'envoi ou la réception. Une fermeture sans choix émet `outcome=refused`, sans canal ; fermer après un choix n'émet aucun abandon. Les notifications automatiques déclenchées par la validation restent distinctes. Les modifications de format/besoins et l'ajout d'une place sont des mutations `slot` sans `operation`, celles-ci étant réservées aux quatre opérations détaillées ci-dessus. La déduplication workspace utilise sessionStorage avec repli mémoire ; une réinitialisation de session l'efface.

N'envoyer ni identifiant ou nom de participant, ni rôle libre, slug, contenu de notification, commentaire, avatar, email, payload API ou détail d'erreur. Dans PostHog, appliquer `is_demo_troupe != true`, puis construire les funnels `composition_workspace_opened → composition_mutation_completed(action=draw_execute|slot, outcome=succeeded) → composition_validated` et `composition_validated → composition_mutation_completed(action=publish, outcome=succeeded) → composition_mutation_completed(action=announce, outcome=succeeded)`. Maintenir `event_id` constant entre les étapes (et filtrer `season_id`/`troupe_id`) afin de ne pas mélanger plusieurs compositions. Mesurer les abandons séparément avec `action=announce, outcome=refused`. Filtrer ensuite par `actor_scope` si nécessaire. La création d'insights reste soumise à autorisation explicite.

**Recette People (post-déploiement 11.2) :**

1. Connexion membre test sur `https://hatcast.app`.
2. PostHog EU → **People** : vérifier `distinct_id` = UUID + colonnes `email` + `name`.
3. Logout → login autre compte → deux personnes distinctes (`posthog.reset()` au logout).
4. *(Optionnel P1)* **Live events** : `v2_migration_first_session` (une fois par utilisateur, `user_id` UUID seul).

Hors scope : modification de la capture ou du contenu des session replays, feature flags, `defaults: '2026-01-30'` (on fixe les options explicitement).

#### Projet PostHog Cloud EU

1. Créer un projet sur **[eu.posthog.com](https://eu.posthog.com)** (région **EU**).
2. Récupérer la **Project API Key** (clé publique d’ingestion — même classe que `apiKey` Firebase côté front).
3. Dashboards pilote : filtrer **`is_demo_troupe != true`** pour exclure la troupe Démo (FR64 / ADR-0015).

**Événement `notification_link_opened` (MVP)** : déclenché une fois par ouverture de la fiche événement, quand l’URL d’arrivée contient `?tab=dispos|equipe`, `?showConfirm=true` ou `?showAvailability=true` — y compris navigation manuelle, favori ou rechargement de la page, pas seulement un clic email/push (pas de param `src=notif` dans cette story). Les changements d’onglet dans la fiche réécrivent `?tab=` mais ne déclenchent pas l’événement. Interpréter les KPI « suivi notification » comme indicateur de **deep-link tab**, pas de source notif exclusive.

#### PWA adoption PostHog (Story 11.5)

HatCast ne fournit que deux signaux bornés, via `ProductAnalyticsService` :

| Événement | Moment | Propriétés applicatives autorisées | Limite |
|---|---|---|---|
| `pwa_access_mode_observed` | Après `identify`, une fois par personne/session navigateur | `access_mode`: `standalone` ou `web` | Le mode vient de `display-mode: standalone` ou iOS `navigator.standalone`; le stockage local n’est jamais une preuve. |

Les captures n’ajoutent aucune propriété People et excluent user-agent brut, URL, identifiant appareil, texte libre et fingerprint. PostHog fournit déjà ses métadonnées serveur `$browser`, `$browser_version`, `$os`, `$os_version` et `$device_type`; HatCast ne les recopie donc pas.

**Recette opérateur (PostHog, sans objet provisionné par le code) :** ouvrir l’intervalle des **30 derniers jours**, limiter aux personnes identifiées, puis :

1. **PWA-used** : personnes uniques sur `pwa_access_mode_observed` où `access_mode = standalone`.
2. **Web-only** : personnes uniques avec au moins un `access_mode = web` et aucune observation `standalone` sur le même intervalle.
3. **Mixed-use** : intersection des deux populations, à présenter séparément.
4. Pour les populations web-only, décomposer avec les métadonnées serveur PostHog par browser/browser version puis OS/OS version/device type; ne pas créer de propriété People pour cette analyse.

Appliquer une exclusion démo/interne uniquement si un filtre déterministe, documenté et applicable à ces événements existe. À ce jour, `is_demo_troupe` n’est pas attachable à une observation globale de mode d’accès sans inventer un contexte de troupe : ne pas l’utiliser comme filtre de substitution. La création ou la modification d’insights, cohortes ou dashboards PostHog nécessite une autorisation explicite distincte.

**Vérification production après déploiement :** avec deux comptes de test, ouvrir une session web normale et une session standalone, puis vérifier dans Live Events exactement une observation par compte/session et l’absence de propriétés interdites.

#### Proxy managé (recommandé)

1. PostHog → **Organization settings** → **Proxy** → **New managed proxy**.
2. Sous-domaine : **`e.hatcast.app`** (label DNS `e` uniquement).
3. Cloudflare (zone `hatcast.app`) : enregistrement **CNAME** `e` → cible affichée par PostHog (ex. `*.proxy-eu.posthog.com` ou équivalent EU dans l’UI).
4. **DNS only (nuage gris)** jusqu’à statut **live** dans PostHog ; ensuite laisser en gris (mode managé — **ne pas** passer en proxied orange pour ce CNAME).
5. Le SPA prod utilise `api_host: https://e.hatcast.app` et `ui_host: https://eu.posthog.com`.

**Fallback (hors scope par défaut)** : Worker Cloudflare + proxied orange si le proxy managé échoue (zone hold, etc.) — documenter l’incident, ne pas mélanger avec l’apex `hatcast.app` (orange pour l’app).

#### Build & secrets GitHub

| Secret / variable | Environnement | Rôle |
|-------------------|---------------|------|
| `HATCAST_POSTHOG_PROJECT_API_KEY` | **production** (recommandé) | Injectée au build Docker via `inject-google-client-id.mjs` → `environment.posthogApiKey` |
| *(vide)* | staging, development, local, CI | PostHog **désactivé** (aucun appel réseau) |

Workflow : `.github/workflows/deploy-v2-cloud-run.yml` passe `--build-arg HATCAST_POSTHOG_PROJECT_API_KEY=…` sur l’image unique.

Local optionnel : `HATCAST_POSTHOG_PROJECT_API_KEY` dans `.env` + `./scripts/start-dev.sh --with-push` (injecte `environment.production.local.ts`, gitignored — `environment.ts` versionné inchangé).

#### Recette post-déploiement (AC14)

1. Ouvrir `https://hatcast.app`, se connecter.
2. Naviguer entre 2–3 routes (ex. accueil → agenda → retour) pour émettre des **`$pageview`**.
3. DevTools → **Network** : les requêtes d’ingestion vont vers **`https://e.hatcast.app`** (pas `eu.i.posthog.com` directement).
4. PostHog EU → **Live events** : vérifier **`$pageview`** (et éventuellement `$pageleave`).
5. PostHog EU → **Web analytics → Installation Health** : le check **`$pageview`** doit être vert.
6. Déclencher un événement FR47 (ex. première dispo sur un événement non-démo) et vérifier `availability_first_submission` dans **Live events**.

#### Staging vs prod

Par défaut **prod seule** reçoit la clé. Pour un projet PostHog staging séparé, ajouter le secret sur l’environnement GitHub `staging` et documenter la décision PO.

#### Funnel cutover V1→V2 (Story 11.3 — modal La Malice)

Mesure **individuelle** du parcours `selections.la-malice.fr` → `hatcast.app` → première session authentifiée.

| Étape | Stack | Événement PostHog |
|-------|-------|-------------------|
| 1 — Clic CTA modal V1 | `legacy/` (Vue) | `v1_cutover_cta_clicked` |
| 2 — Atterrissage V2 | `apps/web` | `v2_cutover_referral_landing` |
| 3 — Login V2 | `apps/web` | `v2_migration_first_session` (+ `ph_ref`, `src`) |

**UX V1 :** écran **modal plein** (pas bannière) ; flag build `VITE_V2_CUTOVER_MODAL_ENABLED=true` ; dismiss persistant `localStorage` clé `hatcast:v1-cutover-modal-dismissed=1`.

**Attribution cross-domain :** au clic CTA, navigation vers `https://hatcast.app/?src=v1_cutover&ph_ref=<posthog_distinct_id>` (`ph_ref` = distinct_id PostHog anonyme V1, URL-encodé). Côté V2 au bootstrap :

- persister `ph_ref` en `sessionStorage` (`hatcast:v1-cutover-ph-ref`) ;
- **`posthog.identify(ph_ref)`** au boot (fusion profil V1 anonyme → session V2, funnel B nominatif) ;
- capturer `v2_cutover_referral_landing` **une fois par session** ;
- `history.replaceState` pour retirer `src` / `ph_ref` de l’URL visible.

Après login (`identifyUser`) : `posthog.alias(user.id, ph_ref)` + person property `v1_cutover_ph_ref` ; enrichissement de `v2_migration_first_session` avec `ph_ref` et `src: v1_cutover` si présents.

**Dashboard PostHog (opérateur) — Funnel Insight (14 j, prod, filtre demo si applicable) :**

1. `v1_cutover_cta_clicked`
2. `v2_cutover_referral_landing`
3. `v2_migration_first_session`

Vérification individuelle : **People** → person property `v1_cutover_ph_ref` ; parcours events liés post-`alias`.

**Secrets / build V1 (Firebase prod La Malice) :**

| Variable | Rôle |
|----------|------|
| `VITE_POSTHOG_PROJECT_API_KEY` | Même projet EU que V2 ; vide = pas de PostHog ni events cutover |
| `VITE_V2_CUTOVER_MODAL_ENABLED` | `true` sur deploy cutover prod uniquement |

Injecter via workflow Firebase / secrets GitHub (noms dans `.env.example`).

**Recette smoke manuelle :**

1. Build V1 avec flags + clé PostHog ; ouvrir `selections.la-malice.fr` → modal.
2. Clic « Découvrir HatCast V2 » → V2 ; URL propre (sans query cutover).
3. Login → Live events : `v2_migration_first_session` avec `ph_ref` ; People avec `v1_cutover_ph_ref`.

## Références

- [Neon — documentation](https://neon.tech/docs)
- [V2_GOOGLE_OAUTH_SETUP.md](V2_GOOGLE_OAUTH_SETUP.md)
- [ADR-0010 — Identity Platform (cible)](../../adr/0010-v2-auth-identity-platform.md)
- [ADR-0008 — Google OIDC + session (historique)](../../adr/0008-v2-spa-auth-google-session.md)
- [ADR-0009](../../adr/0009-neon-postgres-environments.md)
