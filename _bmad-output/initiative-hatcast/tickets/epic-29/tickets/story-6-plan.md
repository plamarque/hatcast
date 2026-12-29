---
feature_branch: feat/29-6-organiser-ma-troupe-en-onglets
baseline_revision: 79083e2eb36362c634aa827ab91ea0fe61829a1f
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/29-6-organiser-ma-troupe-en-onglets.json
ticket: "6"
type: feature
status: done
---


## Ma troupe en onglets

Maquette mobile et ordinateur approuvée le 29 décembre 2026. La nouvelle navigation remplace MT13 et les portraits de saison du contrat historique Ma troupe.

- AC1 — Troupe affiche l’identité, le crayon autorisé, la saison choisie, les métriques et les prochains événements.
- AC2 — Spectacles liste les saisons et archives, avec création de saison, réglages et création de spectacle selon les droits propres à chaque saison.
- AC3 — Membres affiche toute la troupe active hors Externe, avec profil si participation, portrait sinon. Les accès administratifs sont protégés.
- AC4 — Paramètres et Journal ouvrent les écrans actuels. Applications conserve Sondages et Statistiques.
- AC5 — Filmer les parcours mobile et ordinateur avant clôture.

## Acceptance Criteria — Material 3 (UI)

UX-DR11 et docs/v2/technical/FRONTEND_UI.md.

- M3-1 — Navigation, boutons, menus et dialogues Material.
- M3-2 — Couleurs et typographies du thème.
- M3-3 — Cibles de 48 px, libellés accessibles, cinq onglets lisibles sur téléphone.
- M3-4 — Barre supérieure et rail existants.
- M3-5 — Revue de la checklist et vérification des parcours.

## Vérifications du 29 décembre 2026

Pile locale hors ligne, Chromium, données fictives. Films HatCast-29-6-mobile.mp4 (390 × 844) et HatCast-29-6-desktop.mp4 (1280 × 840), 47 s chacun. Recette en attente de validation de Patrice.

| Critère | Preuve |
| --- | --- |
| AC1 | troupe-hub.html et troupe-hub.spec.ts. Films avec identité, crayon, graphique, compteurs et prochains événements. |
| AC2 | Films avec deux saisons, réglages, création de saison puis formulaire de spectacle ouvert dans Apérock 2026. Archives vérifiées en test Angular. |
| AC3 | TroupeMembershipIntegrationTest vérifie le refus hors troupe, les champs autorisés et le refus de la liste administrative. Films avec 32 membres, profil d’Angie et portrait dans une troupe de test sans saison. |
| AC4 | troupe-tabs.ts et écrans existants. Films avec Paramètres, Journal vide, accès membre à trois onglets et grille Applications avec Sondages et Statistiques. |
| AC5 | Deux exports H.264 vérifiés par échantillonnage des images et contrôle des dimensions. |
| M3-1 à M3-5 | Liens et boutons Material, menus et dialogues existants, tokens du thème, cibles de 48 px ou plus. Contrôle du chrome mobile et du rail desktop. Correction du chevauchement initial avec l’avatar. Recette sur mobile émulé. |

57 tests Angular sous Node 22 (troupe-hub et troupe-settings), 55 tests Kotlin (TroupeMembershipIntegrationTest et TroupeMembershipServiceTest). Vérification syntaxique des scénarios Playwright modifiés et parcours navigateur local. Les scénarios de staging restent à exécuter.
