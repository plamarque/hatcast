---
feature_branch: feat/21-7-pilote-nx-local
baseline_commit:
---

# Story 21.7 — Évaluer le cache local Nx entre deux worktrees

Status: validée le 25 décembre 2026

## Story

En tant que développeur HatCast, je veux réutiliser les résultats de tests encore valides quand je change de worktree, afin de réduire mon temps d’attente sans masquer une régression.

## Acceptance Criteria

1. **Deux tâches indépendantes.** Étant donné deux worktrees sur le même Mac, quand je lance l’une des deux suites avec Nx 24, alors elle utilise sa commande existante et produit son propre rapport. Les commandes directes restent utilisables. Les deux worktrees résolvent le même cache local avant les mesures. [NX-CAP-1, NX-NFR-1, AD-1]
2. **Réutilisation vérifiable.** Étant donné une suite réussie dans le premier worktree, quand je lance la même suite à entrées identiques dans le second, alors Nx signale une lecture du cache et restaure le rapport à son chemin relatif. Une trace indépendante du cache confirme que la commande de test n’a pas démarré. Le verdict et les nombres de tests réussis, échoués et ignorés correspondent à l’exécution directe. [NX-CAP-1, AD-3]
3. **Nouvelle exécution.** Étant donné un succès en cache, quand je modifie séparément une source, un test, une configuration ou une dépendance pertinente, alors la suite concernée repart et son verdict correspond à l’exécution directe. Les entrées couvrent aussi les versions des outils et les trois workflows lus par la suite Node. Une modification temporaire de l’un de ces fichiers relance la suite Node. Un test volontairement mis en échec échoue effectivement. Chaque modification est restaurée après vérification. En cas de doute, la suite repart. [NX-CAP-2, AD-2, AD-3]
4. **Mesure comparable.** Étant donné le même commit, les mêmes outils et dépendances, quand je mesure chaque suite trois fois par scénario, alors le bilan donne les durées et médianes sans Nx, avec cache vide et avec cache alimenté depuis l’autre worktree. Il inclut le démarrage de Nx, les rapports et les preuves de lancement ou de réutilisation. [NX-CAP-3]
5. **Décision documentée.** Étant donné une semaine représentative, quand je calcule le gain net selon le protocole, alors le bilan distingue les lancements réels des répétitions de mesure, inclut les surcoûts et décrit les règles à entretenir. Il recommande de poursuivre uniquement si les trois capacités sont vérifiées, sans résultat périmé et avec au moins **60 minutes nettes gagnées par semaine**. Un résultat périmé impose l’arrêt. Un bilan incomplet reste indéterminé. Les ajouts Nx sont regroupés pour permettre leur retrait en une opération. [NX-CAP-3, NX-NFR-2, AD-4]

**UI : N/A** — outillage local sans modification de l’interface.

## Tasks / Subtasks

- [ ] Configurer les deux tâches locales et leurs entrées, rapports et traces de lancement.
- [ ] Vérifier la réutilisation et les réexécutions sur deux worktrees, puis restaurer les modifications temporaires.
- [ ] Exécuter les 18 mesures de référence et documenter les résultats.
- [ ] Observer les usages réels, publier le bilan et soumettre la décision de poursuite.

## Dev Notes

**Sources** — [Spec](../specs/spec-hatcast-nx-pilot/SPEC.md) · [Protocole et commandes](../specs/spec-hatcast-nx-pilot/measurement.md) · [Architecture](architecture/architecture-hatcast-nx-2026-12-25/ARCHITECTURE-SPINE.md)

**Périmètre** — Gestion des versions Angular et règles de release allégée Node. Pilote local gratuit, indépendant des stories 21.4 à 21.6. Hors périmètre : Nx Cloud, cache distant, changements permanents des workflows GitHub Actions, API Kotlin, tests de bout en bout et builds de release.

## Dev Agent Record

### Agent Model Used

À renseigner à l’implémentation.

### Completion Notes List

À renseigner après le bilan.

### File List

À renseigner à l’implémentation.
