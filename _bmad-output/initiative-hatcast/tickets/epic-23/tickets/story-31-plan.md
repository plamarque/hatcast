---
feature_branch: feat/23-31-reserver-les-saisons-archivees-aux-admins
baseline_revision: 997d8e58cd2130246499af599d98c66ae94f0bc4
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/23-31-reserver-les-saisons-archivees-aux-admins.json
ticket: "31"
type: feature
status: done
---

## Démarrage

- AC1 et AC3 en cours. Action Archiver et confirmation dans Ma troupe, retrait de la carte après succès, rechargement de la sélection. Retrait de l’ancienne section des archives dans cette vue. Tests du menu et de l’absence de cette section.
- AC5 en cours. Action Réactiver dans la liste des saisons, opération dédiée côté API avec contrôle d’administration et verrou sur la saison. Le test d’intégration vérifie deux appels successifs, le même identifiant et la conservation de l’autre saison active. L’activation ordinaire conserve son contrat historique. Divergence préexistante à traiter séparément entre DOMAIN.md et l’activation ordinaire dans SeasonService.
- Vérification initiale : 10 tests d’intégration SeasonControllerIntegrationTest et 69 tests Angular ciblés sous Node 22 réussis. Contrôle git diff --check propre.
- À poursuivre : vue Archives réservée aux admins et consultation en lecture seule, filtrage côté serveur des listes, accès directs et ressources liées, sélecteurs et agrégats, vérifications des droits et des transitions, documentation, compilation et recette vidéo. La restriction des accès aux archives reste à mettre en œuvre avant livraison.

## Vérification du 30 décembre 2026

- AC1–2. Bouton Archiver, confirmation, disparition de la carte. Paramètres > Saisons archivées, consultation en lecture seule. Sur Les Improbots 2026-2027, 40 événements, 32 participants, une délégation, neuf événements avec affectations. Consultation de la composition du match contre Roubaix sur ordinateur. Le jeu hors ligne ne contenait pas d’historique d’audit pour cette saison.
- AC3–4. Filtrage des listes, résolutions par identifiant et slugs, accès métier, événements publics, invités et journal. Lecture des archives via une route d’administration contrôlée par troupe. L’API refuse les chemins ordinaires même pour un admin. Scénario Chromium avec deux sessions distinctes : le lien de saison ouvre Mon agenda avant l’archivage, puis renvoie le membre à Ma troupe avec un message d’indisponibilité. Sept vérifications HTTP 404 sur la saison, sa résolution, l’espace, les événements, les participants, les organisateur·ices et l’audit. Le lien admin d’archive renvoie 403 au membre. Rechargement de la vue membre vérifié. Tests directs du périmètre de troupe, de l’écriture sur archive et de la réactivation refusée.
- AC5. Réactivation confirmée, retour du même identifiant dans Mon agenda, seconde saison préservée. Les appels répétés sont idempotents. Le verrou de transition sérialise les changements d’état. L’activation ordinaire conserve son contrat historique et reste en divergence avec DOMAIN.md sur l’activation multiple.
- AC6. 81 tests API ciblés sur 11 suites et 103 tests Angular sur 8 suites sous Node 22, tous réussis. Compilation Angular production réussie. Contrôle git diff --check propre. Recette vidéo silencieuse de 38 s sur Chromium 390 × 844 et vérification sur 1280 × 840 avec comptes de démonstration H2. La saison a été réactivée à la fin de chaque parcours. Revue M3 des actions, navigation, couleurs, taille des cibles et adaptation mobile. Détails consultables via le contrôle natif details/summary. Pas de téléphone physique, d’audit exhaustif clavier/contraste, de test simultané des transitions ni de parcours filmé pour chaque profil. Les tests de droits portent sur admin, membre et périmètre de troupe, avec les suites d’accès invité existantes.

## Ajustement de la navigation validé par Patrice

- Les sous-onglets Material Actives et Archives sont maintenant dans Ma troupe > Spectacles, pour les admins uniquement. Actives est la vue par défaut. La rubrique a été retirée de Paramètres. Les anciens liens de Paramètres redirigent vers Archives, en conservant l’identifiant de l’archive si présent.
- Contrôles sur Chromium mobile : accès aux deux sous-onglets, redirection de l’ancien lien et absence de l’entrée dans Paramètres. Le compte membre ne charge pas les archives même en saisissant l’URL complète. Deux tests de régression ajoutés. 105 tests Angular ciblés passent sous Node 22 et la compilation de production réussit. Les contrôles API restent ceux de la recette précédente.
- Correction du retour dans Actives après réactivation, avec mise à jour immédiate de la carte et relecture serveur. Le troisième test de régression porte sur ce retour. Bilan final : 106 tests Angular réussis, compilation de production réussie et git diff --check propre.
- Nouvelle recette recette-23-31-actives-archives.mp4, 39,4 s, Chromium 390 × 844. Le même lien membre ouvre Mon agenda avant et après le cycle. Pendant l’archivage, le lien ordinaire est refusé (404) et l’URL d’administration est refusée (403), sans sous-onglets pour le membre. L’admin consulte les rôles du match contre Roubaix, réactive la saison et retrouve la carte sans recharger.
