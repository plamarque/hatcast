# Epic 25 Context: Discover La Malice through an Advent calendar

<!-- Compiled from planning artifacts. Edit freely. Regenerate with compile-epic-context if planning docs change. -->

## Goal

Help La Malice discover the people and stories around the troupe through 24 daily Advent quizzes, occasional surprise bonuses and a Christmas matching finale. Players can revisit revealed content and follow a friendly ranking. Active guests can share the quiz experience with their Externe role and play outside the ranking.

## Stories

- Story 25.1: Open an Advent door in isolated development
- Story 25.2: Answer the quiz after opening a door
- Story 25.2a: Restart an isolated test session
- Story 25.3: Discover and recover the quiz result
- Story 25.3a: Prepare and play validated quizzes
- Story 25.3b: Manage and synchronize the private Advent catalogue
- Story 25.4: See the friendly ranking
- Story 25.5: Browse the calendar and past content
- Story 25.6: Enter the Advent experience from HatCast
- Story 25.7: Invite members to the daily quiz
- Story 25.8: Refine the Advent art direction
- Story 25.9: Measure actual participation
- Story 25.10: Découvrir le calendrier de l’Avent
- Story 25.11: Générer un classement fictif pour les tests
- Story 25.12: Retrouver le lutin endormi après avoir joué
- Story 25.13: Run Advent regression tests in CI
- Story 25.14: Give Advent CTA snow realistic volume
- Story 25.15: Preserve the Advent surprise and preview production content
- Story 25.16: Test Advent reminders on a real device
- Story 25.17: Dynamiser les écrans de résultat de l’Avent
- Story 25.18: Open the private Advent preview from the account menu
- Story 25.19: Open future Advent gifts in development test mode
- Story 25.20: Record the complete Advent member journey
- Story 25.21: Célébrer le bilan de Noël
- Story 25.22: Discover full Advent stories
- Story 25.23: Ouvrir un quiz Avent par son URL
- Story 25.24: Célébrer le podium final
- Story 25.25: Lire les anecdotes complètes avant de choisir
- Story 25.26: Modifier un quiz Avent avant son jour
- Story 25.27: Capturer les contributions Avent supplémentaires
- Story 25.28: Quiz bonus Avent
- Story 25.30: Rejouer la course des traîneaux
- Story 25.31: Utiliser son lutin comme avatar
- Story 25.32: Attribuer des lutins bonus
- Story 25.33: Voir les votes par cadeau
- Story 25.34: Chronologie des points
- Story 25.35: Associer les sept lutins de Noël
- Story 25.36: Bonus portrait lutin
- Story 25.37: Jouer à l'Avent hors classement comme Externe
- Story 25.38: Révéler le palmarès final de l’Avent
- Story 25.39: Admirer le lutin d’un résultat passé

## Requirements & Constraints

- Active eligible members discover one daily quiz through December 24. A timely answer is final. A missed quiz can be played once later for an immediate personal result. An optional bonus follows the normal quiz and is independently resumable. One calendar gift represents both results.
- Release pending results at the following midnight in Paris. On return, resolve the member’s unseen eligible results in priority order. Protect other members’ individual choices and submission times even after a reveal.
- Each correct daily or bonus quiz answer earns 10 points and each timely answer earns one participation point. Each non-overlapping group of three consecutive correct answers earns two bonus points. Count the daily quiz before its bonus. Incorrect answers reset the streak and missed days preserve it. Applicable gifts also count toward the total. A late answer earns no points and does not change streaks. Keep the ranking, timeline, replay and podium consistent for the same evaluation time.
- The December 25 matching game closes at midnight in Paris. Its results and points become available December 26. The awards ceremony ends on the final podium, preserves shared ranks and leaves the awards available for consultation.
- Only the separately authorized preview audience may inspect future content. Preview players are excluded from the public ranking. Shared simulation and reset require an isolated development environment.

- Eligible Externe guests can play outside the ranking, read personal results and opt into reminders. The ordinary publication and reveal rules apply.

## Technical Decisions

- Enforce membership, preview identity, server time and content release on every protected read, including derived statistics and media requests. Keep private contributions, solutions and portraits out of public bundles, logs and caches.
- Keep quiz content separate from participation and seen state. Operator work targets an explicitly identified environment and preserves existing answers, awards and game state. Content served from an environment reflects its own database, including authorized edits.
- Preserve ordering and consistency on retries, concurrent submissions and cross-device resumption. Normal and bonus answers are distinct. Tie handling, bonuses, excluded accounts and final-game points must have the same meaning on every ranking surface.

## UX & Interaction Patterns

- Use the Advent visual identity within its own styling boundary, including overlays. Provide accessible Material controls, French labels, visible focus, generous touch targets and a reduced-motion presentation. Validate text enlargement, narrow screens and isolation from other HatCast pages.
- Make the waiting state neutral. Calendar, notifications, direct links and previews respect pending result priority. Give each optional story sufficient space to be read and provide recovery when content is missing.
- After confirming the Christmas game, Foletto invites players back the next day. The awards sequence reveals a distinction, its recipients and their performance before the podium. Maintain access to results after the animation and clearly identify a provisional preview.

- Show guests their hors classement status before they answer.

## Cross-Story Dependencies

- The private catalogue and portrait bindings support content editing, bonus gifts, avatar adoption, replay and the final ceremony. Ownership and release controls also apply to newly derived media.
- The ceremony builds on the Christmas matching game, the member ranking and the existing private preview, including their time boundaries, access rules and shared ranks.
