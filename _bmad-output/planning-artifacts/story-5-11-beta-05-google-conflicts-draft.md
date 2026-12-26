---
status: draft-for-product-review
story_id: unassigned
epic: 5
---

# Draft story — Check my availability against Google Calendar

## Story

As a participant responding to a show, I want to consult my own Google Calendar conflicts from the familiar HatCast availability flow, so that I can make an informed decision without exposing my personal schedule to other members.

This explicitly restores the original user value of Story 5.11 in the troupe-calendar model. The worktree already contains an incomplete implementation; inspect and adapt reusable behavior rather than assuming it is safe or deployed. Tracker identity, sequence and activation remain to be reconciled. [Sources: explicit product clarification 2026-11-12; existing Epic 5 Story 5.11; GCal-FR13 in `requirements-5-11-troupe-calendar-beta.md`.]

## Acceptance criteria

1. **Given** a member or eligible event participant opens their own availability response, **when** they have not opted into this Google check, **then** they can choose whether to connect their own Google account; an organizer editing for someone else never sees or triggers access to that person's private Google data. The familiar own-availability journey is retained and HatCast input remains possible without Google.
2. **Given** explicit consent and a verified connected Google identity, **when** the member checks an event with a usable start time, **then** HatCast reports free, conflict or unknown/error using the personal calendar and the event's actual interval (explicit end if available, otherwise start + four hours). Unknown or incomplete provider data must never be presented as free. Loading, expired credentials, missing time, provider failure and retry have clear states.
3. **Given** the same HatCast show appears via the troupe calendar or a personal Google invitation, **when** checking conflicts, **then** the show must not be misreported as a competing commitment solely because of its own copy, and genuinely distinct overlapping busy events must not be suppressed. Use only a provable association between HatCast and the specific Google event/copy; do not ignore all events from an organizer, a whole troupe calendar, matching titles or broad time windows. When identity or the provider's aggregate busy interval cannot be disambiguated, return an honest unknown state and offer a link to the user's Google day. Test overlap with a separate private event, other HatCast shows, invitation state changes and overlapping identical times.
4. **Given** a user has a real conflict, **when** viewing their own indicator, **then** their own conflict information and a safe link to their Google calendar may be offered according to the existing user-facing journey and requested consent. Other members and proxy organizers do not receive titles, links or details; private content must not be persisted or logged unnecessarily. Do not claim only a free/busy scope is used if the design actually reads event details; request the least scope that supports the final behavior and explain it accurately.
5. **Given** connected account replacement, calendar visibility/configuration changes, status expiry or provider failure, **when** a new check occurs, **then** clear stale identity-specific results and do not attribute an old result to a different user or account. Retrying must not change HatCast availability or create/delete a Google event. Explicit opt-in for invitations and shared-calendar following remains distinct from the conflict-check consent.
6. **Given** the beta is not enabled for a user, **when** they use availability screens or call relevant API endpoints, **then** the incomplete feature is neither visible nor operable, and previously available HatCast availability and calendar export remain unchanged. A server-enforced eligibility rule may allow Patrice alone when explicitly configured; generic troupe-admin or client-side-only checks are insufficient. Test both a noneligible real user and direct HTTP calls, not just hidden controls.

## Acceptance criteria — Material 3 and accessibility

- Preserve the familiar availability indicator placement and accessible interaction patterns. Use Angular Material controls, theme tokens and the `docs/v2/technical/FRONTEND_UI.md` checklist; do not expose controls in proxy mode.
- Verify loading, free, conflict, unknown and error states with keyboard and screen reader; test mobile ≤480px, desktop and adequate touch targets. Do not rely on color alone. Explain in consent what Google data is accessed and what other users can see.

## Verification and constraints

- Inspect `GoogleCalendarAvailability.kt`, `GoogleCalendarOAuth.kt`, `GoogleCalendarGrantStore.kt`, `google-calendar-indicator.ts` and their callers/tests to inventory reusable code and legacy assumptions. The current code uses Google freeBusy plus a primary-calendar event listing and returns conflict titles to the current user; it tracks prior personal-write markers and an experimental invitation mapping. Do not assume those markers prove identity of a shared/attendee copy.
- Meaningful integration and UI tests cover own/proxy access, permission/scopes, transparent/declined entries, pagination, unknown and partial provider responses, disconnected/expired grants, account replacement, DST and variable event ends, simultaneous personal conflicts and a mapped Google invitation. No false free, false self-conflict or private-detail leakage.
- Real-provider proof is needed for the precise identity mapping and aggregate free/busy behavior under the intended scopes. If reliable self-exclusion cannot be established, use an honest unknown result; do not claim provider guarantees from earlier UI prototypes.
- Preserve the existing one-off export, approved cleanup of obsolete 5.11 code after replacement, and all prior worktree changes until their disposition is understood. Keep the feature gated through incomplete integration; do not activate experimental workers.
