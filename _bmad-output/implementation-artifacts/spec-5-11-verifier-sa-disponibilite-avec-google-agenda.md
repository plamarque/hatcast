---
title: 'Story 5.11: Check availability with Google Calendar'
type: 'feature'
created: '2026-11-09'
status: 'in-progress'
route: 'dispatch'
review_loop_iteration: 1
feature_branch: 'feat/5-11-verifier-sa-disponibilite-avec-google-agenda'
baseline_commit: 'abb76bdd8b6278bdb7d964220edd2c5319f015f3'
context:
  - '{project-root}/docs/v2/technical/FRONTEND_UI.md'
  - '{project-root}/_bmad-output/planning-artifacts/ux-design-dispos-poll-as-built-2026-06-09.md'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

**10 November redesign:** The previous event-creation and deletion approach below is superseded by the user-approved personal invitation lifecycle in [5-11-google-invitations-redesign.md](5-11-google-invitations-redesign.md). This story is being reimplemented; the former local recipe is not an acceptance target.

## Intent

**Problem:** A member cannot check a personal calendar when answering an event without leaving HatCast; the existing Google export only opens a prefilled external page.

**Approach:** With explicit consent, connect one Google Calendar, show the member its free/busy result when opening an availability surface, provide a date-focused Google Calendar link when busy, and maintain the HatCast-created event as the member makes availability and participation decisions.

## Boundaries & Constraints

**Always:** Separate Calendar authorization from HatCast sign-in; permit any HatCast account to connect a Google account. Use a single calendar, least-privilege scopes, explicit consent and a user-accessible disconnect. Show conflict titles only to their owner, without persisting or sharing them; never expose another person's calendar through organizer proxy mode. Protect persisted credentials, state, and endpoints; never log tokens. Preserve the HatCast response if Google fails; show unknown rather than free on errors. Maintain existing Google/Outlook/ICS export paths. Use the selected Google account’s primary calendar. Use the existing four-hour interval starting at the event start and clearly indicate that it is estimated; when a meaningful start time is unavailable, do not claim a reliable free/busy result. Create an event when the member explicitly chooses to add it or saves their own available response; when they confirm participation, add their role to the previously created event if it exists; when they withdraw, delete the previously created event if it exists. Modify or delete only events created by HatCast and owned by that member. All writes must be idempotent and communicate failures. Follow UX-DR11 and the Material 3 checklist.

**Never:** Share or persist personal event titles; create events merely by checking; synchronize multiple calendars; modify another member's calendar during a proxy action; deploy or change cloud OAuth configuration without separate authorization.

## Calendar menu — user feedback, 10 November 2026

When disconnected, availability surfaces show the discreet action « Vérifier mes disponibilités », opening the Google connection invitation directly. Present connection as a helpful tip to check availability automatically.

The event calendar menu contains exactly Google, Outlook and Apple. For Google, when disconnected, show a direct choice explaining the value of connecting and offering a one-off add without connecting. When connected, add through the integration. Preserve Outlook and Apple behavior. If Calendar OAuth is unavailable in the current environment, explain that clearly instead of asking the member to retry an unconfigured feature.

## Account management

In Mon compte > Préférences, provide a Google Agenda section showing the connection state and the connected Google account identifier when available. Offer Connect or Disconnect as appropriate, plus Reconnect when authorization has expired. The event calendar menu remains an alternate connection entry point. Disconnect affects only the Calendar integration, not HatCast sign-in or existing calendar events. Explain requested access and automatic event changes before consent.

## Personal availability journey

When the member opens the Dispos tab, automatically check their connected calendar and show a compact indicator at the top, after the subject selector and before the poll. The poll remains a separate survey. In the availability dialog opened from agenda, hub or season, perform the same check on opening and show the indicator directly below the event date, before the form. Recheck on reopening and when the event or personal subject changes; discard stale responses. Never display or query calendar status while editing another person.

During the check, show a short skeleton-like animation with an accessible loading label; respect reduced-motion settings. Replace it with a labeled success state for free, a warning state for a conflict, or an explicit unavailable/error state with retry or reconnect. The busy state provides a link to Google Calendar on the event date. The four-hour duration is identified as an estimate. Loading or failure never blocks the HatCast answer. Avoid treating an event created by HatCast itself as an external conflict; when that cannot be determined safely, do not falsely label the member free.

## I/O & Edge-Case Matrix

| Scenario | Input / State | Expected Output / Behavior | Error Handling |
|---|---|---|---|
| Connect | Google chosen from event calendar menu | Explain permissions; consent establishes one account/calendar | Denial or cancellation leaves existing export and HatCast usable |
| Check | Connected, own availability, event interval | Automatic check on opening both availability surfaces; compact loading skeleton then labeled success or warning; busy includes date-focused Google link | Loading, no connection, expired grant, partial API error and network error are distinct from free; allow retry/reconnect |
| Add | Explicit Google add or own available response; connected calendar | Create one event with title, estimated start/end, location and HatCast link | HatCast response succeeds independently; report/retry Google failure without duplicates |
| Participate or withdraw | Own participation confirmation or withdrawal; HatCast event exists | Add the confirmed role, or delete the HatCast-created event on withdrawal | HatCast participation succeeds independently; expose retry on Google failure; never touch unrelated events |
| Proxy | Organizer edits another person's response | No access to the subject's calendar or accidental write to the organizer's | Server enforces subject ownership |
| Disconnect | Member disconnects | Delete protected credentials and stop future calendar access | Handle revoked grants safely |

</frozen-after-approval>

## Code Map

- `apps/web/src/app/pages/account-placeholder/tabs/account-preferences-tab.*` — account settings entry point for connection management.
- `apps/web/src/app/pages/event-detail/event-infos-tab.{ts,html}` and `apps/web/src/app/core/events/event-calendar-export.ts` — Google menu and existing export; `computeCalendarEndInstant` uses start plus four hours, the current export contract.
- `apps/web/src/app/shared/availability/event-dispos-tab.*`, `availability-dialog.ts`, `open-agenda-availability-dialog.ts` — event and agenda/hub availability surfaces; guard proxy mode and accessibility.
- `apps/web/src/app/pages/event-detail/event-equipe-tab.ts`, `apps/web/src/app/shared/composition/open-agenda-participation-dialog.ts` — distinct participation confirmation entry points.
- `services/api/src/main/kotlin/com/hatcast/api/composition/CompositionParticipationService.kt`, `CompositionController.kt` — scoped self/proxy confirmation; never couple HatCast transaction success to Google.
- `services/api/src/main/kotlin/com/hatcast/api/config/SecurityConfig.kt`, `auth/GoogleIdTokenService.kt` — session/CSRF and sign-in identity; existing Google ID token is not a Calendar grant.
- `services/api/src/main/resources/db/migration/` — migration conventions; verify H2/PostgreSQL and rollback/backup documentation before adding storage.
- Google API: `https://developers.google.com/workspace/calendar/api/v3/reference/freebusy/query`, `https://developers.google.com/workspace/calendar/api/v3/reference/events/insert`, and `https://developers.google.com/workspace/calendar/api/auth` describe the operations and scope choices.

## Tasks & Acceptance

**Review-derived requirements:** Retain pending event synchronization through reconnect with explicit retry and stale-decision protection; route date links to the authorized Google account; invalidate outstanding session OAuth state when disconnecting; avoid blocking HatCast decision transactions on Google network I/O; test actual participation callers and proxy boundaries. Show a connection lookup error on ordinary decisions only when integration is known to be connected; remove handled callback query flags after displaying their outcome. Treat ambiguous Google deletion conservatively and document verified recovery.

**Execution:**
- [ ] `services/api/src/main/kotlin/com/hatcast/api/` — implement separately scoped OAuth, protected credential lifecycle, ownership authorization, free/busy and idempotent create, update and delete of HatCast-owned events with no sensitive logs.
- [ ] `services/api/src/main/resources/db/migration/`, `ARCH.md`, `SPEC.md`, `DEVELOPMENT.md` — document and implement the approved persistence, API, Google setup and behavioral contract; support test database.
- [ ] `apps/web/src/app/pages/account-placeholder/tabs/account-preferences-tab.*`, `apps/web/src/app/pages/event-detail/event-infos-tab.*`, `apps/web/src/app/shared/availability/`, relevant participation entry points — integrate connection, status, link and calendar write feedback for availability, confirmation and withdrawal with Material components, French copy and responsive accessibility.
- [ ] API and Angular tests — cover the matrix, cross-user and proxy isolation, retry/idempotency, consent failure, time intervals and non-regression of existing export/availability flows.

**Acceptance Criteria — Material 3 (UI):** Given a supported viewport or keyboard, when connecting or checking, then use Material controls and theme tokens, announce status and errors without relying on color, and provide 48 dp targets where applicable. Review the `FRONTEND_UI.md` checklist; document any waiver. Global navigation is unchanged.

## Implementation Notes

## Spec Change Log

- 10 November: the user clarified that a personal unavailable response removes the HatCast-owned event, including an explicitly added event. Conflict titles link to Google and use a warning rather than an error color. Google invitation and reverse RSVP synchronization remain a separate product decision.

- 10 November: the member explicitly requested visible personal conflict titles, a return to the original event after connection, and confirmation before adding from the reopened dialog. The single primary calendar and personal privacy boundaries remain unchanged.

- Review iteration 1: the first implementation left pending sync actions unrecoverable after reconnection, opened the browser default Google account rather than the connected one, permitted an outstanding OAuth callback after disconnect, and coupled decision latency to external network locks. Amend implementation planning to handle those scenarios and exercise participation integration at its call sites. Preserve explicit consent, separate account authorization, encrypted credentials, server-enforced privacy, ownership markers, stable idempotency, proxy guards, four-hour estimated intervals, reduced-motion status, no sensitive logging, and independent HatCast success. Keep existing passing simulated-provider tests and documented PostgreSQL limitations as verification targets.


## Review Triage Log

### Review iteration 2 — findings and subsequent disposition

- high — The persistent journal has no recovery worker or reader that reconciles interrupted Google operations; verify and implement durable recovery before delivery.
- medium — OAuth started in a different session can survive disconnect; disconnect only clears the current session state.
- medium — A failed connection lookup may be silent after a connection was observed outside `GoogleCalendarSyncService.run` because `knownConnected` starts false.
- high — Pending actions use one session-storage slot and expire after ten minutes; multiple or delayed retries can be lost, including after the snackbar disappears.
- medium — A pending journal operation for the old Google account can prevent synchronization after switching accounts without a user-visible recovery.
- medium — A Google create may succeed before the local association commits; a later free/busy check may report the application’s own event as an external conflict.
- high — `hasDecline` treats any role-level withdrawal as withdrawal from the whole event, potentially removing an event despite another confirmed role and blocking subsequent automatic creation.
- medium — A genuine Paris midnight event is indistinguishable from an event with missing time in the current model; the current implementation reports unknown and refuses creation. The model limitation requires careful treatment.
- medium — A direct Calendar write without a grant may request a journal revision before a decision-lock row exists; verify its HTTP outcome and fix if necessary.
- medium — The actual Angular HTTP client contract for `fromAvailability=true` lacks a direct fetch-boundary test; verification-gap reviewer inspected its tests.
- false (carried) — The approved intent requires adding a role when participation is confirmed and an event already exists; creating after prior confirmation need not retroactively add a role under that approved wording.


- false — Adding an event after participation was already confirmed does not include its role, but the approved intent only requires an update when confirmation occurs and an event already exists.
- maybe-false — A Google 409 followed by 404 prevents recreation; 404 is ambiguous and rotation could duplicate a delayed insertion. Real Google tombstone behavior must establish a safe recovery.
- false — Token-expiration update uses a separate `REQUIRES_NEW` transaction; the outer Calendar rollback does not itself roll it back. Check actual lock behavior independently.
- medium — Expired connection abandons the pending create/update/delete action after reconnect, with no direct retry. Verified in `GoogleCalendarSyncService.run`.
- medium — A failed connection-status request displays a Google warning even for a member who never connected. Verified in `GoogleCalendarSyncService.run`.
- medium — Google Calendar links force `/u/0/`, potentially opening a different browser account from the connected account. Verified in `GoogleCalendarIndicator.googleDay`.
- low — A `calendar=failed` query persists through successful refresh and continues displaying an error. Verified in `AccountPreferencesTab.refresh`.
- medium — Calendar network calls hold the same user lock used by HatCast decision transactions; slow Google responses can delay a concurrent decision. Verified in `GoogleCalendarEvents` and the decision services.
- medium — Disconnect does not invalidate a pending OAuth state, permitting a later callback to reconnect. Verified in OAuth controller disconnect and callback.
- medium — Event-detail and agenda participation tests do not verify Calendar role/delete operations at the invocation boundary, including proxy isolation; verification-gap review inspected the tests and call sites.


## Verification

- Run focused Angular and API tests, the Angular production build and relevant migration tests; verify that tests actually execute.
- Manually inspect mobile and desktop, keyboard interaction, own/proxy modes and a real Google OAuth test account when configuration is available; report any external setup or consent-verification limitation.

### Vérifications locales du 10 novembre 2026

- API Calendar : `cd services/api && ./gradlew test --tests 'com.hatcast.api.calendar.*'` — 24 tests exécutés, réussis. Ils couvrent le consentement annulé et l’état OAuth lié à la session, l’isolation/chiffrement/déconnexion, les états free/busy et erreurs Google simulées, les opérations create/update/delete, le marqueur de propriété, la reprise, les tombstones, et deux scénarios transactionnels concurrents H2.
- Non-régression API : les suites `AvailabilityControllerIntegrationTest`, `AvailabilityProxyAccessSeedIntegrationTest`, `CompositionParticipationIntegrationTest` et `CompositionGapFillIntegrationTest` passent avec les tests Calendar.
- Angular : huit suites ciblées (sondage, dialogue, onglets Dispos/Équipe/Infos, indicateur, synchronisation et retour OAuth) — 194 tests exécutés, réussis. Le build Angular production passe ; avertissements Sass et budgets SCSS existants signalés par le build.
- `git diff --check` : OK. La migration V86 est exécutée dans les tests H2 ; appliquée aussi sur PostgreSQL 16 local isolé avec tables parentes minimales, insertion et rollback transactionnel. La chaîne Flyway complète sur PostgreSQL reste non vérifiée.
- Les réponses Google sont simulées : aucun consentement réel ni configuration OAuth distante n’a été exécuté. Les vérifications visuelles mobile/desktop, clavier, lecteur d’écran et compte Google réel restent à faire. Checklist M3 : contrôles Material, statut textuel annoncé, cibles des actions de l’indicateur et respect de `prefers-reduced-motion` implémentés ; rendu et cibles doivent encore être vérifiés visuellement, sans waiver déclaré.
- Concurrence : les opérations Calendar et les décisions HatCast utilisent des verrous distincts ; une révision et une opération en attente sont journalisées avant l’appel réseau. Si une décision change pendant l’appel, la réponse signale le conflit et conserve le journal pour reprise ; une suppression incertaine empêche une recréation non vérifiée. Les appels Google ont des délais limites de 3 s pour la connexion et 8 s pour la réponse.

### Audit automatisé de la matrice

| Ligne | Tests exécutés (succès et erreur) | Résultat |
|---|---|---|
| Connect | `GoogleCalendarOAuthTest`: successful consent, cancellation clears state; `google-calendar-sync.service.spec.ts`: agreement and cancellation | Réussis, Google simulé |
| Check | `GoogleCalendarAvailabilityTest`: free, busy, own-event indeterminate, partial API errors, missing time; `google-calendar-indicator.spec.ts`: stale response | Réussis, Google simulé |
| Add | `GoogleCalendarEventsTest`: create and retry, failed create rollback and retry, tombstone, concurrent creates; sync service failure/retry | Réussis, Google simulé et transactions H2 |
| Participate / withdraw | `GoogleCalendarEventsTest`: confirmation and withdrawal, role update foreign marker and failure/retry, withdrawal failure/retry, stale retry | Réussis, Google simulé et transactions H2 |
| Proxy | `event-dispos-tab.spec.ts`: proxy or stale response never syncs; `GoogleCalendarEventsTest`: unauthorized event never accesses a calendar | Réussis |
| Disconnect | `GoogleCalendarGrantStoreTest`: expired grant, user isolation, deletion of grant while tracking remains; `GoogleCalendarSecurityIntegrationTest`: authentication and CSRF | Réussis, H2 |

Ces tests ne remplacent pas la recette visuelle, le compte Google réel ni une exécution complète Flyway PostgreSQL.

### Vérifications complémentaires du 10 novembre 2026 — concurrence Calendar

- Suite finale `./gradlew test --tests 'com.hatcast.api.calendar.*' --tests '*AvailabilityControllerIntegrationTest' --tests '*AvailabilityProxyAccessSeedIntegrationTest' --tests '*CompositionParticipationIntegrationTest' --tests '*CompositionGapFillIntegrationTest'` : 88 tests, 10 suites, aucune erreur ni test ignoré. `git diff --check` réussit.

- Test d’intégration H2 : une vraie requête de disponibilité `PUT /availability/me` est enregistrée pendant qu’une écriture Google simulée est en attente ; la synchronisation précédente signale le changement et conserve `CREATE` en attente. Des tests Calendar supplémentaires couvrent la restauration concurrente après suppression confirmée et le blocage de recréation après suppression ambiguë.
- PostgreSQL 16 isolé en conteneur éphémère : V86 et V87 appliquées sur des tables parentes minimales ; une insertion Calendar non validée et son verrou dédié restent ouverts tandis qu’une transaction de décision modifie le journal et commit sous un délai d’une seconde. Le conteneur est supprimé après vérification. Cette preuve SQL ne remplace pas une exécution complète des tests applicatifs ni de la chaîne Flyway sur PostgreSQL.
- Les tests utilisent Google simulé. Aucun compte OAuth réel n’a été configuré ni interrogé. Une réponse Google 404 ambiguë laisse le journal et l’identité en attente ; aucune recréation n’est autorisée sur une simple présomption.

### Vérifications complémentaires — reprise après revue

- API : 99 tests sur 11 suites Calendar, disponibilité et participation, tous réussis sans test ignoré ; Google simulé.
- Angular : 10 suites ciblées, 201 tests réussis, dont les surfaces Dispos, Équipe, Infos, les appels de participation et les services Calendar. Build production réussi, avec avertissements Sass et budgets SCSS préexistants.
- PostgreSQL 16 éphémère : migrations V86 à V89 appliquées sur des tables parentes minimales, insertion puis rollback transactionnel ; conteneur de test arrêté. La chaîne Flyway complète n’a pas été exécutée sur PostgreSQL.
- Reprise : intention personnelle enregistrée avec la décision HatCast, journal consultable par membre, rapprochement par marqueur avant suppression d’une création interrompue, et intention du premier ajout conservée avant le consentement. Les résultats Google restent simulés ; une suppression ambiguë demeure en attente.
- Le modèle ne distingue pas un horaire réel à minuit Paris d’un horaire absent. Aucun compte OAuth réel ni contrôle visuel mobile/desktop, clavier ou lecteur d’écran n’a été disponible pour cette vérification.

### Verification after review corrections — 10 November 2026

- API: 109 tests in 11 suites passed, zero failures or skips, including availability, proxy, participation, Calendar journal and simulated Google operations.
- Angular: 201 tests in 10 targeted suites passed. Production build passed with existing Sass and SCSS-budget warnings. No frontend changes followed this build.
- Targeted review corrections include atomic journal completion, explicit-create recovery, multiple roles, proxy intent preservation, stale create/delete reconciliation, account isolation and retry persistence. Tests simulate Google; a real OAuth account and manual mobile, desktop, keyboard and screen-reader checks remain outstanding.
- V86–V89 were previously checked against an isolated PostgreSQL 16 instance with minimal parent tables; full Flyway and application tests against PostgreSQL remain outstanding. BUG-115 records the unresolved midnight ambiguity.

### Local OAuth recipe — 10 November 2026

- A dedicated local OAuth client and the Calendar API were configured in the HatCast Google Cloud project after explicit user authorization. The client secret and encryption key are kept only in the ignored worktree-local configuration.
- The user personally granted the requested Google permissions. HatCast displayed the connected account; opening the availability dialog performed a real Google free/busy check and displayed the result. No calendar event was created during this check. Google displayed its unverified-app warning for the test client.
- UX feedback implemented: a single Google calendar-menu entry, a direct choice between connecting and a one-off addition, and a discreet availability-check action. Targeted Angular tests: 79 passed; production build passed.
- The recipe uses a temporary localhost callback bridge because the dynamically assigned front port differs from the registered callback port. This is local test configuration, not a deployment configuration. Google event creation, update and withdrawal remain to be validated with a real calendar.
