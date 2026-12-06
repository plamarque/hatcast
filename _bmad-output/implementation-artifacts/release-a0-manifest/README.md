# Proposition de manifeste de release V2

Le schéma v1 suit [JSON Schema 2020-12](https://json-schema.org/draft/2020-12). Le fichier porte une version de structure, `schemaVersion`, et une révision d’enregistrement, `recordRevision`. Une proposition de rangement sur la branche dédiée est `manifests/<releaseId>.json`. Le nom de la branche et ses permissions restent à valider.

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

The current collectors publish a partial input record. A matching
observed digest requires a complete `hatcast-ci-inputs/v1` record. Until
the collectors emit it, the preflight reports the CI input proof as
unresolved. E1 also requires a fresh read of the reserved reminder marker and proof
of the full live season baseline. The latter remains unresolved. Staging occupancy
can be reported as matching independently. Waivers and human decisions
are reported as recorded only. The command checks the manifest fields consumed
by T1, E1 and staging continuity. Full manifest schema validation, decision authority
and human recipe evidence are separate from this automated check, and the report grants no release
authorization.

## Assertion selection awaiting approval

The [draft selection](assertion-selection.draft.json) proposes all
configured tests for the complete T1/E1 scope. It was generated with
Playwright `--list` for the T1 default suite, local multiseason suite, and
the four E1 staging projects including their setup dependencies. The set
of Playwright project/ID pairs matched run `47641530049`, attempt 1.
For the Node suite the nine top-level TAP entries have unique ordinals
within this exact checkout and ordered invocation. The collector tracks
non-passing nested outcomes separately. Recompute the draft if the suite
or candidate changes.

The draft preserves seven T1 and two E1 cases skipped in the comparison
run. Before approval, decide whether the isolated reminder case in three
T1 projects and the four migration cases should be obtained in separate
runs or formally excluded from this check. For E1-MEM-031 and E1-MEM-032,
decide whether the staging poll cases need dedicated data or their
coverage will be established elsewhere. Every retained requirement needs
an explicit, attributable result. The draft does not change CI filters
or grant a waiver.
