# Story 5.11 — Troupe calendar beta: draft handoff

Date: 2026-11-12
Status: Draft for product/architecture refinement; not an implementation or tracker status change
Decision source: [Sprint change proposal](sprint-change-proposal-2026-11-11-story-5-11.md), sections 10–12 and subsequent evidence. If older parts of that proposal differ, the later user decisions take precedence.

## Target behavior

One private Google calendar per troupe, spanning seasons and owned by the approved HatCast organizer account. Eligible active troupe members may opt in to follow it with a selected Google identity; published events remain accessible across seasons for as long as retained. Externals with limited invitation-derived access are not given troupe-wide calendar access. Remove the reader ACL after loss of eligible troupe membership; no access is intended thereafter. Explicit Google invitation opt-in and linked account are required separately; only selected users are invited after composition validation, whether or not they follow the troupe calendar. A personal Google RSVP never changes HatCast role-level state.

A Google event contains the title, start, optional end or start plus four hours, location, member-visible description and authenticated link back to HatCast. Mask guests in Google. Do not expose drafts, draft composition, availability or secrets. Update approved fields after edits. Keep the last published guest set during preparation; synchronize changes on the relevant validated transition. The exact lifecycle boundaries must be mapped against existing `validatedAt`/`publishedAt` semantics and independently tested before implementation.

An actual start date/time change requests renewed HatCast confirmation for affected assigned roles, with history and notifications; description, title, location and end-only updates do not reset confirmations. An end-only change updates Google without an additional HatCast notification or reconfirmation request. Google silence is best effort and must not be promised. Do not presume the current implementation already handles start changes this way. The user requested an optional end time: define validation and time zone handling. Preserve one-off export and align its duration behavior deliberately.

## Existing lifecycle and proposed mapping

| HatCast action/state | Evidence in worktree | Proposed Google result |
|---|---|---|
| Create draft | `availabilityOpenedAt` null on `EventEntity` | No shared event or invitations. |
| Open availability / publish | `EventService.openAvailability` sets timestamp | Create or reconcile shared event; no blanket invitation. |
| Close availability / return event to draft | `EventService.closeAvailability` clears timestamp | Delete the shared event and its invitations; keep HatCast data. |
| Archive | `EventService.archive` sets `archived` true and can be reversed | Delete the shared event and its invitations; user approved. |
| Unarchive | `EventService.unarchive` clears `archived`, leaving publication marker intact | Create/reconcile a new shared event if still published; user approved. |
| Validate composition or modify it while validated | `CompositionService.validateComposition` and slot services | Apply validated additions/removals for opted-in Google identities; keep list hidden. |
| Unlock composition for editing | Current rules preserve status on unlock, hide draft from members | Keep last published Google invitation state until valid publication/revalidation; no new draft details. |
| Troupe member leaves or is converted to external | Current membership lifecycle has separate troupe/season semantics | Remove troupe calendar ACL; do not confuse removal of reader access with removal of an independently valid personal invitation. |

## Beta synchronization and recovery — proposed, no background queue

Perform a best-effort Google update at authorized HatCast transitions after the business transaction. HatCast remains usable when Google fails. Record a small persistent mapping/status or other minimal evidence sufficient to show a failed/unknown sync and support a user-triggered or next-interaction repair; no queue, scheduler or background worker is assumed. Choose and document specific triggers and UX in refinement. For an existing mapping, use stable provider IDs and conditional updates where supported; distinguish a confirmed missing resource from a timeout, 403, failed refresh or uncertain creation. Re-read current authorization, publication and identity state before any repair; never create on uncertainty, duplicate an event, resurrect a draft, or regrant access to a departed member. This is a design objective to verify, not an assurance that provider calls and business commits are atomic.

**Departure is security-sensitive:** attempt ACL removal as part of the membership transition; if Google fails, surface an actionable unresolved revocation to authorized administrators and permit explicit/next-safe-interaction retry. A lazy-only beta cannot guarantee immediate revocation when nobody returns or Google is unavailable. Do not label the access revoked until the provider confirms it; no work should re-add that grant. This limitation must be accepted in the beta design or solved before release.

## Candidate slices — identifiers deliberately unassigned

1. **Event end and change confirmation:** optional end across API/model/UI, explicit end after start, default start + four hours where used for Google, existing event compatibility; reconfirm affected published roles on real start change, record audit and dispatch appropriate notifications; no reset for unrelated edits; cover concurrent updates and boundaries; end-only changes do not send an additional HatCast notification. UI must satisfy M3 checklist.
2. **Troupe calendar and event lifecycle:** one mapping per troupe/environment, private owner credentials, creation and updates of published events, draft/archive/unpublish deletion and republish, history retention, stable identifiers, guest hiding, errors and manual/lazy repair. Test no publication of drafts, two troupes/seasons, duplicate/timeout scenarios and normal HatCast behavior when Google fails.
3. **Google identity, consent and read access:** distinct identity/opt-in for invitation and calendar follow, grant only active eligible troupe members, revoke on departure, account changes and opt-out; withdrawing invitation opt-in removes already-created Google invitations without changing HatCast participation; expose failure and recovery without falsely reporting a successful revoke. Test guest scope, no unauthorized ACL, revoke failure and no regrant. UI consent and M3 accessibility.
4. **Published-composition invitations:** synchronize only opted-in selected identities and only published changes; retain prior published projection across draft, hide guest list, include accurate HatCast link and message where supported, remove invitations on published removal; no Google RSVP mutation. Test multi-role selection, account replacement, unpublish/republish and asynchronous or stale requests.
5. **Dead code removal and regression:** inventory old 5.11 paths, flags, workers, configs, migrations, tests and docs; remove proven unused paths after replacement, preserve shared export/conflict functionality and any applied migrations. Verify there are no callers or enabled old workers; update normative docs to actual behavior.

These are candidate slices, not newly created tracker entries or approved implementation order. Each story needs independent review for deployability and scope; no reverse RSVP story is planned in this beta.

## Remaining product and implementation questions

- Which screens/operations trigger lazy repair and who sees a failed ACL revocation? Resolve a concrete user-facing recovery that honors the beta simplicity constraint.
- Map editable validated compositions and publish/unlock behavior; verify externally scoped identities, reconciliation race safety, notification choices and non-Google providers only as relevant to supported beta.

## Evidence and limitations

The prototype observed Google web UI and API guest-list hiding for the specific reader/invited scenarios in [observations](../implementation-artifacts/5-11-season-calendar-prototype-observations.md). Date updates reset a previously accepted Google RSVP to `needsAction` in the tested scenario. None of this proves universal provider behavior, notification silence, or delivery during failure. `EventEntity` currently contains start time but no end, and the independent one-off export currently defaults to four hours. Current `EventService.update` and event-details notification path do not show a participation reset; use an integration test to confirm baseline before changing behavior. Do not claim production behavior without checking the deployed revision.

## Product decisions confirmed — 2026-11-12

Patrice approved removing the shared Google event and invitations when a HatCast event is archived and recreating it on unarchive if still published. An end-time-only change updates Google but does not trigger renewed HatCast confirmation or an additional notification. When a user disables Google invitation opt-in, remove already-created Google invitations without changing HatCast participation. Calendar-follow opt-out remains separate and does not itself withdraw valid invitations. Handle failure to remove explicitly without falsely claiming completion; do not introduce a background queue as a beta requirement.

## Beta recovery refinement — proposed for review

1. After an authorized HatCast change commits, attempt the applicable scoped Google operation. A provider failure never reverses the HatCast change. Record only minimal persistent link, desired state and last known result needed to identify and reconcile the affected calendar, grant or event; this is not a job queue.
2. Surface failed or unverified synchronization to an authorized troupe organizer in the existing management context, with a **Retry synchronization** action scoped to the affected item or troupe. For member consent/account operations, show an appropriate own-account state and retry there. Exact placement, wording and whether one action retries a bounded set of items require UX and engineering refinement.
3. On a relevant authorized revisit or explicit retry, compare desired HatCast state with Google and attempt correction, after rechecking current membership, opt-in and publication. A departed member must never be granted access again. A 403, timeout or ambiguous write is not a confirmed missing event. Use provider identity and request-level safeguards to avoid duplicate creation; leave unresolved and visible when safety cannot be proved.
4. Mark access revoked only when Google confirms revocation (or a narrowly verified equivalent). If no authorized organizer returns or retries after a failure, revocation may remain pending; this is an explicit beta limitation, not successful enforcement. If immediate removal under provider failure is a hard release requirement, a lazy-only approach cannot meet it and a different recovery mechanism is needed.
5. Participant invitation opt-out removes existing Google invitations; calendar-follow opt-out removes only the reader grant. Neither changes HatCast role confirmation. Ensure pending cleanup cannot be overridden by stale earlier writes.

This is a design proposal, not a claim that any recovery UI, consistency mechanism, or exact trigger already exists. Verify responsiveness, authorization and idempotency during implementation; no worker or periodic retry is assumed.

## Composition lifecycle discovery — 2026-11-12

The worktree distinguishes `CompositionService.publishComposition` (`publishedAt`) from `validateComposition` (`validatedAt`). Publication is allowed only before validation and emits a draft-composition-shared event; validation triggers confirmation requests. Unlock clears `validatedAt` while preserving `publishedAt` and existing slot statuses. While validated, the slot assignment service can clear an assigned slot or fill an empty slot and request confirmation; not every published change involves unlocking/revalidation. Therefore wording “publish/validate” is not sufficiently precise to implement the invitation trigger. Recommended interpretation: create invitations on validation, synchronize direct allowed changes while validated, hold the last validated guest projection during unlock/draft, then reconcile upon revalidation. This matches the earlier approved recommendation that validated composition triggers invitations and avoids inviting preparatory assignments. **Product decision confirmed by Patrice:** validation, not publication alone, triggers Google invitations. On unlock retain the last validated guest projection; reconcile on revalidation, and synchronize changes allowed directly on a validated composition. Verify the actual visibility contract and tests; never leak assignments in a draft.

## Preserved worktree inventory — snapshot 2026-11-12

`git status --short` counted 96 modified and 85 untracked paths in this worktree; `git diff --stat` covered only the 96 tracked modifications. These changes include calendar OAuth/client/worker and selection-generation files alongside availability, composition, event, inbox and frontend changes, as well as planning artifacts. Counts are a momentary local snapshot, not a complete attribution or evidence of deployment. Google-related migrations include V86–V89 and multiple invitation/selection migrations V91–V105; whether each is applied in any environment remains unknown. Preserve existing modifications; determine actual dependencies and applied migrations before removing code. Never edit/delete applied migrations and never run migrations merely to inventory them. The obsolete model must be removed after replacement and verification as previously directed; unaffected shared OAuth, free/busy and export may be retained only after inspection.

## Confirmed invitation trigger — 2026-11-12

Patrice confirmed the recommendation: `validatedAt`/composition validation is the Google-invitation trigger, not `publishedAt`/publication alone. While unlocked and in organizer draft retain the last validated invitation projection without exposing draft edits. Revalidation reconciles additions and removals; permitted changes directly to a validated composition are synchronized. Invite only explicitly opted-in users connected to their selected Google accounts. Event publication (opening availability) remains the separate trigger for the shared event without blanket invitations. Confirm the exact direct-edit transitions and selected-person/multi-role semantics in acceptance tests.
