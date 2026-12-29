---
feature_branch: feat/29-2-activer-departs-dimpro-par-troupe
baseline_revision: 8703f59ca7cdc61ce91bc8358cc5e8197559d2e4
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/29-2-activer-departs-dimpro-par-troupe.json
ticket: "2"
type: feature
status: done
---

## Preuves par critère

- AC1 — V133, défaut désactivé. Test API sur H2 avec MockMvc : refus du membre, requête incomplète rejetée, activation et désactivation par l’admin. Le test Angular vérifie le retour à l’état précédent après erreur puis l’activation. Les droits passent par l’appartenance active à la troupe, y compris pour un admin plateforme.
- AC2 — Comparaison exacte des 358 couples type et libellé avec v2. Le test API compare les deux réponses. Compilation de production réussie, zéro libellé complet dans les 139 scripts produits.
- AC3 — Test API avec deux troupes et un même membre, refus du tiers et de la troupe désactivée. Test Angular de retrait du jeu et d’annulation de la requête lors du changement de troupe. Une partie déjà ouverte conserve son catalogue jusqu’au changement de troupe ou à la prochaine ouverture.
- AC4 — La grille reste hors périmètre.
- M3 — Interrupteur Material avec libellé visible, icône décorative et styles existants. Aucun dialogue ni onglet ajouté. Vérification visuelle mobile, clavier et cibles tactiles à réaliser en recette.
- Tests : 78 tests web sur 11 fichiers (impro et troupe-settings), test ciblé PollIntegrationTest sur impro, compilation Angular de production et git diff --check réussis. Parcours navigateur complet et PostgreSQL en attente de vérification.

## Recette locale du 29 décembre 2026

- Chromium 390 × 844 tactile et 1280 × 800 au clavier pour l’interrupteur. Aucune largeur excédentaire aux étapes contrôlées. L’admin active, désactive puis réactive Les Lucioles, avec persistance après rechargement. Les Comètes restent désactivées.
- Angie, membre des deux troupes : accès direct et tirage de trois ingrédients après lecture des 358 (HTTP 200). Refus du catalogue sur Les Comètes puis sur Les Lucioles désactivées (HTTP 403). La tentative de modification par Angie est refusée (HTTP 403). Changement de contexte par sélection locale de l’identifiant de troupe avant navigation.
- BUG-309 : le bandeau d’installation masque le refus. Vidéos avec bandeau fermé. Les légendes proviennent des réponses observées. Recette sur pile offline H2.

## Correction BUG-309

Le bandeau d’installation réserve sa hauteur sur Départs d’impro. Deux vidéos de contrôle avec Angie sur Les Comètes montrent le refus HTTP 403, le rechargement puis la fermeture du bandeau. Le texte commence 18 px sous le bandeau dans les deux formats. 81 tests web réussis. L’entrée dans Applications relève de 29.3, après 29.2 et 29.4.
