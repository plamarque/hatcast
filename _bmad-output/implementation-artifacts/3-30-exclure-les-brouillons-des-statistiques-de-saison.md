---
feature_branch: feat/3-30-exclure-les-brouillons-des-statistiques-de-saison
baseline_commit: 9b6da2fa0445a6909b5c08f86bc174ec424b892f
---

# Story 3.30 : Exclure les brouillons des statistiques de saison

Status: done

## Story

En tant que membre, je veux consulter les statistiques des événements publiés afin de connaître mes participations sur la saison.

## Acceptance Criteria

1. Un spectacle ou une activité en brouillon est absent des listes, dates et cellules des familles et de « Tous rôles », même avec une composition validée.
2. Les compteurs par rôle, mois, événement et saison, le total des activités et le nombre de compositions confirmées excluent les brouillons. Les événements publiés gardent leurs règles de calcul.
3. Les filtres par catégorie, événement et sélection d’événements ne réintroduisent aucun brouillon. Une sélection composée uniquement de brouillons donne des statistiques vides pour les membres actifs.
4. Le CSV reprend seulement les spectacles publiés et les agrégats des activités publiées.

Sources communes : [Story 3.30](../planning-artifacts/epics.md), [BUG-290](../../ISSUES.md), [règles de saison](../../DOMAIN.md).

**UI : N/A** — correction de l’API sans modification sous apps/web/.

## Tasks / Subtasks

- [x] Filtrer les événements publiés avant la séparation des périmètres (AC 1–3).
- [x] Vérifier les deux périmètres, totaux et filtres avec les tests Gradle (AC 1–3).
- [x] Vérifier les données du détail mobile et du CSV et documenter les résultats (AC 1, 4).

## Dev Notes

Le [service](../../services/api/src/main/kotlin/com/hatcast/api/season/SeasonStatisticsService.kt) utilise la règle [isPublished](../../services/api/src/main/kotlin/com/hatcast/api/event/EventDraftVisibility.kt) fondée sur availabilityOpenedAt. La [vue](../../apps/web/src/app/pages/season-home/season-statistics.ts) et [l’export](../../apps/web/src/app/pages/season-home/season-statistics-export.ts) consomment les données de l’API. La capture mobile montre des activités sans statut dans le détail. Le statut de publication se vérifie côté serveur.

## Dev Agent Record

### Agent Model Used

Codex

### Completion Notes List

- La branche a été créée sur le parent du commit de synchronisation du tracker `54b730cd`. Le journal Git confirme la baseline du frontmatter. Le script de vérification de branche a renvoyé une baseline indisponible (BUG-292).
- Le test de régression a échoué avant correction. Deux brouillons en avril ajoutaient un mois et portaient le nombre de compositions confirmées de 1 à 2. Le test compare toute la réponse avec et sans brouillons, y compris les cellules, les totaux et les données de l’export. Le spectacle publié contribue aux familles et l’atelier publié contribue à « Tous rôles ».
- Le filtre `isPublished()` précède la sélection par catégorie et par identifiant. Les deux périmètres et les libellés de rôles locaux utilisent cette même sélection.
- La page Saison construit ses options de filtre depuis `events`. Le détail mobile utilise `events` ou `activities` selon le périmètre. Le téléchargement recharge toute la saison et construit les colonnes depuis `events`, `monthKeys` et les compteurs retournés par l’API.
- 151 tests Gradle réussis, aucun ignoré, sur les quatre suites SeasonStatistics et les six suites d’intégration EventController, CompositionDraw, AccountDeletion, GuestInvitationAccess, TroupeCreation et TroupeMembershipLifecycle. Les événements simulés des tests de cellules et du service portent désormais leur date de publication.
- 47 tests Angular réussis sur les quatre suites de la page Saison, des statistiques, de leurs utilitaires et du CSV sous Node 22. Sous Node 26, les 28 tests de la page Saison échouaient sur le stockage local. Les vérifications portent sur des données de test locales. La recette utilise Chromium en émulation mobile et des données fictives.

- Recette vidéo validée par Patrice sur Chromium 390 × 844. L’agenda présente le Match des étoiles publié le 15 mars et le Match des comètes en brouillon le 12 avril. Les détails Jeu et Tous rôles affichent une participation et une disponibilité pour le 15 mars. Le CSV téléchargé contient 32 membres, un mois et un spectacle. Le brouillon et le mois d’avril sont absents.
- Après reprise de la branche locale v2 comprenant la story 3.31, les 152 tests API et 47 tests Angular ciblés passent.

### File List

- `services/api/src/main/kotlin/com/hatcast/api/season/SeasonStatisticsService.kt`
- `services/api/src/test/kotlin/com/hatcast/api/season/SeasonStatisticsServiceTest.kt`
- `services/api/src/test/kotlin/com/hatcast/api/season/SeasonStatisticsEventCellTest.kt`
- `SPEC.md`, `DOMAIN.md`, `ISSUES.md`
- Fiche 3.30 et `sprint-status.yaml`

### Change Log

- 2026-12-26 : création de la fiche depuis le modèle de story.
- 2026-12-26 : filtre commun, scénarios de régression et documentation des deux périmètres.
- 2026-12-26 : validation de la recette mobile par Patrice et clôture locale.

### Validation create-story

- [x] Critères métier numérotés et sourcés.
- [x] UI : N/A explicite.
- [x] Tâches liées aux critères et références du code.
- [x] Vérification API prévue avec `./gradlew test`.
