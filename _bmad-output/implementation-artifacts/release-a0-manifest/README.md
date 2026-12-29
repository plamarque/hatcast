# Proposition de manifeste de release V2

Le schéma v1 suit [JSON Schema 2020-12](https://json-schema.org/draft/2020-12). Le fichier porte une version de structure, `schemaVersion`, et une révision d’enregistrement, `recordRevision`. Le contrôleur utilise sur la branche locale `release-evidence` le chemin `manifests/<releaseId>.json`. Le partage distant et ses permissions restent à décider.

**Mandat de production du 29 décembre 2026.** Conserver la décision initiale, son périmètre et les observations réelles. Un scénario Playwright échoué puis réussi à la première relance peut être confirmé par une nouvelle exécution complète, sans relance, dans un nouveau processus. Le rapport filtré `playwright.recheck` doit correspondre au SHA, aux projets et aux identifiants des scénarios. A0 vérifie l’étape GitHub et conserve les tentatives originales. Toute preuve absente, relance supplémentaire, erreur globale ou couverture incomplète reste bloquante. Les décisions humaines et les réserves restent distinctes des preuves automatiques.

| Fichier | Ce qu’il illustre |
| --- | --- |
| [Schéma v1](release-manifest.v1.schema.json) | Structure, champs obligatoires, états et formats. |
| [Candidat préparé](candidate-prepared.v1.example.json) | Autorisation de release et candidat figé. Les contrôles sont déclarés et les collections de preuves sont vides. |
| [Candidat avec preuves](candidate-with-evidence.v1.example.json) | Même candidat, échec CI initial et relance, attribution du staging, recette acceptée. La décision de production reste à venir. |

Les URL en `.invalid`, les SHA, les services et les contrôles sont fictifs. La sélection automatisée est miniature. Les nouveaux enregistrements renseignent les preuves au fil du cycle. Une image de production encore attendue est représentée par `null`.

## Règles du manifeste

Patrice a validé le schéma v1. Le [contrat des preuves A0](evidence-contract.md) décrit le calcul de l’empreinte CI et les observations qui établissent la continuité du staging.

- **Identités et révisions.** `releaseId` identifie une fiche. Un changement du SHA candidat après gel exige une nouvelle identité de fiche. Les exemples utilisent la version et le numéro du RC dans l’identifiant, par exemple `hatcast-9.99.0-rc.1`. Le contrôleur publie par avance Git non forcée et vérifie la révision précédente de la fiche. Une décision référence la révision sur laquelle elle a été prise.
- **Preuves.** Le manifeste référence les runs et conserve les observations utiles. Le contrôleur compare effectivement le SHA, la sélection, la tentative et les entrées avec les sources Actions. Le calcul de l’empreinte est précisé dans le contrat des preuves. L’inventaire des sources effectives reste à vérifier. Un résultat `pass` décrit les assertions exécutées lors de cette tentative. Les skips et l’historique restent visibles. Une dérogation est une décision explicite et le préflight en déduit la disposition `waived`.
- **Staging.** Le préflight résout les références aux observations, vérifie le lien entre le digest, la révision et le candidat réellement servi, puis contrôle la continuité d’occupation. Le champ `generationId` et son lien identifient la preuve à vérifier. La proposition s’appuie sur l’API Cloud Run v2 et son compteur de génération.
- **Verdict.** Le schéma valide la structure. Le préflight vérifie les références internes, l’identité et les décisions auprès des sources, la couverture et l’ordre des événements. Dans l’exemple avec preuves, l’acceptation staging est enregistrée et le go prod est absent. Une autorisation explicite reste nécessaire pour promouvoir.
- **Mesure.** Les intervalles distinguent exécution et attente. Le temps écoulé se calcule entre les jalons et tient compte du chevauchement des étapes.

[L’inventaire des preuves existantes](evidence-inventory.md) documente les runs T1 et staging examinés et les sorties qui restent à ajouter.

## Read-only A0 preflight

### Observation automatique d'un candidat RC

Sur le parcours complet, après publication, le script demande l’opération `a0-finalize` pour le SHA du RC. Elle attend la fin du déploiement et exécute la migration. Le script utilise le numéro exact renvoyé par GitHub pour lancer `a0-review`, qui attend la fin de ce premier workflow avant de lire son journal. L’observation publie `a0-automatic-<run>-attempt-<n>` et un résumé Actions. Les deux exécutions sont indépendantes du déploiement. Une référence manquante ou ambiguë impose un diagnostic avant reprise.

Le contrôle compare les tests à la fois au [socle approuvé du RC2 2.12.1](../../../scripts/v2/a0-approved-coverage.json) et à une découverte indépendante des tests présents dans le candidat. Une modification du socle, un test découvert mais absent, une relance, une fixture modifiée ou une source indisponible bloque le rapport. Les exceptions entre environnements restent celles explicitement déclarées dans `a0-selection.mjs`. La campagne de migration est exécutée une fois par candidat RC tant que sa nécessité ne peut être déterminée automatiquement à partir de la production effectivement servie.

Patrice a approuvé le remplacement de la référence du test 23.19 après la refonte 23.24. Le test vérifie la création et la modification d’un événement avec choix et la persistance de la capacité. Les scénarios ajoutés, dont les sondages 23.25 et 23.27, sont exigés par la découverte du candidat.

### Reprendre uniquement l’observation

Depuis un checkout propre du vérificateur corrigé, avec les dépendances installées, GitHub CLI authentifié et les accès de lecture Cloud Run et Neon décrits ci-dessous, lancer la commande suivante. Les deux numéros désignent le déploiement et la migration d’origine.

```bash
node scripts/v2/a0-observe-automatic.mjs --replay v2.12.2-rc.9 51816686949 51816687354
```

Le script compare le tag local et distant, vérifie les deux exécutions et relit les preuves de leur première tentative. Il extrait le candidat dans un répertoire temporaire et utilise son contrat de couverture et ses dépendances npm en cache pour lister les tests. La commande produit un rapport JSON sur la sortie standard avec le SHA du vérificateur et celui du candidat. Conserver ce rapport avec l’original. Chaque reprise relit le staging et la saison. Une preuve absente, une relance de test ou une divergence entraîne un code de sortie non nul.

Pour les anciens workflows combinés, utiliser le numéro du workflow contenant la migration. Seul un échec isolé du job d’observation permet de réexaminer une migration réussie. Le RC9 reste bloqué sur la relance du test agenda mobile. La reprise locale utilise exclusivement les lectures GitHub, Cloud Run et Neon.

Après la fin du workflow, `node scripts/v2/a0-review-automatic.mjs plamarque/hatcast RC SHA RUN_OBSERVATION TENTATIVE` relit l’artefact exact et vérifie les identités GitHub de l’observation et du déploiement. Utiliser le tag local du RC, son SHA complet et les identifiants de l’observation. Cette lecture ne renseigne aucune décision humaine.

Si la lecture directe du journal d’un job échoue, A0 utilise le journal du même job via `gh run view --job --log`. Les contrôles des versions réellement exécutées restent identiques. Une absence de preuve empêche de conclure à un succès. Le rapport conserve son verdict et le workflow émet un avertissement pour une observation incertaine. Un échec confirmé ou une attribution erronée reste une erreur. La décision humaine reste distincte. Le [parcours ciblé](../../../docs/v2/technical/DEPLOYMENT_WORKFLOW.md#périmètre-des-tests) utilise sa propre vérification de la révision et du parcours ciblé.

Le rapport reste provisoire jusqu’à la fin du workflow d’observation. Le workflow de migration doit déjà être terminé avec succès. Après sa fin, vérifier également la conclusion du workflow et, avant promotion, relire l'identité du RC et le staging courant. Le rapport automatisé ne constitue ni une fiche complète de release ni une recette humaine, une dérogation ou une autorisation de production. L'opérateur de release enregistre les observations humaines et les décisions réelles suivant la procédure ci-dessous. A0 reste en observation : ce mécanisme ne modifie pas les gates de promotion existantes.

```sh
A0_STAGING_URL=https://YOUR-STAGING-SERVICE.run.app \\
  node scripts/v2/a0-preflight.mjs --manifest PATH --repo OWNER/REPO
```

The live command uses GitHub CLI read access for the exact run attempts and
their artifacts. Temporary downloads are removed after the report is
printed. The fresh Cloud Run read uses `A0_CLOUD_RUN_TOKEN` if supplied or
the current gcloud identity. It takes the staging origin from
`A0_STAGING_URL` and the service identity from the manifest. The program
prints a JSON diagnostic and exits successfully for an evaluated report,
including an adverse verdict. It is independent of CI and promotion.

Use `--evidence-dir DIR` to replay without network access. The directory
contains `run-<runId>-attempt-<n>.json` with `{ "run": ..., "jobs": [...], "latestAttempt": 1 }`
from the Actions attempt and jobs endpoints, one subdirectory per exact
artifact name with its original files and an `artifact-url.json` string
for the artifact's GitHub URL, and `fresh.json` with a simulated
preflight Cloud Run reading. A replay is identified as such in the output.

For assertion attribution, selections use the keys of `details.json`
results as suites. Playwright selections use the recorded project and
Playwright spec ID. Node TAP selections use `nodeSpecs`, project `node`
and a string TAP ordinal from the approved run selection. Unmapped IDs
are reported as missing. Native IDs and ordinals are meaningful only
against the exact checkout and verification contract. For E1, the continuity
URL and the before/after observation links refer to the E1 attempt artifact
at `https://github.com/OWNER/REPO/actions/runs/RUN_ID/artifacts/ARTIFACT_ID`.
The original staging deployment artifact is resolved independently from
the observation's deployment attempt.

## Reprise du 22 décembre 2026

A0 reste en observation. Installer les dépendances racine avec `npm ci`. Les fichiers de travail et les rapports réels restent hors du dépôt. La branche locale de preuves est réservée aux fiches revues. Le contrôleur ne publie rien sur GitHub.

1. Préparer les profils de référence avec la commande ci-dessous. Le résultat est une proposition à confronter à la liste Playwright du candidat, aux contrôles Node et aux versions des outils. Vérifier les exclusions, les relances et le périmètre avant validation indépendante. Une empreinte issue du seul rapport ne vaut pas accord.
2. Préparer `context.json` avec les objets `productionBaseline` et `candidate` du modèle, `humanScenarioIds`, `candidateReadyAt`, la décision explicite `releaseDecision` au format de `decisions[0]` et le booléen `migration`. En cas de migration fournir aussi `migrationCheck` avec id `migration` et exigence `blocking`. La preuve du workflow de migration reste à vérifier séparément et le diagnostic signale ce besoin.
3. Vérifier le tag RC local, générer la fiche, puis rattacher chaque tentative dans l'ordre. Relire le diagnostic avant de conserver chaque révision. L'import documente un résultat manquant ou incomplet. Si l'empreinte observée est impossible à établir, le champ obligatoire conserve la référence attendue avec une mention explicite dans `detail` et un résultat défavorable.
4. Ajouter les observations autour de la recette, les scénarios, les décisions et les durées dans des révisions successives. Incrémenter `recordRevision` et actualiser `updatedAt`. Le diagnostic distingue la concordance des résultats automatisés, la recette enregistrée et les accords déclarés. Vérifier les sources et l'autorité de chaque décision humainement. Une dérogation enregistrée conserve le verdict initial.
5. Pour enregistrer localement une fiche vérifiée, passer à `a0-manifest.mjs` le fichier puis le SHA de la branche lu avant édition, ou `new` à sa création. En cas de conflit, relire la fiche, réconcilier les décisions et préparer la révision suivante. La commande sans second argument contrôle seulement la structure et les références locales.

```sh
node scripts/v2/a0-preflight.mjs --repo plamarque/hatcast --propose-profiles RUN --attempt 1 > /tmp/proposition.json
node scripts/v2/a0-preflight.mjs --prepare /tmp/context.json --profiles /tmp/profils-valides.json > /tmp/fiche.json
node scripts/v2/a0-preflight.mjs --repo plamarque/hatcast --manifest /tmp/fiche.json --attach-run RUN --attempt 1 > /tmp/revision.json
node scripts/v2/a0-preflight.mjs --repo plamarque/hatcast --manifest /tmp/revision.json
node scripts/v2/a0-manifest.mjs /tmp/revision.json
```

La lecture fraîche requiert `A0_STAGING_URL`, l'identité Cloud Run, `A0_E1_DATABASE_URL`, `HATCAST_E2E_STAGING_TARGET=staging` et les mêmes slugs de saison, troupe et rappel que le job. Seule l'empreinte opaque des versions de lignes est exportée. La saison, les tables publiques liées par season_id ou event_id UUID et le rappel réservé sont contrôlés. Les changements pendant les tests sont admis pour la saison. Après la fin des tests, une empreinte différente ou absente exige réexamen. Une réorganisation physique des lignes peut aussi déclencher cette alerte. Les tables externes à ce périmètre et les clones physiques identiques restent hors preuve.

### Répartition des dix cas du 21 décembre

Patrice a validé le 22 décembre les deux sondages et la sélection manuelle sur les serveurs locaux T1, les trois variantes de rappel en isolation et les quatre cas de migration lors des migrations. Les exceptions sont liées aux identifiants exacts dans `scripts/v2/a0-selection.mjs`. Tout nouveau skip reste signalé. Les rappels utilisent le simulateur E2E, les transports désactivés et un seul worker pour la fixture commune. L'étape additionnelle s'exécute uniquement sur staging-v2. La liste du 6 décembre reste un instantané historique.

### Contrôles externes observés le 22 décembre

Le dépôt conserve les artefacts 90 jours par défaut. Les rapports HTML d'échec T1 et E1 demandent respectivement 7 et 14 jours. Les artefacts A0 suivent la valeur par défaut. Aucun ruleset renvoyé, branche staging-v2 sans protection classique, environnement production limité aux tags v* par une règle de branche. Le script de promotion, la publication directe de tags et les déclenchements manuels des workflows ne consultent pas A0. Les tags RC servent à l'audit. Vérifier les permissions avant toute activation.

## Dérogation et campagne de migration distincte

Le diagnostic conserve le résultat original de chaque scénario humain. Une dérogation est reconnue lorsque sa portée désigne le scénario et son observation, le candidat correspond, et la décision intervient entre l'observation et l'acceptation du staging. La recette affiche alors `waived` et les détails de la décision. Une observation absente, une autre révision ou une dérogation hors périmètre reste bloquée. L'auteur et la source de la décision restent à vérifier par l'opérateur.

Pour une campagne de migration séparée, `--migration-proof DIR` lit `metadata.json`, `results.json`, `before.json`, `after.json`, `structural.txt` et `campaign.mjs`. Le dossier est conservé par l'opérateur. Les empreintes de ces fichiers, la portée, le candidat, les observations Cloud Run et la correspondance des scénarios sont contrôlés. Le statut `recorded` indique une campagne attribuée par l'opérateur et non un résultat GitHub Actions authentifié. La correspondance des scénarios et les dates déclarées doivent être revues sur leurs sources. Une modification de fichier, une couverture absente, un candidat ou un staging différent bloque cette observation.

La structure `metadata.json` contient `version: 1`, `checkId`, `candidateSha`, `inputsDigest`, `fixtureIds`, `operator`, `review`, `source`, `windowStart`, `windowEnd`, `digests` et `mapping`. Les empreintes `sha256:` concernent les octets exacts des cinq fichiers. Chaque entrée du mapping relie `suite`, `project`, `assertionId` et `caseId`, sans doublon. Les bornes de la fenêtre sont attribuées par l'opérateur à partir des traces de la campagne et encadrées par les observations Cloud Run. La sortie structurelle possède sa propre provenance et doit être examinée séparément.

Le résultat global `recorded` et la disposition `operator-review-required` indiquent qu'une preuve séparée reste à authentifier et à accepter. Le diagnostic reste en observation, et l'utilisation de cette option n'octroie aucune autorisation de promotion.

## Migration vérifiée par GitHub Actions

Lancer `Deploy V2 (Cloud Run)` sur `staging-v2` avec l’opération `a0-migration` et l’empreinte de l’image du candidat déjà déployé. Ce workflow appelle `Migration staging gate (Malice)` sur la même référence. Il publie `a0-migration-<run>-attempt-<n>` avec les contrôles structurels, résultats Playwright filtrés et observations Cloud Run qui encadrent la campagne. Les données brutes Playwright, les adresses et les secrets restent sur le runner. Les étapes de collecte restent en observation et ne modifient pas la politique de promotion.

Dans une fiche candidate provisoire avec un contrôle `migration`, utiliser `--propose-migration-run RUN --attempt N` pour examiner les entrées réellement observées, les contrôles et l'empreinte proposée. Comparer les tests sélectionnés aux tests du candidat et vérifier les versions, la fixture, les éventuelles relances et le contrat de contrôle. Renseigner l'empreinte approuvée dans la fiche initiale avant son enregistrement, puis utiliser `--attach-run RUN --attempt N` pour conserver la tentative. Le préflight relit les métadonnées et artefacts GitHub exacts, les versions d'actions, les fichiers du candidat, la couverture et les observations encadrant la campagne. Une nouvelle tentative ou une preuve incomplète reste à examiner. La continuité de la saison s'appuie sur le contrôle E1 courant, lui aussi requis.

Le dépôt conserve le dossier de migration séparé pour le RC2 2.12.1. Les changements apportés à ce workflow n'existaient pas dans ce candidat. Ils ne peuvent donc pas transformer rétroactivement cette campagne en résultat Actions. Valider le nouveau mécanisme sur un candidat qui contient ces changements lors d'un prochain passage staging autorisé.
