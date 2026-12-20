---
name: HatCast birthday gifts
type: architecture-spine
purpose: build-substrate
altitude: epic
paradigm: Layered modular monolith with asynchronous rendering
scope: Private group birthday experiences
status: draft
created: '2026-12-20'
updated: '2026-12-20'
binds: [FR1, FR2, FR3, FR4, FR5, FR6, FR7, FR8, FR9, FR10, FR11, FR12]
sources: [ARCH.md, association-groups/epics.md, "Birthday discovery conversation"]
companions: []
---

# Architecture Spine — HatCast birthday gifts

## Design Paradigm

Layered V2 module with ports for time, generation, media and storage. The existing member API owns state and authorization. Rendering runs outside the request path and outside the API memory budget. This is a proposed design for planning.

```mermaid
flowchart LR
  Member --> API[Membership and consent gate]
  API --> Birthday[Birthday application service]
  Birthday --> Agenda[Private date projection]
  Birthday --> Notes[Recipient inbox]
  Birthday --> Edition[Edition and frozen slots]
  Edition --> Base[Local fallback]
  Edition --> Jobs[Durable work queue]
  Jobs --> Worker[Isolated worker]
  Worker --> Ledger[Shared budget reservation]
  Ledger --> Adapter[Approved provider]
  Adapter --> Worker
  Worker --> Assets[Private media]
  Assets --> Select[Edition selection]
  Base --> Select
  API --> Select
```

## Inherited Invariants

The sibling [group architecture](../architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md) governs membership authority, mixed clients and season event behavior under its AD-14 to AD-16. Local AD numbers below apply only to birthdays. The agenda direction follows [23.18 and 23.20](../../association-groups/epics.md). Their delivery is independent.

## Invariants & Rules

### AD-1 — Group consent and dates [ADOPTED]

- **Binds:** FR1, FR2, FR11
- **Prevents:** cross-group discovery, inferred age and accidental casting or attendance flows.
- **Rule:** Only the member controls month and day and independent group choices for visibility and celebration, initially off. Require visibility for celebration. Resolve current membership server-side on each operation. Key annual editions by group, honoree and local year. Return only authorized civil dates within the requested range. Merge a distinct birthday item into the filtered timeline, keeping neutral marks. Never create a season event, import from 23.18, include in public feeds or alter event pagination. Keep notification preference separate.

### AD-2 — Independent channels

- **Binds:** FR3, FR4, FR5, FR8, FR11
- **Prevents:** private messages becoming script material, retry duplicates and spoilers.
- **Rule:** Greeting and signed notes use a recipient-only read model. An eligible peer submits a creative answer using edition, assigned question, origin (typed or suggestion), text and request key. Derive author from session. Enforce uniqueness per edition, author and request key, rejecting changed payload on replay. A new key permits another answer. Keep original answer, provenance and author mapping server-side. Hide preparation from the honoree. Omit response counts. Recheck push preference and membership before a deduplicated, generic invitation. No external messaging integration.

### AD-3 — One clock and one premiere

- **Binds:** FR5, FR6, FR7, FR9, FR11
- **Prevents:** partial editions, deadline races, early access and different gifts for concurrent viewers.
- **Rule:** [ASSUMPTION] Persist UTC deadlines calculated from the celebration date in Europe/Paris for La Malice. Serialize collection and freeze with an edition lock. Accept only before 19:30 by server clock under lock. At and after cutoff keep notes available. Freeze eligible slots once per revision. Build an inexpensive deterministic script locally, even for one idea. Zero usable ideas yields a HatCast-authored solo gift with no game or false credits. Until 20:00 deny every gift read including thumbnails and downloads. At or after 20:00 atomically pin the validated script ready before premiere, else the fallback, on first authorized read or scheduled execution. Recover missed freeze locally on read. No provider or media job on the critical path. A late render may complete the pinned script only. Never replace the story with a later candidate. Expose accessible text immediately and explicit media preparation or retry status when export lags.

### AD-4 — Preserve the original material

- **Binds:** FR4, FR6, FR8, FR9, FR11, FR12
- **Prevents:** invented attributions, private context leakage and divergence between video and rehearsal text.
- **Rule:** Persist the category draw, creative direction, question batch and local backup prompts once per edition. Use recent category history to avoid repeats when possible. A versioned script contains ordered scenes with narration, visual cues, caption timing and opaque references to verbatim approved answers. The server resolves slots. Reject invalid references, unsafe output, unbounded payloads and tool or network instructions. Fallback on rejection. Only disclosed, authorized creative text may leave HatCast. Treat user input as untrusted data. Filter sensitive content before provider dispatch and publication. Use fictional roles and local name substitution. Exclude portraits, profiles, notes, roster, Advent history and identity mappings. Provide a report and immediate authorized takedown path.

### AD-5 — One shared spend ceiling

- **Binds:** FR4, FR6, FR10
- **Prevents:** overspend across simultaneous birthdays, media stages and future AI uses.
- **Rule:** For 30 members the global annual AI envelope is EUR 120–150. Require an explicit annual cap within the agreed ceiling, birthday allocation and per-gift limit. Paid paths default off. Under one transaction reserve a conservative upper bound in integer micro-euros against all three limits. Include prior charges, outstanding reservations, taxes, conversion allowance and retries. Reject unknown pricing, unbounded jobs or insufficient funds. Key each attempt by edition, revision, stage and attempt number. Dispatch only a confirmed reservation. Settle once on known actual cost. Hold uncertainty against the ceiling and reconcile before retrying ambiguous calls. Bound retries. No paid operation on shuffle, download, game or replay.

### AD-6 — Private release and revocation

- **Binds:** FR7, FR8, FR9, FR11
- **Prevents:** public media, leaked answer keys and stale exports.
- **Rule:** Serve private assets through authorized reads with no shared or service-worker caching, including range requests. Check current group, edition consent, revision and premiere time on every read. One manifest links the pinned script to a downloadable captioned video, transcript and editable workshop sheet containing roles, premise, constraints and playable cues. Omit private notes and author keys from exports. Use separate reveal calls for correct attribution, honoring author choices and eligible decoys. Skip guessing if it would expose a participant by elimination. Revocation invalidates affected revisions, cancels work and blocks stale worker commits before asynchronous purge. Inform members that existing downloaded copies remain outside HatCast control.

### AD-7 — Operational boundaries

- **Binds:** all
- **Prevents:** production side effects during rehearsal, stranded work and API resource starvation.
- **Rule:** Commit work records with the edition. Claim via bounded leases and revision checks. Recover overdue tasks on periodic catch-up. Do not rely on an always-awake web process. Isolate rendering with CPU, memory, duration and concurrency caps. Default non-production to fake clock, synthetic content, stub providers and suppressed push. Independently disable collection, paid work, push and publication. Emit aggregate fallback, missed deadline, cost and job health metrics without content or identities. Additive persistence, disabled rollout and backward-compatible reads keep the agenda usable during rollback.

## Structural Seed

Existing paths under services/api/src/main/kotlin/com/hatcast/api include agenda/UserAgendaService.kt for paged events and notification/AdventReminderJob.kt for best-effort invitations. Neither owns birthday release. Add a birthday module and separate authenticated range projection. Use existing V2 persistence and migration conventions. No new vendor binding.

## Capability → Architecture Map

| Area | Owner | Decisions |
| --- | --- | --- |
| Choices, agenda, greeting | Member API | AD-1, AD-2 |
| Creative inputs and script | Edition service | AD-2, AD-3, AD-4 |
| Generation and rendering | Worker and shared ledger | AD-4, AD-5, AD-7 |
| Premiere, game and downloads | Release service | AD-3, AD-6 |

## Deferred

Before live enrollment, settle leap-day handling, retention periods, historical group access and withdrawal policy. Until resolved, deny ambiguous access. Before enabling spend, validate price ceilings, provider terms, privacy controls and a bounded execution environment. Rehearse Malice Matin with 0/1/3/many submissions, two concurrent editions, duplicate dispatch, no worker, a revoked author, unavailable storage and requests immediately before and at both deadlines. Verify both exported files on mobile and check that unauthorized range reads fail.
