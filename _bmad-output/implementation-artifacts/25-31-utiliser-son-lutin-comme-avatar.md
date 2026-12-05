# Story 25.31 : Utiliser son lutin comme avatar

Status: backlog

## Story

En tant que membre ayant contribué au quiz de l’Avent, je veux pouvoir utiliser ou télécharger le portrait de mon lutin lorsque je découvre mon quiz ou que je reviens sur sa case, afin de garder mon portrait après son passage.

## Acceptance Criteria

1. **Reconnaître le membre.** Le serveur associe l’identifiant du compte connecté à l’identifiant stable de la contribution, y compris pour les contributions déjà passées et les quiz bonus. Il indique l’éligibilité au seul membre associé, dans les limites d’accès et de révélation existantes. Un compte sans association fiable conserve le parcours habituel.
2. **Sur le quiz.** Quand le membre arrive sur son propre quiz accessible, le cercle doré de son portrait scintille brièvement puis garde un halo visible. Le portrait est activable et accompagné d’une invitation « C’est ton lutin ! ».
3. **Sur un résultat déjà passé.** Quand le membre rouvre la case de son propre lutin dans le calendrier et arrive sur le résultat, le portrait à son emplacement dans la composition du résultat propose le même halo, la même invitation et les mêmes actions. Le clic fonctionne sur le portrait présent dans cette scène. La mise en page et les informations du résultat sont préservées.
4. **Au clic sur le portrait.** Afficher le portrait et les actions « Utiliser comme avatar HatCast » et « Télécharger mon lutin ». La première enregistre le portrait sur le compte après confirmation explicite, via le parcours de mise à jour des avatars. La seconde télécharge l’image du lutin en taille originale. Fermer le dialogue laisse le quiz ou le résultat dans son état courant.
5. **Autres membres et échecs.** Un autre membre conserve l’affichage habituel. Le serveur vérifie aussi l’association et l’accès pour les deux actions. En cas d’échec de la mise à jour, l’avatar existant est conservé et le membre peut réessayer.

## Acceptance Criteria — Material 3 (UI)

- Réutiliser les boutons Angular Material et MatDialog, avec libellés accessibles en français, focus visible et retour du focus au portrait à la fermeture.
- Utiliser les tokens isolés de l’Avent. Avec la préférence de mouvement réduit, afficher le halo fixe et l’invitation dès l’ouverture.
- Vérifier le quiz et le résultat sur mobile et desktop, avec une cible tactile d’au moins 44 × 44 px et 48 × 48 px de préférence. Le halo et l’invitation restent lisibles à l’emplacement propre à chaque scène.
- Appliquer la [checklist Material 3](../../docs/v2/technical/FRONTEND_UI.md#checklist-m3-hatcast-implémentation--revue), [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md), [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md#ad-7--identité-visuelle-avent-isolée-adopted) et la [stratégie de vérification visuelle](../test-artifacts/test-design-advent-visual-isolation.md). Vérifier que les styles HatCast hors Avent sont préservés.

## Tasks / Subtasks

- [ ] Renseigner et vérifier dans un espace privé les associations compte–contribution, dont les contributions déjà jouées.
- [ ] Brancher une interaction commune sur les portraits des deux scènes, en respectant leurs emplacements respectifs.
- [ ] Réutiliser le parcours d’avatar et proposer le téléchargement du portrait autorisé.
- [ ] Vérifier les deux parcours avec le compte associé puis un autre compte, la confirmation et l’annulation du changement d’avatar, le téléchargement, le clavier et le mouvement réduit.
