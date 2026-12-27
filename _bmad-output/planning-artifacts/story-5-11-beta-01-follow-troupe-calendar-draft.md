---
status: scope-reopened-after-user-correction
story_id: unassigned
epic: 5
---

# Draft story — Follow a troupe's Google calendar

## Story

As an active troupe member, I want to follow my troupe's published shows in a private Google calendar using my chosen Google account, so that I can see the troupe's schedule across seasons without connecting every season separately.

Product reviewed by Patrice on 2026-11-12. This remains a scoped planning draft, not an implementation-ready story or a tracker update. It does not authorize activation or deployment of an incomplete beta. Existing story 5.11 is in progress under an abandoned model; its identifier and worktree require reconciliation before assignment. [Sources: `requirements-5-11-troupe-calendar-beta.md` GCal-FR1–FR4, FR11, UX1/UX3/UX5; existing FR6–FR7, FR11–FR13, FR48/FR53.]

## Acceptance criteria

1. **Given** an active full member of troupe A explicitly chooses to follow its calendar, **when** they connect and authorize their verified chosen Google identity, **then** the system grants only that identity reader access to A's private calendar and exposes a clear subscription state. This choice is distinct from Google invitation opt-in and does not silently activate it. Event- or season-only externals and unrelated users cannot obtain troupe-wide reader access.
2. **Given** the user follows A's calendar, **when** they inspect it, **then** it contains A's published, nonarchived member-visible events across retained past, current and overlapping seasons, not B's events. Existing past events have no predefined expiry. A calendar remains associated with the troupe across season changes. If Google does not automatically add it to the user's visible list, offer a clear authorized recovery/add flow without treating ACL success as proof of display.
3. **Given** a HatCast event is created as draft, **when** the calendar is synchronized, **then** that event is absent. On opening availability/publishing the event, one corresponding shared event is created or reconciled; allowed title, start, location, description and an authorized HatCast link are reflected. No availability or draft composition is exposed and no roster-wide invitations are sent. Existing four-hour event duration behavior remains until an explicitly supported end exists; do not make this story depend on a later optional-end story.
4. **Given** a published event is changed, returned to draft, archived, republished or unarchived, **when** the relevant Google operation succeeds, **then** allowed details are synchronized, hidden events removed, and a new/reconciled event is created only if currently published and not archived. Event identity and retry logic prevent duplicates or stale operations from restoring a draft. Future invitations, once separately delivered, must also follow the approved lifecycle, but this story does not pretend they already exist.
5. **Given** the member unfollows, loses eligible troupe membership or becomes an external without full troupe membership, **when** Google confirms removal of the specific grant, **then** reader access is removed. This does not by itself remove an independent valid event invitation or change HatCast participation. If Google fails or its outcome is unknown, access is not falsely marked revoked; an authorized organizer has a scoped, actionable failure state and retry. Retrying rechecks current membership and never restores access for a departed member.
6. **Given** Google is unavailable or an operation times out, **when** the HatCast action completes, **then** HatCast remains usable and the Google outcome is shown as pending/unknown or failed as appropriate. A safe retry or later relevant interaction can reconcile only after current authorization, identity and publication are checked; a timeout or 403 is not proof of a missing resource. No background queue, scheduler or automatic delivery guarantee is required for this beta. The unbounded delay of an unresolved revocation without later interaction is a known release decision, not successful enforcement.
7. **Given** a subscriber reviews the choice, **when** they opt in or manage access, **then** the UI explains which Google account is used, cross-season and historical visibility, removal on leaving, and the possibility of a duplicate once a separately delivered personal invitation exists. A shared-calendar grant must not reveal an event draft, a draft composition, another troupe or private Google content. Existing personal free/busy and one-off export continue to work.

## Acceptance criteria — Material 3 and accessibility

- Use the existing Angular Material controls and `--mat-sys-*` tokens where applicable; no new custom equivalent or hardcoded feature colors. Follow `docs/v2/technical/FRONTEND_UI.md`, UX-DR11 and the HatCast M3 checklist.
- On mobile ≤480px and at desktop widths, keep choices, account identity and error/retry text legible; interactive touch targets target ≥48×48 dp (minimum 40 only when documented). Ensure keyboard operation, focus order, accessible names and screen-reader announcements for pending/error/result states.
- Test correct own-account and organizer authorization, no unrelated account disclosures, and no disruption to existing navigation. Record any justified checklist exceptions.

## Verification and constraints

- Meaningful automated API/integration tests: cross-troupe and external authorization; event publish/draft/archive/unarchive; historical and overlapping seasons; grant/revoke and unavailable Google; explicit retry, ambiguous create, duplicate and late/stale operation cases; state persistence across restart. Provider mocks do not substitute for the already-documented real Google observations.
- Frontend tests for consent, identity, subscription states, failures/retry and accessibility; run relevant Gradle and web test suites per repository development instructions.
- Isolate Google organizer credentials per environment, keep secrets out of the repository and logs, and never query unrelated calendar content. Preserve uncommitted work, disabled experimental flags and previously applied migrations. Remove old 5.11 code only after its replacement and non-regression checks, as part of completion of the broader change.
- Verify integration with existing event and membership transitions. Determine which failure/retry surface and minimal durable state are feasible in beta. The story does not assert immediate provider revocation during an outage and is not release-ready until that limitation is accepted or addressed.

## Correction: safe integration and export

Patrice requires intermediate merges to leave ordinary-user surface unchanged. A server-enforced default-off gate or specifically authorized Patrice-only preview must cover UI, direct APIs, OAuth and all side effects; the pre-existing one-off Google/Outlook/ICS export remains available and independent. A standalone exported event is a separate copy and is not guaranteed to receive later shared-calendar updates; explain duplicate possibilities. See `story-5-11-safe-incremental-delivery.md`. This revision requires review.
