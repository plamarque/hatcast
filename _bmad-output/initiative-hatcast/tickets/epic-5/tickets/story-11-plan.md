---
feature_branch: feat/5-11-verifier-sa-disponibilite-avec-google-agenda
baseline_revision: eb4d28ef0621f79f10b3ca47759d1bb02a4a9a27
prior_e2e_evidence: _bmad-output/implementation-artifacts/e2e-evidence/5-11-verifier-sa-disponibilite-avec-google-agenda.json
ticket: "11"
type: feature
status: done
---

# 5.11 — Google Agenda de troupe

La décision du 12 novembre 2026 fixe la cible. Les [exigences](../../../../planning-artifacts/requirements-5-11-troupe-calendar-beta.md) et les [scénarios](../../../../planning-artifacts/story-5-11-troupe-calendar-beta-acceptance.md) priment sur les premières propositions de synchronisation personnelle. La composition validée déclenche les invitations. HatCast conserve les décisions de participation.

## Reprise sur v2

Le prototype du 10 novembre (52a15118) et les 190 fichiers de la suite expérimentale (91bf2a28) sont conservés dans la branche locale archive/5-11-google-prototype. Le commit 21e3b501 repart de l’arbre v2 eb4d28ef. Les migrations expérimentales V88 à V105 entrent en collision avec les migrations de v2. Examiner les schémas effectivement appliqués avant toute reprise. Le code du prototype reste disponible pour réutilisation après inventaire.

## Preuves historiques

- Critère 4. [Recette locale](../../../../implementation-artifacts/spec-5-11-verifier-sa-disponibilite-avec-google-agenda.md#local-oauth-recipe--10-november-2026) avec connexion Google et interrogation réelle des créneaux. La gestion des copies du spectacle reste à vérifier.
- Critères 1 à 3. [Essais Google](../../../../implementation-artifacts/5-11-season-calendar-prototype-observations.md) sur un calendrier temporaire. Visibilité des invités vérifiée sur un cas limité. Une invitation en attente peut rester invisible selon les réglages du destinataire.
- Critères 5 et 6. Vérifications à réaliser sur la base v2. Aucune preuve de livraison de la bêta sur cette base.

## Reprise du 26 décembre 2026 — horaires et conflits personnels

- Critère 5, horaires. Décision Patrice du 26 décembre. Sans heure de début, export en journées entières et vérification indéterminée. Si seule la fin manque, quatre heures écoulées à partir du début, même à minuit ou lors du changement d’heure. Les exports Google, Outlook et ICS utilisent la même règle. L’heure de fin saisie reste facultative.
- Critère 4. Connexion et déconnexion dans Mon compte, vérification à la demande dans le dialogue de disponibilité et l’onglet Dispos. Le serveur vérifie l’identité, la participation et la publication. La lecture de l’agenda principal utilise uniquement les créneaux occupés. Une réponse partielle ou un changement de compte pendant la requête rend le résultat indéterminé.
- Critère 6. Prévisualisation désactivée par défaut, réservée à un identifiant HatCast configuré côté serveur. Migration additive V127 testée sur H2. Contrôle HTTP du refus pour un administrateur de troupe connecté. Boutons Material, libellés accessibles, états annoncés et absence de consultation en mode mandataire. Vérifications clavier et lecteur d’écran à réaliser.
- Preuves locales. 181 tests Angular sous Node 20 sur les exports, l’éditeur, les formulaires, l’onglet Dispos et Mon compte. Les deux échecs de redirection sous Node 26 se reproduisent sur la copie v2 (BUG-179). 66 tests serveur sur les autorisations Google, le stockage, les conflits, les disponibilités et la modification des événements. Les appels Google sont simulés. Aucune opération externe.
- Limite. La réponse agrégée de Google ne permet pas de reconnaître la copie d’un spectacle dans l’agenda personnel. Avant la synchronisation, vérifier l’association avec l’événement partagé et la détection d’un rendez-vous distinct au même moment.

## Recette réelle des conflits personnels — 26 décembre 2026

Connexion OAuth avec le compte Google personnel autorisé depuis le profil de démonstration local. Base H2 isolée, trois événements HatCast fictifs, aucune création dans Google Agenda. Comparaison avec les créneaux occupés de l’agenda principal, en heure de Paris. Les deux parcours ont retourné HTTP 200 pour chacun des trois contrôles.

| Cas | Résultat dans Dispos sur ordinateur et Mon agenda sur mobile |
| --- | --- |
| Début et fin explicites sur un créneau occupé | Conflit signalé |
| Début connu, fin estimée à quatre heures sur un créneau libre | Créneau libre |
| Heure de début inconnue | Vérification impossible sans horaire précis |

Vidéos locales hors dépôt, `hatcast-5-11-ordinateur.mp4` (1280 × 800) et `hatcast-5-11-mobile.mp4` (390 × 844, émulation tactile Chromium). Le premier passage mobile a révélé l’affichage de minuit sans horaire (BUG-294). Après correction, la date seule est visible et la vérification reste indéterminée. 183 tests Angular réussis sous Node 20. Les deux formats permettent de consulter le résultat et de fermer le dialogue sans enregistrer. Les tests au lecteur d’écran et sur téléphone physique restent à faire.

## Validation de la version sous la date et module expérimental

La décision de Patrice du 26 décembre remplace la prévisualisation par compte. Le module est désactivé par défaut. L’activation par un administrateur de la troupe de démonstration a répondu HTTP 200. Les tests d’intégration refusent l’activation et l’autorisation d’écriture à un membre ordinaire. Le consentement d’écriture est distinct, réservé à l’administrateur actif et lié à la troupe. Le parcours de lecture personnelle a été validé avec le compte Google réel après renouvellement du consentement. Aucun calendrier Google créé ou modifié. La permission d’écriture a été testée par simulation, sans demande d’écriture au compte réel.

Le contrôle est placé à côté de la date, sans adresse permanente. Le détail repliable affiche le titre disponible, les horaires du rendez-vous, le chevauchement et le créneau vérifié. Le choix de disponibilité reste indépendant. Les vidéos locales `hatcast-5-11-conflits-mobile.mp4` (390 × 844, émulation tactile) et `hatcast-5-11-conflits-ordinateur.mp4` (1280 × 800) montrent les trois contrôles. Sur chaque écran, les réponses HTTP 200 ont confirmé un conflit avec titre et chevauchement de 1 h, un créneau libre avec fin estimée et un événement sans heure de début.

Vérifications locales sur la migration V128 et le code de la 5.11. 345 tests Angular sous Node 20 et 67 tests serveur réussis. Contrôles Material sur les deux formats, bouton accessible, retour d’état, détail fermé et réouverture. Les vérifications sur appareil physique et au lecteur d’écran restent ouvertes.

## Recette du module et de l’alignement — 26 décembre 2026

Sur la troupe locale de démonstration, l’administrateur désactive puis réactive le module dans Paramètres. Les deux changements répondent HTTP 200 sur chaque format. Un second compte, membre ordinaire, consulte le même spectacle entre les changements. Bouton absent et accès direct refusé (HTTP 404) quand le module est désactivé. À la réactivation, le membre retrouve Vérifier puis la proposition de connexion personnelle. Le contrôle direct reste indisponible pour ce membre sans consentement. Le bouton Autoriser l’écriture de l’admin est visible après activation, sans demande d’écriture lors de cette recette.

Le correctif BUG-295 centre l’icône et le texte du bouton. Écart vertical mesuré de 0 px sur les quatre états Vérifier, Conflit, Libre et Sans horaire. Les six réponses Google réelles sont conformes. 345 tests Angular réussis sous Node 20. Vidéos locales hors dépôt `hatcast-5-11-admin-{mobile,ordinateur}.mp4` et `hatcast-5-11-alignement-{mobile,ordinateur}.mp4`. Mobile émulé en 390 × 844 et ordinateur en 1280 × 800. Le module de la troupe de démonstration est revenu à son état initial activé.

## Validation et limites du périmètre

Patrice valide la recette des conflits et du module le 26 décembre 2026. Les cinq critères de la 5.11 sont couverts par la recette et les contrôles locaux. Les notes de prévisualisation par compte et de lecture des seuls créneaux occupés décrivent l’étape antérieure à la décision d’activer le module par troupe.

- Critères 1 et 2. Essais de permissions de l’API, activation et désactivation par admin, blocage pour le membre. L’autorisation d’écriture est distincte. La demande de droit Google a été vérifiée en simulation, sans écriture sur un calendrier réel.
- Critères 3 à 5. Recette réelle avec le compte personnel, affichage du titre, horaires, chevauchement, retrait du détail et vérification des états. Tests des refus et des réponses incomplètes, de l’identité et de la durée. L’alignement a été mesuré après correction.
- Material 3 (UX-DR11). Boutons, interrupteur, icônes et chargement Material, couleurs du thème, libellés et états accessibles. Contrôles visuels sur ordinateur et mobile émulé. Navigation globale hors périmètre. Lecteur d’écran et téléphone physique non testés.

## Suite

Les travaux de calendrier partagé, de reconfirmation et d’invitations sont suivis respectivement dans 5.11a, 5.11b et 5.11c. L’identification de la copie du spectacle relève de la synchronisation, avant tout envoi d’invitations.
