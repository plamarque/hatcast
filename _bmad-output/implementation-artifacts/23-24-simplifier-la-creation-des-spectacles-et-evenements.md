---
feature_branch: feat/23-24-simplifier-la-creation-des-spectacles-et-evenements
baseline_commit: 968e986c7322760c820dbb869c3884f1405dcdff
---

# Story 23.24 : Simplifier la création des spectacles et événements

Status: done

## Story

En tant qu’**organisateur**, je veux créer un spectacle ou un événement avec les champs adaptés, puis retenir des membres disponibles si nécessaire, afin de gérer l'agenda associatif et ses équipes sans créer de rôle artificiel.

## Acceptance Criteria

Les six critères correspondent à la [story 23.24 de l'epic](../planning-artifacts/association-groups/epics.md#story-2324--simplifier-la-création-des-spectacles-et-événements), au [contrat de configuration](../specs/spec-association-groups/configuration-contract.md) et aux décisions AD-13 à AD-17 de [l'architecture associative](../planning-artifacts/architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md).

1. **Destination et parcours.** Depuis Mon agenda, résoudre les saisons autorisées par `AgendaEventCreationService` ; proposer la destination si plusieurs, puis les parcours Événement et Spectacle (seulement module actif) dans le menu déroulant Material ancré au + et à la commande de création ; réutiliser le menu de destination actuel. Depuis une saison, utiliser cette destination. Si seul Événement est disponible, ouvrir directement son formulaire. Recontrôler la saison, les droits et le module sur entrée directe et écriture. Restaurer les filtres et la position du calendrier ainsi que la vue de saison au retour.
2. **Formulaires.** Réutiliser la page et la logique communes de l'éditeur de 23.19. Spectacle propose les formats actifs, rôles, effectifs, billetterie et publication publique selon les règles existantes. Événement propose le standard sans type et les types ordinaires actifs, y compris les types historiques ; si aucun type actif, omettre le sélecteur. Toute nouvelle occurrence ordinaire créée par ce parcours a la nature `EVENT` ; les fiches historiques gardent leur nature et leurs règles effectives. Participation indépendante du type et de la nature historique. Titre et date suffisent pour l'information. Champs non applicables ignorés et non bloquants. Maintenir les contrats des anciens clients compatibles.
3. **Choix et modèles.** Créer une fiche informative, une collecte simple ou une collecte de choix. Les types initialisent les modalités, choix et capacités ; permettre de les adapter par occurrence. Sur un événement standard, créer des choix ponctuels même avec catalogue vide. Ajouter, renommer selon les droits existants, ajuster les capacités et retirer un choix inutilisé ; protéger les réponses et affectations. Un nouveau choix reste ponctuel par défaut. Sur un événement typé, présenter une demande explicite « Ajouter aussi au type » uniquement à un administrateur autorisé. Enregistrer ensemble événement, identité du choix et offre du type en transaction ; capacités distinctes pour chaque offre, pas d'effet sur les autres types ni occurrences. Contrôler type actif, appartenance et droits côté serveur, y compris concurrence et annulation. Formats de spectacle et besoins adaptés dans le catalogue de scène existant.
4. **Collecte seule.** Tester Dispo, Pas dispo et Non renseigné, compte distinct, choix multiples et proxy. Afficher en tête de l’onglet Dispos partagé le résumé des trois compteurs (Dispo, Pas dispo, Sans réponse), pour les spectacles comme les événements ; compter les personnes distinctes et réutiliser la sémantique de participation. Conserver intégralement le sondage, les jauges, les avatars, les commandes proxy et les relances existantes. Pour les événements simples et avec souhaits sans équipe active, conserver l'accès aux réponses sans affectation ni confirmation ni alerte d'équipe/vacance. Maintenir les comportements historiques des sondages datés et ateliers.
5. **Équipe sans choix.** Sur une collecte simple, permettre à l'organisateur habilité d'activer explicitement une équipe de N places, puis de sélectionner manuellement des disponibles uniques. Cas de référence : 20 disponibles, 12 places, rejet d'une treizième affectation concurrente et d'un candidat devenu indisponible. Persister une capacité globale indépendante du catalogue ; vérifier sous verrou de la transaction d'affectation. Réutiliser l'équipe, le brouillon, la validation et la confirmation existants. Maintenir la protection des engagements en cours de modification et préserver les souhaits/réponses simples.
6. **Régression et isolation.** Recette d'un événement sur plusieurs jours, d'un atelier avec deux choix et d'un cabaret. Maintenir les types/clés, natures historiques, souhaits, compositions, droits, liens/publication, audit, catégories et chances. Pas d'extension de tirage aux événements ordinaires ; préserver l'aide de répartition existante des ateliers. La sélection simple reste manuelle. Vérifier deux associations et plusieurs saisons.

**Couverture produit :** CAP-1, CAP-5, CAP-9 à CAP-11 ; AD-13 à AD-17 ; UX-DR11, UX-1 à UX-3 et UX-6.

## Acceptance Criteria — Material 3 (UI)

- **M3-1** Réutiliser boutons, sélecteurs, radios/cases et champs Material, app bar et panneau du formulaire existants ; `MatDialog`/`mat-menu` selon le choix validé, fermeture standard.
- **M3-2** Couleurs et typographie des tokens `--mat-sys-*`, sémantique existante des réponses et affectations ; thèmes clair et sombre.
- **M3-3** À 320–480 px, champs et commandes lisibles, cibles 48 px, labels accessibles en français ; pas de débordement ; ordre de focus, retour au calendrier et erreurs annoncées.
- **M3-4** Conserver la navigation existante et son contexte ; aucun nouveau chrome global.
- **M3-5** Parcourir la [checklist M3](../../docs/v2/technical/FRONTEND_UI.md) et la [baseline Dispos](../planning-artifacts/ux-design-dispos-poll-as-built-2026-06-09.md), vérifier clavier et tactile, documenter les écarts. Tester téléphone et ordinateur en clair et sombre.

## Tasks / Subtasks

- [x] Valider avec Patrice la proposition visuelle haute fidélité dérivée des écrans rendus par l’application (AC 1–5, M3-1 à M3-4).
- [x] Relier les deux entrées de création à la sélection du parcours, préserver le contexte, sécuriser l'accès direct (AC 1–2, M3-1–4).
- [x] Spécialiser le formulaire partagé ; standard/type, format, participation, modes et champs conditionnels ; conserver l'édition historique (AC 2–3, M3-1–3).
- [x] Étendre le contrat événement et les services de catalogue pour l'intention d'ajout au type avec identité et capacité indépendantes ; conserver les contrats API et audit (AC 3, 6).
- [x] Ajouter la capacité globale et activation explicite de l'équipe pour les disponibilités simples ; vérifier le cycle d'affectation, validation, confirmation, enrichissements, compteurs, projections et notifications (AC 4–5).
- [x] Mettre à jour SPEC/DOMAIN/ARCH et OpenAPI sur les comportements effectivement livrés ; documenter les migrations additives et la compatibilité des anciennes PWA (AC 2–6).
- [x] Tests ciblés Angular et API, fixtures historiques ; `npm run test` et `./gradlew test` ; E2E isolé pour les scénarios AC 1–6, puis recette vidéo à partir du worktree offline (M3-5). Vérifications avant/après des réponses, engagements et chances.

## Dev Notes

### Acquis et stratégie d'implémentation

- Le checkout est issu de `v2` locale au commit ci-dessus ; 23.23 a été intégrée localement par `fe8f3834`. Le tracker la marque done. Le bootstrap BMad 6.12.0 est vérifié. Le contrôleur `story-branch.sh assert` confirme branche et runtime, mais ne restitue pas de baseline depuis `origin/v2` pour cette branche issue du checkout local ; le SHA de départ a été observé directement avant création.
- `apps/web/src/app/core/agenda/agenda-event-creation.service.ts` résout et revalide les destinations ; `user-agenda.ts` garde le contexte et `season-home.ts` mène au même `event-form-page`. Le choix Spectacle/Événement doit se placer après la résolution. Un module désactivé doit être respecté même si les formats survivent en base.
- `apps/web/src/app/pages/season-home/event-form-page.ts`, `event-form-dialog.ts` et leurs templates/specs constituent l'éditeur partagé. Le sélecteur « Activité » propose encore les natures historiques : le remplacer dans le seul parcours création, avec une sélection de type uniforme et le maintien de la nature d'édition historique. Les contrôles de date, lieu, description, publication et le formulaire de souhaits existent déjà. `EventFormDialog` a un indicateur `reusable` pour les nouveaux souhaits, à distinguer de l'intention explicite d'ajout au type et des capacités propres à chaque offre. En création, alimenter les besoins du modèle ; en édition, éviter la réinitialisation implicite lors du changement de type.
- `services/api/src/main/kotlin/com/hatcast/api/event/EventService.kt`, `dto/EventDtos.kt`, `GroupEventTypeCatalog.kt`, `GroupEventTypeController.kt`, `role/GroupRoleCatalogService.kt` : réutiliser les contrôles d'appartenance, les identités de choix et le verrou de catalogue. Aujourd'hui `EVENT` est accepté et les souhaits ponctuels sont pris en charge ; le serveur exige au moins un choix pour la collecte de souhaits. L'extension d'ajout au type doit être atomique avec sauvegarde, sans créer deux clés, y compris en update. L'absence de type est déjà représentée par le contrat standard historique (`DEFAULT_LEGACY`), sans nouvelle définition de catalogue.
- `event-equipe-tab`, `CompositionSlotAssignmentService`, `CompositionLifecycleEnrichmentService` et `EventDrawEligibility` gèrent l'activation/affectation des équipes d'atelier, les contrôles de candidats et les projections. Examiner les usages de `manualSelection`, `rolePoll`, `roleSlots` et `participationMode` dans les lecteurs et écrivains. La disponibilité simple active exige un plafond global propre à la fiche, et ne doit pas introduire un rôle artificiel ni faire basculer le calcul des chances. Tester aussi le passage collecte → équipe avec réponses déjà présentes et refus d'une écriture incompatible d'ancien client.
- Retour de Patrice : remplacer l’écran intermédiaire par un menu déroulant Material depuis les entrées de création. Réutiliser à l’identique la disposition, les champs et composants du formulaire pleine page actuel. Le standard propose « Demander les disponibilités » désactivé par défaut, puis ajout facultatif de choix ; les types préremplissent les valeurs. Étendre l’onglet Dispos partagé d’un résumé compact des personnes distinctes par statut, spectacle et événement. Conserver la liste et ses interactions existantes ; proposer « Constituer une équipe » dans le menu d’actions existant de l’événement pour une collecte simple, puis une saisie Material du nombre de places. La liste Dispos reste commune et l’équipe devient accessible après activation. Le parcours de sélection s’appuie sur Équipe. Les ajustements sont montrés sur des captures du rendu réel avant modification substantielle. Pour Spectacle, garder le formulaire pleine page actuel et renommer le sélecteur « Format de spectacle » ; réutiliser les contrôles de besoins d’`EventTypeRolesDialog` (depuis Équipe), y compris l’adaptation des besoins au spectacle, en privilégiant la factorisation du rendu et des règles existants.

### Hors périmètre

23.25 porte les sondages autonomes. 23.26 porte la généralisation des aides à la constitution, du tirage et de la répartition, la confirmation facultative et le nouvel état SELECTED. Conserver les sondages datés et la répartition des ateliers existants. 23.24 réutilise le parcours de validation et confirmation actuel.

### Dependencies

| Story | Status | Relationship |
|---|---|---|
| 23.10–23.15, 23.17 | done | Agenda, souhaits, équipe et répartition |
| 23.19, 23.22 | done | Éditeur pleine page, création depuis Mon agenda |
| 23.23 | done | Module, catalogue générique, identité choisie et capacités |
| 23.25, 23.26 | backlog | Périmètres distincts |

## Dev Agent Record

### Agent Model Used

Codex

### Completion Notes List

- Préparation de la story sur branche dédiée et proposition visuelle à valider. Après le retour de Patrice, démarrage de la stack offline sur ce seul worktree et captures Chromium des vrais composants Angular. Les différences sont des simulations temporaires du DOM (menu Material, libellé/visibilité du type, intention d’ajout au type, résumé Dispos) ; aucun changement de code applicatif. Les 20 réponses disponibles, 3 indisponibles et 9 sans réponse sont issues d’une fiche fictive de la base seed H2, les compteurs du cabaret existant de ses données seed.
- Patrice a validé expressément la proposition révisée (menu déroulant, éditeur et onglet Dispos existants). Les deux entrées passent le genre de création sur la même route pleine page ; le formulaire réutilise également le dialogue de besoins du spectacle pour adapter ses effectifs. Les options historiques restent comprises par le serveur et les occurrences éditées conservent leurs données.
- Ajout au type sous verrou du catalogue dans la transaction de la fiche. Le nouveau choix porte une identité unique, avec capacités événement et type indépendantes. La création et la modification utilisent le même contrat. Nouveaux tests API pour la création, la modification, l'autorisation administrateur et l'indépendance des occurrences antérieures.
- V118 ajoute un plafond global indépendant du catalogue pour une équipe activée explicitement depuis la disponibilité simple publiée. Les slots utilisent un discriminant interne, absent des offres de choix. Les vérifications de disponibilité, d'unicité et de capacité sont verrouillées et réutilisent le cycle de validation/confirmation existant. Le test API exerce 20 candidats, le plafond de 12, la concurrence et le vote devenu indisponible. La recette offline a sélectionné effectivement 12 des 20 disponibles dans l'onglet Équipe existant.
- Suite Angular complète : 2 519 tests / 212 fichiers passés ; après les derniers ajustements, 87 tests ciblés de formulaire et 256 tests ciblés des composants partagés passés. E2E isolé avec attestation 23.24 réussie (3 tests incl. authentification), puis régression 23.19, 23.22 et 23.24 (6 tests passés). Une première exécution E2E a échoué sur un helper CSRF réservé au staging ; elle a été corrigée et la recette est passée. Une exécution API complète a été interrompue après interférence des classes Gradle avec un démarrage E2E concurrent ; la relance exclusive complète réussit (1 551 tests recensés dont 1 532 exécutés avec succès et 19 ignorés, zéro échec et zéro erreur).
- Recette vidéo enregistrée à partir de la stack H2 isolée, thème sombre mobile (390 × 844) et thème clair ordinateur (1280 × 850) : événement standard, collectes et équipe validée de 12, événement typé avec ajout explicite et capacités distinctes, création spectacle et formulaire public préexistant. Les comptes et réponses sont fictifs. Le libellé du sélecteur de personne sans choix est devenu « Choisir une personne » après le premier enregistrement mobile. Emulation Chromium ; aucune recette sur téléphone physique.
- Revue M3 : menu Material, sélecteurs/champs de l’éditeur existant, checkbox explicite, dialogue de capacité avec cible tactile et dismiss standard, résumé utilisant les tokens de participation et le texte de statut. Navigation existante et onglet sondage (jauges, avatars, proxy et relance) conservés. Le clavier, le retour agenda et l'absence de débordement à 390 px dans les scénarios E2E ont été exercés. Pas de dérogation volontaire.

- Retour de Patrice sur les vidéos : BUG-262 (zone Équipe tronquée) et BUG-263 (dates et heures du formulaire public dissociées). Le panneau Material du détail suit désormais la hauteur naturelle de son contenu. Le dialogue de publication utilise la même ligne date et heure que l’éditeur interne, avec heure obligatoire, sans modifier la conversion en heure de Paris. Recette H2 filmée à 390 px avec 12 places, retrait/réaffectation et retour depuis Dispos ; date et heure alignées dans l’éditeur et la publication. 269 tests Angular ciblés et 4 tests E2E isolés (dont authentification) passés. La régression E2E vérifie la hauteur pour les 12 affectations et la ligne de date et heure en publication aux largeurs 320, 390 et 1280 px.

- 23 décembre : sur demande de Patrice, le dialogue public porte le titre « Informations pour le site public » (BUG-263). La recette vidéo mobile à 390 px montre l’action Modifier depuis la fiche, l’éditeur pleine page, la modification de l’heure, du lieu et de la description, l’enregistrement et la vérification à la réouverture, puis le dialogue de publication identifié explicitement. Les 88 tests ciblés Angular du formulaire et de la page et les 4 tests Playwright sont passés ; le scénario spectacle vérifie aussi le titre public et le nouvel horaire après sauvegarde.

- 23 décembre : Patrice a validé les recettes vidéo finales et demandé la clôture locale. Les références BUG-262 et BUG-263 ont été attribuées après vérification des nouveaux numéros sur v2. Reprise sans conflit de v2 au commit `4da54d4f`, y compris le correctif RC2 BUG-261. Vérification finale sur le code combiné : 54 tests API ciblés réussis (37 EventController et 17 TroupeCreation) et 7 tests Playwright réussis (projets 23.19, 23.22 et 23.24, préparation comprise).

### File List

- `ARCH.md`
- `DOMAIN.md`
- `ISSUES.md`
- `SPEC.md`
- `_bmad-output/implementation-artifacts/23-24-simplifier-la-creation-des-spectacles-et-evenements.md`
- `_bmad-output/implementation-artifacts/e2e-evidence/23-24-simplifier-la-creation-des-spectacles-et-evenements.json`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `apps/web/e2e/story-23-19-event-form-page.spec.ts`
- `apps/web/e2e/story-23-22-agenda-event-creation.spec.ts`
- `apps/web/e2e/story-23-24-simplified-event-creation.spec.ts`
- `apps/web/playwright.config.ts`
- `apps/web/src/app/core/agenda/agenda-event-creation.service.ts`
- `apps/web/src/app/core/agenda/user-agenda-api.service.ts`
- `apps/web/src/app/core/events/event-api.service.ts`
- `apps/web/src/app/pages/event-detail/event-detail.html`
- `apps/web/src/app/pages/event-detail/event-detail.scss`
- `apps/web/src/app/pages/event-detail/event-detail.spec.ts`
- `apps/web/src/app/pages/event-detail/event-detail.ts`
- `apps/web/src/app/pages/event-detail/event-equipe-tab.ts`
- `apps/web/src/app/pages/event-detail/event-infos-tab.html`
- `apps/web/src/app/pages/event-detail/event-infos-tab.ts`
- `apps/web/src/app/pages/event-detail/event-type-roles-dialog.html`
- `apps/web/src/app/pages/event-detail/event-type-roles-dialog.ts`
- `apps/web/src/app/pages/event-detail/simple-team-capacity-dialog.ts`
- `apps/web/src/app/pages/season-home/event-form-dialog.html`
- `apps/web/src/app/pages/season-home/event-form-dialog.spec.ts`
- `apps/web/src/app/pages/season-home/event-form-dialog.ts`
- `apps/web/src/app/pages/season-home/event-form-page.spec.ts`
- `apps/web/src/app/pages/season-home/event-form-page.ts`
- `apps/web/src/app/pages/season-home/season-home.spec.ts`
- `apps/web/src/app/pages/season-home/season-home.ts`
- `apps/web/src/app/pages/user-agenda/user-agenda.html`
- `apps/web/src/app/pages/user-agenda/user-agenda.spec.ts`
- `apps/web/src/app/pages/user-agenda/user-agenda.ts`
- `apps/web/src/app/shared/availability/event-dispos-tab.html`
- `apps/web/src/app/shared/availability/event-dispos-tab.scss`
- `apps/web/src/app/shared/availability/event-dispos-tab.ts`
- `apps/web/src/app/shared/composition/composition-slot-picker-dialog.html`
- `apps/web/src/app/shared/event-roles/event-roles.ts`
- `apps/web/src/app/shared/participation/agenda-event-card.html`
- `apps/web/src/app/shared/participation/agenda-event-card.ts`
- `docs/v2/migration/group-role-catalogs.md`
- `services/api/openapi/events.yaml`
- `services/api/openapi/me-agenda.yaml`
- `services/api/src/main/kotlin/com/hatcast/api/agenda/UserAgendaRepository.kt`
- `services/api/src/main/kotlin/com/hatcast/api/agenda/dto/UserAgendaDtos.kt`
- `services/api/src/main/kotlin/com/hatcast/api/composition/CompositionDeclineRestoreService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/composition/CompositionLifecycleEnrichmentService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/composition/CompositionParticipationService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/composition/CompositionService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/composition/CompositionSlotAssignmentService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/composition/WorkshopSelection.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventController.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventDrawEligibility.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventEntity.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventPageService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/dto/EventDtos.kt`
- `services/api/src/main/kotlin/com/hatcast/api/role/GroupRoleCatalogService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/role/RoleLabels.kt`
- `services/api/src/main/resources/db/migration/V118__simple_event_team_capacity.sql`
- `services/api/src/test/kotlin/com/hatcast/api/event/EventControllerIntegrationTest.kt`


### Change Log

- 2026-12-22 – Préparation à partir du cadrage révisé ; Patrice a validé la proposition haute fidélité après demande du menu déroulant, de la réutilisation des écrans et du résumé commun des disponibilités.
- 2026-12-22 – Implémentation de la création spécialisée et de la sélection simple, tests de régression et vidéos locales ; vérifications Angular, API et E2E réussies ; recette vidéo prête pour revue.
- 2026-12-22 – Correctifs visuels suite au retour vidéo de Patrice (BUG-262, BUG-263).
- 2026-12-23 – Titre explicite du dialogue de publication, recette de modification pleine page du spectacle, validation de Patrice et clôture locale.

### Validation create-story

- [x] AC métier numérotés et sourcés
- [x] Section Material 3 complète
- [x] Tasks référencent les AC
- [x] Fichiers et comportement existants identifiés
- [x] Tests Angular et API prévus
