# Troupe Google calendar beta — acceptance scenarios and dependencies

Date: 2026-11-12
Status: Draft refinement, not tracker stories and not evidence of implementation.
Sources: [user decisions and prototype](sprint-change-proposal-2026-11-11-story-5-11.md), [handoff](story-5-11-troupe-calendar-beta-handoff.md), and [observations](../implementation-artifacts/5-11-season-calendar-prototype-observations.md). Later user decisions prevail over earlier historical proposals.

## Shared test vocabulary

- Troupe A has two seasons, one historical and one current; troupe B is unrelated. A published event means HatCast event availability is open and the event is not archived. A draft composition is not a validated composition: `publishedAt` and `validatedAt` are distinct.
- Member M has an active full membership in A; external X has only event- or season-scoped access; the selected Google identity may differ from the HatCast sign-in. Two optional decisions are distinct: connecting/consenting to invitations and following the shared troupe calendar.
- Google synchronization results are observable states, not assertions that external calls are atomic with HatCast transactions. Pending or uncertain actions are never shown as successfully completed.
- Existing separate event export, own-calendar conflict assistance and ordinary HatCast flows require non-regression checks. No Google RSVP modifies HatCast participation.

## A. Optional event end and renewed confirmation

A1. Given a valid start and no end, when an eligible event is represented in Google, then its end is start plus four hours; previously created HatCast events remain valid without migration defaults being treated as real entered ends.
A2. Given an explicit end, when saving, then it must be later than start; the local UI, API, storage and calendar representation round-trip it consistently across date, timezone and DST boundaries. The existing one-off export uses the agreed explicit end, or the same four-hour fallback if absent.
A3. Given a validated composition with confirmed roles, when the actual start instant changes, then affected assigned roles are set to pending for reconfirmation, prior decisions remain auditable, and appropriate HatCast requests are sent according to existing permissions/preferences. Re-sending the same value is not a change. Define exact handling of declined, pending, waived and proxy-managed roles; do not reset them blindly.
A4. Given an end-only edit, when saved, then Google is updated without new HatCast reconfirmation or additional HatCast notification. Title, description and location changes are likewise synchronized without resetting participation. Google notifications are best-effort, not guaranteed silent.
A5. Given a start edit while composition is unlocked/draft, when the organizer saves, then no draft selection is disclosed; invalidate applicable prior confirmations without revealing draft assignments; defer requests until revalidation, and notify only still-selected people with roles needing confirmation. Preserve audit and test selection changes and concurrency.

## B. Troupe calendar and published-event lifecycle

B1. Given active member M opts in to follow troupe A, when authorized access succeeds, then M obtains reader access to A only; calendar B and unpublished events remain unavailable. One calendar persists through season changes. Historical published nonarchived events retained on the calendar and overlapping seasons are visible to eligible subscribers. An event- or season-only external does not get troupe-wide access.
B2. Given a draft or archived event, when synchronization is attempted, then no visible Google event or invite exists for that event. Publishing the event creates or reconciles one shared event with no blanket invitations, and details contain only approved information. Closing availability or archiving removes that event and its invitations. Republishing or unarchiving an event that remains published creates/reconciles a new event.
B3. Given a published event changes, when synchronization succeeds, then its approved title, start, end, description and location reflect HatCast; no secrets, availability, drafts or draft composition are projected. Guests remain hidden.
B4. Given a provider timeout, 403 or uncertain insertion, when repair occurs, then no absent-resource conclusion or duplicate creation is inferred. Confirmed missing resources may be recreated only after current authorization/publication checks. A draft, archived or removed event must not be resurrected. Tests include competing repairs, late writes and mapped event deletion.

## C. Account, opt-in and access revocation

C1. Given a selected user has not connected/opted in to invitations, when composition is validated, then no Google invitation is sent and HatCast participation remains available. This also applies to externals.
C2. Given M connects a chosen Google account different from HatCast sign-in, when invitation consent or calendar-follow consent is granted, then each choice has its own clear state and uses the verified intended identity. Google access scopes and the distinction between shared calendar and invitation are explained.
C3. Given M unfollows the shared calendar, when Google confirms ACL removal, then M no longer has reader access; existing invitations for still-valid selections remain. Given M disables invitation opt-in, already-created Google invitations are removed without changing HatCast participation or implicitly removing the separate calendar grant.
C4. Given M ceases to be an eligible troupe member, when membership is changed, then removal of the Google reader grant is attempted and no later repair may restore it. If Google is unavailable or the outcome is uncertain, report removal as unresolved and provide an authorized retry; do not claim access has been removed. No background queue is required by this beta. This exposes a potential delay that must be accepted or addressed before release.

## D. Validated composition invitations

D1. Given a published event with unvalidated composition, when the composition is only published/shared, then no personal Google invitations are created. Validating it invites only selected people with an active opted-in Google account. Multi-role assignees receive no duplicate event invitation.
D2. Given a validated composition, when an organizer makes a permitted direct selection addition/removal, then invitation changes reflect the authorized validated result. When the composition is unlocked, draft changes produce no new invitations or guest disclosures; revalidation reconciles differences from the last validated selection.
D3. Given a person is no longer selected in the validated composition or withdraws invitation opt-in, when synchronization succeeds, then their invitation is removed. Recheck state before execution and prevent stale work from restoring it.
D4. Given `guestsCanSeeOtherGuests=false`, the tested reader and invited Google API/UI surfaces must not disclose other guests or their answers; other supported surfaces require evidence before making broader privacy claims. The event points users back to HatCast for actual role confirmation. Google RSVP yes/no/maybe does not change HatCast roles or availability.

## E. Failure handling, privacy and retirement of old 5.11

E1. Google failures never roll back HatCast actions; an authorized person can see an actionable unresolved state and trigger a scoped retry. Exact entry points and wording remain UX work. Do not build a scheduler/outbox worker as an assumed beta prerequisite.
E2. Process restarts, cross-troupe requests, opt-out during a request, ACL revocation failures and late responses cannot expose drafts, recreate withdrawn invites or falsely claim successful removal. A minimal durable mapping/status is permitted; its security, ownership and lifecycle must be specified.
E3. Once replacement is verified, inventory and remove proven dead 5.11 personal-write/invitation code, worker flags, configs, obsolete tests and misleading documentation. Preserve reusable shared components and never rewrite an applied migration. Verify migration application status before choosing a safe forward-compatible disposition.

## Proposed dependencies, not tracker order

- Agree event-end semantics and start-change confirmations independently of Google; establish baseline via integration tests.
- Establish Google identity, authorization and troupe/event mappings before exposing follow and invitation controls; the calendar lifecycle and consent slices need a safe integration plan rather than individually exposing an incomplete beta.
- Validated composition invitations depend on identity consent, shared event identity and an authoritative last-validated selection boundary; existing experimental selection/worker flags remain disabled.
- Recovery design is a cross-cutting condition for each externally visible operation, not a deferred promise of a background queue. Review the pending-revocation risk with the product owner before beta release.
- Cleanup follows replacement and proof of non-regression; do not delete preserved work or alter applied migrations speculatively.

## UI and handoff requirements

Before any user-visible `apps/web/` implementation, read `docs/v2/technical/FRONTEND_UI.md` and apply its Material 3 checklist. A user-facing story must include adapted M3 criteria, mobile and keyboard/screen-reader verification; backend-only stories explicitly state UI N/A. Separate precise acceptance criteria and tests into the repository story template only once tracker identities, branch/worktree state and dependencies have been reconciled. Do not silently alter normative specifications or tracker statuses based only on this draft.
