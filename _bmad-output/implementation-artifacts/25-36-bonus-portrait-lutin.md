---
feature_branch: feat/25-36-bonus-portrait-lutin
baseline_commit: aa82c730ebb4d18e9805c983f9605dd845df683b
---

# Story 25.36 · Gagner 10 points avec son portrait de lutin

Status: done

## Story

En tant que membre qui découvre son propre lutin dans l’Avent, je veux pouvoir l’utiliser comme portrait dans le cast et voir les 10 points gagnés, afin de savoir que mon choix a été pris en compte.

## Acceptance Criteria

1. Sur la découverte de son propre portrait ou depuis un résultat passé accessible, le membre voit le gain proposé dans le parcours existant de la story 25.31. Le gain proposé apparaît dans la fenêtre existante, accessible depuis le portrait ou son bouton d’options. L’association au compte et l’accès au portrait sont contrôlés côté serveur.
2. Après confirmation, un enregistrement réussi du portrait donne 10 points au score Avent et affiche le portrait et « +10 points » dans la fenêtre du lutin, avec les actions « Voir mon portrait dans Mon compte » et « Continuer ». Une annulation ou un échec ne donne aucun point et permet de reprendre l’action.
3. Le bonus est unique par compte pour cette édition, y compris en cas de double clic, de nouvelle tentative ou de second portrait admissible. Il reste acquis après un changement de photo. Le résultat et le classement reflètent le même bonus dans leurs fenêtres de visibilité respectives.
4. Le parcours de test simule la récompense dans son périmètre isolé. Les droits de révélation et la confidentialité des portraits restent applicables.

**À trancher avant implémentation** — Créditer automatiquement les portraits déjà adoptés uniquement si une preuve fiable existe. La maquette représente une nouvelle confirmation depuis un résultat accessible.

## Acceptance Criteria — Material 3 (UI)

- Réutiliser la confirmation MatDialog et les actions du parcours de la story 25.31. Vérifier les cibles de 48 px, le focus visible et restauré, le clavier et la lisibilité à partir de 320 px.
- Annoncer le gain via un statut accessible. L’affichage fonctionne avec mouvement réduit et son libellé reste visible après l’animation.
- Utiliser les tokens isolés de l’Avent. Vérifier l’absence de propagation de styles sur HatCast et appliquer la [checklist Material 3](../../docs/v2/technical/FRONTEND_UI.md).
- Appliquer [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md), [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md#AD-7) et la [stratégie de tests](../test-artifacts/test-design-advent-visual-isolation.md).

## Tasks / Subtasks

- [x] Préparer une [maquette interactive](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/mockups/bonus-portrait-lutin.html).
- [x] Valider le parcours et l’affichage du gain.
- [x] Implémenter l’enregistrement du portrait et du gain, puis raccorder le score et le retour visuel.
- [x] Vérifier les reprises, l’attribution unique et le classement sur la pile hors ligne.
- [x] Vérifier le retour de simulation avec la suite Angular et le rendu à 390 px en navigateur avec mouvement réduit.
- [x] Valider le rendu et le parcours avec Patrice sur téléphone, puis sur la vidéo de recette.

## Dev Notes

Le serveur recadre le portrait associé au compte et enregistre le bonus avec la mise à jour de l’avatar. Le classement traite le bonus comme une contribution indépendante des réponses, des séries et de la participation. Une adoption ancienne sans preuve vérifiable peut être confirmée à nouveau depuis le résultat pour obtenir le bonus.


### Mesure PostHog

La première adoption confirmée émet `advent_elf_portrait_adopted` après validation de la transaction, uniquement avec la configuration de production Avent. L’événement utilise l’identifiant PostHog du compte, sans portrait, choix du quiz ni données de profil supplémentaires. Le suivi commence au déploiement de cette instrumentation.
