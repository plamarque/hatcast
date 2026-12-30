# Functional specification (HatCast)

**Location:** Repository root. Functional intent is global; root keeps SPEC easy to find for both humans and agents.

This document defines **what** the system does today and what must remain true. It does not specify implementation order or tasks (see PLAN.md).

---

## Vision (short)

HatCast is a web application for organising improvisation shows: managing **seasons**, **events**, and **players**; letting players indicate **availability**; running a **fair, weighted draw** to form **casts** (who plays for each event); and notifying participants. Data and auth are backed by Firebase (Firestore, Auth, Cloud Functions). The app is a single-page application (Vue 3) with PWA support and optional push notifications.

---

## Client navigation recovery (V2)

In browser tabs and installed PWAs, a recognized lazy-route module-load failure offers a modal recovery action instead of requiring the user to discover a manual refresh. The message is generic: **« Mets HatCast à jour pour continuer. »** The user is warned that unsaved changes may be lost. The primary update action appears on the left and “Plus tard” on the right in one horizontal row, including on mobile. Nothing reloads without confirmation. **« Plus tard »** keeps an already displayed screen; if no usable route has rendered, only update/retry remains available, without dismissal. The root auth entry is a loading redirect, not a safe home fallback.

After confirmation, a worker-controlled client checks for an available or already-known application version before a full-document navigation; an uncontrolled client refreshes directly. The intended same-origin address, query and fragment are preserved. Offline or unconfirmed update checks show retry feedback. Healthy navigation and ordinary application errors do not open this recovery dialog. The mechanism cannot help a client whose application shell never starts, and does not force updates in other working tabs.

---

## Statistiques de saison (V2)

Seuls les événements publiés et non archivés figurent dans les détails, les totaux, les choix de filtres et le CSV, pour les familles de rôles comme pour « Tous rôles confondus ».

À 480 px et moins, Saison → Statistiques montre les sélections par membre en Jeu, Décorum et Bénévolat. La couleur indique la satisfaction des demandes. Le détail de chaque case donne le taux, son niveau, les compteurs et les dates concernées. Le tri initial présente les taux de jeu les plus faibles en premier. Les personnes sans base de calcul apparaissent en dernier.

Le sélecteur Tous rôles confondus utilise le total des activités avec rôles. Les filtres de période et de format sélectionnent les spectacles correspondants. Les membres autorisés peuvent télécharger le CSV de la saison complète depuis la barre d’actions. Sur ordinateur, la grille détaillée reste accessible.

## Compact troupe navigation (V2)

Les administrateurs peuvent choisir un logo pour chaque thème dans Général, puis modifier ou supprimer chaque fichier séparément. HatCast suit le thème du système et utilise le seul logo disponible dans les deux thèmes.


Applications ouvre la grille depuis la barre mobile et le rail ordinateur. Le menu de troupe affiche le nom et le logo ou l’icône de groupe. Il donne accès à Ma troupe. Statistiques ouvre la page de statistiques collectives depuis la grille. Resolve the last accessible remembered troupe, otherwise the newest active membership; within it, use the remembered active accessible season, otherwise the active accessible season with the latest start date. These choices remain browser-local.

Les admins de la troupe et de la plateforme peuvent archiver une saison depuis le menu de sa carte. Une saison archivée disparaît des vues membres, y compris pour les admins, et ses liens ordinaires deviennent inaccessibles. Dans Ma troupe > Spectacles, les admins habilités disposent des sous-onglets Actives et Archives. Dans Archives, ils consultent en lecture seule les événements, les compositions, les participants, les organisateur·ices et l’historique. Réactiver remet la saison dans les vues autorisées et préserve les autres saisons actives.

Dans Ma troupe, la carte de la saison sélectionnée compte les spectacles publiés non archivés accessibles et, parmi eux, ceux dont la composition est validée, y compris si des confirmations restent attendues. Le compteur de personnes reprend les participants de la saison. Dès le premier spectacle publié, la frise présente les dates passées et à venir par mois. Chaque vignette ouvre le spectacle. L’infobulle indique le titre, la date, le statut de la composition et le nombre de participations. Le jour du mois remplace l’image si elle manque.

The home **Accès rapides** section is removed. The troupe page provides direct season and statistics navigation independently of teaser/chart content, keeps season switching for non-archived seasons, and places the other-troupes link near its title when several active troupes exist. Personal **Mes stats**, access rights and the multi-troupe scope of home/agenda remain unchanged.

Le parcours est décrit dans la section Applications et accès à l’Avent.

---

## Home upcoming shows (V2)

The member home displays a stable preview of at most five upcoming shows in chronological order across accessible troupes and seasons, followed by a **Voir plus** link to `/agenda`. The page scrolls naturally when the preview exceeds the viewport; there is no nested scrolling region and the link may appear below the fold. Cards retain their existing layout, complete title, participation controls and event navigation. Resizing does not change the preview count. Home requests a batch of ten upcoming shows from the existing agenda API. The inbox first show remains available while the agenda loads or if that additional request fails. A successful empty agenda response restores the no-upcoming state. Existing empty and no-participation states remain unchanged.

---

## Administration — required capabilities (V2 target)

Normative intent for **administration** flows: **visual design is not prescribed** (Angular Material–typical or equivalent is acceptable). The product **must** expose the following capabilities to users with the appropriate roles (exact labels and routes in DOMAIN / permissions):

**Invitation emails (V2)** — After individual roster or troupe additions and from the active member menu, authorized organizers can explicitly send or resend an email to the recorded address. The link opens the troupe, invited season or event after verified sign-in. A contact alone opens a read-only view of the troupe’s public agenda. An external guest invited only to an event may read it. Submitting availability or responding to a casting requires an active season roster entry and access to that event. Sending never grants access or rolls back an addition. A different account must switch identities. Email/password registration and unverified password sign-in require confirmation via the provider before opening a HatCast session.

**Activity labels (V2).** The nature identified by `TRAINING` is presented as « Atelier » in the French interface, including its standard thumbnail, forms, catalog and agenda cards. The technical identity remains `TRAINING`.

**Group event types (V2).** Group administrators manage an autonomous catalog of event types and default role needs for shows, workshops and training. Announcements do not offer roles. Each event type belongs to one nature; a custom type is optional for announcements, workshops and training. Organizers choose an active type for a new selection event and may adapt the copied needs. Existing event needs remain unchanged when defaults or the chosen type change unless explicitly edited. Archived types remain resolvable on historical events. Nature, type and category are independent. Informational and simple availability events require no custom type.

A group administrator can set the draw default for new shows and reorder the roles processed during a draw. Existing events keep their effective draw rule. Shows without draw retain manual assignment, publication, participation states, categories and statistics, with chance and formula controls unavailable.

The event creation form presents shows first in a single activity selector. With an active show type preselected (Cabaret when available), the organizer can create a draft by entering a title and a date. End time and date, description and applicable ticketing details are optional and directly accessible in the full-page editor. Training, workshops and announcements are informational by default with an optional availability request. Training and workshops use the availability switch. When enabled with no wishes, members answer simple availability. The editor previews Pas dispo and Dispo; as wishes are added, they replace the generic Dispo choice. Adding a choice opens a free-text field. Existing matching choices appear only after typing, with their catalog emoji and a relevant, stable order. Reusable wishes from the chosen type prefill the poll and can be adapted or removed. Organizers can add a wish from the group catalog or create one directly in the event editor, without modifying the type defaults. A new wish belongs to its event unless the organizer explicitly makes it reusable in the group. Role wishes have optional event capacities and do not require selection or confirmation. For non-show activities, an organizer can enable or pause availability collection after creation, including on an already published event. Pausing preserves configured wishes, capacities, answers, assignments, confirmations, withdrawals, validation and publication history, including validated selections. While paused, availability and confirmation actions and related reminders are suspended. Resuming the same mode restores the existing state without revalidation or duplicate confirmation requests. Availability and role participation history remain reportable. Recorded responses and assignments cannot be silently reinterpreted between simple availability and role wishes. Each eligible person contributes a single availability status while each chosen role counts that person in its own pool. A wish does not reserve a place. Renaming an event-local wish preserves its identity and votes. A choice with existing votes can only be removed after those votes have been withdrawn. Group settings show active types by activity, with archives available separately. Archiving requires explicit confirmation identifying the type and its activity. The editor warns about another active type with the same name in that activity and requires confirmation before a change of nature removes default role needs.

**Standalone polls (V2).** Group administrators can publish a poll directly in their association from its Sondages section or the creation menu, independently of any season and of the Spectacles module. A poll has a question, at least two distinct local options, single or multiple choice and an optional deadline with date and time in Europe/Paris. Members with an active group membership, including administrators, can respond, replace or clear their response while open. Each selection change saves immediately; clearing every choice returns the poll to unanswered. Invitees without membership and external contacts cannot vote. An unanswered open poll appears as an action in Accueil. Polls with deadlines also appear in the chronological upcoming timeline in Accueil and in Mon agenda, with their response state visible even after answering. Group filters apply in Mon agenda and a season-specific view excludes standalone deadlines. The same poll is accessible in the association’s list. Administrators can close voting manually and the deadline closes it automatically. An administrator can reopen a closed poll with a new optional deadline, keeping its current responses. Unanswered members regain the pending action. All authorized association members see current results and the names of voters for each choice from publication onward, including after closure. Individual vote records remain writable only by their author. The results count distinct respondents and latest responses, with option percentages based on respondents. While open, administrators can edit the question, deadline and choices, retaining each existing choice identity and its votes. A choice with votes cannot be removed; cardinality stays fixed after publication. Reopening preserves the visible results and the votes. A poll has no event date or participation lifecycle, and existing event surveys and workshop wishes retain their behavior. The independent, association-level Polls module is enabled by default for existing and new groups. Group administrators can disable or enable it in settings. While disabled, standalone poll creation, access, voting, management, tasks and deadline cards are suspended, including direct links and API access. All questions, responses, results, deadlines and closure states are preserved. Re-enabling restores authorized access and the actual poll state, including closure when a deadline elapsed during suspension.

**Notifications des sondages autonomes.** À chaque publication ou réouverture, les membres actifs habilités à répondre et sans réponse reçoivent une invitation, sauf l’auteur de l’action. Les administrateurs peuvent relancer après confirmation depuis la fiche. Le bilan compte les membres encore éligibles et ceux pour lesquels au moins un canal a abouti, même partiellement. Les relances incluent l’auteur sans réponse. Les rappels automatiques suivent les créneaux de 24 heures écoulées depuis l’ouverture, jusqu’à clôture, avec trois créneaux au maximum sans échéance. Une relance manuelle ne modifie pas ce calendrier. Un vote arrête les rappels pour son auteur, son effacement rétablit l’éligibilité. La désactivation du module suspend les envois. Les sondages antérieurs à cette fonctionnalité commencent leur premier cycle automatique à la réouverture.

L’auteur initial et les administrateurs actifs reçoivent une notification par période d’ouverture lorsque tous les membres actifs habilités ont répondu, puis une à la clôture manuelle ou par échéance. Les votes conservés comptent dès la réouverture. Chaque compte est ciblé une seule fois par étape. Les liens ouvrent la fiche et ses résultats. Les préférences par canal distinguent invitations et relances manuelles, relances automatiques et bilans organisateurs. Les deux premières catégories sont activées par défaut, les bilans suivent le réglage initial désactivé des alertes organisateurs.

**Manual workshop selection (V2).** A workshop or training role poll displays the Team tab from the start. The first successful explicit assignment by an organizer activates selection. Opening the tab or consulting candidates keeps the survey independent. Bounded roles display each available place in the shared team grid, and uncapped roles provide an add action. The organizer can assign eligible volunteers to the roles they requested, including Coach and individual sessions. Additional wishes are welcome even when a role is full. Concurrent edits and reinstatements must respect the optional limit for each role. A nonempty selection can be validated with unused capacity. Only selected people enter the usual confirmation flow. Members and authorized organizers acting on their behalf can confirm or decline each assignment. A refusal frees the place for an eligible replacement. Revalidation preserves confirmed assignments. Each request targets a recipient once per validation, naming the role when only one remains pending. The workshop confirmation link opens a pending assignment, if any. Unused capacity creates no vacancy or reminder. Workshops and training expose no draw chances and leave show statistics and draw history unchanged.

**Automatic workshop allocation (V2).** In Team, an organizer can automatically fill the vacant places of alternative workshop or training groups, directly in the editable draft. The standard Coach role remains manual. When exactly two other roles are offered, the command uses both. If more are offered, the organizer chooses the alternatives before running the allocation. The calculation preserves assignments that remain compatible with current wishes, eligibility and limits. It releases incompatible places, including manually assigned ones, and reallocates eligible volunteers within their remaining wishes. It maximizes the number of eligible volunteers receiving one of their wishes subject to the retained assignments, favors single-choice volunteers and balances attendance by capacity, or by headcount if any chosen role is unlimited. Equivalent wishes use a stable event-specific pseudo-random order. Team groups display their own places and occupancy. The organizer is informed of any volunteers without a place and can use the existing slot controls for adjustments. The server checks current rights, wishes, existing assignments and capacities atomically. The usual explicit validation and confirmation workflow remains required.

**Group participation roles (V2).** A troupe administrator can create, rename and archive roles from the group’s own catalog. Existing role identities and offered slots survive those operations. Archived roles cannot be newly offered or increased. Current event and reporting views use the group’s labels and custom role emojis. Custom roles participate in availability, manual assignment, weighted draw and reporting with their own history and the historical draw order followed by stable catalog order. General activity statistics count selections, availability and withdrawals by role and distinct event totals per person, on activities proposing roles. Historical theatre statistics retain their categories and groupings. Global role preferences retain their historical behavior.

1. **Members and troupe baseline roles (V2)** — Troupe administrators manage people linked to the troupe via **`troupe_memberships`**: activation status and **baseline troupe role**. Normative roles: **`MEMBER`**, **`TROUPE_ADMIN`**, **`EXTERNE`** (French UI on **Membres** admin: *Membre*, *Administrateur·ice de troupe*, *Externe* — one role chip dropdown, same control as member ↔ admin promotion). **`MEMBER` ↔ `EXTERNE`** conversion is bidirectional on the **same** membership row; it must preserve **season participation mode** on past seasons and, when converting to externe, let the admin choose treatment of each **active season** roster row (default: *externe saison*). **`TROUPE_ADMIN` → `EXTERNE`** is not direct — demote to **Membre** first (last-active-admin invariant). CSV import and PATCH member must not silently change baseline role to/from **`EXTERNE`**; the dedicated conversion flow applies. **`EXTERNE`** carnet entries require a display name; HatCast account and email are optional. Season/event **organizer delegation** remains separate from baseline role (DOMAIN). See [ADR 0021](docs/adr/0021-troupe-externes-carnet-invitations.md), [ADR 0022](docs/adr/0022-season-participation-mode-role-lifecycle.md).
2. **Spectacles** — manage **spectacles** (events: lifecycle, metadata, attachment to a season) for the relevant scope.
3. **Troupe and seasons** — manage **troupe** identity and **seasons**; **zero or more seasons may be active** within a troupe at the same time — activation and archiving are **explicit** per season (see DOMAIN invariant).

**UX reference (non-pixel):** [_bmad-output/planning-artifacts/ux-design-hatcast-v2.md_ — Admin surfaces (functional scope)](_bmad-output/planning-artifacts/ux-design-hatcast-v2.md#admin-functional-scope).

This section complements the **legacy** admin behaviour described elsewhere in this document (e.g. `/season/:slug/admin`); where they differ, **migration** is handled in PLAN / ARCH for the target stack.

---

## Association and Spectacles module (V2)

- A group created with the Association profile begins with ordinary events. A Troupe de spectacle begins with Spectacles enabled. Existing groups retain their show configuration. A group administrator can switch Spectacles off and on in group settings. The switch controls new show creation and specialized settings; existing shows, public links and commitments keep their effective rules and access permissions.
- Event types with choices belong to ordinary activities and have a free name without a required nature. New ordinary events created in the shared editor use the generic `EVENT` kind; historical activity natures retain their effective behavior. Show formats use the show role catalog. An ordinary event can exist without a custom type; types offer optional defaults. Choices have distinct identities; explicitly reusing a choice keeps that identity with independent capacities in each offer. Renaming or archiving a choice preserves referenced history. Settings list the standard event, ordinary types and categories, with spectacle formats, roles and draw settings revealed by the Spectacles switch.
- Creation starts from the agenda or season menu. An authorized destination offers Événement and, when enabled, Spectacle. The shared full-page editor shows the applicable fields. An ordinary event always has the standard untyped option; when no ordinary type is active the type selector is omitted. Information, simple availability and choice collection are determined by participation. An authorized group administrator can explicitly save a new occurrence choice into the selected type with the same identity and independent capacity.
- The shared availability tab displays distinct counts for available, unavailable and unanswered people for shows and ordinary events, with the existing poll, proxy and response actions. An organizer may explicitly activate a capped team from a published simple availability event and manually select available people. Validation and confirmation follow the existing team workflow. Collection alone creates no selection or confirmation.
- Generated wording uses the group profile and event nature. Common cross-group views use association and event terminology. Personal text, event titles, names, audit snapshots and historical keys are preserved.

## Export calendrier et vérification personnelle (V2)

Sans heure de début, l’export couvre les journées entières du début à la fin incluse. Avec une heure de début, il utilise la fin explicite ou une durée estimée de quatre heures écoulées. Cette estimation ne renseigne pas l’heure de fin dans HatCast. Les anciens événements sans calendrier civil utilisent leur instant de début enregistré.

Quand le début d’un spectacle publié et non archivé change, chaque personne concernée reçoit une demande HatCast pour confirmer à nouveau ses rôles déjà acceptés et soumis à confirmation. Elle peut répondre séparément pour chaque rôle. Si la composition est déverrouillée, les demandes attendent sa validation et concernent uniquement les rôles encore à confirmer. Un changement de fin seul synchronise le calendrier partagé sans notification HatCast supplémentaire.


La vérification Google Agenda est facultative et réservée au membre pour sa propre disponibilité. Elle utilise le même créneau horaire. Sans heure de début ou si le résultat est incertain, elle indique que la disponibilité est indéterminée. Elle ne modifie ni l’agenda ni la réponse HatCast. Le module expérimental Google Agenda est désactivé par défaut dans chaque troupe. Seul un administrateur actif de la troupe peut l’activer et autoriser séparément l’écriture sur les calendriers créés par HatCast. La désactivation bloque la consultation et retire l’autorisation d’écriture locale de la troupe.

Lorsque le partage expérimental est autorisé côté serveur, l’admin actif peut consentir à la création d’un calendrier privé de troupe et à la gestion de ses partages. Chaque membre actif à accès complet choisit de le suivre avec son compte Google vérifié. Les événements publiés et non archivés des saisons conservées y figurent, sans composition ni invitation. Les dates sans heure occupent des journées entières. Le retrait du suivi ou la perte d’accès déclenche la révocation. Un retrait incertain reste signalé à l’admin, qui peut réessayer. La désactivation du module exige le retrait préalable des lecteurs. L’accès en lecture et l’affichage dans Google Agenda sont distincts.

Chaque membre choisit de connecter son agenda principal en lecture. À sa demande, le bouton près de la date indique la progression puis le résultat. En cas de conflit, le titre disponible, les horaires et le chevauchement apparaissent sous la date. Les détails sont réservés au titulaire du compte. Ils restent masqués en saisie pour un tiers.

## Public troupe agendas (V2)

Authorized organizers and administrators confirm the public listing for an eligible draft when opening availability. Opening availability and creating that listing occur together. Troupes without a public agenda continue to open availability internally. For already open shows, the Public / Privé selector can confirm or withdraw public visibility independently of internal availability. It requires a confirmed public title, description, venue and start time. The existing event form presents these fields for confirmation with the event title, venue and time prefilled. The event description is shared by the event form and the public listing; confirming publication saves any change to that same description. Existing published text is retained during the transition. Changes to the internal start time leave the confirmed public time intact.

The anonymous read endpoint resolves a listed, non-demo troupe by slug and exposes only its upcoming shows that are open for availability, explicitly public and unarchived. The response includes the stable show ID and confirmed public details, with both the start and end expressed in Europe/Paris. The end is the confirmed public end when provided, or four elapsed hours after the public start. Composition and ticketing do not affect eligibility. A public entry includes its optional booking URL when set. Withdrawal, archival or return to draft removes a show from the feed. A subsequent listing requires fresh confirmation.

The event editor allows administrators and organizers of the season or show to set, update or clear the optional HTTP or HTTPS booking URL on active draft and published shows. Anyone with access to the show can open its booking link from the expanded information section when a link is set, including for private shows. Updating the URL alone preserves publication, availability and composition and sends no event-change notification. Booking is a show-specific field; other event natures do not display or accept a booking link. Previously stored URLs on other natures are retained but are not exposed.

The feed includes a thumbnail URL. A selected library image or explicit format default takes precedence over inherited artwork. Inherited artwork resolves the existing show override, then the troupe category artwork, then the format default and generic fallback. A named JPEG or PNG upload is saved to the troupe library and selected for the show together. HatCast accepts original JPEG and PNG files up to 25 MB in the thumbnail picker and reduces large images on-device before transfer. Each supported show format has its own default artwork. The picker offers one selectable poster per format and the reusable troupe artwork. The card and picker use images of at most 256 pixels on the longest side. New uploads retain a rendition up to 1080 pixels for distribution, capped at 512 KiB. Renaming a library image keeps all show associations. Anyone with access to the show can view its thumbnail and visibility. Organizers and administrators can change them within their permissions. Public thumbnail access follows public show visibility.

The feed is ordered by public start and ID, with a bounded date window and page size. Cursors are specific to the troupe. Unknown, unlisted and demo troupes return HTTP 404. An empty successful read returns an empty list. A failed read returns an error status. See the [API contract](services/api/openapi/events.yaml).

Members can share an upcoming public show from its event card. The preview uses the public artwork, title, troupe, start time and venue. The device share sheet can send the card as an image with a text message. The message includes the public booking URL when available. The preview offers message copying and image download.

## Season event drafts (V2)

A troupe administrator, platform administrator or organizer of the target season can create a draft with a title and a start date. When creating or editing an internal event, each date shares a row with its optional time. The end date defaults to the start date and can be later. The organizer can enter an end time alone. Venue and description are optional. Dates and times in the internal form use Europe/Paris. An unknown time is distinct from a known midnight. Drafts follow the existing visibility rules. Public listing requires a separate opt-in and its own confirmed metadata.

## Event detail (V2)

The show title remains in the app bar. The card above the tabs shows the title at the top, beside the management menu when available. Next to the thumbnail, the date and time with calendar export appear above the applicable status and visibility tags. The format is available in the expanded details. The venue and details action share the bottom of the card. An inline expandable section retains description, organizers, category, and troupe and season navigation; role needs remain available in Équipe. Dispos and Équipe remain available; Activité retains its existing permission checks. Old Infos links open a valid remaining tab while preserving the other link flags.

Authorized users open a dedicated full-page editor from the event information banner or the season creation action. It resolves the troupe, season and event from the canonical route, preserves the existing field-level permissions, displays the troupe and season context, and returns to the appropriate season or event detail. On wide screens general information and dates/venue are in the left column and relevant participation, details, organizers and publication sections in the right column; mobile uses a single column. Actions remain accessible when scrolling, with the global member navigation temporarily hidden. Leaving with unsaved edits requires confirmation; failed saves retain the editable input. The public listing confirmation remains a separate dialog. A draft event is identified in that banner; authorized users can publish it after confirmation from the card. Administrators and organizers of the event’s season can edit general fields and assign an existing category across that season. Archiving remains a separate permission. Organizer and category administration actions retain their separate existing permissions in that form; organizer additions and removals are saved immediately and are not undone by cancelling other form changes. A composition manager can change the format and template role slots for the event they manage. Mixed requests are checked field by field against the actor’s permissions. Assigned people outside the new role model remain available for reconciliation.

## Flexible event composition (V2 target)

An organizer who can manage an event composition selects its format and template in the unified event edit form, and manages role slots, assignments, and draw in **Équipe**. The event header summarizes the format; role needs are shown in Équipe.

- A format is a starting template. Selecting a different template whose role needs differ requires confirmation before it is applied.
- Applying a template creates missing slots and removes obsolete empty slots. It never silently removes an assigned person: an affected assignment remains organizer-visible as a neutral **Hors modèle** slot until an organizer explicitly changes it.
- An organizer can add a provisional empty slot, choose its role, then assign a person or leave it empty. The persisted role need changes only when a role is chosen.
- Unassigning a person and deleting a structural slot are distinct actions. Deleting an assigned slot requires explicit confirmation.
- After unlock, an explicit deletion of an assigned slot is silent while the draft is edited. If the draft successfully revalidates, the still-removed linked member receives the established removal notification after commit; Hors modèle retention does not notify.
- Member projections, agendas, notifications, and statistics include only slots required by the effective `roleSlots`; organizer-only out-of-template details must not leak.

Exact UI placement, focus behavior, and implementation sequencing are defined by Epic 22 and its UX specification.

---

## Unanswered availability (V2)

On an event’s availability tab, any viewer authorized to read the availability summary can expand a count of participants whose response is not recorded and see their names. The list reflects the current summary; viewing it does not alter responses or send notifications. When no participant is unanswered, the interface makes that state clear.

An organizer eligible to send an availability reminder can use the bell-labelled **Relancer** action beside the list heading. It opens the existing availability reminder dialog; Notifier then opens a confirmation before requesting reminders for all currently eligible unanswered participants. Existing authorization, recipient revalidation, channel preferences and delivery reporting continue to apply; no individual recipient selection is introduced in this entry point.

Les demandes de rappel de disponibilité confirment les personnes retenues après la dernière vérification de leurs réponses, une fois par compte. La confirmation distingue les personnes avec au moins un canal envoyé ou partiellement envoyé des personnes dont la notification n’a pas abouti ; si personne ne reste éligible, elle le précise.

---

## Organizer share and announce (V2 target)

Normative intent for organizers with **`canManageComposition`** (UI chrome in [_ux-design-share-announce-manual-only.md_](_bmad-output/planning-artifacts/ux-design-share-announce-manual-only.md) — story **6.23** ; DOMAIN glossary). Applies to the Angular + Spring V2 stack.

### Purpose

Give organizers **transparent control** over manual event communication: who was **already** reached by HatCast automatic notifications, who **still needs** to be contacted manually, and a **personalized message** to share via **Copier** or **WhatsApp**. The web app does **not** bulk-send notifications from the share dialog (story **6.23**).

### Availability announcement vs reminder (single path)

- **Availability announcement** and **availability reminder** are the **same capability** from the organizer’s perspective: open the share dialog, edit the message, then **Copier** or **WhatsApp**.
- **Reminder** = any **subsequent** outreach of the availability-request family on the same event after at least one prior send of that family (including the automatic notification at publication, when it occurs).
- The product **may** adapt **dialog title** and **default message template** on a reminder so it is clearly a relance, not the first announcement.
- **Automatic send at publication** (`AVAILABILITY_OPENED` when availability opens) is the **first** system-initiated availability notification; it counts toward “already notified” for transparency but does not replace the manual share dialog for custom copy / WhatsApp.

**Recipient sets (decided 2026-06-04):** **Annoncer** = full active season roster; **Relance dispos** = participants with **`unknown`** availability only. Two menu entries (UX D12) — see DOMAIN.md and GET mapping in [_tech-spec-share-announce-transparency-6-17.md_](_bmad-output/planning-artifacts/tech-spec-share-announce-transparency-6-17.md) (API ; UI superseded by **6.23**).

### Other send families (same transparency rules)

Draw share, composition announce, event announce, and availability nudge follow the **same organizer transparency model** for GET `share-recipients`:

- Per-recipient **channel eligibility** (email / push / none → manual contact).
- Per-channel **notified** state when a successful delivery is logged (aggregated in UI as *already notified* vs *to reach*).
- **`lastNotifiedAt`** per channel in API responses — **not displayed** in the share dialog UI (story **6.23**); used for delivery-log semantics only.

### Recipient line (organizer UI — story 6.23)

When GET `share-recipients` succeeds, a **single compact line** appears below Copier / WhatsApp:

- **Given** `alreadyCount > 0` and `toReachCount > 0`, **when** the line is shown, **then** a link-style control shows *N personne(s)* (menu with names) + *déjà notifiées automatiquement. Reste à prévenir :* + name chips.
- **Given** `alreadyCount === 0`, **when** the line is shown, **then** *Reste à prévenir :* + chips only.
- **Given** `toReachCount === 0`, **when** the line is shown, **then** the link + *déjà notifiées automatiquement.* only (no chips).
- **Given** a participant joined the roster **after** an earlier automatic send, **when** the line is shown, **then** they appear in *to reach* until a future HatCast delivery logs them as notified.

### Notified semantics (normative)

- **Already notified** (UI aggregate): `channels.email.notified || channels.push.notified` for the current dialog intent’s mapped delivery-log intents.
- **Notified** on a channel means at least one **`notification_delivery_log`** row for that `(event_id, user_id, channel)` with status **`SENT` or `PARTIAL`** for the notification intent(s) mapped to the current dialog intent — including automatic publication and (when logged) API manual POST sends, not only automatic publication.
- Failed or skipped attempts do **not** count as notified.

### Non-goals (this spec section)

- Exact API intent names, menu labels, or implementation order (PLAN / UX artifacts).
- Bulk **Notifier** button, expansion-panel channel pills, or post-close dispatch snacks in the web UI (removed **6.23**).
- Display of per-channel dates in the share dialog (API retains `lastNotifiedAt`).

**Runtime note:** Web UI keeps **Copier / WhatsApp only** for `draw`, `composition`, and `event`. For `availability_nudge`, **Notifier** opens a confirmation that lists the current unanswered recipients and their eligible email/push channels; the POST revalidates that preview before dispatch. It accepts individual reminder requests, never promises delivery, and never overrides preferences. GET mapping includes `COMPOSITION_SHARED` (draw), `CONFIRMATION_REQUEST` / `RECONFIRMATION_REQUEST` (composition), and `AVAILABILITY_PENDING_REMINDER` (nudge).

---

## Member gender & team parity (V2 target)

Normative intent for **optional member gender** on the account profile and **gender-aware presentation** (V1 parity). Full contract: [_bmad-output/specs/spec-member-gender-parity/SPEC.md_](_bmad-output/specs/spec-member-gender-parity/SPEC.md) + companion [_member-gender.md_](_bmad-output/specs/spec-member-gender-parity/member-gender.md). Stories **2.12–2.12c**, **6.21**, **16.3**; draw factor **19.11** is downstream.

### Purpose

Let members **optionally** declare gender (Homme / Femme / Non précisé) so HatCast can:

1. Show **natural role labels** when gender is known (e.g. Comédienne vs Comédien·ne).
2. Use **distinct fallback avatars** when no custom/Google photo exists.
3. Help organizers see **player-role gender balance** on a composition (informational hint).
4. Optionally expose **season-level aggregate parity** on validated `player` participations.

Gender is **never required**; workflows must not block when unset.

### Profile (member self-service)

- **Given** a signed-in user, **when** they select **À propos** from the user menu, **then** the application information page opens at `/a-propos`, with version, available build metadata, changelog, conditional update check and copyright. The former `/compte/a-propos` URL redirects there.
- **Given** a signed-in user, **when** they edit **Mon compte → Mon profil**, **then** they can set gender to Homme, Femme, or Non précisé (default).
- **Given** gender is saved, **when** the API persists, **then** `users.gender` is `male` | `female` | `non_specified`.
- **Given** gender is unset or Non précisé, **when** role labels render, **then** inclusive middot forms remain (current V2 behaviour).

### Personnes sur le hub troupe

Membres présente les portraits de tous les membres actifs de la troupe, même sans saison. Un portrait ouvre le profil de la saison sélectionnée si la personne y participe et dispose d’un profil. Sinon, il affiche son nom et sa photo. Les invités externes restent limités à leurs saisons. L’administration des membres est réservée aux administrateurs.

### Labels and avatars

- **Given** a participant's gender is known, **when** a role label is shown in dispos, équipe, or confirmation flows, **then** labels follow the V1 gender tables (see companion).
- **Given** no custom or Google avatar, **when** avatar renders, **then** fallback is the display-name initial on a gender tone (purple / orange / grey per `member-gender.md`) — not V1 emoji.

### Composition parity hint (organizer)

- **Given** a composition draft with filled `player` slots, **when** an organizer views the Équipe tab, **then** a **non-blocking** inline summary shows F/M counts among slots with known gender (story **6.21**).
- **Given** imbalance or partial data, **when** the hint is shown, **then** assign, draw, and validate remain allowed.

### Season parity statistics (optional expose)

- **Given** validated compositions in a season, **when** aggregate parity is requested, **then** counts and female share are computed on `player` slots only, excluding `non_specified` from the ratio (story **16.3**).

### Non-goals (this spec section)

- Mandatory gender; admin editing another member's gender (Wave A); blocking on imbalance; draw weighting (**19.11**).

---

## Agenda participation status cell (V2 target)

**Season timeline (V2):** informational activities are published for authorized season members and remain in upcoming lists until their effective end date (Europe/Paris). They have no availability or team action, response task or reminder. Public listing requires separate explicit opt-in and its usual required metadata.

Normative intent for the **right-hand participation cell** on **league workspace Agenda** and **user agenda** (`/agenda`) event cards (`app-agenda-participation-status`). UX reference: [_ux-design-hatcast-v2.md_ § Season calendar](_bmad-output/planning-artifacts/ux-design-hatcast-v2.md#screen-season-calendar), [_ux-design-journey-league-agenda.md_](_bmad-output/planning-artifacts/ux-design-journey-league-agenda.md) Screen 2 & 4, [_ux-design-participation-semantic-colors.md_](_bmad-output/planning-artifacts/ux-design-participation-semantic-colors.md). Covers **FR25**, **FR48**, **UX-DR2**, **UX-DR14**. Implementation companion: [_spec-agenda-participation-status-cell.md_](_bmad-output/implementation-artifacts/spec-agenda-participation-status-cell.md).

### Purpose

Let a signed-in member **act on their participation** from the agenda without opening the event first — same modals as the event detail flows, with **card navigation unchanged** for the rest of the row.

### Data source

- API exposes per-event **`participantFocus`** (`availabilityStatus`, `compositionRoleKey`, `inTeam`, `slotParticipationStatus`) on league event lists and `GET /v1/me/agenda`. See DOMAIN.md § Participant focus summary.
- UI derives the cell from `participantFocus` first; `myAvailabilityStatus` is a fallback when `participantFocus` is absent.

### Cell display priority (normative)

Evaluate in this order (first match wins):

1. **Declined role** — `slotParticipationStatus === declined` and `compositionRoleKey` present → **declined** participation cell (role label + decline gradient), even when `inTeam === false` (slot freed; decline row retained).
2. **In team** — `inTeam === true` and `compositionRoleKey` present → **pending** (⏳) or **selected** (confirmed role) cell per `slotParticipationStatus`.
3. **Availability** — otherwise → **Dispo** / **Pas dispo** / **Non renseigné** from `availabilityStatus`.

### Interactions (upcoming agenda only)

- **Availability cell** (cases 3, editable): tap opens the **availability dialog** (same as quick dispo elsewhere); click **does not** navigate to event detail (`stopPropagation`).
- **Participation cell** (cases 1–2 pending/confirmed, editable on upcoming agenda): tap opens the **participation confirmation dialog** (*Confirmer ma participation* — same modal and API as Équipe tab self-service, **FR25**); click does not navigate to event detail.
- **Declined cell** (case 1): **read-only** on the agenda (no availability edit, no re-open confirmation from the cell — user may still use event Équipe tab or deep links).
- **Historique** (past events): cells are **read-only** (no modals from the cell).
- **Card body** (date, title, badges): tap still opens **event detail** as today.

### After modal close

- **Availability dialog:** optimistic update of `participantFocus.availabilityStatus` / `myAvailabilityStatus` on the row when saved.
- **Participation dialog:** on successful confirm / decline / reset to pending, refresh row state from API (and optimistic `participantFocus` update); **after decline**, the cell must remain **declined** (not revert to availability).

### Acceptance criteria

- **Given** an upcoming agenda row and `participantFocus.availabilityStatus` is `unknown` | `available` | `unavailable` with `inTeam === false` and no declined focus, **when** the member taps the status cell, **then** the availability dialog opens and the event card does not navigate.
- **Given** an upcoming row with `inTeam === true` and `slotParticipationStatus === pending` | `confirmed`, **when** the member taps the status cell, **then** the participation confirmation dialog opens (self mode) and the card does not navigate.
- **Given** the member confirms or declines in that dialog, **when** the dialog closes successfully, **then** the agenda row reflects the new `slotParticipationStatus` (pending → selected, or declined).
- **Given** the member declined participation, **when** the agenda reloads, **then** `participantFocus` shows `inTeam === false`, `slotParticipationStatus === declined`, and `compositionRoleKey` preserved; the cell shows **declined** (not Dispo / Pas dispo).
- **Given** Historique variant, **when** a row shows any participation state, **then** the status cell is not interactive.

### Non-goals

- Proxy confirmation from the agenda (organizers use Équipe tab).
- Opening confirmation while composition is organizer draft (`validatedAt` null) for ordinary members — **409** path unchanged (**FR25**).
- Changing deep-link query params (`showConfirm=true`) — event detail entry points unchanged.

---

## Actors / personas

- **Anonymous visitor:** Can view public content (e.g. landing, help). Cannot access season data that requires auth.
- **Player (participant):** Has a **player** profile linked to a season (via claim or invite). Can set availability per event, view casts, and confirm or decline presence in a cast. May authenticate via email/password, magic link, or Google (observed in `legacy/src/services/firebase.js`, auth flows).
- **Season creator / admin:** Can create and edit a season, its events, and its players; run the draw; announce casts; manage invitations. Access is controlled by Firestore `seasons/{id}/admins` and/or Super Admin (Cloud Function) (observed in `legacy/src/services/permissionService.js`, `main.js` router guard).
- **Super Admin:** Global admin (e.g. for support). Granted via Cloud Function; can access any season admin (observed in `permissionService.js`, `functions/adminFunctions.js`).

---

## Core user journeys (high-level, testable)

1. **View seasons and events:** User opens the app, sees or navigates to a season, sees a list of events and players (grid). No auth required for read in current rules (Firestore read public for seasons and subcollections).
2. **Join a season (player):** User follows a join/invite link (e.g. `/season/:slug/join` or `/accept-invitation`), authenticates if needed, claims or is assigned a player, then can set availability.
3. **Set availability:** Authenticated player selects events and sets availability (e.g. available / unavailable). Data stored in Firestore under the season (e.g. `availability` or player subcollections); observed in `legacy/src/services/storage.js`, `playerAvailabilityService.js`.
4. **Run draw and announce cast:** Season admin runs the selection (weighted random draw based on past participation). System produces a **cast** per event (who is selected). Admin can announce; players can see cast and confirm/decline. Observed in `selectionService.js`, `castService.js`, `chancesService.js`.

**V2 draw engine (Angular + Spring):** Weighted draw semantics, display % (`exactSelectionProbability`), and the **displayed % = draw weights** invariant are defined in [ADR 0019](docs/adr/0019-draw-weight-engine.md) and the normative spec [draw-weight-engine-v1-spec.md](docs/v2/technical/draw-weight-engine-v1-spec.md). This SPEC does not duplicate the formula. Runtime: `AvailabilityChanceCalculator` + `CompositionDrawService`.

**Selection chances:** Before a composition becomes visible, existing chance estimates remain available under the existing access rules. Once published and visible, Dispos presents the dated capture of the role pool before its first selection or the most recent successful draw; a supported reconstruction may be displayed as a capture, with dates from the available evidence. Absent historical values remain distinct from current estimates. A currently eligible person without a captured value may open a clearly labelled current estimate; the interface explains availability after composition when the role-specific history establishes that it followed the capture and validation or publication. A later observed capture takes permanent precedence over a reconstruction. The selected person’s effective step chance remains separate in their selection sheet. Current estimates remain available to organizers when filling an empty place. The capture is preserved across publication, removal and manual replacement. Every successful draw captures a role reference for all people available for that role, including those already assigned elsewhere and those not selected. This complete reference is distinct from the effective chance of an actual draw step, which still applies its exclusions. An unsuccessful draw does not replace the prior capture. Hidden compositions produce no assignment-dependent signal.
5. **Account and auth:** User signs in (email/password, magic link, Google) or uses password reset. Optional: link account to a player (claim), manage preferences. Observed in auth views and `authState.js`, `magicLinks.js`.
6. **Season admin:** Admin opens `/season/:slug/admin`, manages season, events, players, invitations. Guarded by router + permission check (observed in `main.js` router.beforeEach, `permissionService.js`).
7. **Notifications (optional):** Push (FCM) and/or email reminders. User opts in; app writes to `pushQueue` / `reminderQueue`; Cloud Functions process. Observed in `functions/index.js`, `notifications.js`, `reminderService.js`.

**Code references (critical flows):** Draw/selection → [legacy/src/services/selectionService.js](legacy/src/services/selectionService.js), [legacy/src/services/chancesService.js](legacy/src/services/chancesService.js). Cast read/write → [legacy/src/services/castService.js](legacy/src/services/castService.js), [legacy/src/services/storage.js](legacy/src/services/storage.js). Availability → [legacy/src/services/playerAvailabilityService.js](legacy/src/services/playerAvailabilityService.js), [legacy/src/services/storage.js](legacy/src/services/storage.js). Auth → [legacy/src/services/firebase.js](legacy/src/services/firebase.js), [legacy/src/services/authState.js](legacy/src/services/authState.js). Admin guard → [legacy/src/main.js](legacy/src/main.js) (router.beforeEach), [legacy/src/services/permissionService.js](legacy/src/services/permissionService.js).

---

## Non-functional constraints (observed)

- **Online-first:** App assumes network; Firestore has offline cache but critical flows (auth, draw, admin) expect connectivity. No hard offline-only mode specified in code.
- **Hosting:** Deployed to Firebase Hosting (production and staging targets); build is static `dist` from Vite (see `firebase.json`, CI workflows).
- **Devices:** Responsive UI; mobile and desktop. PWA install supported (manifest, service worker in `legacy/src/service-worker.js`, [`legacy/vite.config.js`](legacy/vite.config.js)).
- **Environment:** Multiple Firestore databases (default, staging, development) and env-specific config via `configService.js` (hostname and env vars).
- **Language:** UI and docs are primarily French (observed in labels, routes, and existing docs).

---

## Scope (MoSCoW, from what exists)

**Must have (in use today):**

- Seasons, events, players; availability per player/event; weighted draw; casts and cast status (pending/confirmed/declined).
- **Event-details Availability tab (Disponibilités):** When the list of players is shown (all players or grouped by role), the availability status cell is not displayed. The availability-choices popup is opened by clicking the player row (name, avatar, or the full highlighted box). Clicking the chance-percentage numbers (in the by-role view) opens the chance-detail popup(s) only, not the availability popup.
- Auth (email/password, magic link, Google); password reset; season join and accept invitation; player claim.
- Season admin (CRUD season, events, players; run draw; invitations); access control via admins + Super Admin.
- Firestore persistence with current security rules; multi-database support for environments.
- Audit trail of significant actions (e.g. via Firestore triggers and `auditClient.js`).
- Responsive web UI; PWA (install, service worker, manifest).
- **Participant and event selectors (multi-select):** Header dropdowns filter the displayed participants and events. Clic sur une ligne = sélection simple immédiate + fermeture. Cases à cocher (à droite de chaque ligne) permettent la multi-sélection : cocher plusieurs participants ou spectacles, fermer la popup → affichage filtré à ceux cochés. L'entrée « Tous » a une case pour tout cocher/décocher ; son clic sur la ligne garde le comportement actuel (fermeture + afficher tous). Code : [PlayerSelectorModal.vue](legacy/src/components/PlayerSelectorModal.vue), [EventSelectorModal.vue](legacy/src/components/EventSelectorModal.vue), [ViewHeader.vue](legacy/src/components/ViewHeader.vue).
- **Event “past” for UI filters and styling:** The event date is a calendar day (typically `YYYY-MM-DD` from the date picker). An event is treated as **past** (hidden when “past” is off, ⏰ styling, etc.) only **after the end of that calendar day in `Europe/Paris`**, not immediately after UTC midnight of the stored date. Implementation: [eventPastParis.js](legacy/src/utils/eventPastParis.js).

**Should have (present in codebase):**

- Push notifications (FCM) and reminder queue (email).
- Magic links and account-related flows.
- Navigation/preference tracking (e.g. `userNavigation`).
- Player protection (e.g. lock player to account).

**Could have / minimal presence:**

- GitHub Pages deploy (workflow exists but secondary to Firebase Hosting).
- Optional features (e.g. filters, scroll behaviour) documented in `docs/v1/user/`.

**Won't (out of scope for this spec):**

- Features not present in the repo or explicitly requested. No inference of future product roadmap.

---

## Recorded slices (planned capabilities)

The legacy event-detail descriptions in this section refer to V1; the V2 contract is specified under **Event detail (V2)** above.

Slices below describe desired behaviour to be implemented later. Implementation order and tasks will be defined in PLAN.md when a slice is scheduled.

- **Event details as full screen (canonical URL)**
  - Event details are shown as a **full screen** (not a modal), at the canonical URL `/season/:slug/event/:eventId`. Layout: same as the grid (header, content, footer). Header in “event mode”: back chevron goes to the season; icon and title are the event’s; admin and account actions unchanged.
  - **All links that lead to an event** (emails, push notifications, WhatsApp-shared messages, calendar links, in-app share, Cloud Functions sending reminders or cast notifications) **must use this URL format**. No backward compatibility for the old query format (`?event=...&modal=event_details`); old links may redirect to the canonical URL.
  - **Query parameters** on the event page preserve behaviour: e.g. `tab=compo`, `showConfirm=true`, `showAvailability=true`, `notificationSuccess=1` (+ email, playerName, eventId), and any `action` used by magic links or reminders. The event screen reads these and opens the right tab or modal as today.
  - **Full specification:** See the dedicated section « Event details as full screen » below in this document.

- **Event-details tabs – Info as first tab**
  - The content currently shown in the collapsible "details" block (date, location, description, map, add-to-calendar, navigation links) becomes the content of the **first tab**, labeled **Infos**. The Infos tab presents this in **three stacked sections** (Description, Date, Lieu with map), same layout on mobile and desktop. Tabs are displayed as centered pill-style buttons (aligned with the main view switcher and Tous/Moi availability selector).
  - The event-details view has **three tabs**, labeled in the UI: (1) **Infos** (first), (2) **Dispos**, (3) **Équipe**. The Équipe tab is always visible for logged-in users; when there is no draw yet it shows an empty state (e.g. “Aucun tirage pour le moment”). URL and code use `tab=info`, `tab=team`, `tab=compo`.
  - **Default tab:** When opening the event-details modal **without** a tab specified in the URL, the **first tab (Infos)** is displayed.
  - **URL parameter:** A query parameter (e.g. `tab`) allows opening a specific tab when opening event details via URL (e.g. `tab=info`, `tab=team`, `tab=compo`), so deep links can target Infos, Dispos, or Équipe.
  - No other change to existing behaviour (availability popup, composition display, permissions) is specified by this slice.
  - **Code reference:** Event-details tabs UI → [legacy/src/components/GridBoard.vue](legacy/src/components/GridBoard.vue).

- **Inline composition in event-details Composition tab (no separate popup)**
  - Composition management is done **only** in the **Composition** tab of the event-details modal. There is **no separate composition popup** (SelectionModal is no longer opened as an overlay).
  - The Composition tab is **always available** in event details for the event (e.g. always show the tab, including when there is no cast yet), so users can run a draw or view empty state from the tab. Visibility of the tab may still depend on user role or context where event details are shown (e.g. logged-in only, as today for the tabs block).
  - The Composition tab contains **all** composition features that currently exist in the composition popup: run draw (Tirage), simulations (Simuler + algorithm choice), validate (Valider), unlock (Déverrouiller), announce (Annoncer la compo), send via WhatsApp (Envoyer), reset (Effacer), fill cast (Remplir), manual slot edit, declined-players handling, status badges, PIN when required, and opening of EventAnnounceModal / DrawAnnounceModal / HowItWorks as needed. Same permission and state rules apply (e.g. `canManageCompositionValue`, `canCasterEditManually`, confirmation/organizer state).
  - **Consecutive-show warning (organizer UX, Story 6.20):** When an organizer assigns or draws a participant into a slot, a **non-blocking inline hint** on that slot warns if they already held the **same role** on either the **immediately preceding validated show across all categories** or the **immediately preceding validated show in the same category**, independently (see DOMAIN.md). Members do not see this hint.
  - **Immediate replay draw factor (Story 19.9, optional):** When enabled in a custom draw formula (not in production DEFAULT until **19.16**), the draw may **exclude or heavily penalize** candidates who held the **same role** on the immediate validated predecessor in the same compartment — same-category comparison only, affecting **weights** rather than warnings (manual assign still allowed). See DOMAIN.md and [draw-weight-engine-v1-spec.md](docs/v2/technical/draw-weight-engine-v1-spec.md).
  - **Role request aspiration bonus (Story 19.10, optional):** When enabled in a custom draw formula (not in production DEFAULT until **19.16**), the draw **boosts** candidates who repeatedly declared availability for a role on past **validated** shows in the same season/compartment without ever being **selected** for that role (`unfulfilledRoleRequestCount`). Bonus only — no malus for frequent requesters. See DOMAIN.md and [draw-weight-engine-v1-spec.md](docs/v2/technical/draw-weight-engine-v1-spec.md).
  - **Multi-role on same event (organizer UX):** When a participant holds **more than one role** on the **current** event (typically via manual assign per FR21), a **non-blocking inline hint** on each affected slot lists the **other** role(s) on that event (see DOMAIN.md). Members do not see this hint. Assign, draw, and validate remain allowed.
  - **Auto-draw cross-role rule:** A weighted draw must **never** assign the same participant to two roles on one event. Pre-existing assignees on the draft composition count toward cross-role exclusion before roles are processed in priority order (see DOMAIN.md and [draw-weight-engine-v1-spec.md](docs/v2/technical/draw-weight-engine-v1-spec.md)).
  - **Gender parity hint (organizer UX, Story 6.21):** A **non-blocking** summary of female/male counts among filled **`player`** slots with known gender (see SPEC § Member gender & team parity). Distinct from consecutive-show warning.
  - **Composition validate & unlock participation (V2, FR23):** **Unlock** clears structural validation only — assignees and each slot's participation status are **preserved**. **Validate** (first or revalidate) sets **non-`confirmed`** assignees to `pending` before notification dispatch; **`confirmed`** slots stay confirmed and are excluded from `CONFIRMATION_REQUEST` / `RECONFIRMATION_REQUEST`. Organizer **proxy** in organizer draft may update status without notification until validate. See DOMAIN.md and [`spec-composition-unlock-preserve-confirmations.md`](_bmad-output/implementation-artifacts/spec-composition-unlock-preserve-confirmations.md).
  - **Composition organizer draft zone (V2 UX):** While composition is organizer draft, orga/admin see a **violet draft zone** inside the **Équipe** tab (not global event chrome) with chip *Brouillon* and coordination copy; **Partager** and **Tirer au sort** remain available, while **Publier** replaces **Valider**. **Publier** validates the composition then opens the existing *Annoncer la compo* dialog; dismissing that dialog keeps the composition validated and leaves **Annoncer la compo** available for later use. See [_ux-design-hatcast-v2.md_ § Pattern: Composition organizer draft zone](_bmad-output/planning-artifacts/ux-design-hatcast-v2.md#pattern-composition-organizer-draft-zone).
  - **Composition actions** (Tirage, Simuler, Publier, Déverrouiller, Annoncer, Effacer, Remplir, Envoyer, clear slot) are visible and usable only for users who can manage composition (Super Admin, Season Admin, Event Admin, or Caster). **Manual selection** (click on an empty slot to choose a player) is reserved for **administrators only** (Season Admin, Event Admin, Super Admin); casters cannot fill slots manually.
  - Slot click in the Composition tab continues to open the confirmation flow (confirm/decline) for the selected player as today; no change to that behaviour.
  - Entry points that previously opened a composition popup now open or focus **event details with the Composition tab selected**: on the full-screen event view there is no footer "Composition Équipe" button — users open the Composition tab via the **Équipe** tab; TimelineView and similar triggers open event details on the Composition tab; URL `modal=selection` is treated like opening event details with `tab=compo`. No separate modal layer for composition.
  - User experience is a single place (event details) with one tab (Composition) where users see and perform only the actions their permissions allow.

### Draw formulas & policies (Wave D, Story 19.15)

- Troupe admins maintain a **catalogue of draw formulas** (ordered factor recipes). **Draw policies** define which formula applies per event category (`event.category` slug — **17.7**). Troupe policy is the **default for all seasons**; each season may adopt its **own complete policy** that **replaces** the troupe policy for that season.
- **Factor coefficients:** Troupe admins may tune **factor coefficients** (intensity per criterion — malus/bonus params), not only enable/disable toggles; normative param catalogue in [draw-formulas-policies-spec.md § Factor catalogue](docs/v2/technical/draw-formulas-policies-spec.md#factor-catalogue) (**19.19a**); runtime **19.19b**, admin UI **19.19c**.
- **Resolution:** season policy → troupe policy → **implicit MVP default** (`CHOICE` among all published formulas + system V1 recipe, always including system V1 even when equivalent published entries exist).
- **Effective formula in Équipe UI (19.21, PO 2026-06-19):** Server applies **`effectiveFormulaId` by default** — **no** bandeau, chip, or pre-draw dialog. **`MANDATORY`** or **CHOICE with one** allowed formula → **no** formula control on Équipe. **`CHOICE` with ≥2** allowed formulas → optional change **only** in the existing **`more_vert`** overflow menu (section « Formule de tirage »). **Tirer au sort** is immediate; client sends `formulaId` matching the session selection. **`%` and breakdown follow `selectedFormulaId`** (**OQ-19-04** — runtime **19.18**). UX authority: [_ux-design-orga-formula-choice-19-21.md](_bmad-output/planning-artifacts/ux-design-orga-formula-choice-19-21.md). No per-event **policy** row — only session-scoped formula selection.
- **Fallback:** If a referenced formula becomes unavailable, another active formula takes over; **≥1 usable formula** always (system V1 counts). Formula + policy context **traced on draw** (snapshots **19.22**, audit journal).
- **Troupe admins** configure policies (**19.18** / UI **19.20** later); season organizers consume effective rules; formula change at draw is rare and optional in UI when ≥2 formulas allowed.
- **Policy ≠ factor:** e.g. a season rule may **mandate** a gender-parity formula for `match` events while factor **19.11** remains unshipped — the formula slot documents intent; factor math stays in the weight engine spec.
- Normative contract: [draw-formulas-policies-spec.md](docs/v2/technical/draw-formulas-policies-spec.md) + [ADR 0019](docs/adr/0019-draw-weight-engine.md); this SPEC does not duplicate factor math or full JSON schemas.

- **Slot click in composition (Composition tab) for participation confirmation**
  - In the **Composition tab** of event details (inline composition UI), clicking on a filled slot (a person in the composition) opens the **participation confirmation** popup.
  - **Permissions:** An **administrator** (e.g. can edit the event) can open the confirmation popup for any slot (to confirm, decline, or set to pending for any player). The **concerned player** can open it only for **their own** slot (to confirm or decline their own participation). Other users do not open the popup (or see an error if they try).
  - Behaviour and UI of the confirmation popup are unchanged (confirm / decline / pending); the entry point is slot click in the Composition tab.

- **Event-details Équipe tab – compact layout on mobile**
  - In the event-details **Équipe** (Composition) tab, the list of composition slots is displayed in a **more compact layout on mobile**: **two slots per line** instead of one slot per line.
  - Behaviour and information shown for each slot are unchanged (avatar, player name, role, status, click for confirmation, etc.). Only the grid/layout is adjusted so that on small viewports (mobile), two slots sit side by side per row, similar to the Dispos tab.
  - Reference: the Dispos tab already uses this pattern in `EventRoleGroupingView` (e.g. `grid-cols-2` at base); the Composition slots grid in GridBoard currently uses `grid-cols-1` for the smallest breakpoint.

- **Event-details Équipe tab – message déclinés compact et liste sur demande**
  - In the event-details **Équipe** (Composition) tab, do **not** display a large always-visible message or "Personnes ayant décliné" block. **Evolution:** Show a **compact clickable badge** just below the composition slots that indicates how many people have declined (e.g. "4 personnes ont décliné" or "1 personne a décliné"). When the user **clicks** the badge, the "Personnes ayant décliné" section (heading, subtitle, list with avatars, roles, "Remettre en composition" where applicable) is shown below; clicking the badge again (or an equivalent control) closes it. The badge is the only always-visible element for declined; the list is on demand. Scope and display conditions unchanged (composition validated, declined players, empty slots where relevant); no change to business behaviour. Code reference: [SelectionModal.vue](legacy/src/components/SelectionModal.vue) (inline in Équipe tab via [GridBoard.vue](legacy/src/components/GridBoard.vue)).

- **Composition status messages (Équipe tab)**
  - In the Composition tab, a **status badge** and a **hint message** indicate the current composition state. The displayed status is one of six; the **order of evaluation** matters (first matching condition wins).
  - **Definitions (logical conditions):** *hasSelection* — at least one player in the composition. *hasEmptySlots* — at least one slot has no player. *hasDeclinedPlayersInSlots* — at least one slot is filled by a player whose status is declined. *allFilledSlotsConfirmedLocally* — composition is validated by the organizer, there are no empty slots, and every filled slot has player status confirmed (derived from cast data). *isSelectionConfirmedByOrganizer* — the composition has been locked/validated by the organizer.
  - **Status table (evaluation order):** (1) **À composer** — no player in composition. (2) **Équipe complète** — validated, no empty slots, no declined in slots, all filled slots confirmed. (3) **À compléter** — validated and at least one empty slot. (4) **À vérifier** — validated and at least one slot has a declined player (and no empty slots). (5) **Confirmations en cours** — validated, no empty slots, no declined in slots, not all confirmed. (6) **En préparation** — has selection but not validated (message differs for managers vs non-managers).
  - **Priority rule:** If there is any empty slot, the status is À compléter (evaluated before À vérifier).
  - **Full message strings and source of truth:** See [docs/v1/technical/composition-status-messages.md](docs/v1/technical/composition-status-messages.md). Implementation: [SelectionModal.vue](legacy/src/components/SelectionModal.vue) (`compositionStatus` computed).

- **Composition history statistics – selected vs available (Play, Decorum, Volunteer)**
  - In the **composition history view** (CastsView: table of players × events with optional stats columns), the **Play (Jeu)**, **Decorum**, and **Volunteer** stats columns today show only the **number of times** the player was selected in each category.
  - **Evolution:** Each of these columns will also show the **number of times the player was available** for that category, in the form **selected/available** (e.g. `2/7`). Example: "2/7" = selected twice out of 7 times they were available for play.
  - **Optional:** When space allows, display below the fraction a **rounded percentage** (e.g. ~29%) so users can compare how often expectations (game, decorum, or volunteer) were met relative to availability.
  - **Denominator (available):** For each category, "available" is the number of (non-archived) events where the player had indicated availability for that category: for **Play**, availability for role `player`; for **Decorum**, availability for at least one of mc, dj, referee, assistant_referee, coach; for **Volunteer**, availability for role `volunteer`. Event scope (e.g. only events with a confirmed cast, or all non-archived) must align with the current selection-count scope when implemented.
  - **CSV export (composition history):** The **Exporter** button in CastsView downloads a CSV aligned with the on-screen stats and event grid. **Annual stats columns** and **month columns** use `selections/available (rounded %)` when the player had at least one availability in that category (e.g. `2/7 (29%)`); empty when both counts are zero. **Per-event columns** show the full role label when the player was selected; otherwise `Dispo (J, DJ, MC, …)` with role abbreviations (distinct from selection labels: J=Joueur, A=Arbitre, AA=Assistant arbitre, B=Bénévole, C=Coach, L=Lumière, R=Régisseur, etc. — see `ROLE_EXPORT_ABBREVIATIONS` in [legacy/src/services/storage.js](legacy/src/services/storage.js)) when the player declared availability (including past events and confirmed casts where the grid shows `-`); `Décliné (MC, …)` when the player declined a proposed role (from `cast.declined`, same abbreviations); `Non dispo`; or `-` when not answered.
  - **Code reference:** Stats table and `calculatePlayerRoleStats` → [legacy/src/components/CastsView.vue](legacy/src/components/CastsView.vue). Availability and roles → [legacy/src/services/playerAvailabilityService.js](legacy/src/services/playerAvailabilityService.js). Export: `exportToExcel` in CastsView.

- **Composition history – availability cells with role emojis (upcoming events)**
  - In the **composition history view** (CastsView), the **availability cells** for **upcoming events** ("Spectacle à venir") currently show dispos in a **purely textual** summary: e.g. "Dispo pour : Bénévole (34%), Assistant.e (11%), Régisseur.euse (33%)" (role labels and percentages).
  - **Evolution:** Use a **mix of text and emojis**. For each role, display the **emoji** that corresponds to that role (e.g. 🎭 for player, 🤝 for volunteer, 🎤 for MC, 🎧 for DJ, etc.) instead of the full role label in text; keep the **percentages** (chances). The result is more **compact**, **easier to read**, and **visually recognizable** while still showing availability roles and percentages.
  - Exact format (e.g. "Dispo pour : 🤝 34% 💁 11% 🎬 33%" or emoji + short label where space allows) and accessibility (tooltip with role names) to be defined at implementation time; the intent is a more visual and compact display than the current all-text line.
  - **Code reference:** Availability cell content for roles and chances → [legacy/src/components/SelectionCell.vue](legacy/src/components/SelectionCell.vue) (block "Dispo pour :" with `rolesAndChances`). Role → emoji mapping → [legacy/src/services/storage.js](legacy/src/services/storage.js) (`ROLE_EMOJIS`).

---

## Event details as full screen (legacy V1 specification)

This legacy V1 section does not describe the V2 event-detail layout or routes.

This section specifies the **event details as full screen** slice in full. It describes required behaviour and contracts so that a future development plan can be derived without ambiguity. Implementation order is not defined here (see PLAN.md when the slice is scheduled).

### Purpose and scope

- **Goal:** Replace the current event-details **modal** (popup) with a **full-screen view** at a stable, shareable URL. The same content is shown in-page, with the same global layout as the season grid (header above, footer below). Users and notifications can link directly to an event.
- **Scope:** Route and URL contract; layout and header behaviour; content and entry points; all producers of event links (in-app, email, push, WhatsApp, calendar, Cloud Functions). **No backward compatibility** for the old URL form (`?event=...&modal=event_details`); old links may redirect to the new URL.

### Route and URL contract

- **Canonical path:** `/season/:slug/event/:eventId` (path only; no required query).
- **Optional query parameters** (semantics the event screen must honour):
  - `tab=compo` — open or focus the Composition tab.
  - `tab=team` (or equivalent) — open or focus the Disponibilités tab.
  - `showConfirm=true` — when used with composition context: open or emphasise the participation confirmation flow (e.g. for “Confirmer ma participation” links in emails/WhatsApp).
  - `showAvailability=true` — open or focus the Disponibilités tab and/or availability entry (e.g. from magic link or reminder).
  - `notificationSuccess=1`, `email`, `playerName`, `eventId` — show the existing “notification activated” success toast when present.
  - `action=desist&player=...` — if used by reminder or magic flows: handle as specified for that flow (e.g. open event and optionally prefill or open desist action).
- **Redirection:** If the user reaches `/season/:slug` with `?event=:id&modal=event_details` (or equivalent old form), the app must redirect to `/season/:slug/event/:id`, preserving any other query parameters that still apply.

### Screen layout

- **Structure:** Same as the season grid: one **header** (sticky or fixed as today), one **main content** area (event details), one **footer** (same AppFooter as on the grid). No overlay or modal chrome around the event content.
- **Header in “event mode”** (when the active route is the event screen):
  - **Back control (chevron):** Navigates to the **season** (`/season/:slug`), not to the seasons list. One level up in hierarchy.
  - **Left area (icon):** Shows the **event type icon** (same semantic as the current event-type badge in the modal), not the season logo. Optional: click may navigate to season or do nothing; product decision.
  - **Center (title):** Shows the **event title**, not the season name.
  - **Right area:** Unchanged — for admins, the administration entry; for all users, the account/profile entry (same as on the season grid).
- **Header when not on event route:** Unchanged — current SeasonHeader behaviour (back to seasons list, season logo, season name).

### Content of the event screen

- **Content:** The same functional content as the current event-details **modal** (event title and icon in the header only — not duplicated in the main area; status badge and event actions menu (three-dots: Share, Notifications, Announce, Edit, Archive, Delete) in the **Infos** tab only; date/location, description, add-to-calendar, maps in Infos; tabs Infos / Dispos / Équipe; composition or EventRoleGroupingView in Équipe/Dispos). No modal chrome: full-width black content area, no close button in content (back is in header).
- **Primary actions:** Back chevron in the header navigates to the season (`/season/:slug`). There is no "Fermer" button in the event content. Composition is reached only via the **Équipe** tab (no footer "Composition Équipe" button on the full-screen event view).
- **Tabs and focus:** On load, the active tab and any auto-opened modal (e.g. confirmation) must respect the URL query parameters above.

### Entry points (opening event details)

- **In-app:** Any action that currently opens the event-details **modal** (e.g. click on an event in grid/timeline/events list, “See event” from player modal, “Open event” from admin) must instead **navigate** to `/season/:slug/event/:eventId`, with optional query (e.g. `tab=compo`, `showAvailability=true`) when the current UX expects a specific tab or state.
- **Direct link / share:** Copy-link and share actions must produce the canonical URL (with optional query). No production of the old `?event=...&modal=event_details` form.

### Links sent externally (emails, push, WhatsApp, calendar, Cloud Functions)

- **Requirement:** Every link that is intended to bring the user **directly to an event** must use the canonical form `{origin}/season/{slug}/event/{eventId}` and may append any of the query parameters defined above so that behaviour (tab, confirmation, availability) is preserved.
- **Channels to cover:**
  - **Email:** Availability request, reminder, cast/selection notification, confirmed-team notification, notification activation, and any other email that contains an event link. Templates receive `eventUrl` (and where relevant `confirmUrl`) from callers; callers must pass the canonical URL (and e.g. `confirmUrl` = event URL + `?tab=compo&showConfirm=true`).
  - **Push notifications (FCM):** Payloads that include a URL for the event must use the canonical URL (and query if needed). Decast or other “no” flows that today use a different URL (e.g. magic) remain valid; only the “main” event link must be canonical.
  - **WhatsApp (and copy-paste) messages:** The pre-filled message (event announcement, availability, cast, confirmed team) must include the canonical event URL; “Confirmer” links must use the event URL with `?tab=compo&showConfirm=true` (or equivalent).
  - **Calendar (Google, Outlook, Apple):** The “details” or “more info” link in the added calendar event must point to the canonical event URL.
  - **Cloud Functions:** Any function that sends email, push, or other notification containing an event link (e.g. reminders, availability reminders, cast notifications) must build the URL as `{baseUrl}/season/{slug}/event/{eventId}` (and add query when the template expects it). No use of the old query-based form for the main event link.
- **Inventory for implementation:** The following areas produce or consume event URLs and must be updated to emit or handle only the new form: GridBoard (share/copy, open-details), MessagePreview (eventDirectLink, confirmUrl, WhatsApp text), SeasonAdminPage (open event), PlayerModal (link to event), emailService (eventUrl, directConfirmUrl, noUrl for push if applicable), calendarService (event link in description), MagicLink (redirect after magic flow), notificationActivation, notificationsService; and in Cloud Functions: `functions/index.js` (reminders, availability reminders, any email/push that includes eventUrl), with templates in `functions/emailTemplates.js` receiving the new URL from callers.

### Acceptance criteria (event details as full screen)

- **Given** a valid season slug and event id, **when** the user opens `/season/:slug/event/:eventId`, **then** the event details are shown in a full screen (header + content + footer), with no modal overlay; the header shows event icon and title, and the back chevron goes to the season.
- **Given** the same URL with `tab=compo` (or `showConfirm=true`), **when** the page loads, **then** the Composition tab is active (and the confirmation flow is opened or emphasised if `showConfirm=true`).
- **Given** the same URL with `showAvailability=true`, **when** the page loads, **then** the Disponibilités tab or availability entry is focused as specified by current modal behaviour.
- **Given** any email or push notification that contains a link to an event, **when** the user follows that link, **then** the link is of the form `/season/:slug/event/:eventId` (and optional query) and the user lands on the event screen with the correct tab/state.
- **Given** a user on the season grid or timeline, **when** they click to open an event’s details, **then** the app navigates to `/season/:slug/event/:eventId` (no modal).
- **Given** the user is on the event screen, **when** they click the back chevron in the header, **then** they are taken to `/season/:slug`.

---

## Acceptance criteria (critical flows, Given/When/Then style)

**AC1 – Home and season access**

- **Given** the app is deployed and reachable, **when** a user opens `/`, **then** the app loads and the user can navigate (e.g. to seasons or help) without error.
- **Given** a valid season slug, **when** a user opens `/season/:slug`, **then** the season grid (events, players) is visible according to Firestore rules (public read in current rules).

**AC2 – Admin guard**

- **Given** a user is not authenticated, **when** they request `/season/:slug/admin`, **then** they are redirected to 404 (or equivalent) and do not see admin data (observed in `main.js` router guard).
- **Given** a user is authenticated but not admin for that season and not Super Admin, **when** they request `/season/:slug/admin`, **then** they are redirected to 404 (or equivalent).

**AC3 – Draw and cast**

- **Given** a season has events and players with availability, **when** an admin runs the selection (draw), **then** a cast is produced per event and stored (e.g. in `casts` subcollection); players can see and update their cast status (confirm/decline).

**AC4 – Auth**

- **Given** valid credentials (or magic link), **when** the user signs in, **then** they are authenticated and can access auth-only features (e.g. set availability, admin if permitted).

---

## OPEN QUESTIONS + ASSUMPTIONS

- **ASSUMPTION:** "Super Admin" is determined server-side (e.g. Cloud Function or stored list); the exact list and lifecycle are not fully inferred from repo scan.
- **OPEN QUESTION:** Intended behaviour when Firestore is unreachable (e.g. full offline) for draw and admin is not specified.
- **ASSUMPTION:** Current Firestore rules (public read on seasons and subcollections) are intentional for "view seasons and events" without login; any lock-down would be a product/security decision.
- **OPEN QUESTION:** Whether GitHub Pages is still a supported deploy target or legacy; deployment authority is Firebase Hosting per CI and firebase.json.
- **Resolved (2026-06-04):** Availability reminder audience = non-responders (`unknown`) only; announcement = full roster — see DOMAIN.md and tech spec **6.17**.
- **ASSUMPTION (V2 share/announce):** Multiple organizers on the same event share the same visibility into delivery log / last-send state; no per-organizer private send history.

## V2 — Saisie de disponibilité depuis les cartes événement

Sur la fiche du spectacle, le cartouche présente le titre, la date, la fin éventuelle, le statut et le lieu renseigné. Le chevron déplie les informations complémentaires. Le cadenas indique une fiche privée. Un spectacle public à venir qui peut être partagé propose le partage direct. Les personnes habilitées gèrent sa diffusion publique depuis le menu des actions, et les organisateur·ices et la catégorie depuis les détails selon leurs droits respectifs.

Accueil et Mon agenda utilisent la même carte et les mêmes actions : le corps ouvre le détail du spectacle, le badge ouvre le formulaire de disponibilité autorisé ou le parcours de participation existant pour un membre de l'équipe. Un échec de chargement empêche l'ouverture du formulaire et affiche une erreur. La même carte est utilisée dans l’agenda et l’historique de saison ainsi que dans l’aperçu Ma troupe, avec les catégories de saison lorsqu’elles existent et les actions autorisées pour chaque vue. La carte présente la vignette accessible au membre à côté du titre et la participation dans un bandeau sous le contenu. Le statut de l’événement se place sous le titre, dans la même colonne que celui-ci ; une ligne de titre supplémentaire repousse le statut vers le bas sans chevauchement. Une image indisponible ne bloque ni la lecture ni les actions. La colonne date conserve des marges intérieures et un espace de séparation avec les informations. Sur téléphone, le descriptif de la carte se limite à deux lignes et le lieu à une ligne. La fiche de détail permet de lire leur intégralité.

Un administrateur de troupe ou de plateforme et un organisateur de saison membre actif peuvent archiver une annonce en brouillon (mode INFORMATION) depuis sa fiche après confirmation. Le brouillon disparaît des listes courantes. Sa fiche permet de le restaurer avec son contenu, sans le publier. Cette action est réservée aux brouillons de la saison concernée.

Les cartes d’activité de nature Atelier, Stage ou Annonce préfixent le titre par l’emoji de la nature. Son libellé est accessible au survol ou d’un toucher via une infobulle et dans le nom accessible de la carte. La carte ne répète pas à l’écran le mode de participation. Elle conserve la participation personnelle et, le cas échéant, les états de brouillon et d’équipe. Les cartes d’événement excluent le résumé collectif des disponibilités, quel que soit le type ou le mode de participation. Les compteurs sont consultables dans Dispos. Cette présentation s’applique à Accueil, Mon agenda, à l’agenda et à l’historique de saison. La fiche de détail évite de répéter la nature lorsque le type porte le même nom.

Mon agenda regroupe les événements autorisés des troupes. À venir affiche les événements en cours et à venir ainsi que les échéances de sondages. Passés affiche les événements terminés du plus récent au plus ancien, en lecture seule. À l’ouverture de Passés, si la période initiale est vide, l’agenda rejoint la période du dernier événement accessible dans le périmètre choisi. La date de fin des événements continus détermine leur classement en heure de Paris. Le choix d’une date dans le calendrier active la période correspondante. Le filtre Troupe apparaît avec plusieurs troupes. Le filtre Saison permet de choisir entre plusieurs saisons accessibles ou d’isoler une saison des sondages autonomes. Dans le contexte d’une saison, les filtres par événement et par participant utilisent les droits de consultation de cette saison. Le calendrier inclut les saisons accessibles aux membres actifs, même sans participation personnelle. Les invitations limitées donnent accès aux seuls événements autorisés.

Ma troupe présente l’identité, son édition selon les droits, les compteurs, le graphique et les prochains événements dans Troupe. Spectacles donne accès aux saisons non archivées. Chaque carte de saison active donne accès à la liste des spectacles visibles, avec leur nombre et leur date. Les personnes habilitées voient aussi le nombre de participants et ouvrent leur liste depuis la carte. La recherche et le filtre des organisateur·ices s’appliquent aux membres et aux invités. Les personnes habilitées gèrent le rôle d’organisation de saison sur la ligne de chaque personne éligible. Une délégation sans participation reste visible sans augmenter l’effectif. Les actions de saison donnent accès aux réglages, au journal et à la création d’événements selon les droits et les modules. Les vues Spectacles et Participants proposent Ajouter aux personnes autorisées. Paramètres et Journal ouvrent les écrans de troupe selon les droits. Les raccourcis Sondages et Statistiques sont dans Applications. Statistiques collectives dispose d’une page par saison avec changement de saison, détails, filtres et export selon les droits. Les anciennes adresses de saison ouvrent Mon agenda sur la saison concernée ou sa page de statistiques collectives selon la vue demandée.

Mon agenda propose un calendrier mensuel repliable synchronisé avec la timeline des événements autorisés, y compris les dates passées en lecture seule. Le bouton Mois est placé à gauche dans une rangée dédiée avec le filtre à droite. Le choix « À venir / Passés » apparaît uniquement dans le panneau des filtres lorsque l’historique est accessible, même sans autre critère. Les valeurs des filtres et « Tout effacer » apparaissent uniquement dans le panneau ouvert. Une pastille sur l’icône signale les filtres actifs, y compris la période Passés. Le mois est identifié par les séparateurs de la timeline et dans le calendrier ouvert. Sur mobile, le titre réserve la place du menu compte. Les personnes disposant du droit de création dans au moins une saison disposent d’un bouton circulaire « Nouvel événement » à côté du menu compte, ou dans l’en-tête sur ordinateur. Une seule saison éligible ouvre directement le formulaire pleine page commun à la création depuis la saison ; plusieurs destinations ouvrent un choix de troupe et de saison limité aux droits effectifs. L’annulation conserve le contexte de Mon agenda et une création réussie ouvre la fiche créée. La grille affiche des points neutres et les jours des événements continus reliés. Les filtres de groupe et de saison s’appliquent aux deux vues ; la navigation par mois, par date et le retour depuis une fiche retrouvent le contexte de consultation.

Dans le formulaire, statut, rôles et commentaire restent un brouillon jusqu'au bouton **Enregistrer**. Les rôles sont des cases à cocher multiples, sans présélection issue des préférences. Le bouton reste visible dans le pied du dialogue pendant le défilement. Annuler ou fermer sans validation abandonne les changements ; un échec API conserve le brouillon et affiche l'erreur. Une réponse disponible exige au moins un rôle si l'événement en propose, pour soi comme en saisie déléguée. Sans rôle proposé, la disponibilité générale reste possible pour le format « Simple sondage » ; pour les autres formats, la saisie est fermée et les réponses existantes sont conservées. Les anciennes réponses disponibles sans rôle conservent leur interprétation jusqu'à une validation explicite. Les règles bénévoles, permissions, restrictions archivées et parcours de participation restent applicables. Le sondage conserve son enregistrement automatique des votes valides.


Toute réponse disponible enregistrée pour un événement proposant des places `volunteer` inclut ce rôle obligatoire, même sans rôle optionnel. Le formulaire le coche dès Dispo et empêche son retrait ; une aide adjacente activable au toucher et au clavier explique : « Quand tu es disponible, tu es aussi disponible comme bénévole. » Les autres rôles restent facultatifs. Sans bénévole proposé, aucun bénévole n'est ajouté ; sans rôle proposé, seul le format « Simple sondage » permet une disponibilité générale ; pour les autres formats, la saisie est fermée et les réponses existantes sont conservées. La règle vaut pour soi et en saisie déléguée, même avec le champ historique `applyVolunteerRule=false`. Les statuts indisponible et non renseigné enregistrent une liste vide. Les anciennes réponses disponibles sans rôle gardent leur candidature à tous les rôles jusqu'à un enregistrement explicite ; ouvrir ou annuler ne modifie aucune donnée.

## V2 — Accueil task confirmation

Accueil verifies the inbox on each entry and always displays newly received tasks. An empty cache or failed request is not a fresh confirmation. A first confirmed empty inbox may show “Tout est à jour”; with an upcoming event, it remains readable briefly, fades, then its space collapses. An unchanged empty state does not replay the confirmation or recreate its placeholder across navigation. Observed tasks rearm the confirmation so resolving them can show it again; newly received tasks take precedence over every dismissal timer. Pending verification uses a skeleton with the eventual banner dimensions when that confirmation is still eligible. Without an upcoming event, the useful empty explanation and “Mes troupes” destination remain visible. Confirmation is announced without moving focus; reduced-motion preferences disable animated dismissal. Presentation memory is scoped to the authenticated user and reset on logout or user switch.

### Parcours Avent partagé

Les membres actifs autorisés accèdent au même parcours, aux mêmes quiz et aux mêmes réponses dans leur environnement. La confirmation reste neutre jusqu’à la révélation et une réponse incertaine est vérifiée avant un nouvel essai. Après sa réponse, le membre peut ouvrir le classement. En développement isolé uniquement, les deux opérateurs vérifiés disposent en plus des commandes de date, de rejeu personnel et de réinitialisation explicite de la partie commune ; le classement de test inclut les réponses enregistrées avant révélation. En production, leur prévisualisation personnelle autorisée permet aussi le rejeu confirmé de leurs propres réponses, sans les ajouter au classement. Le calendrier personnel présente les 25 jours sous forme de cadeaux : les réponses enregistrées restent neutres jusqu’à leur révélation, puis leur justesse est indiquée.

Depuis le calendrier, un membre actif de la troupe peut rouvrir le résultat d’un cadeau joué et révélé. Le résultat conserve le score personnel et la conclusion rédigée si elle existe. Les trois anecdotes, dans l’ordre du quiz, indiquent laquelle était fausse et, s’il est différent, le choix du membre. Chaque panneau conserve son récit et affiche son nombre de votes et son pourcentage arrondi. Le total inclut les votes enregistrés pendant le jour civil du quiz à Paris ; les votes tardifs et ceux des Externes de la troupe Avent en sont exclus. Les votes déjà enregistrés des anciens membres non Externes restent comptés. Les quiz quotidiens et bonus ont des compteurs distincts. Le résultat du quiz d’association du 25 compare les choix du membre aux bonnes associations. La projection est privée et agrégée. Une future publication nominative exige une règle d’accès validée et une information au membre avant confirmation du vote. Une indisponibilité des compteurs est distinguée de l’absence de votes et laisse les récits consultables.

### Identité visuelle Advent Quiz

Les interfaces Advent Quiz adoptent la direction artistique propre approuvée décrite dans [DESIGN.md](_bmad-output/planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md) et les parcours et états de [EXPERIENCE.md](_bmad-output/planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md). Leur identité est distincte de celle de HatCast ; les autres surfaces conservent leur apparence. Les maquettes sont des références graphiques et ne créent pas de fonctionnalités ni ne modifient les règles de révélation.


In verified isolated Advent development, an authorized operator can restart the shared test session. Reset clears the shared development game; prepared quiz content, historical test data and unrelated data remain. Existing clients must refresh their session before further test mutations.

Dans l’aperçu isolé, un membre autorisé découvre son résultat après le début du jour suivant à Paris. Le résultat révélable non vu le plus récent est prioritaire au retour ; son affichage est suivi d’un accusé persistant. Une interruption ou des appareils concurrents peuvent entraîner une nouvelle présentation. Les flèches changent la date simulée du seul onglet opérateur sans l’enregistrer ni effacer les réponses ; le serveur valide ce contexte à chaque requête. La date des autres membres reste inchangée. Le reset ciblé redémarre la partie.

An authorized operator can compare and synchronize selected validated characters and quizzes independently to a verified local, development, staging or production target. A fixed day remains assigned to its character; a reservation without a complete quiz is unavailable to members. An explicitly confirmed targeted deletion is available only on verified local, development or staging targets and removes the selected days and their game state while preserving other days, global state, canonical assignments and shared portraits. Production deletion is forbidden.

The isolated Advent preview reads prepared database quizzes; an unavailable or invalid quiz cannot be answered. Optional explanations are disclosed only with eligible results. Le parcours membre direct est disponible pour les membres actifs de la troupe configurée pendant la période autorisée ; son API est conçue pour la production, sans déploiement implicite.

Après confirmation, les deux opérateurs vérifiés en développement isolé peuvent consulter le classement courant et leur score personnel ; ils incluent toutes les réponses enregistrées même si la date simulée précède leur révélation. La révélation prioritaire reste présentée avant l’accès au classement. Les membres ordinaires ne reçoivent que les scores révélables.

### Applications et accès à l’Avent

La grille Applications occupe la dernière position de la barre mobile et du rail gauche sur ordinateur. Son en-tête affiche le nom et le logo de la troupe courante ou un visuel de remplacement. Un appui sur le nom ou le logo ouvre directement la page de la troupe. Une roue crantée distincte ouvre ses paramètres pour les administrateurs de cette troupe et de la plateforme. Les raccourcis de la grille proposent Avent, Sondages selon le module de la troupe, Statistiques collectives selon les droits de saison et Avent-première pour les seuls administrateurs désignés vérifiés par le serveur. Mes stats reste personnel. Le changement de troupe actualise les accès locaux. Le cadeau Avent dépend de l’adhésion à la troupe Avent et du réglage global.

Seuls les administrateurs de La Malice peuvent activer ou désactiver l’Avent dans les paramètres de leur troupe, à côté de Sondages. L’unique édition 2026 de La Malice est active par défaut. Les autres troupes ne disposent pas de ce réglage. La désactivation ferme les accès membres, la prévisualisation, les requêtes de contenu et les rappels. La réactivation rétablit les données conservées.

Après le 15 janvier 2027, heure de Paris, les membres éligibles accèdent sans échéance au calendrier, aux anecdotes publiées, au bilan et au classement final, même sans participation. La consultation ne déclenche aucune ouverture automatique et ne modifie aucun score, série ou récompense. Les réponses et les films restent soumis à leur échéance. Les règles de confidentialité et de publication restent applicables.

### Parcours membre Avent

Avant le 1er décembre 2026 à 00 h Europe/Paris, la navigation ordinaire ne révèle pas l’Avent, y compris en cas d’échec réseau ou serveur. Par URL directe, Patrice et Toinou, authentifiés, vérifiés et membres actifs, peuvent prévisualiser les quiz et portraits futurs de production, enregistrer une réponse personnelle et consulter immédiatement leur résultat et son explication. Après confirmation explicite, ils peuvent effacer leurs propres réponses à la case choisie et la rejouer ; effacer une réponse efface leurs réponses quotidienne et bonus du même jour. Ce parcours distinct du mode test ne change ni l’horloge ni l’état des autres ; la simulation et les remises à zéro communes restent interdites en production. Les réponses restent privées et les deux comptes sont exclus du classement.


La route directe partagée propose le quiz du jour et le classement ; seuls les deux opérateurs vérifiés en développement isolé disposent des commandes de test. Une réponse du jour est définitive et son accusé reste neutre jusqu’au lendemain à Paris. Une case passée non jouée peut être découverte et répondue une seule fois pour le plaisir ; son résultat immédiat vaut zéro et ne modifie ni score ni série. Après la première découverte du calendrier, la révélation non vue la plus récente précède le parcours et son accusé suit l’affichage effectif. Le classement et le score personnel prennent en compte les réponses révélables à un même instant serveur et les gains attribués. Chaque ligne du classement membre ouvre la chronologie de la personne choisie, y compris à zéro point. La chronologie présente les réponses à temps et révélables, dans l’ordre du calendrier puis le quiz quotidien avant le bonus, ainsi que les gains distincts : adoption du portrait et compensation exceptionnelle lorsqu’elle est attribuée. Une compensation indique son motif et son montant, contribue au score et au total cumulé sans créer de réponse ni modifier la série. Elle affiche la justesse, les points de réponse, de participation et de série, les points du quiz et le total cumulé. Pour le quiz du 25, la chronologie affiche le nombre de bonnes associations et leurs points. Le serveur n’envoie ni le choix sélectionné ni l’heure de réponse dans cette chronologie. Les comptes exclus restent hors liste mais voient leur score. Le classement est final dès le 26 décembre à minuit, heure de Paris ; le jeu reste ouvert jusqu’au 15 janvier inclus et les résultats restent conservés. Le calendrier présente les jours 1 à 25 et permet de revoir les découvertes passées, avec réponse tardive sans point sur les cases non jouées. Le 25 décembre, le cadeau ouvre le quiz d’association après la révélation prioritaire du 24. Le bilan de Noël reste accessible si le contenu est incomplet. Dès le 26 décembre, le bilan et le classement final restent accessibles, y compris sans participation. Les notifications ne sont pas comprises.

### Participation des invités à l’Avent

Un invité Externe actif de la troupe configurée pour l’Avent bénéficie de son accès invité accepté pour découvrir le calendrier, répondre aux quiz publiés, y compris les bonus disponibles et les associations du 25 décembre, et consulter ses résultats personnels selon les règles de révélation à Paris. Son statut hors classement est affiché avant sa première réponse, y compris par lien direct. Il peut consulter le classement publié et gérer ses rappels Avent. L’adoption du portrait comme récompense reste réservée aux membres.

### Lien direct vers un quiz Avent

Un lien `/avent?jour=N` désigne une case de 1 à 24 et peut conserver les autres paramètres, dont `preview=1`. Après authentification, première découverte et présentation de chaque résultat prioritaire, le calendrier autorisé par le serveur détermine si et comment la case est ouverte. Le lien ne confère aucun accès et ne modifie ni les réponses ni les règles de date, de prévisualisation ou de mode test. Une case verrouillée, absente ou indisponible ouvre le calendrier avec une explication ; un paramètre invalide ou répété laisse suivre le parcours normal. La case 25 conserve son parcours habituel.

### Entrée dans le calendrier Avent

Les membres autorisés à prévisualiser l’Avent peuvent ouvrir « Voir le palmarès provisoire » depuis leur calendrier après les révélations prioritaires. Cette cérémonie privée rejoue les cinq prix et le podium des douze jours clos au 13 décembre 2026 à 19 h 37, heure de Paris. Depuis l’essai autorisé du quiz de Noël, le joueur peut parcourir le message de Foletto, le résultat de sa grille, son bilan et lancer cette même cérémonie provisoire. Les réponses d’essai ne modifient pas le classement. Elle reste réservée à la prévisualisation après Noël. La fermer ramène au calendrier, et sa consultation ne modifie aucun résultat.

Pendant la période autorisée, un cadeau près du compte permet aux membres éligibles de retrouver le parcours. Du 1er au 24 décembre, un quiz disponible et non répondu ouvre automatiquement le parcours lors de la visite, sauf fermeture explicite enregistrée pour ce membre et ce jour à Paris. L’absence de quiz ne consomme pas cette ouverture. Une réponse empêche également sa réouverture automatique. Après la première découverte, le résultat non vu le plus récent reste prioritaire ; une réponse normale du jour encore en attente conduit au décompte. Une fermeture qui ne peut être enregistrée est signalée et peut être réessayée.


### Première découverte du calendrier

À la première visite, une invitation précède le parcours. Son action explicite ouvre le calendrier personnel et enregistre durablement la découverte ; fermer avant cette action ne l’enregistre pas. Une révélation existante reste non vue et reprend sa priorité aux visites suivantes.

The shared private Advent bucket stores the private preparation catalogue under `catalogue/` and elf images under `portraits/`. Cloud runtime resolves simple database portrait references under `portraits/`; offline uses the local private directory. Environments retain distinct databases. Migration and deployment require separate authorization; existing objects and game state are preserved.

### Rappels du quiz Avent

Sur l’attente après réponse et les résultats, chaque joueur admissible peut choisir un rappel Avent partagé entre ses appareils. L’activation sur un appareil nécessite son autorisation et un abonnement de cet appareil ; un autre appareil peut nécessiter sa propre activation. La désactivation du rappel Avent ne modifie pas les autres notifications. Du 1er au 24 décembre 2026, un traitement à partir de 10 h à Paris tente au plus une invitation par joueur et quiz disponible si le joueur dispose toujours de l’accès et n’a pas répondu. Les invitations ne contiennent ni anecdote ni résultat ; elles ne sont ni reprises ni garanties. Le parcours conserve la découverte et les révélations prioritaires. Le 26 décembre, entre 10 h et midi à Paris, une invitation unique au palmarès est proposée aux joueurs ayant activé les rappels si le film est publié. Elle ouvre l’Avent.

Dans le mode test Avent autorisé, la case de rappel peut être manipulée en simulation sans activer un rappel réel ni modifier les abonnements. Un geste distinct permet à l’opérateur de demander immédiatement un rappel sur son appareil courant, après autorisation et enregistrement de cet appareil. Le jour simulé détermine la destination ; la tentative ne change ni les préférences, ni les réponses, ni la réservation quotidienne. Son ouverture respecte la découverte et les révélations prioritaires ; si la case est inaccessible, le calendrier en explique la raison.

### Suivi privé de l’Avent

L’opérateur autorisé dispose d’un tableau de bord PostHog privé pour consulter la participation quotidienne, les scores courants, les quiz révélés les moins trouvés, l’assiduité et les parcours observés. Les scores courants peuvent inclure des points en attente : ils ne sont transmis qu’au projet PostHog à accès restreint à cet opérateur. L’accès opérateur à une projection privée ne change pas la révélation : les interfaces et API membres ordinaires ne dévoilent ni justesse ni points en attente.

La participation compare les répondants au nombre de membres actifs dans le dernier instantané reçu ; les pourcentages historiques peuvent changer avec les adhésions. L’assiduité distingue jours répondus et plus longue suite de jours consécutifs, un jour comptant une seule fois même avec un bonus. Le tableau indique l’âge des données et les limites de l’historique ; une arrivée attribuée à un rappel ne prouve pas sa livraison. La base de production fait autorité pour les réponses et scores. Les envois du serveur vers PostHog sont effectués au mieux, sans nouvelle tentative ni garantie : une donnée absente, incomplète ou périmée ne doit pas être présentée comme actuelle.

La mesure des parcours couvre les écrans et jours bornés, les arrivées de rappels explicitement marquées et le premier démarrage du film publié par ouverture du lecteur pour chaque personne identifiée. Une reprise après pause ne compte pas comme une nouvelle lecture. Une lecture commencée ne garantit pas un visionnage complet. Aucun texte de quiz, choix, URL de portrait ni justesse en attente ne doit être transmis par ces événements ; les essais isolés et aperçus sont exclus. Les anciens parcours et attributions non enregistrés ne sont pas inventés. Le détail opérationnel est décrit dans [AVENT_PRIVATE_ANALYTICS.md](docs/v2/technical/AVENT_PRIVATE_ANALYTICS.md).

### Retour sur une réponse Avent en attente

Dès le 26 décembre, le classement final et le calendrier sont accessibles. Le palmarès reste masqué jusqu’à sa publication par Patrice depuis le calendrier. Patrice peut envoyer un film MP4 de 256 Mio maximum et le prévisualiser en privé depuis le calendrier. Après lecture du film, la publication devient possible dès le 26 décembre. Une icône dans la barre du quiz et le bouton « Voir le palmarès » du classement ouvrent alors le film sous la barre rouge qui permet de rejoindre le classement, le calendrier ou le palmarès. Le lecteur propose le téléchargement du MP4 et revient à l’écran précédent à la fin du film ou à sa fermeture. Patrice peut retirer le palmarès depuis le même écran.

Le membre qui rouvre une réponse normale du jour encore en attente depuis le cadeau ou le calendrier retrouve une scène d’attente et le temps restant jusqu’à la disponibilité de son résultat à minuit, heure de Paris. La confirmation immédiatement après la réponse reste distincte. La révélation dépend de l’état autorisé par le serveur ; en cas d’erreur, le membre peut réessayer. Le 25 décembre, le quiz présente huit titres et huit portraits nommés. Une grille complète associe chaque titre à un portrait distinct. Après enregistrement le 25, Foletto remercie le joueur, lui souhaite un joyeux Noël et annonce le classement du lendemain et la publication ultérieure du palmarès. Ce message reste visible à la réouverture de la grille en attente. En Avent Première, les comptes autorisés peuvent jouer le quiz complet avant le 25 et voir leur résultat immédiatement. Cet essai reste rejouable et ne compte pas au classement. Le barème progressif donne respectivement 0, 2, 4, 6, 9, 12, 16, 20 et 25 points pour zéro à huit bonnes associations. À minuit le 26 décembre, le résultat compare la grille confirmée aux bonnes associations, permet de lire chaque récit complet disponible et le podium inclut ces points.

### Rejeu de l’ouverture Advent en développement

En mode test, un opérateur autorisé dans un environnement de développement isolé peut préparer le rejeu de son ouverture automatique à la connexion. Après confirmation de la date ordinaire de développement et de l’effacement éventuel de sa propre réponse, seule sa réponse et sa fermeture enregistrée pour cette date sont effacées, puis il est déconnecté. La date simulée de l’onglet ne détermine pas cette opération. Si la date est hors période ou si le quiz manque, aucune suppression ni déconnexion ne sont effectuées. Les découvertes et les résultats non vus des autres jours sont conservés.

En mode test explicitement activé en développement isolé, le classement propose une projection fictive des scores, signalée comme telle. Elle conserve les membres et exclusions du classement reçu, permet de revenir au classement calculé et disparaît en quittant cet écran ou lors d’un changement de session.

En développement isolé, un testeur vérifié peut ouvrir et répondre à un cadeau futur sans activer le mode test. La confirmation reste neutre et le résultat personnel n’est révélable qu’à minuit Europe/Paris suivant le jour du cadeau ; le mode test explicitement activé peut atteindre cette échéance par sa date simulée. La prévisualisation personnelle de production conserve son résultat immédiat.

À partir du 26 décembre à minuit, heure de Paris, après les révélations prioritaires, les membres et invités peuvent découvrir la rétrospective finale. Après son éventuel résultat personnel du 25, le joueur retrouve son bilan et lance la balade de Foletto. La cinématique révèle les palmes puis le podium, avec les mêmes scores et rangs que le classement final. Le podium et la liste des palmes restent consultables en fin de parcours. Les portraits de lutins disponibles accompagnent les lauréats ; un lutin générique remplace un portrait indisponible.

Les palmes comparent les réponses quotidiennes données à temps par les membres actifs classables. Les anecdotes la moins et la plus trouvées sont déterminées par la proportion de bonnes réponses parmi leurs répondants. La meilleure tête chercheuse a le plus grand nombre de bonnes réponses. La plus forte progression distingue, hors podium, la progression positive du nombre de bonnes réponses entre les jours 1 à 12 et 13 à 24, avec au moins cinq réponses dans chaque moitié. Dernière minute distingue, hors podium, la bonne réponse donnée à temps la plus proche de minuit et affiche le temps restant. Les égalités sont conservées. Une palme sans données suffisantes est omise.

Le classement propose une course rejouable dès qu’un membre classé a des points. Les lutins descendent une piste enneigée sur des luges vues de face. Le portrait occupe la majeure partie de la luge, juste au-dessus des deux patins. Tous les traîneaux avancent ensemble à chaque journée. Une vitesse commune assure leur progression, et les points gagnés accélèrent le traîneau sur cette journée. Une lecture complète dure environ dix secondes, quel que soit le nombre de jours affichés. La lecture peut être mise en pause et parcourue jour par jour. Chaque membre a un traîneau dans un des six couloirs et conserve ce couloir pendant toute la course. Lorsque le couloir est assez large, les lutins peuvent y descendre côte à côte. Dans un couloir étroit, les lutins proches se décalent latéralement puis reviennent au centre dès qu’ils ont assez de place. Les patins restent à la hauteur correspondant aux points. Les prénoms suivent les traîneaux et se masquent en cas de chevauchement avec un autre portrait ou prénom. Un appui sur le traîneau affiche les noms et scores de son couloir. Le portrait personnel du lutin apparaît une fois l’anecdote révélée et le portrait associé au compte. Le traîneau affiche le lutin générique tant que le portrait personnel est indisponible. La course utilise les mêmes membres et points que le classement consulté, selon ses règles de révélation. La piste indique le 1er décembre au départ et le dernier jour ayant rapporté des points à un membre classé à l’arrivée. La course s’arrête à cette date, au plus tard le 25 décembre.

### Bilan de Noël et classement final

Après la révélation prioritaire, la scène de Noël présente les trois premiers membres classables ayant un score positif, ainsi que les membres à égalité avec le troisième. Chacun est affiché avec son rang et son score. Sans score classable positif, les vœux et la navigation restent accessibles sans podium. Un membre dont le score personnel est positif est remercié pour sa participation ; aucun remerciement de participation ne paraît à zéro. Le calendrier, le classement final et le retour à HatCast restent accessibles. Les aperçus anticipés autorisés sont signalés comme provisoires.

À score égal, les membres partagent le dernier rang de leur groupe, y compris sur le podium final. Les horaires et les détails des réponses restent privés.

### Avent — récits complets facultatifs

Un quiz peut associer aux trois choix ordonnés des récits complets facultatifs. Ils sont accessibles avec le quiz jouable autorisé et avec un résultat autorisé et révélable, y compris en prévisualisation autorisée ; l’attente ne les expose pas. Les quiz sans récit conservent leur résultat et leur explication habituels.


### Modification privée des quiz Avent

Patrice et Antoine, membres actifs avec adresse vérifiée, peuvent modifier les trois affirmations ordonnées, leurs récits facultatifs, le choix faux et l’explication d’un quiz existant jusqu’au début de son jour réel à Paris. L’enregistrement est atomique et refuse une version périmée ; il ne modifie ni identité, portrait, réponses ni scores. La base de chaque environnement fait autorité pour le contenu servi. Le catalogue reste une source de préparation privée et peut diverger après une modification : comparer et réconcilier explicitement chaque cible avant de remplacer son contenu, sans publier ni synchroniser une cible non autorisée.

### Quiz bonus Avent

Jusqu’au 25 décembre inclus, après la réponse au quiz quotidien, une surprise propose de jouer le quiz bonus lorsqu’un quiz bonus finalisé est affecté à ce jour. Un bonus non répondu reste reprenable sur un autre appareil ; après minuit à Paris il peut être joué une fois pour le plaisir, sans points ni effet sur la série. Le lendemain, les résultats enregistrés sont présentés d’abord pour le quiz quotidien puis pour le bonus, chacun avec ses propres anecdotes et points ; si le bonus a été laissé de côté, le résultat quotidien précède sa proposition tardive. Répondre aux deux quiz dans les délais rapporte cinq points de participation supplémentaires, quel que soit le résultat, sauf si le membre a déjà reçu le cadeau surprise du jour. Ces points sont révélés avec le résultat du quiz surprise et comptent au classement. Le calendrier permet d’accéder aux deux quiz et résultats. Jusqu’au 25 décembre inclus, le cadeau prend la couleur du résultat quotidien. Dès le 26 décembre à Paris, chaque quiz quotidien du 1er au 24 affiche le portrait carré détouré du lutin lorsqu’il est disponible, même si le membre n’a pas joué. Le cadre reprend la couleur du résultat. Dès le 26, le portrait du lutin bonus et son étoile apparaissent dans la même case, même avant la réponse quotidienne. Le portrait bonus ouvre le résultat ou le quiz. Dès le 26 décembre à Paris, chacun des deux quiz se joue indépendamment, sans points. Le portrait bonus donne accès directement au quiz ou au résultat, sans invitation surprise. Le cadeau reste visible en l’absence de portrait et pour le 25. La confidentialité des réponses et points en attente demeure inchangée.


Une affectation bonus peut réserver une date à un lutin pendant la préparation de son quiz. Le quiz quotidien reste accessible selon les règles existantes. Après une réponse à temps au quiz quotidien, le lutin dont le quiz est en préparation offre une surprise de cinq points, une seule fois par membre et par jour. Le membre découvre le cadeau surprise sans avoir à répondre à un quiz supplémentaire. Les points entrent au classement lors de la révélation du résultat quotidien. Une réponse tardive ne rapporte pas ce cadeau. Le membre associé retrouve son lutin dans la course selon les règles de révélation et de classement, et peut télécharger son illustration à partir du lendemain de la date attribuée, à Paris. La finalisation du quiz conserve la date et l’identité du lutin.

### Images personnelles du lutin Avent

Sur son quiz ou son résultat, le membre associé à la contribution peut ouvrir une fenêtre illustrée. Après confirmation, l’avatar HatCast du compte utilise un cadrage serré sur le visage du lutin. Le téléchargement utilise le fichier original de l’illustration du lutin avec le cadeau lorsqu’elle existe, puis le fichier original du portrait à défaut. Un portrait absent ou introuvable est remplacé par le lutin générique. L’association est privée et les règles d’accès à la contribution restent applicables.

Après confirmation et enregistrement de son lutin comme portrait, le membre reçoit 10 points dans l’Avent. Le bonus est acquis une fois par compte pour l’édition, reste acquis si le portrait change et figure dans le score et sa chronologie. La fenêtre du lutin affiche le gain après l’enregistrement, puis le membre peut vérifier son portrait dans Mon compte ou revenir au quiz ou au résultat. Le même choix est accessible depuis le résultat passé de son lutin. En simulation, le retour visuel ne modifie ni le portrait ni le score réel.


Depuis un résultat révélé, la pastille d’un autre lutin ouvre son portrait disponible en pied. Fermer cette vue ramène au même résultat. La consultation ne rapporte aucun point. Sur un cadeau double, le premier appui sur la pastille inactive sélectionne le résultat correspondant et un appui sur la pastille active ouvre son portrait.

Lorsque les deux résultats de la journée sont accessibles au membre, les deux portraits côte à côte permettent de basculer entre le résultat quotidien et celui du bonus.

Du 28 décembre 2026 au 5 janvier 2027, heure de Paris, chaque membre ayant un film personnel le découvre à son échéance dans l’Avent. Les membres inscrits aux rappels Avent sur un appareil reçoivent au plus une invitation personnalisée. Son lien ouvre le cadeau du lutin concerné et lance le film dès que le navigateur le permet. Le membre peut aussi démarrer la lecture, revoir le film et, à la fin, partager le fichier depuis son téléphone ou le télécharger.

### Simple availability for season activities

An organizer can create a non-show activity that collects simple availability. Each eligible participant has one response (available, unavailable or unknown), including responses recorded by an authorized proxy. The event has no offered roles or selection and does not request confirmation.

### Départs d’impro

Dans les réglages de sa troupe, un administrateur de troupe peut activer ou désactiver Départs d’impro. Le module est désactivé par défaut. La grille Applications propose Départs d’impro aux membres actifs hors externes lorsque le module de la troupe affichée est activé. L’ouverture du jeu sélectionne cette troupe. Sur /departs-impro, un membre actif d’une troupe activée reçoit le catalogue commun validé de 358 ingrédients, dont 17 contraintes. L’API vérifie l’appartenance et l’activation à chaque lecture. Un changement de troupe réinitialise la partie et déclenche une nouvelle vérification. La sélection est locale à la partie. Le premier tirage ajoute trois ingrédients par défaut. Le membre peut ajuster la quantité, choisir un type ou chercher une bribe par autocomplétion. Une suggestion ajoute directement un ingrédient.

Le tirage libre choisit uniformément un type encore disponible hors contraintes, puis une bribe disponible de ce type. Le tirage ciblé utilise le type demandé, y compris Contrainte. Une même identité ne figure qu’une fois dans la sélection. Les variantes de genre d’un rôle partagent une identité, les traits distinctifs peuvent former des entrées séparées. Seules les bribes courtes validées, sans nom de personne, récit ou lien vers la source, sont admissibles au catalogue commun.

Un tirage dépassant le stock ajoute les éléments disponibles et signale la limite. Le retrait libère l’ingrédient. Le remplacement par type ou au hasard exclut toute la sélection et conserve la ligne si aucun candidat ne convient. Nouvelle impro vide la sélection et rétablit les réglages initiaux.
