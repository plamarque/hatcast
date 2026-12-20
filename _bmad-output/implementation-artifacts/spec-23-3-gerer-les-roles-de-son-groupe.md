---
title: 'Story 23.3 — Manage group roles'
type: 'feature'
created: '2026-12-19'
status: 'done'
route: 'dispatch'
review_loop_iteration: 0
feature_branch: 'codex/23-3-gerer-roles'
baseline_commit: '5c4869a6ee9fdf4be8836c2d3aac81ae323dbf26'
context:
  - '{project-root}/AGENTS.md'
  - '{project-root}/docs/v2/technical/FRONTEND_UI.md'
---

# Story 23.3 — Manage group roles

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The prepared autonomous catalogs (23.3a, V110) cannot yet be managed or used for custom roles without breaking historical consumers.

**Approach:** Group administrators create, rename and archive roles; enable custom roles across event needs, availability, manual assignment, draws and statistics together.

## Boundaries & Constraints

**Always:** CAP-4, epic 23.3 and AD-2/3/5/7/8/14/15. Stable owner-scoped identities; archive removes new offers, retains existing slots and references. Historical roles keep their semantics, draw order and parity; custom roles use their own history and stable catalog order. Current labels in live views, historical audit snapshots intact. Preserve show-only fairness and theatre statistics, categories and wildcard rules. General role reporting includes non-show selections and distinct event totals. Transactional authorization/audit; compatible rollout and rollback documented.

**Never:** Change global role preferences (23.4), type catalogs (23.5), configurable draw priority (23.6), or deploy. Do not expose partial custom-role activation.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected behavior | Error |
|---|---|---|---|
| Catalog | Two groups; create or rename in A | Stable key, current label, B unchanged | Non-admin rejected |
| Archive | Existing offered role, then archive | Existing candidates/assignments usable; no new offer or increase | Reject growth |
| Foreign key | Role created in B supplied to A | No mutation | 400 |
| Historical | Legacy slots, wildcard response, prior audit | Same identities, semantics, historical data | Preserve rollback |
| Custom | New role on show | Need, availability, manual assign, draw; own factors/history, historical order first | Reject unoffered role |
| Reporting | Multirole selection and withdrawals | Per-role counts and one distinct event total; current labels; legacy groupings unchanged | No cross-group leak |

</frozen-after-approval>

## Code Map

- API `role/GroupRoleCatalog.kt`, `troupe/TroupeEntity.kt`, `TroupeRepository.kt`, `TroupeController.kt`: preserve immutable ordinary ORM field (BUG-213); owner-scoped row lock and catalog-only update. Reuse admin access and AuditEventRecorder; new identity generated server-side.
- API `event/EventRoleSlots.kt`, `RoleSlotsJsonConverter.kt`, `EventService.kt`, `dto/EventDtos.kt`: structural readers preserve custom keys and numeric bounds; validate owner at authorized writes. Include catalog metadata for authorized event readers including guests.
- API `availability/AvailabilityRoleRules.kt`, `AvailabilityService.kt`, composition services (`Draw`, `SlotAssignment`, `Participation`, `DeclineRestore`, `SlotStructure`, `Lifecycle`, `Explainability`), `EventParticipantFocusService.kt`: use offered keys, owner checks and stable role order; preserve volunteer/player behavior.
- API `season/SeasonStatisticsService.kt`, `SeasonStatisticsRules.kt`: retain show-only historical report and add common per-role aggregation; include AVAILABLE wildcard, all qualifying slots, withdrawals and distinct totals. Share data with exports.
- API `RoleLabels.kt`, draw factors, inbox, notification builders: owner catalog labels in current views; keep persisted audit intact. Audit enum/labels and OpenAPI contracts must be compatible.
- Web `core/events/event-types.ts`, `core/availability/availability-role-rules.ts`, `shared/event-roles/event-roles.ts`: dynamic slot keys, normalization/equality/order and explicit catalog label context.
- Web `pages/troupe-settings/troupe-settings.{ts,html}`, category tab/dialog patterns, `core/troupes/troupe-api.service.ts`: scoped Material roles tab and mutation feedback.
- Web `pages/event-detail/event-equipe-tab`, `event-infos-tab`, `pages/season-home/event-form-dialog`, role/availability/composition shared components, agendas/inbox: active offers, archived existing roles, labels scoped per item, custom candidates and chance display.
- Web `core/seasons/season-statistics-api.service.ts`, `pages/season-home/season-statistics*`: shared dynamic columns and export from the same API counts.

## Tasks & Acceptance

**Execution:**

- [x] API catalog: add authenticated list/create/rename/archive, serialize catalog-only writes and audit atomically; preserve defaults, unique stable keys and other group metadata.
- [x] API event/availability/composition: remove historical activation guards only after consumer readiness, preserve old keys and zero defaults; enforce owner and archive constraints at each write.
- [x] API draw, chance and reporting: dynamic roles, stable order, current labels, common reporting with per-role and distinct totals; preserve show-only fairness and theatre predicates.
- [x] Web: group settings roles tab, shared scoped label/picker helpers, all event/agenda/chance and report/export consumers.
- [x] Contracts: update OpenAPI, SPEC/DOMAIN/ARCH and `docs/v2/migration/group-role-catalogs.md` including older client/server write compatibility and rollback gate; keep historical preferences intact.
- [x] Verification: API integration/regression and Angular unit/build checks, two-group isolation, custom/archived round trip and report/export comparison; offline full stack mobile/desktop smoke.

**Acceptance Criteria — Material 3 (UI):**

- Given role management controls, when rendered, then use Angular Material tabs, form fields, buttons/dialog and existing dismiss pattern (M3-1).
- Given new styling, when rendered, then use Material tokens and shared pill tabs (M3-2).
- Given 480 px viewport, when editing or listing roles, then controls have accessible French labels, 48 dp targets and no overlap (M3-3).
- M3-4: N/A (existing navigation).
- Given all touched screens, when reviewed, then complete repository checklist and note exceptions (M3-5).

## Implementation Notes

- PO amendment (2026-12-19): allow an admin to select or enter one emoji per custom role, default 🏷️. Preserve the field across old-client renames, keep archived role metadata, and use the owning catalog in event, availability, selection, chance, member-profile and reporting icons. Historic emojis and past audit rendering stay unchanged. No schema migration. Verification: 12 API tests, 152 targeted Angular tests and 59 role resolver tests passed; production build succeeded. In a 375 px Chromium viewport, choosing 📸 for the archived Reporter persisted the emoji, retained its archive flag and displayed the emoji on an existing team slot; the other group remained isolated.

- V110 is reused; SQL catalog-only mutations are serialized and audited. Old slot-map updates preserve omitted custom keys. Availability updates require the new client marker on custom-role events.
- Custom role keys encode an immutable creation position and unique identity; historical draw ordering precedes that stable suffix.
- Targeted API runs: 46 tests (custom role draw, assignment, role stats and historical scope), 39 complementary tests, 30 tests including wildcard/multirole totals, historical audit snapshots and no-role mode compatibility. Angular full Node 22 run: 2,418 passed; supplementary targeted tests passed (25, 46, 12). Production build passed. Final API verification results are recorded below.
- Offline Chromium recipe, 375×812 and 1280×900: two isolated fictitious groups, create/rename/archive, availability on an archived offered role, persisted role keys, draw and team/statistics views. Mobile overflow fixed; 48 px role tab and controls. Final post-review Chromium mobile/desktop smoke passed for archived presets and distinct statistics; frontend/API and authenticated proxy responded (200/200/401 unauthenticated). Physical-phone verification remains a separate human check. Material 3: existing components, shared pill tabs, Material tokens, French labels and 48 px role-tab/actions checked; no new dialog dismissal pattern or member navigation (M3-4 N/A).
- Independent review: three layers examined the diff. Fixed archive-aware preset handling and tests, stale owner catalog refresh, old-client availability after removal, raw distinct totals and withdrawal semantics, renamed report cells, CSV formula-safe labels and explicit grammatical variants; BUG-214–219. Targeted review regression suites pass. Final Angular suite passed (207 suites, 2,426 tests) and production build succeeded. Full API run completed 1,521 tests: 1,500 passed, 19 skipped by existing configuration, 2 failures from an unchanged membership-service mock (BUG-220). Fixed only the test fixture; its six tests then passed. No full-suite rerun after the isolated test-only correction.

## Spec Change Log

## Review Triage Log

| Layer | Finding | Verdict | Route / Evidence |
| --- | --- | --- | --- |
| Verification | Standard format form can propose archived roles | high | patch — preview and submission use unfiltered applyTemplate while server rejects archived growth. |
| Verification | Catalog role controls lack component coverage | medium | patch — existing tests use no catalog; add active/archived role interactions. |
| Verification | General statistics table lacks component coverage | medium | patch — existing CSV test cannot detect UI misbinding. |
| Edge | Zero-count custom key permanently blocks old availability clients | medium | patch — guard currently checks key presence, not effective offers or existing choices. |
| Edge | Standard format preview and submission differ from archive constraints | high | patch — same code path as verification finding. |
| Edge | Format change clears an archived custom role | high | patch — catalog branch clamps missing preset key to zero although existing offer should be retained. |
| Edge | Catalog lock reads fresh data but managed entity can be stale | medium | patch — event owner may be loaded before lock; refresh entity prior to reporting/audit. |
| Edge | Report uses former historical name after rename | medium | patch — static abbreviations take precedence even with renamed definitions. |
| Blind | Standard format update is rejected for archived roles | high | patch — shared archive-aware preset. |
| Blind | Format confirmation omits retained custom roles | medium | patch — preview currently derives historical preset only. |
| Blind | Warning removed when a catalog is present | medium | patch — conditional hides warning on all current API events. |
| Blind | Legacy availability remains blocked after custom needs removed | medium | patch — distinguish positive offer and stored custom references. |
| Blind | Availability/withdrawal event cells retain fixed abbreviations | medium | patch — use current label on renamed historical definitions. |
| Blind | Activity total ratio subtracts a partial withdrawal despite another selected role | medium | patch — keep separate raw event counts; avoid ratio based on incompatible cardinalities. |
| Blind | A withdrawal suppresses surviving same-role assignment | medium | patch — decline record has slotIndex; compare by unique slot before role deduplication. |
| Blind | Global favorite roles combine historical keys with differing labels | false | Global aggregate has no unambiguous owner for historical shared keys, so common fallback intentionally preserves the existing cross-group aggregate; single-owner and individual events resolve their own label. |
| Blind | CSV formula interpretation of new administrator-authored labels | high | patch — csvEscape currently only quotes delimiters, leaving formula-leading text executable. |
| Blind | Neutral rename silently changes explicitly supplied equal variants | medium | patch — followedLabel branch overrides nonblank supplied form. |

## Verification

- `cd services/api && ./gradlew test` — targeted catalog/event/availability/composition/statistics suites, then broader verification.
- `npm run test -w @hatcast/web -- --watch=false` and `npm run build -w @hatcast/web` — modified surfaces and compilation.
- `./scripts/start-dev.sh --offline` — mobile and desktop role administration, custom participation, archived selection, report/export parity on two groups.

## Local closure

- Patrice approved the completed story and explicitly requested local closure on 2026-12-19, following the two narrated video recipes (full role lifecycle and custom emoji selection).
- Closing verification at `ee83d9d8`: 97 targeted API tests in seven classes and 272 targeted Angular tests in thirteen suites passed. No failure or skipped test in the closing runs. The production build and Chromium mobile/desktop recipes were already verified.
- The dedicated offline development stack was stopped, its reserved frontend/API ports checked free, and BMad tracking was set to `done` through the repository controller. Local integration into `v2` is authorized.
