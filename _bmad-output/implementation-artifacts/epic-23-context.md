# Epic 23 Context: Organiser les activités de son association avec HatCast

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Extend the existing V2 application to support different association activities through group-specific roles, event types, vocabulary and participation rules. A shared season agenda includes shows, announcements, gatherings, workshops and training. Preserve existing theatre behavior, identity, data, access and fairness while giving each group control of its own configuration.

## Stories

- Story 23.1: Common association vocabulary
- Story 23.2: Group identity in navigation
- Story 23.3a: Prepare group role catalogs
- Story 23.3: Manage group roles
- Story 23.4: Group-specific member role preferences
- Story 23.5: Configure group event types
- Story 23.6a: Protect show fairness in the shared agenda
- Story 23.6: Optional draw and role priority
- Story 23.7: Optional volunteering
- Story 23.8a: Prepare compatibility for the selected state
- Story 23.8: Select without asking for confirmation
- Story 23.9: Group-specific vocabulary
- Story 23.10: Create a season event with dates
- Story 23.11: Publish an announcement in the timeline
- Story 23.12: Estimate attendance at an open event
- Story 23.13: Offer roles for a workshop
- Story 23.14: Select a workshop with limited places
- Story 23.15: Confirm a workshop selection

## Requirements & Constraints

- Group catalogs of roles and types are autonomous, initially copied from existing templates. Stable identities are independent of labels and never reused. Archive removes a definition from new choices; existing event needs remain usable for applications and assignments, with current labels visible. Existing references, audits and histories remain intact. Role preferences belong to a group membership; legacy explicit choices retain their meaning and empty preferences dynamically represent all roles.
- Defaults are resolved for each new applicable event: draw enabled for shows, volunteering mandatory when offered, confirmation required initially. Type confirmation can inherit, require or waive the group default. Type needs are copied and remain independently editable. Default changes and type changes cannot silently reinterpret an existing event. No event-level volunteer or confirmation override.
- All offered roles, including custom ones, are eligible for authorized show draws, with shared factors calculated against their own identities and history. Preserve historical role order, then stable catalog order with identity tie-breaking; preserve exclusions and parity's existing scope. Custom roles acquire no implicit player, volunteer or theatre grouping semantics. Group priority configured later governs future draws and simulations only. Disabled draw removes simulation, probabilities and explanations from all API/UI consumers while preserving manual selection, categories and filters.
- General participation reporting calculates availabilities, selections and withdrawals per role; an individual counts once per event in totals. Keep legacy wildcard semantics, selection predicates and Jeu, Décorum and Bénévolat groupings. Interface and exports share calculations. Show fairness, selection history, replay warnings and show statistics exclude non-show events even with validated teams. Selection or confirmation is not proof of actual presence.
- Without confirmation, validated selection yields its own engagement state, separate from confirmed. Inform without creating a confirmation task or reminder; preserve engagement through unlock and unchanged revalidation. Withdrawal frees the place and persists historically; validated replacement informs incoming and outgoing people. Honor self/proxy rules consistently.
- A season event has independent nature, type, category and participation mode. Drafts require title and start date; end defaults to start, times may be unknown. Published events remain visible through their end date. Preserve internal visibility and invitation rules; public listing needs separate opt-in and required public details. Ticketing remains specific to shows. An announcement rejects answers; simple availability counts Dispo, Pas dispo and Non renseigné once per person, without assignment or team reminders. Workshop and training wishes can remain a standalone survey. Each session is a role, with a stable identity even for event-specific wishes. Count each chosen role and each available person once in the distinct total. Manual selection starts explicitly and respects the wishes. Enforce optional per-role limits in the assignment transaction, including concurrent requests. Wishes reserve no place. Unused capacity causes no incomplete-team status or vacancy reminder.

## Technical Decisions

- Extend the existing Angular, Kotlin/Spring and PostgreSQL modules; reuse the event editor, timeline, availability and selection services. No parallel application by activity or generic workflow engine.
- Derive authorization from the targeted event, season, or membership, and validate every referenced role/type in its owning group. Group administrators manage configuration; season organizers may create and edit general event details throughout their authorized season. Preserve separate archive/organizer/category permissions. Each element of an aggregate uses its own group context. Mutations and audit are transactional, notifications follow commit.
- Resolve defaults and event-specific rules on the server in a coherent transaction; API readers and UI must agree about authorized modes and actions. Information and simple availability do not resolve role needs, volunteer requirements or confirmation. Draw and simulation only apply to eligible shows in selection mode.
- Plan a verifiable legacy mapping, compatibility for mixed clients or prevention of incompatible transitions, and rollback before any migration or activation. Preserve historical keys and meanings, special type `deplacement`, wildcard answers, assignments, snapshots, audit, public slugs and unknown-time semantics. Old PWA writes must preserve new fields. Align root normative documents and OpenAPI when implementation changes runtime behavior.

## UX & Interaction Patterns

- French common terminology: Groupe, Événement, Type, Sélection. Group customization concerns only those concepts and explicit grammatical forms, with common fallback. Group context applies to each item in a multigroup view; chrome uses common labels. Preserve user content and audit text. Navigation exposes resolved group name/logo with accessible fallback and no stale destinations.
- Use existing Material 3 components and tokens, mobile-first layouts, accessible labels, keyboard interaction, sufficient touch targets and text indicators alongside colors. Keep self/proxy availability behavior consistent, display errors and archived references explicitly, and show only actions appropriate to event mode. Reuse Infos, Dispos and Équipe when applicable. Distinguish selected, confirmed, pending and withdrawn; suppress irrelevant confirmation or team tasks. Verify long role labels and cross-surface consistency on mobile and desktop.

## Cross-Story Dependencies

- Role catalog preparation precedes complete role activation; custom roles become available only when needs, availability, manual assignment, draw and reporting support them end to end. Group-scoped preferences and type defaults have their own stories.
- Protect show fairness before exposing non-show events. The agenda progresses from basic dated events and announcements to simple availability, role wishes, capacity-aware manual selection and confirmation. Workshop role needs depend on the role/type catalog work; capped selections reuse the manual selection path. Optional confirmation and configurable draw priority are not prerequisites for ordinary workshop selection and confirmation.
- Prepare all selected-state readers/writers and compatibility before the optional-confirmation feature writes that state. Recurring event series, monthly calendar and creation via a calendar day are deferred.
