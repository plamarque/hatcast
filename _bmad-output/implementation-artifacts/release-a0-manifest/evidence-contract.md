# A0 — Empreinte CI et continuité du staging

Le [schéma v1](release-manifest.v1.schema.json) a été validé par Patrice. Ce document précise le calcul de `inputsDigest` et le contenu référencé par `continuityEvidenceUrl`. Les fichiers JSON fictifs restent des exemples de structure.

## Empreinte CI

Calculer une empreinte par contrôle et par tentative à partir d’un relevé des entrées effectivement utilisées. La forme stockée dans le manifeste est `sha256:<64 caractères hexadécimaux minuscules>`. Calculer SHA-256 sur les octets UTF-8 du relevé JSON canonique suivant [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785), sans BOM ni saut de ligne final. Le profil de calcul `hatcast-ci-inputs/v1` fait partie du relevé.

| Clé du relevé | Valeur |
| --- | --- |
| `profile`, `candidateSha`, `checkId` | `hatcast-ci-inputs/v1`, SHA Git complet du checkout testé, identifiant du contrôle. |
| `contract` | Identifiant et SHA du contrat, workflow appelant et appelé, chemins et SHA résolus, entrées de dispatch pertinentes, environnement, projets et IDs d’assertions prévus, paramètres d’exécution qui affectent la couverture, dont workers, retries et filtres. |
| `dependencies` | SHA-256 des fichiers d’entrées versionnés déterminants, calculés sur leurs octets bruts au checkout. Pour T1, inclure le lockfile npm, les fichiers de configuration npm, les fichiers Gradle utilisés et les configurations Playwright. Inclure les digests des images externes réellement utilisées, dont PostgreSQL si le contrôle le lance. |
| `toolchain` | OS et architecture, image du runner et version, versions réellement utilisées de Node, npm, JDK, Gradle, Playwright et révision Chromium selon le contrôle. Actions externes identifiées par leur SHA exécuté, y compris derrière les tags et workflows réutilisables. |
| `context` | Options publiques explicitement autorisées et identifiants de versions des configurations externes et des fixtures utiles. Pour E1, associer l’identité de l’environnement ciblé et celle du jeu de données et de son état de référence avant les tests. Les identifiants d’accès seuls ne décrivent pas cet état. |

Les listes qui représentent des ensembles sont triées avant canonicalisation. Trier la sélection par suite puis projet, et ses IDs d’assertions par ordre lexical. Trier les fichiers par chemin relatif et les actions et images par identifiant. Rejeter les identifiants dupliqués dans une même collection. Les listes où l’ordre affecte l’exécution conservent cet ordre. Les dates, le numéro de tentative, les résultats et la durée restent dans les métadonnées de preuve, hors empreinte. La sélection réellement exécutée est vérifiée séparément, avec les skips et l’historique des tentatives.

### Production et comparaison du relevé

1. **Attendu.** Le contrôleur construit le relevé attendu à partir du candidat, du contrat et des versions d’entrées approuvées pour ce contrôle. Il remplit `verification.checks[].inputsDigest` pour ce calage.
2. **Observé.** Le workflow collecte les entrées résolues dans le job qui exécute le contrôle. Il publie le relevé filtré et son empreinte en artefact Actions sur chaque tentative exploitable, y compris en cas de succès. Le lien du run et son numéro de tentative rattachent l’artefact à `evidence.attempts[].inputsDigest`. Le préflight recalcule l’empreinte sur le relevé téléchargé, compare attendu et observé et identifie les champs divergents.
3. **Réemploi.** Recontrôler les entrées externes dont la validité dépend de l’état courant. Une donnée pertinente inconnue, un artefact inaccessible ou une différence non couverte par le contrat bloque le réemploi. Toute révision de l’attendu est explicite et exige une preuve compatible. Une relance à entrées inchangées peut avoir le même digest. Les deux résultats restent attachés à leurs tentatives.

Les secrets sont exclus du relevé, valeurs et empreintes comprises. Pour une configuration sensible pertinente, utiliser un identifiant de version opaque fourni par sa source ou un identifiant de configuration versionnée dont la correspondance est vérifiable. Par exemple, pour une fixture, une référence de jeu de données et sa génération de préparation permettent de constater un reset. Les secrets GitHub actuels ne fournissent pas, via leur valeur injectée, cette preuve de version. Une simple présence de variable est insuffisante lorsqu’une rotation ou un changement d’environnement peut modifier le résultat.

Le [T1 actuel](../../../.github/workflows/e2e-smoke.yml) installe sa chaîne via Actions, npm et Playwright. [E1 staging](../../../.github/workflows/e1-preprod-gate.yml) ajoute un environnement, des paramètres et des fixtures externes. Leurs sorties actuelles sont à compléter pour produire le relevé exploitable à chaque tentative. Un tag d’action résolu aujourd’hui ne reconstitue pas la version utilisée par un ancien run. [Références Actions et SHA immuables](https://docs.github.com/en/actions/how-tos/write-workflows/choose-what-workflows-do/find-and-customize-actions)

## Continuité du staging

**Preuve principale proposée** — Le compteur `generation` et l’UID du service Cloud Run v2, avec le trafic effectivement servi. Cloud Run incrémente ce compteur quand l’état souhaité change. Une bascule A → B → A fait donc changer le compteur même si la révision A sert à nouveau au moment de la promotion. Un service supprimé puis recréé change d’UID. [Cloud Run v2 — Service](https://docs.cloud.google.com/run/docs/reference/rpc/google.cloud.run.v2#service)

### Observations et vérification

1. **Après déploiement.** Une fois le service réconcilié et prêt, lire le service et la révision avec l’API Cloud Run. Pour l’URL staging courante, exiger 100 % du trafic sur une seule révision. Associer le SHA du checkout au digest issu de la publication d’image, puis vérifier que la révision servie est liée à ce digest. Contrôler que l’URL testée correspond à ce service. Une URL avec tag de révision ou route intermédiaire demande une preuve d’attribution spécifique avant réemploi.
2. **Autour des vérifications.** Faire la même observation immédiatement avant et après chaque campagne staging, automatisée ou humaine. Publier les observations horodatées dans un artefact lié à la tentative ou à la recette. Chaque relevé contient le nom complet et l’UID du service, `generation`, `observedGeneration`, l’état de réconciliation et de disponibilité, le trafic effectif, l’UID de la révision, le digest et l’attribution au candidat. Conserver les compteurs Cloud Run en chaînes décimales. Toutes les lectures doivent être prêtes, avec `reconciling=false`, `observedGeneration=generation` et le même couple UID–génération, le même trafic et le même digest. Le simple dernier déploiement connu et le contenu de `version.txt` sont des éléments de recoupement.
3. **Au préflight.** Relire directement Cloud Run, juste avant le point de promotion, et comparer avec les observations qui encadrent les preuves requises. Une modification de génération, même sans changement de révision visible à la fin, invalide conservativement les preuves staging de cette génération. Une réconciliation en cours, un trafic partagé, une lecture impossible ou une attribution ambiguë bloquent le verdict. La vérification est valable jusqu’à la dernière lecture. L’exclusion d’une mutation entre cette lecture et l’acte de promotion relève de Q-5. Les lectures A0 ne fournissent aucun verrou.
4. **Diagnostic.** En cas de divergence, chercher les mutations du service dans les journaux Admin Activity, par ressource et fenêtre temporelle, notamment `UpdateService`, `ReplaceService`, `CreateService` et `DeleteService`. L’absence d’entrée au moment de la lecture ne suffit pas à valider une preuve. [Journaux d’audit Cloud Run](https://docs.cloud.google.com/run/docs/audit-logging)

Dans le manifeste v1, encoder `generationId` sous la forme `cloud-run:<serviceUid>:<generation>`. Les observations autour d’E1 sont référencées par `beforeObservationId` et `afterObservationId`. `continuityEvidenceUrl` pointe vers le relevé associé à la tentative. Pour la recette, `stagingObservationId` désigne l’observation finale, dont `deployment.evidenceUrl` donne accès aux deux relevés qui encadrent la recette et à son identifiant. Le préflight consulte ces références et enregistre sa lecture fraîche à part. La preuve porte sur l’identité et le trafic Cloud Run. Un reset Neon, une modification de fixture ou une rotation externe relèvent des contrôles d’entrées et ne sont pas prouvés par la génération du service.

## Cas de vérification avant activation

| Cas | Verdict attendu |
| --- | --- |
| Relevé équivalent avec ordre de clés différent ou espaces différents | Même digest après canonicalisation. |
| Workflow résolu, Chromium ou génération de fixture différente | Digest différent. Identifier l’entrée avant réemploi. |
| Même digest, mais une assertion attendue a été sautée | Couverture manquante. Appliquer le contrat de vérification. |
| Même révision visible, mais passage temporaire par une autre révision | Génération différente. Preuve staging invalidée. |
| Service recréé sous le même nom ou trafic partagé | Preuve staging invalidée ou ambiguë. |
| Service stable, fixture réinitialisée | Continuité Cloud Run intacte. Preuve du parcours à réévaluer sur les entrées. |
| Preuve de run absente ou lecture Cloud Run impossible | Préflight bloqué en observation. |

Avant activation, vérifier en staging autorisé les lectures Cloud Run, la chaîne SHA → digest → révision de [l’actuel workflow de déploiement](../../../.github/workflows/deploy-v2-cloud-run.yml), l’attribution de l’URL et la lisibilité des artefacts Actions. Les workflows de test et de déploiement ont actuellement des groupes de concurrence distincts.

## Actions collection for staging

The staging deployment job records the checkout SHA and the manifest digest
reported by Docker for the SHA-tag push in `image.json`. The deployment job
reads that digest from Artifact Registry and hashes the returned manifest
bytes. For an image index it requires exactly one Linux amd64 image
manifest. `image.digest` is the published digest, while
`image.runtimeDigest` is the digest expected on Cloud Run. The artifact
keeps the digest-addressed registry manifest bytes in
`image.registryManifestBase64` so the preflight can verify that
relationship independently. The mutable `latest` push is outside the
measurement. The same artifact contains
`cloud-run-deployed.json`, sampled after the traffic update. E1 publishes
`cloud-run-before.json` and `cloud-run-after.json` with its existing
attempt artifact. E1 carries the originating deployment attempt, artifact
name and observation ID even when only E1 is retried. The last observation
compares all three readings using a
fingerprint of the candidate, service UID and generations, effective
traffic, revision UID and resolved digest, and direct service origin.

The deploy job uses its existing Google credentials for its observation.
For E1, configure the staging variable `GCP_A0_READER_SERVICE_ACCOUNT`
with a dedicated federated identity that can read the staging service and
revision (`run.services.get` and `run.revisions.get`). The existing
workload identity provider must allow that identity to be impersonated
from E1. Missing credentials produce an unverified observation. Manual
E1 runs can observe staging but have no deployment baseline or published
digest supplied by the caller.

Only an HTTPS origin reported by the Cloud Run service, under
`run.app` and outside a tagged route, is attributed by this implementation.
The service is read again after resolving the revision. The filtered
artifacts exclude Cloud Run response bodies, credentials and configured
test URLs. Collection steps are best effort and keep the existing gate
semantics. A matching fingerprint concerns staging occupancy only.
Fixture identity, test coverage, live Actions artifact access, and a fresh
observation for promotion remain separate checks. Cancellation or an
interrupted artifact upload can leave an attempt without complete evidence.

## Observing executed actions and E1 fixture generation

The preflight reads the GitHub Actions job log only after attributing the
job and artifact to the declared SHA, workflow, run and attempt. It
joins the SHA from the runner's setup download record with the action
reference that started in the same log. A prepared but skipped action
supplies no execution proof. Missing logs, conflicting SHAs or missing
expected actions produce an unresolved diagnosis. The report retains the
job ID and filtered reference-to-SHA map. Raw logs are not copied into
release evidence. The collector's in-job `external-action-commit-shas`
entry remains provisional because the log is queried after completion.

E1 reads the reserved reminder row just before and after Playwright in a
PostgreSQL read-only transaction. Each attempt artifact keeps an opaque
marker derived from the season/event identifiers, PostgreSQL tuple
version and exact opening stamp. The existing fixture bootstrap rewrites
the row; the observer adds no database writes. The preflight compares
those records to a third read when `A0_E1_DATABASE_URL`,
`HATCAST_E2E_STAGING_TARGET=staging` and `HATCAST_E2E_SEASON_SLUG` are
configured. Use the same troupe/fixture slugs if they override the E1
defaults, and supply staging read-only credentials in the connection
URL. The URL, credentials and unhashed values are absent from the report.

This is the reserved reminder bootstrap marker. An identical restored or
cloned row, edits to recipient state/permissions, or mutations to other
Malice events can escape it. A matched marker does not establish the
full live season baseline or its branch identity, which remains an
explicit verification gap. Missing observations or a changed marker
invalidate reuse conservatively. Cloud Run occupancy stays independent.

In replay mode, `job-<jobId>.log` supplies local job logs,
`fixture-before.json` and `fixture-after.json` belong to the E1 artifact,
and `fixture-fresh.json` supplies the simulated third fixture read.
