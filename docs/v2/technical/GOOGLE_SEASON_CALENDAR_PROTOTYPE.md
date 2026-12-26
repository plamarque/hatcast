# Private season calendar prototype

**Preparation only: no provider experiment has been performed.** Product direction: [approved proposal](../../../_bmad-output/planning-artifacts/sprint-change-proposal-2026-11-11-story-5-11.md), section 6. This standalone procedure does not use the experimental 5.11 workers. It contains no executable mutation: review needs no credentials or network. Every scenario starts **UNVERIFIED**; local simulations are not provider evidence.

## Authorization and preparation

Before any real action, obtain separate, explicit authorization naming the exact isolated organizer, participant accounts and recipients, test secondary calendars to create or their exact IDs, external clients, operations, potential notifications, period, fictitious data and authorized cleanup. Each recipient must consent. Story approval and the proposed production organizer are not authorization for this experiment. No live troupe resource or production data without additional target-specific approval. Stop if any identity, scope or action is outside the authorization. Do not activate experimental flags or workers, migrate, deploy, or modify the existing one-off export.

Keep a private, access-controlled inventory outside the repository. Never record tokens, secrets, authorization headers, private calendar content or unredacted screenshots. Use fictitious names, titles and descriptions. Redact addresses and IDs in shareable evidence, keeping only the private mapping needed for cleanup. Exclude unrelated personal events from screenshots. Set observation intervals in advance: immediately, 1, 5 and 30 minutes, and next day. Record unavailable clients and scenarios as untested.

### Inventory to complete privately before execution

| Item | Required details |
|---|---|
| Authorization | Approver, date, exact scope and expiry; consent from each recipient |
| Organizer O | Isolated Google account, personal/Workspace type and domain restrictions; OAuth client and scopes actually granted |
| Readers R1/R2 | Distinct exact Google accounts, account type, invitation settings, web/mobile clients and active account; R2 is an isolation control |
| Guests G/X | Exact consenting Google and non-Google addresses, client/version, known/unknown sender settings; X without a Google account if available |
| C1/C2 | Two secondary calendars **created for this test**, owner, exact IDs, timezone; never use `primary` as a mutation target |
| E1/E2 | Exact IDs created during the test, unique fictitious operation markers, iCalUID where available, times/timezone; created ACL and list-entry ledger |
| Baseline | Initial settings and contacts changed, account/list state, private inventory location and cleanup owner |

Invitation consent does not grant access to a participant's personal calendar. Participants change their own settings, contacts, list and responses unless explicitly authorized otherwise; restore each initial value. An unauthorized or unavailable variant remains untested.

## API methods and documented boundaries

The URLs below are references, not executable commands. Scope prefix: `https://www.googleapis.com/auth/`. Select the least-privileged scope accepted for each method and account, and verify actual permissions. Existing HatCast personal OAuth scopes do not establish CalendarList insertion permission. Avoid broad `calendar` when a narrower alternative suffices; scopes do not replace ACLs or consent. Google states that the authenticated user owns a newly created calendar and advises against using a service account as its owner ([Calendars.insert](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/insert)).

| Operation | Method and documented targeted scope alternatives |
|---|---|
| Create/delete secondary calendar | `calendars.insert` POST `/calendars`, `calendars.delete` DELETE `/calendars/{calendarId}`: `calendar.calendars` or `calendar.app.created`; delete only verified C1/C2. [insert](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/insert), [delete](https://developers.google.com/workspace/calendar/api/v3/reference/calendars/delete) |
| Grant/revoke and inspect access | `acl.insert` POST `/calendars/{calendarId}/acl` with `role=reader`, `scope.type=user`, `scope.value=<recipient>`; `acl.list/get`, `acl.delete` DELETE `/calendars/{calendarId}/acl/{ruleId}`: `calendar.acls`; record `sendNotifications` (default true). [insert](https://developers.google.com/workspace/calendar/api/v3/reference/acl/insert), [delete](https://developers.google.com/workspace/calendar/api/v3/reference/acl/delete) |
| Add/remove and inspect R's list | `calendarList.insert` POST `/users/me/calendarList` with body `{ "id": "<calendarId>" }`; `calendarList.get/list`, `calendarList.delete` DELETE `/users/me/calendarList/{calendarId}`: `calendar.calendarlist` for writes, with R's consent. `/users/me` is the authenticated user, not automatically O. [insert](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/insert), [delete](https://developers.google.com/workspace/calendar/api/v3/reference/calendarList/delete) |
| Fictitious event | `events.insert` POST `/calendars/{calendarId}/events`; `events.get/list`, `events.update` PUT and `events.delete` DELETE `/calendars/{calendarId}/events/{eventId}`: `calendar.events` or `calendar.events.owned` for owned calendars, subject to method and context. [insert](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert), [update](https://developers.google.com/workspace/calendar/api/v3/reference/events/update), [delete](https://developers.google.com/workspace/calendar/api/v3/reference/events/delete). PUT replaces the full resource: GET the full event, preserve fields, use its ETag in `If-Match`, stop on conflict. |

Check each read method and accepted scopes in the [API reference](https://developers.google.com/workspace/calendar/api/v3/reference) and [scope list](https://developers.google.com/workspace/calendar/api/auth); use accepted `*.readonly` scopes for read-only actors where possible. Do not request personal-calendar write access to simulate RSVP: each guest responds personally.

**Documentation is not an observation.** Google says sharing no longer automatically inserts the calendar in the user's list and that reader visibility depends on event visibility, with private event details hidden ([sharing](https://developers.google.com/workspace/calendar/api/concepts/sharing)). Guest settings affect appearance, and responses propagate to the organizer ([invitations](https://developers.google.com/workspace/calendar/api/concepts/inviting-attendees-to-events)). This does not prove application or cross-client behavior. Google warns that `sendUpdates=none` on creation can cause external synchronization failures or event loss ([insert](https://developers.google.com/workspace/calendar/api/v3/reference/events/insert)); [update](https://developers.google.com/workspace/calendar/api/v3/reference/events/update) lists modes without proving cross-client reliability. Do not promise silence or reliable propagation.

## Procedure, only after authorization

1. Verify inventory, consent, active account at each switch and scope. O creates C1/C2; record their IDs and proof of creation. Confirm they are secondary, isolated and non-public. On C1 create a fictitious published E1 without guests and a separate fictitious private event; C2 is the isolation control. Record method, pseudonymized target, parameters, time, status and ETag without credentials.
2. Grant R1 `reader` on C1 only. Before any list insertion, separately observe access, sharing notification and list membership as R1. Test reading, inability to edit and private-detail masking. R2 and C2 are negative controls. Attempt an authorized non-Google ACL for X and record failure if any; never widen access publicly. Separately observe share email/link, user-driven add, then, only with explicit consent, `calendarList.insert` authenticated as R1. Verify account and list after each. Compare web/mobile and account switching; record errors and delays.
3. Represent fictional validation by adding G and X to E1 using an authorized notification mode. Observe sender, delivery, known/unknown sender settings, appearance before/after response, acceptance, decline, tentative and no response, organizer copy and clients. Restore modified settings. Use fictitious markers for draft and validated composition: draft must appear neither in description nor attendees. Inspect description, guest list and responses visible to R1, R2, G and X before and after validation. Repeat with `guestsCanSeeOtherGuests` true and false; the setting alone does not prove privacy. Any leak blocks the design.
4. Compare shared season event, invited personal copy and a fictitious one-off export created by a participant on their own calendar, preserving existing HatCast export. Record visual duplication and actual IDs, including accepted/declined/tentative/unanswered states; touch no unrelated event. Model two roles for one person and partial withdrawal: one RSVP cannot establish consent for each role.
5. On a separate fresh fictitious event with no guests, revoke the created ACL before any invitation; re-grant it before continuing. Then test revocation after invitation on E1 and during a controlled in-flight request. Independently observe ACL, list, web/mobile access, cache, invited copy and RSVP at each interval. Re-opt-in and test identity change only using authorized accounts. Revocation does not prove invitation retraction. Test fictional member removal and permission errors; do not assume the still-undecided invitation policy.
6. On identified fictitious events, change location, description/validated composition, start and end separately; repeat each category with `sendUpdates=all`, `externalOnly`, then `none` **only if its external-loss risk is accepted for these test recipients**. Record initial/final state, mode, operation, warnings, email and each client at each interval. Include timezone/DST and explicitly fictitious estimated/unknown duration; do not invent duration semantics. Observing no notification does not establish a general guarantee.
7. On isolated resources, have two operators read the same ETag; accept one update and attempt the other with stale `If-Match`. Record conflict and re-read before deciding. Locally simulate timeout, late success, duplicate create, partial ACL failure, uncertain delete/insert and stale response after removal/reselection; label simulations. Real fault injection requires explicit authorization. Inserts do not support conditional modification by ETag ([resource versions](https://developers.google.com/workspace/calendar/api/guides/version-resources)).

## Safe recovery and cleanup

After a timeout or ambiguous response, stop related writes. Record account, operation, target, marker, time and unknown state; use bounded `get`/`list` checks on exact IDs and calendar, compare the creation ledger and search for fictitious candidates. A single read does not prove absence. Never blindly repeat a create, delete or invitation. If outcome or identity remains uncertain, mark **UNRESOLVED**, seek authorized investigation and delete no unproven candidate or calendar. After an ETag conflict, re-read and compare; never silently overwrite concurrent changes. Late or tentative RSVP is external evidence, never role confirmation.

Compare the initial inventory with the ledger of actually created resources. Under the appropriate account, have participants remove test-created copies/export and list entries if authorized; revoke only identified ACL rules created by this test; delete identified test events, then only C1/C2 secondary calendars whose creation and identity are proven. Check deletion notification settings and use the authorized mode. **Never call `calendars.clear`, delete a primary calendar or delete a pre-existing object.** Restore settings and contacts and revoke test OAuth grants. Independently verify ACLs, lists, copies, calendars and settings; record time, account, result and uncertainty. For ambiguous deletion apply safe recovery and leave cleanup open.

## Evidence matrix and record

Every row starts **UNVERIFIED**. Copy the record below for every variant and keep redacted evidence in the private inventory. Distinguish failure, no access and untestable cases from negative results.

| ID | Scenario / minimum observation | Boundary / cleanup |
|---|---|---|
| P1 | Reader ACL, read/write, private event, second account and season, denial; non-Google ACL | No public ACL; revoke created rule |
| P2 | ACL alone, email/link, manual add, OAuth insertion, active account, list and delay | Reader consent; remove created list entry |
| P3 | No guests then Google/non-Google, sender, delivery, known/unknown settings and clients | Consenting recipients only; remove identified E1 |
| P4 | Yes/no/tentative/unanswered, propagation and reader/guest visibility; two roles and partial removal | No automatic HatCast decision |
| P5 | Draft/validated description markers and guests visible to each actor; `guestsCanSeeOtherGuests` true/false | No real data; leak blocks release |
| P6 | Shared/personal/export views, IDs and duplicates for each RSVP | Preserve unrelated events and existing export |
| P7 | Opt-out before/after invite/in flight, cache, list, copy and RSVP; re-opt-in, identity and member removal | ACL revocation is not invitation retraction |
| P8 | Location, description, start/end × all/externalOnly/none; notifications and propagation per client/time; DST and duration | `none` only with accepted risk; warnings block reliability claims |
| P9 | ETag conflict, timeout, late success, duplicate, partial ACL, removal/reselection and late response | Unknown outcomes unresolved; no blind retry |
| P10 | Cleanup of every resource, list entry, setting and grant | Only proven test-created objects; record uncertainty |

Record: `ID/variant: … | status: UNVERIFIED / OBSERVED / FAILED / UNRESOLVED / NOT APPLICABLE (reason) | documentation, simulation or real test: … | date/timezone: … | pseudonymous actors and verified accounts: … | client/version/settings: … | method/pseudonymous target/mode/ETag: … | precondition and action: … | redacted HTTP result and warnings: … | observations at each interval and notifications: … | redacted screenshot reference: … | discrepancy/uncertainty: … | cleanup and evidence: …`.

## Decision gates

Product and security review must establish draft and guest privacy for each audience, isolation, effective revocation, visibility and propagation on intended clients, then approve identity, consent, non-Google, opt-out and role-level response authority. A leak, missing result, loss or uncertain propagation blocks the corresponding claim; limited observation establishes neither universal behavior nor absence of email. No automatic reverse RSVP without approved identity/role semantics and concurrency evidence; no general `none` strategy without an acceptable response to Google's warning. Evaluate scopes, quota/cost, operations and fallback before an architecture decision. If a gate fails, consider only independently safe pieces. This experiment does not authorize deployment or access to a live resource.
