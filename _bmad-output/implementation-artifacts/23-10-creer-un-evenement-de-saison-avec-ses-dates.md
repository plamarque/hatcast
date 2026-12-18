---
feature_branch: feat/23-10-creer-un-evenement-de-saison-avec-ses-dates
baseline_commit: 30ae4bd92e7b27e13b35e57c8967ea32876634ca
---

# Story 23.10 : Créer un événement de saison avec ses dates

Status: done

## Story

En tant qu’administrateur ou organisateur de saison, je veux créer un brouillon avec un titre et une date, afin d’inscrire un rendez-vous à l’agenda dès que je le connais.

## Acceptance Criteria

1. Étant donné une saison autorisée, quand un administrateur ou organisateur de cette saison saisit un titre et une date de début dans le formulaire existant, alors le brouillon est enregistré. La date de fin reprend celle du début si elle est absente et peut être ultérieure. [Source: epic 23.10 ; CAP-10 ; AD-16]
2. Les horaires, le lieu et les autres renseignements sont facultatifs à la création interne et peuvent être complétés ultérieurement. Une heure inconnue reste distincte de minuit réel. Les dates de fin antérieures au début sont refusées. [CAP-10 ; AD-15/16]
3. Un organisateur de saison peut modifier les informations générales de tous les événements de sa saison, quel qu’en soit le créateur. Le serveur refuse création et modification hors de son périmètre et vérifie chaque champ, y compris les requêtes mixtes. Les droits distincts d’archivage, de gestion des organisateurs et catégories restent applicables. L’audit enregistre les mutations. [Q-4 ; AD-14 ; 23.10]
4. Les règles de visibilité des brouillons, les identités, types, slugs, fiches et liens publics existants sont préservés. Les anciennes PWA ne doivent pas effacer silencieusement les nouveaux champs lors des modifications. Prévoir transition, vérification et retour arrière avant migration réelle. [AD-15 ; 23.10]
5. La publication publique garde son opt-in et ses métadonnées requises. Une création de brouillon ne déclenche pas de publication publique. [CAP-10 ; AD-16]

## Acceptance Criteria — Material 3 (UI)

- M3-1 et M3-2 : réutiliser les contrôles Angular Material et les tokens `--mat-sys-*` du formulaire. [FRONTEND_UI.md ; UX-DR11]
- M3-3 : à 480 px et moins, cibles 48 × 48 dp, noms accessibles et absence de chevauchement. Vérifier clavier, messages d’erreur et conservation de saisie.
- M3-4 : chrome de navigation inchangé par cette story.
- M3-5 : parcourir la checklist M3 de `docs/v2/technical/FRONTEND_UI.md` et consigner les dérogations ou points non applicables.

## Tasks / Subtasks

- [x] Examiner contrat de dates et usages existants avant de choisir stockage et transition (AC 1, 2, 4).
- [x] Étendre création, modification, validation, droits serveur et audit avec couverture des demandes mixtes et intersaison (AC 1–4).
- [x] Adapter les DTO, sérialisation, OpenAPI et clients anciens sans effacement de champs absents (AC 1–4).
- [x] Adapter le dialogue existant et ses états accessibles sur mobile et desktop (AC 1–3, M3-1 à M3-5).
- [x] Prévoir migration additive, inventaire de minuit historique, sauvegarde, répétition et retour arrière documentés (AC 2, 4).
- [x] Actualiser SPEC.md, DOMAIN.md et ARCH.md pour le comportement livré et OpenAPI (AC 1–5).
- [x] Exécuter les vérifications ciblées API et web, puis `./gradlew test` sous `services/api` et `npm run test` selon les scripts du dépôt. Vérifier anciens clients, titres et dates limites, fuseau, absence d’heure, minuit réel, refus hors saison, archivage et conservation public (AC 1–5).

## Dev Notes

### Sources et périmètre

- `_bmad-output/planning-artifacts/association-groups/epics.md` story 23.10 et `_bmad-output/specs/spec-association-groups/` CAP-10/Q-4.
- `_bmad-output/planning-artifacts/architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md` AD-14 à AD-16 ; `sprint-change-proposal-2026-12-17.md` A1.
- 23.6a sécurise le tirage et l’équité avant exposition hors spectacle en 23.11. Cette story crée un brouillon et les données de dates nécessaires ; elle ne rend pas les nouvelles natures visibles aux membres avant cette protection.
- Réutiliser `apps/web/src/app/pages/season-home/event-form-dialog.ts`, `apps/web/src/app/core/events/event-api.service.ts`, `services/api/src/main/kotlin/com/hatcast/api/event/EventService.kt`, `EventEntity.kt`, `dto/EventDtos.kt` et `EventRepository.kt`. Vérifier leurs appels et tous les consommateurs de date avant mutation.
- L’API actuelle exige `startsAt: Instant` et le service exige les droits de gestion de troupe pour créer. Les modifications générales sont actuellement plus restrictives. `endsAt` de la fiche publique a une sémantique distincte de la fin interne. `UpdateEventRequest` utilise `JsonNullable` pour distinguer champ absent et champ effacé.
- Les listes et compteurs utilisent aujourd’hui souvent le début. Préserver les parcours existants et prévoir la prise en compte de la fin pour les étapes qui exposent les événements sur plusieurs jours. Ne pas convertir silencieusement une heure historique à minuit en heure inconnue.
- Le formulaire existant, la création de slug, les besoins de rôle, l’initialisation des organisateurs, les événements métier et l’audit doivent rester cohérents. Public et interne ont des exigences de données distinctes.
- Les changements après réponse ou affectation et les accès directs hors saison restent des questions ouvertes dans `open-decisions.md`. Ne pas supprimer silencieusement des réponses ou affectations.

### Dépendances et traçabilité Git

- Base de création du worktree : `30ae4bd92e7b27e13b35e57c8967ea32876634ca`. Le worktree a été avancé à `872380e5`, qui contient la spec et l’epic approuvés ; utiliser ce dernier comme référence du cadrage. La différence entre ces commits ne représente pas du travail d’implémentation de 23.10.
- Le développement reste dans le worktree de la branche indiquée en frontmatter.

## Dev Agent Record

### Agent Model Used

Codex (GPT-6.2-sol).

### Completion Notes List

- Cadrage préparé sur la branche dédiée avant implémentation.
- Le calendrier interne s’enregistre avec des dates civiles Europe/Paris et deux heures facultatives. La date de fin reprend celle du début si absente. La lecture historique conserve son instant et la migration ne requalifie pas les minuits. Lors d’une reprise explicite dans le formulaire, l’heure historique est montrée à l’organisateur.
- La création et les champs généraux sont accessibles aux administrateurs et aux organisateurs actifs de la saison. Le PATCH vérifie chacun des droits applicables sur l’événement verrouillé et journalise les nouveaux champs. L’administration des catégories et des organisateurs, l’archivage, la lecture et la publication utilisent leurs autorisations existantes.
- La création n’active ni la collecte ni l’opt-in public. Les dates confirmées de la fiche publique et ses liens restent distincts ; sa description est celle de l’événement. Un PATCH historique qui répète l’ancien instant ou omet le calendrier le préserve. Un déplacement via l’ancien champ seul est rejeté en 409.
- La migration V107 et le retour arrière sont documentés dans `docs/v2/migration/event-schedule-v107.md`. Son SQL a été exercé sous son ancien numéro V106 sur H2 et sur PostgreSQL 16 isolé avec une table d’événements représentative ; la version renumérotée V107 est vérifiée avec la suite H2 après réconciliation. Les identifiants, slugs, formats, métadonnées publiques et minuits historiques fictifs restent identiques. Les valeurs civiles restent identiques sous un autre fuseau SQL. Répétition sur une copie de l’environnement cible et validation du retour arrière à effectuer avant migration réelle.
- Vérification finale ciblée : 43 tests API, dont stockage SQL des valeurs civiles, ancien PATCH, compatibilité publique, refus intersaison et archivage. Les 190 tests Angular des écrans touchés ont été vérifiés. La suite Angular complète sur Node 20 compte 2 390 tests réussis après les corrections de revue. La suite API complète finale sur Java 21 compte 1 492 tests, aucun échec et 19 tests ignorés.
- Les bornes des listes et compteurs restent celles du parcours actuel jusqu’à la prise en compte des plages dans l’exposition à l’agenda (23.11 / A2). La fiche détail affiche les dates et heures internes enregistrées.
- M3 : réutilisation de MatDialog, du bouton Annuler partagé, des champs Material et des tokens du thème. Recette avec Chromium 320 × 640 et 1280 × 900 et WebKit 390 × 844. Saisie et sauvegarde clavier, date de fin trop tôt, saisie conservée, création sans heure et édition à minuit vérifiées. Cibles de 48 px mesurées pour les heures, les boutons des calendriers et les actions du formulaire. Aucun débordement horizontal du dialogue. Navigation, onglets et palette globale hors périmètre. À 320 px, ouverture du dialogue au clavier à cause du chevauchement de l’en-tête de saison (BUG-196).

### File List

- `ARCH.md`
- `DOMAIN.md`
- `ISSUES.md`
- `SPEC.md`
- `_bmad-output/implementation-artifacts/23-10-creer-un-evenement-de-saison-avec-ses-dates.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `apps/web/src/app/core/agenda/user-agenda-api.service.ts`
- `apps/web/src/app/core/events/event-api.service.ts`
- `apps/web/src/app/core/events/event-calendar-export.spec.ts`
- `apps/web/src/app/core/events/event-calendar-export.ts`
- `apps/web/src/app/core/events/paris-civil-time.ts`
- `apps/web/src/app/core/messaging/share-announce-messages.spec.ts`
- `apps/web/src/app/core/messaging/share-announce-messages.ts`
- `apps/web/src/app/core/permissions/organizer-permissions.ts`
- `apps/web/src/app/pages/event-detail/event-detail.ts`
- `apps/web/src/app/pages/event-detail/event-infos-tab.html`
- `apps/web/src/app/pages/event-detail/event-infos-tab.spec.ts`
- `apps/web/src/app/pages/event-detail/event-infos-tab.ts`
- `apps/web/src/app/pages/season-home/event-form-dialog.html`
- `apps/web/src/app/pages/season-home/event-form-dialog.scss`
- `apps/web/src/app/pages/season-home/event-form-dialog.spec.ts`
- `apps/web/src/app/pages/season-home/event-form-dialog.ts`
- `apps/web/src/app/pages/season-home/season-home.spec.ts`
- `apps/web/src/app/pages/season-home/season-home.ts`
- `apps/web/src/app/shared/participation/agenda-event-card.html`
- `apps/web/src/app/shared/participation/agenda-event-card.spec.ts`
- `apps/web/src/app/shared/participation/agenda-event-card.ts`
- `apps/web/src/app/shared/share-announce/share-announce-dialog.ts`
- `apps/web/src/app/shared/share-announce/share-announce-open.ts`
- `docs/v2/migration/event-schedule-v107.md`
- `services/api/openapi/events.yaml`
- `services/api/openapi/me-agenda.yaml`
- `services/api/src/main/kotlin/com/hatcast/api/agenda/UserAgendaRepository.kt`
- `services/api/src/main/kotlin/com/hatcast/api/agenda/dto/UserAgendaDtos.kt`
- `services/api/src/main/kotlin/com/hatcast/api/audit/AuditSnapshots.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventEntity.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventSchedule.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventSlugGenerator.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/dto/EventDtos.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/dto/UpdateEventRequestDeserializer.kt`
- `services/api/src/main/kotlin/com/hatcast/api/notification/NotificationDispatchContext.kt`
- `services/api/src/main/kotlin/com/hatcast/api/notification/NotificationPayloadBuilder.kt`
- `services/api/src/main/kotlin/com/hatcast/api/organizer/OrganizerRepositories.kt`
- `services/api/src/main/resources/db/migration/V107__event_schedule.sql`
- `services/api/src/test/kotlin/com/hatcast/api/agenda/UserAgendaIntegrationTest.kt`
- `services/api/src/test/kotlin/com/hatcast/api/event/EventControllerIntegrationTest.kt`
- `services/api/src/test/kotlin/com/hatcast/api/event/EventServiceUpdateTest.kt`
- `services/api/src/test/kotlin/com/hatcast/api/notification/NotificationPayloadBuilderEventDetailsTest.kt`
- `services/api/src/test/kotlin/com/hatcast/api/organizer/OrganizerControllerIntegrationTest.kt`

### Change Log

- 2026-12-17 : préparation de la story.
- 2026-12-17 : implémentation du calendrier et des droits de saison, migration additive et recette locale.

### Revue de code locale

- Correction du contrôle de l’adhésion active pour une modification du lien de billetterie par un organisateur de saison. Tests API ciblés réussis.
- BUG-191 corrigé pour les exports ICS, Google et Outlook. Les horaires incomplets utilisent une plage sur journée entière, avec les horaires connus dans la description. Les 65 tests ciblés export et détail sont réussis.
- BUG-192 : conservation de l’instant historique exact, même lors d’une heure répétée ou si ses secondes sont non nulles ; la fin est comparée à cet instant.
- BUG-193 : conversion Paris incluant les décalages historiques avec secondes, partagée entre l’export et la fiche publique. Une borne externe hors années 1 à 9999 donne un message explicite ; le 31 décembre 9999 en journée entière n’a pas de lendemain représentable dans le format DATE.
- BUG-194 : l’agenda, l’accueil, les annonces et les notifications distinguent heure inconnue et minuit ; le préremplissage public utilise le fuseau de Paris. Vérification ciblée avec fuseau navigateur America/Los_Angeles.
- BUG-195 : les délégations de composition et les écritures de billetterie nécessitent une adhésion active, y compris pour les externes.
- L’export a été vérifié par tests automatisés de contenu ICS et de paramètres Google/Outlook. La vérification visuelle dans les services externes reste à réaliser.

- 2026-12-18 : corrections de revue BUG-192 à BUG-195 et vérifications ciblées.

- 2026-12-18 : vérification visuelle partielle de Google Calendar avec des URL de recette fictives construites selon les paramètres de l’export. La plage du 15 au 16 juin 2032 apparaît « toute la journée » ; la plage du 15 juin à 00 h au 16 juin à 18 h apparaît avec les horaires attendus. Aucun événement n’a été enregistré. La vérification de bout en bout depuis HatCast reste à faire. Outlook demande une connexion Microsoft et son formulaire reste à vérifier.

- 2026-12-18 : Patrice accepte de poursuivre sans recette visuelle Outlook, faute de compte Microsoft. Les paramètres Outlook restent couverts par les tests automatisés. La vérification Google a utilisé des URL fictives construites selon les paramètres d’export, sans tester le parcours complet depuis HatCast. La story reste en revue locale.

- 2026-12-18 : réconciliation locale avec v2 ; migrations V106 et V107 répétées dans cet ordre sur PostgreSQL 16 isolé avec descriptions publiques et privées fictives, données conservées. Suite Angular réconciliée : 2 390 tests réussis.

- 2026-12-18 : réconciliation locale vérifiée, suite API complète réussie et clôture locale demandée. Outlook accepté sans recette visuelle par Patrice.
