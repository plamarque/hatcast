---
feature_branch: feat/25-32-attribuer-des-lutins-bonus
baseline_commit: e359ccfed3981ab31a89a52fc82b39eb1a77901c
---

# Story 25.32 — Attribuer des lutins bonus

Status: in-progress

## Story

En tant que membre invité de l’Avent, je veux retrouver mon lutin dans la course de traîneaux et le télécharger après sa révélation, même si mon quiz bonus est encore en préparation.

## Acceptance Criteria

1. **Affectations.** Préparer quatre lutins bonus, les 11, 15, 19 et 23 décembre 2026 à Paris. Vérifier les comptes et les dates côté catalogue et cible autorisée, confirmer le consentement et réutiliser les portraits acceptés disponibles. Conserver les identités et références dans le brief local ignoré de Git, `.local/25-32-attribuer-des-lutins-bonus.md`.
2. **Quiz en préparation.** Une affectation privée accepte un portrait validé et une identité stable dès la préparation. La case quotidienne reste jouable normalement. En l’absence d’un quiz bonus finalisé, aucun bouton de quiz bonus, aucune réponse attendue et aucun point lié à ce quiz. La finalisation conserve la date, l’identité et les résultats existants.
3. **Course de traîneaux.** Associer chaque compte membre vérifié à son portrait. Le rendu de la course utilise le portrait associé selon les règles existantes d’éligibilité, de révélation et de score. La préparation du quiz ne conditionne pas cette association.
4. **Téléchargement.** Une fois le lutin révélé selon les règles Avent, son propriétaire peut télécharger l’illustration associée avec le cadeau, même si le quiz bonus attend sa validation. Les contrôles existants d’accès privé et de révélation s’appliquent aux deux images.
5. **Vérification.** Vérifier avec des données fictives un lutin en préparation puis son passage à un quiz complet, l’absence d’accès anticipé, le contrôle du compte propriétaire, le rendu dans la course et le téléchargement, puis vérifier les quatre affectations sur chaque cible explicitement autorisée.

**Couverture produit** — Epic 25, stories 25.27, 25.28, 25.30 et 25.31.

## Acceptance Criteria — Material 3 (UI)

Réutiliser les commandes existantes dans les surfaces Advent. Toute adaptation Angular suit [FRONTEND_UI](../../docs/v2/technical/FRONTEND_UI.md), [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md) et [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md). Vérifier sur mobile les cibles de 44 px minimum, les libellés accessibles et l’isolation des styles.

## Tasks / Subtasks

- [ ] Inventorier et préparer les portraits privés et les illustrations avec cadeau. Confirmer les consentements et identités (AC 1, 4).
- [ ] Faire évoluer le catalogue et le runtime pour gérer une affectation en préparation, puis sa finalisation. Mettre à jour la documentation normative et opérateur (AC 1, 2).
- [ ] Préparer et vérifier les associations de course et de téléchargement, puis leur rendu et les droits (AC 3, 4).
- [ ] Vérifier par des tests ciblés du catalogue, de l’API et de l’interface si elle change. Préparer la synchronisation par cible autorisée (AC 5).

## Dev Notes

Le [contrat du catalogue](../../docs/v2/technical/AVENT_CATALOGUE.md) et son [validateur](../../scripts/v2/advent-catalogue-validation.mjs) exigent aujourd’hui une contribution complète pour une affectation bonus. L’état en préparation est une évolution demandée. Utiliser les associations existantes `HATCAST_ADVENT_RACE_PORTRAITS` et `HATCAST_ADVENT_GIFT_ILLUSTRATIONS` et vérifier comment elles interagissent avec l’accès au téléchargement. Garder les portraits, les anecdotes, les réponses et les correspondances compte/portrait hors de Git. La synchronisation cloud suit les autorisations propres à chaque cible.

## Dev Agent Record

- 2026-12-06 — Story cadrée et worktree démarré.
