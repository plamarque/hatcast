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

## Requirements & Constraints

- Each published daily quiz has three choices and accepts one confirmed answer. Optional complete anecdotes can accompany choices. The false choice, explanations and points remain private until the next midnight in Paris. Late answers reveal immediately and earn no points.
- The daily score reflects correctness, timely participation and streaks. Missed days leave streaks intact. Bonus quizzes follow their normal quiz and use independent answers and seen states. A late bonus is available once the normal quiz has been played and its eligible result shown.
- On December 25, players match seven anecdotes to seven new elves for up to 25 points. On December 26 at midnight in Paris, reveal the matching results and final ranking. Final score ties share a rank.
- Active Externe guests can play and see their own results under ordinary publication and reveal rules. Their participation does not count toward the ranking. Editing, private preview and isolated test permissions are independently authorized.
- Future content, unrevealed answers and other players’ private responses remain protected through API responses, errors, caches, assets and derived scores. Participation measurement and reminders contain no quiz content or answers.

## Technical Decisions

- Enforce troupe access, identity, date and reveal permissions on the server. Keep real Paris time separate from authorized simulated time. Isolate environment data and shared reset controls, and limit previews to the explicitly authorized organizers.
- Separate game state and quiz content. Preserve recorded answers, seen states, and concurrency guarantees for confirmation and cross-device recovery. Keep portraits and the preparation catalogue private. Served content comes from the environment database and synchronization must detect conflicts with authorized local edits.
- Keep scheduled reminder attempts separate from device subscriptions. A reminder link follows the same access, date and reveal rules as any other direct link.

## UX & Interaction Patterns

- Use the isolated Advent visual identity with Material controls and the mobile-first accessibility floor. Check keyboard focus, readable labels, text enlargement, touch targets, reduced motion and non-color state cues.
- Keep confirmation neutral until reveal. Prioritize eligible unseen results when a player returns and show the normal result before any bonus. Calendar states distinguish locked, missing, available, pending and revealed content.
- Direct links resume the normal journey and preserve first discovery and eligible result priority. Clearly show test and preview modes to the authorized user. Tell guests before they answer that they are playing outside the ranking.

## Cross-Story Dependencies

- Private content preparation supports the member journey. Preview, direct links, reminders and calendar projections depend on the same access and disclosure boundaries.
- Bonus assignment and matching affect result and ranking projections alongside daily answers. Check guest exclusion on the ranking, race and final podium while preserving personal reveal behavior.
