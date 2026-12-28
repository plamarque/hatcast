---
feature_branch: feat/29-4-ouvrir-avent-et-sondages-depuis-la-grille-des-apps
baseline_revision: 14aa1315de8d9c6c93f4ac7cd4d8c6d3389bc493
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/29-4-ouvrir-avent-et-sondages-depuis-la-grille-des-apps.json
ticket: "4"
type: feature
status: done
---

## Recette 29.4

Maquettes approuvées par Patrice. Chromium avec la pile locale hors ligne, données fictives, horloge serveur au 1er février 2027. Film HatCast-29-4.mp4, 64 s. Mobile émulé 390 × 844 puis ordinateur 1180 × 800. La première vidéo précède la correction du réglage demandée par Patrice.

| Critère | Code | Vérification | Résultat |
|---|---|---|---|
| E29-REQ-16 | member-nav.html | Film et member-nav.spec.ts | Applications en quatrième position, rail gauche et barre mobile. |
| E29-REQ-17 | member-nav.html | Film et test du logo | Nom et icône de remplacement sur les deux troupes seed. Logo et erreur image vérifiés en test Angular. |
| E29-REQ-18 | member-nav.html | Film et menu Angular | Agenda de saison visible dans le sous-menu, lien testé selon les droits. |
| E29-REQ-19 | member-nav.html | Film et member-nav.spec.ts | Ouverture de la saison avec view=stats. Mes stats personnel conservé. |
| E29-REQ-20 | member-nav.html | Film et accès direct | Sondages ouvert chez Les Improbots, masqué chez Les Zinzins. Le lien direct affiche le refus du module. |
| E29-REQ-21 | member-nav.ts | Film et test de changement de contexte | Les deux troupes affichent leur nom et le cadeau. |
| E29-REQ-24 | V131__advent_module.sql, AdventMemberController.kt | AdventMemberSecurityTest et navigateur | Actif initialement. Correction de Patrice après recette. L’unique édition de La Malice se règle dans les paramètres de la troupe. Cette décision remplace le périmètre plateforme du ticket initial. |
| E29-REQ-25 | AdventParisTime dans AdventTestAnswers.kt, advent-test.ts | AdventMemberGameTest, film | Calendrier, anecdote, bilan et classement à zéro point en février. Tests serveur à minuit le 16 janvier et en juillet. |
| E29-REQ-26 | AdventMemberController.kt | Session ouverte, appels HTTP | Session, historique, classement, calendrier et capacité de prévisualisation refusés en 404. Après réactivation, réponses JSON du classement et de l’historique identiques. |
| E29-REQ-27 | AdventMemberGame.kt, member-shell.ts | Film, tests serveur | Cadeau en premier, retour à Accueil, autoOpen=false et refus des réponses tardives. |
| E29-REQ-29 | member-nav.ts, user-account-menu-items.ts | Film, changement de compte, tests Angular et API | Patrice ouvre /avent?preview=1. Pierrick ne voit pas le raccourci et le lien direct affiche l’indisponibilité. Réponse tardive de capacité ignorée. |
| INV-4 | member-nav.html | Tests Angular | Raccourci personnel et droits de statistiques conservés. |
| M3-1 | member-nav.html, troupe-settings.html | Film | Menu, boutons et interrupteur Material. |
| M3-2 | styles.scss, advent-calendar.scss | Revue et film | Thème HatCast et styles du calendrier isolés. |
| M3-3 | member-nav.scss, styles.scss | Chromium 390 px | Cibles du menu de 56 px ou plus. Bonus du calendrier déplacé sous le cadeau en consultation. Vérification physique non effectuée. |
| M3-4 | member-nav.spec.ts | Tests clavier | Échap et retour du focus sur les deux surfaces. |
| M3-5 | FRONTEND_UI.md | Revue UX-DR11 | Libellés français, navigation existante, styles Material. Dialogues, filtres et onglets de page hors périmètre. |

## Vérifications

- Node 22, ng test ciblé sur member-nav, member-shell, user-account-menu-items, member-account-menu-trigger et advent-test. 357 réussites. Compilation Angular production réussie.
- Gradle test Advent et rappels, 195 réussites et 12 tests PostgreSQL conditionnels. Exécution séparée de postgres() dans scripts/v2/story-checks.py, 12 réussites sur cinq suites PostgreSQL 16.
- Contrôle git diff --check réussi. Inventaire Playwright T1 en écart sur cinq ajouts antérieurs, BUG-307. Référence A0 à valider avant clôture. Suite Playwright isolée complète non exécutée.
- Revue locale en deux passes des droits, dates, navigation et contrats. Correction de l’ancrage desktop, de la superposition du bonus mobile et du retour après refus. Tests sur données fictives uniquement. Aucun accès à la production.

## Correction après recette — édition unique de La Malice

Patrice a demandé de placer Avent dans les paramètres de La Malice, au même niveau que Sondages. Le menu de plateforme et sa route ont été retirés. GET et PUT /v1/advent/module/{troupeId} vérifient l’identifiant configuré et le rôle administrateur actif de cette troupe. La migration V131 conserve le réglage de la seule édition 2026.

- E29-REQ-24 et E29-REQ-26 révisés. AdventMemberSecurityTest vérifie le refus pour un membre, un administrateur de plateforme sans droit de troupe et un identifiant différent. L’administrateur de la troupe configurée peut désactiver puis réactiver.
- Sur Tailscale, Chromium mobile 390 × 844. Les Improbots représentent la troupe configurée dans les données fictives. Avent sous Sondages, absent chez Les Zinzins. Désactivation, refus de /entry et disparition des deux accès dès la réouverture de la grille. Réactivation et persistance après rechargement. Interrupteur laissé actif.
- 369 tests web ciblés réussis, dont troupe-settings. Suite API Avent et rappels réussie. Contrôle git diff --check réussi. La vidéo précédente montre l’ancien emplacement du réglage.
