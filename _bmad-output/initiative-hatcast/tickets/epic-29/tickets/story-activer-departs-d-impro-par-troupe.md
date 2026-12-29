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
refined: true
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

## Critères d’acceptation

- AC1 (11, 15) — Dans Modules, l’admin de la troupe voit l’interrupteur Départs d’impro. Il est désactivé par défaut. Après rechargement, le choix persiste. En cas d’échec, le réglage revient à sa valeur précédente et l’erreur est visible. L’API vérifie les droits sur la troupe demandée.
- AC2 (12) — Sur /departs-impro, un membre actif d’une troupe activée reçoit les 358 ingrédients validés depuis l’API. Les deux troupes activées reçoivent les mêmes identités et libellés. Aucun catalogue dans les fichiers publics, y compris en développement.
- AC3 (13, 14) — Sans troupe active, sans appartenance active ou si le module est désactivé, le jeu reste inaccessible. L’API refuse la lecture dans ce contexte. Un changement de troupe efface la partie et déclenche une nouvelle vérification. Après désactivation, une nouvelle ouverture ou lecture est refusée.
- AC4 — La grille et ses raccourcis restent du ressort de 29.3 et 29.4.

## Verification

- Tester l’activation et la désactivation par un admin, puis le refus pour un membre ordinaire. Vérifier les accès directs et les requêtes de catalogue dans les deux troupes.
- Activer les deux troupes et comparer les catalogues. Contrôler que le réglage de l’une ne change pas celui de l’autre.

Verify: Avec le même compte membre de deux troupes, activer le module dans une seule. Vérifier le jeu, le lien direct et la lecture du catalogue dans chaque contexte.

## Acceptance Criteria — Material 3 (UI)

UX-DR11 — Reprendre le réglage Sondages. M3-4 — Vérifier les libellés, le clavier et le focus.

- M3-1 et M3-2 — Utiliser les composants Angular Material et les tokens du thème HatCast.
- M3-3 — Vérifier la lisibilité et les cibles tactiles sur mobile, sans débordement horizontal.
- M3-5 — Contrôler la checklist FRONTEND_UI et consigner les écarts.

## References

- Epic — [Départs d’impro](../epic-29.md), exigences et invariants.
- Interface — [FRONTEND_UI.md](../../../../../docs/v2/technical/FRONTEND_UI.md).
