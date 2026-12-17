---
feature_branch: feat/25-43-compenser-un-acces-tardif-au-classement-avent
baseline_commit: 30ae4bd92e7b27e13b35e57c8967ea32876634ca
---

# Story 25.43 : Compenser un accès tardif au classement Avent

Status: done

## Story

En tant que membre du classement Avent, je veux voir une compensation exceptionnelle de points avec son motif dans le détail, afin que le classement reflète un accès tardif sans inventer mes réponses.

## Acceptance Criteria

1. Une compensation exceptionnelle attribuée à un membre ajoute exactement son montant au score du classement et figure distinctement dans sa chronologie avec son motif et son total cumulé. La course et le classement affichent des scores cohérents. [Source: SPEC.md ; DOMAIN.md ; epics 25.43]
2. La compensation approuvée pour Victor est de 14 points, avec le motif « accès tardif » : ce montant correspond à la médiane des 26 autres joueurs après les quatre premiers jours. Identifier son compte de production de façon certaine avant toute attribution ; ne pas inscrire de données personnelles ou de compensation réelle dans une migration publique.
3. Le gain ne crée ni ne modifie de réponse, ne change pas la série, les bonnes réponses ou les statistiques de participation, et ne divulgue pas de réponse en attente. Il reste attribué une seule fois et le classement des autres membres n'est pas altéré autrement que par le rang.
4. Les totaux et historiques restent cohérents entre classement, résultat personnel et surfaces qui utilisent les scores. La date de rattachement à la chronologie et les règles de départage doivent être explicites et vérifiées, sans attribuer fictivement le gain avant son autorisation.
5. Tester sur des données fictives ; préparer une attribution ciblée, traçable, vérifiable et réversible. L'attribution en production, la migration et le déploiement ne sont pas inclus dans le démarrage de la story et exigent une instruction explicite.

## Acceptance Criteria — Material 3 (UI)

- Réutiliser les contrôles Material et la chronologie existante. Respecter les tokens et l'identité isolés de l'Avent sans modifier le thème HatCast.
- Vérifier le détail sur mobile et desktop, clavier et focus, lisibilité, cibles d'au moins 44 × 44 px, mouvement réduit, ainsi que l'absence de régression visuelle et de styles sur HatCast. Parcourir la checklist M3 et documenter tout écart.
- Préserver confidentialité et révélation. Références : [FRONTEND_UI](../../docs/v2/technical/FRONTEND_UI.md), [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md), [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md), [stratégie de test](../test-artifacts/test-design-advent-visual-isolation.md).

## Tasks / Subtasks

- [ ] Examiner tous les calculs, les surfaces de score et les mécanismes de persistance et de réinitialisation ; choisir une solution limitée et cohérente (AC 1, 3, 4).
- [ ] Implémenter et tester l'attribution distincte et son historique, sans données personnelles dans le dépôt (AC 1–4).
- [ ] Tester API et interface, cas limites, confidentialité, cohérence des totaux et accessibilité ; exécuter les tests ciblés `./gradlew test` et `npm run test` pertinents (AC 1–4 et M3).
- [ ] Préparer une recette locale synthétique et un plan concret d'attribution vérifiable en production ; attendre les autorisations distinctes requises (AC 5).

## Dev Notes

- Calcul du classement : `services/api/src/main/kotlin/com/hatcast/api/advent/AdventTestAnswers.kt` et `AdventMemberGame.kt` ; vérifier aussi `AdventOperatorMetrics.kt`, les résultats personnels, la course et les autres consommateurs.
- Interface : `apps/web/src/app/pages/advent-test/advent-point-timeline.ts` et sa vue. Conserver les contrats Avent et ne pas altérer les résultats non révélés.
- La médiane de 14 est une compensation décidée par Patrice, pas une réponse réelle ni une modification du barème général.
- Baseline issue de `origin/v2` ; les commits locaux de spécification et de cadrage ont été reportés dans ce worktree.

## Dev Agent Record

### Completion Notes List

- Bonus distinct persisté, motif visible et points intégrés au classement, à la course, au résultat personnel et aux métriques opérateur. Aucune réponse ni attribution réelle ne sont créées.
- Tests API ciblés : 73 réussis ; tests Angular Avent : 270 réussis ; build Angular réussi. La migration a été appliquée sur H2 offline.
- Démonstration mobile filmée dans l'interface réelle avec une réponse API fictive : nom Victor et bonus +14, autres scores fictifs. Elle ne constitue pas un test de bout en bout avec les données de production.
- Patrice a validé la vidéo mobile le 17 décembre 2026 ; les données et le score montrés sont fictifs. La vidéo ne constitue pas une recette sur appareil ni une vérification de bout en bout avec les données de production. Vérifications visuelles et d’accessibilité élargies non réalisées. Le déploiement et l’attribution ciblée en production restent distincts et non réalisés.

### File List

- `ARCH.md`
- `apps/web/src/app/pages/advent-test/advent-point-timeline.ts`
- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberGame.kt`
- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventOperatorMetrics.kt`
- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventTestAnswers.kt`
- `services/api/src/main/resources/db/migration/V105__advent_score_compensations.sql`
- `services/api/src/test/kotlin/com/hatcast/api/advent/AdventMemberGameTest.kt`
- `services/api/src/test/kotlin/com/hatcast/api/advent/AdventMemberPostgresTest.kt`
- `services/api/src/test/kotlin/com/hatcast/api/advent/AdventRankingCalculatorTest.kt`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
