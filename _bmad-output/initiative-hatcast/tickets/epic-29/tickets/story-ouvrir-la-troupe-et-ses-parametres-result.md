---
feature_branch: feat/29-5-ouvrir-la-troupe-et-ses-parametres
baseline_revision: c6f561fbc51ba15c43cc035ebfdf24e4e3ae508e
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/29-5-ouvrir-la-troupe-et-ses-parametres.json
title: "Ouvrir la troupe et ses paramètres"
ticket: 5
status: done
---

## Vérifications du 29 décembre 2026

- Accès direct à la troupe et suppression du sous-menu, BUG-313. Chromium sur la pile offline, depuis Mon agenda, Patrice et Angie ouvrent Les Improbots dès le premier clic sur mobile 390 × 844 et ordinateur 1280 × 800.
- Paramètres de la troupe. Patrice ouvre la page via la roue sur les deux écrans. Angie voit uniquement le lien de troupe. Les tests unitaires couvrent aussi les droits de plateforme et le changement de troupe.
- Material 3. Liens distincts dans le menu Angular Material, nom accessible en français, cible de 48 px minimum, couleurs du thème, retour du focus au clavier et contrôle visuel des deux formats. Aucun dialogue concerné.
- Suite member-nav, 44 tests réussis avec Node 26 et NODE_OPTIONS=--no-experimental-webstorage. Scénarios E1 et 3.25 adaptés au lien direct. Parcours ciblé Playwright local, captures mobile et ordinateur dans /Users/patrice/.codex/visualizations/2026/12/29/01a2c0d8-3a6f-77e2-b0c7-c564e883ce56.
