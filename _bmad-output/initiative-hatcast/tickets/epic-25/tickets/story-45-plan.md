---
feature_branch: feat/25-45-portraits-du-calendrier
baseline_revision: cd3ad64e4a76cc95beb2f73542be4f2dd7f4d1cd
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/25-45-portraits-du-calendrier.json
ticket: "45"
type: feature
status: done
---

# Portraits du calendrier

- Révélation à minuit le 26 à Paris, contrôle serveur de la date et des droits. AdventMemberGameTest et AdventMemberSecurityTest, 70 tests réussis, dont la bascule à minuit sur un quiz non joué.
- 273 tests Angular dans advent-test.spec.ts, dont les portraits joués et disponibles, le 25 et le repli sur le cadeau en cas d’erreur.
- M3, FRONTEND_UI, DESIGN, EXPERIENCE et AD-7. Boutons Material, libellé avec nom et état, couleurs Avent, styles locaux. Grille isolée Chromium avec portrait fictif, cibles de 67 × 95 px à 320 px de largeur, contrôles à 375 et 500 px. Parcours réel avec les portraits privés et contrôle clavier manuel à vérifier.

## Recette privée du 27 décembre 2026

Chromium mobile 390 × 844, copie hors ligne du catalogue réel, compte de démonstration. Vidéo locale dans .local/recette-25-45/calendrier-mobile-final.mp4. Le serveur a répondu 200 aux 24 demandes et les 24 portraits sont visibles. Défilement jusqu’au cadeau du 25, ouverture tactile du 1er puis retour au calendrier. Tab parcourt les 25 cases dans l’ordre avec contour visible, Maj+Tab revient à la case précédente. Entrée sur le 24 et Espace sur le 1er placent le focus sur le cadeau. Une seconde pression ouvre le quiz. Aucun choix soumis.

BUG-301 corrigé pendant la recette. Limitation des lectures simultanées avant la prise du verrou, cadrage des visages et focus sur le cadeau. Nouvelle exécution des 273 tests Angular et 70 tests API réussie.

## Correction des variantes de portrait

La première prise utilisait les images en pied. La copie hors ligne renomme les fichiers par empreinte du contenu. Association locale des 24 miniatures privées carrées 384 × 384 aux références hors ligne après vérification des jours et noms. Le calendrier demande uniquement les variantes carrées et revient au cadeau si elles manquent. Recette corrigée dans .local/recette-25-45/portraits/calendrier-mobile-final.mp4. Les 24 images reçues en local sont carrées 192 × 192, 1 621 359 octets au total. Parcours clavier et tactile répétés avec succès. 273 tests Angular et 83 tests API réussis, dont le contrôle de non-lecture du fichier en pied.

## Validation des cinq bonus et clôture

Proposition validée par Patrice. Dès le 26 décembre, le petit portrait étoilé identifie le quiz bonus des 7, 11, 15, 19 et 23. Le quiz du jour reste préalable. Recette privée sur copie locale du catalogue, Chromium mobile 390 × 844. Les 29 demandes ont répondu 200, 1 965 815 octets. Les cinq boutons de 48 × 48 px sont accessibles au toucher et par Tab, avec focus visible. Le 7, le compte sans réponse accède au quiz quotidien via le portrait bonus, le compte ayant répondu ouvre directement le quiz de Céline. Aucun choix soumis. Recette conservée dans .local/recette-25-45/calendrier-bonus.mp4 du checkout v2, capture bonus-direct.png. 275 tests Angular et 84 tests API réussis.
