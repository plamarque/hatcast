---
feature_branch: codex/23-6-selection-sans-tirage
baseline_commit: b297e3ef
---

# Story 23.6 : Organiser une sélection sans tirage et régler la priorité des rôles

Status: review

En tant qu’administrateur de groupe, je veux désactiver le tirage pour les nouveaux spectacles ou régler la priorité des rôles lorsqu’il est actif, afin d’organiser les sélections selon les besoins de mon association.

**Références :** CAP-3, CAP-4, AD-7, AD-8, AD-9, AD-13, AD-14, AD-15, UX-DR11. **Prérequis :** 23.6a pour la règle commune d’éligibilité et d’isolation.

**Critères d’acceptation :**

1. **Étant donné** un nouveau groupe, **lorsqu’il** est créé, **alors** le tirage est autorisé par défaut. Un administrateur autorisé peut modifier ce défaut pour les nouveaux spectacles en mode sélection.
2. **Étant donné** le défaut de tirage du groupe, **lorsqu’un** événement individuel est créé, **alors** le serveur résout et conserve sa règle effective. Seul un spectacle en mode sélection peut hériter d’un tirage activé. Un changement ultérieur du défaut ne modifie pas le comportement des événements existants.
3. **Étant donné** un événement dont le tirage est désactivé, **lorsqu’un** utilisateur consulte ses parcours, **alors** les commandes de tirage et de simulation, choix de formule, pourcentages, couleurs de probabilité et explications de chance ne sont pas présentés, y compris dans le choix manuel de candidats.
4. **Étant donné** ce même événement, **lorsqu’une** requête tente d’exécuter ou de simuler un tirage, **alors** l’API la refuse ; les parcours de candidats ne divulguent pas de données de chance tout en restant utilisables pour l’affectation manuelle.
5. **Étant donné** un événement sans tirage, **lorsque** l’organisateur prépare et publie sa sélection, **alors** l’affectation manuelle, les couleurs de participation, la gestion des catégories et leurs filtres statistiques restent disponibles.
6. **Étant donné** les paramètres de tirage, **lorsqu’un** administrateur autorisé consulte ou modifie la priorité des rôles, **alors** une section dédiée affiche leur ordre et explique que les rôles traités en premier peuvent réduire les candidatures disponibles pour les suivants. Le nouvel ordre s’applique aux tirages et simulations futurs ; les résultats et snapshots déjà enregistrés ne sont pas réécrits.
7. **Étant donné** un groupe sans ordre personnalisé, **lorsqu’un** tirage ou une simulation est effectué, **alors** les rôles historiques conservent leur ordre existant et les rôles ajoutés suivent l’ordre stable du catalogue avec départage par identité. Sur un spectacle avec tirage activé, tous les rôles offerts sont inclus ; facteurs communs, historique propre, exclusions entre rôles et périmètre de parité existant sont préservés.
8. **Étant donné** des événements théâtre existants, **lorsque** cette capacité est introduite, **alors** leurs règles, données et snapshots historiques de chances sont préservés ; la transition et le retour arrière sont documentés avant toute opération réelle.

**Décision Patrice du 27 octobre 2026 :** priorité modifiable dans un réglage dédié au tirage ; ordre décrit par AD-8 utilisé comme valeur initiale. Cette décision fait évoluer AD-8 ; le contrat d’architecture est aligné sur cette décision.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle de story et la checklist `docs/v2/technical/FRONTEND_UI.md` aux surfaces modifiées ; documenter les points non applicables ou dérogations.


## Acceptance Criteria — Material 3 (UI)

- M3-1: Material slide toggle, expansion panel, icon buttons and tabs; existing selection components reused.
- M3-2: Material theme tokens, existing capsule tab styling.
- M3-3: Responsive 48 px controls with French accessible labels.
- M3-4: Existing member navigation.
- M3-5: Review against docs/v2/technical/FRONTEND_UI.md, UX-DR11.

## Tasks / Subtasks

- [x] Add group defaults and priority, with migration and audit.
- [x] Resolve effective rule at creation; apply priority at draw execution.
- [x] Add dedicated group settings.
- [x] Verify API, frontend, local smoke and video.

## Dev Notes

Story 23.6a supplies the shared draw eligibility and chance privacy gates. Group catalog and draw settings share the group row lock. V113 is additive; see ARCH.md for transition and rollback. Existing category and participation behavior is retained.

## Dev Agent Record

- API: 72 tests passed (EventControllerIntegrationTest, CompositionDrawIntegrationTest, EventDrawEligibilityTest); DrawRolePriorityTest passed. The updated malformed-settings regression was rerun successfully.
- Web: 138 targeted tests passed (troupe settings, Équipe, Dispos, chance explainability).
- Offline H2 full stack: V113 applied successfully. Chromium 430 × 860: reordered roles, saved default, existing show retained draw, new show had no draw action, candidate picker had no chance data, manual assignment and publication succeeded. Video: `23-6-recette.mp4`.
- M3: Material controls, 48 px button targets and French accessible labels, theme tokens, capsule navigation, mobile review. No new dialog or global navigation; their checklist items are not applicable. Physical phone test and PostgreSQL migration on a real copy remain for release validation.
- BUG-232: a new-season roster synchronization anomaly reproduced independently of draw eligibility, tracked in ISSUES.md. The demonstrated manual selection uses an eligible fictitious participant. No production operation.


### UX review — 2026-12-20

Following Patrice’s review, consolidated the formulas and draw settings in the existing tab, now labelled « Tirage ». The old formulas URL is preserved and the temporary draw URL resolves to the same tab. « Composition des équipes » offers two explicit options, applicable to new shows: « Tirage au sort ou choix manuel » and « Choix manuel uniquement ». Role ordering is an expandable section common to all formulas, with concise explanation of cross-role exclusions. Formula cards remain visible below it. Verified 38 targeted Angular tests and the mobile 430 × 860 offline workflow from the unified settings through manual selection and publication. Revised video: `23-6-recette-v2.mp4`. No backend changes in this review.

Following Patrice’s second review, the unified tab is named « Compos » and uses the single switch « Activer le tirage au sort ». The scope explanation is omitted from the screen at the PO’s request. The persisted-event behavior specified in AC 1–2 remains effective.

The « Compos » tab hides role priority and formulas immediately when the draw switch is off, including on reload with a disabled group default. Re-enabling restores their saved values. The group default and effective rules of previously created events remain separate as specified in AC 1–2. Mobile offline walkthrough recorded in 23-6-recette-v4.mp4.

Final UX refinement: removed the dedicated save button. The switch and each role move autosave immediately; the interface serializes writes per group, waits for an in-flight write when reopening, and reloads persisted settings after a failed save. 62 targeted web tests passed, including failure recovery and concurrent reload. Mobile offline walkthrough verified persistence after reload and manual publication (23-6-recette-v5.mp4).

Patrice validated the full mobile emulated video (23-6-recette-complete-final.mp4) and authorized local closure on 2026-12-20. The full demo verifies custom role priority in a real draw, autosave, hidden settings, persistence on reload, manual selection/publication and reactivation.

Local closure verification: all 73 targeted API tests and 194 targeted frontend tests passed on the completed story. No physical phone or production database migration was performed.
