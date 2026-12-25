---
id: SPEC-hatcast-nx-pilot
companions: [measurement.md]
sources: []
---

# Pilote Nx local sur HatCast

## Pourquoi

Éviter de rejouer les mêmes tests en passant d’un worktree à l’autre. Le pilote doit établir le temps gagné par les développeurs de HatCast sans masquer de régression.

## Capacités

- **CAP-1 — Réutilisation entre worktrees**
  - **intent** — Retrouver le résultat d’une suite déjà exécutée avec les mêmes entrées.
  - **success** — Le second worktree indique une lecture du cache sans exécution des tests. Le verdict, les nombres de tests réussis, échoués et ignorés et le rapport correspondent à une exécution sans cache.
- **CAP-2 — Nouvelle exécution après modification**
  - **intent** — Obtenir un résultat à jour dès qu’une entrée pertinente change.
  - **success** — Chaque modification isolée d’une source, d’un test, d’une configuration ou d’une dépendance relance la suite concernée. Le verdict concorde avec celui obtenu sans cache. Un test volontairement mis en échec après un succès en cache échoue effectivement.
- **CAP-3 — Mesure du gain**
  - **intent** — Évaluer le temps gagné sur les usages réels et le coût d’entretien.
  - **success** — Le bilan présente les médianes par suite et par scénario, la fréquence réelle des lancements, le gain hebdomadaire net et les règles à maintenir.

## Contraintes

- Essai gratuit et réversible sur deux worktrees du même Mac. Les commandes actuelles restent utilisables.
- Périmètre limité aux deux suites Angular et Node du [protocole](measurement.md).

## Hors périmètre

- Nx Cloud, cache distant, modifications de GitHub Actions, API Kotlin, tests de bout en bout et builds de release.

## Critère de réussite

Poursuivre uniquement si les trois capacités sont vérifiées, si aucun résultat périmé n’est réutilisé et si le gain net atteint **60 minutes par semaine représentative**. En l’absence de données suffisantes, le bilan reste indéterminé.
