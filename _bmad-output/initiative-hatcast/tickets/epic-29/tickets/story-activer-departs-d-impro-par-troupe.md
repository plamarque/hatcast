---
id: 2
type: story
title: "Activer Départs d’impro par troupe"
parent: epic-29
covers: ["E29-REQ-11","E29-REQ-12","E29-REQ-13","E29-REQ-14","E29-REQ-15"]
okrs: []
invariants: ["INV-1","INV-2","INV-3","INV-4"]
context: ["docs/v2/technical/FRONTEND_UI.md"]
after: [1]
refined: false
hitl: false
risk: medium
---

# Activer Départs d’impro par troupe

## Description

Les administrateurs règlent l’accès au jeu pour leur troupe. Chaque troupe active utilise le même catalogue.

## Requirements

- **E29-REQ-11** — Dans les réglages de sa troupe, un administrateur peut activer ou désactiver Départs d’impro.
- **E29-REQ-12** — Si le module est actif, HatCast donne à chaque membre actif de la troupe accès au même catalogue validé.
- **E29-REQ-13** — Si le module est désactivé, HatCast bloque l’accès direct au jeu pour cette troupe.
- **E29-REQ-14** — Si le module est désactivé, HatCast refuse aussi la lecture du catalogue dans ce contexte.
- **E29-REQ-15** — Si un membre sans droit d’administration tente de modifier le réglage, HatCast refuse la modification.

## Invariants & Boundaries

- INV-1, INV-2, INV-3, INV-4 — Voir les règles de l’epic.

## Verification

- Tester l’activation et la désactivation par un admin, puis le refus pour un membre ordinaire. Vérifier les accès directs et les requêtes de catalogue dans les deux troupes.
- Activer les deux troupes et comparer les catalogues. Contrôler que le réglage de l’une ne change pas celui de l’autre.

Verify: Avec le même compte membre de deux troupes, activer le module dans une seule. Vérifier le jeu, le lien direct et la lecture du catalogue dans chaque contexte.

## Acceptance Criteria — Material 3 (UI)

- M3-1 et M3-2 — Utiliser les composants Angular Material et les tokens du thème HatCast.
- M3-3 — Vérifier la lisibilité et les cibles tactiles sur mobile, sans débordement horizontal.
- M3-5 — Contrôler la checklist FRONTEND_UI et consigner les écarts.

## References

- Epic — [Départs d’impro](../epic-29.md), exigences et invariants.
- Interface — [FRONTEND_UI.md](../../../../../docs/v2/technical/FRONTEND_UI.md).
