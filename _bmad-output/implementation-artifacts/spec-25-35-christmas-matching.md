---
title: '25.35 Christmas elf matching quiz'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: 'aa82c730ebb4d18e9805c983f9605dd845df683b'
route: 'dispatch'
review_loop_iteration: 0
context: ['AGENTS.md', 'docs/v2/technical/FRONTEND_UI.md']
---

<frozen-after-approval reason="human-owned intent">

## Intent

Replace the Christmas gift’s immediate finale with a one-day matching quiz when seven contributions are ready. Reveal the personal result and final podium at midnight on December 26 in Europe/Paris.

## Boundaries & Constraints

**Always:** The authorized player sees seven anecdote titles, each with a generic elf head and question mark on its left. The heading is “Découvre qui se cache derrière cette anecdote” and the points line is “Jusqu’à 25 points !” with a control to display the full server-provided scale. A tap opens a carousel showing one named portrait at a time, operated by swipe, buttons or keyboard. A selected portrait replaces the placeholder. Display the number of matches made. Keep portraits and solutions behind existing private Advent access and cache protections. The December 24 reveal retains priority.

**Current scope:** The progressive scale awards 0, 2, 4, 7, 10, 14, 19 and 25 points for zero through seven correct pairs. The finale adds its points to the existing total. Equal final totals share the same rank, using the existing shared-rank convention. Daily counters and streaks stay based on December 1–24. Detailed stories and any additional bonus are deferred. Development examples are fictional. Real contributions remain in private preparation until all seven are available.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected behavior | Error handling |
|---|---|---|---|
| Play | Dec 25 Paris, seven ready entries | Show titles and separate named portraits; accept seven distinct pairs | Reject unknown, duplicate or incomplete pairs |
| Revise | Choose an already placed portrait | Move it to an empty slot or swap the two placed portraits; removal is available | Show updated progress and restore focus |
| Confirm | Valid full grid | Record one definitive submission per member, session and quiz | Retry or reread without changing an existing submission |
| Wait | Confirmed, before Dec 26 Paris | Show neutral acknowledgement; ranking stays provisional and hides finale points | Enforce time at the server |
| Reveal | From Dec 26 Paris | Show the correct matches, personal choices and score; include the same points in ranking, timeline and podium | Preserve the Christmas summary for members without a submission |
| Fallback | Fewer than seven ready entries | Keep the Christmas summary available | Never project placeholders into the live quiz |

</frozen-after-approval>

## Code Map

- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberGame.kt` -- Calendar day 25 currently returns Christmas; reuse priority result, transaction and effective clock behavior.
- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberController.kt` -- Reuse member authorization, preview and isolated operator context for reads, portraits and submission.
- `apps/web/src/app/pages/advent-test/advent-test.{ts,html}` -- Day 25 routes to the existing Christmas view; wire the matching form and result there.
- `scripts/v2/advent-catalogue-validation.mjs` -- Existing daily and bonus formats expect three statements; introduce dedicated matching contributions and validate their shape independently.

## Tasks & Acceptance

**Execution:**

- [x] `services/api/src/main/resources/db/migration/` -- Add private matching content and submissions with unique member/session keys.
- [x] `services/api/src/main/kotlin/com/hatcast/api/advent/` -- Authorize reads and submissions, serialize with the Advent clock, and share revealed scoring across rank, timeline and podium.
- [x] `apps/web/src/app/pages/advent-test/` -- Build the Material carousel and left-hand avatar cards using isolated Advent styles; link waiting, result and fallback states.
- [x] `scripts/v2/advent-catalogue-validation.mjs` and `docs/v2/technical/AVENT_CATALOGUE.md` -- Support the 25th as a private preparation batch of single titled anecdotes, with explicit completeness checks.
- [x] `SPEC.md`, `DOMAIN.md` and Advent UX/architecture contracts -- Reconcile the current calendar, reveal and scoring rules with the new finale.

**Acceptance criteria:**

- Given a mobile or keyboard player, when they place, change or remove a portrait, then the visible and announced state agrees.
- Given a player eligible for the December 24 reveal, when they open December 25, then the existing priority reveal precedes the finale.
- Given submissions worth 0, 2 and 25 points, when December 26 starts in Paris, then all revealed score surfaces agree and excluded accounts stay off the public board.

- Given members with equal final totals, when the final ranking is revealed, then they share a rank and the podium identifies the tie.

## Implementation Notes

- The offline profile supplies seven fictional entries. The real contribution batch and its dedicated private publication remain separate.
- Matching submissions snapshot their seven titles, pairings and portrait metadata. The private catalogue contract freezes the active batch once the quiz opens.
- Responsive Chromium smoke verified selection, confirmation and simulated next-day reveal at 320, 375, 390 and 430 px. Physical phone coverage is pending.
- Verified against the confirmed scale: 257 targeted Angular tests and 168 Advent API tests passed. Ten environment-dependent API tests were skipped. Three focused Playwright legacy Christmas, ranking and podium scenarios passed. The wider API run was stopped when its scoring build became obsolete.
- Material self-check: use Material buttons, icons and dialog, scoped Advent theming and French labels. The picker uses a single close icon as approved in the mobile mockup. Tabs, navigation rails and drag-and-drop are outside this form.

## Spec Change Log

- 2026-12-13 — The approved progressive scale replaces the flat five-point award. The form shows the maximum and a collapsible scale from the server.

## Review Triage Log

- Medium, fixed: missing portrait blocked result; each protected portrait now loads individually with a generic image fallback.
- Medium, fixed: fallback and open ranking could retain provisional data after midnight; recheck authorized state and defer while a request is busy.
- Medium, fixed: an expired incomplete form had no refresh action on a read error; the form now offers a server refresh.
- Medium, mitigated: live edits could mismatch an open grid; the private production batch is immutable on opening and confirmed results use a snapshot.
- Low, fixed: stale calendar and podium wording contradicted the matching rules; align the canonical and companion documents.
- Low, fixed: the race could extend to December 25 for a zero-point submission; use the last day with a positive delta.
- Low, fixed: the podium and documentation use the same boundary for sharing third place.
- Low, fixed: focus needed to land on the newly rendered heading of each matching phase.

## Verification

- `cd services/api && ./gradlew test` -- Verify window boundaries, rejection, concurrent replay and score projection.
- `cd apps/web && npm run test` -- Verify picker interactions and the Advent transitions.
- Check responsive rendering at 320, 375, 390 and 430 px and verify that HatCast styling remains isolated.
