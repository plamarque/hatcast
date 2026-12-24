---
feature_branch: feat/23-25-creer-des-sondages-autonomes
baseline_commit: b01f8fd62338fba3582c33e69988bf8d35079e9f
---

# Story 23.25 : Créer des sondages autonomes

Status: done

## Story

En tant qu'**organisateur**, je veux consulter les membres de mon association sans devoir programmer un événement, afin de recueillir leurs réponses à une question, éventuellement avant une échéance.

## Acceptance Criteria

Sources : [epic 23, story 23.25](../planning-artifacts/association-groups/epics.md#story-2325--créer-des-sondages-autonomes), [CAP-12](../specs/spec-association-groups/SPEC.md) et [AD-14, AD-15, AD-18](../planning-artifacts/architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md).

1. **Création et autorité.** Depuis le + de Mon agenda, proposer Sondage dès qu'au moins une association est autorisée, en parallèle des parcours Spectacle et Événement de 23.24. Si le sondage est la seule action possible, il reste accessible. Depuis une association, proposer la création dans la rubrique Sondages. Le choix de destination est au niveau de l'association, même sans saison active, sans module Spectacles ou sans permission de créer un événement dans une saison. Pour plusieurs associations, proposer uniquement les destinations effectivement autorisées. Vérifier le groupe cible et les droits sur lecture, écriture et accès direct. Les droits détaillés font l'objet de l'arbitrage ci-dessous avant développement.
2. **Formulaire et publication.** Question non vide (500 caractères au plus), de 2 à 30 choix distincts et non vides propres à la consultation (255 caractères au plus, doublons insensibles à la casse), cardinalité unique ou multiple, échéance facultative. Afficher l’association cible et informer avant publication que les résultats et les noms des votants sont visibles par les membres autorisés. Publier atomiquement, sans saison, date d'événement ni identité de rôle. Les identifiants des options restent stables. Un administrateur peut modifier la question et les libellés, ajouter ou retirer des choix non votés et modifier la date pendant l’ouverture ; la cardinalité reste fixe. Rejeter les références à des choix étrangers, doublons et réponses de cardinalité invalide. Conserver le brouillon de saisie en cas d'erreur et empêcher les doubles envois.
3. **Réponse et navigation.** Dans la rubrique Sondages de l'association, distinguer les consultations ouvertes et clôturées, ainsi que l'état personnel « À répondre » ou « Réponse enregistrée ». Une consultation ouverte sans réponse personnelle crée une action « Répondre au sondage » sur l'Accueil. Ouvrir la même fiche par chaque entrée ; afficher choix radio ou cases selon la cardinalité et enregistrer automatiquement à chaque modification. Après succès, retirer l'action de l'Accueil et actualiser les compteurs sans quitter la fiche ; la réponse reste modifiable tant qu'elle est ouverte. Effacer la réponse (ou décocher le dernier choix multiple) restaure l'action sur l'Accueil. Une erreur restaure les choix enregistrés et permet de réessayer. Une clôture externe détectée lors d'un envoi affiche la fermeture et recharge l'état.
4. **Échéance.** Sans échéance, aucun élément daté. Avec échéance, afficher une carte typée « Sondage · Échéance » à la date correspondante dans Mon agenda, calendrier mensuel compris ; elle ouvre la fiche du sondage. Afficher l'association même quand elle ne comporte aucune saison. Respecter les filtres par association et définir explicitement leur intersection avec les filtres réservés aux événements/saisons. Vérifier plusieurs associations, passage de minuit et changement d'heure (Europe/Paris), dates limites inclusives de plage et pagination. Date et heure facultatives ensemble, échéance passée ou heure civile inexistante/ambiguë refusée à la création, fermeture à l'instant précis de l'échéance.
5. **Résultats et clôture.** Calculer les résultats à partir de la dernière réponse de chaque membre : une modification remplace intégralement les choix précédents. Montrer le nombre de répondants distincts, les avatars et noms des votants par option et les effectifs, avec pourcentage rapporté aux répondants (en choix multiples, le total peut dépasser 100 %). Autoriser une clôture manuelle avec confirmation selon les droits retenus ; l’échéance ferme automatiquement côté serveur, indépendamment de la session et des traitements planifiés. Une réouverture administrative conserve les réponses et définit une échéance future facultative. Sérialiser réponse et clôture sur la consultation, relire l'ouverture et l'heure serveur après acquisition du verrou ; rendre la clôture idempotente et rejeter tout vote tardif. Conserver l'accès aux résultats clôturés selon la politique validée. Sécuriser les résultats et le vote individuel, y compris dans les API agrégées.
6. **Isolation et compatibilité.** Vérifier que les sondages historiques datés (survey) et les souhaits des ateliers restent disponibles avec leurs données et comportements actuels. Aucune conversion de ces événements. La consultation autonome n'alimente ni rôle, disponibilité, candidature, équipe, confirmé/sélectionné, statistique ou chance de tirage. Vérifier l'absence de changement avec anciennes PWA, anciennes écritures et rollback de l'application sur un schéma additif.

## Acceptance Criteria — Material 3 (UI)

- **M3-1.** Menu de création et sélection du groupe en Material. Réutilisation de la coque pleine page de 23.19/23.24 et du fil d'Ariane d'association. Champs et boutons Material ; `mat-radio-group` pour choix unique, `mat-checkbox` pour multiple, dialog Material de confirmation avec dismiss standard. Jauges avec label et valeur textuelle.
- **M3-2.** Tokens `--mat-sys-*` et typographies Material. Icône `poll` et texte explicite pour les sondages ; thème clair et sombre.
- **M3-3.** Téléphone 320–480 px, tablette et ordinateur : cibles tactiles ≥ 48 px, labels accessibles, pas de débordement ; focus cohérent, navigation clavier et annonces du succès, des erreurs et de la fermeture.
- **M3-4.** Réutiliser la navigation de groupe, l'Accueil et Mon agenda, le menu déroulant existant et le rail ordinateur ; aucun nouveau chrome global.
- **M3-5.** Vérifier la [checklist M3](../../docs/v2/technical/FRONTEND_UI.md), UX-DR11 et les contrats de navigation/hub ; noter tout écart et tester clair/sombre et responsive.

## Tasks / Subtasks

- [x] Valider les arbitrages et la direction visuelle avec Patrice (AC 1–5, M3-1 à M3-4).
- [x] Ajouter le modèle relationnel de consultation, choix et réponse courante, l'API contextualisée par association, la migration additive, la clôture et l'audit transactionnels (AC 1–2, 5–6).
- [x] Adapter le menu + et la découverte de destinations au niveau association ; créer la pleine page de publication et la rubrique Sondages indépendante des saisons (AC 1–3, M3-1 à M3-4).
- [x] Réaliser la fiche de réponse, modification, résultats et clôture ; gérer les états et le retour, droits, erreurs et confidentialité (AC 2–3, 5, M3-1 à M3-4).
- [x] Projeter les actions de sondage dans Accueil et leur compteur ; intégrer les échéances au calendrier et à la timeline, conserver les filtres et le contexte (AC 3–4).
- [x] Mettre à jour SPEC/DOMAIN/ARCH, contrat associatif et OpenAPI avec les comportements effectivement validés, documenter compatibilité et rollback (AC 5–6).
- [x] Ajouter tests Kotlin API droits/isolation, validation, concurrence, échéance, agrégats, historique ; Angular tests de navigation, formulaire et affichages, puis suites `./gradlew test` et `npm run test -w @hatcast/web -- --watch=false` (AC 1–6, M3-5).
- [x] E2E isolé avec attestation, scénarios administrateur/membres/multigroupe et association sans saison ; recette vidéo mobile et ordinateur depuis la stack H2 offline (AC 1–6, M3-5).

## Dev Notes

### Arbitrages validés le 23 décembre 2026

| Sujet | Proposition |
|---|---|
| Création | Administrateurs de l'association, en réutilisant le contrôle de gestion de groupe existant. Une délégation limitée à un événement ou une saison ne confère pas d'autorité sur toute l'association. L'administrateur plateforme suit la convention de gestion existante. |
| Personnes consultées | Tous les membres actifs de l'association, administrateurs compris. Les invités de saison sans adhésion et contacts externes sont exclus. Un membre rejoignant l'association pendant l'ouverture peut répondre. |
| Consultation des résultats | Tous les membres qui ont accès à la consultation voient les résultats, les avatars et les noms des votants par choix dès la publication, y compris s’ils n’ont pas répondu. Cette règle validée en recette remplace le décompte réservé aux administrateurs pendant l’ouverture. |
| Confidentialité | Votes nominatifs par choix accessibles aux membres autorisés dès la publication. Persistance par identifiant stable de compte, avec vérification de l’adhésion active à chaque action, pour permettre la modification sans transmettre un vote lors d’une réattribution d’adhésion. Afficher les noms, avatars et effectifs, sans adresse électronique. Aucune valeur de vote individuelle dans l'audit accessible. |
| Clôture | Tout administrateur de l'association peut clore, y compris si un autre a créé le sondage. Pas de vote par procuration. Après retour de recette, Patrice valide la modification d’un sondage ouvert et la réouverture avec conservation des votes. |
| Échéance | Facultative, date et heure en heure locale Paris lorsque définie. Les deux champs sont alors requis. L'entrée de calendrier représente l'échéance, même si fermeture manuelle anticipée, avec état clôturé explicite. |

Patrice a validé ces règles et la proposition visuelle le 23 décembre 2026. Limites de saisie documentées dans le contrat HTTP. La création autonome n'implique pas de liaison à un événement. Cette évolution et les notifications spécifiques aux sondages restent hors périmètre actuel.

### Acquis et stratégie d'implémentation

- Worktree dédié sur la branche ci-dessus, état initial propre au SHA de la v2 locale. Story 23.24 intégrée et tracker done. Runtime BMad 6.12.0 épinglé installé et vérifié dans ce worktree. Le contrôleur assert confirme la branche et le runtime ; la baseline depuis origin/v2 est indisponible, le SHA local a été observé directement avant le rattachement.
- Le serveur dispose de `TroupeAccessService` et `TroupeMembershipService` pour l'autorité de groupe et la lecture membre hors EXTERNE ; `OrganizerAccessService` concerne les saisons/événements. Résoudre chaque association depuis la consultation ou l'adhésion, vérifier chaque option. Ne pas déduire le droit de créer un sondage de `canEditSeasonEvents`.
- `AgendaEventCreationService` et `user-agenda.html/.ts` (menu +) de 23.24 résolvent actuellement les saisons autorisées. Introduire une capacité indépendante association, permettre à cette seule capacité d'afficher le +. Conserver les menus de destination et la navigation de retour de 23.24 pour les événements. L'entrée depuis une saison conserve sa destination pour les événements, la consultation utilise l'association autorisée.
- `pages/season-home/event-form-page.*` donne le modèle de la pleine page, avec `app-context-breadcrumb` et retour. `pages/troupe-hub/troupe-hub.*` fournit la section association ; placer Sondages hors du bloc conditionné à l'existence d'une saison, avec raccourci accessible par navigation de groupe. Réutiliser les styles d'action, les composants Material et les liens actuels.
- `MeInboxService`, `MeInboxDtos.kt`, `me-inbox-api.service.ts`, `pages/member-home-todo` et les badges de `shared/member-nav` portent actuellement une liste d'actions typées événement avec des champs saison/date obligatoires. Ajouter une collection autonome additive ou projection explicitement typée et adapter les états vide/chargement et compteur ; ne jamais fabriquer de champs événement/date. Tester une association sans roster saison.
- `UserAgendaService`, `UserAgendaDtos.kt`, `user-agenda-api.service.ts`, `pages/user-agenda/agenda-calendar.utils.ts` et les composants de timeline/calendrier sont les points d'intégration. L'item existant implique une saison, un eventId et une date réelle. Ajouter les échéances comme projections distinctes et optionnelles au contrat existant, réunies par le client pour la présentation avec ordre et plages cohérents. Vérifier la compatibilité des lecteurs anciens, notamment pagination et filtres, et garder l'agenda d'événements intact dans le contrat historique.
- Modèle proposé : sondage avec groupe, auteur, question, cardinalité, échéance et instant éventuel de clôture ; choix identifiés et ordonnés ; réponse courante unique (sondage, compte), avec les choix appartenant exclusivement au sondage. Atomicité et audit selon AD-14 ; lecture de l'ouverture et décision de mutation sous verrou du sondage, temps serveur injecté/testable. Pas de rôle, d'événement, ni d'utilisation du moteur de disponibilité. Les nouvelles tables sont additives et n'impliquent pas de migration des sondages existants.

### Dependencies

| Story | Status | Relationship |
|---|---|---|
| 23.19, 23.20, 23.22 | done | Pleine page, calendrier et création depuis Mon agenda |
| 23.23 | done | Profils association et vocabulaire contextuel |
| 23.24 | done | Menu Spectacle/Événement et formulaires |
| 23.26 | backlog, différée | Constitution des équipes indépendante |

## Dev Agent Record

### Agent Model Used

Codex

### Completion Notes List

- Préparation. Contrats, tracker existant, AC et réutilisations examinés. Proposition de maquette HTML interactive hors dépôt, avec captures des parcours Chromium à 390 px en sombre et 1280 px en clair ; les huit scènes se chargent sans débordement horizontal. Les écrans représentent une simulation des interactions et du thème, sans API. Patrice a validé la proposition et demandé l’implémentation et la recette vidéo.

- Implémentation de V119 et des routes autonomes, projections additives de l’Accueil et de l’agenda. Les résultats restent agrégés, les droits sont relus côté serveur et chaque réponse est remplacée sous verrou de consultation. Les tables des événements et des souhaits historiques restent indépendantes.
- Revue croisée front/API : protection contre la réattribution d’une adhésion à un autre compte (aucune transmission de vote), navigation entre associations dans un formulaire réutilisé, saison unique avec échéance autonome, priorité des actions événement, actualisation des consultations à échéance et libellés accessibles. Les nouveaux tests exercent ces chemins.
- Suite Angular complète finale sous Node 22 : 2 548 tests passés, 213 fichiers. Une première tentative sous Node 26 a échoué sur le stockage local Vitest et une relance a révélé une attente asynchrone insuffisante dans les nouvelles fixtures UI, corrigée avant les passages finaux. Suite ciblée finale : 224 tests passés.
- Suite Kotlin complète locale (avant les derniers durcissements ciblés) : 1 559 tests recensés dont 1 540 réussis, 19 ignorés, zéro échec. Après les derniers correctifs, 42 tests ciblés réussis (7 PollIntegrationTest dont reliaison d’adhésion/échéance/clôture concurrente, 23 UserAgendaIntegrationTest, 12 MeInboxIntegrationTest). Validation YAML des contrats HTTP.

- E2E isolée finale 23.22, 23.24 et 23.25 : huit tests passés, préparation comprise. La première exécution a fait apparaître un menu de création incomplet pendant la résolution asynchrone des saisons et associations au retour de l’éditeur. Le menu attend désormais les deux listes et le test ciblé UserAgenda réussit (39 tests). L’attestation finale est archivée sous `e2e-evidence/`.
- Recette vidéo depuis la stack H2 offline du worktree en Chromium : 390 × 844 en sombre et 1280 × 850 en clair. Création d’une association fictive sans Spectacles ni saison, publication avec échéance, action Accueil disparue après enregistrement, modification dans la rubrique de l’association, calendrier et carte échéance avec filtre association, résultats agrégés actualisés, clôture, résultats accessibles au membre et nouveau sondage à choix unique sans échéance (vote au clavier). Un premier enregistrement a été repris après un changement de mois pendant une pause de l’automatisation. Les MP4 finaux montrent les parcours réels, ralentis pour lecture. Un téléphone physique n’a pas été utilisé.
- Revue M3 : menu, boutons, radios, cases, champs, progress bar et dialog Material, tokens du thème, textes de statut, annonce accessible des erreurs et de la fermeture, retour et focus clavier. Contrôle du chrome mobile et du rail desktop, vérifications de débordement à 320, 390 et 1280 px dans l’E2E et recette visuelle à 390/1280 px. La barre d’onglets n’est pas concernée. Aucune dérogation volontaire. Le filtre Saison conserve ses règles et exclut les échéances autonomes.

### File List

- `ARCH.md`
- `DOMAIN.md`
- `PLAN.md`
- `_bmad-output/planning-artifacts/association-groups/epics.md`
- `SPEC.md`
- `_bmad-output/implementation-artifacts/23-25-creer-des-sondages-autonomes.md`
- `_bmad-output/implementation-artifacts/e2e-evidence/23-25-creer-des-sondages-autonomes.json`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `_bmad-output/planning-artifacts/architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md`
- `_bmad-output/specs/spec-association-groups/SPEC.md`
- `_bmad-output/specs/spec-association-groups/open-decisions.md`
- `apps/web/e2e/story-23-22-agenda-event-creation.spec.ts`
- `apps/web/e2e/story-23-24-simplified-event-creation.spec.ts`
- `apps/web/e2e/story-23-25-standalone-polls.spec.ts`
- `apps/web/playwright.config.ts`
- `apps/web/public/img/sondage.jpg`
- `apps/web/src/app/app.routes.ts`
- `apps/web/src/app/core/agenda/user-agenda-api.service.ts`
- `apps/web/src/app/core/inbox/inbox-feedback.service.ts`
- `apps/web/src/app/core/inbox/me-inbox-api.service.ts`
- `apps/web/src/app/core/inbox/member-inbox-badge.service.ts`
- `apps/web/src/app/core/navigation/last-visited-troupe-shortcut.service.spec.ts`
- `apps/web/src/app/core/navigation/last-visited-troupe-shortcut.service.ts`
- `apps/web/src/app/core/polls/poll-api.service.ts`
- `apps/web/src/app/layout/member-shell/member-shell-mobile-chrome.scss`
- `apps/web/src/app/layout/member-shell/member-shell-nav-visibility.spec.ts`
- `apps/web/src/app/layout/member-shell/member-shell-nav-visibility.ts`
- `apps/web/src/app/pages/event-detail/event-detail-header.html`
- `apps/web/src/app/pages/event-detail/event-detail-header.ts`
- `apps/web/src/app/pages/member-home-todo/member-home-todo.html`
- `apps/web/src/app/pages/member-home-todo/member-home-todo.spec.ts`
- `apps/web/src/app/pages/member-home-todo/member-home-todo.ts`
- `apps/web/src/app/pages/polls/poll-detail-page.html`
- `apps/web/src/app/pages/polls/poll-detail-page.ts`
- `apps/web/src/app/pages/polls/poll-form-page.html`
- `apps/web/src/app/pages/polls/poll-form-page.ts`
- `apps/web/src/app/pages/polls/poll-list-page.html`
- `apps/web/src/app/pages/polls/poll-list-page.ts`
- `apps/web/src/app/pages/polls/poll-page.scss`
- `apps/web/src/app/pages/polls/poll-page.utils.ts`
- `apps/web/src/app/pages/polls/poll-pages.spec.ts`
- `apps/web/src/app/pages/season-home/season-home.spec.ts`
- `apps/web/src/app/pages/season-home/season-home.ts`
- `apps/web/src/app/pages/troupe-hub/troupe-hub.html`
- `apps/web/src/app/pages/troupe-hub/troupe-hub.scss`
- `apps/web/src/app/pages/troupe-hub/troupe-hub.spec.ts`
- `apps/web/src/app/pages/user-agenda/agenda-month.ts`
- `apps/web/src/app/pages/user-agenda/user-agenda.html`
- `apps/web/src/app/pages/user-agenda/user-agenda.spec.ts`
- `apps/web/src/app/pages/user-agenda/user-agenda.ts`
- `apps/web/src/app/shared/availability/_availability-poll-layout.scss`
- `apps/web/src/app/shared/availability/availability-poll.scss`
- `apps/web/src/app/shared/availability/availability-poll-row.html`
- `apps/web/src/app/shared/availability/availability-poll-row.scss`
- `apps/web/src/app/shared/availability/availability-poll-row.ts`
- `apps/web/src/app/shared/availability/event-dispos-tab.html`
- `apps/web/src/app/shared/availability/event-dispos-tab.scss`
- `apps/web/src/app/shared/availability/event-dispos-tab.ts`
- `apps/web/src/app/shared/availability/response-counts.scss`
- `apps/web/src/app/shared/availability/response-counts.ts`
- `apps/web/src/app/shared/participation/agenda-event-card.scss`
- `apps/web/src/app/shared/participation/agenda-poll-card.html`
- `apps/web/src/app/shared/participation/agenda-poll-card.scss`
- `apps/web/src/app/shared/participation/agenda-poll-card.ts`
- `apps/web/src/app/shared/participation/poll-response-status.ts`
- `apps/web/src/styles/_hatcast-agenda-event-card.scss`
- `apps/web/src/app/shared/member-nav/member-nav.html`
- `apps/web/src/app/shared/member-nav/member-nav.spec.ts`
- `apps/web/src/app/shared/member-nav/member-nav.ts`
- `services/api/openapi/me-agenda.yaml`
- `services/api/openapi/me-inbox.yaml`
- `services/api/openapi/polls.yaml`
- `services/api/src/main/kotlin/com/hatcast/api/agenda/UserAgendaController.kt`
- `services/api/src/main/kotlin/com/hatcast/api/agenda/UserAgendaService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/agenda/dto/UserAgendaDtos.kt`
- `services/api/src/main/kotlin/com/hatcast/api/config/SecurityConfig.kt`
- `services/api/src/main/kotlin/com/hatcast/api/inbox/MeInboxController.kt`
- `services/api/src/main/kotlin/com/hatcast/api/inbox/dto/MeInboxDtos.kt`
- `services/api/src/main/kotlin/com/hatcast/api/poll/PollController.kt`
- `services/api/src/main/kotlin/com/hatcast/api/poll/PollDtos.kt`
- `services/api/src/main/kotlin/com/hatcast/api/poll/PollService.kt`
- `services/api/src/main/resources/db/migration/V119__standalone_polls.sql`
- `services/api/src/main/kotlin/db/migration/V120__poll_management.kt`
- `services/api/src/test/kotlin/com/hatcast/api/agenda/UserAgendaIntegrationTest.kt`
- `services/api/src/test/kotlin/com/hatcast/api/poll/PollIntegrationTest.kt`

### Change Log

- 2026-12-23 : rédaction et validation par Patrice des règles et des maquettes.
- 2026-12-23 : implémentation, revue croisée, protections de confidentialité et de concurrence, tests et E2E réussis, recette vidéo prête pour validation.

- 2026-12-23 : ajustement suite au retour de recette de Patrice, réemploi de l’en-tête du détail événement, des cartes agenda et du contrôle de vote rond des disponibilités. Bandeau de fiche, résultats intégrés aux choix et éditeur organisés selon les vues événement.

- 2026-12-23 : deuxième retour de Patrice. Les lignes de choix sont désormais le composant de l’onglet Dispos ; les compteurs sont partagés avec celui-ci. Le menu association présente les quatre icônes. Les données de résultat restent agrégées. Patrice valide une story de suivi dédiée 23.27 pour le réglage administrateur du module, avec règles de désactivation à préciser. Tests Angular ciblés : 154 réussites ; contrôle Chromium à 390 et 1366 px, contrôle du choix unique et du menu association sur la stack locale.

- 2026-12-23 : Patrice demande l’enregistrement automatique des votes comme dans Dispos. Un changement enregistre la réponse, actualise les compteurs et garde la fiche ouverte. Le retrait de tous les choix efface la réponse personnelle et rétablit l’action sur l’Accueil. La clôture et l’échéance continuent de protéger toutes les écritures. Vérifications : 61 tests Angular ciblés, 7 tests d’intégration Kotlin et parcours E2E 23.25 isolé réussi (3 tests avec authentification), dont modifications, effacement à zéro, réponse unique et clôture.

- 2026-12-23 : ajout sur demande de Patrice d’une vignette illustrée standard Sondage, dans la famille graphique des formats événement. Le même fichier optimisé (512 × 512) est affiché dans Accueil, Mon agenda et Sondages ; dimensions et disposition partagées avec les vignettes d’événement. Les 117 tests Angular ciblés passent.

- 2026-12-23 : cartes de sondage Accueil et Mon agenda affinées à la recette téléphone. Question comme titre principal, suppression du libellé redondant et du nom d’association, réutilisation de la bande d’état des événements avec libellés de réponse et de clôture. Contrôle navigateur en sombre à 390 et 1366 px, 106 tests ciblés réussis.

- 2026-12-23 : convention proposée en recette, une consultation autonome utilise la présentation visuelle des cartes événement dans les timelines, y compris sans chevron. La réponse attendue constitue l’action requise de l’Accueil.

- 2026-12-23 : essai demandé par Patrice, affichage distinct de la tâche compacte « Répondre au sondage » et de la carte de consultation datée, réutilisée dans À venir sur Accueil et Mon agenda. L’ordre chronologique inclut événements et échéances ; la carte datée demeure après réponse. Les consultations sans échéance n’ont qu’une tâche si une réponse est attendue. 108 tests Angular ciblés et parcours E2E 23.25 (3 tests avec authentification) réussis. Contrôle du rendu sombre sur mobile à 390 px et ordinateur à 1366 px, sur la stack locale.

- 2026-12-23 : fiche de vote allégée sur retour de Patrice. Les paragraphes explicatifs sous les choix et la confirmation de sauvegarde redondante disparaissent de l’affichage. La confirmation reste annoncée aux technologies d’assistance, la sauvegarde et les erreurs conservent leurs états visibles.

- 2026-12-23 : la fiche de vote reprend désormais le même composant de carte illustrée et de statut que les timelines Accueil et Mon agenda, sous forme de carte statique. La date d’échéance est affichée au même endroit ; pour un sondage sans date, la vignette et le titre restent présents. 105 tests Angular ciblés réussis.

- 2026-12-23 : compteurs de résultats classés par effectif décroissant, teintes vert → jaune → rouge selon l’écart entre les effectifs extrêmes. Les égalités conservent le même rang et la même couleur, et si tous les choix sont à égalité les tuiles restent neutres. La rangée défile horizontalement au toucher et au clavier ; l’ordre du formulaire de vote reste celui des choix publiés. 32 tests ciblés réussis et rangée de sept choix vérifiée dans Chromium à 390 px, sans débordement de page.

- 2026-12-23 : suppression du libellé « Échéance » redondant sur les cartes datées. La date et l’heure suffisent.

- 2026-12-23 : extension de la story validée par Patrice pour les commandes « Modifier le sondage » et « Réouvrir le sondage ». Modification de la question, de la date et des choix, protection des choix déjà votés, conservation des votes et des identifiants. La réouverture conserve les réponses et peut définir une date future ou aucune date. Vérifications : 117 tests Angular ciblés, 43 tests API H2 (8 sondages, 23 agenda, 12 Accueil), 3 tests E2E 23.25 réussis après correction de la sélection du mois dans le scénario de calendrier ; rendu contrôlé à 390 et 1366 px sur la recette locale.

- 2026-12-23 : Patrice valide la visibilité des noms des votants dès l’ouverture pour tous les membres autorisés, comme dans Dispos. Les lignes de choix affichent les avatars, et le clic sur les jauges/compteurs révèle les noms. Aucun champ de chance, rôle ou équipe ne participe à ce résultat. Vérifications : 66 tests Angular ciblés, 43 tests API H2, 3 tests E2E réussis dont la consultation nominative d’un sondage ouvert par un membre ordinaire. Contrôle de la fiche en Chromium sombre à 320, 390 et 1366 px, avatars et noms dépliés, sans débordement de page. Réemploi des composants et tokens Material existants ; aucune nouvelle dérogation M3.

- 2026-12-23 : sur retour de Patrice, les actions Modifier, Clôturer et Réouvrir sont regroupées dans le menu ⋮ situé en haut à droite de la carte de détail, selon le pattern événement. Le menu est réservé aux personnes autorisées et adapté à l’état du sondage. Vérifications : 47 tests Angular ciblés, 3 tests E2E réussis, contrôle du menu à 320, 390 et 1366 px, cible tactile de 48 px et restitution du focus au clavier. Réemploi de MatMenu, aucune nouvelle dérogation M3.

- 2026-12-23 : bouton d’ajout de la liste Sondages compacté selon le modèle Mon agenda (pastille de 32 px et cible tactile de 48 px, libellé accessible et infobulle). 16 tests Angular réussis ; contrôles Chromium à 320, 390 et 1366 px, navigation vers la création vérifiée, aucune nouvelle dérogation M3.

- 2026-12-23 : Patrice valide explicitement le parcours final sur son téléphone et demande la clôture locale. La revue de périmètre confirme que la configuration du module reste en 23.27 (backlog), et que la généralisation des équipes en 23.26 reste différée et indépendante des sondages. Vérifications finales : 2 557 tests Angular dans 213 fichiers, 8 tests E2E isolés (23.22, 23.24 et 23.25) réussis. L’attestation E2E a été actualisée. Suite API complète H2 : 1 563 tests recensés dont 1 544 réussis, 19 ignorés, zéro échec. La branche v2 locale avait avancé sur la gate de migration A0, sans modification de code métier ; les deux évolutions du fichier de configuration Playwright sont indépendantes.

### Validation create-story

- [x] AC métier numérotés et sourcés
- [x] Section Material 3 complète
- [x] Tasks référencent les AC
- [x] Fichiers et comportement existants identifiés
- [x] Tests Angular et API prévus
- [x] Arbitrages et direction visuelle validés
