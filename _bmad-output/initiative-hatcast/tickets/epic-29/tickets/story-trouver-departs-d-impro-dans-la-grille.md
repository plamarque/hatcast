---
id: 3
type: story
title: "Trouver Départs d’impro dans la grille"
parent: epic-29
covers: ["E29-REQ-16","E29-REQ-17","E29-REQ-18","E29-REQ-19","E29-REQ-20","E29-REQ-21","E29-REQ-22","E29-REQ-23"]
okrs: ["OKR-1"]
invariants: ["INV-1","INV-2","INV-3","INV-4"]
context: ["docs/v2/technical/FRONTEND_UI.md","_bmad-output/planning-artifacts/ux-hub-a-faire.md"]
after: [2]
refined: false
hitl: true
risk: medium
---

# Trouver Départs d’impro dans la grille

## Description

Un membre accède au jeu et aux services de sa troupe depuis la grille qui remplace le bouton au logo.

## Requirements

- **E29-REQ-16** — Sur mobile et ordinateur, HatCast ouvre la grille depuis l’emplacement du bouton au logo de troupe.
- **E29-REQ-17** — HatCast garde le menu de la troupe accessible même sans module actif.
- **E29-REQ-18** — Dans le menu de la troupe, HatCast maintient l’accès à l’agenda de saison selon les droits existants.
- **E29-REQ-19** — Dans la grille, HatCast présente les statistiques collectives et le quiz lorsqu’ils sont accessibles.
- **E29-REQ-20** — Dans la grille, HatCast affiche Sondages et Départs d’impro selon les droits et l’activation dans la troupe courante.
- **E29-REQ-21** — Quand le membre change de troupe, HatCast actualise les entrées de la grille.
- **E29-REQ-22 (OKR-1)** — En atelier, le membre trouve Départs d’impro sans aide depuis la navigation membre.
- **E29-REQ-23 (OKR-1)** — En atelier, les joueurs enchaînent plusieurs impros en ajoutant ou remplaçant des ingrédients sans interrompre le jeu.

## Invariants & Boundaries

- INV-1, INV-2, INV-3, INV-4 — Voir les règles de l’epic.

## Verification

- Vérifier sur mobile et ordinateur les entrées visibles après changement de troupe, avec et sans modules actifs. Vérifier le menu de troupe, l’agenda de saison, Mes stats, les statistiques collectives et le quiz selon les droits.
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
