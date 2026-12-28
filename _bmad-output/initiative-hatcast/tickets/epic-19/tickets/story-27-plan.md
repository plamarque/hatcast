---
feature_branch: feat/19-27-agrandir-les-avatars-des-candidats
baseline_revision: c82d3e72930a192d9d96cf82fc8a2105b0c8ffb2
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/19-27-agrandir-les-avatars-des-candidats.json
ticket: "27"
type: feature
status: done
---

## Vérifications

1. Grille des chances de Dispos, interactive et en lecture seule. Portraits et initiales de 32 px, marges et espacement de 3 px. Chromium, feuille SCSS compilée et balises de test isolées, neuf noms de la capture. À 375 px (grille de 320 px), trois colonnes, hauteur de 48 px et aucun nom tronqué.
2. À 1024 px (grille de 720 px), sept cases sur la première ligne, aucun nom tronqué. Largeur minimale de 7ch pour le texte. Les autres branches du tirage conservent 20 px. Tests Angular de composition-draw-animation et availability-* : 125 réussis dans 12 fichiers. git diff --check réussi.
3. Revue M3 du diff : styles locaux, thème et contrôles existants, focus et libellés accessibles conservés. Hauteur mesurée sur ordinateur de 41 px, exception existante de 19.7. Vérification du rendu isolé, sans parcours complet dans l’application.
