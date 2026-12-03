---
title: 'Publish La Malice shows from HatCast'
type: 'feature'
created: '2026-12-03'
status: 'in-progress'
route: 'dispatch'
review_loop_iteration: 0
feature_branch: feat/3-26-diffuser-les-spectacles-de-la-malice-depuis-hatcast
baseline_commit: ce5c7da0495495dea80f254e4fa577dc7a7f3122
context: ['{project-root}/docs/v2/technical/FRONTEND_UI.md']
---

<frozen-after-approval reason="human-owned intent">

## Intent

**Problem.** La Malice maintains its public show schedule separately from HatCast. The existing Publish action opens internal availability and historical records may already be open.

**Approach.** Let authorized organizers of listed, non-demo troupes explicitly opt in to website publication through the existing Publish flow, including confirmation for already-open shows. Serve a bounded read-only public agenda for each listed, non-demo troupe, with La Malice as the first consumer. Website integration and refresh scheduling belong to the site. Its agreed refresh target is 15 minutes. Émilie's editorial approval is required before go-live.

## Boundaries & Constraints

**Always.** Use an anonymous GET at `/v1/public/troupes/{slug}/agenda`. Default to no public listing for new and existing shows. Resolve the unique slug against listed, non-demo troupes and use the troupe ID internally across seasons. Reject a cursor issued for a different troupe. Unknown, unlisted and demo troupes return HTTP 404. Use the existing publish rights. Confirm the public title, description, venue and start time. Reuse the internal time only after explicit confirmation. Composition and ticketing are independent.

**Never.** Expose draft, archived, internal or other-troupe events, or include members, compositions, contacts or internal notes in the response.

## I/O & Edge-Case Matrix

| Scenario | Expected behavior |
|---|---|
| Eligible show | Return id (event UUID), title, description, location, startsAt and endsAt (ISO 8601 with offset), timeZone (Europe/Paris), and thumbnailUrl (public HTTPS URL). Order upcoming shows by public start, then UUID. |
| Public end | Accept a confirmed end strictly after the start. If absent, add four elapsed hours to the public start, in line with story 6.19. Format the resulting instant in Europe/Paris with its own offset. |
| Thumbnail | Resolve the show override, then the troupe category default, then the show format default, then a generic default. Serve the resolved image only while the show is eligible for the public feed. Removing an override restores the automatic choice. |
| Missing details | Keep internal publishing available. Exclude the show and explain the incomplete public details in HatCast. |
| Correction or rescheduling | Refresh the public listing with the same UUID. An internal time edit leaves the confirmed public time intact. |
| Withdrawal, cancellation, draft or archival | Remove the listing. Withdrawal can keep internal availability open. Require fresh confirmation before listing again. |
| Public start has passed | Exclude the event using the server clock. |
| Successful empty window | Return HTTP 200 with {"events":[]}. |
| Read failure | Return an HTTP error status. Reserve empty lists for successful reads. |

## Pagination contract

Use optional `from` and `to` as Europe/Paris dates (inclusive start, exclusive end), defaulting to today and 90 days after the effective start. Accept windows of 1–180 days. Use `limit` with default 25 and range 1–100. Always exclude past starts. Sort by public start then UUID.

Return `nextCursor` only if more results remain. The opaque, stateless cursor carries the resolved date window, page size and last returned start and UUID. Subsequent requests send only `cursor`. Reapply the same visibility, bounds and upcoming filters. Invalid parameters, invalid cursors and cursor requests combined with `from`, `to` or `limit` return HTTP 400.

</frozen-after-approval>

## Code Map

- `services/api/src/main/kotlin/com/hatcast/api/event/EventService.kt` and `EventEntity.kt` in the same directory own the existing publication state. Migration V45 backfilled internal availability for events with existing responses.
- `services/api/src/main/kotlin/com/hatcast/api/organizer/OrganizerAccessService.kt` defines publication and editing permissions. A season organizer can publish without having event-edit access.
- `apps/web/src/app/pages/event-detail/event-infos-tab.ts` and `apps/web/src/app/pages/season-home/event-form-dialog.ts` lead to the existing publication action. Browser-local input currently produces the internal instant.
- `services/api/src/main/kotlin/com/hatcast/api/troupe/PublicTroupeController.kt` provides the pattern for a dedicated read projection.

## Tasks & Acceptance

- [ ] `services/api/src/main/resources/db/migration/` and `services/api/src/main/kotlin/com/hatcast/api/event/` — persist public intent and confirmed fields, wire publication and withdrawal into the existing permission checks, and expose a narrow, troupe-scoped read projection.
- [ ] `apps/web/src/app/pages/event-detail/` and `apps/web/src/app/pages/season-home/` — reuse Material publication and confirmation controls with accessible French labels and mobile targets.
- [ ] `services/api/src/test/kotlin/com/hatcast/api/event/` — cover the matrix with two fictitious troupes, a fixed clock, both Paris offsets, and bounded, empty and failed reads.

- Given an authorized organizer publishes a complete show with public listing selected, when the feed is read for the matching window, then the response includes the show independently of ticketing or composition.
- Given an organizer changes internal availability or withdraws a listing, when the feed is read, then the response reflects the resulting public state.

## Implementation Notes

- Passed 31 focused Gradle tests and 86 Angular tests. Verified public publication and withdrawal on the offline stack at 390 × 844 with a browser in America/New_York. The public response used the Paris offset and the original UUID. Internal availability remained open after withdrawal. All data used for validation was fictitious.

- End-time mobile smoke confirmed a manually entered Paris end from a browser in America/New_York, an equal-end validation error, and the four-hour fallback after clearing the optional value.
- Thumbnail mobile smoke confirmed the category default, a show override, anonymous fetching from the returned HTTPS URL, fallback after removing each override, and HTTP 404 from the former image URL after withdrawal. The Apérock test used a fictitious image.

- Generic route verification passed 47 focused Gradle and 90 Angular tests. Tests cover two public troupes, cross-troupe cursors and thumbnail IDs, explicit show publication, and 404 for unknown, unlisted and demo troupes. The 390 px offline smoke published and withdrew an Improbots fixture with no agenda-specific environment setting and fetched its exact anonymous thumbnail URL.

## Spec Change Log

- Generalize the pre-release route to any listed, non-demo troupe, resolved by slug. Remove per-environment troupe configuration. Retain the explicit show-level publication decision.

- Consumer requests an end time. Use the existing four-hour calendar-export fallback and allow organizers to enter a public end explicitly. Organizers can attach a show thumbnail. Troupe administrators can assign reusable category artwork, including Apérock. Reuse existing image storage and use packaged default thumbnails when there is no configured artwork.

## Review Triage Log

## Verification

Run the focused Gradle API tests, Angular publication tests and the read contract tests. Check the HatCast Material 3 checklist on mobile.
