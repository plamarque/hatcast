---
id: 3
type: story
title: "Trouver Départs d’impro dans la grille"
parent: epic-29
covers: ["E29-REQ-22", "E29-REQ-23", "E29-REQ-28"]
okrs: ["OKR-1"]
invariants: ["INV-1","INV-2","INV-3","INV-4"]
context: ["docs/v2/technical/FRONTEND_UI.md","_bmad-output/planning-artifacts/ux-hub-a-faire.md"]
after: [2, 4]
refined: false
hitl: true
risk: medium
---

# Trouver Départs d’impro dans la grille

## Description

Un membre trouve Départs d’impro dans la grille de 29.4 lorsque sa troupe a activé le jeu.

## Requirements

- **E29-REQ-22 (OKR-1)** — En atelier, le membre trouve Départs d’impro sans aide depuis la navigation membre.
- **E29-REQ-23 (OKR-1)** — En atelier, les joueurs enchaînent plusieurs impros en ajoutant ou remplaçant des ingrédients sans interrompre le jeu.

- **E29-REQ-28** — Départs d’impro rejoint la grille selon les droits et l’activation dans la troupe courante.

## Invariants & Boundaries

- INV-1, INV-2, INV-3, INV-4 — Voir les règles de l’epic.

## Verification

- Vérifier sur mobile et ordinateur l’apparition du jeu dans la seule troupe qui l’active et la conservation des autres entrées de 29.4.
- En atelier, noter si le membre demande de l’aide et si les manipulations interrompent le jeu. Vérifier les ajouts et remplacements entre deux impros.

Verify: Depuis l’accueil, laisser un membre trouver seul le jeu. Observer deux impros successives et relever les interruptions.

## Acceptance Criteria — Material 3 (UI)

- M3-1 et M3-2 — Utiliser les composants Angular Material et les tokens du thème HatCast.
- M3-3 — Vérifier la lisibilité et les cibles tactiles sur mobile, sans débordement horizontal.
- M3-4 — Vérifier la navigation membre, les libellés accessibles, le clavier et le focus sur mobile et ordinateur.
- M3-5 — Contrôler la checklist FRONTEND_UI et consigner les écarts.

## References

- Epic — [Départs d’impro](../epic-29.md), exigences et invariants.
- Interface — [FRONTEND_UI.md](../../../../../docs/v2/technical/FRONTEND_UI.md).
- Navigation — [Hub membre](../../../../../_bmad-output/planning-artifacts/ux-hub-a-faire.md).
