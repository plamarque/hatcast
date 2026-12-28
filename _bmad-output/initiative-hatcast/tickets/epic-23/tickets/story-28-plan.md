---
feature_branch: feat/23-28-notifier-les-repondants-et-les-organisateurs-des-sondages
baseline_revision: 699ff078a4cb6ca3dad946ae18f0d3ed8914ef61
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/23-28-notifier-les-repondants-et-les-organisateurs-des-sondages.json
ticket: "28"
type: feature
status: done
---

# 23.28 — Notifications des sondages

[Critères affinés](story-notifier-les-repondants-et-les-organisateurs-des-sondages.md) · [Contrat fonctionnel](../../../../../SPEC.md)

## Vérifications

- **1.** Publication et réouverture depuis PollService, ciblage des membres actifs sans réponse hors auteur de l’action. PollIntegrationTest contrôle le nombre d’invitations et les votes conservés.
- **2.** PollNotifications utilise les heures écoulées et un passage chaque minute. Tests avec horloge contrôlée à 23 h 59 min 59 s, puis à 24, 48, 72 et 96 h. Sans échéance, arrêt après trois créneaux. Avec échéance, quatrième rappel puis clôture. Un second passage ne répète pas le rappel. Pas de rattrapage en rafale.
- **3.** Confirmation, annulation et bilan dans le parcours Playwright chromium-23-25. Test Angular avec un envoi sur deux. API testée avec administrateur, membre refusé et vote intervenu avant relance. La relance manuelle conserve le calendrier.
- **4.** Verrou de troupe puis de sondage, contrôle du module et des droits, nouvelle lecture des membres avant distribution. Test de refus du module désactivé et des sondages fermés. Les sondages antérieurs à V132 peuvent être relancés manuellement, leur premier cycle automatique démarre à la réouverture.
- **5.** Test de réponse complète, retrait, nouveau vote, échéance, réouverture avec votes et clôture manuelle. Une tentative par étape et par compte, même si le créateur est administrateur. Les liens ouvrent la fiche qui affiche les résultats.
- **6.** Trois catégories par canal. Invitations et relances activées par défaut, bilans désactivés comme les autres alertes organisateurs. Réutilisation du moteur de préférences, du journal et des canaux existants. La réservation du créneau précède l’envoi après validation de la transaction. Un arrêt entre ces étapes peut manquer une notification. Les tests locaux vérifient les tentatives et les refus, sans livraison réelle.
- **7.** Checklist FRONTEND_UI.md, UX-DR11. M3-1 et M3-2, bouton Material, icône décorative, confirmation partagée et préférences existantes, thème système. M3-3, contrôle de 48 dp, absence de débordement à 390 px, activation Entrée, fermeture Échap et retour du focus. Capture mobile claire et sombre, parcours de la fiche en bureau. M3-4 hors périmètre, navigation et onglets. M3-5, revue et tests ciblés. Recette sur Chromium émulé.

## Résultats

- API Gradle hors ligne, PollIntegrationTest et Notification*Preferences*. 21 tests réussis, dont 12 sondages.
- Angular poll-pages et notification-preferences-section. 35 tests réussis.
- Playwright isolé, 3 tests réussis. Attestation référencée en tête de plan. Vidéo locale de relance mobile, deux personnes éligibles, zéro livraison sur les canaux de test.
- Inventaire de couverture. Les mêmes cinq ajouts T1 apparaissent sur v2 et sur la branche, projets 23.24, 23.25 et 23.27. À faire valider avant clôture. Migration additive V132 vérifiée sur H2. Contrôles PostgreSQL de clôture à exécuter.
- Compilation Angular de production réussie avec avertissements de budget CSS.
