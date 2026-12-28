---
id: 4
type: story
title: "Ouvrir Avent et Sondages depuis la grille des apps"
parent: epic-29
covers: ["E29-REQ-16", "E29-REQ-17", "E29-REQ-18", "E29-REQ-19", "E29-REQ-20", "E29-REQ-21", "E29-REQ-24", "E29-REQ-25", "E29-REQ-26", "E29-REQ-27", "E29-REQ-29"]
invariants: ["INV-4"]
context: ["SPEC.md","docs/v2/technical/FRONTEND_UI.md","_bmad-output/planning-artifacts/ux-hub-a-faire.md"]
after: ["23.27"]
refined: true
hitl: true
risk: medium
---

# Ouvrir Avent et Sondages depuis la grille des apps

## Description

En tant que membre, je veux retrouver les anecdotes et le classement de l’Avent 2026 après le 15 janvier et ouvrir les sondages de ma troupe depuis la même grille.

## Requirements

- **E29-REQ-16** — Sur mobile et ordinateur, une icône grille « Applications » remplace le logo à droite de la barre de navigation.
- **E29-REQ-17** — La grille conserve toujours l’entrée du menu de troupe avec son nom et son logo ou son visuel de remplacement.
- **E29-REQ-18** — Dans le menu de la troupe, HatCast maintient l’accès à l’agenda de saison selon les droits existants.
- **E29-REQ-19** — Les statistiques collectives restent accessibles depuis la grille selon les droits existants. Mes stats conserve son raccourci personnel.
- **E29-REQ-20** — Sondages apparaît pour la troupe courante selon le réglage et les droits de 23.27. La désactivation masque l’entrée et bloque l’accès direct.
- **E29-REQ-21** — Au changement de troupe, la grille actualise le nom, le logo et les accès de troupe sans modifier l’accès global à l’Avent.
- **E29-REQ-24** — Seul un administrateur de plateforme peut activer ou désactiver le module Avent pour tout HatCast. Le serveur vérifie ce droit et conserve le réglage.
- **E29-REQ-25** — Avent actif, les membres éligibles retrouvent l’édition 2026 sans date de fermeture automatique, même sans participation. Seule la désactivation administrative ferme le module. Le calendrier donne accès aux anecdotes publiées, au bilan et au classement final selon les droits existants.
- **E29-REQ-26** — Avent inactif, HatCast masque les accès membres et refuse les liens directs et les requêtes de contenu. La réactivation restitue les données conservées.
- **E29-REQ-27** — La grille propose Avent puis Sondages parmi les apps disponibles. Le cadeau devient l’icône de l’entrée Avent dans la grille et quitte la barre de navigation. La consultation après le 15 janvier ne déclenche aucune ouverture automatique ni modification des scores, séries ou récompenses.
- **E29-REQ-29** — Quand Avent est actif, la grille propose une entrée distincte « Avent-première » uniquement aux administrateurs désignés et vérifiés par le serveur. Elle remplace le lien du menu de compte et ouvre /avent?preview=1. Le réglage global seul ne confère aucun droit de prévisualisation.

## Invariants & Boundaries

- INV-4 — Conserver Mes stats. La désactivation des statistiques collectives reste hors périmètre.
- Réutiliser les droits de Sondages et les règles de confidentialité de l’Avent. Le catalogue privé, les réponses individuelles et les contrôles de test restent protégés.
- À la mise en service, activer l’édition 2026 pour assurer la continuité. La date du 15 janvier cesse de conditionner l’accès. Conserver les règles de jeu jusqu’à cette date incluse, puis proposer la consultation sans échéance.
- Adapter SPEC.md et les règles serveur de l’Avent ensemble. Distinguer la consultation durable des échéances du jeu, des films et des rappels.

## Parcours et critères de recette

1. Depuis l’accueil, ouvrir Applications au clavier ou au toucher. Le nom et le logo de la troupe ouvrent son menu. L’agenda de saison et les statistiques respectent les droits en vigueur. Fermer la grille restitue le focus au bouton.
2. Avec un même compte, passer de la troupe A à la troupe B. Seule A active Sondages. L’entrée et le lien direct fonctionnent dans A. Dans B, l’entrée disparaît et le serveur refuse l’accès. Le cadeau reste disponible dans les deux troupes si Avent est actif.
3. Désactiver Avent depuis l’administration de plateforme. Après actualisation, les deux entrées disparaissent partout. Une session déjà ouverte ne peut plus charger de contenu. Réactiver le module restitue le même classement et les mêmes anecdotes. Un administrateur de troupe ne peut pas modifier le réglage.
4. Un administrateur désigné ouvre Avent-première depuis la grille. Un compte non autorisé ne voit pas cette entrée et ne peut pas obtenir les contenus privés par URL ou API. Vérifier aussi le changement de compte sur le même appareil.
5. Le 16 janvier et plusieurs mois plus tard, ouvrir une anecdote publiée, le bilan et le classement. Une tentative de réponse tardive ne modifie aucune donnée. Vérifier le retour à la page d’origine et la conservation des restrictions de publication.

## Points d’intégration

- Réutiliser le contexte de troupe de member-nav et le parcours de retour de member-shell. Déplacer le lien de user-account-menu-items en conservant la vérification de preview-capability.
- Distinguer dans AdventMemberGame et AdventParisTime les droits de consultation, les échéances de jeu et les autorisations de prévisualisation. Vérifier les accès côté serveur et les états de l’écran advent-test. Préserver les échéances des rappels et des films.
- Documenter le réglage persistant de plateforme et son initialisation. Vérifier les accès existants et les données de l’édition 2026 avant la migration.

## Verification

- Comparer le 15 et le 16 janvier 2027 à minuit, heure de Paris, puis une date ultérieure. Vérifier les anecdotes, le bilan et le classement avec et sans participation. Comparer les scores avant et après. Tester les droits sur les récits et les résultats.
- Vérifier Avent-première avec un administrateur désigné, un administrateur non désigné et un membre. Tester le menu de compte, la grille, le lien direct et les API de prévisualisation avec le module actif puis désactivé. Conserver les contrôles d’identité existants.
- Tester la commande avec un administrateur de plateforme, un admin de troupe et un membre. Vérifier les refus côté API, la persistance après reconnexion et la réactivation sans perte de données.
- Tester deux troupes et le cas sans module actif. Vérifier le menu de troupe, l’agenda de saison, les statistiques, les liens directs et le retour depuis l’Avent. Présenter une proposition mobile et ordinateur avant développement, puis filmer le parcours.
- Exécuter les tests web et API et vérifier l’absence de régression visuelle et fonctionnelle dans HatCast et l’Avent.

Verify: Comparer deux troupes avec Sondages actif dans une seule. Tester la bascule globale de l’Avent, les liens directs, les droits d’Avent-première et la consultation sans échéance sur mobile et ordinateur.

## Acceptance Criteria — Material 3 (UI)

- M3-1 — Employer les composants Angular Material pour les boutons, le menu et l’interrupteur.
- M3-2 — Utiliser les tokens Material du thème HatCast et les tokens isolés de l’Avent dans ses écrans.
- M3-3 — À 480 px et moins, prévoir des cibles de 48 × 48 dp, au minimum 44 × 44 dp dans l’Avent. Vérifier les libellés accessibles en français et l’absence de chevauchement.
- M3-4 — Respecter la barre supérieure et le rail existants. Vérifier le clavier, la fermeture et le retour du focus au bouton de grille.
- M3-5 — Appliquer la checklist UX-DR11 et consigner les écarts.

## References

- [Avent-première](../../../../../apps/web/src/app/shared/user-account-menu/user-account-menu-items.ts) · [Droits de prévisualisation](../../../../../services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberController.kt)

- [Epic 29](../epic-29.md) · [Sondages 23.27](../../epic-23/tickets/tickets.toml)
- [SPEC](../../../../../SPEC.md) · [Interface](../../../../../docs/v2/technical/FRONTEND_UI.md) · [Navigation](../../../../planning-artifacts/ux-hub-a-faire.md)
- Avent — [DESIGN](../../../../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md) · [EXPERIENCE](../../../../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md) · [AD-7](../../../../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md)
