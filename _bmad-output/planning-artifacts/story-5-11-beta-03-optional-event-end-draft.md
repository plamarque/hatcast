---
status: product-reviewed-scope
story_id: unassigned
epic: 3
---

# Draft story — Specify an optional show end

## Story

As an organizer, I want to optionally specify when a show ends, so that members and calendar exports see the intended time without making the event harder to create when its end is unknown.

Product reviewed by Patrice on 2026-11-12. This is a scoped planning draft, not an implementation-ready story or tracker change. It does not depend on Google calendar delivery: HatCast event entry and its existing one-off export must work independently. Story number and placement require tracker reconciliation. [Sources: GCal-FR5–FR6 and GCal-UX4–UX5 in `requirements-5-11-troupe-calendar-beta.md`; existing FR11–FR13, FR31, FR34–FR35.]

## Acceptance criteria

1. **Given** an organizer authorized to create or edit a show, **when** they enter start and optional end date/time, **then** an explicit end after start can be saved and subsequently edited or cleared. An end at or before start is rejected with an understandable error; blank end remains valid. Unauthorized users cannot edit event times.
2. **Given** an existing event with no recorded end, **when** it is displayed, edited or round-tripped through the API, **then** it remains valid with no explicitly confirmed end. No migration writes a fictitious four-hour end as a user-entered value. For any Google calendar representation and the existing one-off export, use the explicit end if present; otherwise calculate start plus four hours as a fallback, without claiming it was entered by the organizer.
3. **Given** a show with explicit end, **when** its dates cross midnight, time zones or a daylight-saving transition, **then** stored instants, displayed local date/time and calendar-export start/end remain consistent. Include an accessible end date as well as time when necessary; do not silently produce an invalid duration.
4. **Given** an organizer changes only the end time, **when** the change is saved, **then** existing participation confirmations are unchanged, no new HatCast confirmation request or additional HatCast notification is generated, and applicable existing calendar exports reflect the new end. Google troupe synchronization, when separately delivered, must reflect the new end without claiming provider notifications are always silent.
5. **Given** an existing event is edited without changing its end, **when** the save succeeds, **then** the end is not silently erased or replaced by the fallback; an explicit clear remains distinguishable from an omitted field. Dates, audit and API compatibility remain correct for old clients.
6. **Given** the optional end control is used, **when** the end is left blank, **then** the interface clearly communicates that the show can be saved and that calendar export uses an estimated four-hour duration. Explain the fallback without making it appear to be a confirmed time.

## Acceptance criteria — Material 3 and accessibility

- Use Angular Material date/time and form controls already appropriate to the application, `--mat-sys-*` tokens, associated labels, validation messages and the checklist in `docs/v2/technical/FRONTEND_UI.md` (UX-DR11).
- Verify keyboard navigation, focus and screen-reader access to both start and optional end, accessible validation errors and mobile ≤480px; target 48×48 dp controls where applicable, with any minimum-40 exception documented.
- Preserve existing event form behavior, localization and responsive layout. Record any deliberate M3 checklist exception.

## Verification and constraints

- API/integration tests: create/update/clear/omitted distinction; unauthorized editing; explicit end validity; legacy null end; start-after-end edits; DST and cross-midnight conversion; round trips and unchanged old-client payloads; auditing.
- Frontend tests for optional entry, validation, clearing, responsive/accessibility and no loss on edit; tests for existing one-off export with explicit and fallback ends. Verify an end-only change does not reset participation or send extra HatCast notifications.
- Use a forward-compatible schema/API change; do not invent a fake explicit end for existing data. Update appropriate normative docs for actual delivered behavior. Do not modify unrelated migrations or discard existing uncommitted work.
- The separate product requirement to request renewed confirmation after a real **start** change is handled in the next composition/confirmation story; this end-time story must remain independently usable and must not claim that reconfirmation is already implemented.
