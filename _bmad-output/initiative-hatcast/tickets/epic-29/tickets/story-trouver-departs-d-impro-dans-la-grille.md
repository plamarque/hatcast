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
refined: true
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

## Critères d’acceptation

- AC1 (22, 28) — Depuis Accueil, un membre actif ouvre Applications et trouve Départs d’impro avec son icône. L’entrée ouvre /departs-impro dans sa troupe. Les accès existants et Mes stats restent disponibles selon leurs droits.
- AC2 (28) — Pour le même compte dans deux troupes, seule la troupe activée propose le jeu. Vérifier la réouverture de la grille après changement de troupe, désactivation et réactivation. Sans accès confirmé, masquer l’entrée. Le contrôle serveur de 29.2 reste applicable au lien direct.
- AC3 (23) — Observer deux impros successives avec ajout et remplacement. Consigner les demandes d’aide et interruptions, et distinguer la recette filmée de l’observation en atelier.
- AC4 — Filmer sur mobile et ordinateur le parcours depuis Accueil, la grille dans les deux troupes et le jeu. Vérifier le clavier, le retour du focus et les cibles tactiles selon UX-DR11.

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
