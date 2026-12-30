# Domain model (HatCast)

**Location:** Repository root. Domain language applies across the whole product; root keeps it easy to reference from SPEC, ARCH, and code.

Shared domain language and rules extracted from the codebase. Use consistent terms in specs, plans, and code comments.

---

## Glossary

- **Troupe:** The performing group / organisation whose **identity** and **seasons** are managed together in admin. (May map 1:1 to a tenant or org in the target data model; legacy code often scopes by **season** only—see ARCH when migrating.)
- **Catalogue de rôles du groupe (V2):** définitions de rôles de participation autonomes identifiées par le couple `(troupe_id, roleKey)` ; le nom, les formes grammaticales, la position et l'archivage ne changent pas cette identité. Les neuf clés historiques conservent leur sens dans chaque groupe. Une définition archivée reste résoluble pour les références existantes et ne retire pas les besoins déjà offerts. Les disponibilités, préférences, affectations et historiques gardent leurs clés et leurs règles actuelles, y compris les listes vides historiques. Les événements acceptent les rôles historiques et personnalisés de leur propre groupe. Les nouveaux rôles ont une clé stable indépendante du libellé et une position d’ajout immuable et peuvent porter un emoji choisi par l’administrateur du groupe ; le symbole par défaut est 🏷️. Les tirages traitent les neuf rôles historiques dans leur ordre d’origine, puis les rôles ajoutés par position. Les catégories Jeu, Décorum et Bénévolat restent définies par les rôles historiques. Les rapports généraux comptabilisent les rôles sans assimilation et le total distingue les événements, y compris les activités hors spectacle. Distinct des rôles d'adhésion et permissions.
- **Troupe membership (V2):** Link between a `users` row and a troupe. `ACTIVE` memberships grant member read access to troupe-scoped V2 data; `INACTIVE` memberships are retained for audit/history but no longer grant troupe access.
- **Baseline troupe role (V2):** Role stored on a troupe membership. Values: `MEMBER`, `TROUPE_ADMIN`, and **`EXTERNE`** (French UI: **Externe** — troupe contact-book entry; see [ADR 0021](docs/adr/0021-troupe-externes-carnet-invitations.md)). `MEMBER` grants active-member read access only. `TROUPE_ADMIN` grants troupe-level administration. **`EXTERNE` grants no member hub or browse-all-seasons access by itself** — only organizer recall in admin and invitation-derived guest access when roster-scoped. **Membres admin UI:** one role chip dropdown per row — *Membre*, *Administrateur·ice de troupe*, *Externe* (including **`MEMBER` ↔ `EXTERNE`** conversion via the same control).
- **Organizer delegation (V2):** Narrow season/event-scoped permission represented by `season_organizers` and `event_organizers`. It does not make a user a troupe admin and must not be encoded as a baseline troupe role.
- **Season (V2 code/DB: `season`; French UI: Saison):** A first-class programme container within a troupe: temporal bounds, stable participant roster, events, draws, and season-scoped views (Agenda, Historique, Statistiques). Has a slug (URL-safe id), **unique within the troupe** (not globally — two troupes may share the same season slug, e.g. `saison-2026-2027`). Canonical route: **`/saison/:troupeSlug/:seasonSlug`**. Legacy **`/saison/:seasonSlug`** redirects to canonical when unambiguous among the user’s memberships; otherwise a chooser. See [ADR 0011](docs/adr/0011-league-model-and-user-agenda.md), [ADR 0013](docs/adr/0013-troupe-navigation-equity-tags-event-slugs.md).
- **League:** **Deprecated** — reserved for a future inter-troupe concept. Use **Saison** in UI and `season*` in API/JSON field names for the programme container within a troupe.
- **Type d’événement (V2 : `templateType`):** définition appartenant au groupe, identifiée par `(troupe_id, templateType)`. Les clés historiques (dont `deplacement` et `survey`) conservent leurs comportements. Chaque type est rattaché à une nature d’événement. Les types historiques restent rattachés à SHOW, avec le cas particulier du sondage de disponibilité `survey`. Un type déjà référencé ne change pas de nature. Les types de spectacle, stage et entraînement peuvent définir des besoins de rôles initiaux ; les besoins `roleSlots` de chaque événement sont autonomes et éditables. Renommer ou archiver un type conserve son identité et ses références ; aucun nouveau choix ne peut référencer un type archivé. Le changement de type conserve les besoins existants, sauf modification explicite. La nature détermine les champs applicables (billetterie réservée aux spectacles). La catégorie conserve sa fonction de compartiment d’équité. La sélection des rôles et les besoins d’un spectacle restent modifiables dans Équipe. Pour un sondage par rôle, l’éditeur de l’événement permet de choisir les rôles et les capacités.
- **Catégorie (optional, per event; V2 code/DB: `category`):** A single optional label on an event that assigns participations to a **category pool** for chances, auto-draw, and related stats within a season. **Empty = principal category** (system default; French UI label **Spectacle ordinaire** on Infos tab when unset — see [ux-design-journey-league-agenda.md](_bmad-output/planning-artifacts/ux-design-journey-league-agenda.md) § Screen 6b). Examples: `deplacements`, `aperock`. Distinct from **format** (`templateType`). Not navigable. French UI section: **Catégorie**. See [ADR 0013](docs/adr/0013-troupe-navigation-equity-tags-event-slugs.md).
- **Encounter (optional, post-MVP):** A real-world match or show that may correspond to **more than one HatCast event** (one per troupe’s league). MVP: no shared entity — create independent events; UI distinguishes by troupe/league badges. Post-MVP: optional link id between paired events.
- **User agenda:** The signed-in member’s **cross-league upcoming event list** — all events in leagues where the user is a **league participant**, across all troupes. Primary member hub in V2 target IA (`/agenda`). Distinct from a **league workspace agenda** (single-league view). Supports **troupe** and **league** filters when multiple contexts exist (controls hidden when only one — RES-001).
- **Participant focus summary (V2 API/UI: `participantFocus`):** Per-event, per-viewer snapshot for agenda cards and list enrichment — `availabilityStatus`, optional `compositionRoleKey`, `inTeam`, optional `slotParticipationStatus` (`pending` | `confirmed` | `declined`). Resolved server-side by `EventParticipantFocusService` from availability, composition slots, and **decline rows** (`event_composition_declines`). Distinct from raw `myAvailabilityStatus` alone: the UI prefers `participantFocus` when present. When multiple non-declined assignments exist, the summary selects the first role in draw priority order; existing decline precedence remains unchanged.
- **League workspace views:** Within one league, three surfaces: **Agenda** (upcoming events), **Historique** (past events, chronological list only), **Statistiques** (participation stats grid, V1 parity). Each has its own export when applicable (ADR 0012).
- **Travel league (*ligue déplacements*):** **Superseded for new work** by **spectacle categories** (ADR 0013). Historical ADR 0012 approach: separate season for away shows. Legacy `template_type = deplacement` and any existing travel seasons remain until migrated to `category = deplacements` on events in the primary season.
- **Personal season glance:** Member-facing screen (*Ma saison en un clin d'œil*, V1 `PlayerModal`) — summary cards, monthly chart, preferred roles; route e.g. `/membre/:userSlug`; optional troupe/league filters; any authorized member may view another participant’s glance (transparency).
- **Event:** A single date/ show within a season. Belongs to a season. Has a date, title, and optionally role slots. Subcollection or document under the season (e.g. `seasons/{id}/events`). For UI, “past” vs still on the programme follows the **calendar day in `Europe/Paris`** (see `legacy/src/utils/eventPastParis.js`), not raw UTC instant of a date-only field.
- **Player:** A participant in a season. Has identity (name, optional email link). Stored under the season (e.g. `seasons/{id}/players`). Can be "claimed" by an authenticated user (e.g. `playerAssociations`, `playerProtection`).
- **Availability:** A player's status for an event (e.g. available / unavailable). Stored per player per event in V1 (e.g. `availability` subcollection or nested; see `playerAvailabilityService.js`, `storage.js`). **V2 (PostgreSQL):** table `event_availability`, keyed by `(event_id, user_id)`; API status `available` | `unavailable` | `unknown` (no row). When `available`, column `role_keys` holds a JSON array of event-required role keys the member offers; a **historical empty array** retains general availability (eligible for any required role on the event, V1 parity). New self and proxy `available` writes require at least one normalized event role when roles are offered; offered volunteer is included even when no other role is selected. Missing, empty or whitespace-only roles are rejected with HTTP 400 only when roles are offered without volunteer. Events without role slots still accept general availability. Historical records are not migrated or changed on read/open/cancel. An editable available draft includes offered volunteer, marked as unsaved until explicitly submitted; optional roles are not preselected. Comment-only poll saves require an explicit role selection before replacing a historical wildcard response.
- **Cast:** The set of players selected to perform at an event after the draw. One cast per event. Includes roles and per-player status (pending, confirmed, declined). Stored e.g. in `seasons/{id}/casts`; structure observed in `castService.js`, `selectionService.js`.
- **Déclinaison (participation):** Refus par le participant d’une **offre** de rôle sur une composition **validée**, alors que son statut de slot était **`pending`** (à confirmer). Verbe UI : **décliner**. Ne pas confondre avec le désistement ni avec un retrait orga.
- **Désistement (participation):** Retrait volontaire du participant **après avoir accepté** la place : statut de slot **`confirmed`** immédiatement avant l’action. Verbe UI : **se désister** (ou « décliner » dans les rappels J-7/J-1 : désistement implicite). Enregistré comme les déclinaisons dans `event_composition_declines` — la distinction n’est **pas** persistée aujourd’hui (voir § Participation — déclinaison, désistement et retrait).
- **Retrait (de la composition):** Terme **générique** : la personne n’est plus dans la compo pour ce spectacle, quelle qu’en soit la cause — **déclinaison**, **désistement**, ou **sortie par un orga** (slot vidé, `REMOVED_FROM_COMPOSITION`). À utiliser dans les agrégats, listes historiques et copy quand la cause précise est inconnue ou mêlée.
- **Draw / selection:** The process that picks players for an event (weighted random, considering past participation). **V2 normative behaviour:** [ADR 0019](docs/adr/0019-draw-weight-engine.md) + [draw-weight-engine-v1-spec.md](docs/v2/technical/draw-weight-engine-v1-spec.md) (formula, history rules, display %). V1 runtime reference (read-only): `legacy/src/services/chancesService.js`, `GridBoard.vue` draw paths.
- **Chances / weight:** Influence of past participations on draw fairness. **V2:** same calculator pipeline for draw, Dispos **Tous %**, and Équipe explainability — see ADR 0019; do not duplicate formula here. V1 legacy: `chancesService.js`.
- **Admin (season):** User allowed to manage a specific season (events, players, draw, invitations). Stored in Firestore (e.g. `seasons/{id}/admins`). Checked by `permissionService.js`.
- **Super Admin:** Global admin; can access any season admin. Server-side (Cloud Function or config); see `permissionService.isSuperAdmin()`, `functions/adminFunctions.js`.
- **Invitation:** Mechanism to invite someone to join a season or claim a player. Uses `invitations` collection and flows like `/accept-invitation`, `JoinSeason.vue`.
- **Audit log (V1 legacy):** Immutable record of significant actions. Stored in Firestore `auditLogs`; written by client (`auditClient.js`) and/or Firestore triggers (`functions/auditTriggers.js`). **V2 (PostgreSQL, Story 9.0):** append-only table `audit_events` — actor, subject, `action_type`, scope ids (`troupe_id`, `season_id`, `event_id`), `before`/`after` JSON snapshots; written in the **same transaction** as the domain mutation by `AuditEventRecorder` (no GET API in 9.0 — consultation = stories 9.1 / 9.2).
- **Magic link:** Passwordless auth link; stored in `magicLinks` or `accountMagicLinks`, processed in `magicLinks.js` and auth views.
- **Push queue / reminder queue:** Firestore collections (`pushQueue`, `reminderQueue`) consumed by Cloud Functions to send push notifications or email reminders (see `functions/index.js`).
- **Display filter (participants / events):** User-selected subset of players or events to display in the grid views. `null` = all; `Set<id>` = only those IDs. State in GridBoard (`selectedPlayerIds`, `selectedEventIds`); UI in PlayerSelectorModal, EventSelectorModal, ViewHeader.
- **Season participant (V2):** Person on a season roster (`season_participants`). May be synced from an active **`MEMBER`** or **`TROUPE_ADMIN`** troupe membership, added explicitly (name-only, linked user, prelinked email), or linked from an **`EXTERNE`** carnet entry via organizer add flows. Distinct from full troupe member access when the person is **`EXTERNE`** only.
- **Troupe externe / carnet (V2):** Active `troupe_memberships` row with `baseline_role = EXTERNE`. Organizer-managed **contact book** for people the troupe may re-invite (punctual or recurring). **Display name required**; email and HatCast account **optional** (name-only contacts are valid). Carnet alone grants **no** member app access. Its email invitation can display the public agenda. Guest self-service availability and casting responses require an active season participant entry, including for a guest invited to a single event. Managed in the same **Membres** admin UI as members and admins. See [ADR 0021](docs/adr/0021-troupe-externes-carnet-invitations.md).
- **Invitation scope (V2, externe):** Normative scope for what a roster invitation allows (dispos, notifications, agenda visibility). **`SEASON`** — all published season events (subject to per-event exclusions); **`EVENT`** — only explicitly invited spectacle(s). Scope is carried on season/event participation, not inferred from carnet alone.
- **Season participation mode (V2):** Normative mode on `season_participants` for **how this person participates on this season**, independent of their **current** troupe baseline role. Values: **`MEMBER_SYNC`** (troupe member roster row — full member season workspace when membership allows); **`GUEST_SEASON`** (externe-style season invite — partial guest workspace, Laetitia MC); **`GUEST_EVENT`** (externe-style event invite — Ruben DJ). Paired with `invitation_scope` for guest modes. See [ADR 0022](docs/adr/0022-season-participation-mode-role-lifecycle.md). Historical seasons retain **`MEMBER_SYNC`** when a person is later converted to **`EXTERNE`** at troupe level.
- **Troupe role lifecycle (V2):** Organizers may convert **`MEMBER` ↔ `EXTERNE`** on the **same** `troupe_memberships` row over time (bidirectional). Troupe role drives **defaults for new seasons** (member auto-sync vs invite-only). **Per-season** behaviour is governed by **season participation mode**, not troupe role alone. HatCast account on carnet entries remains **optional**; linking enables self-service dispos on in-scope events. See [ADR 0022](docs/adr/0022-season-participation-mode-role-lifecycle.md).
- **Event roster exclusion (V2):** Local filter (`event_participant_exclusions`) — hides a season participant from one event’s roster only. Does not change troupe membership or season participant status.
- **Season roster removal (V2):** Soft removal from one season’s active roster (`season_participants.status = REMOVED`, or equivalent). Does not deactivate troupe membership. Other seasons of the same troupe are unaffected.
- **Account deletion (V2, FR37):** Self-service removal of a HatCast **user account** from Mon compte. Anonymizes personal data on the `users` row (`deleted_at`, cleared email/names/avatar/IdP ids); revokes sign-in permanently. Distinct from troupe admin **Retirer** (FR7) and from season/event roster removal. See business rules below.
- **Organizer share / announce (V2):** Manual organizer workflow to compose an editable message about an event and **share it via Copier or WhatsApp** (web UI, story **6.23**). One dialog shell with intent-specific title, default message, and audience. GET `share-recipients` exposes who was **already notified** by HatCast vs who **remains to reach** manually. French UI examples: *Annonce de spectacle*, *Rappel disponibilité*, *Partager le tirage*, *Annoncer la compo*. API POST `share-recipients/notify` may still dispatch `MANUAL_AVAILABILITY_*` for non-UI callers; the web app does not invoke it.
- **Availability announcement (*annonce de disponibilités*):** First organizer-initiated send (manual or automatic at publication) that invites season participants to indicate availability for a **published** event. Same **business family** as a availability reminder — not a separate product capability.
- **Availability reminder (*relance de disponibilités*):** Any **subsequent** organizer send of the same availability-request family on the same event, after at least one prior send of that family. Uses the **same orchestration path** as the first announcement; only presentation (title, default message tone) differs so members and organizers can tell a reminder from the initial announcement.
- **Channel eligibility (share recipients):** Per recipient and channel (email, push), whether HatCast **can** attempt delivery for the current send (e.g. normalized email present; push allowed for category and user preferences).
- **Channel notified (share recipients):** Per recipient and channel, whether HatCast **already delivered** (or partially delivered) for the relevant notification intent(s) on this event — backed by `notification_delivery_log` with status `SENT` or `PARTIAL`. Used so organizers see who still needs manual follow-up (Copier / WhatsApp) and whether a resend is fair.
- **Notification delivery log (V2):** Append-only record of notification attempts per `(event_id, user_id, channel, intent, status)`. Source of truth for “already notified” in organizer recipient detail. Distinct from `event_manual_share_notify` (anti-spam timestamp for manual POST per dialog intent).
- **Member gender (V2, optional):** Self-declared account attribute on `users.gender`: `male` | `female` | `non_specified`. French UI: Homme / Femme / Non précisé. Default `non_specified`. Drives gender-aware **role labels** and **avatar fallback** when set; inclusive middot labels when not. Not troupe-scoped. Normative detail: [_spec-member-gender-parity/member-gender.md_](_bmad-output/specs/spec-member-gender-parity/member-gender.md).
- **Participant gender (organizer-set, V2):** Optional attribute on `season_participants.gender` / `event_participants.gender` — same enum as member gender. Set by **organizers** when adding or editing a roster row whose linked account has **no** `male`/`female` (name-only guest, pre-linked email without account, or account Non spéc./unset). **Not** a substitute for member self-service when account gender is M/F. See [ADR 0020](docs/adr/0020-participant-gender-organizer-operational.md).
- **Effective participant gender:** Gender used for role labels, avatar tone, mixité (**6.21**), and season parity aggregate (**16.3**). Precedence: linked account `male`/`female` → else participant row `male`/`female` → else `non_specified`. On member Mon compte PATCH to M/F, cascade sync all linked participant rows; on PATCH to Non spéc., clear participant gender (organizer may re-set on roster). Story **2.12d**.
- **Gender-aware role label:** Display string for a `roleKey` chosen from masculine, feminine, or inclusive tables based on **effective participant gender**. V1 reference: `legacy/src/services/storage.js` `getRoleLabel`.
- **Team gender parity (player role):** Count of filled composition slots with `roleKey = player` where **effective gender** is `female` or `male`. Ratio `femaleShare = f / (f + m)` excludes `non_specified` from the denominator. Used for organizer hint (**6.21**) and optional season aggregate (**16.3**).

---

## Key entities and relationships

```
Season 1──* Event
Season 1──* Player
Season 1──* Cast (one per Event)
Season 1──* Admin (users)
Event 1──1 Cast
Player *──* Availability (per Event)
Cast *──* Player (with role and status: pending | confirmed | declined)
User (auth) *──* Player (via claim / association)
User (V2) *──* Troupe (via troupe_memberships)
Troupe (V2) 1──* Season
TroupeMembership (V2) has baseline role MEMBER | TROUPE_ADMIN | EXTERNE
Season/Event organizer delegation (V2) is scoped separately from baseline role
User 1──* userPreferences, userPushTokens, userNavigation
```

- **Seasons** are top-level. **Events**, **players**, **casts**, **admins**, and **availability** are scoped to a season (subcollections or documents keyed by season). Observed in `firestore.rules`, `storage.js`, `firestoreService.getDocuments('seasons', seasonId, ...)`.
- **Casts** are keyed by event (e.g. one cast per eventId). Cast has `playerStatuses` (player id → pending|confirmed|declined) and `roles` (player → role). See `castService.js`, `selectionService.js`.
- **User** (Firebase Auth) is separate from **Player**. Linking is via `playerAssociations` and optional `playerProtection` (observed in Firestore rules and services).

---

## Business rules / invariants (must always hold)

- **Multiple active leagues (troupe scope):** For a given **troupe**, **zero or more** leagues may be **non-archived and active** at the same time (e.g. leisure league + show league). Activating or creating a league **must not** deactivate other leagues. Archiving is explicit. See [ADR 0011](docs/adr/0011-league-model-and-user-agenda.md). *(Supersedes prior “single active season per troupe” invariant.)*
- **Saison archivée :** l’archivage rend la saison inactive et conserve ses données. Seuls les admins habilités de la troupe ou de la plateforme consultent l’archive dans l’administration. Une réactivation restaure la même saison et ses droits, sans modifier l’état des autres saisons ni celui des spectacles.
- **League participant roster:** League participation is distinct from troupe membership. On league creation, admins choose **all active troupe members** as initial participants **or** an **empty/manual roster** (add participants individually; optional email pre-link per FR45).
- **User agenda scope:** The member agenda includes an event **only if** the user is a **league participant** for that event’s league (or event-scoped participant where applicable). **Inter-troupe encounters** appear as **separate events** (one row per troupe’s event); the product does not merge them in the agenda. Users may **exclude travel leagues** (or any league) via filters when multiple leagues exist.
- **Travel vs show leagues:** **Déplacements** are modeled as events in a **travel league**, not as a separate spectacle template on show leagues (V2 target). Draw and statistics run **per league**; no special-case draw branch for `templateType = deplacement` on show leagues once travel leagues are adopted. Legacy `deplacement` events remain valid until migrated.
- **At least one active troupe admin (V2):** A troupe must keep at least one active membership with `baseline_role = TROUPE_ADMIN`; demoting or deactivating the last active admin is rejected.
- **Soft deactivation for members (V2):** Removing a member from the **troupe** (admin Membres only) sets `troupe_memberships.status = INACTIVE`; membership rows are not hard-deleted by the member-admin flow.
- **Three-level participant removal (V2):** Roster visibility is scoped at event, season, or troupe level. None of these delete historical availability, composition, or audit data; re-inclusion reuses the same domain identities (`season_participant_id`, `troupe_membership_id`, `users.id`).
  - **Event exclusion:** `event_participant_exclusions` hides a season participant from one event’s roster only. Does not change troupe membership or season participant status. Season-level statistics still include the participant unless they are also removed at season level.
  - **Season roster removal:** Sets `season_participants.status = REMOVED` for that season only (admin Participants). Does not change `troupe_memberships`. Membership sync must not re-activate season-admin removals while membership stays `ACTIVE`.
  - **Season re-inclusion:** Performed through the **add-participant** flow (no dedicated button). Re-adding a previously removed person — matched by linked user, then email, then display name — **reactivates the same `season_participant_id`** (clears `removal_source`, re-syncs a member’s name/email from the membership) instead of creating a duplicate, so availability/composition history reappears. Re-adding a member is rejected while their troupe membership is `INACTIVE` (reactivate the membership first).
  - **Troupe membership removal:** Sets `troupe_memberships.status = INACTIVE` and cascades `REMOVED` on all linked season participants for that troupe. Revokes troupe app access. Reactivation reuses the same rows so historical data becomes visible again.
- **Participant inclusion cascade on add (V2, upward):** When organizers add a guest, the product **upserts** carnet and roster rows so reuse does not require a separate Membres step. **Event add** upserts **`EXTERNE`** carnet + event roster (season roster per invitation scope / opt-in). **Season add** upserts **`EXTERNE`** carnet + season roster with **`SEASON`** scope when applicable. Re-inclusion reuses stable identities (`troupe_membership_id`, `season_participant_id`, `event_participant_id`). **`EXTERNE` rows are not auto-synced to every season** like `MEMBER` rows. See [ADR 0021](docs/adr/0021-troupe-externes-carnet-invitations.md). *(Removal remains no upward cascade — sprint-change-proposal 2026-05-31.)*
- **Account deletion (V2, FR37):** Initiated by the signed-in user from account settings (explicit multi-step confirmation). **Must not** be implemented as troupe membership removal plus season sync — account delete has different effects on statistics and identity:
  - **`users` row:** Set `deleted_at`; clear identifiable PII (email, display names, avatar, IdP/Google ids). **Do not** hard-delete the row (`audit_events.actor_user_id` and historical domain rows may still reference `users.id`).
  - **`troupe_memberships`:** All active memberships for that user → `INACTIVE` (same app-access revocation as admin Retirer).
  - **`season_participants` / `event_participants`:** **Do not** set `REMOVED`. Keep **`status = ACTIVE`** so season **Statistiques** totals are unchanged. Clear roster PII where stored (`normalized_email`); set **`user_id = NULL`** on participant rows; **keep denormalized `display_name`** on the season roster so the stats grid still shows a stable label without a live profile link.
  - **Historical data:** Availabilities, composition slots, declines, and audit entries remain keyed by `season_participant_id` and/or anonymized `users.id`; counts in [`SeasonStatisticsService`](services/api/src/main/kotlin/com/hatcast/api/season/SeasonStatisticsService.kt) must not drop after account deletion.
  - **Sign-in:** Subsequent Google / Identity Platform sign-in for that identity is rejected (`403`) — account cannot be reactivated through normal auth.
  - **Last active troupe admin:** Deletion is rejected while the user is the sole active `TROUPE_ADMIN` of any troupe (same invariant as membership demotion).
  - **Contrast:** Admin **Retirer** removes the person from the **stats grid** (`season_participants.status = REMOVED`); account deletion removes **login and PII** only — troupe governance statistics stay intact.
- **Season participant roster vs troupe membership:** A **`MEMBER`** may be absent from one season’s roster while remaining an active troupe member and present on other seasons. An **`EXTERNE`** may be in the troupe carnet without any season roster row until invited. A person may be **`MEMBER_SYNC`** on a **past** season and **`GUEST_SEASON`** on a **current** season after troupe role conversion (**ADR 0022**).
- **Troupe role conversion (V2):** **`MEMBER` → `EXTERNE`:** same membership row; stop auto-sync on new seasons; admin selects active seasons to keep as **`GUEST_SEASON`** or remove from roster (via role chip → *Externe*; dialog when active seasons have roster rows); past seasons default to preserved **`MEMBER_SYNC`**. **`EXTERNE` → `MEMBER`:** same row; re-run membership sync on active seasons (respect season-admin removals); via role chip → *Membre*. **`TROUPE_ADMIN` → `EXTERNE`:** not direct — demote to **`MEMBER`** first. Forbidden: second membership row for the same `(troupe, user)` to simulate conversion; forbidden: silent PATCH/CSV role flip to/from **`EXTERNE`**.
- **Demo direct join limitation (V2):** Direct self-join is limited to troupes with **`join_policy = OPEN`** (including the production **Démo** troupe per [ADR-0015](docs/adr/0015-v2-demo-troupe-product-bootstrap.md)) and creates/reactivates `MEMBER` memberships only. Dev seed fiction uses troupe **Les Improbots** (`db/seed`); **La Malice** is reserved for real V1 migration data — not Flyway seed.
- **Informational season event (V2):** An announcement, training or workshop in information mode has no requested roles or availability, selection or confirmation. Publishing grants the existing timeline visibility through the effective end day. Public listing is independently opted into and requires existing public metadata.
- **Season event schedule (V2):** An internal event has a start day and an effective end day in Europe/Paris. The end day defaults to the start day and must be on or after it. Start and end times are independent optional values. Midnight is a valid known time. Historical events keep their original instant without inferring an unknown time from midnight. Public dates belong to the separately confirmed listing.
- **Season event authority (V2):** Troupe and platform administrators and active troupe members delegated as organizers of the target season can create drafts and edit general event information across that season. Archiving, organizer delegation, category administration and composition retain their own checks. Mutations are audited in their transaction.
- **One cast per event:** For a given event there is at most one cast; the draw produces or updates it (observed in storage/cast usage).
- **Cast status values:** Player status in a cast is one of: pending, confirmed, declined (see `castService.getPlayerCastStatus`).
- **Admin access:** Only users in `seasons/{id}/admins` or Super Admin can write/admin that season; enforced by router guard and permission checks (`main.js`, `permissionService.js`) and by Firestore rules where applicable.
- **Audit write (V1):** Audit logs are append-only; client and triggers write, no deletion from app logic (`auditLogs` allow write: if true for logging; other rules in `firestore.rules`).
- **Audit write (V2):** Table `audit_events` is append-only; no application UPDATE/DELETE. On **account deletion (FR37)**, audit rows are retained; actor/subject display falls back to metadata snapshots or **« Utilisateur anonymisé »** when the linked `users` row no longer exposes PII.
- **Queue consumption:** `mail`, `reminderQueue`, `pushQueue` are written by the client and read/processed only by Cloud Functions (rules: read false for client).
- **Firestore database selection:** Environment (development/staging/production) selects which Firestore database is used; controlled by `configService.js` and VITE_* env (see ARCH.md).

---

## Statistiques de composition (vue Statistiques ligue)

La vue **Statistiques** (ex-Compositions / Historique stats V1) affiche des statistiques par joueur et par catégorie de rôle. **Historique** (liste chronologique des événements passés) est une vue **distincte** — pas de grille stats (ADR 0012).

**Périmètre des événements.** Les statistiques de saison retiennent les événements publiés et non archivés. La publication de l’événement correspond à une date `availability_opened_at` renseignée. Un retour en brouillon retire l’événement des deux périmètres, des filtres, des compteurs et du CSV, même si sa composition est validée ou si des disponibilités subsistent.

**Satisfaction des demandes sur mobile.** Le taux est le pourcentage de sélections arrondi à l’unité, rapporté au maximum entre les sélections et les disponibilités diminuées des retraits. Sans base de calcul, la case affiche un tiret. Les seuils de présentation sont provisoires. Faible sous 30 %, moyen de 30 à 59 %, bon dès 60 %. Les familles portent sur les spectacles avec composition validée. Le total des activités compte chaque activité une seule fois par compteur, avec le périmètre du rapport général des rôles.

**Participants inclus dans la grille (V2) :** Rows are built from **`season_participants` with `status = ACTIVE`** only. A participant whose HatCast account was **deleted** remains in the grid if their season roster row is still `ACTIVE` (see account deletion rule above) — totals unchanged; profile link and avatar are absent after anonymization.

**Nature et participation.** L’événement distingue sa nature (`event_nature`), son mode de participation (`participation_mode`) et sa règle effective de tirage (`draw_enabled`) de son format et de sa catégorie. Le tirage et les aperçus de chances sont réservés aux spectacles (`SHOW`) en mode `SELECTION` dont le tirage est activé. Les autres activités ne contribuent pas aux historiques de tirage, aux prédécesseurs ni aux statistiques de spectacles. Les rapports généraux de rôles conservent leur périmètre et une affectation manuelle reste possible en mode sélection.

**Périmètre événement pour les stats :**

- **Spectacle local** (match, cabaret, longform, freeform, catch, custom, survey) dans une **ligue spectacle** → colonnes JEU / DECORUM / BÉNÉVOLE selon les règles ci-dessous.
- **Déplacement (V2 cible) :** événements avec **`category = deplacements`** (ou équivalent troupe) → comptés en **DEPLACEMENT** uniquement pour stats/chances ; ne comptent pas dans JEU/DECORUM de la catégorie principale.
- **Legacy :** événement `templateType = deplacement` → migrer vers `category = deplacements` ; règles de lecture jusqu’à migration (ADR 0013).

### Avertissement rejeu spectacle précédent (composition, Story 6.20)

Dans un **compartiment** (`SpectacleCategory.slug` — `principal`, `deplacements`, ou catégorie personnalisée), le **prédécesseur immédiat** d’un événement courant est le dernier événement **strictement antérieur** (tie-break : `startsAt`, `createdAt`, `id`) de la même saison, **même compartiment**, composition **validée** (`event_compositions.validated_at IS NOT NULL`), non archivé.

Pour un créneau assigné, un **avertissement non bloquant** (`consecutiveShowWarning`) compare indépendamment le même `roleKey` au spectacle validé non archivé immédiatement précédent toutes catégories confondues et à celui de la même catégorie, dans la saison. Les affectations déclinées sont ignorées ; chaque spectacle correspondant apparaît une fois avec sa date et son titre. Visible **organisateur uniquement** (API + onglet Équipe). Distinct du facteur tirage **19.9** : l’avertissement informe et ne modifie pas les poids.

### Facteur tirage rejeu immédiat (Story 19.9)

Même **prédicat** que l’avertissement 6.20 (prédécesseur immédiat validé, même compartiment, même `roleKey`, slot prédécesseur non `DECLINED`). Lorsqu’activé dans une pipeline de tirage (hors `DrawWeightPipelines.DEFAULT` jusqu’à **19.16**), le facteur `immediate_replay` peut :

- **`EXCLUDE`** — `multiplier = 0` (interdiction au tirage) ;
- **`MALUS`** — `multiplier = 0.25` (interim, constante `ImmediateReplayFactor.MALUS_MULTIPLIER`).

`DrawWeightPipelines.DEFAULT` reste `[CategoryCompartmentFactor, PastParticipationFactor]` — comportement prod inchangé. L’assignation manuelle (FR21) n’est pas bloquée. Breakdown explainability (19.7) : libellé « Déjà {rôle} au spectacle « {titre} » ({date}) » lorsque le prédicat est vrai.

### Facteur tirage aspiration de rôle (Story 19.10)

Métrique **`unfulfilledRoleRequestCount`** (*demandes de rôle non satisfaites*) : pour un couple `(participant, roleKey)` sur l’événement courant E, nombre d’événements **validés**, **non archivés**, du **même compartiment** (`SpectacleCategory.slug`) et de la **même saison** que E (hors E) où **toutes** les conditions suivantes sont vraies :

- le participant était **disponible** pour le tirage sur `roleKey` (`status = available` et `AvailabilityRoleRules.isCandidateForRole` — `roleKeys = []` = tous les rôles) ;
- la composition est **validée** (`validatedAt IS NOT NULL`) ;
- le participant **n’a pas été assigné** à `roleKey` sur cet événement (aucun slot validé avec ce `roleKey` et `participationStatus ≠ DECLINED`) **ni proposé puis retiré** via déclinaison/désistement (`event_composition_declines` pour ce `roleKey` — tiré/orga proposé puis décliné = aspiration **satisfaite**, l'événement n'incrémente pas le compteur).

**Mode temporel** : identique à `pastSelectionCount` (`SelectionHistoryMode` — `OPERATIONAL` inclut les événements futurs validés ; `RETROSPECTIVE` = strictement avant E).

**Effet tirage** : facteur optionnel `role_request` — **bonus uniquement** (pas de malus). Hors `DrawWeightPipelines.DEFAULT` jusqu’à **19.16**. Formule interim : `multiplier = min(1 + n × 1.0, 10.0)` pour `n = unfulfilledRoleRequestCount > 0`, sinon `1.0`. Exemple PO : 7 demandes DJ non satisfaites → multiplicateur **×8** au prochain tirage (si le facteur est activé). Se cumule multiplicativement avec le malus `past_participation`. Breakdown (19.7) : « A demandé {rôle} {n} fois sans être tiré·e — bonus aspiration » lorsque `n > 0`.

### Draw formulas & policies (Wave D)

Normative technical contract : [draw-formulas-policies-spec.md](docs/v2/technical/draw-formulas-policies-spec.md) + [ADR 0019](docs/adr/0019-draw-weight-engine.md). Factor math remains in [draw-weight-engine-v1-spec.md](docs/v2/technical/draw-weight-engine-v1-spec.md) — this section defines **domain language** only.

- **`DrawFormula`** — Troupe-scoped **catalogue entry**: a named, versioned recipe (`factorConfig`) composing draw weight factors (`equity_tag`, `past_participation`, optional toggles). Each entry may include **`params`** per enabled factor — réglages d'**intensité** (malus ou bonus selon le facteur), pas seulement activé/désactivé ; schéma normatif et sens malus/bonus/neutre : [draw-formulas-policies-spec.md § Factor catalogue](docs/v2/technical/draw-formulas-policies-spec.md#factor-catalogue). Status: `DRAFT` | `PUBLISHED` | `ARCHIVED`. Managed by **`TROUPE_ADMIN`**.
- **`DrawPolicy`** — Rules for **which formula** applies when drawing. Scope: **`TROUPE`** (troupe-wide default) or **`SEASON`** (overrides troupe for one season). Shape: `{ defaultRule, categoryRules[] }`. Each **rule** has `mode` (`MANDATORY` | `CHOICE`), optional `mandatoryFormulaId`, and/or `allowedFormulaIds[]`.
- **`categoryRule`** — Maps a **spectacle category slug** (glossary **17.7**, or `null` for principal / unset events) to a rule. Resolution uses **`event.category` only** — not `templateType`.
- **`defaultRule`** — Fallback when no category rule matches the event's category.
- **Effective rule** — The rule selected after policy resolution (season → troupe → implicit default) and category matching.
- **Effective formula** — The catalogue recipe (`DrawFormula` or system V1) selected after rule resolution and optional organizer UI choice; drives draw weights and `%` display (**OQ-19-04**).
- **System V1 formula** — Implicit troupe recipe matching `DrawWeightPipelines.DEFAULT` (`[equity_tag, past_participation]`). **Always** available in resolution and choice lists, including when an equivalent published catalogue entry exists (**19.16** seeds concretely).

**Association profile and catalog identity:** A group's creation profile sets its initial Spectacles module state. Group identity and membership are independent of module state. Show formats share the show role catalog. Ordinary types are freely named models, without a required activity nature. They can define choices, explicitly share an identity in the same group, and specify offer capacities independently. Generic `EVENT` and historical ordinary activity natures retain compatible type identities. Event-local choices remain local until explicitly promoted through an authorized action. Historical definitions used in both contexts retain their original identities and references. Ordinary events use the standard untyped representation when no type is selected. Archiving a definition removes future offers while preserving existing needs and responses.

**Draw eligibility and priority:** The group draw default is initially enabled and is captured as the effective event rule for each new show in selection mode. Other event natures cannot enable draw. Role priority is group-owned, with historical role order followed by stable catalog order as the initial value. Reordering affects future draws, preserving past assignments and chance snapshots.

**Resolution narrative (plain language):** For an event, the system loads the season draw policy if present, else the troupe policy, else applies the **implicit MVP default** (organizer may choose among all published formulas + system V1). It then finds a category rule matching the event's category slug (exact match; `null` rule matches uncategorised events), else uses `defaultRule`. If the rule is **mandatory**, that formula runs (with fallback if unavailable). If **choice** with one allowed formula, that one runs. If **choice** with two or more, the organizer **selects a formula in the Équipe UI before draw** (default shown on load) — not a per-event policy row. Post-migration, déplacements events carry their glossary slug on `event.category`.

**Policy vs factor:** A policy may require a formula that references a factor not yet implemented (e.g. gender parity for match events while **19.11** is parked). The catalogue entry documents product intent; the factor implementation is independent.

**Selection evidence:** For each role, the first selection may establish a dated common photograph of candidate chances for all available volunteers for the role at that moment. Each subsequent successful draw replaces that role photograph with a reference scored for all available volunteers, including people already assigned elsewhere; the draw itself still applies its exclusions; manual selections and removals do not replace it. Manual selection captures exactly the slot picker list, which excludes other slots of the same role but retains candidates assigned to other roles with a warning; the photograph is separate from each assignment’s actual selection-time evidence. Published visible Dispos uses that photograph; a separately recorded, clearly labelled historical reconstruction may be shown when supported by evidence. An observed capture takes precedence permanently; legacy compositions or failed captures without a supported reconstruction remain unavailable as historical captures. An eligible candidate missing from a capture can consult a separately labelled current estimate. Availability after composition is stated only when role-specific history shows that it followed both the capture and validation or publication. Organizer vacancy simulations use current data. The current estimate and its explanation use current data. A current assignment may also show its recorded selection-time percentage and date. Manual selections record an estimate; draw selections record the chance for the actual draw step. Previous draw-opening snapshots retain their original meaning and are labelled accordingly. Editing a formula affects future draws; it does not rewrite recorded values.

**Permissions:** Season draw policy edit = **`TROUPE_ADMIN` only** (**OQ-19-05**); season organizers see effective rules and choose at draw when `CHOICE` ≥2. Effective rule read + draw choice require **`canManageComposition`** on the event.

### Exclusion cross-rôle au tirage (composition)

Lors d’un **tirage automatique** (`CompositionDrawService`), un participant ne peut pas occuper **deux rôles** sur le **même événement** :

- Le set d’exclusion cross-rôle (`crossRoleExcluded`) est **initialisé** avec tous les assignés déjà présents sur la composition avant le tirage (y compris assignation manuelle sur un rôle traité **plus tard** dans l’ordre de priorité : arbitre → DJ → MC → joueur → …).
- Chaque nouveau pick durant la requête est ajouté au set ; les pools des rôles suivants excluent ces participants.
- Lors d’un **re-tirage complet** d’un rôle (`isFullRedraw`), les assignés de **ce** rôle sont retirés du set avant re-pick pour rester éligibles sur ce rôle uniquement.

**Assignation manuelle (FR21) :** un organisateur **peut** cumuler plusieurs rôles pour la même personne sur un même spectacle. Le tirage auto ne doit jamais produire ce cumul seul.

### Avertissement cumul multi-rôles sur le même spectacle (composition)

Lorsqu’un participant occupe **plus d’un `roleKey`** sur le **même événement** (typiquement via assignation manuelle), un **avertissement non bloquant** (`multiRoleOnEventWarning`, champ `otherRoleKeys`) s’affiche sur **chaque** créneau concerné. Visible **organisateur uniquement** (API + onglet Équipe). N’empêche ni l’assignation, ni le tirage sur les autres rôles, ni la validation.

### Parité de genre — profil, libellés et métriques (Stories 2.12–2.12d, 6.21, 16.3)

Contrat détaillé : [_spec-member-gender-parity_](_bmad-output/specs/spec-member-gender-parity/SPEC.md) · [ADR 0020](docs/adr/0020-participant-gender-organizer-operational.md).

- **Profil :** `users.gender` optionnel ; édition **self-service** Mon compte → Mon profil ; jamais obligatoire pour dispos, tirage ou validation.
- **Roster (2.12d) :** `participant.gender` optionnel ; édition **organisateur** à l’ajout ou à la modification lorsque le compte lié n’a pas M/F ; lecture seule lorsque le compte a M/F. L’orga qui ajoute un invité non reconnu renseigne le genre au niveau participant.
- **Effectif (precedence) :** genre effectif = compte M/F si présent, sinon participant M/F, sinon `non_specified`. Cascade Mon compte → lignes participant liées (sync M/F ; effacement si Non spéc.).
- **Libellés :** si genre effectif `male` ou `female`, libellés de rôle selon tables V1 ; si `non_specified`, formes inclusives (`Comédien·ne`, etc.).
- **Avatars :** sans photo custom/Google, initiale du nom sur teinte selon genre effectif (violet / orange / gris — tokens `--hatcast-member-gender-*` ; V2 remplace les emoji V1).
- **Hint composition (6.21) :** bande informative orga sur l’onglet Équipe — effectifs F/M sur créneaux `player` remplis (genres effectifs connus) ; **non bloquant**.
- **Stats saison (16.3) :** agrégat F/M et `femaleShare` sur participations `player` validées ; genre effectif ; `non_specified` exclu du dénominateur du ratio.
- **Tirage :** facteur optionnel **19.11** — hors scope de cette règle ; dépend de **2.12** et pipeline **19.6**.

Les participations en déplacement **ne comptent jamais** dans JEU ou DECORUM d’une ligue spectacle. Implémenté dans `legacy/src/components/CastsView.vue`, `calculatePlayerRoleStats`.

| Catégorie    | Colonne         | Contenu                                                                 | Source                                      |
| ------------ | --------------- | ----------------------------------------------------------------------- | ------------------------------------------- |
| **JEU**      | JEU MATCH       | Joueur (role=player) dans événements match                              | Spectacles locaux uniquement                 |
| **JEU**      | JEU CAB         | Joueur dans événements cabaret                                         | idem                                        |
| **JEU**      | JEU LONG        | Joueur dans événements longform                                        | idem                                        |
| **JEU**      | JEU AUTRE       | Joueur dans freeform, catch, custom                                    | idem                                        |
| **JEU**      | TOTAL JEU       | Somme des 4 colonnes ci-dessus                                         | Ne compte jamais les déplacements            |
| **DECORUM**  | MC, DJ, etc.    | Rôles MC, DJ, Arbitre, Assist., Coach dans événements non-déplacement   | Spectacles locaux uniquement                 |
| **DEPLACEMENT** | JEU           | Joueur dans événements deplacement                                    | Uniquement déplacements                     |
| **DEPLACEMENT** | DECORUM       | MC, DJ, Arbitre, etc. dans événements deplacement (cas rare)            | idem                                        |
| **DEPLACEMENT** | TOTAL DÉPLACEMENT | Somme JEU + DECORUM pour déplacements                               | idem                                        |
| **BÉNÉVOLE** | RÉGISSEUR       | Rôle stage_manager dans tous événements                                | Sous-rôle bénévole                          |
| **BÉNÉVOLE** | LUMIÈRE         | Rôle lighting dans tous événements                                     | Sous-rôle bénévole                           |
| **BÉNÉVOLE** | BÉNÉVOLE        | Rôle volunteer dans tous événements                                    | Le rôle « Bénévole » proprement dit         |
| **BÉNÉVOLE** | TOTAL BÉNÉVOLE  | Somme Régisseur + Lumière + Bénévole                                   | idem                                        |

### Zone spectacles (colonnes par mois)

La zone spectacles affiche les participations par mois. Chaque mois est une colonne agrégée avec « voir les détails » / « masquer les détails » pour afficher ou masquer les sous-colonnes (une par événement).

| Élément   | Contenu                                                                 | Règle de calcul                                                                 |
| --------- | ----------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Colonne mois (collapsed) | Nb participations (tous rôles) + % | Participations = événements du mois où le joueur a un rôle dans un cast confirmé (sans retrait). % = `getStatPercent(participations, dispos, declines)` avec dispos = événements où `isAvailableForRole` true pour au moins un rôle, declines = événements où le joueur a un **retrait** enregistré (`event_composition_declines` — déclinaison ou désistement). |
| Colonne mois (expanded) | Colonne de résumé (nb + %) + une colonne par événement | Même calcul pour le résumé ; chaque événement affiche la cellule de sélection habituelle. |
| Mois affichés | Mois ayant au moins un événement                                        | Triés chronologiquement (année, mois).                                          |

---

## State machines / workflows (observed)

- **Auth state:** Anonymous / unauthenticated → signed in (email, magic link, Google). Password reset: request → email with link → reset (views: `PasswordReset.vue`, `MagicLink.vue`). No explicit state diagram in code; flows in auth components and `authState.js`.
- **Cast status (per player in a cast):** pending → confirmed or declined (user action). No "cancelled" or revert in code observed.
- **Availability:** Set per event; no formal state machine; values reflect available/unavailable (and possibly other states in UI; see `AvailabilityCell.vue`, `playerAvailabilityService.js`). **V2:** three API states plus optional per-role candidacy via `role_keys` when status is `available`.
- **Draw workflow:** Admin triggers draw → selection algorithm runs → casts written/updated → optional announce. No intermediate "draft" cast state clearly modelled; cast is the result of the last draw for that event.
- **Event draft vs open (V2, Story 3.21):** A **spectacle** (event) may be in **draft** (`events.availability_opened_at` NULL) before organizers publish it for availability collection. While draft: ordinary members do not see it in season or user agendas; they may still open the event detail URL if they have a link and see a draft banner without depositing availability. **Publishing** sets `availability_opened_at` and enables member availability writes. **Closing availability** (revert to draft) clears that timestamp without deleting existing availability rows. Distinct from **composition draft** (`event_compositions.published_at`, Story 6.3).
- **Composition validate & participation status (V2, FR23 / SCP 2026-06-06, amended 2026-10-14):** **Unlock** clears `validatedAt` only — assignees and each slot's `participationStatus` (`confirmed`, `pending`, `declined`) are **preserved**. **Validate** (first or revalidate): slots already `confirmed` stay `confirmed` and receive **no** confirmation notification; only assigned, pending roles without a waiver need a response. **First validate** sends `CONFIRMATION_REQUEST` only to non-`confirmed` assignees; **revalidate** sends `RECONFIRMATION_REQUEST` only to non-`confirmed` assignees. An explicit assigned-slot deletion after unlock stays silent in the draft; successful revalidation sends `REMOVED_FROM_COMPOSITION` after commit only to former linked assignees still absent from the composition. **Draft assign/replace** sets `pending` only when the assignee changes (no-op assign preserves status). **Organizer proxy** in organizer draft (`validatedAt` null) may set status per request without notification until validate/revalidate.
- **Déplacement du début d’un spectacle publié et non archivé.** Un changement de l’instant de début remet en attente chaque rôle confirmé sans dispense, y compris par procuration. Chaque affectation est conservée. L’historique garde la réponse initiale, l’auteur du déplacement, la personne concernée, le rôle et les deux instants. Une composition validée déclenche une demande par personne concernée. En brouillon, la demande attend la validation et cible les affectations encore en attente. Un refus libère la place et reste dans l’historique. Une modification de fin seule, de titre, de description ou de lieu conserve les réponses.

- **Participation withdrawal on validated composition (V2, FR25):** When a linked assignee **declines** (API `status: declined`), the slot assignee is cleared, the slot returns to `pending` for refill, a row is stored in **`event_composition_declines`**, and `participantFocus` for that viewer becomes `inTeam: false`, `slotParticipationStatus: declined`, `compositionRoleKey` retained. Product copy distinguishes **déclinaison** vs **désistement** at action time (see § below); the persistence table is shared. Agenda and list UIs must show the **withdrawal participation cell** (not availability) until the decline record exists — see SPEC § Agenda participation status cell.

### Participation — déclinaison, désistement et retrait (V2, normative)

**Statut :** Glossaire produit + règles de copy. Les identifiants techniques (`declined`, `event_composition_declines`, `SlotParticipationStatus.DECLINED`) **ne changent pas**.

#### Définitions (French UI)

| Terme | Définition | Moment produit |
|-------|------------|----------------|
| **Déclinaison** | Refus de l’**offre** de rôle alors que le slot était **à confirmer** (`pending`). | Première réponse à `CONFIRMATION_REQUEST` / `RECONFIRMATION_REQUEST` ; bouton **Décliner** quand le statut affiché est « À confirmer ». |
| **Désistement** | Retrait **après acceptation** : le slot était **`confirmed`** immédiatement avant l’action. | Bouton **Se désister** (ou équivalent) quand le statut est confirmé ; rappels J-7/J-1 (« décliner » = désistement implicite). |
| **Retrait** | Sortie de la compo **sans préciser** déclinaison vs désistement, **ou** sortie **imposée par un orga**. | Listes historiques, stats agrégées, prefs orga génériques, cellules agenda dérivées d’une ligne `declines` sans métadonnée de cause. |

**Verbe *décliner* :** correct pour l’**offre** (invitation à confirmer). Pour un assigné déjà **confirmé**, préférer **se désister** / **désistement**.

#### Mapping runtime (observé)

| Événement métier | Signal V2 | Copy recommandée |
|------------------|-----------|------------------|
| Déclinaison | `validatedAt != null`, action `declined`, `beforeStatus == pending` | déclinaison de {nom} ; toasts / confirm « déclinaison » |
| Désistement | idem, `beforeStatus == confirmed` | désistement de {nom} ; toasts / confirm « désistement » |
| Retrait orga (slot vidé) | assignation retirée par orga, `reasonSummary` ≈ `place à pourvoir` | retrait / place à pourvoir — pas déclinaison ni désistement |
| Retrait orga (notif membre) | intent `REMOVED_FROM_COMPOSITION` | « tu n’y figures plus » — retrait par la compo |
| Reconf sans retrait | `confirmed → pending` | « confirmation à renouveler » — hors périmètre déclinaison/désistement |

**`beforeStatus`** est connu dans `CompositionParticipationService` **au moment de l’action** mais **n’est pas stocké** sur `event_composition_declines`. Conséquence : copy **précise** possible dans le flux live (dialogue, notif orga instantanée) ; copy **historique** (liste Équipe, agenda, stats) → **retrait** sauf évolution du modèle.

#### Règles de copy UI (V2 cible)

1. **Dialogue participation** (`composition-participation-dialog`, équipe-tab, agenda) : libellé du bouton négatif selon `currentStatus` — `pending` → **Décliner** ; `confirmed` → **Se désister**.
2. **Confirmation destructive** : message aligné (déclinaison vs désistement) ; ne pas afficher « désistement » quand le statut est encore `pending`.
3. **Toast après succès** : « Déclinaison enregistrée » vs « Désistement enregistré » selon le statut avant action.
4. **Alerte orga `TEAM_REGRESSED`** : `reasonSummary` = `déclinaison de {nom}` ou `désistement de {nom}` selon `beforeStatus` (pas de terme générique si la cause est connue).
5. **Liste / badge retraits** (onglet Équipe) : titre générique **Retraits de la compo** ; badge **N retrait(s)** — pas « ont décliné ».
6. **Cellule agenda** (focus `declined` sans historique de statut) : libellé neutre **Retrait** ou **Plus dans la compo** — pas « Décliné ».
7. **Emails `CONFIRMATION_REQUEST`** : conserver **décliner** (offre).
8. **Proxy** : si l’orga enregistre un `declined` pour un assigné, appliquer les mêmes règles selon le `beforeStatus` du slot du sujet.
9. **Audit** (`PARTICIPATION_DECLINED`) : libellé affiché générique **Retrait de la compo** tant que l’audit ne expose pas `beforeStatus` dans le snapshot.

#### Identifiants techniques (inchangés)

- API body : `status: "declined"`.
- Table : `event_composition_declines`.
- Enum : `SlotParticipationStatus.DECLINED` ; focus `slotParticipationStatus: declined`.
- Ne pas renommer en « désistement » dans JSON/SQL — uniquement la **copy française**.

#### OPEN QUESTION (évolution modèle)

- **ASSUMPTION / backlog :** ajouter `previous_participation_status` (ou équivalent) sur `event_composition_declines` pour libellés historiques précis et stats ventilées déclinaison vs désistement. Jusqu’à livraison : **retrait** dans les vues rétrospectives.

**Références code :** `CompositionParticipationService.kt` (action + `beforeStatus`), `EventCompositionDeclineEntity`, `EventParticipantFocusService`, `CompositionSlotAssignmentService` (retrait orga), intents `TEAM_REGRESSED`, `REMOVED_FROM_COMPOSITION`. Copy notifications : `NOTIFICATIONS_CATALOG.md`.
- **Agenda status cell interaction (V2):** On **upcoming** league agenda and user agenda only, the participation status cell is a **secondary control**: availability states open the availability dialog; in-team pending/confirmed open the participation confirmation dialog; declined is read-only. Primary card tap still navigates to event detail. Historique: read-only cells.

### Organizer share / announce — availability lifecycle (V2, normative intent)

Product owner definition (2026-06-04):

1. **Publication** may trigger an **automatic** availability notification (`AVAILABILITY_OPENED`) when availability opens — members are informed without opening the share dialog.
2. The organizer may open the same share dialog. For an **availability reminder** only, **Notifier** opens a confirmation of the current unanswered people and their enabled email / device-notification channels before individual requests are sent. Other availability communication remains Copier / WhatsApp.
3. The **first** such manual outreach on an event (after publication) is an **availability announcement** (*annonce*) from the organizer’s perspective (custom message shared manually).
4. Any **later** manual outreach on the **same event** for the same business purpose is a **availability reminder** (*relance*) — **not** a different product action: same dialog workflow; **title and default message template** may differ to signal “reminder”.
5. **Recipient transparency:** For every dialog intent (availability, draw share, composition announce, …), organizers see a **compact line**: count/link for people **already notified** automatically + chips for people **still to reach** manually. Per-channel eligibility and `lastNotifiedAt` remain in GET API; **dates are not shown** in the dialog UI (**6.23**).
6. **Manual contact:** Recipients with no eligible channel, including people who opted out, are clearly identified so the organizer can use Copier / WhatsApp.

**Audience (decided 2026-06-04):** Two UI entry points remain intentional (UX **D12**). **Annoncer** (`event`) targets the **full** active season roster. **Relance dispos** (`availability_nudge`) targets only participants with **`unknown`** availability. Same modal shell; different audience, title, and default template.

**Runtime:** GET `share-recipients` maps delivery logs per intent. For `availability_nudge`, its confirmation fingerprint prevents a changed audience or channel preference from being sent silently. API POST dispatches `MANUAL_AVAILABILITY_NUDGE` only after this confirmation; it reports acceptance, not final transport delivery.

---

## OPEN QUESTIONS + ambiguities

- **Ambiguity (V1):** Exact schema of legacy `availability` (subcollection path and field names) is spread across `storage.js` and `playerAvailabilityService.js`. **V2 canonical shape:** `event_availability.role_keys` (see glossary — Availability).
- **OPEN QUESTION:** Whether a player can be in multiple seasons with the same identity and how claiming works across seasons is not fully documented in code comments.
- **Ambiguity:** "Role" in a cast (e.g. for multi-role shows) vs simple "selected": both appear in code (`castService.getPlayerCastRole`, selection-multi-roles docs); exact role set and who defines it (per event vs per season) not fully unified here.
- **OPEN QUESTION:** Lifecycle of invitations (expiry, single-use) is implied by usage but not defined in one place.

**Code references:** Draw and chances: [legacy/src/services/selectionService.js](legacy/src/services/selectionService.js), [legacy/src/services/chancesService.js](legacy/src/services/chancesService.js). Casts: [legacy/src/services/castService.js](legacy/src/services/castService.js). Availability: [legacy/src/services/playerAvailabilityService.js](legacy/src/services/playerAvailabilityService.js), [legacy/src/services/storage.js](legacy/src/services/storage.js). Seasons/players: [legacy/src/services/seasons.js](legacy/src/services/seasons.js), [legacy/src/services/players.js](legacy/src/services/players.js).


## Disponibilité bénévole obligatoire (V2)

Toute réponse disponible enregistrée pour un événement proposant des places `volunteer` inclut ce rôle obligatoire, même sans rôle optionnel. Le formulaire le coche dès Dispo et empêche son retrait ; une aide adjacente activable au toucher et au clavier explique : « Quand tu es disponible, tu es aussi disponible comme bénévole. » Les autres rôles restent facultatifs. Sans bénévole proposé, aucun bénévole n'est ajouté. Sans rôle proposé, seul le format « Simple sondage » permet une disponibilité générale ; pour les autres formats, la saisie est fermée et les réponses existantes sont conservées. La règle vaut pour soi et en saisie déléguée, même avec le champ historique `applyVolunteerRule=false`. Les statuts indisponible et non renseigné enregistrent une liste vide. Les anciennes réponses disponibles sans rôle gardent leur candidature à tous les rôles jusqu'à un enregistrement explicite ; ouvrir ou annuler ne modifie aucune donnée.


### Réponses de test Avent

Une réponse fictive confirmée est unique par membre et par jour. En test isolé, le membre peut effacer sa propre réponse et rejouer ce jour, même passé ; les scores et la série de ses réponses suivantes sont recalculés. Une bonne réponse vaut 10 points, une mauvaise 0, avec un point de participation ; chaque groupe de trois réponses correctes consécutives ajoute 2 points. Une mauvaise réponse remet la série à zéro ; un jour manqué ne la modifie pas. Avant minuit à Paris suivant le jour du quiz, seule une confirmation neutre est accessible. Les cases futures ne sont pas jouables ; une réponse tardive explicite sur une case passée non jouée vaut zéro et ne participe pas au score ni aux séries.


The isolated Advent test session has a server-issued generation. A reset rotates it atomically with clearing test answers, streaks, replay and reservation state, and the simulated clock. Personal replay remains scoped to one member and day.

Pour chaque réponse de test, le résultat devient révélable au début du jour suivant à Paris. Le vu est propre au membre et à la réponse ; rejouer crée une nouvelle réponse et un ancien accusé ne marque pas celle-ci comme vue. Les scores révélés comprennent 10 ou 0 points de réponse, un point de participation et deux points par groupe non chevauchant de trois bonnes réponses consécutives ; un jour manqué ne rompt pas la série.

En développement isolé, les flèches changent uniquement la date simulée de l’onglet opérateur, sans effacer les réponses ni modifier la date des autres membres. Une réponse ne redevient visible comme résultat que lorsque la date simulée autorise sa révélation.

### Advent quiz content

The private catalogue is a preparation source; only validated contributions are selected for synchronization. Each character has a stable identity and fixed day, represented by a private reservation independently of its optional quiz. Prepared complete quizzes in the target database are the runtime content. Deletion from a test target removes its selected reservations and preserves assignments in the canonical source.

A prepared quiz identifies a day, a display name, three ordered statements and the index of the false statement, with an optional private portrait reference and explanation. The explanation is disclosed only with an eligible result. Test game state is separate from quiz content. An exceptional edit during play may produce an inconsistent result.

Dans le classement des deux opérateurs vérifiés en développement isolé, toutes les réponses normales enregistrées participent au score courant quelle que soit la date simulée ; les membres ordinaires voient seulement les réponses révélables. Les membres actifs classables sans réponse figurent avec zéro point ; les ex æquo obtiennent le dernier rang de leur groupe, y compris au classement final. Le score personnel des comptes exclus reste visible sans rang.

### Réponses et classement membres Avent

Avant le 1er décembre 2026 à 00 h Europe/Paris, la navigation ordinaire ne révèle pas l’Avent, y compris en cas d’échec réseau ou serveur. Par URL directe, Patrice et Toinou, authentifiés, vérifiés et membres actifs, peuvent prévisualiser les quiz et portraits futurs de production, enregistrer une réponse personnelle et consulter immédiatement leur résultat et son explication. Ces deux testeurs exclus du classement peuvent, après confirmation, effacer leurs propres réponses au jour sélectionné et rejouer ; effacer une réponse efface leurs réponses quotidienne et bonus de ce jour ; les réponses des joueurs classés sont définitives. Ce parcours distinct du mode test ne change ni l’horloge ni l’état des autres ; les contrôles de simulation et de remise à zéro commune restent interdits en production. Les réponses restent privées et les deux comptes sont exclus du classement.


Une seule partie Avent est partagée par les membres dans chaque environnement. La réponse est unique par membre et quiz ; un jour comporte un quiz quotidien et éventuellement un quiz bonus distinct. Une réponse ordinaire est définitive, sans rejeu. Son résultat devient révélable au début du jour suivant à Paris. Le classement ordinaire compte les réponses révélables et les gains attribués ; tous les membres actifs classables sont inclus, même à zéro, avec le dernier rang du groupe en cas d’égalité. Le score d’une ligne membre est le dernier total cumulé de sa chronologie, ou zéro lorsque celle-ci est vide. Une étape peut correspondre à une réponse admissible révélable ou à un gain distinct, notamment l’adoption du portrait ou une compensation exceptionnelle. Elle détaille les points du même calcul que le classement, y compris les cinq points de double participation rattachés au bonus. Une compensation comporte un montant et un motif ; elle ne constitue pas une réponse et ne modifie pas la série. La chronologie ne révèle ni choix sélectionné ni heure de réponse. Les deux identités configurées sont exclues de la liste mais conservent leur score personnel. En développement isolé uniquement, les deux opérateurs vérifiés peuvent rejouer leur propre réponse et réinitialiser explicitement la partie partagée ; leur classement inclut les réponses normales enregistrées, y compris en attente ; les réponses tardives ne comptent pas.

Le calendrier Avent distingue les jours joués, non joués, disponibles, sans contenu et futurs verrouillés. Un cadeau joué reste neutre jusqu’à la révélation autorisée ; ensuite il indique la justesse personnelle, même si le résultat n’a pas encore été vu. Une réponse non enregistrée laisse le cadeau fermé et neutre. Après la fin du jour à Paris, une contribution publiée non jouée peut recevoir une réponse tardive unique, immédiatement révélée et sans point ni effet sur les séries ; le résultat personnel reste propre au membre. Le 25 décembre, le quiz final accepte une grille de huit associations pendant le jour civil à Paris. Une grille définitive est enregistrée par membre et par partie. Le barème progressif attribue respectivement 0, 2, 4, 6, 9, 12, 16, 20 et 25 points pour zéro à huit bonnes paires. Ces points s’ajoutent au score et deviennent révélables le 26 décembre à minuit à Paris. Les compteurs et séries des quiz quotidiens restent calculés sur les jours 1 à 24.

Une participation Externe exige une appartenance active enregistrée dans la troupe Avent et un accès invité accepté et toujours actif dans cette troupe. Les réponses et résultats personnels, y compris les associations de Noël, suivent les mêmes règles temporelles et restent privés. Les réponses des Externes ne contribuent ni aux scores, rangs et départages, ni aux chronologies, au podium, à la course ou aux totaux de votes affichés. L’adoption du portrait avec récompense est réservée aux membres actifs classables ou aux membres exclus par configuration.

### Fermeture quotidienne Avent

La fermeture explicite du parcours est propre à un membre et à une date civile de Paris. Elle est partagée entre ses appareils et empêche l’ouverture automatique pour cette journée ; elle ne supprime ni réponse ni résultat. Une visite sans quiz disponible ne constitue pas une fermeture. Une réponse enregistrée empêche également l’ouverture automatique du jour.


### Première découverte du calendrier

La découverte du calendrier est un état propre à chaque membre, durable et partagé entre ses appareils. Elle résulte exclusivement de l’action explicite d’ouverture du calendrier ; elle est distincte des fermetures quotidiennes et des réponses.

The shared private Advent bucket stores the private preparation catalogue under `catalogue/` and elf images under `portraits/`. Cloud runtime resolves simple database portrait references under `portraits/`; offline uses the local private directory. Environments retain distinct databases. Migration and deployment require separate authorization; existing objects and game state are preserved.

### Préférence et tentative de rappel Avent

L’invitation au palmarès utilise la préférence de rappel Avent. Elle est réservée une seule fois par joueur disposant d’un appareil inscrit et d’un accès actif. La publication du film est vérifiée avant la réservation et avant l’envoi. La réponse aux quiz ne conditionne pas cette invitation.

Le film personnel appartient au titulaire du portrait du cadeau quotidien ou bonus. Chaque titulaire a au plus un film et chaque cadeau a au plus un titulaire. L’accès commence à la date individuelle de publication et expire avec l’accès membre à l’Avent. Le rappel Avent et la présence d’un appareil inscrit conditionnent l’invitation. La consultation est indépendante du rappel et du score.

La préférence de rappel Avent appartient au joueur et est commune à ses appareils. L’autorisation de notification et l’abonnement push sont propres à chaque appareil. Une tentative d’invitation est unique par joueur et par jour de quiz ; elle ne prouve pas la livraison. Elle reste soumise à l’accès Avent actif, à la préférence activée et à l’absence de réponse. Elle ne constitue pas un événement de spectacle ni une réponse au quiz.

La projection fictive du classement en mode test conserve la liste et les exclusions calculées ; ses scores et rangs affichés sont temporaires et ne représentent aucune réponse. Les égalités utilisent le dernier rang du groupe et un compte exclu reste sans rang.

En développement isolé, un testeur vérifié peut ouvrir et répondre à un cadeau futur sans activer le mode test. La confirmation reste neutre et le résultat personnel n’est révélable qu’à minuit Europe/Paris suivant le jour du cadeau ; le mode test explicitement activé peut atteindre cette échéance par sa date simulée. La prévisualisation personnelle de production conserve son résultat immédiat.

### Égalités au classement final Avent

Le palmarès est masqué par défaut. À partir du 26 décembre à minuit à Paris, seul le compte vérifié de Patrice autorisé à la prévisualisation peut publier ou retirer la cérémonie. Le film appartient à la partie courante. Seul Patrice peut lire le brouillon. Une nouvelle version exige une nouvelle prévisualisation. Le retrait coupe les nouveaux accès au film et permet son remplacement.

Le classement final du 26 décembre s’appuie sur le total de points. Les membres à égalité partagent le dernier rang de leur groupe. La chronologie du classement membre suit les mêmes règles de révélation que le total.


### Modification privée des quiz Avent

Patrice et Antoine, membres actifs avec adresse vérifiée, peuvent modifier les trois affirmations ordonnées, leurs récits facultatifs, le choix faux et l’explication d’un quiz existant jusqu’au début de son jour réel à Paris. L’enregistrement est atomique et refuse une version périmée ; il ne modifie ni identité, portrait, réponses ni scores. La base de chaque environnement fait autorité pour le contenu servi. Le catalogue reste une source de préparation privée et peut diverger après une modification : comparer et réconcilier explicitement chaque cible avant de remplacer son contenu, sans publier ni synchroniser une cible non autorisée.

### Quiz bonus Avent

Un jour peut comporter au plus une affectation bonus issue de la réserve privée. Une affectation en préparation contient une identité stable, un nom et un portrait. Elle devient jouable lorsque les trois affirmations et le choix faux sont finalisés. Une affectation en préparation offre cinq points au membre qui répond à temps au quiz quotidien. Le cadeau est enregistré avec cette réponse, sans créer de réponse bonus ni modifier la série. Il compte à la révélation quotidienne. Le même membre ne cumule pas ce cadeau et le supplément de cinq points pour avoir répondu aux deux quiz du même jour. Jusqu’au 25 décembre inclus à Paris, la réponse au quiz quotidien précède celle du bonus. Dès le 26 décembre, les deux quiz sont accessibles dans n’importe quel ordre, sans points. Chaque réponse à temps rapporte un point de participation, dix points si elle est correcte et deux points pour chaque groupe non chevauchant de trois bonnes réponses successives ; le quiz quotidien précède le bonus dans cette série. Lorsque le quiz quotidien et le quiz bonus du même jour ont tous deux reçu une réponse à temps, le résultat du bonus porte cinq points de participation supplémentaires, une seule fois pour ce jour et ce membre. Une mauvaise réponse remet la série à zéro ; une réponse tardive ou absente ne la modifie pas. Chaque résultat est privé et révélable le lendemain à Paris, ou immédiatement sans points pour une réponse tardive. Un cadeau représente le jour et son état visuel suit le quiz quotidien.

## Palmarès final de l’Avent

Une palme distingue une performance calculée sur les réponses quotidiennes données à temps par les membres actifs classables. Les taux de découverte des anecdotes utilisent les répondants de chaque quiz. La plus forte progression compare les nombres de bonnes réponses des jours 1 à 12 et des jours 13 à 24. Dernière minute affiche le temps restant avant minuit pour la réponse gagnante. Ces deux palmes distinguent des joueurs extérieurs au podium. Les égalités partagent une palme et les distinctions sans données suffisantes ne sont pas attribuées.

- **Simple availability (AVAILABILITY):** A participation mode independent of the historical event format. An eligible participant contributes one of three states to turnout estimates (Dispo, Pas dispo, Non renseigné). Self and authorized proxy use the same response record. The collection has no offered role or choice. An organizer can explicitly activate a team with a global positive capacity, keep the same response mode, select distinct eligible available participants and validate the selection using the existing confirmation lifecycle. Collection alone has no assignment or confirmation.
- **Sondage autonome (V2)** : consultation publiée appartenant à une association, avec question, choix locaux ordonnés et identités stables, réponse unique ou multiple, échéance facultative (date et heure de Paris) et clôture. Les administrateurs actifs de l’association disposent des droits de création, de modification et de clôture, avec la convention d’autorité administrateur plateforme existante. Les réponses sont réservées aux adhésions actives hors EXTERNE, et à leur propre titulaire. Une réponse courante non vide par sondage et compte remplace intégralement les choix précédents. Une liste de choix vide efface la réponse personnelle et restaure l’état sans réponse. La conversion ou réattribution d’une adhésion ne transfère aucun vote à un autre compte. Une réponse doit référencer des choix appartenant au sondage et respecter sa cardinalité. L’échéance atteinte ou une clôture manuelle interdit toute écriture de réponse jusqu’à réouverture explicite par un administrateur. La réouverture conserve les réponses et rétablit les droits de réponse, avec une échéance facultative dans le futur. Pendant l’ouverture, un administrateur peut modifier la question, l’échéance, le libellé et l’ordre des choix, et ajouter ou retirer des choix sans vote. Les identités et votes des choix conservés sont stables ; retirer un choix avec votes est interdit. La cardinalité reste fixe après publication. Les membres autorisés consultent les effectifs et les noms des votants par choix dès l’ouverture et après clôture, y compris sans avoir répondu. Seul le titulaire du compte peut écrire sa réponse ; les noms sont liés à l’identité du compte votant, jamais à un contact réattribué. Aucun courriel ni détail d’authentification n’est exposé par le résultat. Aucune identité de rôle, date d’événement, équipe, disponibilité, statistique ou chance de tirage ne dépend d’un sondage autonome. Le module Sondages est un réglage indépendant de l’association, actif par défaut pour les groupes existants et nouveaux. Sa désactivation suspend lecture et écriture des consultations autonomes, projections et accès directs. Elle conserve tous les identifiants, réponses, résultats, audits, dates et états ; la réactivation rétablit les droits selon l’échéance réelle, qui continue de courir.
- **Souhaits par rôle (Stage et Atelier):** mode `SELECTION` avec marqueur `rolePoll` pour la collecte des souhaits par identité de rôle. Le sondage reste autonome tant que `manualSelection` vaut faux. Le passage temporaire en mode informatif conserve le marqueur de sondage, les souhaits, capacités, réponses, affectations, confirmations, retraits et dates de validation ou publication. Pendant la pause, la collecte et les actions et rappels de composition sont suspendus. Réactiver le même mode retrouve les données et le statut précédent, même si la composition était validée. Les rapports historiques conservent les participations. Les réponses et affectations existantes ne sont pas converties entre disponibilité simple et souhaits par rôle. Chaque rôle offert a un besoin positif dans `roleSlots` et une capacité facultative dans `roleCapacities` (absence = sans plafond). Les réponses multiples, refus explicites et effacements utilisent le même enregistrement par personne. Les souhaits ne réservent aucune place. Un souhait créé à la volée possède une identité stable et une portée événement (`wishEventId`) par défaut ; l’ancien contrat de promotion explicite dans le groupe conserve l’identité et les réponses. Dans l’éditeur partagé, l’administrateur autorisé peut ajouter explicitement un nouveau choix au type sélectionné lors de la sauvegarde, avec une capacité propre à chaque offre. Le catalogue de choix réutilisables et les valeurs initiales des types excluent les souhaits ponctuels.
- **Répartition automatique des ateliers :** la commande dans Équipe remplit les places libres du brouillon. Deux rôles alternatifs proposés sont utilisés directement. Si plus de deux rôles hors Coach sont proposés, l’organisateur choisit le périmètre. Chaque volontaire éligible ne peut être retenu qu’une fois dans ce calcul, uniquement sur un créneau souhaité. Les autres rôles restent indépendants et Coach est géré manuellement. Les affectations compatibles avec les souhaits, l’éligibilité, l’unicité et les capacités courantes sont conservées à leur indice et décomptées des places. Les affectations devenues incompatibles, y compris les affectations manuelles, sont libérées et les personnes encore volontaires sont prises en compte dans le calcul selon leurs souhaits restants. Si une personne occupe déjà plusieurs groupes alternatifs compatibles, une seule place est conservée selon l’ordre stable du rôle et de l’indice. Le calcul maximise les affectations sous réserve des places conservées, privilégie les choix uniques, puis équilibre les taux d’occupation quand tous les rôles sont plafonnés ou les effectifs dès qu’un rôle est sans plafond. Le départage des souhaits équivalents est pseudo-aléatoire et stable pour l’événement. Le serveur lit l’état courant et enregistre la répartition sous verrou. La validation explicite reste nécessaire pour la publication et les confirmations.

La première affectation explicite par un organisateur active la sélection manuelle tout en conservant les souhaits et leurs identités. Consulter Équipe ou les candidats ne change pas le mode. Seules les personnes éligibles volontaires pour un rôle peuvent y être affectées, au plus une fois par rôle. Une capacité positive limite les personnes retenues pour ce rôle. Les places inutilisées ne sont jamais à pourvoir. Une composition non vide peut être validée et son état dépend des confirmations des personnes retenues. Un retrait libère une place en conservant les autres affectations. Le rétablissement vérifie à nouveau l’éligibilité et la capacité.

Pour un sondage à souhaits, le renommage conserve l’identité du choix et ses réponses. Un choix ayant des votes ne peut être retiré tant que ces votes existent.
