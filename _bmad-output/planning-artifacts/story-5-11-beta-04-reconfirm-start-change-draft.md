---
status: product-reviewed-scope
story_id: unassigned
epic: 6
---

# Draft story — Reconfirm participation after a show moves

## Story

As a participant who confirmed a role in a show, I want HatCast to ask me to confirm again when its start changes, so that my recorded participation reflects the new date and time.

Scope, treatment of existing states and unlocked-composition policy reviewed by Patrice on 2026-11-12. This is a scoped planning draft, not an implementation-ready story or tracker change. The behavior is independent of Google Calendar availability; a current-worktree integration test must establish the baseline before behavior changes. The exact identifier and placement require tracker reconciliation. [Sources: GCal-FR6, FR10–FR11 in `requirements-5-11-troupe-calendar-beta.md`; existing FR22–FR23, FR25–FR28, FR31, FR34–FR35.]

## Acceptance criteria

1. **Given** a published, nonarchived event has a validated composition and one or more confirmed assigned roles, **when** an authorized organizer saves an actual change to the event's start instant, **then** those confirmed roles are set to pending for a fresh HatCast confirmation, retaining their assignees and an auditable record of the previous response and the date change. The participant can confirm or decline through the existing authorized role-level flow.
2. **Given** the same start instant is submitted, or only title, description, location or explicit end changes, **when** the event is saved, **then** role confirmations are not reset and no new reconfirmation request is generated. An end-only change generates no extra HatCast notification, as decided. Existing notifications for other kinds of event edits remain governed by their existing rules.
3. **Given** other assigned roles are already pending or declined, or a role is explicitly waived, **when** the start changes, **then** do not silently convert those states into confirmations or resurrect a declined assignment. Proposed rule for review: leave pending roles pending, preserve declined/withdrawn and waived states; send a renewed request to participants whose confirmed assigned roles were reset. Define any existing decline-as-unassignment behavior and avoid duplicate requests when one person has multiple roles.
4. **Given** a participant has several confirmed roles, **when** the start changes, **then** each affected confirmed role is reset and remains independently confirmable; notifications are deduplicated per participant while retaining a link to the relevant HatCast event/composition. Proxy-created confirmations are included as confirmations, with original and reset audit actor/subject preserved; an organizer's action is not misrepresented as a participant response.
5. **Given** the composition is unlocked for organizer draft, **when** the start changes, **then** no draft assignment is exposed or notified. Invalidate relevant confirmations without exposing draft assignments and retain the audit history. Defer requests until revalidation; then solicit only people still selected with roles needing confirmation under existing rules. A removed person is not notified from an obsolete or unpublished selection; new draft selections are not notified before validation. Test removed, newly assigned and unchanged roles.
6. **Given** two organizers edit concurrently, an event is archived/unpublished, an identical request is repeated, or notification delivery fails, **when** the update is processed, **then** authorization, state and idempotency prevent duplicate resets/requests and stale confirmations. The saved HatCast result remains correct even if notification delivery fails; failures follow existing notification behavior and are not falsely reported as delivered.
7. **Given** a connected Google event, **when** its start is updated, **then** Google synchronization may reset its own RSVP but cannot itself change HatCast decisions. The HatCast reconfirmation is caused by the authorized HatCast start change, not by a Google response. Google unavailability never blocks the HatCast event update.

## Acceptance criteria — Material 3 and accessibility

- Reuse existing event-edit and participant-confirmation controls; any changed user-visible copy or state uses Angular Material and system tokens per `docs/v2/technical/FRONTEND_UI.md` and UX-DR11.
- Clearly identify the new date and the need to confirm again in existing accessible HatCast surfaces. Verify keyboard/focus, screen-reader status and mobile ≤480px; target 48×48 dp interactive controls, document any justified exception.

## Verification and constraints

- First establish current worktree baseline with integration tests for start change and existing audit/notification paths; do not assume deployed production matches this worktree.
- Test real versus no-op start edits, confirmed/multiple roles, pending/declined/waived states, proxy action audit, unauthorized edits, draft/unlock/revalidation, concurrent edits, retries, failed notifications and no reverse Google RSVP. The confirmed draft-case policy must be exercised in integration tests.
- Preserve existing domain and notification invariants except for this explicitly approved change. Update the relevant normative domain/specification and audit documentation in the same implementation change. Do not discard preserved work or enable experimental Google workers.

## Confirmed rule for an unlocked composition — 2026-11-12

If the start changes while the organizer is working on an unlocked draft, invalidate previously confirmed roles on the currently applicable composition state without exposing draft assignments; preserve the audit history. Defer participant reconfirmation requests until a composition is validated again. At revalidation, request confirmation only for still-selected people with roles needing confirmation under the existing role and notification rules. A person removed during the draft must not receive a request derived from an obsolete or unpublished selection; new draft selections are not notified before validation. The previously validated Google invitations remain the reference during draft editing, except that the event date itself can be updated independently as approved; ensure a date sync cannot reveal the draft guest set. Test date changes, reselect/removal, already-pending/declined/waived roles and concurrent revalidation before implementation. Patrice approved this rule; it is a target behavior, not a claim about the current runtime.
