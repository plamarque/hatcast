---
feature_branch: feat/17-50-reorganiser-le-bandeau-du-spectacle
baseline_revision: 6dc1b965ede559cf8b10c1747d38c16eafc652d6
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/17-50-reorganiser-le-bandeau-du-spectacle.json
ticket: "50"
type: feature
status: done
---

# Réorganiser le bandeau du spectacle

Disposition validée par Patrice le 29 décembre 2026. Le titre précède le menu éventuel. À côté de la vignette, la date précède le statut et la visibilité. Le lieu et « Voir plus » restent en pied de carte.

## Vérifications par critère

- M3-1 et M3-2. Réutilisation des boutons, menus, icônes et styles Material du bandeau. Les règles de mise en page permettent le retour à la ligne du titre et des tags. SPEC.md actualisé.
- M3-3. Sur la fiche locale Match vs Rouen, ouverture et fermeture de l’aide du statut et des menus d’actions, de calendrier et de visibilité. Libellés accessibles conservés. Cibles mesurées à 48 px minimum.
- M3-4. Chromium en thème sombre à 320, 390 et 1280 px. Aucun débordement horizontal. À 320 px, l’heure passe à la ligne. Avec un titre long et « En attente de confirmation » simulés dans le navigateur, les tags passent sur deux lignes à 320 et 390 px.
- M3-5. Les 48 tests de event-infos-tab.spec.ts passent. Contrôle visuel sur la pile locale hors ligne, sans exécution E2E isolée. Navigation, onglets et dialogues hors périmètre.
