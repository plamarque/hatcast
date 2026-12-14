---
feature_branch: feat/25-39-admirer-le-lutin-d-un-resultat-passe
baseline_commit:
---

# Story 25.39 : Admirer le lutin d’un résultat passé

Status: review

## Story

En tant que membre qui rouvre une case passée déjà jouée, je veux toucher la pastille en haut à droite du résultat pour admirer le lutin de cette date en pied, même quand il appartient à un autre membre.

## Acceptance Criteria

1. Sur un résultat déjà révélé, que ma réponse ait été juste ou fausse, toucher la pastille d’un autre lutin ouvre son portrait en entier, du bonnet aux pieds, sans recadrage. La fermeture me ramène au même résultat.
2. Sur un cadeau à deux quiz, toucher la pastille inactive sélectionne d’abord son résultat. Toucher ensuite la pastille active ouvre le portrait correspondant au quiz sélectionné. Fermer le portrait conserve cette sélection.
3. La consultation, même répétée, rapporte zéro point. Pour un autre lutin, le seul geste proposé dans la vue est de la fermer. Pour mon lutin, je conserve les options existantes et seul l’acte d’adoption peut déclencher le bonus prévu par la story 25.36.
4. La vue utilise uniquement l’image autorisée pour ce résultat. Une case fermée ou un résultat en attente ne donne aucun nouvel accès. Si le portrait est absent, la pastille ne propose aucune ouverture vide.

## Acceptance Criteria — Material 3 (UI)

- Utiliser un bouton Angular Material et un MatDialog avec libellés français, focus visible, fermeture au clavier par Échap et retour du focus à la pastille.
- Vérifier le portrait entier et la commande de fermeture sur mobile dès 320 px et sur ordinateur, avec texte agrandi et mouvement réduit. Viser 48 × 48 px par cible tactile, minimum 44 × 44 px.
- Appliquer le thème Avent isolé au dialogue et vérifier une page HatCast témoin. Suivre la [checklist M3](../../docs/v2/technical/FRONTEND_UI.md), [DESIGN](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), [EXPERIENCE](../planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md), [AD-7](../planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md) et les [tests d’isolation](../test-artifacts/test-design-advent-visual-isolation.md).

## Tasks / Subtasks

- [x] Adapter la [pastille du résultat](../../apps/web/src/app/pages/advent-test/advent-test.html) pour les résultats historiques simples et doubles. (AC 1–2, 4)
- [x] Ouvrir la vue de consultation depuis le [composant Avent](../../apps/web/src/app/pages/advent-test/advent-test.ts). Conserver le contrôle de propriété de `openElfPicker` et réserver l’appel d’adoption au parcours personnel. (AC 3)
- [x] Tester avec des portraits fictifs les deux types de cadeaux, le retour au résultat et l’absence d’appel d’attribution à chaque ouverture et fermeture. Exécuter les tests web ciblés avec `npm run test` et vérifier les critères visuels et clavier. (AC 1–4, M3)

## Dev Notes

Source métier : demande de Patrice du 13 décembre 2026. Le parcours personnel est décrit dans les stories [25.31](25-31-utiliser-son-lutin-comme-avatar.md) et [25.36](25-36-bonus-portrait-lutin.md).

## Vérification locale

Les 257 tests de `advent-test.spec.ts` passent. La recette Chromium sur H2 utilise des résultats fictifs déjà joués. Le cadeau du 2 décembre couvre le portrait simple et celui du 1ᵉʳ décembre les deux pastilles et les options personnelles.

Le portrait entier et la commande « Fermer » ont été vérifiés à 320, 375, 390, 430, 768 et 1280 px avec texte à 150 % et mouvement réduit. Entrée ouvre la fenêtre, Échap la ferme et le focus revient à la pastille. Les ouvertures répétées et les changements de résultat n’ont envoyé aucune requête d’adoption. Les styles témoins de HatCast ont été comparés avant et après le parcours.
