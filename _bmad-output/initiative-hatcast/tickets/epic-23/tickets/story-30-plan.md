---
feature_branch: feat/23-30-unifier-la-gestion-des-saisons
baseline_revision: 7a028b0998e69298c8a8adc84c323e1733e69d0f
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/23-30-unifier-la-gestion-des-saisons.json
ticket: "30"
type: feature
status: done
---

## Démarrage

- Critères 1, 2 et 7 en cours. Les cartes de Ma troupe ouvrent la liste des spectacles via l’onglet Spectacles et le paramètre de saison, ou la gestion des participants selon les droits. Le menu utilise les trois points. Le compteur de spectacles provient des pages d’événements visibles filtrées sur SHOW, car eventCount inclut les autres événements. Vérifier la pagination, les droits, la charge sur plusieurs saisons et les retours.
- Vérification initiale sous Node 22. Les 50 tests du hub et du menu partagé passent. Node 26 échoue sur localStorage.clear dans la préparation des tests. La recette visuelle attend la résolution de la divergence du registre de ports partagés. Le contrôle de branche et BMad 7.3.0 ont réussi.
- À poursuivre, critères 3 à 6 et 8. Unifier la liste, traiter les délégations sans participation, les anciens liens, les deux boutons et les retours. Documenter SPEC.md et vérifier la compilation, les tests de parcours et la checklist Material.

## Vérification du 30 décembre 2026

- AC1–2. Chromium hors ligne, Les Improbots, 390 × 844 et 1280 × 840. Apérock 2026 affiche 0 spectacle et 32 participants. Les Improbots 2026-2027 affiche 39 spectacles en administration, 34 en compte membre. Les 39 liens de la liste admin correspondent au compteur. Dates françaises en heure de Paris. Les retours Saisons fonctionnent. BUG-318 documenté. La lecture des listes paginées par saison peut augmenter la charge pour les grandes troupes.
- AC3–5. Une seule liste, origine sur la ligne, recherche et filtre. Angie passe de participante à organisatrice, le filtre passe de 1 à 2, le rôle persiste après rechargement. Retrait vérifié et retour à 1. L’ancienne URL admin/membres?onglet=organisateurs ouvre admin/participants avec filtre actif. Test unitaire de délégation sans participation. Accès direct refusé au compte membre, redirection vers Mon agenda, aucune ligne révélée.
- AC6–7. Boutons Ajouter primaires avec icône et nom accessible, ouverture des deux formulaires vérifiée. Menu à trois points, Modifier, Nouvel événement et Journal d’audit. Fermeture par Échap. Archivage hors périmètre.
- AC8. SPEC.md mis à jour. 78 tests ciblés réussis sous Node 22 sur troupe-hub, scope-admin-menu, admin-membres et admin-participants. Compilation Angular production réussie avec avertissements existants. git diff --check propre. Revue M3-1 à M3-5, composants, tokens, navigation existante, boutons 48 px, contrôle visuel des deux largeurs et focus du menu. Contraste et clavier évalués partiellement, pas d’audit exhaustif ni de téléphone physique.
- Recette vidéo silencieuse de 27,56 s, recette-saisons-23-30.mp4, jointe au fil. Pile hors ligne sur les ports 20074 et 20075. Réservation de l’ancien checkout rétablie à partir du registre sous verrou en conservant son processus Java. L’entrée Avent répond 503 en mode hors ligne, sans incidence sur le parcours.
