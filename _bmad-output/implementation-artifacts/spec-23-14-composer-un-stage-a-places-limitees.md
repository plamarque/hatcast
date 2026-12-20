---
feature_branch: codex/23-14-composer-stage
baseline_commit: 425e472f9996b13e4b6d86ae549fcbf9cdee5fbc
title: 'Story 23.14 — Manual workshop selection'
type: feature
created: '2026-12-20'
status: done
route: dispatch
review_loop_iteration: 1
---

# Story 23.14 — Manual workshop selection

Status: done

<frozen-after-approval reason="Story 23.14 in association-groups/epics.md">

## Intent

As an organizer I want to assign volunteers to workshop roles within their respective limits. Reuse the show team grid directly from the role survey, activating manual selection on the first successful explicit assignment.

## Boundaries & Constraints

Keep survey answers, stable group and event-local role identities, permissions and existing show behavior. Stage and training share this workflow. No automatic registration, waiting list, draw or new confirmation policy. Preserve the existing confirmation path for 23.15.

## Acceptance Criteria

From [23.14](../planning-artifacts/association-groups/epics.md), CAP-3/4/10, AD-7/8/13–16, B2.

1. Given 20 volunteers for 12 places, when nine are assigned, then validation succeeds without a vacancy task.
2. Given a limit of 12, when another assignment would exceed it, then reject it atomically even under concurrent edits.
3. Given an uncapped role, when the first wish arrives, then selection is possible and subsequent volunteers remain eligible.
4. Given a workshop, when viewing candidates, responses or snapshots and validating, then expose no chances and leave show statistics and equity unchanged.
5. Given Stage or Training, when assigning Coach and sessions, then allow only eligible volunteers for each role.
6. Given a role poll, the team tab is available immediately. Bounded roles expose available places in the common grid, uncapped roles expose an add action, and only the first successful assignment activates selection.

## I/O & Edge-Case Matrix

| State | Action | Result |
|---|---|---|
| Autonomous survey | Browse Team or candidates | Remains autonomous |
| Autonomous survey | First eligible assignment | Selection activated atomically |
| Member | Assign | Forbidden |
| Two writes on last seat | Assign different volunteers | One success and one conflict |
| Existing assignments | Reduce capacity below occupancy | Conflict, assignments retained |
| Empty optional positions | Validate a partial team | Only actual assignees await confirmation |

## Acceptance Criteria — Material 3 (UI)

Given the event detail, when starting and editing a selection, then use Material buttons, tabs and picker (M3-1), system tokens (M3-2), French names, keyboard and 48 px targets with long labels on mobile (M3-3). Global navigation unchanged (M3-4). Review the FRONTEND_UI.md checklist and document exceptions (M3-5, UX-DR11).

</frozen-after-approval>

## Code Map

- API under services/api/src/main/kotlin/com/hatcast/api. EventDrawEligibility protects autonomous polls. EventService.update locks the event before wish edits. CompositionSlotAssignmentService builds candidate pools and controls manual slots. CompositionService validates nonempty selections. Preserve show predicates and chance guards.
- Web under apps/web/src/app. Reuse pages/event-detail/event-detail, event-equipe-tab, the slot picker and core/composition lifecycle and status helpers.
- Dependencies 23.13 and 23.6 done. Keep 23.6a isolation and 23.13 counts.

## Tasks & Acceptance

- [x] AC1–5. Add an additive default-off selection flag under services/api/src/main/resources/db/migration. Authorize and audit activation in event/EventService.kt. Preserve votes and prevent incompatible event edits.
- [x] AC1–5. Enforce transactional occupancy in composition/CompositionSlotAssignmentService.kt and restore. Adapt composition readers and lifecycle to actual assignments, including unlimited roles.
- [x] AC1–5, M3-1 to M3-5. Expose activation and manual assignment in pages/event-detail with a shared place grid for bounded roles and one add action per uncapped role, occupancy and errors.
- [x] AC1–5. Align services/api/openapi, SPEC.md, DOMAIN.md and ARCH.md. Exercise the matrix in event/EventControllerIntegrationTest.kt and add web tests and offline verification.

## Design Notes

Keep rolePoll for wish semantics. A separate manualSelection flag distinguishes active selection from legacy events. Optional capacity limits the number of people, independently of the original roleSlots value. Lock the event before the composition. Keep slot identities stable when a participant is removed.

## Verification

- Angular on Node 20 passed all 2,461 tests across 209 files, including the conflict refresh, active and historical workshop tabs, agenda cards and visible confirmation labels.
- The full offline API run used a separate build directory and identical sources with three Gradle test workers. Of 1,534 cases, 1,514 passed initially, 19 PostgreSQL or Neon cases required external configuration, and one notification fixture attempted to recreate a participant now synchronized by BUG-232. The fixture now uses the synchronized participant with the direct user link cleared. All 36 tests in the targeted rerun passed, including all ten proxy notification cases. The full suite was not repeated after the test-only change.
- Targeted Kotlin tests passed 380 cases. Three Neon performance tests require external configuration. The five reminder tests use the updated lifecycle signature.
- The migration SQL passed on disposable PostgreSQL 17 and local H2 under its initial version V114. It was renumbered V115 during integration. Existing rows default to false. Both modified OpenAPI documents parsed successfully.
- Offline Chromium at 390 × 844 and 1280 × 900 exercised keyboard selection, release and reuse, publication with nine of twelve seats, a coach and two people on an unlimited session. No horizontal overflow or uncaught page errors. The same 21 participants (20 volunteers and the admin) remained visible throughout. Show statistics and scored candidates matched before the poll and after publication.
- Concurrent H2 requests returned one success and one conflict for the first seat, last seat, a capacity reduction racing with an addition, and a restoration racing with an addition. Regression checks included an obsolete occupant ID and a thirteenth assignment.
- Verification on a validated workshop reproduced BUG-240. Direct replacement returned 409, removal succeeded and the empty position accepted a new assignment.

## Implementation Notes

The worktree started at 425e472f and fast-forwarded to 06166190 to include the season roster fix (BUG-232). V115 is additive. Existing role polls remain standalone. The event lock covers the first seat, subsequent changes, capacity edits and reinstatement. Workshop participants come from the same distinct roster as the survey. An expected participant ID protects an occupied position against stale browser actions.

The workshop UI uses Material buttons and the existing team picker. No change to global navigation or the show draw controls. Checks cover keyboard activation, a long event-local label, touch targets of at least 48 px and horizontal overflow in mobile Chromium. No M3 waiver. Physical-device validation is separate.

## Spec Change Log

No change to the five acceptance criteria. The review clarified the use of the existing restore action after a decline on a validated workshop.

## Review Triage Log

Review references use B for blind review, E for edge cases and G for verification gaps.

- High, B1–4 and E1–4. Guard stale clears and proxy changes, deduplicate linked people and acquire locks before checking the current composition. Tests check the winner and occupant after reuse.
- Medium, B5–6 and E7. Keep archived workshops read-only. Suppress the vacancy alert after the final withdrawal and retain the audit transition.
- Medium, B7–8, E8–10 and G3. Refresh role limits and assignments together on conflict. Ignore late responses after the picker closes. Cover the refresh in Angular.
- Medium, B9–10 and E12. Skip chance reloads, distinguish active selections on agenda cards and keep the original tabs for older workshops.
- Medium, E5–6 and E11. A validated workshop uses restore for the declined role. A separate active role stays visible. Include event-local labels in the general activity report within the season filter.
- Verification, B11–13 and G1–2. Exercise first and final seat races, assignment number nine in the summary and activity counts, capacity reduction and reinstatement. Compare the same show before and after the workshop in the offline scenario. The existing recurring reminder job skips role polls. The immediate regression event has a dedicated test.
- Deferred, B14 and E13. BUG-240 describes the existing mismatch between the OpenAPI text and organizer removal on a validated composition. Resolved after Patrice approved the documentation correction. The OpenAPI contract now describes the existing server behavior.

PO follow-up, 2026-12-20. The separate start button is removed. Browsing the team preserves the autonomous poll. The first successful assignment activates selection under the event lock. Bounded roles expose their optional empty places in the shared team grid and uncapped roles use the add action.

Follow-up verification: 2,461 Angular tests and 124 targeted API tests passed. Chromium mobile via Tailscale verified 13 initially empty bounded places (coach and 12 attendees), an add action only for the unlimited role, cancellation without activation, successful assignment of a non-first vacant index, activation on assignment, release and reassignment, validation with 9/12, and unchanged show statistics and scores. The mobile and desktop grids use the existing Material tab, picker, and slot structure. Mobile hit targets measured at least 48 px with no horizontal overflow. Physical-device validation remains separate.

PO visual follow-up, 2026-12-20. Reuse the shared show slot grid, role chip and participation gradients. Display the additional full role label only at the mobile breakpoint where the standard chip collapses to its emoji. Retain the standard desktop ellipsis and full-label tooltip, the optional place wording, capacity counters, the unlimited-role add action, and visible confirmation status. Use a dark foreground on the shared workshop gradients for contrast. Chromium verified an identical pending gradient and grid on a show and a workshop, a single visible role label on desktop, an explicit mobile role label, at least 48 px targets, and a 6.10:1 minimum contrast on the tested pending gradient.

PO follow-up (BUG-238). Editors of non-show events can enable and pause availability after creation. Existing wishes, capacities and responses are retained through a pause. The prior mode can be restored without reinterpreting answers. Patrice approved suspending even a validated selection. The paused mode keeps the stored role poll, manual selection, composition history, responses, slots, confirmations and withdrawals while excluding the event from active confirmation tasks and reminders. Resumption restores the same selection and does not request new confirmations. Historical general activity statistics are preserved. The event lock serializes non-show availability writes and mode changes. Internal publication dates are preserved.

Pause verification: 191 targeted API cases and 2,463 Angular tests passed. The integration case compares the exact validated slots, participation statuses, timestamps and general role statistics before pause and after resumption, and verifies that pending confirmation inbox actions disappear during the pause. The dispatcher test rejects participation notifications for an informational event. Chromium mobile via Tailscale exercised enabling an already published informational stage, adding a Coach wish, recording a response, validating and confirming the team, pausing in the event form, resuming, and recovering the response and unchanged confirmed composition.

PO acceptance, 2026-12-20. Patrice validated the story after retesting availability activation and saving two new choices. BUG-239 prevents an unfinished wish from being silently lost on save. The 71 form tests and Chromium mobile reload confirmed both choices.

Local closure: V114 is reserved for the organizer notification migration; the unchanged workshop migration SQL is V115. The two colliding issue identifiers are now BUG-240 (OpenAPI removal) and BUG-241 (stale occupant). The merged tree passed all 2,466 Angular tests and 386 API tests (three opt-in Neon performance tests were not run), including fresh H2 migrations, workshop composition, availability, notification scope and proxy tests. The tracker controller self-test passed. Patrice confirmed acceptance and authorized local integration.
