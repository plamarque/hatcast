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
