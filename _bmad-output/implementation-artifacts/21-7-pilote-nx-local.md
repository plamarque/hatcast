---
feature_branch: feat/21-7-pilote-nx-local
baseline_commit: 2d999847
---

# Story 21.7 — Évaluer le cache local Nx entre deux worktrees

Status: done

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

- [x] Configurer les deux tâches locales et leurs entrées, rapports et traces de lancement. (AC 1, 3)
- [x] Vérifier la réutilisation et les réexécutions sur deux worktrees, puis restaurer les modifications temporaires. (AC 2, 3)
- [x] Exécuter les 18 mesures de référence et documenter les résultats. (AC 4)
- [ ] Observer les usages réels, publier le bilan et soumettre la décision de poursuite. (AC 5)

## Dev Notes

**Sources** — [Spec](../specs/spec-hatcast-nx-pilot/SPEC.md) · [Protocole et commandes](../specs/spec-hatcast-nx-pilot/measurement.md) · [Architecture](../planning-artifacts/architecture/architecture-hatcast-nx-2026-12-25/ARCHITECTURE-SPINE.md)

**Périmètre** — Gestion des versions Angular et règles de release allégée Node. Pilote local gratuit, indépendant des stories 21.4 à 21.6. Hors périmètre : Nx Cloud, cache distant, changements permanents des workflows GitHub Actions, API Kotlin, tests de bout en bout et builds de release.

**Suites existantes** — [Version Angular](../../apps/web/src/app/core/app/app-version.service.spec.ts) · [Release Node](../../scripts/v2/release-light.test.mjs)

## Dev Agent Record

### Agent Model Used

Codex

### Completion Notes List

Pilote arrêté sur décision de Patrice. Les mesures et le motif figurent ci-dessous.

### File List

nx.json, project.json, package.json, package-lock.json, .gitignore, scripts/v2/nx-pilot.mjs, scripts/v2/nx-observe.mjs, cette fiche et sprint-status.yaml.

### Change Log

- 2026-12-25 — Initialisation depuis la [story validée](../planning-artifacts/21-7-pilote-nx-local.md).

- 2026-12-25 — Arrêt anticipé validé par Patrice. Retrait des ajouts Nx par le commit 03123cd3.

## Bilan du 25 décembre 2026

Mesures sur le commit 81507f4b, Node 26.8.2, Nx 24.0.2, mêmes dépendances installées par npm ci dans les deux worktrees. Le commit a ensuite été amendé pour ajouter le relevé d’usage. Cache local par défaut commun vérifié avant les mesures. Démarrage de Nx inclus, daemon désactivé.

| Suite | Scénario | Essai 1 (s) | Essai 2 (s) | Essai 3 (s) | Médiane (s) |
|---|---|---:|---:|---:|---:|
| version | Direct | 9.953 | 9.766 | 9.468 | 9.766 |
| version | Cache vide | 9.912 | 9.978 | 9.886 | 9.912 |
| version | Cache du premier worktree | 0.587 | 0.585 | 0.540 | 0.585 |
| release | Direct | 0.117 | 0.135 | 0.122 | 0.122 |
| release | Cache vide | 0.859 | 0.774 | 0.740 | 0.774 |
| release | Cache du premier worktree | 0.880 | 0.562 | 0.576 | 0.576 |

Le premier essai utilise le cache du Mac. Pour les deux suivants, chaque paire partage un HOME temporaire neuf afin d’isoler le cache et son index. Une tentative avec NX_CACHE_DIRECTORY seul a relancé Node dans le second worktree. Elle a été remplacée par une paire complète.

Les six lectures ont restauré le rapport supprimé avant chaque essai, à l’identique octet par octet. Nx a confirmé la lecture et launches.log est resté inchangé. Résultats concordants en direct et avec Nx, 30 tests Angular et 7 Node réussis, aucun échec ni test ignoré. Les traces de lancement et les verdicts sont résumés ci-dessous.

Les modifications isolées de source, de test et de configuration ont relancé chaque suite. Même résultat pour les trois workflows Node et les changements de dépendances yaml 2.9.1 et Vitest 4.1.8. Les échecs provoqués ont donné 29 réussites et 1 échec pour Angular, 6 réussites et 1 échec pour Node, avec un code de sortie 1 dans les deux modes. Tous les fichiers ont été restaurés et le worktree temporaire retiré.

## Décision du 25 décembre 2026

**Arrêt du pilote.** Patrice a confirmé l’arrêt avant la semaine d’observation. Le gain hebdomadaire réel reste indéterminé. Les 18 mesures sont des essais de référence. Aucun résultat périmé n’a été observé.

Une lecture Angular économise 9,181 s. Une exécution Angular avec cache vide coûte 0,146 s de plus. Pour Node, les surcoûts sont de 0,454 s par lecture et 0,652 s par exécution. Atteindre 60 minutes nettes demanderait au minimum 393 lectures Angular par semaine, soit près de 80 par jour sur cinq jours, sans autre lancement. Ce volume paraît trop élevé pour cette seule suite.

Sur la 2.12.2, les six préproductions réussies (RC 2, 3, 5, 7, 8 et 9) ont cumulé 1 h 16 min 35 s pour le contrôle avant déploiement, dont 48 min 48 s de Playwright, puis 37 min 52 s de vérifications sur la préproduction. Les tests de l’Avent finissaient en parallèle avant le contrôle Playwright. Les deux suites du pilote local ne figuraient pas dans ces workflows. Le pilote n’aurait donc pas réduit cette attente.

[RC 2](https://github.com/plamarque/hatcast/actions/runs/51624718031) · [RC 3](https://github.com/plamarque/hatcast/actions/runs/51693603418) · [RC 5](https://github.com/plamarque/hatcast/actions/runs/51746566781) · [RC 7](https://github.com/plamarque/hatcast/actions/runs/51805512374) · [RC 8](https://github.com/plamarque/hatcast/actions/runs/51811131863) · [RC 9](https://github.com/plamarque/hatcast/actions/runs/51816686949)

L’entretien aurait porté sur les versions des outils, les dépendances, les sources et réglages Angular, les scripts Node, les trois workflows et les sorties. Le commit 03123cd3 annule les ajouts du commit a1ec61d5.

## Traces des mesures

Horaires UTC de lancement des commandes par Nx sur cache vide. Pour chaque paire, le second worktree a signalé une lecture du cache et enregistré zéro lancement. Les trois scénarios ont donné les mêmes verdicts.

| Suite | Essai | Lancement UTC | Réussis | Échoués | Ignorés |
|---|---:|---|---:|---:|---:|
| version | 1 | 2026-12-25T22:41:40.599Z | 30 | 0 | 0 |
| version | 2 | 2026-12-25T22:42:00.895Z | 30 | 0 | 0 |
| version | 3 | 2026-12-25T22:42:20.890Z | 30 | 0 | 0 |
| release | 1 | 2026-12-25T22:40:55.892Z | 7 | 0 | 0 |
| release | 2 | 2026-12-25T22:41:27.893Z | 7 | 0 | 0 |
| release | 3 | 2026-12-25T22:41:29.320Z | 7 | 0 | 0 |
