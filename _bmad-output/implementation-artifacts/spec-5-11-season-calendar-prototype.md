---
title: 'Story 5.11: Prepare the private season calendar prototype'
type: 'feature'
created: '2026-11-11'
status: 'in-progress'
route: 'dispatch'
baseline_commit: '52a15118b12544d9050138f02c0b3661176de2ff'
review_loop_iteration: 0
context:
  - '{project-root}/_bmad-output/planning-artifacts/sprint-change-proposal-2026-11-11-story-5-11.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The approved season-calendar model depends on provider behavior not demonstrated by the existing personal-invitation tests. A test must be reproducible before decisions about RSVP, privacy and silent updates can safely be implemented.

**Approach:** Prepare a standalone, targeted Google Calendar experiment and an evidence template for an isolated organizer, consenting test participants and optional external clients. It must be executable only after separate, target-specific authorization and must not rely on the experimental 5.11 workers.

## Boundaries & Constraints

**Always:** Keep HatCast's existing worktree changes and one-off export intact. Treat the approved proposal as the product direction. Document exact identities and targets before the real run, minimize permissions, never record credentials or private calendar content, and distinguish Google documentation, test observations, failures and unverified assumptions. Provide explicit cleanup and evidence capture. Test the procedure with local simulated responses where appropriate without claiming provider proof.

**Never:** Create or change any Google resource, activate workers or experimental protections, migrate databases, deploy, push, send invitations, or remove pre-existing work under this preparation story. Authorization for a later real test must name its accounts, calendar and recipients. No production data or live troupe resource is implied by approval of this spec.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Preparation | No Google credentials | Complete procedure, target inventory and evidence template usable offline | No network or side effects |
| Sharing | Reader grant, add-to-list, revoke and re-opt-in | Separate observations for permissions, list membership and cache across accounts | Record errors and uncertainty; do not infer revocation of invitations |
| Invitation | Google and non-Google recipients, settings, multi-role | Capture delivery, replies, audience and duplicates on shared and personal views | Unknown or tentative is never a confirmed role |
| Update | Date, place and composition; all/externalOnly/none | Record propagation and notifications per client and API operation | Provider warnings and missing propagation block a silent-update claim |
| Race and cleanup | Retry, identity change, uncertain request, test end | Record identities and requests; restore only explicitly created test resources | Unknown deletion/insertion remains unresolved; no blind retry |

</frozen-after-approval>

## Code Map

- `_bmad-output/planning-artifacts/sprint-change-proposal-2026-11-11-story-5-11.md` — approved design and matrix, including target-specific authorization and later cleanup.
- `_bmad-output/implementation-artifacts/5-11-google-invitations-redesign.md` — prior single-invitation and ETag experiment, not evidence for shared calendars; flags remain disabled.
- `services/api/src/main/kotlin/com/hatcast/api/calendar/GoogleCalendarOAuth.kt` — existing personal OAuth uses freebusy and owned-event scopes, not proof of list insertion permissions.
- `services/api/src/main/kotlin/com/hatcast/api/calendar/GoogleCalendarAvailability.kt` — own-event conflict exclusion must be re-examined for a shared season calendar.
- `apps/web/src/app/core/events/event-calendar-export.ts` — existing independent Google/ICS/Outlook export; preserve it.
- `services/api/src/main/kotlin/com/hatcast/api/composition/CompositionService.kt` — publication and validation differ; test that draft composition is never exposed.

## Tasks & Acceptance

**Execution:**
- [ ] `docs/v2/technical/GOOGLE_SEASON_CALENDAR_PROTOTYPE.md` — create a step-by-step runbook with explicit preconditions, test account inventory, exact API methods/scopes, observations and teardown; no executable resource mutation by default.
- [ ] `docs/v2/technical/GOOGLE_SEASON_CALENDAR_PROTOTYPE.md` — include an evidence matrix for permissions, CalendarList insertion, visibility, RSVP, non-Google recipients, duplicate presentation, opt-out, date/place/composition propagation, all notification modes, concurrent changes and unknown outcomes.
- [ ] `docs/v2/technical/GOOGLE_SEASON_CALENDAR_PROTOTYPE.md` — state decision gates, what can and cannot be concluded and the exact target-specific authorization required before a real experiment.
- [ ] Verify the runbook against official Google method documentation and the approved proposal, and ensure it contains no tokens or private data.

**Acceptance Criteria:**
- Given no credentials or authorization, when reviewing the runbook, then no network request or mutation is required and provider results remain marked unverified.
- Given named isolated test accounts and separate authorization, when following the runbook, then each approved prototype scenario has an observable result, expected safety boundary and cleanup action.
- Given a failed or ambiguous remote operation, when following recovery instructions, then no unrelated calendar or event is deleted and no unsafe duplicate is assumed absent.
- Given a draft composition, when assessing event description and guest visibility, then the runbook explicitly checks for disclosure to readers and guests.

## Implementation Notes

## Spec Change Log

## Review Triage Log

## Verification

Inspect the complete runbook against the approved matrix and current official Google API documentation; run `git diff --check`. Record actual provider execution separately only after target-specific authorization.
