# Généralisation des événements HatCast

[Synthèse décisionnelle](synthese.md) · 17 décembre 2026 · V2, commit `30ae4bd9`

Étude de faisabilité fondée sur la lecture du code. Les solutions techniques et le découpage sont proposés pour discussion. Cette note ne modifie ni la spécification ni le planning. Les données de production et le comportement en exécution n’ont pas été contrôlés.

## Décisions produit

HatCast devient l’agenda de référence de la saison. Le bureau reprend manuellement les dates utiles du tableur puis saisit les nouvelles directement dans HatCast. La timeline reste la vue initiale. La vue mensuelle et la création par clic sur une journée viendront éventuellement ensuite.

Les administrateurs et organisateurs de saison peuvent créer les événements. La saison reste le périmètre interne. Les règles existantes des spectacles s’appliquent aux invités, à la consultation des réponses et compositions, aux confirmations, aux notifications et à la publication publique explicite.

| Exemple | Dispos | Équipe |
|---|---|---|
| Annonce informative | Désactivées | Inutile |
| AG, raclette ou entraînement libre | Réponse simple, comptage indicatif | Inutile |
| Stage de 12 places | Souhait pour le rôle Participant | Sélection manuelle puis confirmation |
| Atelier matin et après-midi | Souhaits pour les rôles correspondants | Règles habituelles de cumul manuel |
| Spectacle | Rôles du format | Sélection manuelle ou tirage |

Les états restent disponible, indisponible et non renseigné. Aucun souhait ne garantit une place. Les groupes sont des libellés de rôles. Le tirage, les chances et les statistiques de spectacle restent réservés aux spectacles.

## Modèle commun et compatibilité

Conserver `EventEntity`, la table `events`, les API de saison, les URL, les participants, les invités, les réponses et le cycle de composition. Conserver les liens entre affectations, confirmations, déclinaisons, remplacements et audit.

| Extension envisagée | Justification |
|---|---|
| `event_kind` | Distinguer spectacle, vie associative, stage/masterclass et entraînement. Garder `templateType` pour le format et `category` pour les compartiments d’équité. |
| Fin interne et indication des heures connues | La fin publique appartient à la fiche publique. L’heure interne vide est aujourd’hui convertie en minuit. |
| `availability_enabled` | Rendre une information visible sans demander de réponse. |
| Définitions de rôles par événement | Conserver clés stables, libellés et plafonds facultatifs à côté des places. Un champ JSON est une option à valider. |

Étendre les DTO, les projections Agenda et saison, les contrats OpenAPI, les types Angular et les instantanés d’audit. Prévoir une migration additive avec sauvegarde et vérification sur copie. Conserver les formats historiques, l’état de publication, les réponses et les compositions. Inventorier les anciens sondages avant classification. Préserver les anciens minuits sans déduire une heure inconnue. Vérifier les mises à jour partielles par une ancienne PWA pour empêcher l’effacement des nouveaux rôles.

## Réutilisation des écrans et services

### Publication et Dispos

`EventDraftVisibility` et `EventService` s’appuient sur `availabilityOpenedAt` pour distinguer brouillon et publication. Garder cet indicateur historique comme marque de publication limite les changements de requêtes. Exposer séparément la possibilité de répondre. Pour une annonce sans collecte, masquer les actions et bloquer les écritures directes et par procuration. Conserver les règles de brouillon des spectacles et préserver les réponses lors des changements de configuration.

`AvailabilityService.kt:1004`, `event-dispos-tab.ts` et `open-agenda-availability-dialog.ts` acceptent déjà le format `survey` sans rôle. Étendre cette capacité aux rendez-vous avec collecte simple. Conserver les commentaires et la synthèse par personne. Si des rôles sont proposés, reprendre la sélection multiple existante. Ne pas convertir automatiquement les nouveaux événements en sondages, car ce format exclut notamment la publication publique.

### Dates, Accueil et Agenda

Dans `event-form-dialog.ts`, conserver le titre et la date comme minimum de saisie. Initialiser la fin au jour du début et permettre une fin ultérieure. Vérifier la chronologie en Europe/Paris. Afficher l’heure seulement lorsqu’elle est connue.

Adapter la carte partagée `agenda-event-card`, la timeline de saison, les actions de l’Accueil, la fiche Infos et l’export calendrier. Les requêtes de liste et de comptage de `UserAgendaRepository` et `EventRepository` doivent inclure les événements en cours jusqu’à leur fin. Vérifier le dimanche d’un week-end, les dates sans heure, les changements d’heure et plusieurs rendez-vous le même jour.

Garder les composants Material existants. Adapter les libellés génériques et les actions selon la nature, avec des intitulés accessibles et lisibles sur mobile. Garder la configuration de l’équipe accessible aux organisateurs qui veulent compléter un événement après création.

### Autorisations

`EventService.kt:209` exige aujourd’hui la gestion de troupe. Ajouter la vérification d’organisateur de la saison ciblée côté API et dans le formulaire. Conserver l’initialisation des organisateurs depuis la saison. Distinguer création, modification des informations, gestion de la composition et archivage.

L’agenda personnel filtre selon la participation. `GuestInvitationAccessService.kt:84` permet aussi certains accès directs aux membres actifs de troupe. Conserver la parité avec les spectacles n’assure donc pas une interdiction absolue de consultation par lien hors saison. Tester séparément liste, fiche, réponse et confirmation pour membre, invité et organisateur. Une restriction supplémentaire des accès directs doit être arbitrée explicitement.

## Rôles, capacités et composition

`EventRoleSlots.kt` fixe neuf clés et un ordre de priorité. Le format `custom` configure leurs effectifs. Les clés inconnues sont rejetées. Les convertisseurs et normalisations, la validation des souhaits, la synthèse, le choix des candidats, l’affichage du rôle retenu, les notifications et l’audit doivent résoudre les rôles de l’événement. Les préférences globales et la règle particulière du bénévolat restent liées aux clés historiques.

Réutiliser `event_availability.role_keys` et `event_composition_slots.role_key`. Un identifiant stable indépendant du nom conserve les souhaits après renommage. Vérifier son appartenance à l’événement à chaque écriture. Empêcher la suppression silencieuse d’un rôle occupé ou la perte de données lors d’une baisse de plafond.

Un besoin de cinq joueurs et un maximum de douze stagiaires ont des significations différentes. Pour un stage, neuf retenus sur douze peuvent former une composition valide. Créer les places à mesure des affectations et vérifier le plafond dans la transaction, y compris si deux organisateurs attribuent la dernière place simultanément. Sans plafond, un rôle reste disponible avant sa première affectation. Adapter `CompositionLifecycleService`, la validation des indices, les badges et les rappels. Une place encore disponible n’est pas nécessairement une place manquante.

Réutiliser la validation, la confirmation, le refus, le retrait et le remplacement. Tester les modifications après validation afin de conserver les confirmations inchangées et de solliciter les nouvelles personnes selon les règles actuelles.

## Protection des spectacles

`CompositionSlotAssignmentService.kt:155` calcule et classe les chances même pour une sélection manuelle. Hors spectacle, conserver les candidats éligibles et l’affectation manuelle sans calcul, classement probabiliste ni capture de chances. Bloquer tirages et simulations côté serveur et retirer les actions correspondantes de l’interface.

Filtrer les événements de spectacle avant les calculs dans les historiques de sélection, les prédécesseurs par catégorie et toutes catégories, les souhaits non satisfaits, les avertissements de rejeu et les statistiques. `SeasonStatisticsService.kt:121` part des événements non archivés. Conserver l’historique chronologique général de tous les événements.

**Test déterminant** — Comparer les probabilités, les prédécesseurs et les statistiques d’une saison avant et après insertion d’un stage validé et d’un entraînement entre deux spectacles. Les résultats doivent être identiques.

## Notifications et agenda public

Conserver les règles, canaux et préférences. Vérifier les événements après transaction dans `EventNotificationEventListener` et les traitements planifiés `AvailabilityPendingReminderJob` et `CompositionIncompleteReminderJob`. Éviter les demandes sans collecte et les alertes pour un plafond non atteint. Adapter les libellés. La reprise manuelle peut déclencher les notifications existantes et augmenter leur volume.

Conserver la confirmation séparée des informations publiques, les contrôles d’éligibilité, les vignettes et le retrait après dépublication ou archivage. `PublicListing.kt` exclut actuellement `survey`. Vérifier ensemble la fiche, le flux et les images. Pour le site de La Malice, contrôler qu’un stage rendu public ne sera pas présenté comme un spectacle. Envisager d’exposer la nature dans le flux public.

## Impacts et vérification

| Périmètre | Effort relatif | Vérification prioritaire |
|---|---|---|
| Nature, données et permissions | Faible à moyen | Anciennes URL, brouillons, droits dans une autre saison |
| Dates et timeline | Moyen | Événement en cours, heures inconnues, pagination, mobile |
| Dispos et publication | Moyen | Annonce sans action, sondage simple, aucune fuite publique |
| Rôles personnalisés | Important | Renommage, isolation entre événements, ancien client |
| Capacités et confirmation | Moyen à important | 20 souhaits pour 12 places, validation à 9, refus et remplacement |
| Équité et statistiques | Moyen, risque élevé | Résultats invariants et rejet d’un tirage hors spectacle par l’API |
| Notifications et publication publique | Faible à moyen | Destinataires et rappels pertinents, retrait du flux et des vignettes |

Prévoir des tests API et Angular, des parcours de bout en bout, une vérification de migration sur copie et une recette mobile. Aucun de ces tests n’a été exécuté dans le cadre de l’étude.

## Découpage proposé, sans engagement de livraison

1. **Agenda commun** — Nature, protection des tirages et statistiques, début et fin, droits de création, formulaire, timeline, annonces et disponibilités simples. Vérifier notifications et visibilité publique dès ce lot.
2. **Compositions généralisées** — Rôles nommables, souhaits, plafonds facultatifs, sélection manuelle sans chances, confirmation et désistement.
3. **Calendrier ultérieur** — Vue mensuelle et création depuis un jour.

## Arbitrages encore ouverts

| Décision | Recommandation à valider |
|---|---|
| Rôles personnalisés sur les spectacles | Les autoriser en sélection manuelle. Garder le tirage sur les rôles historiques. |
| Portée des rôles | Commencer par des rôles propres à l’événement. |
| Configuration initiale | Dispos activées, aucun rôle pour vie associative et entraînement, Participant sans plafond pour un stage, modèle habituel pour les spectacles. |
| Modification et archivage | Les ouvrir aux organisateurs de la saison. |
| Filtre de timeline | Proposer les quatre natures et une vue d’ensemble dès le lancement. |

Les réglages proposés et les estimations d’effort restent à valider. La règle des accès directs hors saison demande une attention particulière si une restriction plus stricte que celle des spectacles est souhaitée.
