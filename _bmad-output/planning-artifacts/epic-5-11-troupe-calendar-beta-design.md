---
stepsCompleted: [1, 2]
status: user-approved-epic-structure
inputDocuments:
  - _bmad-output/planning-artifacts/requirements-5-11-troupe-calendar-beta.md
  - _bmad-output/planning-artifacts/epics.md
  - _bmad-output/planning-artifacts/story-5-11-troupe-calendar-beta-handoff.md
---

# Troupe calendar beta — proposed epic organization

This scoped artifact preserves the existing HatCast `epics.md` and tracker. It does not create a new project-wide epic, assign story numbers, or change statuses. The existing 5.11 is `in-progress` and refers to an earlier personal-calendar model; its replacement and the preserved worktree must be reconciled before assigning story identities. The user confirmed the scoped requirements extraction on 2026-11-12.

## Proposed organization

### Existing Epic 5 — availability and Google calendar participation

**Member outcome:** A consenting member follows their troupe's private calendar across seasons, receives personal invitations only when selected and opted in, and keeps HatCast as the source of participation decisions. Externals can receive only their own opted-in event invitations. Access removal, failure recovery and privacy are part of the usable result.

**Coverage:** GCal-FR1–FR4 and FR7–FR11; existing FR6–FR7, FR13, FR22–FR23, FR25–FR28, FR29–FR31, FR43–FR45 and FR48/FR53 as applicable; GCal-UX1–UX3 and UX5. Preserve conflict assistance and one-off export.

**Notes:** This is a scoped expansion/replacement of the current 5.11 model, not a fresh independent epic or proof it is already implemented. Troupe/event lifecycle, composition and identity behavior cross existing Epic 3/6/account boundaries. Work must deliver each beta capability with its privacy and recovery behavior, rather than shipping technical layers alone.

### Existing Epic 3 — event information and event lifecycle

**Organizer outcome:** An organizer can optionally specify an event end, while old events remain usable and published event information remains consistent. Archiving, unarchiving and event draft/publication semantics remain clear.

**Coverage:** GCal-FR4–FR5 and the event-data component of FR6; existing FR11–FR13 and FR34–FR35; GCal-UX4–UX5. Google and one-off export use the explicit end or four-hour fallback.

**Dependency:** Existing Epic 3 capabilities already exist; optional end is an incremental change that the Google calendar must support. Story identity and whether it belongs in Epic 3 or is tracked inside the 5.11 change are to be reconciled, not assumed.

### Existing Epic 6 — composition and confirmation lifecycle

**Participant outcome:** A participant receives a new HatCast confirmation request after a real start change; other edits, including end-only changes, do not reset confirmation. Draft assignments remain protected; validation and revalidation determine Google invitation state.

**Coverage:** GCal-FR6–FR9; existing FR22–FR28 and FR34–FR35. Confirmed role changes must remain auditable. Pending, declined, waived, proxy and draft edge cases require final specification and tests.

**Dependency:** Builds on existing composition behavior; must not require the Google provider to be available for HatCast participation. Story attribution remains to be reconciled.

### Existing account/notification contracts — cross-cutting, not new epics

**Member/organizer outcome:** Explicit Google consent, understandable identity and privacy choices, notifications through existing preferences and actionable synchronization failures without a required background retry queue.

**Coverage:** GCal-FR3, FR7, FR9–FR11; existing FR29–FR31 and FR34–FR35; GCal-UX1–UX3/UX5. Existing account UX and notification epics remain authoritative in their respective domains; no new user-facing capability outside the approved scope is proposed.

## Feature requirements coverage map

| Requirement | Existing epic / cross-cutting allocation |
|---|---|
| GCal-FR1 | Epic 5; account/identity contract |
| GCal-FR2 | Epic 5; Epic 3 event visibility |
| GCal-FR3 | Epic 5; membership/account lifecycle |
| GCal-FR4 | Epic 5; Epic 3 event lifecycle |
| GCal-FR5 | Epic 3; Epic 5 Google/export integration |
| GCal-FR6 | Epic 6 confirmation lifecycle; Epic 3 event edit; Epic 5 sync |
| GCal-FR7 | Epic 5; Epic 6 validation; account consent |
| GCal-FR8 | Epic 5; Epic 6 validated composition |
| GCal-FR9 | Epic 5; Epic 6 selection; account consent |
| GCal-FR10 | Epic 5; Epic 6 authority and privacy |
| GCal-FR11 | Epic 5; account/notification contracts, cross-cutting recovery |
| GCal-FR12 | Cross-cutting completion criterion for the replacement, not a separate user-value epic |

Relevant non-functional and UX requirements apply across the affected work: privacy and least privilege, integrity under failure, bounded operations, accessibility, M3, and critical automated tests. A failed reader ACL revocation can remain pending with lazy-only recovery; that limitation must be made visible and addressed or explicitly accepted before beta release.

## Open issues before implementation-ready stories

- Decide or specify exact date-change effects on declined, pending, waived and proxy-managed roles, including an unlocked composition, without silently changing current rules.
- Design bounded retry entry points and durable failure evidence; no background job is assumed. A provider failure cannot be called a completed revocation.
- Confirm migration application state before choosing legacy cleanup; preserve the current dirty worktree and do not enable experimental workers.
- Run an integration test to establish the current date-change behavior and distinguish the local worktree from deployed runtime.

## Draft story coverage review — 2026-11-12

Four feature-scoped drafts have been reviewed by Patrice for scope; identifiers and tracker placement remain unassigned and do not alter the existing 5.11 status:

| Draft | Epic | Main local requirements |
|---|---|---|
| `story-5-11-beta-01-follow-troupe-calendar-draft.md` | 5 | GCal-FR1–FR4, FR11; UX1/UX3/UX5 |
| `story-5-11-beta-02-validated-invitations-draft.md` | 5 | GCal-FR7–FR11; UX1–UX3/UX5 |
| `story-5-11-beta-03-optional-event-end-draft.md` | 3 | GCal-FR5 and end-only parts of FR6; UX4/UX5 |
| `story-5-11-beta-04-reconfirm-start-change-draft.md` | 6 | start-change parts of GCal-FR6 and Google independence in FR10–FR11 |

GCal-FR12 is an explicit cross-story completion condition: remove old 5.11 model and stale configuration/tests/docs only after the replacement and non-regression evidence, and preserve applied migrations. It is not an independently releasable user-value story. Privacy, consent, unauthorized access, errors, M3/accessibility and beta recovery are embedded in affected stories rather than deferred.

**Not yet implementation ready:** Patrice approved the start-change rule for an unlocked composition: invalidate relevant confirmations without disclosing the draft and defer requests until revalidation, targeting only still-selected people needing confirmation. Its role/notification edge cases still require concrete implementation criteria and tests. Precise placement and operation of scoped retry, handling of persistent failed revocation, and the potentially broad size/deployability of draft 01 require UX/technical refinement. Confirm the actual applied-migration inventory, baseline integration evidence and dirty worktree attribution before assigning numbers or removing anything. Product scope review is not proof that these open items are resolved, and none of these drafts supersedes normative specifications by itself.

## Correction to the draft story coverage — 2026-11-12

Patrice identified that conflict checking was not represented as a first-class story, that one-off export impacts were insufficiently explicit, and that partially implemented work must not become visible to ordinary users between merges. The prior four-story scope review does not establish completeness. Add a dedicated Epic 5 draft for personal Google availability/conflict assistance (`story-5-11-beta-05-google-conflicts-draft.md`) covering GCal-FR13 and the original Story 5.11 intent. Add explicit Google/ICS/Outlook one-off export non-regression and duplicate/update semantics to relevant story criteria (GCal-UX6). Apply server-enforced default-off or specifically authorized Patrice-only preview gates and baseline regression to every integration slice (GCal-FR14), not merely UI hiding. See `story-5-11-safe-incremental-delivery.md`. Story identifiers, exact order, actual baseline, provider identity proof and deployment behavior still require reconciliation; do not mark these corrected items approved or implemented.
