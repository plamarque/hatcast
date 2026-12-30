# HatCast — isolated Git worktree per manual BMad unit

Convention **obligatoire** pour le cycle story BMad sur la stack V2.

## Modèle

| Rôle | Branch and worktree |
|------|-------------|
| Intégration dev (deploy cloud dev) | clean `v2` (`HATCAST_V2_BRANCH_DEV`) checkout |
| Implémentation d’une story | `feat/{story-key}` in deterministic adjacent unit worktree |
| Recette / release | `staging-v2`, tags semver (hors scope story) |

Exemple : story `17-43-event-detail-contexte-infos` → branche `feat/17-43-event-detail-contexte-infos`.

## Script mécanique

```bash
./scripts/v2/story-branch.sh start STORY_KEY  # from clean v2: create/reopen and bootstrap unit
./scripts/v2/story-branch.sh assert STORY_KEY # from unit: before manual story/code edits
./scripts/v2/story-branch.sh merge STORY_KEY  # from clean v2 after a current delivery decision (local)
./scripts/v2/story-branch.sh integrate STORY_KEY # from clean v2 after a current delivery decision: merge, push, verify, cleanup
```

`merge` remains the local-only compatibility command: it neither pushes nor
changes the unit checkout. `integrate` is the explicit post-review command.
It merges locally, pushes `v2`, fetches and verifies that `origin/v2` contains
the integrated HEAD, then removes this clean local unit worktree and its local
`feat/{story-key}` branch. It never deletes `origin/feat/{story-key}`.

## Suivi BMad 7

La source de suivi est `_bmad-output/initiative-hatcast/tickets/`. Les fichiers
`tickets.toml` définissent les stories et leurs dépendances. Le plan associé
porte le statut. Utiliser `uv run _bmad/method/scripts/tickets.py --project-root . status`,
`next` ou `find 23.26` pour lire le tableau.

Le démarrage vérifie la clé, la disponibilité et les dépendances avant de créer
le worktree. Il associe le ticket à la branche, au commit de départ et au chemin
de preuve E2E dans un plan individuel. Une réouverture conserve cette identité.
La référence est le `v2` local propre lorsqu’il contient `origin/v2`. Une divergence
ou un retard bloque la création. Utiliser la clé historique `v6_key` normalisée
sans accents lorsqu’elle existe. Pour un nouveau ticket, utiliser le numéro
d’epic, le numéro de story et le titre normalisé.

## Runtime readiness (Epic 21)

From a valid `feat/{story-key}` unit, inspect without mutation:

```bash
./scripts/v2/story-worktree-runtime.sh inspect
```

The output contains semantic states only: it never prints environment values,
link targets, local paths, or process details. `prepare` is the explicit local
operation. It may create an absent unit `.env` as a relative symlink to the
canonical local `v2/.env`, run root `npm ci` with its normal shared npm cache,
and provision Playwright Chromium in its normal shared browser cache. It never
copies ignored files or shares `node_modules`.

```bash
./scripts/v2/story-worktree-runtime.sh prepare
```

An existing or broken `.env` is an operator conflict and is never replaced.
For the independent E2E contract, ports `8080` and `4200` must be free; readiness only reports the unavailable
port and never identifies or stops a process. A ready result is a handoff, not
an E2E run: execute isolated E2E separately with
`PLAYWRIGHT_REUSE_SERVERS=0`; never use `start-dev.sh` or a normal development
API as E2E evidence. Human smoke remains a separate, later action. Its local stack uses the worktree reservation; `python3 scripts/v2/worktree-ports.py inspect` displays that pair, independently of E2E.

### Preuve E2E ciblée (Epic 21)

Après une inspection qui se termine par `READINESS=ready`, produire la preuve
Playwright depuis le worktree `feat/{story-key}` :

```bash
./scripts/v2/story-e2e-evidence.sh \
  --target 3-19 \
  --rationale 'Retrait roster saison' \
  --project chromium-3-19
```

Le script découvre les projets/specs déclarés, appelle uniquement
`scripts/run_e2e.sh` avec `PLAYWRIGHT_REUSE_SERVERS=0`, puis écrit une
attestation JSON sous
`_bmad-output/implementation-artifacts/e2e-evidence/`. Elle contient la
sélection, sa rationale, la commande normalisée, le résultat et la référence
relative `apps/web/playwright-report/index.html`. Elle ne contient ni valeurs
d'environnement, ni chemin local absolu, ni sortie de processus.

Si aucune couverture déclarée ne correspond, ne demander ni smoke humain ni
approbation d'intégration. Enregistrer exactement une disposition :
`--test-now <reference-relative>`, `--cited-equivalent <fichier-relatif>`, ou
`--waiver-policy <fichier-json-relatif>`. Une waiver policy est fournie par
l'opérateur ; elle doit nommer son autorité, ses champs obligatoires, et une
approbation de même autorité non expirée. Le script ne crée jamais cette
autorité et une attestation E2E ne prouve ni une recette humaine ni une
approbation d'intégration.

### Handoff de smoke humain (Epic 21)

Après `READINESS=ready` et l'attestation E2E antérieure déclarée dans la spec
de la feature, passée ou avec sa disposition acceptée, préparer un guide JSON
non secret contenant exactement `route`,
`account_or_fixture_reference`, `actions` et `expected_observations`. Puis,
depuis le worktree `feat/{story-key}` :

```bash
./scripts/v2/story-human-smoke-handoff.sh start --guide docs/v2/smoke/story-guide.json
```

La sortie fournit l’URL HTTPS locale attribuée à ce worktree, le guide complété, l'identité de
branche/baseline et la référence E2E. Elle démarre exclusivement
`start-dev.sh --no-tailscale` dans son propre groupe de processus. Ce smoke ne
remplace ni l'E2E isolé, ni une approbation humaine, ni l'autorisation
d'intégrer. À la fin de la recette, arrêter uniquement cette instance :

```bash
./scripts/v2/story-human-smoke-handoff.sh stop
```

`status` réaffiche le handoff seulement si son marqueur de propriété reste
vérifiable. Le contrôleur refuse tout état existant, stale ou non possédé ; il
ne recherche ni n'arrête de processus externes.

### Contrôleur de livraison (Epic 21)

Depuis le worktree `feat/{story-key}`, après une nouvelle inspection
`READINESS=ready` et l'attestation E2E déclarée par la spec :

```bash
./scripts/v2/story-delivery-gates.sh request-human-smoke
```

Le résultat retenu ne contient que des références relatives et des états
sémantiques. Il permet de demander le handoff de smoke séparé ; il ne démarre
aucun service et ne vaut ni review Git ni autorisation d'intégrer.

Le propriétaire exécute alors le handoff de smoke séparé, puis l'arrête après
ses actions externes :

```bash
./scripts/v2/story-human-smoke-handoff.sh start --guide docs/v2/smoke/story-guide.json
# external human smoke actions
./scripts/v2/story-human-smoke-handoff.sh stop
```

Après le smoke externe, arrêté proprement par son propriétaire, l'opérateur
fournit son jeton de confirmation sans le persister :

```bash
./scripts/v2/story-delivery-gates.sh reverify --confirmation OPERATOR_TOKEN
```

Cette re-vérification exige le résultat de demande retenu et un état smoke
`stopped` cohérent. Elle confirme seulement que les preuves sont encore
valides. La décision de review reste humaine : Patrice la formule explicitement
en conversation (`batch` ou `release-now`) ou la consigne directement dans
GitHub avec un unique label `delivery:batch` ou `delivery:release-now` et son
commentaire `HatCast delivery decision: lane=<lane> head_sha=<SHA courant>`.
Chaque thread de review non résolu est bloquant pour ce contrôleur. Une
approbation GitHub formelle ne constitue pas cette gate. L'intégration reste,
depuis un checkout `v2`
propre et à jour, la commande inchangée :

```bash
./scripts/v2/story-branch.sh integrate STORY_KEY
```

## Agents et décisions

- Sofia (`bmad-agent-po`) prépare les tickets, vérifie les dépendances et explique
  ce qui est prêt. L’initiative est `initiative-hatcast`. Les documents historiques
  restent consultables comme sources. Les tickets marqués `unknown` demandent
  une décision avant reprise.
- Amelia (`bmad-agent-dev`) utilise le plan lié à la branche après
  `./scripts/v2/story-branch.sh assert STORY_KEY`. Conserver les champs
  `feature_branch`, `baseline_revision` et `prior_e2e_evidence`. Écrire les
  preuves par critère dans ce plan, puis s’arrêter à `built`. Le commit automatique
  est désactivé. Revue légère par défaut, revue approfondie pour les changements
  transversaux. Les vérifications réelles et les limites sont explicites.
- La revue indépendante (`bmad-code-review`) utilise la référence de départ et
  le code courant. Une demande de clôture locale suit `AGENTS.md`. Une livraison
  GitHub nécessite la décision explicite et la validation du SHA de la PR.
- BMad Loop reste réservé à un essai isolé de compatibilité. Le contrat v6 est
  conservé dans l’historique Git.

## Parallélisme

Plusieurs stories en parallèle = plusieurs worktrees adjacents `feat/*` depuis `v2`. Rebaser uniquement depuis le worktree unité concerné :

```bash
git fetch origin
git rebase origin/v2
```

## Inscription des parcours de release

Avant la clôture, déclarer chaque nouveau scénario Playwright dans
[`scripts/v2/release-journeys.json`](../../scripts/v2/release-journeys.json).
Le titre du test commence par son identifiant stable, suivi d’un espace.
L’entrée indique `spec` (chemin relatif à `apps/web/e2e`) et `sources`
(fichiers applicatifs couverts, relatifs à la racine). Exemple réel avec
`E1-MEM-022` pour l’activité d’un spectacle. Si le test dépend d’un nouveau
projet Playwright, l’ajouter à `apps/web/playwright.config.ts`.

- Pour un scénario compatible avec la préproduction, utiliser un identifiant
  libre `E1-MEM-NNN`, `E1-ORG-NNN` ou `E1-ADV-NNN` selon le projet.
  Ajouter `event` uniquement si un événement PostHog de production mesure
  ce parcours. Les tests concernés par le code sont retenus dès l’intégration.
- Pour un scénario qui exige la pile locale, utiliser `HC-<identifiant>`.
  Un changement qui le touche déclenche la suite complète.
- Vérifier avec `python3 scripts/v2/story-checks.py`. Le contrôleur compare
  les scénarios découverts à ceux de l’ancêtre commun avec `v2`. Il vérifie
  les identifiants, les fichiers et la disponibilité en préproduction avant
  de passer la story à `done`. Les contrôles A0 continuent de s’appliquer
  aux modifications de tests et de configuration Playwright.

## Vérifications avant clôture

Dans le worktree de la story, passer le ticket à `done` avec
`python3 scripts/v2/story-status-sync.py --set-status CLE=done`.
Après validation de la recette et de la revue, le contrôleur lance `python3 scripts/v2/story-checks.py` avant d'écrire le statut.
Cette commande peut aussi être lancée seule. Elle compare la branche à son
ancêtre commun avec `v2`, y compris les changements locaux et fichiers non suivis.

- Interface ou configuration de build : compilation Angular de production.
- Migration SQL ou test PostgreSQL : cinq suites PostgreSQL Avent de la CI.
  Docker doit être disponible. La base PostgreSQL 16 temporaire utilise
  un port local dynamique et est supprimée après le test.
- Tests Playwright, configuration ou référence A0 : inventaire T1 et E1.
  Examiner les ajouts signalés. Si un test approuvé disparaît, faire valider
  le remplacement avant de modifier la référence A0 et de relancer.

Un échec conserve le statut précédent. Ces contrôles complètent les tests
de la story et la recette de release.

## Exceptions

- Stories **docs-only** ou **ops** sans code : même convention (isolation + review).
- Hotfix urgent sur `v2` : hors cycle BMad ; documenter dans le Change Log de la story si applicable.
- Un échec de bootstrap laisse le worktree unité inspectable. Le démarrage autorise automatiquement le téléchargement du runtime épinglé ; le bootstrap installe les workflows BMad standards uniquement dans l’unité, puis copie la seule instruction de skill HatCast versionnée dans le runtime ignoré. Aucun secret n’est copié. `integrate` ne nettoie qu’après publication et vérification distantes réussies; en cas d’échec, l’unité et la branche locale restent disponibles.
