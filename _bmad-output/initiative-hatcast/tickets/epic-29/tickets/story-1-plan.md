---
feature_branch: feat/29-1-jouer-avec-le-catalogue-commun
baseline_revision: 79f91ca43d1b0d4af7e76bd7e2469afe549a3752
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/29-1-jouer-avec-le-catalogue-commun.json
ticket: "1"
type: feature
status: done
---

## Preuves par critère

- AC1 / 01–02, INV-1–2 : les tests impro-game.spec.ts couvrent les neuf types, les identités partagées et les variantes distinctes. Sur Chromium, la saisie « cock » propose Un cockpit et la sélection l’ajoute immédiatement. Patrice a validé toutes les bribes. Les 358 libellés de la page de validation et de la liste relue concordent. Vérification sur Chromium des neuf listes complètes par comparaison des suggestions avec les libellés approuvés par type. Seuls les types et bribes anonymisées sont intégrés.
- AC2 / 03–06, INV-3 : cinq tests Vitest réussis via npm --prefix apps/web run test -- --watch=false --include='src/app/pages/impro/*.spec.ts'. Bornes de tirage sur stocks inégaux, épuisement d’un type, quatre lieux, deux émotions et exclusion des contraintes en mode libre. La vidéo montre le tirage initial de trois, l’ajout de trois à un cockpit et la demande explicite de contrainte.
- AC3 / 10 : sur le jeu d’essai initial sur ordinateur, six lieux demandés, cinq ajoutés, limite visible. Le remplacement par un autre lieu conserve les cinq entrées et signale l’épuisement.
- AC4 / 07–08 : remplacement par émotion puis retrait filmés sur le jeu initial. Remplacement au hasard au clavier sur ordinateur. Test de libération des identités.
- AC5 / 09 : Nouvelle impro restaure la sélection vide et le tirage libre de trois. Capture lisible sur mobile.
- M3-1 à M3-3 et M3-5 : boutons, saisie, autocomplétion, sélection, menu et icônes Material, tokens système. Contrôle Chromium à 320, 390, 480 et 1160 px, clavier, thème sombre, libellés français et statut dynamique. Cibles de 48 px, absence de débordement aux largeurs testées. Lecteur d’écran et téléphone physique non testés. Pas de dialogue, d’onglets ou de modification de navigation (M3-4 hors périmètre, INV-4).
- Revue : compilation de production réussie via python3 scripts/v2/story-checks.py. Stack offline vérifiée (front 200, santé API UP, proxy 401 avant connexion). Parcours Playwright manuel sur cette stack, distinct de la preuve E2E isolée. Vidéo mobile émulée dans .local/recette-29/departs-impro.mp4 et capture ordinateur dans .local/recette-29/desktop.png.

## Recette avec le catalogue validé

Patrice a validé la recette vidéo mobile émulée avec les 358 ingrédients du catalogue commun.

- La route membre /departs-impro charge le catalogue en développement. Le contrôle par troupe appartient à 29.2. La compilation de production a réussi et la recherche des 358 libellés complets dans les 138 scripts produits donne zéro correspondance.
- AC1–2 : 51 personnages, 29 relations, 75 lieux, 69 situations, 24 émotions, 58 objets, 20 thèmes, 15 titres et 17 contraintes. Cinq tests unitaires réussis avec le catalogue validé. Le tirage libre exhaustif contient 341 identités distinctes. Les contraintes demandent un choix explicite.
- AC3–5 : limite du stock couverte par les tests. Recette sur Chromium mobile émulé 390 × 844 avec API offline, vidéo .local/recette-29/departs-impro-358.mp4. Tirage de trois, nouvelle impro, recherche de « clown », ajout de trois ingrédients, remplacement par un lieu, retrait, sélection explicite d’une contrainte par autocomplétion et nouveau départ. Les contrôles comparent chaque ligne au type et au libellé validés, vérifient l’unicité et le maintien des autres lignes.
- Limite : aucune attestation E2E isolée produite.

## Revue de clôture

Relecture des changements depuis la référence de départ et contrôle de la validation de Patrice. Les cinq tests ciblés passent à nouveau. Le chargement du catalogue est limité au développement. Les vidéos et la capture ont été conservées dans le dossier local de recette du checkout d’intégration.
