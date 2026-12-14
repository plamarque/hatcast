---
title: 'Advent guest play outside the ranking'
type: 'feature'
created: '2026-12-13'
status: 'done'
baseline_commit: '3cc38b57876cbc00aa33411b6e3303c185b9dac8'
route: 'dispatch'
review_loop_iteration: 0
context: ['{project-root}/docs/v2/technical/FRONTEND_UI.md', '{project-root}/_bmad-output/implementation-artifacts/epic-25-context.md']
---

<frozen-after-approval reason="human-owned intent">

## Intent

Let invited La Malice guests play the Advent quiz and see their personal results while retaining the Externe role. Their guest play does not change competitive standings.

## Boundaries & Constraints

Keep access scoped to the configured Advent troupe and apply the existing Paris calendar, answer confirmation and reveal rules. Keep ordinary HatCast permissions, operator capabilities and Advent visual isolation intact. Give guests a visible and accessible French participation notice before their first answer, including entry by direct link. Allow the December 25 matching quiz under the same guest participation rules. Preserve the existing member-only portrait adoption award.

## Participation Decisions

Use existing accepted La Malice external access without a dedicated Advent invitation. Eligible guests can browse the calendar, play published quizzes and read revealed anecdotes and personal results. Guest answers stay outside the competitive scores and displayed vote totals. Eligible guests can opt in to and disable Advent reminders under the same rules as members. Role promotion is outside the scope of this story.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected behavior |
|---|---|---|
| Guest play | Signed-in eligible La Malice guest | Show the Advent entry and participation notice. Accept answers and reveal personal results on the usual schedule. |
| Access denied | Awaiting acceptance, revoked, or only eligible in another troupe | Hide the entry and deny protected Advent requests. |
| Ranking | Guest answers correctly in time | Keep the guest out of participant scores, ranks, podium and sleigh entries. Preserve other players' ranks and tiebreakers. |
| Guest reminders | Eligible guest enables reminders on their device | Apply the usual subscription, timing and unanswered-quiz rules. A guest who disables reminders or loses Advent access is ineligible for subsequent sends. |
| Member play | Eligible existing member | Preserve entry, scoring, calendar and reveal behavior. |

</frozen-after-approval>

## Code Map

- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberController.kt` — Extend only ordinary Advent play authorization and expose participation mode in the session response. Preserve strict scopes for editor, preview, test and portrait adoption.
- `services/api/src/main/kotlin/com/hatcast/api/troupe/TroupeMembershipService.kt` — Reuse persisted membership and applicable guest invitation checks. A synthetic hub guest context does not establish a persisted Externe membership.
- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberGame.kt` and `AdventTestAnswers.kt` — Ranking already filters current external memberships, but the calculator rejects a requester outside the roster. Support a guest viewer of published standings without a personal competitive score. Check matching, chronology, portraits and vote totals.
- `services/api/src/main/kotlin/com/hatcast/api/notification/AdventReminderJob.kt` — Extend scheduled selection to eligible guests using the Advent access rules. Preserve per-device subscription and daily deduplication.
- `apps/web/src/app/layout/member-shell/member-shell.ts` and `apps/web/src/app/core/auth/member-shell-bootstrap.guard.ts` — Existing shell uses the server entry probe and shares navigation with the guest hub. Verify login preserves the requested Advent URL.
- `apps/web/src/app/pages/advent-test/advent-test.{ts,html}` — Read participation mode before restoring the requested day. Reuse scoped UI and distinguish personal results from competition copy, including the Christmas matching view.

## Tasks & Acceptance

- [x] `services/api/src/main/kotlin/com/hatcast/api/advent/` and `services/api/src/main/kotlin/com/hatcast/api/troupe/TroupeMembershipService.kt` — Implement scoped authorization and participation mode, then use current Advent eligibility and role to filter competitive and vote projections.
- [x] `services/api/src/main/kotlin/com/hatcast/api/notification/AdventReminderJob.kt` — Extend reminder eligibility to opted-in guests and verify revocation, preference changes and delivery deduplication.
- [x] `apps/web/src/app/layout/member-shell/` and `apps/web/src/app/pages/advent-test/` — Wire the existing entry and render accessible guest participation and results.
- [x] `services/api/src/test/kotlin/com/hatcast/api/advent/` and `apps/web/e2e/advent-member.spec.ts` — Cover the matrix and verify revoked access, role boundaries and ordinary member behavior.
- [x] `SPEC.md` and `DOMAIN.md` — Document the delivered access and scoring rules.

- Given an eligible guest, when opening a standard quiz, a bonus case available to them, or the Christmas quiz from the calendar or direct route, then personal play follows ordinary reveal priority and the guest sees their participation status before submitting.
- Given a guest viewing the public competition, when standings are calculated during and after the event, then guest play cannot affect ordering, ties, race entries or podium.
- Given a keyboard or mobile guest, when navigating entry and questions, then focus, contrast and controls follow the Advent contracts without leaking styles to HatCast.

## Implementation Notes

- The final API and reminder run passed 189 tests across 29 suites with isolated loopback PostgreSQL and no skips. Angular passed 305 targeted tests under Node 22. Four Chromium scenarios passed: the 320 px reduced-motion guest journey with keyboard and return after sign-in, the unavailable entry, the member podium and HatCast computed-style isolation.
- The member-shell account trigger test also fails on the unmodified V2 baseline under Node 22. Recorded as BUG-181. Other 23 shell checks passed on the baseline and feature runs.
- Material review: reuse existing Material controls and Advent styling. The participation notice uses the Advent state colors and ties to the focused quiz headings. Styles remain scoped to the Advent component. No new interactive control or Material exception.

## Spec Change Log

## Review Triage Log

| Layer | Finding | Verdict and disposition |
| --- | --- | --- |
| Blind | Former members' historical votes disappear. | Medium, patched. Exclude persisted external roles while keeping the prior projection for other votes, including inactive former members. |
| Blind | Aggregate vote specification omits guest exclusion. | Low, patched. SPEC documents the exclusion. |
| Blind | Revocation or opt-out may happen after reservation. | Medium, patched. Guest access and preference are rechecked before network dispatch. |
| Blind | Operator subscriber metric omits guests. | False. The published analytics contract defines the subscriber denominator as active members, and the story excludes guests from shared totals. |
| Blind | Operator authorization repeats membership resolution. | Low, accepted. Only the two configured verified operator identities reach the extra role check, which preserves the strict capability boundary. |
| Blind | Guest ranking legend implies guest points. | Low, patched. Guest copy identifies the rules as applying to ranked players. |
| Blind | Guest browser test starts after discovery. | Low, accepted. Existing discovery browser coverage still exercises that transition, while the guest test verifies sign-in return, direct entry and the notice. |
| Blind | Christmas browser case stops before reveal. | Medium, patched at Angular and API boundaries. Guest reveal tests cover the correct-pair count and suppressed points. |
| Blind | No real guest answer mutation at HTTP boundary. | Medium, patched. MockMvc now records a guest answer and verifies a mutation is denied after revocation. |
| Blind | PostgreSQL scheduler test uses a mock membership service. | Low, accepted. PostgreSQL verifies reservation serialization, H2 verifies dispatch eligibility and MockMvc exercises real invite queries and revocation. |
| Edge | Event-only placeholder survives removal of the final event. | High, patched. Advent requires a live event grant for event-scoped invitations. The generic hub selector retains its behavior. |
| Edge | Post-reservation revocation can dispatch a guest reminder. | Medium, patched. Check immediately before dispatch without claiming network atomicity. |
| Edge | Role promotion can make old guest answers competitive. | Out of scope. Patrice explicitly excluded promotion and confirmed it will not occur. |
| Verification | Guest ranking call not checked through HTTP. | Medium, patched in MockMvc. |
| Verification | Guest control test short-circuits before role check. | Medium, patched. Enable isolated controls and set up eligible operator identity to verify the guest role still denies access. |
| Verification | Guest reveal point guards not tested. | Medium, patched for daily and Christmas reveals with nonzero point fixtures. |

## Verification

Run the Advent API suites with Gradle, focused Angular tests and the Advent browser journey. Verify mobile layout, keyboard focus, reduced motion and role boundaries with fictitious offline data.
