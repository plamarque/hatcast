---
id: SPEC-association-groups
companions:
  - glossary.md
  - brownfield.md
  - configuration-contract.md
  - open-decisions.md
  - ../../planning-artifacts/architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md
  - ../../../docs/v2/technical/FRONTEND_UI.md
sources: []
---

# HatCast for association groups

> Target contract, revised 2026-12-22. See the brownfield companion for the existing V2 baseline.

## Why

At the general meeting, members requested one season agenda for shows and
association activities. The board keeps a separate spreadsheet and needs to
announce dates before details are known and estimate turnout for open events.
Pottoks, an amateur hockey group, needs availability for matches, volunteers and
training and is considering manual selection without random draw. HatCast's group,
season, event, role and selection model can support associations beyond theatre
while preserving existing theatre use, data and access.

## Capabilities

- **CAP-1 — Contextual vocabulary**
  - **intent:** A troupe can organize both a show and an ordinary activity.
  - **success:** Use Association, Événement, Type, Choix and Sélection in common
    contexts. Use Troupe for the specialized organization and Spectacle, Format,
    Rôle and Composition for shows. Resolve wording per item, including messages.
- **CAP-2 — Group identity in navigation**
  - **intent:** Members recognize the group reached through their group menu.
  - **success:** The former **Ma troupe** trigger displays the resolved group
    name and icon/logo with accessible fallback and mobile readability. Group,
    season and statistics destinations use a coherent authorized context, including
    after switching groups or when data is unavailable.
- **CAP-3 — Optional random draw**
  - **intent:** Groups can organize events using manual selection without draw.
  - **success:** A compatible type or format can enable draw for a selection. Categories support statistics independently and scope equity when used. An event
    whose effective rule disables draw has no draw or simulation, formula controls,
    percentages, probability colors or chance explanations; its API prevents
    draw and simulation. In selection mode, manual assignment/publication, participation colors,
    statistics, category editing and category filters remain. Existing events
    retain their effective rule after a default changes.
- **CAP-4 — Group role catalog and preferences**
  - **intent:** Groups describe participation and volunteer roles they need.
  - **success:** Each group has an autonomous catalog initialized from existing
    models and can create, rename and archive roles without affecting other
    groups. Stable identities preserve existing assignments and history; archived
    roles remain usable for roles already offered on existing events. Show role preferences are independent per troupe and existing preferences retain
    their meaning. General role statistics cover each offered role; an event counts at most once per
    person in overall participation totals. Existing theatre groupings remain.
- **CAP-5 — Group event-type catalog**
  - **intent:** Organizers reuse types appropriate to their activities.
  - **success:** Each group has an autonomous type catalog initialized from
    existing models and can create, rename and archive ordinary types without selecting a predefined activity nature, such as a meeting or a hockey
    match. Stable identities preserve event history. For selections, types define default role
    needs or choices and confirmation choice; event needs remain independently editable and
    types stay distinct from categories. Default changes do not silently alter
    existing events.
- **CAP-6 — Group volunteer obligation**
  - **intent:** Each group chooses whether availability also implies volunteering.
  - **success:** One troupe setting makes show volunteering mandatory or optional for
    new role selections, without a type override. In optional mode, player-only,
    volunteer-only or both candidacies are valid through self/proxy entry when
    those roles are offered. Existing events retain their effective policy;
    unoffered roles remain unavailable.
- **CAP-7 — Optional post-selection confirmation**
  - **intent:** Groups avoid a second member response when it does not fit selection.
  - **success:** Confirmation is configured per type with a group default, resolved
    for events with selection and preserved thereafter. Without confirmation, organizer
    validation establishes commitment with the distinct label **sélectionné**;
    participants may withdraw. The person is informed without a confirmation
    task or request. Unchanged revalidation is silent; a validated replacement
    informs the incoming and outgoing people. Unlock preserves commitments and
    withdrawal is not silently reversed. No fictional member acceptance or actual
    attendance is inferred. No editable per-event confirmation override is approved.
- **CAP-9 — Optional Spectacles module**
  - **intent:** Start with useful defaults and let administrators change them.
  - **success:** Association and Troupe de spectacle initialize the module off
    and on respectively. Existing troupes keep it on. Switching it off removes
    new show creation and specialized setup while preserving existing shows,
    commitments, links and configuration for reactivation. Ordinary events
    remain available in either profile. Vocabulary follows context automatically.

- **CAP-10 — Shared season agenda**
  - **intent:** Members find shows, association activities, workshops and training
    together and know whether a response is expected.
  - **success:** The + action in My Agenda and the season offers authorized creation paths. An administrator or season organizer saves a draft in the existing
    event form with just a title and start date. The end date defaults to the same
    day. Season organizers can edit general details of all events in their own
    season, including events created by others. Both times, venue and other details can be supplied later. Published
    events remain visible in the season timeline through their end date.
    An announcement asks nothing. An open gathering counts **Dispo**, **Pas dispo**
    and **Non renseigné** separately, once per member. A workshop or training
    activity can offer several session choices (for example 18:20
    or 20:30). Members may choose one or several sessions, explicitly decline,
    or leave their answer unanswered. The organizer sees counts per session and
    one distinct total of available people, and may stop at the survey or start
    manual selection with optional limits per role. No assignment, confirmation
    or incomplete-team alert is produced by a survey alone.
    The organizer can fill vacant workshop places in Team using automatic
    allocation of alternative roles. When exactly two non-Coach roles are
    offered, both are used directly. Otherwise choose the scope when more than
    two are offered. Coach remains manual. The calculation preserves compatible
    existing assignments and releases incompatible ones, including manual
    assignments, before reallocating eligible volunteers. Subject to retained
    assignments, it maximizes the number assigned, prioritizes single-choice
    volunteers and balances occupancy. With any unlimited role, balance
    headcounts within the available limits. Otherwise balance occupancy rates.
    Equivalent wishes use a stable event-specific pseudo-random order.
    Results appear directly in the editable draft with the existing slot
    controls, grouped by role. Current wishes, rights, eligibility and limits
    are checked atomically. Explicit validation remains required.

- **CAP-11 — Team formation**
  - **intent:** Choose people from availability with or without named options.
  - **success:** Collect responses alone or explicitly form a team. Select N
    available people directly or assign by choice within capacities. Allow manual
    editing and optional assistance by equitable draw or balanced allocation
    of alternatives. Only explicit validation publishes the result. CAP-7 applies.
- **CAP-12 — Standalone polls**
  - **intent:** Consult members without scheduling an event.
  - **success:** Create a question with local single- or multiple-answer options
    and optional deadline. Group administrators publish independently of the season
    and Spectacles module. Active members can answer, revise or clear their answer while open.
    Selection changes are saved immediately. Clearing the answer restores the pending action.
    All authorized members can see the results and the names of voters per choice from publication onward, as in availability. Administrators can edit the question, deadline and choices, and close voting.
    Existing choice identities and votes persist; choices with votes cannot be removed.
    Administrators can reopen a closed poll with an optional future deadline, preserving existing votes and restoring pending actions for unanswered members.
    Results remain visible after closure. Only the voter can change their own response. A deadline closes voting automatically in Paris time.
    Find polls in the association, pending response tasks on Accueil and dated poll cards
    in its upcoming timeline and Mon agenda, including after answering. A poll creates no team.
    Administrators can enable or disable the independent Polls module, enabled by default
    in all groups. Suspension hides all standalone polls and blocks their reads and writes,
    retaining votes and dates; on reactivation the original deadline still determines closure.

## Constraints

- Reuse the season event model, timeline, cards and detail screens. Preserve show
  rules for drafts, member visibility and invitations. Public listing requires
  explicit opt-in and existing public metadata, independently of response collection.
- Keep existing archive permissions and separate permissions for organizer and
  category administration. Enforce season-scoped creation and editing server-side.
- Apply current notification rules and preferences only to applicable actions.
  A response alone never commits a participant. N-person selection requires
  explicit team formation. Only explicitly eligible selections allow draw.
  Preserve show history, predecessors and statistics independently of other
  activities. All offered roles remain eligible on draw-enabled shows.

- Apply to V2 and preserve identities, rosters, availability, selections, history,
  audit and existing access. Configuration cannot silently delete or reinterpret data.
- Behavioral settings are defaults for newly created events. Existing events
  retain effective draw, volunteer and confirmation rules; changing a default is
  not a retroactive kill switch or an event-level override. See
  [configuration-contract.md](configuration-contract.md).
- Use the existing V2 application for all groups, without a hockey-specific fork
  or a general workflow engine. The adopted architecture records the targeted
  changes, authorization boundaries and compatible transition.
- Scope group catalogs, preferences, vocabulary and event rules correctly in
  shared components and cross-group home/agenda views. Enforce disabled draw in
  the API as well as the UI; preserve category editing/filters and status colors.
- Show defaults include draw enabled, volunteering mandatory when volunteer
  places are offered, and confirmation required by default. Administrators may
  change these defaults; type confirmation can inherit or choose a value.
- Preserve the semantics of historical keys, empty preferences and wildcard
  availability. Renamed roles/types retain identity; archived references and
  event needs remain usable. Do not infer classification of a custom role as
  `player` or `volunteer`; keep existing parity behavior.
- Use contextual wording across existing and new screens, including accessibility,
  plurals, notifications and messages. Preserve user-authored content and audit
  snapshots. Follow the adopted Material 3/mobile/accessibility contract.
- An organizer-established selection, a member or proxy confirmation, and actual
  attendance are distinct. Do not create a confirmation task for **sélectionné**.
  Product wording need not rename technical routes, API fields or storage.

## Non-goals

- Hockey-specific scores, standings, licences, fees, tactics or automatic sports
  balancing; actual-attendance check-in or assiduity inferred from responses.
- Linked event series (**CAP-8**, **Q-5**) remain deferred. A multi-day event
  is one occurrence. Creation from a calendar day, spreadsheet
  synchronization, automatic registration, waiting lists and new notification
  families are outside this scope.
- Category disabling coupled to draw, type-specific volunteer settings, editable
  per-event confirmation overrides or automatic retroactive default propagation.
- Configurable statistical groupings, a new parity configuration per role, V1
  changes, or execution of a production migration in this framing work.

- Free-form vocabulary overrides, anonymous voting, complex questionnaires
  and automatic conversion of polls into events.

## Success signal

A troupe can run a cabaret and a two-slot workshop with distinct terminology.
A club selects 12 of 20 available members without creating a named choice.
Two match types can explicitly share a choice while identical labels alone
remain independent. An undated poll can close without a calendar entry.


Publish a weekend announcement and find it on day two without a response task.
For an open gathering with three members, record one positive and one negative
answer and leave one unanswered. Each count is one. Add training and a validated
workshop selection to a show season. Show probabilities, predecessor events,
replay warnings and show statistics must remain identical.

Demonstrate a Pottoks group with a custom choice and type and a new event using
manual selection without draw. Members provide availability. Category management
and statistics remain available; validation informs selected people without a
second response and allows withdrawal. Changing a group/type default affects new
individual events while pre-existing events keep their behavior. Theatre history,
access and statistics remain intact, and catalogs, preferences and vocabulary do
not leak between groups.

## Assumptions and open questions

- **A-2:** Existing technical identifiers and routes can remain compatible while
  UX wording changes; the adopted architecture defines compatibility constraints.
- Stable **Q-1–Q-8** and the remaining follow-up are in
  [open-decisions.md](open-decisions.md). Q-4 covers the agenda, Q-5 remains deferred and Q-8 actual
  attendance remains outside scope. Precise French grammatical forms, generic
  default-category wording, presentation and operational migration details remain
  to be resolved at implementation altitude without reopening adopted decisions.
