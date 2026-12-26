# Story 5.11 — safe incremental integration and release

Date: 2026-11-12
Status: planning proposal derived from user instruction; no integration, feature activation or deployment is performed here.

## User requirement

Intermediate merges must not expose unfinished/replaced 5.11 journeys to ordinary users or regress existing behavior. It is acceptable to retain useful code behind a server-enforced feature gate or to expose the preview only to Patrice as a specifically authorized platform administrator. Merging is not deployment, and deployment is not proof of activation; each transition requires evidence. User authorization to merge, deploy or enable a beta is not implied by this planning document.

## Baseline and preserved capabilities

In the inspected worktree, `GoogleCalendarAvailability` uses Google freeBusy plus a primary-calendar event list, existing personal-write ownership markers and an experimental invitation association. The `GoogleCalendarIndicator` currently offers own-user conflict checking, possible titles/links and direct calendar additions. The local `HEAD` contains this work; local `v2` tree inspection found the independent `event-calendar-export.ts` but not the worktree's `google-calendar` feature files at those exact paths. This is a Git-tree comparison only, not deployed revision or runtime proof. Existing working one-off export must remain visible and functional for all authorized users.

The one-off Google export generates an `action=TEMPLATE` URL, leaving the user to create a separate event; ICS and Outlook export are similarly independent. It is not the shared troupe event or an automatically maintained personal invitation. Users who both import/export and follow/invite can see duplicates, and one-off copies do not automatically inherit subsequent HatCast updates. Explicit end support must update Google, ICS and Outlook generation consistently, with the four-hour fallback, while preserving existing entry points and saved user flow. Keep or adapt the worktree's new connected-add button only after deciding its target behavior; do not silently substitute the experimental personal-write flow for the established one-off export.

## Proposed safeguards for intermediate delivery

1. Establish the actual integration/deployed baseline and full worktree attribution before any merge. Preserve current uncommitted work and avoid bulk reset. Establish scope and applied migration state per environment without applying/removing migrations.
2. Introduce or verify a default-off beta gate for every unfinished 5.11 entry point, OAuth start/callback, availability API, calendar/grant operations and background hooks. Enforce on the server, not just by hiding Angular elements; define safe off behavior, no implicit Google mutation, and keep unrelated event export and HatCast availability working. Existing experimental workers and flags remain off. If existing deployed users or grants are discovered, first plan backward compatibility; do not silently revoke them.
3. Optionally configure a *specific verified user identity* for Patrice-only preview, rather than all troupe or platform administrators. Use a documented server-side eligibility check, explicit environment config and least privilege; client/UI state is not the security boundary. Do not assume an email check alone proves verified identity. Include disabled, noneligible, eligible, organizer-proxy and direct-API tests, plus OAuth start/callback and hooks. The target identity and activation require concrete verification before enabling.
4. Merge coherent slices only when their disabled/ordinary-user behavior is verified. User-visible capabilities can be individually exercised by the eligible preview user once authorized; avoid publishing or notifying unready flows. No access, invitation or provider work for other users until the complete feature and release conditions are explicitly satisfied.
5. Preview should verify conflict checks, self-conflict identity and privacy, calendar/ACL lifecycle, true revocation and opt-out, invitation lifecycle, date handling, export non-regression and provider failures. Use test accounts and disposable resources. If provider operations are uncertain, avoid false free, duplicate events, silent data leakage and claims of successful revocation.
6. After replacement passes and no old paths are needed, remove proven dead code/flags/workers/tests/docs as requested. Preserve shared OAuth, own-availability check and one-off export where appropriate; never rewrite applied migrations. Run regression tests for gated and non-gated states before final beta exposure.

## Outstanding design risks before implementation-ready stories

- Google `freeBusy` aggregate intervals do not themselves identify individual events. The current code combines aggregate free/busy with event listing and legacy markers; its `ownFound` branch can report free in situations requiring scrutiny. Prove precise self-copy mapping and aggregation behavior with real API tests, and return unknown if it cannot be established; do not assume all busy entries are visible in a paginated or scoped list.
- Define verified identity and scope requirements separately for conflict checking, reading the troupe calendar and invitations. The current user-facing worktree indicator can show conflict titles to the subject, so a blanket 'titles are never displayed' claim would be inaccurate. Do not leak details to other users or logs.
- The beta's lazy-only failed revocation can remain pending indefinitely without interaction. Surface that explicitly to an authorized administrator and resolve the security/release decision before activation; no automatic retry guarantee is implied.
- Determine whether currently deployed features exist by inspecting target-specific runtime/revision; branch/worktree presence alone is not deployment evidence.
