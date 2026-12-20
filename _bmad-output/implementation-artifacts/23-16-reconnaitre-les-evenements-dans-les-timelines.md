---
feature_branch: feat/23-16-reconnaitre-les-evenements-dans-les-timelines
baseline_commit: 1943dbcf
---

# Story 23.16 : Reconnaître les événements dans les timelines

Status: done

## Story

En tant que membre, je veux reconnaître visuellement les événements dans Accueil et Mon agenda, afin de parcourir rapidement ma timeline et de retrouver la date, le titre et ma disponibilité ou mon rôle.

## Acceptance Criteria

1. **Étant donné** une carte d'événement sur Accueil ou Mon agenda, **lorsqu'elle** s'affiche, **alors** sa vignette réelle est visible à côté du titre, à peu près sur deux lignes de titre ; la date reste dans sa colonne et le titre reste lisible, y compris s'il est long. La [variante A du comparatif](../planning-artifacts/ux-timeline-vignettes-comparatif.html) est la référence de disposition, pas une spécification de couleurs. [Source : décision utilisateur ; epic 23.16]
2. **Étant donné** un événement pour lequel une disponibilité ou un rôle est affiché, **lorsque** la carte est rendue, **alors** cette information et son action éventuelle apparaissent dans un bandeau allongé sous le contenu, visible et lisible. Les libellés, couleurs sémantiques, droits, états et actions existants (disponibilité, rôle, confirmation et lecture seule) restent corrects ; le bandeau n'invente pas d'action pour un état non interactif. Les événements informatifs ne reçoivent pas de contrôle de disponibilité fictif. [Source : décision utilisateur ; epic 23.16]
3. **Étant donné** une vignette personnalisée, héritée, standard ou générique, **lorsque** la carte est visible, **alors** elle utilise la résolution existante autorisée pour le membre ; l'image est lisible sans recadrage destructeur du texte. Une image absente, indisponible ou en erreur ne masque ni contenu ni actions et ne casse pas la liste. Préserver les frontières d'accès ; ne pas rendre publiques des images privées. [Source : `PublicAgendaThumbnailService` ; décision utilisateur]
4. **Étant donné** une liste d'événements variés, **lorsque** l'utilisateur la parcourt, **alors** la date, le statut de l'événement, les informations existantes et l'ouverture de l'événement restent disponibles ; l'action sur le bandeau ne déclenche pas accidentellement l'ouverture de la carte. Pas de changement des règles métier. Vérifier si le correctif du mois `032f3679` a été intégré avant de démarrer et conserver l'affichage du mois s'il est présent ; ne pas supposer sa clôture. [Source : carte partagée ; correctif séparé]
5. **Étant donné** les thèmes clair et sombre et des écrans mobiles ou larges, **lorsque** les cartes sont affichées, **alors** images, dates, titres, statuts et bandeaux restent lisibles sans chevauchement ni débordement ; comparer plusieurs vignettes réelles, un titre long et les états « Comédien », « Dispo », « Non renseigné » et « Pas dispo ». [Source : essai UX utilisateur]

## Acceptance Criteria — Material 3 (UI)

- **M3-1.** Réutiliser les contrôles Angular Material et composants partagés adaptés ; préserver sémantique bouton, clavier, focus et noms accessibles. Un état non interactif ne doit pas se présenter comme un bouton.
- **M3-2.** Utiliser les tokens Material et les couleurs sémantiques de participation existantes, sans reprendre les couleurs approximatives de la maquette. [Source : `docs/v2/technical/FRONTEND_UI.md`, UX-DR11]
- **M3-3.** Vérifier les cibles tactiles ≥ 48 × 48 dp, le contraste, le zoom et la lisibilité à ≤ 480 px ; pas d'information transmise uniquement par couleur ou image.
- **M3-4.** Navigation globale inchangée : N/A.
- **M3-5.** Parcourir la checklist M3 de `docs/v2/technical/FRONTEND_UI.md` et documenter les éventuelles dérogations et points N/A.

## Tasks / Subtasks

- [x] Créer un worktree dédié depuis `v2` après vérification de son état et du correctif des mois ; renseigner la baseline selon le workflow du dépôt. (AC 4)
- [x] Examiner la carte partagée et l'accès aux vignettes ; choisir un chargement autorisé et robuste, y compris pour les listes et les erreurs. (AC 1, 3)
- [x] Adapter la carte et le rendu de participation selon la variante A, sans changer les actions ni les états métier. (AC 1–4, M3-1–3)
- [x] Vérifier les cas mobile/desktop et clair/sombre avec vraies images, titres longs, états variés et interaction clavier ; noter le résultat. (AC 5, M3-3, M3-5)
- [x] Ajouter ou adapter des tests pertinents de la carte et des vues ; exécuter les tests web ciblés et les vérifications du dépôt adaptées aux changements. (AC 1–5)

## Dev Notes

- Composant partagé : `apps/web/src/app/shared/participation/agenda-event-card.{ts,html,scss}` ; consommateurs `pages/member-home-todo/member-home-todo.html` et `pages/user-agenda/user-agenda.html`. Examiner aussi `agenda-participation-status` et `AgendaEventActionsService` avant toute modification des actions.
- Vignettes : `apps/web/src/app/shared/public-thumbnail/public-thumbnail-panel.ts` expose le chemin membre ; `services/api/src/main/kotlin/com/hatcast/api/event/PublicAgendaThumbnailService.kt` résout événement, catégorie, format et générique. Vérifier le contrat réel pour tous types et permissions avant de choisir le chargement ; éviter les requêtes inutiles et les fuites mémoire.
- La maquette compare quatre colonnes ; **A** est retenue. Ses textes et couleurs sont indicatifs ; le rendu de production doit respecter le design system et tous les états réels.
- La maquette utilise les fichiers standard du dépôt par chemins relatifs ; aucun contenu privé n'y figure. Elle est une aide visuelle statique, pas une validation sur téléphone.
- Le commit `032f3679` se trouvait dans un worktree détaché et n'était pas intégré à `v2` au moment de la rédaction. Une conversation séparée traite sa clôture ; revérifier l'état réel au démarrage.

### Explicit non-goals

- Modifier la fiche détaillée, la création des vignettes, les règles de disponibilité ou les données métier.
- Rendre publiques les vignettes privées ou modifier le thème global.

### Dependencies

- Correctif des mois : coordination avec sa clôture séparée, sans présumer de son résultat.
- Stories 23.13–23.15 : aucune dépendance d'ordre imposée.

## Dev Agent Record

### Agent Model Used

Codex.

### Completion Notes List

- Base locale `1943dbcf` : correctif des mois présent. Carte partagée adaptée à la variante A ; vignette chargée via le point membre existant, avec repli en cas d’erreur.
- Tests ciblés : 102 tests réussis (carte, participation, Accueil, Mon agenda et agenda saison) avec `NODE_OPTIONS=--no-webstorage` sous Node 26.
- Recette manuelle sur téléphone effectuée par Patrice le 20 décembre 2026 ; aucun résultat détaillé communiqué.
- Recette locale H2 avec vignettes réelles : Mon agenda à 390 × 844 et 1280 × 900 en clair et sombre, Accueil en clair sur grand écran ; aucun chevauchement constaté sur les cartes observées. Zoom navigateur 200 % contrôlé sur Accueil. Émulation navigateur, sans téléphone physique.
- Contraste : les libellés blancs des bandeaux étaient insuffisants ; bandeaux allongés assombris et texte agrandi. Calcul sur les extrémités des dégradés après correction : minimum 4,95:1 (jaune), les autres ≥ 5,69:1. Les tests ciblés passent à nouveau (102).
- Recette complémentaire sur données fictives H2 : rôle Comédienne confirmé avec emoji et titre de 83 caractères, dans Accueil à 390 pixels CSS en clair et sombre, puis à 1281 pixels CSS en sombre ; titre intégral, date, vignette et bandeau lisibles sans chevauchement ni débordement horizontal constaté. Accueil mobile en clair et sombre également examiné avec les états Dispo, Non renseigné et Pas dispo. Base locale restaurée après recette. Aucun téléphone physique utilisé. Navigation et dialogues hors périmètre.

### File List

- `apps/web/src/app/shared/participation/agenda-event-card.{ts,html,scss,spec.ts}`
- `apps/web/src/app/shared/participation/agenda-participation-status.{ts,html,scss}`
- `apps/web/src/app/shared/participation/participation-event-cell.{ts,scss}`
- `apps/web/src/styles/_hatcast-agenda-event-card.scss`
- `SPEC.md`, `PLAN.md`, tracker et artifacts de préparation 23.16.

### Checklist M3

- Composants et états partagés, libellés, focus et couleurs sémantiques conservés ; bandeaux interactifs de 48 px minimum, contraste calculé et zoom 200 % contrôlés.
- Navigation globale, onglets et dialogs : N/A ; aucune dérogation UI ajoutée.

### Change Log

- 2026-12-20 : création de la story à partir de la variante A validée.
- 2026-12-20 : implémentation et vérifications locales de la variante A.
