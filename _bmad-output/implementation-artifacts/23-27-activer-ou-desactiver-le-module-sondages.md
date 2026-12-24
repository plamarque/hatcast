---
feature_branch: feat/23-27-activer-ou-desactiver-le-module-sondages
baseline_commit: 8a57a9c4e1e71aab40d0648a890c063483599ad6
---

# Story 23.27 : Activer ou désactiver le module Sondages

Status: done

## Story

En tant qu’administrateur d’association, je veux activer ou désactiver les sondages autonomes selon les besoins de mon association, afin de proposer aux membres les fonctions pertinentes et de pouvoir retrouver les consultations antérieures.

## Arbitrages produit validés

Décisions validées par Patrice le 23 décembre 2026.

| Sujet | Décision |
|---|---|
| Associations existantes | Module actif pour toutes les associations présentes lors de la migration, avec ou sans sondage. |
| Nouvelle association ou troupe | Module actif pour les deux profils de création. Désactivation ou réactivation par un administrateur, indépendamment de Spectacles et de l’existence d’une saison. |
| Désactivation | Masquer les accès et suspendre toute consultation et écriture de sondage autonome. Les anciennes URL affichent « Le module Sondages est désactivé pour cette association » avec retour à l’association. Les utilisateurs non autorisés gardent le refus d’accès habituel. |
| Données | Conserver en place consultations ouvertes et clôturées, questions, choix et identités, votes nominatifs, échéances, révisions et audit. Ne pas clôturer automatiquement les sondages par l’action de désactivation. |
| Réactivation | Rétablir la rubrique, les accès de lecture, les commandes et projections selon les droits de 23.25 et l’état réel du sondage. Le temps continue de s’écouler : la date d’échéance est conservée, et un sondage arrivé à échéance retrouve l’état clôturé. Réouverture administrative possible avec une nouvelle échéance future facultative ; les votes restent conservés. |

## Acceptance Criteria

Sources : [epic 23, story 23.27](../planning-artifacts/association-groups/epics.md#story-2327--activer-ou-désactiver-le-module-sondages), [CAP-12](../specs/spec-association-groups/SPEC.md), [AD-18](../planning-artifacts/architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md), [23.23](23-23-simplifier-l-administration-et-specialiser-les-spectacles.md) et [23.25](23-25-creer-des-sondages-autonomes.md). Les critères ci-dessous intègrent les décisions validées.

1. **Réglage et droits.** Dans Paramètres de l’association/troupe, une ligne « Sondages » avec interrupteur Material reprend le modèle Spectacles. L’état persiste après changement d’écran et rechargement. Seul l’administrateur de cette association, ou l’administrateur plateforme selon la convention existante, peut le modifier. Refuser les appels directs hors périmètre et les états absents/invalides. Confirmer la désactivation avant la requête ; Annuler conserve l’état. Le succès actualise le contexte et les raccourcis ; un échec conserve l’état serveur connu, affiche une erreur et permet de réessayer. Auditer les changements effectifs une seule fois.
2. **Visibilité et accès.** Quand le module est actif, conserver les parcours et droits de 23.25. Sinon, masquer le bloc Sondages et ses liens dans l’espace association, retirer uniquement cette destination du + de Mon agenda et des sélecteurs d’associations, sans altérer les entrées Spectacle ou Événement. Si aucune création n’est possible, masquer le + ; si un seul parcours reste, réutiliser le comportement simplifié existant. Retirer actions « Répondre au sondage », compteurs et échéances (Accueil, Mon agenda, calendrier et filtres propres aux sondages) pour cette association uniquement ; les autres groupes et les événements habituels restent présents. Les anciens liens de liste, détail, création, édition et réouverture affichent un état explicite avec retour à l’association, sans présenter les résultats ou les contrôles d’écriture. L’API refuse les accès aux consultations désactivées et filtre les projections et cibles serveur, y compris si un ancien client continue de montrer la commande. Après navigation, rechargement ou reprise de session, ne pas réutiliser une projection de sondages devenue indisponible ; une action sur une page déjà ouverte est refusée par le serveur, et le client retire son état périmé.
3. **Réversibilité et échéances.** Migration additive avec défaut actif sur l’existant ; création des deux profils avec défaut actif. Tester les quatre combinaisons Spectacles/Sondages. Le changement de module n’écrit ni clôture ni vote ni échéance et conserve les données et identités. Après réactivation, les sondages ouverts sans échéance ou avec échéance future acceptent à nouveau les votes de leur auteur et les actes administratifs selon 23.25 ; les réponses restent visibles et les actions en attente ne concernent que les membres sans réponse. Les sondages manuellement clôturés et ceux dont l’échéance est passée restent clôturés, résultats nominatifs visibles et réouverture administrative disponible. L’heure serveur et les règles Europe/Paris restent la référence. Sérialiser la bascule avec les écritures de sondage afin qu’une écriture concurrente ne franchisse pas la désactivation ; conserver la vérification d’adhésion, le verrou de consultation et les révisions existantes.
4. **Isolation et compatibilité.** Le réglage porte exclusivement sur les tables et routes de sondages autonomes de 23.25. Les consultations historiques de disponibilité (`survey`), les choix et souhaits d’événements, inscriptions, équipes, disponibilités, statistiques et chances de tirage conservent leurs données, droits et comportements. Les deux modules sont indépendants. Les anciens clients restent incapables de contourner le réglage serveur. Prévoir le retour à l’ancienne version avec schéma additif et expliciter que cette version antérieure ne connaît pas la restriction tant qu’elle est en service. Vérifier l’absence de suppression de données et la restauration des droits de 23.25 à la réactivation (vote uniquement par titulaire du compte, résultats nominatifs visibles aux membres autorisés, commandes administratives et exceptions plateforme existantes).

## Acceptance Criteria — Material 3 (UI)

- **M3-1. Composants Material.** Réutiliser `mat-slide-toggle`, `MatDialog`, boutons, snackbar et contrôles de navigation existants. La confirmation indique les conséquences de la désactivation et la possibilité de retrouver les données.
- **M3-2. Tokens & thème.** Conserver les tokens `--mat-sys-*`, la typographie et les styles de Paramètres, thèmes clair et sombre.
- **M3-3. Mobile & tactile.** À 320–480 px, afficher la ligne Sondages dans la liste des paramètres, avec libellé et état accessibles, cible tactile ≥48 px, sans débordement. Sur ordinateur, afficher la même ligne dans la colonne de navigation. Tester clavier, focus, annulation et annonce du résultat ou de l’erreur.
- **M3-4. Navigation membre.** Réutiliser le menu de création de Mon agenda, l’espace association, les cartes, le rail et la navigation membre existants. [Contrat hub](../planning-artifacts/ux-hub-a-faire.md).
- **M3-5. Revue.** Vérifier [FRONTEND_UI.md](../../docs/v2/technical/FRONTEND_UI.md), UX-DR11 et les dispositions responsive. Documenter les écarts éventuels.

## Tasks / Subtasks

- [x] Vérifier le point de départ local et les prérequis, le tracker et les quatre critères de l’epic.
- [x] Valider les arbitrages avec Patrice et finaliser les AC (1–4, M3-1–5).
- [x] Ajouter le réglage persistant par association, migration additive, création de groupe et DTO/OpenAPI ; réutiliser les droits et l’audit de module (AC 1, 3–4).
- [x] Protéger les lectures et mutations de sondages, y compris concurrence et cibles/projections Accueil et Agenda ; démontrer la réversibilité sur un jeu de données stable (AC 2–4).
- [x] Étendre l’état d’association côté Angular, le réglage et la confirmation, les destinations de création/sélection, le bloc association, les états d’accès direct et le rafraîchissement des projections (AC 1–3, M3-1–5).
- [x] Mettre à jour SPEC, DOMAIN, ARCH, CAP-12/AD-18 et contrats API avec les décisions validées. Documenter compatibilité et rollback (AC 1–4).
- [x] Ajouter des cas intégration/API et Angular ciblés, puis `npm run test` (web), `./gradlew test` (API) et preuve E2E isolée depuis le worktree (AC 1–4, M3).
- [x] Réaliser et enregistrer une recette de bout en bout sur stack H2 `bash scripts/start-dev.sh --offline`, avec démonstration téléphone émulé et ordinateur. Vérifier front, API proxy et accès Tailscale avant remise à Patrice ; conserver la stack de ce worktree pour sa recette (AC 1–4, M3).

## Dev Notes

### Parcours validé

Dans les Paramètres, ajouter le switch Sondages sous le bloc Spectacles, sans dépendance d’état entre les deux. Confirmation « Désactiver les sondages ? » puis « Les sondages, leurs résultats et leurs échéances seront masqués pour les membres. Les réponses et les dates restent conservées. Tu pourras réactiver le module à tout moment. » Boutons Annuler et Désactiver. Réactivation par le même interrupteur, retour immédiat de la rubrique. Même comportement mobile et ordinateur.

### Réutilisation des artefacts actuels

| Source | Point d’intégration |
|---|---|
| `services/api/src/main/kotlin/com/hatcast/api/troupe/SpectaclesModuleService.kt`, `TroupeEntity`, `TroupeController`, `TroupeDtos`, `TroupeAccessService` | Réglage, autorité, verrouillage de la ligne groupe, audit, états dans les DTO et profils de création. |
| `services/api/src/main/kotlin/com/hatcast/api/poll/PollService.kt`, `PollController`, `PollDtos` | Toute mutation et lecture du module, ciblage par association, résultats nominatifs, échéances et projection. Vérifier l’ordre de verrouillage groupe → consultation → adhésion et les autres consommateurs avant d’écrire. |
| `UserAgendaController`, `UserAgendaService`, `MeInboxController` | Groupes participants aux projections de sondage, filtres, pagination, badge et échéances. Conserver les projections d’événement. |
| `apps/web/src/app/pages/troupe-settings/`, `core/troupes/troupe-context.service.ts`, `troupe-api.service.ts`, `platform-admin-troupe-context.ts` | Interrupteur existant, chargement de contexte, propagation d’état et gestion erreur. |
| `pages/troupe-hub/`, `pages/user-agenda/`, `pages/member-home-todo/`, `core/inbox/` | Bloc Sondages, menu +/cibles, badge, calendrier et timeline. |
| `pages/polls/`, `core/polls/poll-api.service.ts` | Garde sur liste, détail et formulaire, traitement du refus de module, état de navigation et votes. |
| `services/api/src/test/kotlin/com/hatcast/api/poll/PollIntegrationTest.kt`, `pages/polls/poll-pages.spec.ts`, tests de contexte et réglages, projet Playwright 23.25 | Réutiliser les fixtures et assertions, ajouter deux associations et plusieurs états de sondages. |

### Vérification fonctionnelle

Créer deux associations de test avec états opposés, dont une sans saison, avec des sondages sans date, futurs, arrivés à échéance et manuellement clôturés. Faire voter deux comptes, comparer choix et résultats avant et après. Depuis comptes administrateur et membre, tester tentative d’accès direct, mutation depuis un onglet devenu périmé et isolation des groupes. Tester désactivation annulée, refus d’un membre sur l’API, persistance après actualisation, Accueil et compteurs, Mon agenda et filtres, les deux profils de groupe, les deux modules et le maintien du sondage historique et des souhaits d’événement. Réactiver et contrôler que seules les consultations encore ouvertes retrouvent les actions de réponse.

### Dépendances

| Story | Status | Relation |
|---|---|---|
| 23.23 | done | Réglage Spectacles indépendant et coque Paramètres. |
| 23.24 | done | Création événement/spectacle depuis le +. |
| 23.25 | done | Sondages autonomes, droits et projections. |
| 23.26 | backlog | Différée. La constitution des équipes reste hors périmètre. |

## Dev Agent Record

### Completion Notes List

- Préparation sur worktree dédié à partir de la branche locale `v2`, commit `8a57a9c4e1e71aab40d0648a890c063483599ad6`. Arbitrages validés avant développement. Le bootstrap BMad 6.12.0 est vérifié.
- Migration V121 additive et contrôle du module dans chaque accès serveur autonome ; les projections filtrent par association. Le verrou du groupe précède le verrou de consultation pour les mutations. Les dates, votes, révisions et audits de sondage sont conservés.
- Angular : 2 559 tests réussis, 213 fichiers, Node 22. API ciblée : PollIntegrationTest et TroupeCreationIntegrationTest réussis. Suite intégrale API : 1 564 tests recensés, 1 545 réussis, 19 ignorés, aucun échec ni erreur.
- Playwright isolé : 4 tests réussis (2 authentifications, story 23.25 et story 23.27), [attestation](e2e-evidence/23-27-activer-ou-desactiver-le-module-sondages.json). La recette a exercé un membre sur une page déjà ouverte et son refus serveur, les liens directs et la restauration des résultats et du choix personnel.
- La démonstration H2 filmée sur l’instance de recette utilise deux comptes fictifs, un administrateur et un membre, en 390 × 844 px, clair et sombre. Le + et les projections restent disponibles pour les autres groupes. Une vérification complémentaire de l’API H2 a couvert les quatre combinaisons de modules et conservé la disponibilité d’un sondage historique `survey`, même lorsque Sondages était désactivé. Front et proxy Tailscale répondent. La bannière d’installation a été fermée pour la vidéo, conformément au contournement de BUG-221.
- M3 : utilisation des composants Material et styles existants, confirmation et annulation, état accessible de switch, contrôle de débordement à 390 et 1280 px dans Playwright, navigation inchangée. Contrôle complémentaire en thème sombre à 320, 390, 480 et 1280 px, clavier (Espace, Échap, retour du focus au switch) réussi. Aucun appareil physique utilisé.

### File List

- `_bmad-output/implementation-artifacts/23-27-activer-ou-desactiver-le-module-sondages.md`

### Change Log

- 2026-12-23 : arbitrages et implémentation.
- 2026-12-24 : vérifications locales et recette vidéo réussies, story en review dans le worktree isolé.

- 2026-12-24 : BUG-268, masquage du menu du groupe sur mobile et ordinateur. Bascule vérifiée à 390 et 1280 px. Recette validée par Patrice et clôture locale autorisée.

### Validation create-story

- [x] AC métier numérotés et sourcés.
- [x] AC Material 3 renseignés.
- [x] Tasks référencent les AC correspondants.
- [x] Fichiers et composants existants identifiés.
- [x] Tests Angular et API prévus.
- [x] Arbitrages produit validés et état du tracker synchronisé.
