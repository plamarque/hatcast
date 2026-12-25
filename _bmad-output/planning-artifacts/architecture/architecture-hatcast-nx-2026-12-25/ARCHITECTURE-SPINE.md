---
name: Pilote Nx local sur HatCast
type: architecture-spine
purpose: build-substrate
altitude: epic
paradigm: Mémoïsation par tâche
scope: Deux suites locales sur deux worktrees du même Mac
status: final
created: 2026-12-25
updated: 2026-12-25
binds: [CAP-1, CAP-2, CAP-3]
sources: [../../../specs/spec-hatcast-nx-pilot/SPEC.md]
companions: [../../../specs/spec-hatcast-nx-pilot/measurement.md]
---

# Pilote Nx local sur HatCast

Nx 24 mémorise le résultat de deux tâches indépendantes. Chaque tâche appelle la commande existante de sa suite.

```mermaid
flowchart LR
  Nx --> Angular[Tests de version Angular]
  Nx --> Node[Tests de release Node]
  Nx --> Cache[Cache local partagé]
```

### AD-1 — Cache partagé [ADOPTED]

- **Binds:** CAP-1
- **Prevents:** Deux caches isolés entre worktrees.
- **Rule:** Utiliser le [cache local par défaut](https://nx.dev/docs/kb/change-cache-location). Vérifier que les deux worktrees résolvent le même emplacement avant les mesures.

### AD-2 — Entrées par suite [ADOPTED]

- **Binds:** CAP-2
- **Prevents:** Réutilisation après modification pertinente.
- **Rule:** Déclarer les sources, tests, configurations, versions des outils et dépendances de chaque suite. Inclure pour Node les trois workflows lus dans [le test](../../../../scripts/v2/release-light.test.mjs#L43). En cas de doute, relancer la suite.

### AD-3 — Preuve de réutilisation [ADOPTED]

- **Binds:** CAP-1, CAP-2
- **Prevents:** Confusion entre succès en cache et nouvelle exécution.
- **Rule:** Déclarer chaque rapport comme sortie Nx à un chemin distinct relatif au worktree. Dans le second worktree, vérifier la lecture du cache annoncée par Nx, l’absence de lancement via une trace hors cache et la concordance du rapport avec l’exécution directe.

### AD-4 — Décision et retrait [ADOPTED]

- **Binds:** CAP-3
- **Prevents:** Adoption sans gain mesuré ou retrait incomplet.
- **Rule:** Regrouper les ajouts Nx pour un retrait en une opération. Poursuivre seulement si les trois capacités sont vérifiées, avec zéro résultat périmé et au moins 60 minutes nettes gagnées par semaine représentative selon le [protocole](../../../specs/spec-hatcast-nx-pilot/measurement.md). Un bilan incomplet reste indéterminé.

## Décisions différées

Toute extension à GitHub Actions ou au cache distant dépend du bilan. Le pilote reste local et gratuit.
