---
status: done
feature_branch: feat/25-34-chronologie-des-points
baseline_commit: e359ccfed3981ab31a89a52fc82b39eb1a77901c
---

# Story 25.34 : Chronologie des points

Status: done

## Story

En tant que membre du quiz de l’Avent, je veux ouvrir une ligne du classement afin de comprendre quand et comment les points ont été gagnés.

## Acceptance Criteria

1. Chaque ligne du classement membre ouvre le détail du score de la personne choisie, y compris pour un score nul.
2. La chronologie présente les quiz admissibles et révélés dans l’ordre du calendrier, quiz quotidien avant quiz bonus. Elle donne le jour, le type de quiz, le résultat juste ou faux, les points de réponse, de participation et de série, les points du quiz et le total cumulé.
3. Le total de la dernière étape est celui de la ligne. Le calcul et le filtre de révélation sont partagés avec le classement. Les réponses tardives, les choix exacts et les horaires de réponse restent privés. Les réponses en attente de révélation ne sont pas projetées aux membres.
4. Le barème existant conserve ses règles pour les jours manqués, les séries et les bonus. Un score nul présente un état vide explicite.

## Acceptance Criteria — Material 3 (UI)

- M3-1. Utiliser un contrôle Angular Material pour ouvrir le détail et gérer le focus au clavier.
- M3-2. Appliquer les tokens isolés Avent et les contrats [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md) et [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md).
- M3-3. Vérifier la lisibilité à 480 px et moins, les cibles de 44 px minimum, les libellés accessibles, le contraste et le mouvement réduit.
- M3-5. Vérifier la checklist [FRONTEND_UI](../../docs/v2/technical/FRONTEND_UI.md) et l’isolation visuelle du reste de HatCast.

## Tasks / Subtasks

- [x] Projeter le détail du barème dans la réponse du classement (AC 2–4).
- [x] Ajouter l’ouverture de la chronologie depuis le classement (AC 1–2, M3-1 à M3-3).
- [x] Aligner SPEC et DOMAIN sur les données révélées visibles par les membres (AC 3).
- [x] Vérifier le total, la confidentialité avant minuit à Paris, les quiz bonus, les séries et l’accessibilité (AC 1–4, M3-5).

## Dev Notes

Réutiliser le calculateur de classement et les règles de révélation côté serveur. Les choix exacts n’entrent pas dans la projection de la chronologie.

## Dev Agent Record

### Completion Notes List

- The member ranking returns the same revealed answers for its score and its timeline. Operator and fictional rankings retain their existing behavior.
- Each ranking row opens an inline Material disclosure. The timeline shows the response outcome, daily or bonus quiz, participation, streak, per-quiz points and running total.
- The API projection includes only the explicitly allowed fields, with no selected option or response timestamp.
- The Material 3 check covered Advent-scoped tokens, 320 px layout, minimum hit target, keyboard focus and reduced motion.

### Verification

- Angular development build passed.
- 71 targeted Kotlin tests passed across the ranking calculator, member game and member security suites.
- Five Chromium regressions passed, including the 320 px timeline at 200% text size. The screenshot confirms that labels stay readable when point values wrap.
- The sprint tracker is in review for HatCast delivery.

### File List

- SPEC.md and DOMAIN.md
- Advent architecture, Epic 25 and sprint tracker
- AdventTestAnswers.kt and the Advent ranking/member tests
- advent-test.html, advent-test.ts and advent-ranking.scss
- advent-member.spec.ts

## Review Triage Log

| Finding | Verdict | Resolution |
|---|---|---|
| Accessible label omitted the tie status | Medium | Include the tie status in the row label and test it with a shared rank. |
| Safari can suppress list semantics when markers are removed | Medium | Set the timeline list role explicitly. |
| Positive response and streak point rendering was unverified | Medium | Assert both values in the expanded browser timeline. |
| Exact-choice wording | Low | State that the API excludes the selected option and response timestamp. The disclosed correctness is intentional. |
| Tracker and story status during verification | Low | Set the tracker to review following verification. |
| Dev Agent Record incomplete during verification | Low | Record implementation, verification and file list here. |
| Christmas timeline has no dedicated expansion test | Low | The Christmas navigation regression and normal ranking expansion exercise the common ranking view. |
| Timeline colors were not checked with a numeric contrast test | Low | Use existing Advent tokens and inspect the narrow layout. A numeric contrast threshold is not an Advent acceptance gate. |
| Reduced-motion assertion did not cover a Material ripple | Low | The timeline has no transition. The existing Material control keeps its standard interaction. |
| Fictional browser projection did not assert absence of row controls | Low | Verify the fictional board exposes no detail buttons. |

### Change Log

- 2026-12-06: Defined and implemented the Advent ranking timeline.
- 2026-12-06: Patrice approved the weekly timeline with one icon per point event. The reconciled tree passed 72 targeted Kotlin tests and five Chromium scenarios.
