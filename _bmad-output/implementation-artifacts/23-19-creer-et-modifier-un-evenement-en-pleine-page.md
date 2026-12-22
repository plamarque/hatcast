---
feature_branch: feat/23-19-creer-et-modifier-un-evenement-en-pleine-page
baseline_commit: b5ad7df332878c12cf2b3b894ec0e76f374322e5
---

# Story 23.19 : Créer et modifier un événement en pleine page

Status: done

## Story

En tant qu’**administrateur ou organisateur autorisé**,
je veux **créer et modifier un événement dans un formulaire pleine page**,
afin de **disposer de la hauteur et de la largeur nécessaires pour renseigner ses informations et configurer sa participation sur téléphone et ordinateur**.

Référence canonique : [Story 23.19 de l’epic 23](../planning-artifacts/association-groups/epics.md#story-2319--créer-et-modifier-un-événement-en-pleine-page). [Maquette interactive validée par le PO le 20 décembre 2026](../planning-artifacts/ux-event-form-full-page.html), avec les sélecteurs de cas, mode et format d’écran. [Ordre et dépendances](../../PLAN.md).

## Acceptance Criteria

1. **Accès et contexte.** Given les actions de création depuis la saison et de modification depuis la fiche d’un événement, when un utilisateur autorisé les actionne, then un écran dédié occupe l’espace de travail. Le titre reflète le mode et la nature, le fil d’Ariane partagé affiche la troupe et la saison effectivement concernées et le retour retrouve le contexte d’origine. Un rechargement et un lien direct résolvent le contexte par les routes canoniques et appliquent les droits et l’état réel de l’événement. [Epic 23.19, AC 1 ; CAP-10]
2. **Organisation du formulaire.** Given un écran large, when le formulaire s’ouvre, then les informations générales et Date et lieu sont à gauche, Participation, Détails, Organisateur·ices et Publication à droite selon leur pertinence. Sur téléphone, les mêmes sections se suivent sur une colonne, avec marges réduites et dates/heures regroupées si la largeur le permet. Pendant la saisie, libérer l’espace de la navigation globale comme dans la maquette. La barre Annuler et Créer/Enregistrer reste accessible au défilement, avec erreurs et zones sûres prises en compte ; le dernier champ reste atteignable au clavier et au défilement. Conserver libellés, aides et ordre logique. [Epic 23.19, AC 2 ; UX-DR11]
3. **Informations générales.** Given la création ou la modification, when la personne renseigne les champs, then titre, activité/type, dates civiles, horaires facultatifs, lieu, description, catégorie et organisateur·ices restent disponibles conformément aux droits, aux valeurs initiales et aux validations existantes. La fin peut rester facultative et suivre le début. Billetterie réservée aux spectacles autorisés. Traiter les types et catégories archivés ou manquants, formats verrouillés, événements anciens et permissions partielles conformément aux règles actuelles. [Epic 23.19, AC 3 ; A1, CAP-5]
4. **Participation simple.** Given une création de stage, d’entraînement ou d’annonce, when « Demander les disponibilités » est désactivé, then le parcours est informatif ; when il est activé, then présenter « Pas dispo » et « Dispo », puis les choix configurables lorsque la nature le permet. En modification, refléter le mode existant et conserver les règles de changement de nature, de suspension/reprise et de changement de participation. Les spectacles suivent leur parcours actuel. [Epic 23.19, AC 4 ; A2–A3]
5. **Sondage à choix.** Given un stage ou un entraînement avec plusieurs souhaits, when la participation est configurée, then rassembler « Pas dispo », choix et capacités sur des lignes lisibles. Permettre l’ajout par recherche/création, retrait, renommage, réutilisation et « Tout retirer » selon les possibilités actuelles. Accepter une capacité entière de 1 à 100 ou vide pour un choix sans plafond ; garder les erreurs visibles et corrigeables. Exemple : Stagiaire (12), Coach (2), Observer le stage et Aider à l’organisation (sans plafond). Préserver identités de catalogue et historiques, ordre, valeurs initiales du type et restrictions protégeant réponses et affectations. [Epic 23.19, AC 5 ; CAP-4, CAP-5, B1]
6. **Publication et droits.** Given les différents droits de modification, composition, billetterie et gestion des organisateur·ices, when la page s’ouvre, then seuls les champs et actions réellement autorisés sont modifiables ; les contrôles API restent applicables. Conserver conditions, libellés et confirmations de publication dans l’agenda et de remise en brouillon ainsi que le parcours distinct de publication sur le site public. Le dialogue spécialisé d’édition/confirmation des informations publiques demeure fonctionnel. [Epic 23.19, AC 6 ; CAP-10]
7. **Validation et retour.** Given un formulaire valide, when Créer ou Enregistrer est utilisé, then effectuer les opérations existantes une seule fois, rejoindre la fiche créée ou modifiée, rafraîchir le contexte et afficher la confirmation habituelle. Sur erreur API, rester sur place avec une saisie éditable. Annuler, le retour navigateur et les liens du fil d’Ariane protègent les modifications non enregistrées. Les opérations d’organisation déjà persistées immédiatement conservent leur sémantique ; le retour reflète les changements réellement enregistrés, y compris si une opération ultérieure échoue. [Epic 23.19, AC 7]
8. **Recette.** Given les parcours prêts, when la recette est exécutée, then couvrir toute la matrice ci-dessous en création et modification selon la pertinence, y compris états historiques, droits, publication publique, erreurs, sortie, liens directs, clavier, thèmes clair/sombre et formats téléphone/ordinateur. Filmer les parcours pour revue PO et documenter la validation sur téléphone physique selon la disponibilité du matériel. [Epic 23.19, AC 8]

**Couverture produit :** CAP-4, CAP-5, CAP-10, A1–A3, B1, UX-DR11 ; [SPEC.md](../../SPEC.md), [DOMAIN.md](../../DOMAIN.md).

## Acceptance Criteria — Material 3 (UI)

- **M3-1. Composants Material.** Réutiliser `mat-form-field`, `mat-select`, datepicker, timepicker, `mat-slide-toggle`, chips, boutons, autocomplétion et `MatDialog` pour les confirmations ; conserver les contrôles métier et le fil d’Ariane partagé. Focus, tabulation, noms accessibles et validation explicite. Pour les dialogues conservés, suivre [les patterns de fermeture](../planning-artifacts/ux-design-dialog-patterns.md).
- **M3-2. Tokens et thème.** Utiliser les tokens `--mat-sys-*`, les couleurs sémantiques existantes et les mélanges autorisés ; contrôler le contraste en clair et sombre. La maquette fixe la disposition et les interactions, le thème HatCast fournit les styles de production.
- **M3-3. Mobile et tactile.** Cibles de 48 × 48 dp, noms accessibles français pour actions à icône seule, contrôle à 320–480 px, en portrait et paysage, zones sûres, clavier, défilement, zoom et visibilité du dernier champ et de l’erreur.
- **M3-4. Navigation membre.** Utiliser la top app bar et le contexte troupe/saison existants avec un écran de saisie dédié qui libère temporairement l’espace de la navigation globale. Restaurer la navigation habituelle au retour, conformément à [la navigation membre](../planning-artifacts/ux-hub-a-faire.md).
- **M3-5. Revue.** Parcourir la [checklist Material 3 HatCast](../../docs/v2/technical/FRONTEND_UI.md), documenter les points applicables, N/A et éventuelles dérogations.

## Tasks / Subtasks

- [x] Vérifier le checkout, la baseline locale, les dépendances intégrées, la maquette et les contrôles actuels ; créer la branche dans le worktree Codex existant, réserver les ports et préparer le runtime. (AC 1–8)
- [x] Définir les routes de création/modification, la résolution de contexte, les droits et les situations d’erreur/rechargement ; vérifier le conflit éventuel avec les slugs de détail et les liens historiques. Brancher les deux entrées existantes et le retour à l’origine. (AC 1, 6–7, M3-4)
- [x] Isoler la logique et les contrôles existants de leur hébergement `MatDialog` et les réutiliser dans la page et le dialogue `publicListing` selon leurs besoins. Construire les sections responsive et la barre d’actions ; assurer le focus et la lisibilité des erreurs. (AC 2–3, 6–7, M3-1–4)
- [x] Reprendre les modes de participation, catalogue et capacités ; tester créations et modifications, identités, champs historiques et restrictions. (AC 3–5, M3-1–3)
- [x] Préserver les droits partiels, mutations immédiates des organisateurs/catégories, publication, confirmations et informations publiques. Préserver la confirmation habituelle et les rafraîchissements au retour, même après persistance partielle. (AC 6–7)
- [x] Protéger les sorties internes et le retour navigateur en cas de saisie non enregistrée, et protéger la soumission en cours contre les doubles déclenchements. Tester annulation, navigation, erreur API et nouvel essai. (AC 1, 7)
- [x] Adapter les tests Angular ciblés du formulaire, routes, contexte, entrées et publication ; ajouter des tests de page pour les cas nouvellement introduits. Vérifier la régression des permissions et des parcours métier, exécuter le build web et les suites pertinentes. (AC 1–8, M3-5)
- [x] Mettre à jour la documentation normative pertinente pour la navigation et le formulaire effectivement livrés, et coordonner le diff avec les stories concurrentes. (AC 1–7)
- [x] Préparer les données fictives de la recette, exécuter et filmer les cas principaux et complémentaires, vérifier les deux thèmes et la checklist Material 3. (AC 8, M3-1–5)
- [x] Consigner la décision PO à partir de la recette vidéo et son autorisation de clôture locale. Le contrôle sur téléphone physique reste à effectuer. (AC 8, M3-3)

## Dev Notes

### Product and UX rules

- Le formulaire actuel `EventFormDialog` couvre déjà les trois hébergements : création, modification et édition `publicListing`. `submit()` assemble les payloads selon les droits et la nature, gère les dates civiles et les validations, puis enchaîne éventuellement l’édition et la publication/remise en brouillon. Il faut préserver les effets déjà persistés si une étape échoue.
- La maquette donne une présentation simplifiée de la modification : elle masque le contrôle de participation en édition. La règle canonique AC 4 demande de préserver le changement autorisé. Le code `canChangeAvailabilityMode`, `showWishEditor`, `onAvailabilityChange` et les protections API déterminent la disponibilité effective du contrôle. Même principe pour les champs catégorie, organisateur·ices et publication, conditionnés par le mode et les droits réels. Les natures restent gouvernées par les règles intégrées, même lorsqu’un exemple de la maquette simplifie les options.
- `canOpenEdit()` de `EventDetail` autorise plusieurs droits partiels, y compris la gestion des organisateurs ou de la composition. Ne pas imposer un droit de modification générale comme seule condition d’entrée. Résoudre chaque permission à partir de la saison/troupe/événement réels, et refuser les accès non autorisés ou archivés. Les contrôles API restent la référence de sécurité.
- `organizersChanged` et `categoriesChanged`, la mise à jour des compteurs saison, le changement de slug/format, l’analytics existant et les notifications de succès doivent être repris là où leur contexte est valide. Prévoir le rechargement après les opérations déjà enregistrées, même lorsque la personne annule le reste.
- Préserver les éventuels changements concurrents de 23.17 (répartition) et 23.20 (agenda mensuel) lors de l’intégration ; vérifier le diff avant de modifier les points communs.

### Frontend implementation guardrails

| Concern | Action |
|---|---|
| Formulaire | [event-form-dialog.ts](../../apps/web/src/app/pages/season-home/event-form-dialog.ts), [HTML](../../apps/web/src/app/pages/season-home/event-form-dialog.html), [SCSS](../../apps/web/src/app/pages/season-home/event-form-dialog.scss), [tests](../../apps/web/src/app/pages/season-home/event-form-dialog.spec.ts). Réutiliser initialisation, validations, catalogue, souhaits, capacités et mutations. |
| Entrées | [season-home.ts](../../apps/web/src/app/pages/season-home/season-home.ts) `openCreate()` / `reloadAfterMutation()` ; [event-detail.ts](../../apps/web/src/app/pages/event-detail/event-detail.ts) `canOpenEdit()` / `openEdit()` ; [event-infos-tab.ts](../../apps/web/src/app/pages/event-detail/event-infos-tab.ts) `confirmPublicListing()`. |
| Routes et contexte | [app.routes.ts](../../apps/web/src/app/app.routes.ts), [troupe-routes.ts](../../apps/web/src/app/core/navigation/troupe-routes.ts), [context-breadcrumb](../../apps/web/src/app/shared/context-breadcrumb/), [member-shell-nav-visibility.ts](../../apps/web/src/app/layout/member-shell/member-shell-nav-visibility.ts). Définir les routes canoniques avec les helpers existants, conserver les liens legacy et le contexte au retour. |
| Permissions | [organizer-permissions.ts](../../apps/web/src/app/core/permissions/organizer-permissions.ts), données `EventFormDialogData` et règles par événement. |
| Material et tokens | [FRONTEND_UI.md](../../docs/v2/technical/FRONTEND_UI.md) ; composants Material 3, tokens `--mat-sys-*`, contrôles partagés, une seule structure logique responsive. |
| Tests | `event-form-dialog.spec.ts`, `season-home.spec.ts`, `event-detail.spec.ts`, `event-infos-tab.spec.ts`, `app.routes.spec.ts`, `troupe-routes.spec.ts`, `context-breadcrumb.spec.ts`, `member-shell-nav-visibility.spec.ts`, tests de la nouvelle page et protections de navigation. |

### Explicit non-goals

- Évolution des règles métier de participation, des catalogues, des affectations ou des permissions API ; extension des capacités au-delà de celles livrées.
- Répartition automatique, reprise de données, calendrier mensuel, refonte du site public et du dialogue de confirmation publique.

### Dependencies

| Story | Status au démarrage | Relationship |
|---|---|---|
| 23.3a, 23.3, 23.5 | done | Catalogues et valeurs initiales par groupe. |
| 23.10, 23.11, 23.12 | done | Dates civiles, annonces, disponibilité simple. |
| 23.13, 23.14 | done | Sondages à choix, capacités, historique, affectations. |
| 23.15 | done, intégrée à la baseline | Confirmation des sélections ; préserver, sans dépendance d’ordre supplémentaire. |
| 23.17, 23.18 | backlog dans la baseline | Indépendantes selon PLAN.md. |

### Matrice de recette et preuves attendues

Utiliser des données fictives isolées et des dates futures dans la saison de test. Chaque scénario de la maquette est joué en création puis réouverture/modification, sur téléphone et ordinateur ; contrôler les champs persistés sur la fiche et les vues concernées.

| Cas | Observations attendues |
|---|---|
| Spectacle (Cabaret, autre format actif) | Dates et horaires facultatifs, catégorie et organisateurs selon mode/droits, billetterie, type/format, brouillon puis publication ; composition et disponibilité habituelles. |
| Stage à choix | Stagiaire 12, Coach 2, Observation et Aide à l’organisation sans plafond ; ajout/recherche/création, renommage, réutilisation catalogue, retrait autorisé et « Tout retirer » en création ; relire les identités et capacités. |
| Entraînement à disponibilité simple | « Pas dispo » / « Dispo », sans souhait personnalisé ; modifier puis vérifier les réponses. Tester le stage équivalent et les modes informatifs de stage/entraînement. |
| Entraînement à choix | Participer 14, Coach 2, Observer sans plafond ; plusieurs et longs libellés, valeurs 1 et 100, vide, 0, 101, décimales ; erreurs visibles et correction. |
| Annonce sans sondage | Aucune action de disponibilité ; publication et visibilité habituelles. Tester aussi une annonce avec disponibilités activées. |
| Historique | Événement avec réponses et affectations existantes, type/catégorie archivés ou manquants, changement verrouillé, anciennes dates, suspension/reprise ; les données et identités survivent à l’édition ou au refus serveur. |
| Publication | Publier un brouillon ; annuler puis confirmer une remise en brouillon. Depuis la fiche, ouvrir le dialogue spécialisé public, vérifier modification/aperçu/confirmation, distinction agenda/site public et erreurs. |
| Droits | Administrateur groupe/saison, organisateur saison/événement, droits limités à composition/billetterie/organisateurs selon les fixtures, membre ordinaire et accès direct refusé ; groupe/saison erronés, événement archivé, état périmé. Vérifier l’API en cas de refus. |
| Navigation et erreurs | Depuis saison/détail, retour après succès, annulation et confirmation de sortie avec modifications ; lien fil d’Ariane, retour navigateur, rechargement et URL directe, contexte et slug corrects. Erreur API et nouvel essai, double clic, persistance immédiate organisateurs/catégories et échec de publication après mise à jour. |
| Mise en page | ≥ 840 px et téléphone 320–480 px, clair/sombre, portrait/paysage, zoom, clavier et focus, très longs choix, barre d’actions visible, dernière section atteignable, restauration de la navigation au retour. |

**Conditions techniques de recette :**

- `npm run test -w @hatcast/web -- --no-watch` (tests ciblés par `--include` pendant le développement) ; build web `npm run build -w @hatcast/web`. Si l’API doit être touchée, `cd services/api && ./gradlew test` et tests d’intégration concernés ; `./scripts/run-tests.sh` pour la vérification V2 complète.
- Playwright isolé selon [DEVELOPMENT.md](../../DEVELOPMENT.md) et [workflow BMad](../../_bmad/custom/story-branch-workflow.md), avec ports indépendants 4200/8080 libres, API profil e2e et `PLAYWRIGHT_REUSE_SERVERS=0`. Sélectionner les scénarios réels couvrant la nouvelle page et les régressions ; conserver la preuve ou la disposition selon le contrôleur d’E2E.
- Pour la recette filmée de l’agent, démarrer `./scripts/start-dev.sh --offline` dans ce worktree (H2 seed propre), vérifier front `/connexion`, API `/actuator/health` et proxy `/v1/auth/me` à 401 sans session. Utiliser les URL effectivement affichées, une identité seed pour laquelle les droits nécessaires ont été vérifiés et les fixtures locales pour les permissions partielles. Filmer les parcours sur le navigateur en dimensions mobile et desktop, avec actions et observations vérifiables. Joindre la vidéo au fil pour décision du PO ; préciser l’émulation et les observations sur appareil physique. Si Patrice souhaite montrer lui-même un point, utiliser le panneau de la skill `recette-video` selon AGENTS.md.
- Pour un test humain sur téléphone, utiliser l’URL Tailscale avec le port explicite si disponible et garder la stack active. Contrôler séparément sur appareil physique le clavier, les zones sûres et les gestes navigateur. Toute preuve et éventuelle dérogation seront renseignées à l’issue du développement.

## Dev Agent Record

### Agent Model Used

Codex.

### Completion Notes List

- Préparation le 20/12/2026 : worktree Codex existant associé à la branche demandée, depuis `v2` locale `b5ad7df3` (planification `d86b8c36` et intégration de 23.15 présentes). `origin/v2` était en retard ; aucune actualisation distante nécessaire.
- Runtime BMad épinglé 6.12.0, Node/NPM, JDK, dépendances Angular et Chromium vérifiés prêts par `story-worktree-runtime.sh prepare`. Ports locaux réservés (front 20068, API 20069 lors de la préparation ; relire au lancement). Ports fixes E2E libres lors du contrôle.
- Base de non-régression Angular : 318 tests réussis sur les 8 suites existantes citées dans les garde-fous (Node 26 avec `NODE_OPTIONS=--no-webstorage`). Avertissements de compilation existants, notamment projection `mat-optgroup` du formulaire et dépréciations Sass ; vérifier la projection des options lors de la reprise du formulaire.
- Implémentation achevée dans le worktree dédié : routes canoniques `/saison/:troupeSlug/:seasonSlug/evenement/nouveau` et `/saison/:troupeSlug/:seasonSlug/event/:eventSlug/modifier`, résolution et permissions par la saison/fiche réelle. Hébergement pleine page du même formulaire, avec composants Material et fragments partagés pour le dialogue public. Retour vers la fiche ou la saison avec onglet/vue d’origine, protection des sorties et du double enregistrement. Une édition déjà persistée avant un échec ultérieur actualise les identités de souhaits et la référence de retour ; les erreurs asynchrones déclenchent le rafraîchissement du formulaire et permettent le nouvel essai. Les opérations immédiates d’organisation et de catégorie sont relues à l’ouverture du détail.
- Tests finaux : **330 tests Angular réussis sur 9 suites** (formulaire, nouvelle page, saison, détail, publication, routes, navigation et contexte). Build Angular réussi avec `NG_BUILD_MAX_WORKERS=2` et `NODE_OPTIONS=--no-webstorage --max-old-space-size=4096` (avertissements Sass et budgets de styles préexistants). E2E isolé `chromium-23-19` réussi (auth + création, modification, rechargement, retour protégé, erreur PATCH simulée et nouvel essai, cible tactile). [Attestation E2E](e2e-evidence/23-19-creer-et-modifier-un-evenement-en-pleine-page.json).
- Recette Playwright filmée et réellement exécutée sur API locale H2, avec les identités seed fictives. Trois vidéos remises dans ce fil : ordinateur (spectacle et stage à choix), mobile sombre (entraînement simple, entraînement à choix, annonce et annulation), complément (états et protections). Les cinq créations puis modifications persistées ont été rejouées sur l’interface finale ; les vingt écrans correspondants ont été contrôlés à 1280 × 900 et 390 × 844, sans débordement horizontal et avec actions visibles dans le viewport.
- Compléments réussis : accès direct/rechargement ; très long choix, capacités 1, 100, vide et 101 refusé ; échec PATCH simulé, conservation de la saisie et correction ; publication du stage ; annonce avec disponibilité activée ; annulation puis confirmation d’une remise en brouillon ; stage à disponibilité simple ; accès direct création refusé à un membre ordinaire ; ajout d’une organisatrice événement persisté après Annuler et droits partiels constatés (titre verrouillé, billetterie éditable) ; dialogue de confirmation de publication publique réel. Un membre a voté « Stagiaire », l’organisateur l’a affecté, puis le serveur a refusé la suppression du choix avec réponses. Le retour à Équipe préservait l’affectation.
- Revue responsive supplémentaire : 320 px en portrait avec souhait long, 740 × 360 en paysage sombre, clavier Tab jusqu’à la description, confirmation de sortie via le fil d’Ariane et retour navigateur, restauration de l’onglet Équipe. Les cibles des souhaits, du calendrier, des actions, de l’organisateur et du fil d’Ariane ont été adaptées à 48 px ; les interrupteurs Material ont une zone tactile mesurée de 52 × 48 px. Bandeau PWA réservé en flux pour éviter de cacher le contexte.
- Checklist M3 : composants Material, tokens thème, contraste visuel clair/sombre, libellés accessibles, responsive, actions persistantes, restauration de la navigation et tests des templates vérifiés. Onglets propres au formulaire et rail dédié N/A. La confirmation spécialisée conserve son rendu et ses tests. Émulation Chromium ; validation sur téléphone physique (clavier système, zones sûres réelles) et zoom natif à effectuer. Le PO reste décisionnaire de la recette et de la clôture.

- Recette manuelle PO sur ordinateur, filmée le 20 décembre 2026 (session `317d73d7-346c-4a6b-93e6-44f5508c140c`, média privé hors dépôt). À 00:40–01:40, Patrice vérifie le passage à la pleine page, le changement de nature vers Stage, la participation facultative, les capacités et la lisibilité de cinq choix ; à 01:43–02:05, création en brouillon puis ouverture de l’édition préremplie, fil d’Ariane et champs d’administration. À 02:06–02:13, validation orale explicite de la recette sur ordinateur. Aucune anomalie signalée. La sauvegarde en édition et la publication ne sont pas exécutées dans cette prise ; les vérifications agent précédentes les couvrent. La recette sur téléphone physique reste à effectuer. Clôture locale autorisée explicitement par Patrice le 22 décembre 2026, malgré le contrôle téléphone physique restant.

- Clôture le 22 décembre 2026 : réconciliation avec `v2` locale `6a471462` (23.17, 23.20, 23.2, corrections des cartes et artefacts RC). Seule l’entrée 23.19 est modifiée dans le tracker courant, les entrées récentes sont préservées. **492 tests Angular réussis sur 12 suites**, build Angular réussi et E2E isolé `chromium-23-19` réussi (authentification + scénario), attestation actualisée. La recette Mac est validée et la clôture locale autorisée ; aucune recette sur téléphone physique n’a été effectuée.

### File List

- `_bmad-output/implementation-artifacts/23-19-creer-et-modifier-un-evenement-en-pleine-page.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml` (contrôleur de statut)
- `PLAN.md`, `SPEC.md` (état de livraison et comportement de navigation)
- `apps/web/src/app/app.routes.{ts,spec.ts}`, `app.scss`
- `apps/web/src/app/core/navigation/troupe-routes.{ts,spec.ts}`
- `apps/web/src/app/layout/member-shell/member-shell-nav-visibility.spec.ts`
- `apps/web/src/app/shared/context-breadcrumb/context-breadcrumb.scss`
- `apps/web/src/app/pages/season-home/event-form-page.{ts,html,scss,spec.ts}`
- `apps/web/src/app/pages/season-home/event-form-dialog.{ts,html,scss,spec.ts}`, `season-home.{ts,spec.ts}`
- `apps/web/src/app/pages/event-detail/event-detail.{ts,spec.ts}`
- `apps/web/playwright.config.ts`, `apps/web/e2e/story-23-19-event-form-page.spec.ts`
- `_bmad-output/implementation-artifacts/e2e-evidence/23-19-creer-et-modifier-un-evenement-en-pleine-page.json`

### Change Log

- 2026-12-20 : création et préparation de la story à partir de la décision PO et de la maquette validée.
- 2026-12-20 : implémentation, vérifications ciblées, build, attestation E2E et recette vidéo ; passage en revue locale.
- 2026-12-22 : recette Mac validée, réconciliation du tracker et revalidation sur la base v2 actuelle, clôture locale.

### Validation create-story

- [x] AC métier numérotés et sourcés.
- [x] Section Material 3 adaptée à la story.
- [x] Tâches référencées aux AC et M3.
- [x] Liens vers les fichiers existants à réutiliser.
- [x] Commandes de tests web et API documentées selon périmètre.
