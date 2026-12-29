---
feature_branch: feat/29-3-trouver-departs-dimpro-dans-la-grille
baseline_revision: 781637536f525a0aabc0bc2a12a94eefff459154
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/29-3-trouver-departs-dimpro-dans-la-grille.json
ticket: "3"
type: feature
status: done
---

## Recette 29.3 — 29 décembre 2026

Chromium Playwright sur la pile locale offline, API Spring et base H2. Même compte seed Patrice, administrateur des deux troupes. Les Coulisses a été créée pour la recette. Captures locales conservées hors du dépôt après clôture.

- Mobile émulé 390 × 844 avec toucher, `/Users/patrice/.codex/visualizations/2026/12/29/01a2bf28-4eee-7680-b3d9-476585ece2bc/29-mobile.webm` (16,8 s).
- Ordinateur 1280 × 800, `/Users/patrice/.codex/visualizations/2026/12/29/01a2bf28-4eee-7680-b3d9-476585ece2bc/29-ordinateur.webm` (16,6 s).

### Preuves par critère

- AC1 — Depuis Accueil, Applications affiche le dé casino et Départs d’impro pour Les Improbots. Ouverture de /departs-impro, réponse 200 du catalogue et jeu disponible. Sondages et Statistiques visibles, Mes stats dans la navigation. Sondages reste visible pour Les Coulisses sans saison. Les tests MemberNav couvrent aussi les entrées Avent.
- AC2 — Dans chaque vidéo, visite de la troupe puis retour à Accueil et ouverture de la grille. Les Coulisses sans module ne propose pas le jeu. Les Improbots avec module le propose. Vérification complémentaire en paramètres des Improbots, désactivation puis réactivation (PUT 200), réouverture depuis Accueil, tuile absente puis présente. Le lien direct donne respectivement 403 et 200. Tests unitaires de masquage pour activation inconnue, résolution en cours et externe. La sélection de la troupe se fait au clic.
- AC3 — Dans les deux vidéos, tirage de trois ingrédients, remplacement au hasard, Nouvelle impro, deuxième tirage puis remplacement. Assertions sur le nombre, le changement de la première ligne et la remise à zéro. **Atelier à observer** avec un membre et deux impros jouées. Découverte sans aide, demandes d’aide et interruptions restent à mesurer. La recette automatisée ne mesure pas ces aspects.
- AC4 — Entrée ouvre Applications, Échap rend le focus au déclencheur sur les deux formats. Ouverture du jeu par toucher et clic. Navigation membre conservée sur la page du jeu.

### Revue UX-DR11

- M3-1 et M3-2 — Grille MatMenu et MatIcon existants, icône décorative, texte français, tokens Material hérités. Aucun changement de thème.
- M3-3 — Tuile 171 × 94 px sur mobile, 128 × 94 px sur ordinateur. Largeur du document en jeu égale à la fenêtre. En-tête corrigé et contrôlé sur la capture finale.
- M3-4 et M3-5 — Barre mobile et rail, libellé visible, clavier et focus vérifiés. Corrections BUG-310 et BUG-311 dans ISSUES.md. Checklist FRONTEND_UI revue. Dialogues, champs nouveaux et création de barre d’onglets hors périmètre.

### Vérifications techniques

Node 22, 106 tests réussis sur les six suites MemberNav, MemberShell, visibilité de navigation, menu de troupe, jeu et accès impro. Node 26 ne fournit pas localStorage dans cette configuration de test. Vérification de la différence Git sans erreur. Recette locale distincte de la suite E2E isolée et de la validation humaine.

### E2E isolés — 29 décembre 2026

Projet Playwright `chromium-29-3`, Node 22, démarrage indépendant sur 4200 et 8080 avec `PLAYWRIGHT_REUSE_SERVERS=0`. **4 réussites en 47,4 s** (deux préparations de comptes, deux scénarios). Le nouveau [test](../../../../../apps/web/e2e/story-29-3-impro.spec.ts) vérifie avec un membre ordinaire les deux troupes, la grille depuis Accueil, Entrée et Échap, le retour du focus, Sondages et Mes stats, deux tirages et remplacements, puis la désactivation, le refus du lien direct et la réactivation. Mobile émulé 390 × 844 et ordinateur 1280 × 800.

[Attestation](../../../../implementation-artifacts/e2e-evidence/29-3-trouver-departs-dimpro-dans-la-grille.json) · [Rapport local](../../../../../apps/web/playwright-report/index.html). ### Validation du 29 décembre 2026

Patrice valide la recette personnelle et la clôture locale. Il approuve les sept ajouts signalés par A0 (trois tests 23.24, un 23.25, un 23.27 et deux 29.3). Aucun test approuvé absent. L’observation en atelier reste à réaliser.
