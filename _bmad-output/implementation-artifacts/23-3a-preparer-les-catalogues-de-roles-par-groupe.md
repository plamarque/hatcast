---
feature_branch: codex/23-3a-catalogues-roles
baseline_commit: 68dea411fde1a26d425a1eecc5f973f144e0d067
---

# Story 23.3a : Préparer les catalogues de rôles par groupe

Status: done

## Story

En tant que responsable technique, je veux préparer des catalogues de rôles propres à chaque groupe, afin de préserver les données existantes avant d'activer les rôles personnalisés.

## Acceptance Criteria

1. Chaque groupe nouveau ou existant dispose de définitions autonomes initialisées depuis les modèles existants ; leurs identités restent stables et les clés historiques conservent leur sens.
2. Les références sont résolues et vérifiées dans le contexte du groupe autorisé. Les données, affectations, historiques et audits existants sont préservés ; une correspondance vérifiable, une transition compatible et un retour arrière sont préparés avant toute opération réelle.
3. Les définitions archivées restent résolubles pour les références existantes et les besoins déjà offerts restent utilisables.
4. Cette étape ne propose pas de nouveaux rôles personnalisés dans les événements ni ne permet leur activation par un autre chemin avant la livraison complète de 23.3. Les rôles historiques restent utilisables comme auparavant.

**Couverture produit :** [epic 23](../planning-artifacts/association-groups/epics.md), [CAP-4](../specs/spec-association-groups/SPEC.md), AD-2, AD-3, AD-5, AD-14 et AD-15 du [contrat d'architecture](../planning-artifacts/architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md).

**UI : N/A** — préparation technique sans changement sous `apps/web/`.

## Tasks / Subtasks

- [x] (AC1) Persister un instantané autonome des rôles historiques du groupe, initialiser les groupes existants et futurs, conserver l'identité par clé.
- [x] (AC2, AC3) Résoudre les définitions dans le groupe propriétaire et valider les besoins explicitement fournis ou issus des modèles ; préserver les besoins déjà offerts lors d'un archivage.
- [x] (AC4) Maintenir la liste historique côté serveur, les contrôles par besoins offerts et les préférences historiques. Aucun endpoint ni modèle public de gestion des catalogues.
- [x] (AC2) Documenter correspondance, vérifications et rollback, et mettre à jour DOMAIN/ARCH.
- [x] (AC1–AC4) Vérifier migration, isolation, activation interdite et régressions API (`./gradlew test` ciblé).

### Review Findings

Revue adversariale (quatre lecteurs indépendants : Blind Hunter, Edge Case Hunter, Verification Gap, Acceptance Auditor).

- [x] [Review][Patch] Résoudre les références explicites dans le groupe autorisé, y compris dans les candidatures, affectations et écritures historiques, et contrôler les besoins normalisés. BUG-211.
- [x] [Review][Patch] Préserver l'absence de résolution pour les modes informatif et disponibilité simple. BUG-212.
- [x] [Review][Patch] Empêcher une écriture de métadonnées sur une entité groupe périmée d'écraser le catalogue. BUG-213.
- [x] [Review][Patch] Vérifier les cas des besoins implicites d'un type, de la réduction d'un besoin archivé et du refus hors périmètre.
- [x] [Review][Patch] Utiliser le vrai schéma V109 → V110, avec des relevés des références, des audits et des chances, et rendre le runbook vérifiable par propriétaire, y compris les valeurs nulles et le marqueur de baseline.

**Résultat de la revue :** cinq ensembles de corrections traités, aucun point bloquant restant dans le périmètre. Les libellés historiques et la portée globale des préférences restent volontairement en place jusqu'aux stories de gestion prévues.

## Dev Notes

- Choix physique : instantané JSON dans `troupes.role_catalog` (V110), avec défaut SQL stable pour les anciens écrivains et initialisation Kotlin dans `TroupeEntity`. Le couple `(troupe_id, roleKey)` est l'identité ; la position est indépendante de l'ordre de tirage.
- Réutilisation de `RoleKeys`, `RoleLabels` et `RoleTemplates` ; `EventService` valide à partir de la saison autorisée. Les consommateurs historiques restent contraints par les besoins d'événement ou les listes historiques.
- Les archives sont résolubles, les besoins existants utilisables. La gestion (création, renommage, archivage) et l'activation des rôles ajoutés relèvent de 23.3 ; les préférences par groupe relèvent de 23.4.
- Transition détaillée : [group-role-catalogs.md](../../docs/v2/migration/group-role-catalogs.md).

## Dev Agent Record

### Completion Notes List

- Migration V110 additive, validation en contexte groupe, tests dédiés et documentation.
- Première passe API : 127 tests réussis, comprenant migration, création groupe, événements, disponibilités, affectations, règles de statistiques et migration des préférences.
- Passe finale API : 109 tests réussis (recouvrement avec la première passe), comprenant la recette complète de rôle archivé, les refus d'activation par les besoins, réponses, affectations et préférences, ainsi que tirage, statistiques et audit. Tests exécutés sur H2, aucun échec ni test ignoré dans ces deux passes.
- V110 vérifiée via Flyway sur H2 et sur PostgreSQL 16.15 local jetable, après installation du vrai schéma V109 et insertion de réponses wildcard, préférences explicites, audits, snapshots et historiques de chances. Comparaison exacte des contenus des tables historiques avant et après V110, initialisations SQL/Kotlin identiques, écriture ancienne et nouvelle migration idempotente vérifiées.
- Revue de code : 170 tests API H2 réussis (11 classes) après correction, zéro échec et zéro test ignoré. Une exécution supplémentaire du test de migration sur PostgreSQL 16.15 a réussi. Les trois requêtes PostgreSQL du runbook ont été exécutées sur le conteneur jetable : détection d'une définition altérée, d'un rôle absent du groupe propriétaire et d'une référence JSON nulle ; conteneur supprimé après recette.
- Les tests étendus couvrent le refus de rôle hors périmètre, la création par défaut de type, la réduction du besoin archivé, les modes sans rôles et deux transactions concurrentes sur le groupe. BUG-211 à BUG-213 corrigés et vérifiés localement.
- Aucune migration distante exécutée. Vérifications avant promotion sur les données de recette réelles à effectuer selon le cycle de release.
- Recette vidéo de l'interface existante (53 s, portrait, `hatcast-23-3a-recette-manipulation.mp4`) : stack locale complète hors ligne, deux nouveaux groupes et événements fictifs créés par l'API. Catalogue A préparé directement dans H2 avec `player` archivé et `workshop` dormant, B inchangé. Clics réels dans Dispos et Équipe : disponibilité et affectation sur besoin existant (200), neuf rôles historiques dans le menu sans `workshop`, ajout de `player` refusé dans A (400), suppression d'une place vide acceptée (200), même ajout accepté dans B (200), relecture confirmant une place affectée dans A et deux places dans B. Aucune interception des réponses. Stack arrêtée après l'enregistrement.
- UI : N/A pour l'implémentation ; la vidéo vérifie les parcours UI déjà livrés. La story est prête pour revue, dans son worktree dédié.

### File List

- `services/api/src/main/resources/db/migration/V110__group_role_catalogs.sql`
- `services/api/src/main/kotlin/com/hatcast/api/role/GroupRoleCatalog.kt`
- `services/api/src/main/kotlin/com/hatcast/api/role/GroupRoleCatalogJsonConverter.kt`
- `services/api/src/main/kotlin/com/hatcast/api/troupe/TroupeEntity.kt`
- `services/api/src/main/kotlin/com/hatcast/api/event/EventService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/availability/AvailabilityService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/composition/CompositionSlotAssignmentService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/composition/CompositionDrawService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/composition/CompositionParticipationService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/composition/CompositionDeclineRestoreService.kt`
- `services/api/src/main/kotlin/com/hatcast/api/user/UserMemberPreferencesService.kt`
- Tests migration, création groupe, événements.
- `DOMAIN.md`, `ARCH.md`, `ISSUES.md`, `docs/v2/migration/group-role-catalogs.md`.

### Change Log

- 2026-12-19 : préparation, implémentation et vérification locale de la story.
- 2026-12-19 : revue à quatre lecteurs, correctifs BUG-211 à BUG-213, vérifications H2 et PostgreSQL jetable réussies.

### Validation create-story

- [x] AC métier numérotés et sourcés.
- [x] UI : N/A explicite.
- [x] Tasks référencent les AC ; composants existants et tests identifiés.

### Clôture locale

- Patrice a confirmé le périmètre technique de 23.3a, la gestion des catalogues relevant de 23.3, et a autorisé la clôture locale le 19 décembre 2026 après la revue et la recette filmée.
- Dernière vérification API : 93 tests H2 ciblés réussis (6 classes, zéro échec et zéro test ignoré), migration PostgreSQL 16.15 et recette de l'interface existante déjà validées localement. Aucun processus de recette actif.
- Intégration autorisée dans `v2` localement, sans push ni déploiement.
