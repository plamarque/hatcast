# HatCast · Season agenda expansion

17 December 2026 · Correct Course · Batch review · **Work plan approved by Patrice**

[Executive brief](research/agenda-troupe-2026-12-17/synthese.md) · [Technical assessment](research/agenda-troupe-2026-12-17/analyse.md) · [Epic 23](association-groups/epics.md) · [Architecture](architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md) · [Sprint tracker](../implementation-artifacts/sprint-status.yaml)

**Approved direction** — Extend Epic 23 with an early agenda milestone and reuse its planned role catalogue for manual compositions. Keep the existing event screens and notification rules. The first milestone needs neither custom roles nor the monthly calendar.

**Planning handoff** — Start with an amendment to the [association specification](../specs/spec-association-groups/SPEC.md) and its companions. Reactivate CAP-10 / Q-4 and retain the CAP-8 / Q-5 deferral. Cover the full A1–A3 journey, including informational events with no answer expected. Reconcile the [architecture deferral](architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md#différé-et-réconciliation) before refining stories. Prioritize the season agenda, then manual compositions, then broader association customization. The defaults under review below remain recommendations.

## 1. Trigger and outcome

Members requested a common agenda at the general meeting. The board maintains a separate spreadsheet. A member should find an announcement, an open gathering, training, a workshop and a show in the same season timeline. The board will re-enter relevant dates manually and use HatCast going forward. No recurring sync, automatic registration, waiting list or new notification category is requested.

## 2. Impact and evidence

The [original brief](../specs/spec-association-groups/SPEC.md) was prompted by Pottoks amateur hockey. [Q-4 and Q-5](../specs/spec-association-groups/open-decisions.md) explicitly deferred simple participation and linked series. The general meeting and open gatherings now supply evidence for **CAP-10 / Q-4**. Reactivate it for A3 using Dispo / Pas dispo / unanswered as an estimate, with no selection, commitment, attendance record or show statistics. Amend the non-goals and Epic 23 coverage map accordingly after review. Keep CAP-8 / Q-5 deferred. A single event spanning two dates is independent of recurrence.

The local baseline is 30ae4bd9. Local v2 at a02f71e8 adds Advent documentation. Epic 23 has an approved breakdown with eleven backlog entries, including preparation stories. None can be assumed implemented. The new evidence corrects two recommendations in the technical assessment.

- Stories 23.3a and 23.3 reserve role identity for the troupe catalogue. Keep role offerings and capacities on each event. “Morning” is a role label, never a new participant entity. Do not introduce local-only role keys or activate them during 23.3a.
- Story 23.6 AC7 and adopted AD-8 include every offered role in a draw-enabled event. Preserve this for shows. Non-shows always disable drawing. Manual-only custom roles within a draw-enabled show would require a separate change to AD-8.

Existing surfaces affected include season events and public listing (Epic 3), availability, invitations, composition (Epic 6), notifications, audit (Epic 9), statistics (Epic 16), home and agenda (Epic 17), and draw equity (Epic 19). Keep completed stories closed. No unrelated epic is displaced.

## 3. Recommended sequence

Moderate backlog adjustment with high regression risk around equity. Extending the existing epic preserves the current MVP and the agreed association architecture. Rolling back show features would remove the building blocks. Replanning the whole product would delay the first useful release. No dates or sprint commitments are inferred.

The following are proposed story outlines, not tracker IDs. Each row describes a demonstrable result and minimum acceptance evidence.

| Key | User outcome | Depends on | Acceptance evidence |
|---|---|---|---|
| A1 | A season organizer or admin saves a dated draft in the existing form | Resolve edit scope | Title and start date suffice. End defaults to the same date. Unknown times remain unknown. Cross-season mutation denied. Existing formats, slugs and public records survive migration. |
| A2 | A member sees an informational event in the existing timeline | A1 and show isolation below | Draft hidden under current rules. Published item has no response task, write path or availability reminder. A weekend remains visible on day two. Public listing still needs separate confirmation. |
| A3 | The board estimates turnout for open events | A2 | Reuse survey behavior without forcing the survey format. Available, unavailable and unanswered remain distinct. Count each person once. No assignment, confirmation or incomplete-team alert. Verify home, agenda, detail and proxy parity. |
| B1 | Organizers offer named roles from the troupe catalogue | 23.3a → 23.3 and relevant 23.5 defaults | Reuse catalogue management and event overrides. Rename preserves wishes and assignments. Reject foreign keys. No silent reset when changing defaults. |
| B2 | Organizers select participants up to an optional maximum | A3, B1 and shared 23.6 manual path | 20 wishes for 12 places, validation at 9, concurrent thirteenth assignment refused. Uncapped roles work from the first wish. No probability in candidate picker, snapshots or responses. |
| B3 | Selected participants confirm, decline or are replaced | B2 | Reuse normal confirmation and visibility rules. Revalidation preserves confirmations. No duplicate requests or vacancy reminders for unused capacity. Verify audit, role labels and existing notification preferences. |

**Release condition for A2** — Implement the non-show restriction from 23.6 AC2–4 as a shared rule before exposing non-shows. Reject draw and simulation through the API. Compare an unchanged show season before and after inserting a workshop and training. Probabilities, predecessors, replay warnings and show statistics must match. Repeat with a validated manual composition in B2. This does not require the full priority editor.

**Milestones** — A1–A3 deliver the initial agenda. Catalogue preparation can proceed independently under its existing prerequisites. B1–B3 deliver limited workshops. Monthly navigation and creation from a calendar day remain deferred. No dependency on optional confirmation (23.8), group vocabulary customization, or a full navigation redesign.

## 4. Proposed edits after approval

| Artifact and section | Current | Proposed change and purpose |
|---|---|---|
| [PRD](prd.md) FR12–14, Availability | Admin-managed shows with time and venue, troupe access and configured roles | Allow season organizers to create events. Require only title and date internally. Add end date, optional times, optional collection and optional capacity. Retain stricter public metadata. |
| [Association contract](../specs/spec-association-groups/configuration-contract.md), CAP-3/4/5/7 | Troupe defaults and event-specific effective rules | Event nature bounds draw eligibility. Templates supply initial role needs. Confirmation stays required for this use case. |
| Epic 23.1, 23.5 AC3–5 | Generic vocabulary and editable defaults | Reuse generic event wording on affected screens. Separate nature from format and equity category. Offer four initial natures without requiring a type editor for A. |
| 23.3a AC4, 23.3 | Staged catalogue activation | Preserve activation boundary. Add coverage for renamed roles and event-specific capacity. B1 consumes this work once. |
| 23.6 AC2–4, AC7 | Draw setting inherited at creation, all offered roles eligible when enabled | Force effective draw off outside shows. Share the guard with A2. Preserve AC7 on eligible shows. |
| AD-7, AD-8, AD-13 | Role reporting, draw and effective rules | Isolate show equity and show statistics from general role reporting. Preserve existing show rules. Document capacity versus required staffing and safe changes after assignment. |
| SPEC, DOMAIN, ARCH and OpenAPI | Publication coupled to availability, fixed role keys, start-based queries | Specify observable behavior separately from scheduling. Document compatibility defaults, end-aware lists/counts, audit and server checks. Update the event flow diagram with optional collection and show-only draw. |
| UX journey, draft publication and Dispos | Shared cards, Infos, Dispos, Équipe | Existing editor → timeline → Infos → optional Dispos → optional Équipe → confirmation. Check Material 3, keyboard, mobile, long labels and no false tasks. Keep the public screen. |
| PLAN and sprint tracker | Eleven Epic 23 entries in backlog | Reconcile proposed keys with existing stories before assigning IDs. Record order in PLAN and sync only approved changes through the project controller. Preserve all unrelated statuses. |

Use additive migrations with backup, rehearsal and rollback documentation. Inventory historical surveys and midnight values. Verify older PWA updates preserve new fields. Check public feed, thumbnails, removal and downstream website labeling. Review actual reminder volume before manual re-entry. No new infrastructure or delivery pipeline is expected.

## 5. Handoff and review

**Proposed defaults for review** — Keep current show access semantics, including existing direct-link rights. Do not broaden personal agenda scope. Let season organizers edit event details they can create, retaining current archive permissions pending a separate decision. Start with optional simple responses for training and association events, offer Participant for workshops once available, and keep show presets. Treat the nature filter as optional if the timeline becomes crowded.

The strict exclusion of all out-of-season direct readers would change FR13 and existing troupe access. Resolve this distinction before A2. No change to public opt-in or invitation rights is implied.

After approval, PO and architect reconcile the above contracts and dependencies. UX reviews only affected screens. Use Create Epics and Stories to refine the approved delta with the repository template and Material 3 criteria, then Sprint Planning to verify readiness and tracking in the current v2 checkout. Development and QA own the evidence in each row. Begin with A1 only after readiness. No production operation is part of this proposal.

Checklist record — [N/A] 1.1 stakeholder request, [x] 1.2–1.3, 2.1–2.5, 3.1–3.4, 4.1–4.4, 5.1–5.5, 6.1–6.3 and 6.5 planning handoff. [!] 6.4 tracker reconciliation follows story refinement. No new tracker IDs assigned.
