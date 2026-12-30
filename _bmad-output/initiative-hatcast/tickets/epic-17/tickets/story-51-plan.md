---
feature_branch: feat/17-51-compacter-le-cartouche-du-spectacle
baseline_revision: a82e11e8c2fabce16d1fa7cc5aeda3fb3434595d
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/17-51-compacter-le-cartouche-du-spectacle.json
ticket: "51"
type: feature
status: done
---

## Vérifications du 30 décembre 2026

1. Cartouche replié à l’ouverture. Tests EventInfosTab et EventDetail, 130 réussis. Cadenas membre, partage direct, menu conditionnel, cas brouillon et aide du statut.
2. Chromium sur la pile offline, Patrice, Match vs Rouen. Publication via les deux dialogues, apparition du partage, retrait et retour au cadenas. Annulation et réponse PUT 500 simulée avec message et maintien du cadenas.
3. Contrôles Chromium à 320, 390 et 1280 px. Données de présentation injectées dans le composant local pour le titre long, la fin le lendemain, le lieu et Confirmations en cours. Largeurs du cartouche et du contenu identiques, respectivement 288, 358 et 640 px. Vérification du chevron sans lieu et sans fin à 390 px.
4. Ouverture du dialogue Organisateur·ices. Catégorie Déplacements enregistrée et retrouvée après rechargement, puis retour à Spectacles ordinaires. Contrôle des droits distincts dans EventInfosTab et des rubriques de la fiche complète.
5. UX-DR11 et M3-1 à M3-5. Composants et menus Material, couleurs du thème, noms accessibles et état déplié, cibles de 48 px, navigation existante. Échap testé sur le menu et le dialogue. Contrôle visuel sur navigateur, sans lecteur d’écran ni appareil physique. Aucun nouveau scénario Playwright permanent.
