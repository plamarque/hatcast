---
feature_branch: feat/25-37-jouer-a-l-avent-hors-classement-comme-externe
baseline_commit: 6fd05d5f0fa0a04fe34970eb1922fd79cb6d859f
---

# Story 25.37 — Jouer à l’Avent hors classement avec le rôle Externe

Status: done

## Story

En tant qu’invité actif de La Malice avec le rôle **Externe**,  
je veux jouer au quiz de l’Avent hors classement,  
afin de découvrir les lutins et leurs anecdotes tout en gardant mon rôle Externe.

## Acceptance Criteria

1. **Accès.** Un compte connecté dont l’invitation Externe à La Malice est devenue active peut trouver et ouvrir le calendrier de l’Avent depuis son parcours invité, ou via un lien direct. Une invitation en attente ou un accès révoqué ne donne accès à aucun contenu. Une appartenance à une autre troupe ne suffit pas.
2. **Jeu et révélation.** L’invité peut ouvrir les cases publiées, répondre et retrouver ses résultats personnels et les anecdotes aux mêmes dates que les autres joueurs. Les règles de confirmation, de réponse tardive, de révélation et de confidentialité restent applicables, y compris via API.
3. **Hors classement.** Le parcours indique clairement avant la première réponse que la participation est hors classement. Les réponses d’un invité Externe ne lui attribuent ni score classé, ni rang, ni place au podium ou dans la course des traîneaux. Elles ne modifient ni les rangs ni les départages des autres joueurs. Vérifier aussi le classement final et la chronologie des points.
4. **Droits HatCast.** Le rôle Externe est conservé. L’autorisation s’applique aux opérations du parcours Avent et laisse les droits habituels de l’invité dans HatCast et les permissions d’édition, d’aperçu et de test de l’Avent inchangés.

**Couverture produit** — Demande de Patrice du 13 décembre 2026 et extension du [parcours membre et des liens directs](../../SPEC.md#parcours-membre-avent). Les [règles du calendrier](../../DOMAIN.md) continuent de s’appliquer.

## Acceptance Criteria — Material 3 (UI)

- **M3-1 et M3-2.** Réutiliser les contrôles d’entrée existants et les composants Angular Material appropriés. Dans le quiz, employer les tokens isolés de l’Avent selon [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md) et [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md).
- **M3-3 et M3-5.** Vérifier l’entrée et la mention hors classement sur mobile et desktop, avec navigation au clavier, focus visible, contrastes et mouvement réduit. Prévoir des cibles tactiles d’au moins 44 × 44 px dans l’Avent et suivre la [checklist frontend](../../docs/v2/technical/FRONTEND_UI.md) et la [stratégie d’isolation visuelle](../test-artifacts/test-design-advent-visual-isolation.md).

## Tasks / Subtasks

- [ ] **API (AC 1 à 4)** — Adapter l’autorisation propre à l’Avent et couvrir accès, réponses, révélation et projections du classement. Tester les invitations actives, en attente ou révoquées, les autres troupes et la régression membre avec les suites API Gradle (`./gradlew test`).
- [ ] **Web (AC 1 et 3, M3-1 à M3-5 applicables)** — Donner accès au calendrier depuis le parcours invité et rendre le statut hors classement perceptible. Vérifier l’entrée, les liens directs et la régression membre dans les suites web (`npm run test`) et navigateur.
- [ ] **Documentation (AC 1 à 4)** — Mettre à jour la spécification du parcours et les règles de classement lors de l’implémentation.

## Dev Notes

- Réutiliser le parcours [AdventMemberController](../../services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberController.kt), le filtre de classement dans [AdventMemberGame](../../services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberGame.kt) et le [hub de troupe](../../apps/web/src/app/pages/troupe-hub/troupe-hub.ts). Conserver le contrôle commun des droits dans [TroupeMembershipService](../../services/api/src/main/kotlin/com/hatcast/api/troupe/TroupeMembershipService.kt).
- À préciser avant mise en œuvre si nécessaire pour les surfaces concernées : comptage des réponses externes dans les votes agrégés, éligibilité aux rappels Avent et effet d’un changement ultérieur de rôle sur les réponses déjà enregistrées.

## Dev Agent Record

### Change Log

- 2026-12-13 — Story capturée au backlog.

- 2026-12-14 — Recette locale validée par Patrice et vérifications relancées après intégration du quiz de Noël à huit associations.
