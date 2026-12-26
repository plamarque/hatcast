---
feature_branch: feat/3-31-archiver-un-message-en-brouillon
baseline_commit: 9b6da2fa0445a6909b5c08f86bc174ec424b892f
---

# Story 3.31 : Archiver un message en brouillon

Status: done

<!-- frontmatter: `feature_branch` + `baseline_commit` are supplied by create-story via `./scripts/v2/story-branch.sh start 3-31-archiver-un-message-en-brouillon` from clean v2. Never add the derived machine-local worktree path. -->

<!-- Copier ce fichier pour une nouvelle story. Commande BMad : /bmad-create-story — inclure ce template si le skill ne le charge pas automatiquement. -->

## Story

En tant que responsable d’une annonce, je veux retirer un brouillon des listes courantes et pouvoir le récupérer.

## Acceptance Criteria

1. Un administrateur de troupe ou de plateforme, ou un organisateur de saison membre actif, peut archiver un brouillon en mode INFORMATION depuis sa fiche après confirmation. Annuler conserve le brouillon. [Story 3.31, BUG-291]
2. L’archivage conserve les données, met à jour le compteur et retire le brouillon des listes courantes. La fiche permet de restaurer le brouillon sans le publier. [Story 3.31, FR12–13]
3. Un simple membre ou un organisateur du seul événement ne peut déclencher ces actions. Le serveur vérifie la portée, le mode et l’absence de publication sous verrou. Une publication concurrente empêche l’archivage du brouillon. [Story 3.31, BUG-291]
4. Les actions générales des administrateurs sur les autres événements conservent leurs droits et leur comportement. [FR12]

## Acceptance Criteria — Material 3 (UI)

- M3-1. Réutiliser le menu Material, ConfirmDialog et MatSnackBar.
- M3-2. Réutiliser les styles et tokens Material existants.
- M3-3. Vérifier le menu à 480 px et moins, les cibles de 48 dp et le nom accessible français.
- M3-4. Hors périmètre, aucune modification de navigation.
- M3-5. Vérifier la [grille M3](../../docs/v2/technical/FRONTEND_UI.md) et UX-DR11.

## Tasks / Subtasks

- [x] API et droits, tests ./gradlew test (AC 1–4).
- [x] Fiche et confirmation, tests npm run test (AC 1–4, M3-1 à M3-5).
- [x] Vérifier la compilation et documenter les résultats.

## Dev Notes

- Base vérifiée par git merge-base HEAD v2 et parent du commit de synchronisation du tracker. Le contrôleur retourne unavailable.
- [EventService](../../services/api/src/main/kotlin/com/hatcast/api/event/EventService.kt) utilise availabilityOpenedAt pour la publication. Le mode INFORMATION couvre les annonces historiques et les événements génériques sans réponse demandée.
- [EventDetail](../../apps/web/src/app/pages/event-detail/event-detail.ts) expose Désactiver aux administrateurs. Les organisateurs de saison peuvent créer et modifier les informations. Réutiliser les mutations existantes avec vérification spécifique au brouillon.
- Hors périmètre : suppression définitive et modification des droits sur les publications.

## Dev Agent Record

### Agent Model Used

Codex

### Completion Notes List

- 26 tests API réussis (EventControllerIntegrationTest ciblé, EventServiceUpdateTest, SeasonEventCountIntegrationTest, EventArchivedNotificationIntegrationTest). Vérification des droits, du filtre upcoming, du compteur, de la restauration et du conflit après publication. La liste API all inclut les archives.
- 132 tests Angular réussis (event-detail, event-infos-tab, event-api). Compilation de production réussie avec avertissements Angular, Sass et budgets CSS.
- Playwright local sur données fictives, Chromium 390 × 844, scénario ponctuel avec profil administrateur. Création depuis Mon agenda, annulation, archivage, rechargement, restauration puis rechargement. Statut et bouton Publier vérifiés. Menu et action ≥ 48 px après animation, aucun débordement horizontal. Aucun essai sur téléphone physique.
- Revue M3 : menu, icônes décoratives, dialogue avec Annuler, retour par snackbar, libellés français et styles existants vérifiés. Onglets, navigation, thème global et formulaires hors périmètre.
- La restauration passe par la fiche, accessible avec son lien après avoir quitté la page. Aucun écran de consultation des archives ajouté.

### File List

- SPEC.md, fiche 3.31 et sprint-status.yaml.
- services/api : EventController.kt, EventService.kt et EventControllerIntegrationTest.kt.
- apps/web : event-api.service.ts et son test, event-detail et event-infos-tab (TypeScript et HTML), event-detail.spec.ts.

### Change Log

- 2026-12-26 : création de la fiche, implémentation et vérification locale.
- 2026-12-26 : recette mobile filmée validée par Patrice et compilation de clôture réussie.

### Validation create-story

<!-- Après rédaction, vérifier : -->

- [x] AC métier numérotés et sourcés (epics / FR)
- [x] Section **Material 3** remplie **ou** **UI : N/A** explicite
- [x] Tasks référencent les numéros d’AC (y compris M3-x si UI)
- [x] Liens vers fichiers code existants à réutiliser
- [x] `npm run test` / `./gradlew test` mentionnés si touch web/API
