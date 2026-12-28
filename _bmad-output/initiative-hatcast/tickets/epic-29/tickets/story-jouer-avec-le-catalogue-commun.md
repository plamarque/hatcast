---
id: 1
type: story
title: "Jouer avec le catalogue commun"
parent: epic-29
covers: ["E29-REQ-01","E29-REQ-02","E29-REQ-03","E29-REQ-04","E29-REQ-05","E29-REQ-06","E29-REQ-07","E29-REQ-08","E29-REQ-09","E29-REQ-10"]
okrs: []
invariants: ["INV-1","INV-2","INV-3","INV-4"]
context: ["docs/v2/technical/FRONTEND_UI.md"]
after: []
refined: false
hitl: false
risk: medium
---

# Jouer avec le catalogue commun

## Description

Un membre compose une impro à partir du catalogue validé et adapte son tirage en cours de jeu.

## Requirements

- **E29-REQ-01** — Le catalogue propose neuf types : personnage, relation, lieu, situation, émotion, objet, thème, titre et contrainte.
- **E29-REQ-02** — Quand un membre parcourt un type, HatCast lui permet d’ajouter directement un ingrédient.
- **E29-REQ-03** — Lors d’un tirage, HatCast ajoute le nombre demandé à la sélection existante, sans total imposé.
- **E29-REQ-04** — Pour chaque tirage libre, HatCast choisit à chances égales parmi les types encore disponibles hors contraintes.
- **E29-REQ-05** — Pour chaque type choisi ou tiré, HatCast tire à chances égales parmi ses ingrédients absents de la sélection.
- **E29-REQ-06** — Quand le membre demande une contrainte, HatCast la propose comme les autres types.
- **E29-REQ-07** — Quand le membre retire un ingrédient, HatCast conserve les autres.
- **E29-REQ-08** — Quand le membre remplace un ingrédient, HatCast tire un autre ingrédient du type demandé ou au hasard.
- **E29-REQ-09** — Quand le membre démarre une nouvelle impro, HatCast vide la sélection.
- **E29-REQ-10** — Si les choix disponibles sont épuisés, HatCast signale la limite sans créer de doublon.

## Invariants & Boundaries

- INV-1, INV-2, INV-3, INV-4 — Voir les règles de l’epic.

## Verification

- Vérifier les neuf types sur un catalogue de test avec deux variantes de cuisinier et plusieurs émotions. Contrôler que les doublons, les noms et les récits sont absents.
- Avec des types de tailles différentes, contrôler les chances égales par type puis par ingrédient. Tester quatre lieux, deux émotions différentes, une contrainte explicite et l’épuisement du choix.
- Remplacer un élément par type puis au hasard. Retirer un élément et vérifier que les autres restent en place.

Verify: Choisir un cockpit, tirer trois ingrédients supplémentaires, remplacer un seul élément puis démarrer une impro vide.

## Acceptance Criteria — Material 3 (UI)

- M3-1 et M3-2 — Utiliser les composants Angular Material et les tokens du thème HatCast.
- M3-3 — Vérifier la lisibilité et les cibles tactiles sur mobile, sans débordement horizontal.
- M3-5 — Contrôler la checklist FRONTEND_UI et consigner les écarts.

## References

- Epic — [Départs d’impro](../epic-29.md), exigences et invariants.
- Interface — [FRONTEND_UI.md](../../../../../docs/v2/technical/FRONTEND_UI.md).
