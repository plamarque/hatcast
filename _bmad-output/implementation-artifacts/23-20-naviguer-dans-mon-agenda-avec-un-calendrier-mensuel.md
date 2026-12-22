---
feature_branch: codex/23-20-calendrier-mensuel
baseline_commit: 5a60ce55
---

# Story 23.20 : Naviguer dans Mon agenda avec un calendrier mensuel

Status: done

## Story

En tant que membre d’un ou plusieurs groupes, je veux repérer les jours où une activité est prévue et rejoindre rapidement la date de mon choix, afin de consulter mes événements et de répondre depuis la timeline habituelle, même sur téléphone.

**Direction UX validée le 20 décembre 2026 — option A.** Sur `/agenda`, le calendrier mensuel dépliable sert à naviguer dans une seule timeline. La grille montre les dates et la présence d’événements. Les cartes portent les informations métier et les actions. Référence visuelle privée `mon-agenda-mois.html`, première maquette. Références produit CAP-10, 23.10–23.13, 23.16, ADR 0011 et UX-DR11.

## Acceptance Criteria

1. **Ouverture et préférence.** À la première visite, la timeline actuelle occupe toute la hauteur disponible. Le bouton « Mois » déplie le calendrier au-dessus des cartes et indique son état. Le replier rend la place aux cartes en conservant la date de référence, le défilement et les filtres. À la visite suivante, retrouver la préférence de la personne connectée.
2. **Lecture du mois.** Afficher le mois entier sur sept colonnes, avec le numéro de chaque jour et un point par événement visible, dans une seule couleur du thème. Un jour vide affiche simplement son numéro. Distinguer aujourd’hui par un contour et la sélection par un fond plein, y compris si les deux coïncident. Relier visuellement les jours d’un même événement continu. La grille se lit sans légende, titre, pictogramme d’activité ni couleur de participation. Les points appartiennent à la cible tactile du jour.
3. **Navigation directe.** Balayer horizontalement la grille ou utiliser les flèches pour changer de mois. Toucher le nom du mois ouvre le choix direct du mois et de l’année, par exemple pour aller de décembre à mai. « Aujourd’hui » ramène à la date courante. Ces commandes restent utilisables au clavier. Le balayage laisse le défilement vertical disponible.
4. **Du jour aux cartes.** Sélectionner une date positionne la timeline sur cette journée. Présenter tous ses événements, y compris ceux commencés auparavant et encore en cours, puis laisser défiler les suivants. Si la date est vide, conserver la sélection, indiquer sobrement l’absence d’événement ce jour-là et laisser les prochains rendez-vous accessibles. Un mois vide reste navigable.
5. **Des cartes au mois.** En parcourant la timeline vers le passé ou l’avenir, le mois affiché et la date de référence suivent la journée consultée, sans sauts ni boucles de défilement. Le mois reste lisible lorsque la grille est repliée. Après ouverture d’une fiche puis retour, restaurer la date, le mois, la position, les filtres et l’état du calendrier dans le contexte encore autorisé.
6. **Cartes et participation.** Réutiliser les cartes partagées avec l’Accueil, leurs vignettes, horaires connus, lieux, types, rôles, états et couleurs sémantiques. Conserver l’ouverture du détail, les disponibilités et les confirmations autorisées depuis les cartes. Le passé se consulte en lecture seule dans la timeline. Une réponse met à jour la carte sur place et conserve les points neutres.
7. **Filtres et droits.** Appliquer les mêmes filtres de groupe et de saison aux points et aux cartes. Respecter les droits sur les brouillons, les invitations limitées, les exclusions, les archives et l’historique. Un événement masqué ne laisse aucune indication, même dans un compteur ou un libellé accessible. Actualiser ensemble la grille et la liste lors d’un changement de filtre ou de contexte.
8. **Couverture des dates.** Charger les événements qui recoupent la période consultée, dates civiles incluses en Europe/Paris, même au changement de mois ou d’année. Compter une fois chaque événement par journée couverte et conserver une seule fiche par événement dans la timeline. Préserver les événements historiques et les horaires inconnus. La pagination ne doit masquer aucun point. Lors de changements rapides, seule la dernière demande pertinente peut actualiser l’écran. Distinguer chargement, erreur avec nouvel essai et absence d’événement.
9. **Adaptation aux écrans.** Sur téléphone, garder le mois déplié à portée pendant la consultation des cartes et laisser suffisamment de hauteur pour lire et utiliser la timeline, même un mois de six semaines. Sur grand écran, placer le calendrier et les filtres à gauche et la timeline à droite. Le calendrier peut se replier pour élargir la liste. Conserver les mêmes interactions et le même contexte.

## Cas de recette

- Parcourir décembre puis rejoindre directement mai, revenir à aujourd’hui, sélectionner un jour vide, changer de groupe, ouvrir une fiche et revenir à la même carte. Vérifier la préférence après réouverture et l’isolation entre comptes.
- Reproduire sur données de test un stage les 9 et 10 janvier et deux spectacles par jour les 1er et 2 mai. Le stage relie deux dates et reste accessible depuis chacune. Au Festibask, chaque jour affiche deux points et permet de retrouver ses deux spectacles indépendants. Distinguer deux événements successifs d’un événement continu.
- Comparer les mardis avec et sans atelier. Répondre, confirmer puis vérifier que seuls les états des cartes évoluent. Comparer les droits membre, organisateur et invité. Tester aussi un événement à cheval sur deux mois, une période dépassant une page, un mois vide, une erreur réseau et plusieurs changements de mois rapides.

## Acceptance Criteria — Material 3 (UI)

- **M3-1.** Privilégier Angular Material pour le calendrier, le sélecteur de période et les boutons. Réutiliser les filtres et cartes existants. Prévoir le parcours clavier de la grille, le focus visible et des libellés français annonçant date complète, nombre d’événements visibles, sélection et jour courant.
- **M3-2.** Employer les tokens `--mat-sys-*` du thème HatCast. Vérifier contrastes, points, contour, sélection et liaison entre dates en clair et sombre. Réserver les couleurs de participation aux cartes.
- **M3-3.** Viser 48 × 48 dp par cible. Pour les sept colonnes aux plus petites largeurs, autoriser 40 × 40 dp minimum par jour si nécessaire pour conserver la semaine entière sans chevauchement ni défilement horizontal. Vérifier de 320 à 480 px, en portrait et paysage.
- **M3-4.** Intégrer les commandes à Mon agenda dans le cadre de la [navigation membre](../planning-artifacts/ux-hub-a-faire.md), en conservant la barre supérieure et les accès existants.
- **M3-5.** Vérifier la [checklist Material 3](../../docs/v2/technical/FRONTEND_UI.md) et documenter les éventuelles dérogations. Prévoir une recette filmée sur mobile et ordinateur.

## Dev Notes

- Côté Angular, partir de `pages/user-agenda/`, `UserAgendaApiService`, `AgendaEventCard` et `AgendaEventActionsService`. Côté API, étendre la lecture de `/v1/me/agenda` par plage de dates en conservant le contrat actuel `scope=upcoming` des appelants existants. Couvrir les droits, la pagination, les bornes et la synchronisation par des tests API et Angular ciblés.
- Maintenir les exports ponctuels Google Agenda, Outlook et ICS. La synchronisation externe, les conflits avec un agenda personnel, la création depuis une case et la refonte de l’Accueil ou de l’Historique de saison sont hors périmètre.
- **Représentation compacte** — trois points au maximum, puis +N pour les événements supplémentaires. Le libellé accessible annonce le total exact et la sélection retrouve toutes les cartes.

## Tasks / Subtasks

- [x] API paginée par dates civiles, droits existants et tests (AC 7–8).
- [x] Calendrier, navigation et synchronisation de la timeline (AC 1–5, 9, M3-1–5).
- [x] Actions et restauration du contexte (AC 1, 5–7).
- [x] Tests Angular et API, recette vidéo locale en émulation.

## Dev Agent Record

- Source : [Epic 23, story 23.20](../planning-artifacts/association-groups/epics.md#story-2320--naviguer-dans-mon-agenda-avec-un-calendrier-mensuel).
- Les points excédentaires sont regroupés derrière un +N avec nombre exact dans le libellé accessible.
- Tests : npm run test -w @hatcast/web ; services/api/gradlew test.

### Completion Notes List

- API `scope=range&fromDate=YYYY-MM-DD&toDate=YYYY-MM-DD` avec bornes inclusives Europe/Paris, recouvrement par date de fin, plage d'un an maximum et pagination existante. Les prédicats de visibilité et le contrat `scope=upcoming` sont conservés.
- Fenêtre de lecture de cinq mois autour du mois choisi (un mois avant, trois après). La timeline charge toutes les pages puis propose les périodes adjacentes aux extrémités. Le calendrier et les cartes partagent les mêmes données. Un événement continu est positionné au jour sélectionné s'il le couvre ; il reste unique dans la timeline.
- Préférence ouverte/repliée persistante par identifiant de compte, date et position conservées dans la session du compte. Les cartes et les actions partagées existantes sont réutilisées. Les dates passées sont en lecture seule dans la timeline.
- Tests Angular ciblés sous Node 22 : 93 réussis (page agenda, API client, cartes, actions, exports). Cas de pagination, événement continu, journée vide, réponse obsolète, filtres et état de session.
- Tests API H2 : 38 réussis (22 UserAgendaIntegrationTest, 15 GuestInvitationAccessIntegrationTest, 1 UserAgendaPerformanceIntegrationTest), dont la lecture historique inclusive sur un changement d’année et l’exclusion des brouillons, archives et événements hors droits.
- Recette Chromium sur la pile H2 hors ligne et données fictives : mobile 393 × 851 avec balayage tactile, stage les 9–10 janvier, les mardis avec et sans atelier, saisie de disponibilité, navigation directe à mai, deux spectacles le 1er et le 2 mai, détail/retour, préférence ; ordinateur 1200 × 900 avec navigation clavier, filtre de groupe, stage à cheval sur deux mois et synchronisation depuis la timeline.
- Complément de recette sur la pile finale : confirmation, deux points conservés, menu d’exports, erreur 503 et réessai, mois vide, historique en lecture seule, préférence isolée sur un deuxième compte seed.
- Checklist M3 : boutons et sélecteurs Material, tokens du thème, navigation clavier et focus visible, libellés français, couleurs neutres, grille à sept colonnes. Vérifications en clair et sombre, 320 × 568, 393 × 851, 480 × 800, 667 × 375 paysage et 1200 × 900. Cibles de 40 dp minimum sur les petits écrans conformément à M3-3 ; sur téléphone court, la grille verticale défile dans sa propre zone pour préserver la timeline et le chrome. Aucun débordement horizontal constaté sur ces viewports. Pas de modification des dialogues métier, du chrome global ou de la navigation.
- Recette filmée en émulation et sur navigateur desktop. Patrice a validé la recette après correction des séparateurs mensuels et autorisé la clôture locale. La validation PO est enregistrée dans le fil de la story.

### Validation create-story

- [x] AC métier numérotés et sourcés dans l'epic 23.
- [x] Section Material 3 adaptée.
- [x] Tasks référencent les AC.
- [x] Réutilisation des cartes, actions et services existants.
- [x] Tests Angular et API ciblés.

### Change Log

- 2026-12-20 : création, développement, tests et recette locale de la story 23.20.
- 2026-12-20 : retour PO en recette mobile. Rétablissement des séparateurs mensuels de la timeline précédente. Les jours restent des ancres de navigation invisibles, la date figure sur chaque carte et dans le message d’absence d’événement. Les 34 tests ciblés agenda/client passent ; contrôle sur le lien Tailscale en émulation mobile réussi.

- 2026-12-20 : recette validée par Patrice. Clôture locale autorisée. 94 tests Angular ciblés réussis, build Gradle des 38 tests API réussi (résultats valides, tâche test à jour).
