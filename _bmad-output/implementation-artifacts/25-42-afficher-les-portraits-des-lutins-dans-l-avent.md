---
baseline_commit: fbeff4faf35030b583d5410f12a2b812befb3a8b
---

# Story 25.42 : Afficher les portraits des lutins dans l'Avent

Status: done

## Story

En tant que membre de l'Avent, je veux reconnaître les lutins sur les écrans du jeu et distinguer mon avatar du lutin à télécharger.

## Acceptance Criteria

1. Une variante privée carrée, liée au portrait d'origine, est utilisée pour les résultats, le classement, la course, les portraits de Noël et l'adoption ; l'image en pied reste disponible pour la consultation et le téléchargement. Une variante manquante ou illisible utilise le repli existant. [Epic 25.42]
2. Les contrôles d'appartenance, d'exclusion et de révélation restent applicables ; les portraits futurs et les images privées ne sont pas ajoutés aux assets publics. [AD-1, AD-7]
3. Le dialogue présente le portrait et le lutin entier avec l'action correspondante sous chaque image. L'adoption reste soumise à confirmation et son bonus conserve ses règles. [Epic 25.31, 25.36]
4. La course affiche les portraits et permet d'agrandir celui d'un joueur ; les joueurs superposés restent sélectionnables depuis leur couloir. [Epic 25.30]
5. La recette utilise une copie locale isolée des données, sans notification réelle ni écriture de production. Les objets privés du catalogue ne sont ni poussés ni publiés par la clôture locale. [Epic 25.42]

## Acceptance Criteria — Material 3 (UI)

- **M3-1.** Réutiliser les boutons Material et le dialogue existant ; préserver focus, libellés, commandes tactiles d'au moins 44 px et mouvement réduit. [FRONTEND_UI.md, UX-DR11]
- **M3-2.** Utiliser les tokens propres à l'Avent sans modifier le thème HatCast. Vérifier le classement, le résultat, le dialogue et la course sur téléphone et l'absence de fuite de données. [DESIGN.md](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE.md](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md), [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md), [tests](../test-artifacts/test-design-advent-visual-isolation.md).
- **M3-3.** Parcourir la checklist de FRONTEND_UI ; documenter les limites de vérification. [AGENTS.md]

## Tasks / Subtasks

- [x] Générer les 37 variantes dans un stockage privé et conserver leur association à l'original. (AC 1, 2)
- [x] Adapter les lectures API protégées, les replis et l'adoption sans changer les règles de révélation. (AC 1–3)
- [x] Adapter le classement, le badge de résultat, le sélecteur et la course. (AC 1–4, M3-1, M3-2)
- [x] Exécuter les tests web ciblés et les tests API pertinents ; préparer la recette locale sur copie isolée. (AC 2, 5, M3-3)

## Dev Notes

- Les portraits et la copie PostgreSQL sont privés et restent hors Git. Les objets cloud correspondants ne sont pas encore provisionnés ; tant qu'ils manquent, l'API utilise les images d'origine. Une mise à disposition cloud et un déploiement sont distincts de la clôture locale.
- Le 16 décembre à 20 h 12, une copie de production a été restaurée localement et les notifications ont été désactivées. Le parcours local a été vérifié sur le classement, la course, un résultat passé et l'aperçu d'adoption ; la validation visuelle de Patrice a été reçue le 16 décembre. Elle ne constitue pas une vérification individuelle de la ressemblance des 37 portraits ni un test de bout en bout de Noël.
- Contrôles Material adaptés à l'identité Avent : boutons et dialogue Material, cibles tactiles et tokens isolés ; la course et le dialogue ont été observés en viewport mobile. Les vérifications clavier complètes et de non-régression visuelle globale HatCast n'ont pas été documentées lors de cette recette.

## Dev Agent Record

### Completion Notes List

- Angular : 270 tests ciblés de `advent-test.spec.ts` réussis ; API : 78 tests ciblés du portrait, du garde-fou de recette, du jeu membre et de sa sécurité réussis.
- Les portraits non encore révélés restent masqués dans le classement et la course. Les modifications portent sur l'application locale et n'ont pas été déployées.

### Change Log

- 2026-12-16 : création pour tracer et clôturer l'évolution validée avec Patrice.
