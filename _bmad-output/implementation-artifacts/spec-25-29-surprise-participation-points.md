---
title: 'Story 25.29 — Surprise-day participation points'
type: 'feature'
created: '2026-12-02'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
---

<frozen-after-approval>

## Intent

As an Advent player, I earn five extra points when I answer both quizzes within the same Paris calendar day, regardless of answer correctness. The extra points belong to the surprise result and appear with its normal reveal and in the ranking. The existing catalogue assignment enables the rule for any surprise date.

### Acceptance criteria

- Given two timely answers for one day, when results are revealed, then the surprise result includes six participation points and the ranking includes the extra five exactly once.
- Given a missing or late answer, when the score is calculated, then the extra five are absent.
- Given a new surprise in the catalogue, when both quizzes are answered on time, then the same scoring rule applies.
- Given an unrevealed surprise, when the member checks the ordinary ranking, then the extra points are still hidden.

### Acceptance criteria — Material 3 (UI)

- Given the ranking is displayed, when a member reads the existing scoring legend, then it explains the five points and the deadline without identifying any surprise date.
- The legend uses the existing semantic list and Advent theme. See the [front-end checklist](../../docs/v2/technical/FRONTEND_UI.md), [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md), [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md#ad-7--identité-visuelle-avent-isolée-adopted) and [visual isolation test strategy](../test-artifacts/test-design-advent-visual-isolation.md).

</frozen-after-approval>

## Implementation Notes

- `AdventMemberGame.kt` and `AdventTestAnswers.kt` share the participation rule. Existing recorded answers qualify on read, with no migration.
- `AdventMemberGameTest.kt` and `AdventRankingCalculatorTest.kt` cover scoring, reveal, retry and late play.
- The ranking legend now explains the rule. The Material 3 check covered reuse of the existing accessible list and Advent theme. Control, focus, motion, and styling checks do not apply to the copy change. No device visual test was run.

## Review Triage Log

- Fixed three outdated test expectations covering Christmas and operator scores.
- Fixed the missing explanation in the ranking legend.

## Verification

- 73 targeted server tests and 246 Advent Angular tests passed. The wider server run exposed legacy failures reproduced on the unchanged revision and recorded as BUG-141.
