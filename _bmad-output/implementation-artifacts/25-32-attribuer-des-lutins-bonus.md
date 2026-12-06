---
status: done
feature_branch: feat/25-32-attribuer-des-lutins-bonus
baseline_commit: e359ccfed3981ab31a89a52fc82b39eb1a77901c
---

# Story 25.32 — Attribuer des lutins bonus

Status: done

## Story

En tant que membre invité de l’Avent, je veux retrouver mon lutin dans la course de traîneaux et le télécharger après sa révélation, même si mon quiz bonus est encore en préparation.

## Acceptance Criteria

1. **Affectations.** Préparer quatre lutins bonus, les 11, 15, 19 et 23 décembre 2026 à Paris. Vérifier les comptes et les dates côté catalogue et cible autorisée, confirmer le consentement et réutiliser les portraits acceptés disponibles. Conserver les identités et références dans le brief local ignoré de Git, `.local/25-32-attribuer-des-lutins-bonus.md`.
2. **Quiz en préparation.** Une affectation privée accepte un portrait validé et une identité stable dès la préparation. La case quotidienne reste jouable normalement. Si le quiz bonus est en préparation, la confirmation à temps de la réponse quotidienne affiche « Cadeau surprise ! » et le nom du lutin qui offre cinq points. Aucune réponse bonus n’est attendue. Ces points entrent au classement lors de la révélation quotidienne. Ils sont attribués une seule fois, sans modifier la série, et ne se cumulent pas avec le supplément du quiz bonus pour un même jour. La finalisation conserve la date, l’identité et les résultats existants.
3. **Course de traîneaux.** Associer chaque compte membre vérifié à son portrait. Le rendu de la course utilise le portrait associé selon les règles existantes d’éligibilité, de révélation et de score. La préparation du quiz ne conditionne pas cette association.
4. **Téléchargement.** À partir du lendemain de la date attribuée à Paris, son propriétaire peut télécharger l’illustration associée avec le cadeau, même si le quiz bonus attend sa validation. Les contrôles existants d’accès privé et de révélation s’appliquent aux deux images.
5. **Vérification.** Vérifier avec des données fictives un lutin en préparation puis son passage à un quiz complet, l’absence d’accès anticipé, le contrôle du compte propriétaire, le rendu dans la course et le téléchargement, puis vérifier les quatre affectations sur chaque cible explicitement autorisée.

**Couverture produit** — Epic 25, stories 25.27, 25.28, 25.30 et 25.31.

## Acceptance Criteria — Material 3 (UI)

Réutiliser les commandes existantes dans les surfaces Advent. Toute adaptation Angular suit [FRONTEND_UI](../../docs/v2/technical/FRONTEND_UI.md), [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md) et [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md). Vérifier sur mobile les cibles de 44 px minimum, les libellés accessibles et l’isolation des styles.

## Tasks / Subtasks

- [x] Inventorier et préparer les quatre portraits privés avec cadeau et les fiches opérateur (AC 1, 4).
- [ ] Confirmer les consentements et les comptes correspondants avant publication (AC 1, 4).
- [x] Faire évoluer le catalogue et le runtime pour gérer une affectation en préparation, puis sa finalisation. Mettre à jour la documentation normative et opérateur (AC 1, 2).
- [x] Vérifier les associations de course et de téléchargement et leurs droits avec des comptes de test (AC 3, 4).
- [ ] Appliquer les associations nominatives sur la cible autorisée et vérifier leur rendu (AC 3, 4).
- [x] Vérifier par des tests ciblés du catalogue, de l’API et de l’interface. Valider les quatre fiches et dates en mémoire contre le catalogue actuel (AC 5).
- [ ] Publier et synchroniser sur la cible autorisée puis vérifier les quatre affectations (AC 5).

## Dev Notes

Le [contrat du catalogue](../../docs/v2/technical/AVENT_CATALOGUE.md) et son [validateur](../../scripts/v2/advent-catalogue-validation.mjs) exigent aujourd’hui une contribution complète pour une affectation bonus. L’état en préparation est une évolution demandée. Utiliser les associations existantes `HATCAST_ADVENT_RACE_PORTRAITS` et `HATCAST_ADVENT_GIFT_ILLUSTRATIONS` et vérifier comment elles interagissent avec l’accès au téléchargement. Garder les portraits, les anecdotes, les réponses et les correspondances compte/portrait hors de Git. La synchronisation cloud suit les autorisations propres à chaque cible.

## Dev Agent Record

- 2026-12-06 — Story cadrée et worktree démarré.

- 2026-12-06 — Migration V97 vérifiée sur H2 et PostgreSQL jetable. Les quatre PNG privés et leurs fiches opérateur ont passé le validateur. Les tests ciblés couvrent le passage de la réservation au quiz jouable, la course, l’embargo et le téléchargement propriétaire.
- Material 3 — Réutilisation du bouton icône Material dans le calendrier, libellé français et cible de 44 px. Le changement est isolé à l’Avent. Le contrôle visuel sur téléphone reste à faire.

## Cadeau surprise

- [x] Enregistrer et compter exactement une fois les cinq points du cadeau (AC 2).
- [x] Afficher la surprise accessible sur mobile, avec le nom du lutin et un texte invitant à lui envoyer un bisou (AC 2).
- [x] Vérifier les cadeaux de Vivi et Victor en recette locale et couvrir les quiz bonus jouables par les tests de non-régression (AC 5).

## Review

- Le workflow Cloud Run transmet le secret du mapping de téléchargement de l’environnement.
- Le catalogue refuse une référence PNG partagée entre une affectation bonus et une autre case. L’API masque les associations ambiguës si les données de la cible divergent.
- Le changement de référence après la révélation demande une coordination de la base et des deux mappings. La procédure documente la fenêtre d’indisponibilité possible.

- Cadeau de cinq points — 89 tests API et 250 tests Angular passent. V98 passe sur H2 et PostgreSQL jetable. Le parcours de Vivi est vérifié sur mobile simulé via Tailscale. Le cadeau de Victor et sa révélation sont vérifiés via l’API locale avec dates simulées. Les réponses déjà enregistrées ne sont pas modifiées à l’installation.

- Clôture locale — Réconciliation avec les votes du cadeau et la chronologie du classement. Les cinq points y figurent comme gain distinct. Suites Avent API et Angular, vérifications catalogue et PostgreSQL jetable passées. Les actions de publication et de synchronisation restent soumises à l’autorisation propre à chaque cible.
