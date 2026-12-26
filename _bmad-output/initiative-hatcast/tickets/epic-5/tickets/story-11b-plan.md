---
feature_branch: feat/5-11b-redemander-confirmation-apres-un-changement-de-debut
baseline_revision: f3538482978821df72fda33eef409866b22c8aab
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/5-11b-redemander-confirmation-apres-un-changement-de-debut.json
ticket: "11b"
type: feature
status: done
---

# 5.11b — Redemander confirmation après un changement de début

## Vérification par critère

| Critère | Mise en œuvre et preuve |
| --- | --- |
| 1. Début, rôles, historique | Avant correction, le test `moving the start` échouait sur les deux rôles encore confirmés. Après correction, `EventService.update` et `CompositionService.reopenAfterStartChange` remettent les deux rôles en attente et émettent une demande unique. Le test vérifie les deux traces, l’auteur, la personne et les deux instants. Les confirmations par procuration suivent le même statut. Les refus libèrent la place et restent dans l’historique. Les dispenses et les attentes sont préservées. |
| 2. Autres modifications | `CompositionValidateUnlockIntegrationTest` couvre le même instant, le titre, le lieu, la description et une fin seule. `EventServiceUpdateTest` couvre la conservation de l’instant historique. Le calendrier partagé reçoit toujours `CalendarChanged` pour le calendrier civil. `TroupeCalendarSyncTest` et `TroupeCalendarProjectionTest` utilisent des doublures locales. |
| 3. Brouillon et concurrence | `CompositionValidateUnlockIntegrationTest` vérifie le silence après déverrouillage, la revalidation et deux enregistrements simultanés du même début par deux admins. Une seule trace et une seule demande. `NotificationRecipientResolverTest` vérifie que le brouillon ne fournit aucun destinataire par affectation. Après validation, les demandes sont filtrées à nouveau au moment de l’envoi. |
| UX-DR11 | Recette Playwright isolée sur H2, deux sessions fictives. Confirmation, déplacement par PATCH organisateur, retour à « À confirmer », nouvelle date, rôle et confirmation au clavier. Captures vérifiées à 480 et 1280 px. Dialogue Material partagé, boutons avec libellés, état `aria-pressed`, focus et cible Confirmer de 48 px après animation. Navigation, thème et contrôles existants. |

## Contrôles et revue

- `./gradlew --offline test` depuis `services/api` avec les filtres de la story. 180 tests réussis, 21 suites, aucun échec ni test ignoré. Couverture des services événement, composition, notifications et calendrier.
- `scripts/run_e2e.sh` avec `PLAYWRIGHT_REUSE_SERVERS=0` et vidéo. Deux authentifications et deux parcours réussis. Scénario local temporaire retiré. Captures et vidéos sous `apps/web/test-results/recette-5-11b.local-Reconfirmation-{480,1280}-reconfirmation/`.
- Revue en deux passes des modifications, des verrous, du cycle de validation, de l’audit et des destinataires. Le test M-V1 a révélé une exclusion des affectations hors modèle. Le filtre a été corrigé pour conserver les affectations existantes. La notification générale continue de viser les personnes ayant répondu à la disponibilité et les refus historiques.
- Non vérifiés en conditions réelles. Livraison des notifications, Google, téléphone physique, lecteur d’écran et concurrence PostgreSQL. La recette vérifie la concurrence sur H2. Aucun essai de panne de livraison ni de course entre validation et déplacement.

Patrice valide la recette et autorise la clôture locale dans `v2`. Nouvelle exécution avec `--rerun-tasks` avant clôture. Les 180 tests des 21 suites passent sans échec ni test ignoré.
