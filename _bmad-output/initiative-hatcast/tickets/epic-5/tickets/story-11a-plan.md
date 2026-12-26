---
feature_branch: feat/5-11a-suivre-le-calendrier-prive-de-sa-troupe-dans-google-agenda
baseline_revision: c3ef1df71acf644f65a3c3f77050e01ba2d8a06c
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/5-11a-suivre-le-calendrier-prive-de-sa-troupe-dans-google-agenda.json
ticket: "11a"
type: feature
status: done
---

## 1 — Consentement administrateur

Le 26 décembre 2026, Patrice a accepté l’ajout de `calendar.acls` pour le partage. Dans GoogleCalendarOAuth.kt, le droit actuel `calendar.app.created` couvre la création de calendriers secondaires et la gestion de leurs événements. [ACL insert](https://developers.google.com/workspace/calendar/api/v3/reference/acl/insert) exige `calendar.acls` ou `calendar`. Le [droit retenu](https://developers.google.com/workspace/calendar/api/auth) permet de consulter et modifier les partages de tous les calendriers possédés par l’admin. Limiter les appels au calendrier dédié de la troupe. Exiger un nouveau consentement explicite et vérifier les droits retournés. Conserver les droits personnels séparés. Validation Google réelle en attente.

## Préparation

Contexte lu : ticket 5.11a, scénarios B, C et E, brouillon de suivi, livraison progressive et checklist Material 3. Le parcours de partage doit rester fermé par défaut côté serveur. La désactivation actuelle supprime le jeton local. Avant toute ouverture, il faut préserver la capacité de retirer les lecteurs et traiter les retraits incertains.

## 2 — Préparation des événements

TroupeCalendarProjection.kt utilise le marqueur de publication interne, exclut les archives et les autres troupes, et construit le lien membre. Identifiant Google stable dérivé de l’UUID. La liste explicite des champs exclut les invités, la composition et la billetterie. Journée entière avec fin exclusive sans heure, quatre heures écoulées sans fin, fin explicite en heure de Paris. Les deux tests de projection passent avec les 15 tests existants du paquet calendar (Gradle hors ligne). La projection est isolée. L’intégration aux transitions et la réconciliation Google restent à faire.

## 3 et 4 — Points ouverts

L’accès lecteur et l’affichage dans la liste des agendas sont distincts. Prévoir un ajout manuel si l’affichage reste incertain. Le contrôle personnel actuel porte sur primary. La détection d’une copie et les retraits incertains restent à vérifier.

## Validation visuelle

Maquette locale statique à 480 et 1040 px. Proposition de consentement admin dans les paramètres de la troupe et de suivi par troupe dans Mon compte › Préférences. Validation de Patrice attendue avant les changements substantiels. Les tests de l’interface Angular et les vérifications Material 3 restent à faire.

## Vérification de la réalisation

Patrice a validé le bloc sous l’interrupteur Google Agenda et le suivi sous le compte connecté, avec l’icône Google Agenda. La version intégrée affiche aussi le droit d’écriture sur les calendriers créés par HatCast. Le partage reste désactivé par défaut côté serveur. Les autorisations personnelles restent séparées.

| Critère | Mise en œuvre et preuve locale | Résultat |
|---|---|---|
| 1. Admin et calendrier privé | GoogleCalendarOAuth.kt, TroupeCalendarModule.kt, V129, GoogleCalendarOAuthTest et TroupeCalendarSyncTest. Consentement incomplet refusé, création incertaine sans nouvelle tentative, propriétaire unique. | Simulé. Droit réel à vérifier. |
| 2. Événements publiés | EventService.kt, EventRepository.kt, TroupeCalendarProjection.kt, GoogleTroupeCalendarTest, TroupeCalendarProjectionTest et TroupeCalendarSyncTest. Deux saisons, publication, mise à jour, archivage, réouverture, lien, dates et changement d’heure. | Réussi en local. Réouverture après suppression Google réelle à vérifier. |
| 3. Lecture et révocation | TroupeCalendarSync.kt, GoogleCalendarGrantStore.kt, TroupeMembershipService.kt, AccountDeletionService.kt. Tests d’accès, exclusion des externes, retrait en échec puis reprise après réactivation, vérification de la règle de lecture. | Simulé. Affichage Google réel à vérifier. |
| 4. Doublons et incertitude | GoogleTroupeCalendar.kt, GoogleCalendarAvailabilityTest, GoogleTroupeCalendarTest. Identité stable, contrôle de version, refus HTTP 403, copie seule indéterminée et autre rendez-vous simultané. | Réussi en local. Concurrence et réponses tardives du fournisseur à vérifier. |
| Material 3 | TroupeSettings et GoogleCalendarIndicator. Contrôles Material, jetons du thème, icône décorative, libellés, états annoncés. Chrome hors ligne, réponses simulées, 390, 480 et 1280 px. Boutons de 48 px, sans débordement horizontal. Suivi au clavier, retrait incertain et reprise. | Réussi. Lecteur d’écran et téléphone physique à vérifier. |

Gradle hors ligne, 103 tests réussis, aucune erreur ni exclusion. Suites calendar, EventServiceUpdateTest, EventControllerIntegrationTest, TroupeMembershipServiceTest, TroupeMembershipLifecycleIntegrationTest, AccountDeletionIntegrationTest et contrôle du module désactivé dans AvailabilityControllerIntegrationTest. Angular, 35 tests réussis sur paramètres, indicateur et export. Compilation Angular de production réussie avec avertissements Sass et budgets de styles. Vérification du diff réussie.

## Revue

Deux passages locaux sur le code et les critères. Correction du déclenchement inutile sur la billetterie et du refus d’accès à une troupe absente. La désactivation du module est bloquée tant que des lecteurs restent enregistrés. La perte d’accès déclenche une tentative après validation de la transaction. En cas d’échec, la reprise reste manuelle (LIMIT-016). La création incertaine exige une vérification par l’admin avant toute intervention. L’affichage dans Google reste distinct de l’accès accordé. Aucun appel Google réel. Aucune activation, intégration ou livraison.


## Préparation de la recette réelle

BUG-296. Google réserve les détails des événements `private` aux personnes ayant au moins le droit d’écriture. La projection utilise désormais `default` pour hériter des droits du calendrier privé. Test de projection en échec avant correction. Les identités de test restent à confirmer avant toute opération réelle.

## Recette Google Agenda — contrôle direct

Sur le compte technique, création d’un calendrier secondaire privé et partage en lecture des détails avec le compte membre autorisé. Un événement fictif en journée entière, visibilité par défaut, sans invité. Le calendrier apparaît dans Autres agendas. Recherche membre après actualisation : une occurrence, zéro après suppression, une après restauration depuis la corbeille Google. Retrait du partage confirmé par la disparition de la règle chez l’admin, de l’agenda et du résultat chez le membre. Google a confirmé la suppression définitive du calendrier. Après actualisation, le calendrier est absent des listes du propriétaire et du membre. La recherche du spectacle côté membre retourne zéro résultat. Observation dans Google Agenda web, distincte de la synchronisation automatisée HatCast. Pas de vidéo continue conservée.

## Recette automatique 5.11a — 26 décembre 2026

Instance locale isolée, troupe et spectacle fictifs. Patrice a autorisé les deux comptes Google. HatCast a créé le calendrier secondaire et attribué la lecture par l’API de suivi. Vérification indépendante depuis le compte membre avec Google Agenda. Avant publication, aucune occurrence. Publication : une occurrence de quatre heures sans invité. Modification : titre et lieu répercutés, une occurrence. Archivage : zéro. Désarchivage : une occurrence. Désabonnement : agenda absent de la liste et lecture directe refusée avec HTTP 404. La recette a utilisé les routes HatCast pour les transitions et des vérifications Google indépendantes. Google a confirmé la suppression du calendrier temporaire, absent de la liste admin après actualisation. Le secret de recette a été désactivé puis supprimé. Seul le secret initial reste actif. Base locale temporaire et fichier de configuration supprimés.

BUG-297. Réglages déplacés dans le panneau de droite, rubrique dédiée sur mobile. Pictogrammes Sondages et Google Agenda et badge Expérimental. Vérification locale en thème sombre à 390, 480 et 1280 px et 35 tests Angular réussis. Film local de la recette avec les résultats Google en légende. Les captures de la recette précèdent la dernière modification des pictogrammes.
