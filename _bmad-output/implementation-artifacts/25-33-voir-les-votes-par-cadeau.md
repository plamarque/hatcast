---
status: done
context:
  - AGENTS.md
  - docs/v2/technical/FRONTEND_UI.md
  - _bmad-output/planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md
  - _bmad-output/planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md
  - _bmad-output/planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md
  - _bmad-output/planning-artifacts/mockups/25-33/02-cadeau-ouvert.png
feature_branch: feat/25-33-voir-les-votes-par-cadeau
baseline_commit: e359ccfed3981ab31a89a52fc82b39eb1a77901c
---

# Story 25.33 : Voir les votes par cadeau

Status: done

## Story

En tant que membre de la troupe, je veux rouvrir un cadeau joué et voir comment la troupe a voté, afin de comparer mon choix aux autres réponses et de relire les anecdotes.

## Acceptance Criteria

1. Depuis le calendrier, le membre touche un cadeau joué et révélé. Sur le résultat historique, la section « Les résultats complets » indique le total et, pour chacun des trois choix dans l’ordre du quiz, son nombre de votes et son pourcentage arrondi. Un choix sans récit garde son compteur et un total nul affiche « Aucun vote ».
2. Dans le résultat historique, le bandeau conserve le résultat personnel et le score. Les trois anecdotes apparaissent une seule fois, dans les en-têtes des panneaux. L’anecdote fausse porte le libellé visible « Anecdote fausse » et un contour distinctif, panneau replié ou déplié. Lorsque le membre a choisi une autre anecdote, son panneau porte « Ton choix ». La conclusion rédigée dans le formulaire, lorsqu’elle existe, est affichée intégralement entre le score et « Les résultats complets », même quand les trois panneaux sont repliés. En son absence, omettre cet espace. Chaque panneau conserve son récit complet. Lorsqu’une projection nominative est autorisée, la liste des personnes qui ont choisi cette réponse figure sous le récit. Pour les votes déjà enregistrés, afficher uniquement les agrégats tant que la publication nominative n’a pas été validée. Avant d’introduire la projection nominative pour les futurs votes, valider la règle d’accès et informer le membre avant la confirmation du vote.
3. Les agrégats comptent les réponses enregistrées pendant le jour du quiz en Europe/Paris. Les réponses tardives ne font pas varier le total. La projection est privée et disponible côté serveur uniquement après la révélation et pour un membre actif de la troupe concernée. Le quiz quotidien et le bonus ont chacun leurs compteurs dans leur propre résultat. Le cadeau du 25 reste un bilan.
4. Si les statistiques sont temporairement indisponibles, le résultat et les récits restent lisibles. Un état indisponible est distinct de zéro vote.

## Acceptance Criteria — Material 3 (UI)

- Réutiliser les panneaux Angular Material des histoires. Le repère « Anecdote fausse » est annoncé dans l’en-tête du panneau et sa couleur complète le libellé visible. Les compteurs et leur libellé accessible restent lisibles au clavier, en mouvement réduit et à 320 px avec zoom. Conserver des cibles tactiles d’au moins 44 px.
- Utiliser les tokens isolés de l’Avent. Contrôler le contraste, l’absence de débordement sur les titres longs et l’isolation des styles dans HatCast en suivant la checklist [FRONTEND_UI](../../docs/v2/technical/FRONTEND_UI.md).
- Appliquer [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md), [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md) et la [stratégie d’isolation](../test-artifacts/test-design-advent-visual-isolation.md).

## Tasks / Subtasks

- [x] Ajouter la projection agrégée privée côté API et couvrir la frontière de minuit, l’accès, les votes tardifs et le bonus.
- [x] Ajouter les compteurs dans les panneaux existants et vérifier le parcours calendrier → cadeau ouvert → histoire dépliée.
- [x] Mettre à jour les contrats produit et effectuer les vérifications mobiles.
- [ ] Faire valider les règles de publication des noms avant de livrer des listes nominatives.

## Dev Notes

Les [captures du calendrier et du résultat](../planning-artifacts/mockups/25-33/) utilisent l’application Angular et des données fictives. Les noms dans la capture illustrent le placement après validation. Les compteurs concernent la consultation historique, dans le panneau du quiz sélectionné.

## Verification

- Production Angular build passed.
- AdventMemberGameTest and AdventMemberSecurityTest passed (60 tests).
- Three targeted Chromium scenarios passed, including calendar history, daily and bonus results, unavailable and zero totals, keyboard, reduced motion and 320 px at 200% text.
- Advent theme tokens, panel accessibility and touch targets checked.
- After review patches, the production build, two affected Kotlin tests, and the historical daily/bonus Chromium scenario passed again.

## Review Triage Log

| Finding | Verdict | Evidence and route |
|---|---|---|
| Prior troupe votes after reconfiguration | false | The environment hosts one Advent game and uses one configured access troupe. The query follows that game's existing answer ownership. Reusing the environment for a second game would need a separate lifecycle decision. |
| Operator votes on the real quiz date | false | The aggregate counts on-time votes irrespective of ranking eligibility. The real date bounds and late flag apply to all voters. |
| Simulated confirmations use the real answer timestamp (blind) | low | Actual timestamps determine the aggregate. Isolated simulation can omit an otherwise valid test ballot. Deferred to BUG-161. |
| Failed historical bonus read has no calendar feedback | medium | The history catch sets the shared error; patch the calendar feedback guard. |
| Replay between result and totals reads | low | A concurrent operator reset can invalidate a previously displayed personal result. Aggregate availability is still fenced by session and current result in the browser; this rare mutation does not apply to ordinary members. |
| Late flag not independently exercised | low | The old test placed the late row outside the eligible interval; patch the fixture. |
| Bonus and daily fixtures share content | low | Distinct content makes the bonus selection regression observable; patch the existing browser scenario. |
| Simulated vote missing from totals (edge) | low | Same isolated timestamp limitation as BUG-161. |
| Recorded bonus after midnight with stale browser date | low | When the freshly read calendar reports a revealed outcome, it takes the history path. A calendar left open across the date boundary may need reopening to obtain the updated projection. |
| Inconsistent response counts | low | Reject malformed totals before calculating percentages. |
| Bonus HTTP query forwarding | low | The service and browser fixture alone do not exercise controller parameter binding; patch MockMvc coverage. |
| Historical tab switch | low | The switch forwards the calendar origin; add a browser regression to protect it. |
