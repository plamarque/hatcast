# Product decisions and detailed follow-up

Stable Q-1–Q-8 identifiers are preserved. Revised 2026-12-22.

## Q-1 — Contextual vocabulary

The creation profile sets defaults. Administrators may toggle Spectacles.
Use the glossary per item, including when a troupe creates an ordinary event.
Free-text terminology settings are outside scope.

## Q-2 — Categories: visibility resolved

Category editing and statistical filters remain with or without draw; no hidden
editor, reset or merger with types. **Follow-up:** choose generic wording for the
default category without changing historical assignments.

## Q-3 — Confirmation: commitment and notifications resolved

Confirmation is per type with group fallback; existing event rules persist.
Without confirmation, organizer validation establishes a distinct **sélectionné**
commitment, with informational notification, withdrawal and no confirmation
request/task. Unlock preserves commitments; unchanged revalidation is silent;
validated replacement informs incoming and outgoing people; withdrawal is not
silently reversed. Recorded member/proxy confirmation remains distinct. **Follow-up:**
precise informative reminder copy and channels, without implying acceptance or
requesting confirmation; no status proves actual attendance.

## Q-4 — Season agenda and simple availability resolved

The general meeting confirmed the need for a shared agenda. The architecture
companion now reflects the CAP-10 amendment. An organizer can
announce a date without collecting answers or estimate turnout from simple
availability. No answer is distinct from Pas dispo. Responses alone never create
assignments or prove attendance. A separate team decision allows selecting N available people. Selection by catalog role remains available
as a separate choice. See [configuration-contract.md](configuration-contract.md).

Season organizers may edit general details of every event in their own season,
including events created by others. Existing archive permissions and separate
organizer and category administration permissions remain in effect.

**Follow-up:** Decide whether to restrict existing direct links for group members
outside a season. Preserve current access and personal agenda scope absent a change.
Historical nature presentation, a future filter by ordinary types/Kinds and permitted changes after responses
or assignments remain open. Never silently discard answers or assignments.

### Sondages autonomes — décision du 22 décembre 2026

CAP-12 couvre les consultations autonomes. Rubrique de l’association, réponses attendues sur l’Accueil et échéances dans l’agenda. Les choix restent locaux. Conserver les anciens sondages datés. Le 23 décembre 2026, Patrice valide la publication et la clôture par les administrateurs de l’association et la réponse des membres actifs. La règle initiale réservait les résultats agrégés aux administrateurs avant clôture, puis aux membres, avec réponses individuelles privées. En recette, Patrice décide que tous les membres autorisés voient les résultats et les noms des votants dès l’ouverture, comme dans Dispos. Seul l’auteur peut modifier sa réponse. La décision initiale prévoyait une question et des choix fixes après publication, sans proxy ni réouverture. Patrice valide ensuite en recette la modification et la réouverture par les administrateurs. Les choix conservés gardent leurs identités et votes ; la suppression d’un choix ayant reçu des votes est interdite. La réouverture conserve les réponses et rétablit les droits en cours avec une échéance facultative. Le vote proxy et l’association à un événement restent hors périmètre.

**Suivi demandé par Patrice le 23 décembre 2026 :** rendre le module des sondages autonomes activable et désactivable par les administrateurs, par association. À arbitrer : valeur par défaut, accès aux résultats historiques, état des consultations ouvertes, échéances et accès directs pendant la désactivation puis à la réactivation.

### Ordinary event kind (decision of 22 December 2026)

The type editor uses the ordinary event catalog with a free type name and optional participation defaults and choices. It no longer asks for an activity nature. The generic `EVENT` kind supports ordinary event participation; historical announcement, stage and training occurrences retain their classification and effective rules. The event editor should offer a standard event and custom types, with no requirement to choose one of those historical natures. Show-specific features continue to depend on `SHOW` and effective eligibility. The generic team methods follow the separate formation decision.

## Q-5 — Linked series: deferred

Series were envisaged for training but the need is unconfirmed. The earlier 3.A
active-scope choice is superseded. Keep CAP-8 and Q-5 reserved; recurrence,
occurrence edits, notifications and preservation rules must be reconsidered if
need is confirmed. No series design is required now.

## Q-6 — Catalogs and dependencies: principal rules resolved

Show roles belong to the troupe. Generic choices belong to a type or occurrence and can be explicitly shared across types in one association. Stable identities
survive rename; current labels appear in views/statistics, audit snapshots remain.
Archive retains existing needs/history. Preferences are independent per group;
existing preferences keep their meaning. New roles have their own availability,
selection and withdrawal counts; event totals count a person at most once.
Existing theatre groupings remain, without automatic custom-role classification.
Existing draw factors apply by role when draw is enabled; current parity scope is
preserved. **Follow-up:** exact labels, role ordering UI and any useful initial
Pottoks roles; no custom statistics-grouping editor is required.

## Q-7 — Settings: scope and initial defaults resolved

Generic selections can explicitly enable draw. Show defaults include draw,
volunteering when volunteer places are offered, and confirmation required. Existing group administration permissions remain the
basis for changes. **Follow-up:** compatible bootstrap and migration verification,
old-client transition and precise setting presentation, within the architecture
contract. Changes to defaults do not implicitly rewrite existing events.

## Q-8 — Actual attendance: outside scope

Availability, selection and confirmation do not prove actual attendance. No
check-in, attendance register or assiduity statistics are requested. Explore
separately only on explicit need.
