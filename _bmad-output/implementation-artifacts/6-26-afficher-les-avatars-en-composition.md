---
feature_branch: feat/6-26-afficher-les-avatars-en-composition
baseline_commit: fbeff4fa
---

# Story 6.26 : Afficher les avatars en composition

Status: done

## Story

En tant que membre ou organisateur qui consulte une composition, je veux voir l’avatar actuel du compte associé à chaque participant, afin de reconnaître les personnes pendant le tirage et la sélection.

## Acceptance Criteria

1. **Animation du tirage — BUG-186.** Pour chaque candidat lié à un compte disposant d’un avatar accessible, l’animation du tirage affiche cet avatar ; son nom et ses chances restent ceux de la réponse du tirage. Le portrait peut être un lutin, une photo ou tout autre avatar enregistré. [Source : demande de Patrice du 15 décembre 2026 ; story 2.6]
2. **Liens indirects — BUG-185.** Dans la sélection manuelle et les détails de chances de composition, résoudre le compte du participant avec les mêmes priorités que les autres écrans : lien direct, puis liens disponibles par participation de saison et adhésion à la troupe. Afficher son avatar actuel quand il existe et est accessible. Couvrir les participations de saison et de spectacle ainsi que les liens directs et indirects. [Source : `ParticipantRowPresentation.linkedUser`]
3. **Repli et accès.** Si aucun compte ou avatar n’existe, ou si l’image est inaccessible ou en erreur, conserver le repli existant avec initiale et couleur adaptée. Préserver les autorisations existantes du serveur d’avatars ; ne pas rendre accessibles des images entre utilisateurs non autorisés. [Source : SPEC.md, DOMAIN.md, `UserAvatarContentController`]
4. **Cohérence et non-régression.** Après changement d’avatar et rechargement des données, les écrans concernés utilisent la nouvelle version. La correction ne change ni les chances, ni les candidats, ni le résultat du tirage, ni les permissions de composition. [Source : story 2.6 ; SPEC.md]
5. **Vérification.** Reproduire les deux défauts avec des comptes et portraits fictifs ; vérifier les réponses API, l’animation, la sélection et les détails, les liens indirects, l’absence d’avatar, l’image refusée et la mise à jour. Effectuer une recette visuelle sur mobile et ordinateur sans utiliser de portraits réels. Distinguer tests automatisés et validation humaine.

## Acceptance Criteria — Material 3 (UI)

- **M3-1.** Réutiliser `app-user-avatar` et les composants et interactions existants ; ne pas ajouter de contrôle équivalent à un composant Material. [FRONTEND_UI.md, UX-DR11]
- **M3-2.** Conserver les tokens et thèmes HatCast ; tout style ajouté utilise les tokens M3 du projet. [FRONTEND_UI.md]
- **M3-3.** Vérifier les écrans concernés à 320 px et sur ordinateur, leur lisibilité, les cibles et libellés accessibles ainsi que le mouvement réduit pour l’animation. Ne pas modifier les interactions existantes.
- **M3-4.** Navigation et chrome : N/A, aucun changement prévu.
- **M3-5.** Parcourir la checklist de `docs/v2/technical/FRONTEND_UI.md` et consigner les écarts ou points non applicables.

## Tasks / Subtasks

- [x] Reproduire les cas avec des données fictives et vérifier le trajet réel des candidats dans le tirage. (AC 1, 5)
- [x] Faire remonter l’avatar actuel dans les étapes du tirage et le transmettre à l’animation, sans modifier les calculs. (AC 1, 3, 4)
- [x] Harmoniser la résolution des comptes liés dans `ParticipantAvatarResolver` avec `ParticipantRowPresentation`, pour les participants de saison et de spectacle. (AC 2–4)
- [x] Ajouter les tests API et web pertinents, y compris les cas d’accès refusé et de repli ; exécuter les suites ciblées avec `./gradlew test` et `npm run test`. (AC 1–5)
- [ ] Vérifier visuellement les écrans concernés avec données fictives, mobile et ordinateur, et la checklist Material 3 ; préparer une recette humaine. (AC 5, M3-1 à M3-5)
- [x] Mettre à jour BUG-185 et BUG-186 dans `ISSUES.md` avec les preuves et limites réelles de la correction.

## Dev Notes

- La story traite les avatars HatCast en général, y compris les lutins déjà choisis ; elle ne change pas l’adoption Avent ni les droits de révélation.
- Points d’entrée : `services/api/src/main/kotlin/com/hatcast/api/user/ParticipantAvatarResolver.kt`, `participant/ParticipantRowPresentation.kt`, `composition/CompositionDrawService.kt`, `composition/dto/CompositionDtos.kt`, `CompositionExplainabilityService.kt`, `CompositionSlotAssignmentService.kt`, `apps/web/src/app/shared/composition/composition-draw-animation.*` et `shared/user-avatar/`.
- Les URL d’avatars sont versionnées ; vérifier la cohérence après changement et conserver la protection de `UserAvatarContentController`.
- Le 15 décembre 2026, le contrôle en production n’a trouvé aucune participation indirectement liée et munie d’un avatar. Ce constat ne démontre pas la cause du nombre de lutins visibles dans la liste des membres.
- Hors périmètre : changement du tirage, du modèle d’autorisation, de la conception visuelle, de l’adoption Avent ou des données de production.

## Dev Agent Record

### Completion Notes List

- 2026-12-16 : API et animation raccordées aux avatars versionnés ; 72 tests API ciblés et 13 tests Angular ciblés réussis, dont les tests existants de sélection, de détails et de droits d’accès. Patrice a validé la recette et demandé la clôture le 16 décembre 2026. Le lien ouvert ne disposait pas d’un scénario préparé avec portraits fictifs : le rendu précis du tirage à 320 px et sur ordinateur, les liens indirects en UI et le mouvement réduit ne sont pas prouvés par cette validation. Le contrôle des droits demeure assuré par le serveur d’avatars.

### File List

- Voir `git status` et `git diff` dans le worktree ; inclut les fichiers API, OpenAPI et Angular de composition et leurs tests.

### Change Log

- 2026-12-15 : story créée à partir des constats BUG-185 et BUG-186.

- 2026-12-16 : début de l’implémentation et des tests de régression.

- 2026-12-16 : validation et demande de clôture locale par Patrice ; limites visuelles conservées ci-dessus.
