# Workflow Git / déploiement HatCast V2

Guide opérationnel pour le flux **développement local → dev Cloud Run → staging (recette) → production**. La configuration infra (Neon, secrets GitHub, OAuth) reste dans [DEPLOY_V2_CLOUD_RUN.md](DEPLOY_V2_CLOUD_RUN.md).

## Mandat unique de production

Une demande explicite de production couvre la version et les changements de `v2` au lancement. L’opérateur enchaîne les contrôles jusqu’à la vérification en production. Une demande de préparation seule reste en lecture seule ou locale selon la consigne. Une demande de préproduction seule s’arrête après la recette.

**À chaque push sur `v2`.** Le job `prepare` de [e2e-smoke](../../../.github/workflows/e2e-smoke.yml) publie `release-preview-<SHA>-attempt-<n>` avant les tests, indépendamment du déploiement dev. Le champ `push` compare le SHA précédent au SHA poussé et sélectionne les parcours touchés. Si seuls les outils de release ont changé, leurs tests dédiés suffisent. Un historique absent, un périmètre incertain ou une préparation indisponible déclenche la suite complète. Le champ `selection` compare la production servie au SHA poussé et ajoute les parcours d’usage pour la prochaine release. Les résultats, durées et relances du push sont publiés ensuite dans l’artefact de preuves CI. Le rapport initial est une proposition.

**Carte des tests.** À chaque push sur `v2`, le job `test-map` publie l’artefact `test-map-<SHA>-attempt-<n>` pendant 14 jours. Télécharger l’archive dans GitHub Actions et ouvrir `hatcast-tests.html`. La découverte Playwright, les règles de sélection et le catalogue sont relus sur le commit testé. Le rapport du même push enrichit la carte avec les chiffres d’usage et les scénarios retenus. En son absence, l’inventaire reste disponible. Depuis la racine du dépôt, `node scripts/v2/release-map.mjs` produit la carte locale. Le premier argument facultatif est le chemin vers un rapport JSON.

**Suite complète.** Le lanceur `hatcast-v2-nightly.yml` de la branche par défaut `main` appelle le workflow de `v2` chaque nuit à 02 h 17, heure de Paris, ou sur demande via Actions → HatCast V2 — suite complète → Run workflow. Il teste la pointe de `v2` et consigne son SHA. Les pull requests et les candidats de périmètre incertain conservent leurs contrôles complets. La campagne Avent reste indépendante. L’activation nécessite la publication des deux branches concernées. Le push de `main` déclenche aussi le déploiement historique.

**Usage et sélection.** Le rapport explique pourquoi chaque test est retenu. PostHog fournit uniquement des décomptes de comptes distincts sur hatcast.app, hors troupe démo. Les premières saisies de disponibilités hors procuration et les ouvertures de composition par les orgas ajoutent chacune leur parcours dès un compte sur sept jours. Pour l’Avent, le classement (sept jours) et le quiz (trois jours) sont retenus dès un compte et à partir de 20 % du plus fréquenté des deux. Les parcours touchés par le code restent prioritaires. Une modification du quiz déclenche la suite complète. Les contrôles Avent restent indépendants.

**Parcours inscrits.** Le [catalogue](../../../scripts/v2/release-journeys.json) du commit candidat relie les nouveaux scénarios Playwright aux fichiers couverts. Le [contrôle de clôture](../../../_bmad/custom/story-branch-workflow.md#inscription-des-parcours-de-release) vérifie leur découverte. Une modification du scénario ou d’une source liée le retient même à zéro usage ou si PostHog est indisponible. Les scénarios locaux `HC-…` restent dans la suite complète. Un parcours préproduction avec un événement PostHog déclaré rejoint la sélection par usage dès le premier compte distinct sur sept jours. La liste des parcours touchés reste visible dans `identified` en cas de repli sur la suite complète.

**Accès PostHog.** Pour le rapport sur `v2`, configurer le secret du dépôt `HATCAST_POSTHOG_RELEASE_QUERY_KEY` avec une clé personnelle dédiée au projet HatCast (`Default project`, 193437) et le seul droit `query:read`. Définir la variable du dépôt `HATCAST_POSTHOG_PROJECT_ID` à `193437`. Les jobs de tableaux de bord utilisent le secret `HATCAST_POSTHOG_PERSONAL_API_KEY` de l’environnement `production` avec les droits `dashboard:write` et `insight:write`. Après vérification du rapport, retirer l’ancien secret homonyme au niveau du dépôt.

**Transmission.** Le commit RC porte `Hatcast-Integration` avec le SHA de v2. Le workflow de staging récupère le rapport du dernier push réussi correspondant et contrôle la référence de production, la politique, les 24 heures de validité et le contenu du candidat. Seuls les changements de version et de notes peuvent s’ajouter. GitHub transmet les identifiants Playwright et les fichiers Angular et Gradle aux jobs concernés. En cas de rapport manquant, périmé, de données indisponibles ou de divergence, il recalcule les tests à partir du code. Un changement du profil approuvé ou de la production impose une nouvelle préparation. L’artefact `release-selection-<SHA>-attempt-<n>` conserve la liste ciblée et l’origine de la sélection pendant 14 jours. Les preuves d’exécution restent dans les résultats CI.

**Lancement.** Vérifier `v2` propre et synchronisée, la version de production servie et les références distantes. Préparer les notes bilingues dans un fichier absolu hors dépôt. La skill applique le mandat aux commandes suivantes, sans demander un nouvel accord à chaque étape.

```bash
./scripts/release_version.sh --minor --mandate=V2_SHA --notes=/chemin/notes.json
# Après vérification des preuves du candidat complet et recette
./scripts/deploy_prod.sh --rc-tag=RC --sha=SHA --mandate=V2_SHA --observer=RUN_A0
```

Utiliser le bump demandé. Omettre `--observer` pour le parcours ciblé. `V2_SHA` désigne la pointe ayant servi à préparer le candidat. Une correction dans le périmètre initial peut déclencher un nouveau RC sans bump après contrôle du diff et des tests. La publication vérifie la base de staging et le tag exact. Les deux passages locaux sont facultatifs sous mandat. Toute divergence de version, modification hors mandat ou preuve requise manquante impose un diagnostic.

**Exécution.** L’image est construite en parallèle des tests. La publication de l’image par SHA précède le déploiement. Cloud Run attend la réussite des contrôles requis et utilise l’empreinte immuable. Après déploiement, le workflow crée `latest` si nécessaire ou le met à jour sur place, puis vérifie son empreinte. Pour un candidat complet sous mandat, la production peut réutiliser les quatre jobs Avent de staging lorsque l’unique exécution GitHub du même SHA a réussi au premier passage. À défaut, le workflow rejoue Avent. Le parcours ciblé conserve le contrôle Avent indépendant. Suivre les contrôles de fond jusqu’au bout, y compris après promotion.

**Relances.** Un test Playwright échoué puis réussi à la première relance doit repasser intégralement dans un nouveau processus sans relance, avec les mêmes identifiants, projets et SHA. Conserver les deux tentatives et la preuve indépendante. Un échec persistant, une preuve incomplète ou une incohérence d’identité bloque la promotion. Préserver les données partagées et limiter les mutations aux jeux de test réservés. Une anomalie corrigible dans le périmètre ne requiert pas une nouvelle décision de Patrice.

**Retour et mesure.** Vérifier le trafic, la version, la santé et l’image servie. Relever les temps de lancement, de contrôles, de reprise et de disponibilité finale. L’objectif est de 15 minutes sans intervention après le lancement. Si une régression apparaît, identifier la dernière révision saine, mesurer l’impact et préparer le retour de trafic ou un correctif. Vérifier la compatibilité des données et obtenir l’autorisation requise si le retour dépasse le mandat. Ne jamais réécrire un tag.

### Commandes séparées hors mandat

```bash
git push origin v2
./scripts/release_version.sh --patch
./scripts/release_version.sh --resume=RC --approve-tests=SHA
./scripts/deploy_prod.sh --rc-tag=RC --sha=SHA
```

La simulation `--dry-run` reste disponible hors mandat. `--redeploy` relance la CI de production sans nouveau tag. Les scripts V1 utilisent des noms avec tiret et un autre environnement.

## Périmètre des tests

Pour chaque candidat, le script rapproche la version publique, son identifiant de build et le tag Git distant. Il compare le contenu complet du candidat à cette référence. La simulation en lecture seule utilise `node scripts/v2/release-light.mjs simulate SHA X.Y.Z`, avec le SHA complet et la version prévue. Elle affiche les fichiers, les tests et leurs raisons sans préparer de tag.

- [Dépendances](../../../scripts/v2/release-graph.mjs) — suivre les imports, les composants Angular, les références aux classes Kotlin et les appels HTTP identifiables. Partir du code modifié vers ses utilisateurs. Les imports de types seuls sont vérifiés à la compilation. Les données lues par une fonction ne déclenchent pas les tests de leur création.
- [Parcours](../../../scripts/v2/release-impact.mjs) — réunir les tests des fonctions et de leurs utilisateurs, avec les scénarios explicitement associés aux écrans. La carte couvre actuellement Mon agenda, Mes Stats, l’accueil de troupe, les statistiques de saison et Équipe. Les références dynamiques et les usages inconnus demandent un examen. Une dépendance sans couverture connue, une migration ou une modification globale déclenche le parcours complet.
- [Exécution](../../../scripts/v2/release-tests.mjs) — avant le déploiement ciblé, vérifier les fichiers Angular et classes Kotlin sélectionnés. Si les scripts de release changent, vérifier aussi leur fonctionnement. En préproduction, vérifier que les scénarios annoncés ont bien été joués sur la bonne révision. La campagne Avent tourne indépendamment.

Hors mandat, faire valider les notes et la préparation, puis le périmètre et la publication en préproduction. Filmer les parcours concernés et vérifier les preuves. Attendre l’accord de production après recette. Sous mandat, l’opérateur assure ces contrôles et les décisions courantes. Sur un parcours ciblé, utiliser `node scripts/v2/release-light.mjs review SHA X.Y.Z` et suivre la campagne Avent indépendante. En cas d’échec tardif, prévenir immédiatement Patrice et lancer le diagnostic.

## Schéma

```mermaid
flowchart LR
  subgraph local [Local]
    DevLocal["./scripts/start-dev.sh"]
  end
  subgraph git [Git]
    V2[v2]
    STG[staging-v2]
    RC[vX.Y.Z-rc.N]
    REL[vX.Y.Z]
  end
  subgraph ci [GitHub Actions]
    CRdev[Cloud Run dev]
    CRstg[Cloud Run staging]
    CRprod[Cloud Run production]
  end
  DevLocal --> V2
  V2 -->|git push| CRdev
  V2 -->|release_version.sh| STG
  STG -->|git push| CRstg
  STG -->|tag RC| RC
  RC -->|deploy_prod.sh| REL
  RC -.->|tag RC audit| RC
  REL -->|push tag prod| CRprod
```

| Étape | Branche git | Action | CI / service |
|-------|-------------|--------|----------------|
| Dev local | — | `./scripts/start-dev.sh` | Neon branche **`local`** (`.env`), pas de push requis |
| Dev cloud | `v2` | `git push origin v2` | Env GitHub `development` → `hatcast-v2-dev` |
| Staging | `staging-v2` | `./scripts/release_version.sh` | Env `staging` → `hatcast-v2-staging` après validation du périmètre |
| Production | Tag `vX.Y.Z` | `./scripts/deploy_prod.sh` | Env `production` → `hatcast-v2` |

## Configuration des branches

Fichier central (scripts) : [`scripts/v2/branches.env`](../../../scripts/v2/branches.env) (modèle : [`branches.env.example`](../../../scripts/v2/branches.env.example)).

| Variable | Défaut |
|----------|--------|
| `HATCAST_V2_BRANCH_DEV` | `v2` |
| `HATCAST_V2_BRANCH_STAGING` | `staging-v2` |

**Renommer une branche** (cutover futur) :

1. Éditer `scripts/v2/branches.env`
2. Mettre à jour `branches:` dans [`.github/workflows/deploy-v2-cloud-run.yml`](../../../.github/workflows/deploy-v2-cloud-run.yml)
3. **Settings → Environments** → Deployment branches pour `development` / `staging` / `production`
4. Documenter le changement ici et dans [BRANCH_ENVIRONMENTS.md](../../shared/technical/BRANCH_ENVIRONMENTS.md)

Le workflow YAML est une **deuxième source de vérité** (limitation GitHub Actions).

## Développement local

- Stack : [`scripts/start-dev.sh`](../../../scripts/start-dev.sh) — API `http://127.0.0.1:8080`, front `https://localhost:4200`
- Base : Neon branche **`local`** — variables `HATCAST_DATASOURCE_*` dans **`.env`** à la racine (voir [`.env.example`](../../../.env.example), [DEVELOPMENT.md](../../../DEVELOPMENT.md)). **Ne pas** utiliser la branche **`development`** en local : elle est réservée à Cloud Run `hatcast-v2-dev` (profil `cloud`, sans seeds Flyway).
- Profil Spring **`dev`** : Flyway applique `db/migration` + `db/seed` + `db/seed-postgresql` (Les Improbots via `R__seed_improbots_dev_demo.sql`). Resets / regénération seed sur **`local`** sans impacter le déploiement cloud (`npm run generate:improbots-dev-seed`).
- Aucun push Git n’est requis pour travailler en local

## Déploiement dev (push sur `v2`)

Après commit :

```bash
git push origin v2
```

- Déclenche le workflow **Deploy V2 (Cloud Run)** uniquement si les fichiers modifiés correspondent aux `paths` du workflow (`apps/web/`, `services/api/`, `deploy/v2/`, `Dockerfile`, etc.). Un push qui ne touche que `docs/` ou `scripts/` **ne redéploie pas** — utiliser **workflow_dispatch** dans l’onglet Actions pour forcer un deploy si besoin.
- Environnement GitHub : **`development`**
- Service typique : **`hatcast-v2-dev`**
- Région Cloud Run par défaut : **`europe-west9`** (override possible via variable d’environnement GitHub `GCP_REGION`)
- Base Neon : branche **`development`** (secrets `HATCAST_DATASOURCE_*` de l’env GitHub — distincte de la branche **`local`** du `.env` poste)
- Suivi : onglet **Actions** du dépôt GitHub

Prérequis : environnement `development` autorise la branche `v2` ; secrets Neon/OAuth dev configurés ([DEPLOY_V2_CLOUD_RUN.md](DEPLOY_V2_CLOUD_RUN.md)).

## Déploiement ponctuel hors release

Pour une release, passer directement à la préparation du RC. Le déploiement ponctuel ci-dessous publie une version de test sans numéro de release.

Script façade : [`scripts/deploy_staging.sh`](../../../scripts/deploy_staging.sh) — implémentation [`scripts/v2/promote-to-staging.sh`](../../../scripts/v2/promote-to-staging.sh)

```bash
# Simulation
./scripts/deploy_staging.sh --dry-run

# Réel
./scripts/deploy_staging.sh
```

Comportement :

1. Arbre de travail propre, `git fetch origin`
2. Liste les commits `origin/staging-v2..origin/v2` ; si vide → exit 0
3. `checkout staging-v2`, `pull`, `merge origin/v2`, `push origin staging-v2`
4. CI : smoke E2E Playwright (recette 3.19 + E1 T1) puis deploy Cloud Run — le deploy staging **échoue** si le smoke est rouge
5. **Gate E1 préprod (T2)** : après deploy staging réussi, workflow [`e1-preprod-gate.yml`](../../../.github/workflows/e1-preprod-gate.yml) — health, PWA ; Playwright E1 **si** saison Malice présente sur Neon (sinon skip + warning — reset/replay en cours)
6. Rappel URL Actions + service `hatcast-v2-staging`

**Ne pas** utiliser [`scripts/release-version.sh`](../../../scripts/release-version.sh) (flux V1 Firebase). V2 : [`scripts/release_version.sh`](../../../scripts/release_version.sh).

## Release assistée Cursor (recommandé)

Pour les releases depuis Cursor, utiliser la skill **[`.agents/skills/hatcast-v2-release/`](../../../.agents/skills/hatcast-v2-release/SKILL.md)** :

Une simple demande de prévisualisation reste en lecture seule. Une demande explicite de production suit le [mandat unique](#mandat-unique-de-production). Pour les commandes séparées, conserver les accords sur les notes, la préproduction et la production. Le fichier FR/EN est intégré au commit du candidat.

Principes éditoriaux : [Argil — product updates](https://www.argil.io/playbooks/product/writing-product-updates-and-releases). FR : `argil-editorial.md` ; EN : `argil-editorial-en.md`. Exemples : `v2/changelog-entries/v2.1.0-cutover.json`, `v2.2.0-cutover.json`.

**Pas de GitHub Release sur les tags RC** — uniquement sur `vX.Y.Z` lors de `deploy_prod.sh`. Prérequis : `gh` installé et authentifié (`gh auth login`).

## Repères de la release

- **Préprod unique (A1)** — Déployer une seule fois le candidat avec ses notes définitives.
- **Parcours préprod (E1)** — Vérifier les parcours membre et orga sur le candidat déployé. Le mode ciblé utilise la sélection du candidat.
- **Preuves (A0)** — Vérifier les résultats et leur rattachement au candidat complet.
- **Passage en prod (E3)** — Promouvoir la version validée. E3 désignait le jalon historique de la bascule v2.0.0.

## Contrôle A0 des releases staging

Sur le parcours complet, le script déclenche deux exécutions A0 après le push du RC. Le rapport conserve son verdict et les tentatives. Une preuve incomplète ou un test réussi après relance donne un avertissement à examiner. Un échec confirmé ou une attribution erronée reste une erreur. La première attend le déploiement et contrôle la migration. La seconde attend la fin de cette migration précise pour lire les journaux et publier le rapport. Les deux utilisent le SHA du RC. La [procédure A0](../../../_bmad-output/implementation-artifacts/release-a0-manifest/README.md#observation-automatique-dun-candidat-rc) précise la portée et les limites de ce rapport. L'opérateur rattache les observations de recette et les décisions réelles ; aucun accord humain ne découle d'un résultat automatique. Les autorisations et contrôles OPS-11 restent applicables.

## Release staging RC (V2)

Script façade : [`scripts/release_version.sh`](../../../scripts/release_version.sh) — implémentation [`scripts/v2/release-staging.sh`](../../../scripts/v2/release-staging.sh). Lancer depuis `v2` propre et synchronisée avec le dépôt distant. Le script prépare le candidat sur un checkout détaché et revient sur `v2` après publication.

```bash
# RC suivante (incrémente rc.N uniquement) :
./scripts/release_version.sh

# Bump semver + rc.1 :
./scripts/release_version.sh --patch

# Simulation
./scripts/release_version.sh --dry-run
./scripts/release_version.sh --dry-run --patch
```

Options avancées (script bas niveau uniquement) : `--version=X.Y.Z` (première RC cutover), `--no-user-changelog`.

### Règles tags RC

| Situation | Résultat |
|-----------|----------|
| Dernier tag `v2.0.0-rc.2`, sans option bump | Produit `2.0.0`, tag `v2.0.0-rc.3` |
| `--patch` après `v2.0.0-rc.5` | Produit `2.0.1`, tag `v2.0.1-rc.1` |
| Arbre en `2.0.0-SNAPSHOT`, aucun tag RC | **Obligatoire** `--version=2.0.0` (pas de release silencieuse) |

Étapes (réel) :

1. Vérifier `v2` et les tags distants. La pointe de `staging-v2` doit être incluse dans l’historique de `v2`. Fusionner localement le SHA d’intégration approuvé depuis cette pointe.
2. Résolution semver produit + numéro RC (helpers dans `scripts/lib/version-changelog.sh`)
3. Alignement `package.json` racine ↔ `apps/web/package.json` (racine legacy `0.x` → alignée sur web V2)
4. Écrit `apps/web/public/version.txt` via [`scripts/v2/lib/version-txt.sh`](../../scripts/v2/lib/version-txt.sh) — contrat **4 lignes** (semver · canal staging · hash git · horodatage build) ; ligne 1 = semver produit **sans** `-rc.N` ; ligne 2 = `Staging RC build - DATE`
5. Met à jour `CHANGELOG.md` (et `CHANGELOG_FR.md` si présent) depuis le tag RC précédent ou le dernier tag release
6. Met à jour **`apps/web/public/changelog.json`** (notes « Nouveautés » PWA, Story 10.3) depuis **`scripts/v2/changelog-entries/vX.Y.Z-cutover.json`** (cutover **obligatoire** ; skill `hatcast-v2-release` recommandée). Flag **`--no-user-changelog`** pour ne pas toucher ce fichier (RC technique, cutover déjà en place).
7. Créer le commit final et le tag annoté. Sous mandat, publier immédiatement le candidat après vérification de la sélection. Hors mandat, attendre l’accord sur le périmètre et réaliser les E2E locaux sur le parcours complet. Publier **branche et tag ensemble**, vérifier les références distantes et lancer A0 sur le parcours complet.
8. **Sync dev** : merge du SHA du RC → `v2` + push (version.txt, changelog.json, package.json) pour que le dev local conserve les métadonnées publiées

Le **déploiement** Cloud Run staging est déclenché par le **push sur `staging-v2`** uniquement (un run CI). Le tag RC `vX.Y.Z-rc.N` est poussé pour l’audit et `promote-tag-to-prod` ; il **ne** déclenche **pas** le workflow (évite un échec « environment protection » sur l’env `staging`).

### Flux opérateur staging hors mandat

```
v2 → release_version.sh → version + notes + tag RC → proposition de tests → accord préproduction
→ publication staging-v2 + RC → sync du SHA dans v2
→ CI + déploiement staging → E1 et observation A0 → recette
→ accord prod → deploy_prod.sh --rc-tag=RC --sha=SHA
```

**Reprise.** Après interruption, vérifier l’état distant, les exécutions et la version servie. Depuis `v2`, utiliser `./scripts/release_version.sh --resume=TAG --approve-tests=SHA` avec le tag local préparé. Si la publication est déjà complète, rechercher l’observation existante. Si seule la branche a été publiée, compléter uniquement le tag. Une nouvelle pointe de staging ou un tag divergent impose un diagnostic. Le mode simulation utilise un dépôt temporaire indépendant avec les références locales disponibles.

**Preuves A0.** Relever le tag, le SHA, les dates et les liens GitHub. Vérifier une seule publication staging du candidat avec ses notes finales. Attendre l’observation A0 puis lire `node scripts/v2/a0-review-automatic.mjs plamarque/hatcast RC SHA RUN_OBSERVATION TENTATIVE`. Consigner les relances, les preuves de migration, la révision servie et les observations de recette. Sous mandat, une preuve obligatoire manquante suspend la promotion jusqu’à résolution. Hors mandat, présenter les réserves à Patrice pour décision.

### 2.6 Gate E1 préprod (T2 — avant promote prod)

**Objectif :** bloquer `promote-tag-to-prod` si les parcours nominaux membre (mobile) et orga (desktop) échouent sur **staging Cloud Run** avec les données **La Malice** migrées.

| Palier | Workflow | Quand | Environnement |
|--------|----------|-------|---------------|
| **T1** | [`e2e-smoke.yml`](../../../.github/workflows/e2e-smoke.yml) | Push `v2` ciblé, suite complète pour les PR, la nuit, à la demande ou si le périmètre est incertain | API profil `e2e` + `localhost:4200` |
| **T2** | [`e1-preprod-gate.yml`](../../../.github/workflows/e1-preprod-gate.yml) | **Après** deploy staging (`staging-v2`) ; manuel `workflow_dispatch` | URL staging + Neon + Identity Platform |
| **T3** | [`migration-staging-gate.yml`](../../../.github/workflows/migration-staging-gate.yml) | **Après** replay migration Malice complet ; manuel `workflow_dispatch` | URL staging + Neon (golden KPIs MIG-E2E) |

Le job T2 est déclenché automatiquement par [`deploy-v2-cloud-run.yml`](../../../.github/workflows/deploy-v2-cloud-run.yml) à la fin d’un deploy **staging** réussi. Il est aussi lançable à la main (Actions → **E1 preprod gate (staging)** → **Run workflow**).

Le contrôle de migration est lancé par A0 après le déploiement du RC. Pour un replay indépendant, le lancer après `./scripts/migrate-from-v1.sh` (ou `migrate:v2:run`) quand la base Neon staging contient la migration Malice complète. Permet de reset/rejouer la migration sans bloquer les pushes `staging-v2`.

**Bootstrap membre staging :** au setup Playwright (`auth-member.setup.ts`), l’orga E2E réactive automatiquement le compte `HATCAST_E2E_MEMBER_EMAIL` s’il est `INACTIVE` / `REMOVED` (PATCH adhésion troupe → `ACTIVE`, puis `POST …/participants/{id}/reinclude` si besoin). Désactiver : `HATCAST_E2E_SKIP_MEMBER_REACTIVATE=1`.

**Spectacles Malice :** `resolveE1Context` interroge l’API (`scope=all`) et retient un event avec `availabilityOpenedAt` — **à venir en priorité**, sinon **le plus récent passé** (navigation directe `/saison/…/event/{slug}`, pas dépendant de l’agenda « upcoming »). Override : `HATCAST_E2E_EVENT_DISPOS_SLUG` / `_DRAW_SLUG`. Les parcours de relance utilisent séparément `HATCAST_E2E_REMINDER_EVENT_SLUG`, écrit par `scripts/v2/e1-staging-reminder-fixture.mjs` avant Playwright : cet événement réservé est ouvert, futur, et réinitialise le membre E2E comme destinataire sans réponse et notifiable. Il ne sert jamais aux parcours membre, tirage ou activité.

**Critères de sortie (PO) :** health + PWA toujours requis ; 100 % P0 `e1-mobile-member` + `e1-desktop-orga` **quand** la saison Malice existe sur Neon (probe `--probe`) ; sinon gate **vert avec warning** pendant un reset/replay. Assert migration §6 + **MIG-E2E** golden : gate **T3** [`migration-staging-gate.yml`](../../../.github/workflows/migration-staging-gate.yml).

**Assert migration §6 (sanity, pas comptes figés) :** saison trouvée ; roster actif ≥ 1 ; events non archivés ≥ 1 ; `seasons.event_count` = events non archivés ; ≥ 1 déplacement ; ≥ 1 spectacle avec dispos ouvertes. Les totaux (36 events, 4 déplacements, etc.) sont **loggés** mais ne bloquent pas — les chiffres V1 évoluent (archivage, nouveaux spectacles). Parité stricte optionnelle via `HATCAST_E2E_EVENTS_EXPECTED` (replay migration local uniquement).

#### Secrets / variables (environnement GitHub `staging`)

| Nom | Type | Rôle |
|-----|------|------|
| `HATCAST_E2E_STAGING_BASE_URL` | secret | Origine HTTPS Cloud Run (`PLAYWRIGHT_BASE_URL`) |
| `HATCAST_E2E_ORGA_EMAIL` / `HATCAST_E2E_ORGA_PASSWORD` | secrets | Login desktop orga (Identity Platform) |
| `HATCAST_E2E_MEMBER_EMAIL` / `HATCAST_E2E_MEMBER_PASSWORD` | secrets | Login mobile membre |
| `HATCAST_E2E_REMINDER_ORGANIZER_EMAIL` / `HATCAST_E2E_REMINDER_ORGANIZER_PASSWORD` | secrets | Dedicated non-admin season organizer for the availability-reminder E2E |
| `HATCAST_E2E_REMINDER_EVENT_SLUG` | runtime (gate) | Slug exact de la fixture reminder, exporté par le bootstrap staging avant Playwright |
| `HATCAST_DATASOURCE_URL` | secret | JDBC Neon staging (assert migration §6) |
| `HATCAST_DATASOURCE_USERNAME` / `HATCAST_DATASOURCE_PASSWORD` | secrets | Credentials Neon (même paire que deploy Cloud Run ; requis par `pg` pour §6) |
| `HATCAST_E2E_TROUPE_SLUG` | variable | défaut `la-malice` |
| `HATCAST_E2E_SEASON_SLUG` | variable | slug saison Malice migrée (ex. `malice-2025-2026`) |
| `HATCAST_E2E_MEMBER_SLUG` | variable | slug utilisateur membre test (`/membre/{slug}`) |
| `HATCAST_E2E_EVENT_DISPOS_SLUG` | variable | **optionnel** — force un spectacle ; sinon auto (dispos ouvertes, à venir puis passé) |
| `HATCAST_E2E_EVENT_DRAW_SLUG` | variable | optionnel — tirage orga (défaut : premier non validé, sinon dispos) |
| `HATCAST_E2E_EVENT_ACTIVITE_SLUG` | variable | optionnel — défaut = spectacle dispos retenu |

#### Lancer le gate manuellement

**CI (recommandé)** — après un deploy staging ou pour re-valider sans redeploy :

1. GitHub → **Actions** → **E1 preprod gate (staging)** → **Run workflow** (branche `staging-v2` ou tag RC).
2. Vérifier le job vert ; en cas d’échec, télécharger l’artifact `e1-preprod-playwright-report`.

**Local (debug)** — avec comptes et slugs Malice dans l’environnement :

```bash
# Prérequis : secrets ci-dessus exportés (jamais commités)
export PLAYWRIGHT_STAGING_E2E=1
export PLAYWRIGHT_BASE_URL="https://hatcast-v2-staging-….run.app"
export PLAYWRIGHT_API_BASE_URL="$PLAYWRIGHT_BASE_URL"
export HATCAST_E2E_ORGA_EMAIL="…"
export HATCAST_E2E_ORGA_PASSWORD="…"
export HATCAST_E2E_MEMBER_EMAIL="…"
export HATCAST_E2E_MEMBER_PASSWORD="…"
export HATCAST_E2E_REMINDER_ORGANIZER_EMAIL="…"
export HATCAST_E2E_REMINDER_ORGANIZER_PASSWORD="…"
export HATCAST_E2E_SEASON_SLUG="malice-2025-2026"
export HATCAST_E2E_MEMBER_SLUG="…"
# Slugs spectacle : optionnels — découverte API (dispos ouvertes ; passé OK si saison figée)

# §6 migration (Neon staging)
export HATCAST_DATASOURCE_URL="jdbc:postgresql://…"
export HATCAST_DATASOURCE_USERNAME="…"
export HATCAST_DATASOURCE_PASSWORD="…"
node scripts/v2/e1-staging-migration-assert.mjs

# PWA
BASE_URL="$PLAYWRIGHT_BASE_URL" ./scripts/check-pwa.sh

# Playwright E1 uniquement
cd apps/web
npx playwright install chromium
npm run test:e2e -- --project=e1-mobile-member --project=e1-desktop-orga --project=e1-desktop-reminder-organizer
```

Before enabling the gate, an operator must create the dedicated Identity Platform account and add it as an active troupe member. The staging bootstrap grants/retains its season-organizer access and keeps its season-participant row removed. Verify that it has neither troupe-admin nor platform-admin access. Store only its email and password as the two GitHub `staging` secrets above.

**Avant `deploy_prod.sh` :** confirmer qu’un run T2 récent est **vert** sur le commit RC cible (ou lancer `workflow_dispatch` juste avant promote). Après un replay migration, lancer aussi **T3** ([`migration-staging-gate.yml`](../../../.github/workflows/migration-staging-gate.yml)) si la parité Malice doit être attestée avant cutover.

#### Gate migration staging (T3 — après replay)

**Objectif :** valider la parité consultation Malice (KPIs golden, historique, stats orga) **sans** bloquer les deploys pendant un reset Neon ou un replay en cours.

1. GitHub → **Actions** → **Deploy V2 (Cloud Run)** → **Run workflow**, sélectionner `staging-v2` et l’opération `a0-migration`.
2. Pour l'observation A0, sélectionner la référence du candidat et renseigner l'empreinte de son image staging dans **a0 runtime digest**. Sans cette empreinte, le contrôle de migration conserve son verdict habituel et la preuve A0 est indisponible.
3. Option **strict parity** : active les asserts `HATCAST_E2E_EVENTS_EXPECTED` / `DEPLACEMENTS_EXPECTED` (variables env `staging`) en plus du Playwright golden.
4. En cas d’échec, artifact `migration-staging-playwright-report`. Les observations A0 sont publiées séparément dans `a0-migration-<run>-attempt-<n>`.

**Local (debug)** — après migration complète :

```bash
export PLAYWRIGHT_STAGING_E2E=1
export PLAYWRIGHT_BASE_URL="https://hatcast-v2-staging-….run.app"
# … mêmes secrets que T2 (membre + Neon)
cd apps/web && npm run test:e2e:migration
```

Palier 1 (SQL/API, hors Playwright) : `npm run migrate:malice:post-smoke` — lancé automatiquement par `./scripts/migrate-from-v1.sh`.

## Release production V2 (tag-first OPS-5)

Script façade : [`scripts/deploy_prod.sh`](../../../scripts/deploy_prod.sh) — implémentation [`scripts/v2/promote-tag-to-prod.sh`](../../../scripts/v2/promote-tag-to-prod.sh). Préciser le tag RC accepté et son SHA complet. Le script vérifie les références distantes. Sur le parcours complet sous mandat, il vérifie A0 et réutilise la suite GitHub. Hors mandat, il exécute les E2E locaux sur le commit.

```bash
# Simulation (inclut preview des notes GitHub Release)
./scripts/deploy_prod.sh --rc-tag=RC --sha=SHA --dry-run

# Réel (RC accepté → vX.Y.Z + GitHub Release)
./scripts/deploy_prod.sh --rc-tag=RC --sha=SHA

# Tag prod sans GitHub Release (gh indisponible)
./scripts/deploy_prod.sh --rc-tag=RC --sha=SHA --no-github-release

# Re-déployer la prod sans nouveau tag
./scripts/deploy_prod.sh --redeploy
```

Si prod est déjà taguée sur un commit plus ancien que le RC demandé (ex. prod rc.3, staging rc.4), le script refuse et suggère `./scripts/release_version.sh --patch`.

Étapes (réel) :

1. Vérifie la version cible et récupère les tags distants (`git fetch --tags`).
2. Vérifie le tag RC et son SHA, puis compare la pointe de préproduction à ce commit avant et après les contrôles de promotion.
3. Vérifie qu’un éventuel tag prod `vX.Y.Z` déjà présent pointe le même commit (sinon fail-fast).
4. Crée le tag annoté `vX.Y.Z` sur le commit RC source (si absent).
5. Push du tag prod vers `origin`.
6. Crée la **GitHub Release** `vX.Y.Z` : section « What's new » depuis `changes_en` du cutover (commit RC) + « Technical changes » depuis `CHANGELOG.md`. Idempotent si la release existe déjà.
7. Le workflow CI déploie la prod depuis le tag `vX.Y.Z` (pas besoin de branche de production dédiée).

Si le cutover n’a pas de `changes_en`, la release est créée avec la section technique uniquement (avertissement console). Compléter via la skill avant promote.

`release-production.sh` reste disponible en **flux legacy/transitoire**, mais le flux recommandé est désormais **tag-first**.

### Invariants OPS-8 (`hatcast.app`)

Le workflow CI applique des garde-fous explicites sur la cible **production** (tag `vX.Y.Z`) :

- `GCP_REGION` doit être `europe-west1` (domain mapping natif Cloud Run pour `hatcast.app`)
- `HATCAST_CORS_ALLOWED_ORIGINS` doit être exactement `https://hatcast.app`

Par défaut, sans override explicite :

- tag `vX.Y.Z` (prod) -> `europe-west1`
- `staging-v2` et `v2` -> `europe-west9`

### Versioning

- Fichier affiché / build : `apps/web/public/version.txt` (généré à chaque release staging ; **patch canal** au build Docker — voir ci-dessous)
- Override dev local (gitignored) : `apps/web/public/version.local.txt` — généré par `./scripts/start-dev.sh`, lu en **priorité** par le client (`AppVersionService`)
- Journal utilisateur PWA : `apps/web/public/changelog.json` (généré par `release-staging.sh`, consommé par le dialogue « Nouveautés »)
- Semver produit : `package.json` racine **et** `apps/web/package.json` doivent rester alignés
- Tags Git prod : `vX.Y.Z` sur le commit de release
- Tags Git staging RC : `vX.Y.Z-rc.N` (suffixe RC **uniquement** sur le tag, pas dans `package.json` / `version.txt`)
- Promotion prod (`promote-tag-to-prod.sh`) : **aucun** bump fichier dans git — le tag prod pointe le **même commit** RC qui contient déjà `version.txt` (`Staging RC build …`) et `changelog.json` ; l’artefact **production** affiche **`Production build …`** grâce au patch Docker (OPS-5)

#### Contrat `version.txt` (4 lignes)

Généré par `write_version_txt` dans [`scripts/v2/lib/version-txt.sh`](../../scripts/v2/lib/version-txt.sh) ; consommé par `AppVersionService` (semver + métadonnées build sur `/compte/a-propos`, story **10.3b**).

| Ligne | Contenu | Rôle |
|-------|---------|------|
| **1** | Semver produit (`X.Y.Z`, sans `-rc.N`) | Version affichée « Version X.Y.Z » |
| **2** | `{Canal} build - {DATE}` | **Canal de déploiement** (préfixe parsé côté client) |
| **3** | `Git: {hash court}` | Hash commit au moment de la génération |
| **4** | `Build: {ISO8601}` | **Horodatage build** (ex. `2026-06-13T12:49:32+0200`) ; UI About : compact `YYYYMMDDHHmm` |

Exemple (staging RC, tel que commité) :

```text
2.3.0
Staging RC build - 2026-06-13
Git: a0db03f7
Build: 2026-06-13T12:49:32+0200
```

**Préfixes ligne 2 → canal UI** (`AppVersionService` / onglet À propos) :

| Préfixe ligne 2 | Canal | Libellé UI |
|-----------------|-------|------------|
| `Production build` | `production` | production |
| `Staging RC build` | `staging` | staging |
| `Development build` | `development` | développement |
| `Local build` | `local` | local |

#### Patch canal au build Docker (`HATCAST_VERSION_CHANNEL`)

Le workflow [`.github/workflows/deploy-v2-cloud-run.yml`](../../.github/workflows/deploy-v2-cloud-run.yml) passe `--build-arg HATCAST_VERSION_CHANNEL=<target_env>` (`production` \| `staging` \| `development`) au `Dockerfile`. Le workflow transmet également le SHA complet de la source via `HATCAST_GIT_SHA`. Avant `ng build`, [le script de préparation](../../apps/web/scripts/patch-version-txt-channel.mjs) adapte la ligne 2 au canal et conserve le semver. En développement, il inscrit les huit premiers caractères du SHA de l’image en ligne 3 et l’horodatage UTC du build en ligne 4. En staging et en production, les lignes 3 et 4 restent celles de la release.

Conséquence OPS-5 : un déploiement **production** (tag `vX.Y.Z` sur le commit RC) **ne modifie pas** le fichier versionné dans git (l. 2 reste `Staging RC build …` dans l’historique), mais l’image servie expose `Production build …` → l’UI About affiche **canal production**.

#### Dev local — `start-dev.sh` → `Local build`

À chaque `./scripts/start-dev.sh`, `patch_local_version_txt` écrit **`apps/web/public/version.local.txt`** (gitignored) avec canal **`local`** (`Local build - DATE`), hash git courant et horodatage — **`version.txt` versionné inchangé**. Le client tente `/version.local.txt` puis `/version.txt` (`cache: no-store`).

**`changelog.json` (OPS-6)** : prérequis `jq` + **cutover** `scripts/v2/changelog-entries/vX.Y.Z-cutover.json`. Le journal technique est régénéré sur la plage complète de la version à chaque RC. Une seule section par version courante, avec les sujets identiques dédupliqués. Le contexte de préparation affiche aussi le delta depuis le RC précédent. Pour `rc.1`, le helper cherche d’abord le dernier RC du patch précédent, puis le dernier tag prod antérieur. Vérifier indépendamment le cumul depuis la production servie (LIMIT-013). Référence éditoriale : [Argil — product updates](https://www.argil.io/playbooks/product/writing-product-updates-and-releases). `--no-user-changelog` : laisser le JSON existant. Smoke : `jq empty apps/web/public/changelog.json` et `check-pwa.sh` §5.

Les entrées `CHANGELOG.md` racine sont partagées avec le monorepo (V1 + V2) ; privilégier des messages de commit Conventional Commits explicites (`feat:`, `fix:`, …) et mentionner « V2 » dans le corps si utile pour le lecteur.

## Rollback

- **Tag-first (recommandé)** : redéployer un tag stable antérieur (`vX.Y.Z`) via un run manuel du workflow V2 ciblant ce tag (ou re-push contrôlé du tag si votre gouvernance l’autorise).
- **Cloud Run** : pour revenir rapidement à une révision encore disponible, relever la révision active, la dernière révision saine et leurs empreintes depuis la fiche de release. Vérifier la compatibilité des données et obtenir l’autorisation de bascule. Réaffecter le trafic à la révision saine dans Cloud Run, puis contrôler le trafic, la santé et la version servie. Documenter l’incident et préparer le correctif sur `v2`. Un retour de trafic ne restaure aucune donnée.
- **Git** : ne jamais réécrire un tag release distant (pas de force-push / history rewrite). En cas de correctif, repartir de `staging-v2`, valider, puis publier un **nouveau** tag semver.

## Checklist de test (avant cutover utilisateurs)

Ordre recommandé **sans impacter la prod V1** (`main` / Firebase) :

### 1. Dev

- [ ] Commit trivial sous `apps/web/` sur `v2`
- [ ] `git push origin v2`
- [ ] Job **Deploy V2** → environnement `development` vert
- [ ] Smoke : URL `hatcast-v2-dev`, login Google, `GET /v1/auth/me`

### 2. Staging

- [ ] Sur `v2` : `./scripts/v2/release-staging.sh --dry-run` puis `./scripts/v2/release-staging.sh --version=2.0.0` (première RC cutover) ou `./scripts/v2/release-staging.sh` (RC suivante)
- [ ] Job CI → environnement `staging`, service `hatcast-v2-staging`
- [ ] **Gate E1 préprod (T2)** vert sur ce deploy ([`e1-preprod-gate.yml`](../../../.github/workflows/e1-preprod-gate.yml) ou `workflow_dispatch`)
- [ ] **Gate migration (T3)** vert si replay Malice récent ([`migration-staging-gate.yml`](../../../.github/workflows/migration-staging-gate.yml))
- [ ] Recette fonctionnelle sur staging (parcours critique métier)

### 3. Release (simulation)

- [ ] Sur `v2` : `./scripts/deploy_prod.sh --rc-tag=RC --sha=SHA --dry-run`
- [ ] Vérifier que la simulation cible bien le tag et le SHA acceptés

### 4. Production (première fois)

- [ ] Secrets Neon/OAuth/CORS **production** renseignés
- [ ] `./scripts/deploy_prod.sh --rc-tag=RC --sha=SHA` (réel après accord)
- [ ] Tag `v*` présent ; deploy Cloud Run prod vert
- [ ] Smoke test prod **sans** bascule DNS / utilisateurs tant que le cutover n’est pas décidé

## Actions manuelles GitHub (hors dépôt)

1. **Environments → staging → Deployment branches** : **`staging-v2`** (pas `staging` V1)
2. **Environments → development → Deployment branches** : **`v2`**
3. **Environments → production** : configurer une policy compatible **tags semver** (ex. selected branches and tags incluant `v*.*.*`) pour autoriser le flux tag-first OPS-5

## Références

- [DEPLOY_V2_CLOUD_RUN.md](DEPLOY_V2_CLOUD_RUN.md) — Neon, secrets, IAM, OAuth
- [BRANCH_ENVIRONMENTS.md](../../shared/technical/BRANCH_ENVIRONMENTS.md) — V1 vs V2
- [ADR-0009](../../adr/0009-neon-postgres-environments.md) — branches Neon
- [`scripts/v2/`](../../../scripts/v2/) — scripts promote / release

### Santé SMTP en staging

Le workflow désactive uniquement l’indicateur de santé SMTP en staging lorsque les notifications email sont désactivées (ou non configurées). Les autres indicateurs restent actifs. Lorsque les notifications email sont activées, l’indicateur SMTP conserve son comportement Spring et un échec SMTP reste visible. La configuration de production est inchangée.
