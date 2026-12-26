---
stepsCompleted: [1]
status: user-confirmed-scoped-extraction
inputDocuments:
  - _bmad-output/planning-artifacts/prd.md
  - _bmad-output/planning-artifacts/architecture.md
  - _bmad-output/planning-artifacts/ux-design-hatcast-v2.md
  - _bmad-output/planning-artifacts/ux-design-mon-compte.md
  - _bmad-output/planning-artifacts/epics.md
  - _bmad-output/planning-artifacts/sprint-change-proposal-2026-11-11-story-5-11.md
  - _bmad-output/planning-artifacts/story-5-11-troupe-calendar-beta-acceptance.md
---

# Troupe calendar beta — scoped requirements extraction

This is a **feature-scoped draft**, not an extraction of every HatCast requirement and not a replacement for `epics.md`. Existing FR/NFR identifiers below retain their original meaning. `GCal-FR` and `GCal-UX` labels are local traceability labels, not newly approved global PRD identifiers. Later explicit product decisions supersede earlier historical proposals in the sprint-change document. No tracker status is changed.

## Existing functional requirements relevant to this change

- **FR6–FR7, FR11–FR13:** troupe membership, separate season/event scopes and authorized create/edit/archive; archived events are hidden from ordinary members.
- **FR22–FR23:** draft-composition confidentiality; publication and validation are distinct; unlock and revalidation preserve the specified existing status and notification semantics except where a separately approved date-change rule is introduced.
- **FR25–FR28:** role-level participant decisions, authorized proxy actions, gap management and composition lifecycle.
- **FR29–FR31:** notification intent/channel preferences and requests upon composition validation, without bypassing settings.
- **FR34–FR35:** scoped organizer authorization and auditable actor/subject changes.
- **FR43–FR45:** guests/external participants; access limited by invitation scope, rather than full troupe membership.
- **FR48, FR53:** preserve personal agenda and season Agenda/Historique distinctions; a Google troupe calendar is a separate opt-in view.

## Approved feature requirements

- **GCal-FR1:** Maintain one private Google calendar per troupe across seasons, owned by the configured HatCast organizer identity; eligible active members explicitly choose whether to follow using a verified Google identity. Calendar following and invitation opt-in are separate choices.
- **GCal-FR2:** Subscriber readers may see published, nonarchived troupe events across past, current and overlapping seasons, including past events, without a predefined retention limit. Do not expose unpublished events, availability or organizer draft composition.
- **GCal-FR3:** On opt-out or loss of eligible troupe membership, remove the specific shared-calendar reader grant. Event-/season-only externals do not receive troupe-wide access. A failed or uncertain provider removal must not be presented as completed; provide a scoped recovery path.
- **GCal-FR4:** Publish/reconcile one Google event when a HatCast event is published. Sync approved title, date/time, location, description and HatCast link. Closing availability or archiving removes the Google event and its invitations; republishing or unarchiving while published recreates/reconciles an event. Keep one-off export.
- **GCal-FR5:** Support an optional user-entered event end. Where absent, use the start plus four hours for Google and the agreed one-off export behavior; the inferred end is not an explicitly confirmed end. Validate an explicit end after start and support time zone/DST.
- **GCal-FR6:** A real change to event start resets affected validated role confirmations in HatCast with history and appropriate confirmation requests. Title, description, location and end-only edits still update Google without resetting confirmations; end-only edits produce no additional HatCast notification. Finalize exact treatment of pending/declined/waived roles and unlocked composition before stories are frozen.
- **GCal-FR7:** Only composition **validation**, not publication alone, creates invitations for selected people with an explicitly opted-in, connected Google account, including externals. A user need not follow the troupe calendar to receive an invitation. A person without the required invitation opt-in receives no Google invitation or synchronization, while HatCast remains usable.
- **GCal-FR8:** On allowed direct edits to a validated composition, update invitations accordingly. While unlocked/draft, preserve the last validated invitation state without revealing draft edits; reconcile after revalidation. Avoid duplicate invitations for multi-role assignees.
- **GCal-FR9:** Remove a person's Google invitation when their validated selection is removed or invitation opt-in is disabled, without changing HatCast participation. Unfollowing the shared calendar alone does not withdraw a still-valid invitation.
- **GCal-FR10:** Hide other invitees in Google. Google RSVP is not written back to HatCast; provide a clear return-to-HatCast instruction/link in the event as provider support permits. Do not promise a fully customizable Google-generated invitation email.
- **GCal-FR11:** HatCast remains usable during Google failures. Beta recovery is simple and lazy/explicit, with minimal persisted mapping/result as needed, no required background retry queue, and no false success. Avoid duplicates, unauthorized access or resurrecting drafts after uncertain/late calls. HatCast remains the primary notification channel; suppress extra Google messages when possible without guaranteeing silence.
- **GCal-FR12:** After replacement and verification, remove proven dead code, configurations, workers, flags, obsolete tests and misleading docs belonging to the abandoned 5.11 models. Preserve shared functionality and do not rewrite applied migrations.

## Relevant non-functional requirements

- **NFR-S1–S5:** transport/secrets, access control, personal-data and membership/guest boundaries as applicable; never expose tokens, unrelated event details or other troupes' data. The previous grant-revocation test is scenario evidence, not a universal guarantee.
- **NFR-R1–R2:** compatible deployment and business-data integrity under failures; Google failures do not undo HatCast operations. A lazy-only beta cannot guarantee immediate provider revocation during outage/no further interaction; explicitly resolve release acceptance.
- **NFR-P1–P2 / NFR-SC1:** existing performance and scale criteria apply; avoid unbounded synchronous reconciliation on a user request.
- **NFR-A1:** accessible mobile/keyboard/screen-reader flows with the PRD's WCAG 2.1 AA target for core flows.
- **NFR-Q1:** meaningful automated coverage for critical domain paths and no skipped tests to make delivery pass; test external failures, security boundaries and concurrency.

## Architecture requirements and open technical decisions

- Angular/Material V2, Kotlin/Spring, Postgres and Cloud Run; per-environment Google organizer credentials and least-privilege scopes, never checked into the repo or logged.
- Stable troupe/event/identity associations, explicit provider errors and minimal durable observable state to recover after failure or uncertain writes. Google calls after domain commit must not compromise the transaction. Avoid treating 403/timeouts as proof of absence.
- Recheck membership, consent, current publication and validated selection before repair; guard duplicate creation, identity changes and late stale writes. No required retry worker in the initial beta.
- Preserve audit and proxy actor/subject semantics. Establish safe forward-compatible schema changes and actual migration status before any legacy cleanup.
- **Open:** retry entry point, precise bounded repair, revocation during outages, start-change cases including draft composition and pending/declined/waived assignments, plus provider behavior not covered by our real tests. Do not mark these as decided.

## Scoped UX requirements

- **GCal-UX1:** Member can understand, connect and distinguish their Google identity, invitation opt-in and troupe calendar following; explain cross-season history, duplicate Google entries and opt-out consequences.
- **GCal-UX2:** A selected person can follow a link to HatCast and understand that Google RSVP does not confirm a HatCast role; avoid disclosing calendar IDs, access tokens or draft details in links.
- **GCal-UX3:** An authorized organizer can distinguish synchronized, pending/unknown and failed operations, including unresolved access revocation, and trigger a suitably scoped retry; placement and wording require refinement.
- **GCal-UX4:** Event editing offers optional end date/time without making ordinary entry cumbersome; explain or otherwise distinguish the four-hour fallback.
- **GCal-UX5:** Use Angular Material, M3 system tokens, mobile and touch targets, keyboard and screen-reader affordances; apply `docs/v2/technical/FRONTEND_UI.md` and the repository story template to every UI story.

## Evidence and boundaries

The provider prototype confirms selected reader/invited API/UI cases and a tested Google RSVP reset after changing start time, as recorded in the observations. It does not establish reliable notification silence, behavior of every external client or immediate revocation under provider outage. Existing 5.11 work and experimental flags are preserved; do not enable workers or infer which migrations ran in an environment.

## User correction — availability, export and intermediate delivery

- **GCal-FR13 — Personal availability assistance:** Preserve and adapt the existing worktree's Google availability-check journey so a consenting participant can evaluate conflicts while responding. Never expose one person's private calendar details to a proxy or other users. Correctly distinguish the show itself (including shared/invited copies) from separate conflicts; return unknown rather than a false free/conflict when provider data cannot prove the answer. Scope, consent, duration, account identity and exact display of the user's own conflict details require story-level specification and proof.
- **GCal-FR14 — Safe incremental integration:** Any intermediate merge must preserve ordinary users' existing flows and must not expose incomplete/replaced 5.11 functionality. Permit a disabled-by-default server-enforced gate or an explicitly configured Patrice-only administrator preview; maintain existing one-off calendar export. Code remaining hidden is permitted until implementation and review; no implicit deployment or activation.
- **GCal-UX6 — Existing export:** Explain the independent one-off Google template/export alongside shared calendars and invitations when context requires it, including possible duplicates and lack of automatic updates to a separately created copy. Preserve Google, Outlook and ICS paths and synchronize their optional-end/fallback behavior.

This correction reopens the completeness of the scoped extraction and affects previously reviewed story drafts. See `story-5-11-beta-05-google-conflicts-draft.md` and `story-5-11-safe-incremental-delivery.md` for proposed criteria and rollout safeguards; neither is approved merely by this record.
