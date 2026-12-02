---
title: 'Private Advent analytics dashboard'
type: 'feature'
created: '2026-12-02'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
feature_branch: 'feat/25-9-measure-actual-participation'
baseline_commit: 'a55095c23dac3570ee0b081e1249b56e42f7014a'
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The organizer cannot follow Advent participation and journeys in one dashboard; existing analytics deliberately exclude sensitive game content.

**Approach:** Provide a private PostHog dashboard with best-effort server-published game snapshots and explicitly bounded journey events. Show pending scores to the sole authorized PostHog operator without changing member-facing reveal timing.

## Boundaries & Constraints

**Always:** Calculate daily participation using the number of active La Malice members in the latest received complete snapshot as denominator and label its capture time explicitly; historical percentages can change when membership changes and may be stale if a publication is missed. Rank assiduity both by distinct days answered and by longest consecutive-day streak (a missed day breaks the streak; multiple quizzes on one day count once). Production PostgreSQL is authoritative for answers and scores. Preserve scoring, exclusions, bonus ordering, late-play rules and Paris dates. Publish directly to PostHog after committed game changes and at the Paris reveal boundary, without retries or delivery guarantees; label data freshness and missing history. Include only real production data. Use the existing ranking calculator where feasible. Restrict pending-score visibility to the authorized operator; reconcile AD-1 and AD-6 and story 25.9 with this explicit exception. Record only bounded event dimensions; retain `ph-no-capture` and replay blocking. Treat notification click as an observed arrival, not proof of delivery. Test with fictional data.

**Never:** Send quiz text, choices, answers, portrait URLs, or correctness in pending client events; expose pending results to ordinary members; transmit database credentials to clients; access or alter production data, deploy, or connect production infrastructure without target-specific authorization. Do not fabricate historical visits or notification attribution.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|----------|--------------|---------------------------|----------------|
| Repeated submission | Same player and quiz | One recorded answer in game metrics | Database remains authoritative |
| Pending score | Timely answer before next Paris midnight | Private operator leaderboard includes its computed points; member leaderboard remains unchanged | Missing or stale data is identified |
| Bonus or late play | Bonus follows daily quiz; late answers earn no points | Score matches existing game rules; count definitions are visible | No late points are invented |
| Anonymous navigation | Ranking, gifts, quiz or result actually displayed | One bounded screen-view event per transition, including appropriate day | No content or answers included |
| Reminder arrival | Explicitly marked Advent notification link opened | Count observed attributed arrivals and people separately | Older unmarked links remain unattributed |
| Development | Isolated test play | Excluded from production dashboard | Analytics remains disabled without configuration |

</frozen-after-approval>

## Code Map

- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberGame.kt` — production answers, reminder preferences/devices, ranking input and reveal boundary.
- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventRankingCalculator.kt` — scoring and exclusions; use existing semantics.
- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventReminderJob.kt` and `apps/web/src/custom-sw.js` — reminder link and notification click; current link has no source marker.
- `apps/web/src/app/pages/advent-test/advent-test.ts` and `.html` — Advent screens are component states, not distinct routes; preserve privacy marker.
- `apps/web/src/app/core/analytics/posthog-browser.client.ts` and `product-analytics.service.ts` — PostHog initialization, privacy and bounded event capture.
- `docs/v2/technical/PWA_LIFECYCLE_POSTHOG.md` and `scripts/v2/posthog-lifecycle-dashboard.mjs` — existing managed dashboard provisioning pattern.
- `_bmad-output/planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md` and `_bmad-output/planning-artifacts/epics.md` — current confidentiality and participation contracts to reconcile with the explicit private exception.

## Tasks & Acceptance

**Execution:**
- [x] `services/api/src/main/kotlin/com/hatcast/api/advent/` — publish bounded aggregate and leaderboard snapshots directly to PostHog after commit, without retry or blocking game responses; preserve scoring and identify snapshot age.
- [x] `apps/web/src/app/pages/advent-test/` and `apps/web/src/app/core/analytics/` — capture successful screen transitions and bounded day identifiers without collecting content or replay DOM.
- [x] `services/api/src/main/kotlin/com/hatcast/api/advent/AdventReminderJob.kt` and corresponding entry code — mark future reminder arrivals and deduplicate measurement.
- [x] `scripts/v2/` and `docs/v2/technical/` — prepare reproducible private PostHog dashboard and provision/operation instructions, including least privilege, refresh behavior and limitations.
- [x] `_bmad-output/planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md` and `_bmad-output/planning-artifacts/epics.md` — document the explicitly authorized operator exception and expanded measurement without weakening member disclosure rules.
- [ ] Relevant API, frontend and dashboard tests — cover the matrix, authorization, privacy, duplicates, bonus/late play and missing telemetry.

**Acceptance Criteria:**
- Given eligible production answers, when the operator opens the dashboard, then daily participation, current points, least-solved revealed quizzes and player assiduity are displayed with definitions and freshness.
- Given notification preferences and observed marked arrivals, when the operator views notification metrics, then distinct subscribers and attributed arrivals are shown without claiming delivery or reconstructing old clicks.
- Given users navigate Advent, when views are captured after deployment, then views of ranking, gifts, quiz and result and a ranking of viewed days are available without leaking protected content.
- Given a member accesses Advent before midnight, when answers are pending, then the existing member API and interface reveal neither correctness nor pending points.
- Given production configuration is absent or refresh fails, when the dashboard is consulted, then unavailable or stale data is not presented as current.

## Implementation Notes

The owner redesigned the existing PostHog dashboard; provisioning now preserves all matched existing charts and creates only missing ones. One authorized historical snapshot was sent to project 193437 and the six aggregate queries returned results. Automatic publication is implemented but has not been deployed or verified in production. UI: no visible changes; bounded analytics only. No human staging smoke has been performed.

The PostHog project has no existing production Postgres source. Direct publication is best effort; there is no warehouse sync, retry or delivery guarantee. The public project token does not authenticate event origin, so snapshots can be spoofed. Existing past screen views and notification click attribution are unavailable.

## Spec Change Log

- User declined an isolated PostHog project; validate the real target only after explicit production authorization.
- User replaced the warehouse design with direct best-effort PostHog updates and authorized one explicitly targeted historical snapshot; no retries or reliability mechanism.

## Review Triage Log

- medium — The snapshot queries need verification against persisted daily and bonus answers; added a database-backed integration test covering normal, bonus and late answers.
- medium — A recorded waiting screen was classified as a quiz view; capture is now limited to an available quiz, with tests for both states.
- medium — Screen visits, viewed days and reminder arrivals were absent from the reproducible dashboard definition; added all three while preserving existing charts and testing creation and ambiguity.
- false — The claim that all production preview answers must be excluded conflated screen analytics with participation: AD-6 explicitly allows production answers from the two preview accounts to count, while excluding them from the leaderboard and excluding preview screen captures.
- low — The existing project-level sharing setting can expose dashboard data outside the intended operator; deployment remains gated on verifying access and explicit production authorization.

## Verification

- Run targeted Advent API scoring, authorization and reminder tests; include fictional before-midnight and bonus cases.
- Run Angular analytics, navigation and privacy tests, including intercepted synthetic PostHog SDK payloads.
- Run dashboard provisioning tests with fictional data. After explicit target-specific production authorization, verify actual queries, received snapshots and freshness on the real target before relying on its results; the outcome is not guaranteed.
