---
feature_branch: feat/avent-course-replay
baseline_commit: 537ecf06278db06361aa59f2428296199c273670
---

# Story 25.30 : Rejouer la course des traîneaux

Status: done

## Story

As a troupe member, I want to replay the Advent leaderboard as a sleigh race so I can see how the gaps developed day by day.

## Acceptance Criteria

1. Given a leaderboard with revealed points, when a member starts the replay, then one sleigh per ranked member moves in a fixed lane. Every sleigh moves as each day advances, and points gained add distance.
2. Given sleighs close together in a lane, when their labels would overlap, then the frontmost label takes priority. Selecting a sleigh shows full names and scores in its lane.
3. Given a configured portrait association, when an authorized member opens the replay, then the elf portrait is available after its reveal. The score replay uses the same eligible answers as the leaderboard.
4. Given a replay in progress, when a member pauses, steps by day or returns to the leaderboard, then the controls remain usable and the play trigger regains focus on return.

## Acceptance Criteria — Material 3 (UI)

- Given a mobile or keyboard user, when interacting with the race, then Angular Material buttons provide French accessible names, 48-pixel controls and visible focus. Reduced motion starts on the departure line and supports discrete day steps.
- Given the standalone Advent surface, when displaying the track and labels, then the Advent tokens and assets stay scoped to the feature.

See [FRONTEND_UI](../../docs/v2/technical/FRONTEND_UI.md), [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md), [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md) and the [visual test strategy](../test-artifacts/test-design-advent-visual-isolation.md).

## Tasks / Subtasks

- [x] Add the replay to the member leaderboard.
- [x] Derive daily points in the existing scoring calculator and serve authorized portraits.
- [x] Verify the local full-stack experience and record approval.

## Dev Notes

- Mobile Chromium coverage at 320 and 390 pixels with 30 seeded riders includes continuous movement, fixed lanes, label collisions, keyboard focus and the portrait reveal boundary.
- The owner accepted the result and authorized local closure. Portrait associations are configured per environment.
- Changes are scoped to Advent. The standard member navigation checklist items for HatCast surfaces are outside this story.
