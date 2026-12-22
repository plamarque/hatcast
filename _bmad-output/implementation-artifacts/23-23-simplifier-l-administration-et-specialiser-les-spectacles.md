---
feature_branch: feat/23-23-simplifier-l-administration-et-specialiser-les-spectacles
baseline_commit: ff0c18ad27b9a60d49845544097a4d008cccbd97
---

# Story 23.23 : Simplifier l’administration et spécialiser les spectacles

Status: done

## Story

En tant qu’administrateur d’association ou de troupe, je veux préparer les activités de mon groupe et choisir d’activer les fonctions de spectacle, afin de configurer un atelier avec ses choix et ses places sans gérer un catalogue de rôles de scène.

## Acceptance Criteria

1. **Profil de création.** Étant donné la création autorisée d’un groupe, lorsque je choisis « Association » ou « Troupe de spectacle », le serveur initialise respectivement Spectacles désactivé ou activé. Les fonctionnalités ordinaires sont disponibles dans les deux cas. Les troupes existantes, notamment La Malice, gardent le module actif, leur identité, leurs formats, rôles, réglages et historiques. Une création par un ancien client sans profil conserve le comportement de création antérieur. [Épic 23.23, CAP-1/9, AD-9/15]
2. **Module réversible.** Étant donné un administrateur autorisé, lorsque je bascule le switch Spectacles directement dans les paramètres, une confirmation explique l’effet d’une désactivation sur les créations futures. Le switch est la seule commande du module dans cette navigation. Activé, il déploie les réglages spécialisés sous lui ; désactivé, aucune sous-rubrique Spectacles n’est affichée. Le serveur refuse dès lors une nouvelle création SHOW et les mutations des réglages/catalogues spécialisés, y compris via API, URL directe et session restée ouverte. Le menu s’adapte, même en cas de lien direct obsolète. Les événements ordinaires, fiches et liens publics existants, réponses, affectations et engagements restent utilisables avec leurs droits et règles effectives. Réactiver restitue la configuration et les accès spécialisés. Un organisateur non administrateur ne peut pas basculer le module. Conserver l’autorité existante de l’administrateur plateforme. [CAP-9, AD-9/14/15]
3. **Catalogues spécialisés.** Étant donné une troupe avec Spectacles actif, distinguer Formats de spectacle, Rôles de spectacle et Types d’événements ordinaires. Un format réutilise les rôles du catalogue spectacle et leurs effectifs habituels. Les événements ordinaires sont une fonctionnalité native, toujours active. Le modèle standard « Événement » (sans type personnalisé) existe même lorsque le catalogue des types est vide ; il n’est ni éditable ni archivable en tant que type du catalogue. Un type ordinaire peut être créé sans choix, ou définir par exemple un atelier avec Groupe 1 (15) et Groupe 2 (15), directement depuis l’éditeur de type, sans ajouter de rôle de spectacle. Le formulaire d’administration des types ordinaires ne demande aucune nature d’activité. Toute création ou édition d’un type ordinaire utilise la nature technique générique `EVENT` ; les occurrences historiques conservent leur nature, leurs identités, leurs choix et leur comportement. Les catégories restent disponibles indépendamment du module/tirage. Renommer ou archiver une définition conserve les références existantes ; une définition archivée ne peut être proposée comme nouveau besoin. Les liens directs existants vers types, rôles, catégories et réglages du tirage restent résolubles selon les droits et le module. [CAP-4/5/9, AD-2/3/5/9]
4. **Réutilisation explicite.** Étant donné un choix d’un autre type de la même association, lorsque je le reprends explicitement, sa clé reste identique et sa capacité est propre au nouveau type. « Créer un choix » génère une identité nouvelle, même lorsque le libellé existe dans un autre type. Les homonymes ambigus au sein d’une même offre restent refusés. Aucun lien par rapprochement de chaînes. Le serveur valide l’appartenance, l’état archivé et le périmètre de la référence ; aucune référence étrangère, ponctuelle réservée à un événement ou de scène ne peut être utilisée comme nouveau choix partagé. L’écriture du choix et de l’offre est atomique ; modifier une capacité ne change pas les autres offres, ni les offres déjà publiées. Préserver les réponses et affectations référencées. [CAP-4/5, AD-2/3/5/14/15]
5. **Vocabulaire.** Étant donné une association ou troupe, employer Association/Troupe pour l’identité de groupe et Événement/Type/Choix/Sélection ou Spectacle/Format/Rôle/Composition selon la nature de chaque fiche, dans les écrans, menus, formulaires, aides, validations, erreurs, notifications et noms accessibles. Dans les vues agrégées les actions communes utilisent le vocabulaire général. Tester un cabaret et un atelier de la même troupe puis deux groupes de profils distincts. Préserver Saison, Dispos, Équipe, identité du groupe, contenus saisis et instantanés d’audit. [CAP-1/2/9, AD-10, glossaire]
6. **Compatibilité démontrée.** Avant conversion, inventorier les définitions et leurs références (types/natures, rôles/choix, offres, réponses, affectations, préférences y compris wildcard, catégories, statistiques et chances). Comparer fixture de référence avant/après, notamment cabaret, `deplacement`, ancien sondage, atelier et entraînement à créneaux, choix réutilisé et choix ponctuel. Aucun changement de clé historique, de périmètre d’équité ou de règle effective induit par la bascule ou la nouvelle présentation. Les données utilisées conjointement par un ancien type générique et un spectacle doivent conserver leur identité et sens dans chaque historique. Documenter la compatibilité des REST/PWA antérieurs et la stratégie de retour arrière ; démontrer absence de perte par ancien client sur les nouveaux champs ou empêcher explicitement la transition mixte incompatible. [AD-2/5/7/9/14/15]

**Couverture produit** — [Épic 23.23](../planning-artifacts/association-groups/epics.md#story-2323--simplifier-ladministration-et-spécialiser-les-spectacles), [SPEC association](../specs/spec-association-groups/SPEC.md), [Glossaire](../specs/spec-association-groups/glossary.md), [Contrat de configuration](../specs/spec-association-groups/configuration-contract.md), [AD-2 à AD-5, AD-9, AD-10, AD-14 et AD-15](../planning-artifacts/architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md). UX-1, UX-2, UX-5 et UX-DR11.

## Acceptance Criteria — Material 3 (UI)

- **M3-1. Composants Material** — réutiliser MatDialog, mat-radio-group, mat-slide-toggle, mat-form-field, mat-list, mat-icon-button, mat-menu et boutons Material pour la création, la bascule et la gestion des catalogues. Les actions d'édition et d'archivage gardent des noms accessibles. Reprendre le dialogue de confirmation et les conventions de fermeture communs.
- **M3-2. Tokens & thème** — `--mat-sys-*`, palette violet et typographie Roboto existantes. Vérifier thèmes clair/sombre et la distinction des états sans couleur seule.
- **M3-3. Mobile & tactile** — à 320–480 px et en paysage, pas de défilement horizontal ni recouvrement, cibles 48 × 48 dp, focus visible, noms français pour icônes et bascule, champs/capacités et messages longs lisibles ; ordre de lecture cohérent.
- **M3-4. Navigation** — conserver chrome membre, nom/logo et rail de bureau ; navigation des paramètres adaptée au téléphone et au bureau. Retour à la liste et focus après enregistrement/annulation. Si une barre d'onglets subsiste, appliquer [ux-design-pill-tab-bar.md](../planning-artifacts/ux-design-pill-tab-bar.md).
- **M3-5. Revue** — parcourir [FRONTEND_UI.md](../../docs/v2/technical/FRONTEND_UI.md) et [ux-design-dialog-patterns.md](../planning-artifacts/ux-design-dialog-patterns.md). Recette en vidéo des parcours validés avant review, émulation téléphone et bureau, thèmes clair/sombre.

## Tasks / Subtasks

- [x] Vérifier base, branche, tracker, stories intégrées et spécification de référence (AC 1–6).
- [x] Valider avec Patrice le parcours visuel de création, paramètres, bascule et catalogues (AC 1–5, M3-1–5). La proposition ci-dessous est à valider avant les changements substantiels d'interface.
- [x] Inventorier les références historiques et décider un modèle de transition additive, couverture des anciens clients et rollback ; produire cas de comparaison reproductibles (AC 6).
- [x] Ajouter profil de création et état réversible du module avec défaut historique, DTO, persistance, autorisation transactionnelle, audit approprié, lecture ancienne et droits côté serveur (AC 1–2, 6).
- [x] Séparer les API/consommateurs de rôles et de choix ; préserver les clés des usages existants, isoler les références et capacités de chaque offre, rendre la reprise explicite atomique, préserver les besoins en cours (AC 3–4, 6).
- [x] Adapter création de groupe et administration des paramètres, liens directs, listes et formulaires, menu de création actuel et garde serveur ; préserver le parcours d'édition des fiches existantes (AC 1–4, M3-1–5).
- [x] Résoudre les libellés selon association et nature dans les surfaces concernées et consommateurs communs, notamment messages et notifications (AC 5–6).
- [x] Retirer le sélecteur de nature du catalogue ordinaire, introduire `EVENT` et vérifier la compatibilité des types et occurrences historiques (AC 3, 5–6).
- [x] Actualiser SPEC/DOMAIN/ARCH concernés et documenter la transition ; garder les 11 documents de cadrage validés distincts des changements de réalisation (AC 6).
- [x] Exécuter `npm run test` (web), `./gradlew test` (API), tests migration/catalogues/permissions/compatibilité, E2E isolé et comparaison de référence (AC 1–6).
- [x] Recette vidéo par l’agent via stack locale `./scripts/start-dev.sh --offline`, avec Association et La Malice fictive sur H2, cas d’accès direct et désactivation/réactivation, M3 (AC 1–6).

## Dev Notes

### Product and UX rules

Proposition révisée après les retours de Patrice : création via deux profils avec exemples explicites. Dans Paramètres, accueil par sections « Association/Troupe », « Événements » (Types d’événements, catégories communes) et « Spectacles ». Un switch placé à côté du titre « Spectacles » ouvre ou masque directement ses seules sous-rubriques (Formats, Rôles, réglages de composition/tirage). Le catalogue des types présente le modèle standard (sans type personnalisé) toujours disponible, suivi des types personnalisés. À la création d’un événement (23.24), lorsque le catalogue des types actifs est vide, ouvrir directement les champs standard, sans sélecteur de type. Dès qu’il existe au moins un type personnalisé actif, proposer un choix explicite entre « Événement standard » et les types disponibles ; l’option standard doit toujours fonctionner. Cette présentation n’ajoute pas de clé fictive de type en base et conserve l’absence de type du contrat produit. L’événement standard conserve l’ajout direct de choix ponctuels et de capacités dans l’éditeur 23.24, même en l’absence de type personnalisé. Un événement typé peut compléter ou adapter le modèle dans sa propre offre. Un nouveau choix est ponctuel par défaut ; un administrateur autorisé peut demander de l’ajouter également au type sélectionné lors de l’enregistrement de la fiche. La même identité est conservée, les capacités sont propres aux deux offres, aucune autre occurrence n’est modifiée. Ce parcours 23.24 utilisera le contrat d’identité et d’autorisation préparé en 23.23. Sur téléphone, liste de destinations suivie d’une page de réglages ; sur bureau, même navigation en colonne et contenu adjacent. L’éditeur d’un type propose « Créer un choix » et « Reprendre un choix existant ». Le sélecteur indique le type source pour dissiper les homonymies ; le champ capacité appartient à la ligne du type édité. Exemple fictif : Atelier du mardi reprend Groupe 1 dans Atelier du samedi avec 12 places contre 15 initialement. Une édition du libellé d’un choix partagé prévoit une indication des types concernés. Les détails d'implémentation UI seront ajustés à la validation de Patrice.

Après la recette de Patrice, le catalogue ordinaire est plat et les types nouveaux ou modifiés sont génériques (`EVENT`). Les natures historiques Atelier, Stage, Annonce restent prises en charge pour les fiches et les anciens clients. La nature Spectacle reste spécialisée. Le choix du mode de participation et la prise en charge complète du formulaire générique relèvent de 23.24.

### Existing implementation and guardrails

| Concern | Existing source and implementation constraint |
|---|---|
| Group creation, rights | [TroupeEntity](../../services/api/src/main/kotlin/com/hatcast/api/troupe/TroupeEntity.kt), `TroupeService`, `TroupeController`, `TroupeDtos`, `TroupeAccessService`; reuse existing organization IDs, slugs, membership and permissions. |
| Event type catalog | [GroupEventTypeCatalog](../../services/api/src/main/kotlin/com/hatcast/api/event/GroupEventTypeCatalog.kt), `GroupEventTypeController`: currently one persisted catalog with nature and `roleSlots` keyed by identity; exploit nature for specialized presentation, preserve existing type keys and archive semantics. |
| Role definitions | [GroupRoleCatalog](../../services/api/src/main/kotlin/com/hatcast/api/role/GroupRoleCatalog.kt), `GroupRoleCatalogService`: currently one group-owned catalog with `wishEventId` for punctual wishes; explicitly reusable wishes are group-wide today. Inventory show and generic usage before partitioning. Keep historical resolution, reject inappropriate new references. No label matching for migration. |
| Capacity and history | `EventRoleSlots`, `RoleSlotsJsonConverter`, event/availability/composition services and event-level persisted needs. Keep copied offers, optional-capacity semantics, identity and historical evidence. Preserve show-only equity and generic reporting from 23.13–17. |
| Web settings | [troupe-settings](../../apps/web/src/app/pages/troupe-settings/troupe-settings.ts), `troupe-roles-tab`, `troupe-event-types-tab`, `troupe-draw-settings-tab`, `troupe-categories-tab`, `create-troupe-dialog`, `TroupeApiService` and `TroupeContextService`. Existing event-type editor currently uses the same role catalog for non-show wishes. Reuse shared controls and forms. |
| Web creation and vocabulary | `AgendaEventCreationService`, `event-form-page`, `event-form-dialog`/shared form, `troupe-hub`, member navigation, event details, agenda cards, notifications and role label utilities. Gate existing SHOW option/entry and server by module; preserve established route and return behavior. |
| Modal and navigation | Angular Material dialogs and controls, current M3 tokens, shared dismissal component, existing navigation shell. |

### Explicit non-goals

- 23.24 covers the dedicated Spectacle/Événement creation chooser and streamlined event forms, optional type/one-off choices in creation, simple team selection. New ordinary events use `EVENT`; legacy kinds disappear from the new ordinary creation UI while remaining supported for historical occurrences. Participation settings determine the available interactions. With no active ordinary types, bypass the type selector; with active ordinary types, offer the standard (untyped) event alongside them, regardless of Spectacles. Both standard and typed events can define additional punctual choices and adapt offered capacities in the event editor. The 23.24 occurrence editor can explicitly add a new choice to its selected type if the user may administer that type, preserving identity and independent capacities. This preserves current event-level functionality. Current editor must respect the module and catalog boundaries in 23.23.
- 23.25 covers standalone polls and their Home/agenda behavior. Preserve legacy dated polls.
- 23.26 covers generalized team formation, draw/allocation methods and confirmation mechanics based on participation configuration. Preserve existing behavior including workshop allocation.
- 23.4 group role preferences and 23.7 optional volunteering remain deferred; preserve actual current semantics. No lexical editor or linked series.

### Dependencies

| Story | Status on baseline | Relationship |
|---|---|---|
| 23.2, 23.3a, 23.3, 23.5 | done | Context and group-owned catalogs |
| 23.10–23.15, 23.17 | done | Agenda, ordinary events, wishes and team lifecycles |
| 23.19, 23.22 | done | Full-page editor and existing agenda creation route |
| 23.1, 23.9 | cancelled | Replaced by 23.23 |
| 23.24–23.26 | backlog | Subsequent work |

## Dev Agent Record

### Agent Model Used

Codex

### Completion Notes List

- Dedicated checkout linked to the requested feature branch on `ff0c18ad`. The 11 planning changes match the local v2 checkout byte for byte before story preparation. BMAD pinned runtime 6.12.0 verified after recovering the ignored skills from another verified installation. No runtime application change yet.
- Patrice approved the revised visual proposal, including direct Spectacles switch, standard event and explicit choice reuse in the event dialog. Screen examples use fictional data only.
- Implemented the profile and independently reversible module (V116), the catalog scope classification (V117), type choice creation/reuse with independent capacities, and contextual screens/notifications. Existing event IDs, role keys, offers, availability, selections, audit and chance snapshots are untouched by the migrations. The historical fixture migration compares these tables before and after the migration range. New type capacity metadata is protected against older type-editor writes; previous server versions require coordinated rollback, documented in `docs/v2/migration/group-role-catalogs.md`.
- Existing seed troupe and fictional association were exercised on this worktree’s offline H2 stack. Native Angular Material controls, group settings list and panel, M3 token colors, mobile/desktop layouts, no horizontal overflow at 320, 360, 390, 480, 667 landscape and 1280 px. Recorded actual app mobile dark and desktop light videos. The reused choice had the identical identity and independent 15/12 capacities verified from REST responses. Direct specialized tab while disabled was hidden, and the module state was preserved after reload. Physical phone and real production data remain outside the local fixture verification.
- Isolated Playwright project `chromium-23-23` passed twice, including after the final compatibility and vocabulary changes (authentication + story scenario), [attestation](e2e-evidence/23-23-simplifier-l-administration-et-specialiser-les-spectacles.json). The subsequent small compatibility and vocabulary adjustments also passed the final targeted checks. The option to add a new occurrence choice back to the selected type is tracked for story 23.24; existing direct punctual event choices remain supported.
- Angular full suite: 2,518 tests / 212 files passed; final category copy change had 9 focused tests pass. API full suite: 1,548 tests, 19 existing skips, 2 initial failures from historical notification mocks without an event nature. The contextual vocabulary fallback repaired these cases; 224 targeted tests including them, catalog migrations, organizer notifications and draw settings passed on the revised code. The final strict integer capacity validation and profile/compatibility work passed the 14-test troupe integration suite. The entire API suite was repeated during local closure, after Patrice’s final validation, and passed.
- Follow-up after Patrice’s mobile review: the ordinary type dialog has no activity selector; creating or editing an ordinary type uses `EVENT`. The targeted web suite passed 176 tests and the targeted API suite passed 78 tests, including generic type creation, historical type transition and retention of historical event nature. The updated isolated Playwright project passed both tests (authentication and complete administration scenario with the generic type assertions). After restarting the persistent offline stack, a 390px mobile Chromium viewport saved a generic Randonnée type with a choice capacity of 12, verified from the REST response. The Tailscale frontend and API proxy responded as expected.
- Local closure: Patrice confirmed the remaining legacy event creation choices are deferred to 23.24. The complete web suite passed 2,519 tests across 212 files; the complete API suite passed on the final code (1,549 tests, 19 existing skips, no failures or errors). The separate planning baseline was committed on v2 as `9144a8e9`, preserving all 11 previously approved planning documents.
- M3 verification: native Angular Material nav list, slide toggle, dialogs, buttons, form fields and menus; theme tokens and dark/light screenshots; navigation rail and existing mobile chrome retained; long names and target widths reviewed, browser overflow checks passed on six viewport sizes. Focus and accessible labels were exercised in browser. No deliberate M3 waiver requested. The device was an emulated Chromium viewport, not a physical phone.



### File List

- Story and tracking: `_bmad-output/implementation-artifacts/23-23-simplifier-l-administration-et-specialiser-les-spectacles.md`, `_bmad-output/implementation-artifacts/sprint-status.yaml`, `_bmad-output/implementation-artifacts/e2e-evidence/23-23-simplifier-l-administration-et-specialiser-les-spectacles.json`.
- Planning clarifications: association-groups epic, configuration contract and architecture companion (in addition to the preexisting 11 planning changes).

- `ARCH.md`
- `DOMAIN.md`
- `SPEC.md`
- `apps/web/e2e/story-23-23-association-administration.spec.ts`
- `apps/web/playwright.config.ts`
- `apps/web/src/app/core/audit/audit-api.service.ts`
- `apps/web/src/app/core/audit/audit-labels.ts`
- `apps/web/src/app/core/events/event-api.service.ts`
- `apps/web/src/app/core/events/event-types.ts`
- `apps/web/src/app/core/navigation/member-troupe-menu.service.spec.ts`
- `apps/web/src/app/core/navigation/member-troupe-menu.service.ts`
- `apps/web/src/app/core/troupes/platform-admin-troupe-context.ts`
- `apps/web/src/app/core/troupes/troupe-api.service.ts`
- `apps/web/src/app/core/troupes/troupe-context.service.ts`
- `apps/web/src/app/pages/admin-audit/admin-audit.html`
- `apps/web/src/app/pages/admin-audit/admin-audit.ts`
- `apps/web/src/app/pages/admin-membres/admin-membres.html`
- `apps/web/src/app/pages/admin-membres/admin-membres.ts`
- `apps/web/src/app/pages/admin-membres/membres-tab.html`
- `apps/web/src/app/pages/admin-membres/membres-tab.ts`
- `apps/web/src/app/pages/event-detail/event-equipe-tab.html`
- `apps/web/src/app/pages/event-detail/event-equipe-tab.ts`
- `apps/web/src/app/pages/event-detail/event-infos-tab.html`
- `apps/web/src/app/pages/event-detail/event-type-roles-dialog.ts`
- `apps/web/src/app/pages/season-home/event-form-dialog.html`
- `apps/web/src/app/pages/season-home/event-form-dialog.ts`
- `apps/web/src/app/pages/season-home/event-form-page.html`
- `apps/web/src/app/pages/season-home/event-form-page.ts`
- `apps/web/src/app/pages/troupe-hub/troupe-edit-dialog.ts`
- `apps/web/src/app/pages/troupe-hub/troupe-hub.html`
- `apps/web/src/app/pages/troupe-hub/troupe-hub.spec.ts`
- `apps/web/src/app/pages/troupe-hub/troupe-hub.ts`
- `apps/web/src/app/pages/troupe-settings/troupe-categories-tab.html`
- `apps/web/src/app/pages/troupe-settings/troupe-category-delete-dialog.spec.ts`
- `apps/web/src/app/pages/troupe-settings/troupe-category-delete-dialog.ts`
- `apps/web/src/app/pages/troupe-settings/troupe-event-types-tab.html`
- `apps/web/src/app/pages/troupe-settings/troupe-event-types-tab.ts`
- `apps/web/src/app/pages/troupe-settings/troupe-roles-tab.ts`
- `apps/web/src/app/pages/troupe-settings/troupe-settings.html`
- `apps/web/src/app/pages/troupe-settings/troupe-settings.scss`
- `apps/web/src/app/pages/troupe-settings/troupe-settings.spec.ts`
- `apps/web/src/app/pages/troupe-settings/troupe-settings.ts`
- `apps/web/src/app/pages/troupes-list/create-troupe-dialog.ts`
- `apps/web/src/app/pages/troupes-list/troupes-list.html`
- `apps/web/src/app/pages/troupes-list/troupes-list.spec.ts`
- `apps/web/src/app/shared/availability/availability-form.html`
- `apps/web/src/app/shared/availability/availability-form.ts`
- `apps/web/src/app/shared/availability/availability-poll.html`
- `apps/web/src/app/shared/availability/availability-poll.ts`
- `apps/web/src/app/shared/availability/event-dispos-tab.html`
- `apps/web/src/app/shared/context-breadcrumb/context-breadcrumb.ts`
- `apps/web/src/app/shared/troupe-card/troupe-card.ts`
- `docs/v2/migration/group-role-catalogs.md`
- `services/api/openapi/audit.yaml`
- `services/api/openapi/event-types.yaml`
- `services/api/openapi/events.yaml`
- `services/api/openapi/roles.yaml`
- `services/api/openapi/seasons.yaml`
- `services/api/src/main/kotlin/com/hatcast/api/audit/AuditActionLabels.kt`
- `services/api/src/main/kotlin/com/hatcast/api/audit/AuditActionType.kt`
- `services/api/src/main/kotlin/com/hatcast/api/draw/DrawFormulaService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/draw/DrawPolicyService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/draw/GroupDrawSettings.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventVocabulary.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/GroupEventTypeCatalog.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/GroupEventTypeController.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/dto/EventDtos.kt`
- `services/api/src/main/kotlin/com/hatcast/api/notification/NotificationEmailBodyBuilder.kt`
- `services/api/src/main/kotlin/com/hatcast/api/notification/NotificationEmailHtml.kt`
- `services/api/src/main/kotlin/com/hatcast/api/notification/NotificationPayloadBuilder.kt`
- `services/api/src/main/kotlin/com/hatcast/api/notification/OrganizerScopeGrantedNotificationService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/organizer/OrganizerAccessService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/organizer/OrganizerScopeGrantedEvents.kt`
- `services/api/src/main/kotlin/com/hatcast/api/role/GroupRoleCatalog.kt`
- `services/api/src/main/kotlin/com/hatcast/api/role/GroupRoleCatalogService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/troupe/SpectaclesModuleService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/troupe/TroupeController.kt`
- `services/api/src/main/kotlin/com/hatcast/api/troupe/TroupeEntity.kt`
- `services/api/src/main/kotlin/com/hatcast/api/troupe/TroupeMembershipService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/troupe/TroupeService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/troupe/dto/TroupeDtos.kt`
- `services/api/src/main/kotlin/db/migration/V117__classify_group_choices.kt`
- `services/api/src/main/resources/db/migration/V116__group_spectacles_module.sql`
- `services/api/src/test/kotlin/com/hatcast/api/event/EventControllerIntegrationTest.kt`
- `services/api/src/test/kotlin/com/hatcast/api/event/EventServiceUpdateTest.kt`
- `services/api/src/test/kotlin/com/hatcast/api/notification/NotificationEmailBodyBuilderTest.kt`
- `services/api/src/test/kotlin/com/hatcast/api/troupe/TroupeCreationIntegrationTest.kt`

- `PLAN.md`
- `apps/web/src/app/pages/event-detail/event-detail.ts`
- `apps/web/src/app/pages/troupe-settings/troupe-event-types-tab.spec.ts`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventDrawEligibility.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/PublicAgendaThumbnailService.kt`

### Change Log

- 2026-12-22 — Patrice validated local closure after confirming the historical nature choices in the existing occurrence form will be removed in 23.24. Full web/API suites passed; tracker moved to done.

- 2026-12-22 — Removed the activity nature selector from ordinary type administration after mobile feedback, introduced generic `EVENT`, preserved historical occurrences, and clarified the contracts of 23.24 and 23.26.

- 2026-12-22 — Implemented the validated story, recorded the offline mobile and desktop recipes, passed isolated E2E and targeted final checks; moved to review.
- 2026-12-22 — Created detailed story from the validated epic and prepared visual proposal. Adjusted the proposal following Patrice’s feedback: inline Spectacles switch and always-available standard event; creation selector behavior to carry into 23.24; made direct punctual choices on untyped events explicit; clarified the optional, authorized addition of an occurrence choice to the selected type in 23.24.

### Validation create-story

- [x] Business AC numbered and sourced
- [x] Material 3 section completed
- [x] Tasks reference business and Material 3 AC
- [x] Existing code references identified
- [x] Web and API tests listed
