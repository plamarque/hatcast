---
feature_branch: codex/23-15-confirmer-stage
baseline_commit: b45e8288
title: 'Story 23.15 — Confirmer sa sélection pour un stage'
type: feature
status: done
---

# Story 23.15 — Confirmer sa sélection pour un stage

Status: done

## Story

Comme personne sélectionnée pour un stage ou un entraînement, je veux répondre à ma sélection pour que l’organisateur connaisse la composition retenue.

## Acceptance Criteria

1. Confirmer ou refuser soi-même ou par proxy autorisé. Libérer et remplacer dans les limites existantes, sans appliquer une réponse obsolète au remplaçant.
2. Préserver les confirmations à la revalidation et les préférences de notification. Une demande par destinataire pour les rôles en attente.
3. Ne pas relancer pour les places inutilisées. Conserver les identités de rôle et l’audit de chaque action.

## Acceptance Criteria — Material 3 (UI)

M3-1 MatDialog, boutons et champ Material. M3-2 tokens système. M3-3 clavier, libellés longs, cibles 48 px sur mobile. M3-4 navigation inchangée. M3-5 vérifier la checklist FRONTEND_UI et les tâches inapplicables.

## Tasks / Subtasks

- [x] Vérifier le cycle de réponse et de remplacement hérité de 23.14 par tests API.
- [x] Cibler les demandes et le lien de confirmation, protéger les réponses depuis l’agenda.
- [x] Vérifier les libellés, les contrôles et les régressions.

## Dev Notes

Epic association-groups 23.15, CAP-10, AD-4, AD-14 à AD-16, UX-DR11. Conserver la politique FR23. Hors périmètre, confirmation facultative et répartition automatique.

## Vérifications locales

- API hors ligne, EventControllerIntegrationTest et suites composition et notification. 495 réussites, 7 tests conditionnels sans configuration externe (3 mesures Neon et 4 scénarios PostgreSQL Avent). Le scénario de stage couvre deux rôles, une place d’indice 3 sur 5, le refus d’un tiers non autorisé, la revalidation, le remplacement, la réponse proxy, les événements émis et l’audit. Les tests existants couvrent la remise en place sur entraînement, les préférences et les rappels.
- Angular sous Node 20, 299 tests réussis dans 17 fichiers. Agenda, détail, Équipe et dialogues. Le lien de stage cible un rôle en attente. Le récapitulatif de l’agenda conserve la priorité existante.
- Checklist M3. Dialogue partagé Material, actions au clavier, champ de note Material, dégradés sémantiques et libellé complet. Chromium sur le dialogue isolé à 320, 390 et 1024 px avec un créneau long et une réponse proxy. Aucun débordement horizontal, actions de 48 px, focus titre puis Tab et validation par Entrée. Navigation inchangée. Aucun envoi réel, aucune recette sur téléphone physique.
- BUG-242 documenté. git diff --check sans erreur. Aucune migration.

## Clôture locale

Patrice a validé la recette vidéo du 20 décembre 2026. Le parcours filmé sur la pile locale hors ligne couvre la publication, la confirmation par Charlène, le refus d’Angie avec une note, son remplacement par Camille et la revalidation. Charlène conserve sa confirmation. Après la réponse par procuration pour Camille et le rechargement, les deux confirmations, le retrait et la place libre sont visibles. Aucun message externe envoyé.

Contrôles de clôture réussis avec 44 tests API ciblés et 299 tests Angular.
