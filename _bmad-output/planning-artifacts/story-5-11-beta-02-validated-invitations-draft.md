---
status: scope-reopened-after-user-correction
story_id: unassigned
epic: 5
---

# Draft story — Receive invitations for validated shows

## Story

As a troupe member or external participant, I want to opt in to receive a personal Google Calendar invitation when I am selected in a validated composition, so that my selected shows appear on my chosen Google account while HatCast remains the source of participation decisions.

Product reviewed by Patrice on 2026-11-12. This draft depends on the preceding troupe-calendar/event lifecycle story; it does not require the participant to follow the shared calendar. It is not an implementation-ready story or tracker update. Existing 5.11 work and identifiers remain to be reconciled. [Sources: GCal-FR3, FR7–FR11, UX1–UX3/UX5 in `requirements-5-11-troupe-calendar-beta.md`; existing FR22–FR28, FR31 and FR43–FR45.]

## Acceptance criteria

1. **Given** a member or external explicitly opts in to Google invitations and connects a verified chosen Google identity, **when** that identity is linked, **then** invitations use that account, even if it differs from HatCast login. Following a troupe calendar is not required, and enabling one choice does not silently enable the other. A person who has not opted in and connected receives no Google invitation; the HatCast workflow remains available.
2. **Given** an event is published but its composition is merely published/shared or in organizer draft, **when** the organizer has not validated it, **then** no invitations are sent for those draft assignments. On validation, only selected opted-in connected people are invited. A person assigned to multiple roles receives at most one event invitation; no one else is invited.
3. **Given** a validated composition, **when** an authorized direct change adds or removes a selected person, **then** the relevant invitation is created or removed to reflect the new validated selection. A person retaining another selected role keeps their invitation. On unlock, preserve the last validated invitation state while draft edits are prepared; on revalidation reconcile additions and removals without disclosing the draft in the meantime.
4. **Given** a person disables invitation opt-in, **when** synchronization succeeds, **then** remove their already-created Google invitations and do not create new ones. HatCast role/participation states do not change; following a troupe calendar remains a separate choice. Unfollowing the shared calendar alone does not remove a still-valid invitation. A verified account replacement removes old-account invitations and uses the newly consented identity, subject to current selection.
5. **Given** an invitation event, **when** the participant or a reader accesses the tested Google Calendar surfaces, **then** the guest list is hidden using the provider control and no draft selection or private availability is put in the description. The invitation includes a clear HatCast link/instruction that Google yes/no is not HatCast role confirmation. Google RSVP or its reset after a date edit never changes HatCast availability or role confirmation. Do not assume unverified mail-customization or behavior of all third-party clients.
6. **Given** the event is unpublished, archived or deleted, **when** the Google operation succeeds, **then** the shared event and invitations are removed. On republishing/unarchiving a still-published eligible event, reconcile the current validated selection; never resurrect old selections automatically. Share-lifecycle operations from the prior story remain valid independently.
7. **Given** Google is unavailable, removal or insertion is uncertain, consent changes during a request, or older work completes late, **when** HatCast saves the business action, **then** HatCast stays usable; the sync state is not falsely reported successful, a scoped authorized retry is available, and current identity/selection/consent/event state is rechecked. Do not infer a missing event from timeout or 403, duplicate invitations, re-invite an opted-out person or expose draft assignments. No background retry queue is required for the beta.

## Acceptance criteria — Material 3 and accessibility

- Use existing Angular Material controls and `--mat-sys-*` tokens; follow `docs/v2/technical/FRONTEND_UI.md`, UX-DR11 and the M3 checklist.
- Explain connected Google identity, invitation opt-in, distinction from following a shared calendar and effects of opt-out. Present failures and actionable retries without exposing secrets or private calendar data.
- Verify keyboard/focus and screen-reader semantics, mobile ≤480px and desktop, and touch targets ≥48×48 dp where practicable (minimum 40 only with documented exception). Maintain existing accessible navigation.

## Verification and constraints

- Integration tests for active members and limited-scope externals, authorization, distinct opt-ins, linked identity replacement, publication versus validation, multi-role and direct validated edits, unlock/draft/revalidation, opt-out and removed selection, concurrent/late writes, ambiguous provider results and idempotent scoped retry.
- Explicitly verify no Google response updates HatCast; maintain ordinary HatCast confirmations, notification preferences, Google free/busy privacy and one-off export. Include UI tests for consent, control state and actionable errors.
- Google web and API prototype results support guest hiding in the specific tested cases only; validate supported clients and scopes and do not promise that no Google notification is ever generated.
- Preserve current uncommitted work, disabled experimental flags and applied migrations. Complete the authorized removal of dead legacy 5.11 code after replacement and non-regression verification; do not deploy or activate workers as part of planning.

## Correction: safe integration and export

Patrice requires invitation work to remain invisible/inoperable to ordinary users through incomplete intermediate merges, with a server-enforced gate or specifically authorized Patrice-only preview; preserve baseline one-off Google/Outlook/ICS export and do not conflate its separate event copy with an invitation. See `story-5-11-safe-incremental-delivery.md`. This revision requires review.
