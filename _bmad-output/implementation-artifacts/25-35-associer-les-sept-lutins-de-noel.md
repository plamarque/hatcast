---
feature_branch: feat/25-35-associer-les-sept-lutins-de-noel
baseline_commit:
---

# Story 25.35 : Associer les sept lutins de Noël

Status: done

## Story

En tant que **joueur de l’Avent**, je veux retrouver à qui appartiennent sept anecdotes de personnes qui gravitent autour de La Malice, afin de découvrir sept nouveaux lutins et de gagner jusqu’à 25 points lors du bouquet final du 25 décembre.

## Acceptance Criteria

1. **Ouverture.** Le cadeau du 25 donne accès au méga quiz aux membres Avent autorisés du 25 décembre à 00 h jusqu’au 26 décembre à 00 h exclue, heure de Paris, après une éventuelle révélation prioritaire. Le jeu présente sept titres d’anecdotes et sept portraits nommés. Une publication incomplète laisse le bilan de Noël accessible. [Demande produit ; AD-1, AD-3]
2. **Association.** À gauche de chaque titre, la tête de lutin avec un point d’interrogation ouvre le sélecteur. Le joueur fait défiler les portraits et leurs prénoms, puis en choisit un. Chaque portrait occupe un seul emplacement. Le joueur peut retirer un portrait, le déplacer vers une carte vide ou échanger deux portraits placés. Toute modification est réversible avant confirmation.
3. **Confirmation.** Le jeu affiche la progression « X sur 7 associés » et permet de confirmer une fois les sept associations complètes. Le serveur vérifie la fenêtre de jeu, les sept identifiants attendus de chaque côté et leur unicité. Une confirmation définitive est enregistrée par membre, y compris en cas de réessai ou d’envoi concurrent. Un envoi incertain se résout en relisant la réponse enregistrée. [Proposition UX ; AD-3]
4. **Résultat.** Le serveur attribue respectivement 0, 2, 4, 7, 10, 14, 19 et 25 points pour zéro à sept bonnes paires. Le 26 décembre à 00 h, heure de Paris, le résultat et le podium final deviennent accessibles. À la révélation, le joueur voit son total et les bonnes associations, avec comparaison à ses propres choix. Avant la révélation publique, les données servies aux joueurs, y compris les rangs et scores, gardent la solution et les points en attente privés. Le classement, le podium et la chronologie utilisent le même total révélé. [Demande produit ; AD-1, AD-4]
5. **Recette privée.** Vérifier les modes d’essai existants et l’exclusion des comptes de prévisualisation du classement public. Utiliser sept exemples fictifs pour la maquette et les tests. Les vraies anecdotes, portraits et solutions suivent le circuit privé du catalogue. [AD-1, AD-2 ; procédure catalogue]

## Acceptance Criteria — Material 3 (UI)

- **M3-1. Contrôles.** Boutons Material pour sélectionner, retirer et confirmer. Si le sélecteur s’ouvre en dialogue, utiliser MatDialog avec retour du focus vers la carte.
- **M3-2. Thème.** Appliquer les tokens, typographies et animations isolés Avent. Vérifier les styles calculés et le rendu d’un écran HatCast ainsi que les éventuels overlays.
- **M3-3. Mobile et accessibilité.** Vérifier à 320, 375, 390 et 430 px, puis sur tablette et ordinateur. Les cibles font au moins 44 × 44 px, idéalement 48 × 48. Le défilement reste naturel autour des cartes. Tous les placements et corrections fonctionnent par appui et au clavier, avec noms français, focus visible et annonce des déplacements. Les états restent compréhensibles sans la couleur et avec la réduction de mouvement.
- **M3-5. Revue.** Parcourir la [checklist Material 3 et UX-DR11](../../docs/v2/technical/FRONTEND_UI.md) et documenter les écarts. Références Avent : [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md), [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md#ad-7--identité-visuelle-avent-isolée-adopted) et [tests d’isolation](../test-artifacts/test-design-advent-visual-isolation.md).

## Tasks / Subtasks

- [x] Valider la maquette mobile du quiz avec les titres, le sélecteur et les portraits à gauche. (AC 1–3, M3-1 à M3-3)
- [ ] Valider les décisions encore ouvertes et aligner SPEC, DOMAIN et les contrats Avent sur le nouveau calendrier. (AC 1, 3–5)
- [ ] Brancher le front depuis [la page Avent](../../apps/web/src/app/pages/advent-test/advent-test.ts). Réutiliser côté serveur les règles d’accès, d’horloge et de classement du [jeu membre](../../services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberGame.kt). Préparer les sept contributions selon [la procédure privée](../../docs/v2/technical/AVENT_CATALOGUE.md). (AC 1–5)
- [ ] Exécuter les suites ciblées avec `npm run test` sous `apps/web` et `./gradlew test` sous `services/api`. Couvrir les huit valeurs du barème, paires invalides, réessais et concurrence, échéances à Paris, confidentialité et cohérence du podium. Faire une recette mobile incluant placement, échange, confirmation et révélation. (AC 1–5, M3-5)

## Dev Notes

### Parcours proposé

Le cadeau du 25 ouvre sur « Découvre qui se cache derrière cette anecdote » et « Jusqu’à 25 points ! » avec le barème accessible. Les sept titres défilent verticalement. Le sélecteur présente un portrait avec son prénom à la fois. Une fois les sept visages placés, « Valider mes associations » enregistre la grille entière.

### Calendrier validé

Le méga quiz se joue toute la journée du 25 décembre, heure de Paris. Les résultats du 24 restent révélables le 25 et le classement est consultable en attendant. Le 26 décembre à 00 h, le résultat du méga quiz devient révélable et le podium final intègre ses points.

### Règles du classement et de la confirmation
- **Classement.** Les points s’ajoutent au score. Les membres à égalité partagent leur rang, y compris au classement final.
- **Confirmation.** La validation requiert sept associations. Les détails des récits restent de côté pour une décision ultérieure sur l’écran de révélation.

### Contrat existant à faire évoluer

Le calendrier serveur expose historiquement la case dans l’état `christmas`. Le nouveau parcours préserve la révélation du quiz du 24 et prévoit le bilan de Noël si les sept contributions ne sont pas prêtes.

## Dev Agent Record

### Change Log

- 2026-12-06 — Cadrage du méga quiz et proposition d’interaction mobile.

- 2026-12-13 — Product review accepted. The results-page redesign remains a separate story. Private contributions stay outside Git.
