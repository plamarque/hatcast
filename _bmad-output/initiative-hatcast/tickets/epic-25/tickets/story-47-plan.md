---
feature_branch: feat/25-47-films-personnels-des-lutins
baseline_revision: 54635001a69b09e45559a1d3b1fbb569b378b463
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/25-47-films-personnels-des-lutins.json
ticket: "47"
type: feature
status: done
---

# Films personnels des lutins

- **Accès individuel.** V130 associe un film au compte et au cadeau. Contrôles de session, d’adhésion, d’échéance et de correspondance unique avec le portrait. Les fichiers et les affectations sont privés. Les 75 tests des quatre suites ciblées de l’API passent, dont les tests de l’autre compte, du bonus, de la plage d’octets, du refus après expiration et du changement de rôle.
- **Invitation.** Vérification toutes les cinq minutes du 28 décembre 2026 au 5 janvier 2027 inclus à Paris. Réservation avant émission et nouvelle vérification des droits. Tests aux deux bornes, préférence désactivée, appareil absent, profil isolé et second passage. La simulation privée confirme 29 films et 9 dates, dont 4 films les premier et dernier jours.
- **Lecture et partage.** Accès par le calendrier et par le lien de notification. 295 tests Angular Avent et 7 tests de redirection réussis. Lecture, rejeu, fichier partagé et téléchargement vérifiés dans Chrome avec réponses API et partage système simulés. Recettes privées sur le cadeau quotidien et le bonus. Les essais couvrent les largeurs 320, 375, 390 et 1024 px. Le partage natif sur appareil physique reste à confirmer.
- **Revue.** BUG-305 corrigé. Contrôles Material, styles Avent isolés, tailles tactiles, titres, focus et mouvement réduit selon FRONTEND_UI, DESIGN, EXPERIENCE et AD-7. Navigation globale hors périmètre. Build Angular et cinq suites PostgreSQL validés par le contrôleur. Vérification du calendrier de production à réaliser après la livraison.
