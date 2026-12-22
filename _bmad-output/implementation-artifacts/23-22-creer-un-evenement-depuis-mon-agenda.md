---
feature_branch: feat/23-22-creer-un-evenement-depuis-mon-agenda
baseline_commit: 922cc75e1ce597aca9ddc35d2b605b01c49a2474
---

# Story 23.22 : Créer un événement depuis Mon agenda

Status: done

## Story

En tant qu’organisateur de saison ou administrateur autorisé, je veux créer un événement depuis Mon agenda, afin de retrouver directement l’action depuis l’écran que je consulte habituellement.

## Acceptance Criteria

1. **Droits** — Étant donné les droits de l’utilisateur, le bouton existe uniquement si au moins une saison accessible et non archivée autorise la création. Utiliser les permissions du menu « Nouvel événement ». Les permissions sur un événement isolé ne suffisent pas. L’absence de carte et les filtres de consultation n’empêchent pas la création. Une erreur de vérification ne doit jamais accorder de nouveau droit. [Épic 23.22, FR12, FR34]
2. **Destination** — Une seule saison éligible ouvre directement le formulaire. Plusieurs saisons éligibles ouvrent un choix explicite de troupe et de saison. Aucune destination inaccessible n’est proposée. [Épic 23.22]
3. **Parcours** — Utiliser le parcours qui sert déjà l’action « Nouvel événement » en saison, avec les mêmes valeurs, validations, publication et contrôles serveur. Annuler retrouve la date, les filtres et la position de Mon agenda ; une création réussie ouvre la fiche créée. Le raccordement au formulaire pleine page de 23.19 est vérifié lors de l’intégration de cette dernière. [Épic 23.22, FR12]
4. **Placement** — Dans le header mobile de `/agenda`, afficher un disque violet tonal avec un plus centré, entre le cadeau Avent (s’il est visible) et l’avatar. Le compte reste à droite. En l’absence du cadeau, le bouton reste à côté du compte. Préserver la rangée Mois/Filtre. Sur bureau, présenter l’accès dans l’en-tête de Mon agenda. [Maquette validée par Patrice le 21/12/2026, UX-DR11]
5. **Recette** — Vérifier autorisé/non autorisé, saison vide, choix de plusieurs saisons, filtres, erreur et révocation, annulation et création persistée. Vérifier 320–480 px, paysage et bureau, thèmes clair/sombre et coexistence avec/sans cadeau Avent. [Épic 23.22, BUG-254]

**Couverture produit :** [Épic 23.22](../planning-artifacts/association-groups/epics.md#story-2322--créer-un-événement-depuis-mon-agenda), FR12, FR34, UX-DR11, [SPEC.md](../../SPEC.md).

## Acceptance Criteria — Material 3 (UI)

- **M3-1. Composants Material** — `mat-icon-button` (icône `add`), `MatMenu` ou `MatDialog` pour le choix et formulaire existant.
- **M3-2. Tokens & thème** — `--mat-sys-primary` et `--mat-sys-on-primary` ; contraste dans les deux thèmes.
- **M3-3. Mobile & tactile** — cible ≥ 48 × 48 dp, `aria-label="Nouvel événement"`, focus visible. Pas de recouvrement entre titre, cadeau, plus, avatar et filtre à 320–480 px ou en paysage.
- **M3-4. Navigation membre** — respecter [ux-hub-a-faire.md](../planning-artifacts/ux-hub-a-faire.md), en-tête mobile et rail bureau. Bouton limité à `/agenda`.
- **M3-5. Revue** — parcourir [FRONTEND_UI.md](../../docs/v2/technical/FRONTEND_UI.md) et documenter les exceptions et la recette.

## Tasks / Subtasks

- [x] Résoudre les saisons éligibles à partir des droits réels, indépendamment du calendrier et des filtres (AC 1–2).
- [x] Brancher la visibilité et la sélection des destinations, avec réévaluation des permissions au lancement (AC 1–2).
- [x] Ajouter l’action Material 3 dans le header existant ; réserver la place du cadeau et de l’avatar sur mobile (AC 4, M3-1–4).
- [x] Raccorder le formulaire modal existant sur la base v2 actuelle, le retour et le résultat (AC 3).
- [x] Après intégration de 23.19, raccorder la même action à la route pleine page et vérifier son retour Agenda.
- [x] Actualiser SPEC.md (AC 1–5) ; aucune modification d’API ou d’architecture.
- [x] Résoudre BUG-254 après la vérification finale avec 23.19.
- [x] Exécuter les tests Angular ciblés et une vérification navigateur de la première implémentation sur H2 isolée (AC 5, M3-5).
- [x] Exécuter la preuve E2E isolée et la recette vidéo finale avec le formulaire pleine page de 23.19.
- [x] Produire les preuves et clôturer localement selon HatCast story lifecycle, à la demande explicite de Patrice.

## Dev Notes

### Product and UX rules

- PostHog, période 90 jours, production : 359 vues de Mon agenda, 334 fiches événement cumulées, 74 Accueil, 60 Saison. Agenda consulté dans 129 des 162 sessions. Le raccourci s’applique à tous les détenteurs des droits de création.
- La maquette validée fixe l’ordre cadeau, plus, compte. Ce sont trois actions distinctes dans la même rangée mobile. La cible visuelle et le hitbox doivent être vérifiés au téléphone, notamment après la disparition du cadeau.
- Le droit doit être calculé à partir du compte et de la saison par les règles de création effectives. La source ne se limite ni à `participationFilters` (absent si une seule saison), ni aux cartes présentes dans la plage chargée. Une destination est une saison avec son identifiant, son slug, celui de la troupe et leurs libellés.
- Avec plusieurs destinations, demander une sélection explicite, en affichant en tête la saison filtrée si elle est éligible. Le formulaire doit annoncer la saison effectivement ciblée.

### Frontend implementation guardrails

| Concern | Action |
|---|---|
| Material | `MatIcon`, `MatButton`, menu ou dialogue accessible ; même formulaire de création |
| Tokens | `--mat-sys-*`, pas de couleur codée en dur |
| Réutilisation | `OrganizerApiService.mySeasonPermissions`, `canEditSeasonEvents`, `TroupeApiService`, `SeasonApiService`, `user-agenda`, `member-shell-mobile-chrome.scss`, `saisonEventCreatePath` et `EventFormPage` (23.19) |
| Responsive | Vérifier les règles de réserve du titre et de décalage du cadeau du shell après BUG-250 ; éviter le chevauchement en portrait/paysage |

### Périmètre

Un seul raccourci de création sur Mon agenda. La modification du formulaire lui-même relève de 23.19 ; les cases du calendrier conservent leur fonction de navigation.

### Dependencies

| Story | Status au démarrage | Relationship |
|---|---|---|
| 23.20 | done | En-tête et calendrier de Mon agenda |
| 23.19 | done, intégrée dans v2 | Le merge `46fd1fa6` introduit l’éditeur pleine page ; la 23.22 le réutilise via `saisonEventCreatePath`, avec contexte de retour explicite vers Mon agenda et filtres validés. |

## Dev Agent Record

### Agent Model Used

Codex

### Completion Notes List

- Worktree provisionné par `story-branch.sh`, baseline et registre vérifiés. Maquette et périmètre validés. BUG-254 remplace le numéro 253, attribué entre-temps dans v2 à une autre anomalie.
- `AgendaEventCreationService` charge le catalogue des troupes et des saisons, y compris une saison sans événement, et contrôle ses permissions via les services existants. La destination est revérifiée au clic ; les permissions restent contrôlées par l’API de création.
- 37 tests Angular ciblés passent avec Node 22 (`agenda-event-creation.service.spec.ts` et `user-agenda.spec.ts`). Node 26 ne fournit pas les globals de stockage attendus par Vitest dans cet environnement.
- Chromium sur stack locale complète `--offline` : thème sombre, tailles 320×680, 360×800, 393×851, 480×800, 667×375 et 1280×840 ; cibles 48×48 dp et absence de recouvrement du titre et des trois contrôles. Entrée Avent simulée au niveau de sa seule réponse de visibilité, données, permissions et formulaire réels de la base H2. Contrôle avec et sans cadeau. Captures locales disponibles (360 px et bureau).
- Compte administrateur : deux destinations autorisées, ouverture et annulation de la modale actuelle. Membre ordinaire : bouton absent. Après attribution temporaire d’une seule saison dans H2, accès direct au formulaire, POST de création réussi, navigation vers la fiche et GET confirmant la persistance du titre. Le droit temporaire a été révoqué. Événement de recette fictif conservé uniquement dans la base H2 de cette story.
- Première implémentation fonctionnelle sur la base de départ et placement accepté par Patrice sur téléphone. BUG-255 (marges des cartes) intégré et récupéré dans cette story.
- Récupération de 23.19 (`46fd1fa6`) dans le worktree (`f6f0e52`), puis raccordement au chemin canonique pleine page. Le retour depuis une création conserve le filtre explicite, l’état de calendrier et la position. La création aboutit à la fiche de l’événement. Le garde et la logique de saisie de 23.19 sont communs aux deux points d’entrée.
- 300 tests Angular ciblés réussis sous Node 22 sur 8 suites (agenda et droits, formulaire et page dédiée, saison, détail, routes, cartes). E2E isolé `chromium-23-22` passé deux fois (authentification et 2 cas métier) : création mobile persistée et réaffichée après actualisation, confirmation de sortie, date sélectionnée restaurée, navigation globale masquée dans l’éditeur puis restaurée, absence du bouton et refus d’accès direct pour une membre ordinaire. [Attestation E2E](e2e-evidence/23-22-creer-un-evenement-depuis-mon-agenda.json). Recette vidéo Chromium enregistrée en thème clair, exportée hors worktree pour conserver la preuve après nettoyage. Les vérifications antérieures du placement en thème sombre et des marges restent valides.
- Checklist M3 : contrôle Material et menu existants, tokens du thème, cible 48 dp, libellé accessible français, tests responsive et retour à la navigation habituelle ; aucune dérogation introduite. Le test E2E emule le téléphone, pas de validation physique supplémentaire du nouveau raccordement.
- Patrice a validé le placement et demandé explicitement la clôture locale après intégration de 23.19. Clôture et intégration locales, sans publication distante.

### File List

- `PLAN.md`
- `ISSUES.md`
- `_bmad-output/planning-artifacts/association-groups/epics.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `_bmad-output/implementation-artifacts/23-22-creer-un-evenement-depuis-mon-agenda.md`

- `SPEC.md`
- `apps/web/src/app/core/agenda/agenda-event-creation.service.ts`
- `apps/web/src/app/core/agenda/agenda-event-creation.service.spec.ts`
- `apps/web/src/app/pages/user-agenda/user-agenda.{ts,html,scss,spec.ts}`
- `apps/web/src/app/layout/member-shell/member-shell-mobile-chrome.scss`
- `apps/web/src/app/pages/season-home/event-form-page.{ts,spec.ts}`
- `apps/web/playwright.config.ts`
- `apps/web/e2e/story-23-22-agenda-event-creation.spec.ts`
- `_bmad-output/implementation-artifacts/e2e-evidence/23-22-creer-un-evenement-depuis-mon-agenda.json`

### Change Log

- 2026-12-22 : création de la story, maquette validée, première implémentation et vérification Angular/Chromium sur H2.
- 2026-12-22 : récupération de `v2` au commit `6a471462` (BUG-255, marges des cartes), avec le composant de carte commun et la navigation de groupe intégrés. Conservation de BUG-254 et du statut `in-progress` de 23.22. 119 tests Angular passent sur `v2` et 183 dans ce worktree après fusion.

- 2026-12-22 : récupération de 23.19, raccordement au formulaire pleine page, tests Angular et E2E réussis, clôture locale suivant la demande de Patrice.

### Validation create-story

- [x] AC métier numérotés et sourcés
- [x] Critères Material 3 applicables
- [x] Tasks référencent les AC
- [x] Fichiers et services à réutiliser documentés
- [x] Vérifications Angular/API et recette prévues
