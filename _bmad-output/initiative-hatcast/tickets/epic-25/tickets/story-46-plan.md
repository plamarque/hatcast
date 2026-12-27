---
feature_branch: feat/25-46-bonus-libres-apres-noel
baseline_revision: 05c79f58104fd42f22a93b2f191192d7ace49f45
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/25-46-bonus-libres-apres-noel.json
ticket: "46"
type: feature
status: done
---

# Bonus libres après Noël

- Dès le 26 décembre à Paris, accès indépendant au bonus depuis son portrait. L’API vérifie toujours la date et les droits. Avant le 26, le quiz du jour reste préalable. Les réponses tardives ne modifient pas le classement.
- Tests ciblés réussis. 275 tests Angular et 84 tests API, dont l'accès avant et après minuit, la réponse bonus en premier, le résultat et le score final.
- Recette privée Chromium mobile, compte de démonstration et copie hors ligne. À 390 × 844, ouverture du bonus du 7, réponse, résultat à zéro point, réouverture puis quiz quotidien et résultat à zéro point. Vidéo .local/recette-25-46/bonus-libre.mp4.
- M3, DESIGN, EXPERIENCE et AD-7. Boutons Material, libellés accessibles, isolation Avent. BUG-302 corrigé, centres des dix boutons des cinq jours doubles vérifiés à 320 px.
