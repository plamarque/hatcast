# Transition des types d’événements V2

V111 ajoute une colonne JSON texte autonome à chaque groupe, avec le même défaut SQL pour les anciens écrivains de groupes. Les huit clés historiques et les besoins du modèle V2 sont repris à l’identique. Aucun événement, besoin, historique, audit, slug ou affectation n’est réécrit. Les UUID compacts des nouveaux types tiennent dans la colonne historique de 32 caractères.

Les mutations des types et des rôles verrouillent la ligne du groupe. Les rôles archivés restent lisibles et sont exclus des besoins copiés à la création. Les anciennes écritures de détails sans type continuent à fonctionner. Une modification explicite du type d’un événement personnalisé exige `eventTypeCatalogAware` afin de prévenir la substitution implicite par un ancien client.

Avant activation réelle, vérifier la migration sur une copie isolée et comparer les événements avant/après, les huit définitions des groupes existants et celles d’un groupe créé après migration. Déployer l’API compatible avant le client. Le retour arrière logiciel avant toute création de type personnalisé conserve la colonne additive. Après création, maintenir l’API et un client compatibles avec les clés personnalisées ; ne pas rétrograder vers une version qui ne sait pas les résoudre. Une éventuelle conversion des clés constitue une opération séparée nécessitant sauvegarde et validation.

Les règles historiques de `deplacement` et `survey`, ainsi que les catégories, gardent leurs identités. La configuration de confirmation est traitée avec son parcours dédié.


Les définitions JSON acceptent le champ `nature` (SHOW, ANNOUNCEMENT, STAGE, TRAINING). Les anciennes définitions dépourvues du champ sont lues avec SHOW ; aucune réécriture de données ni migration SQL supplémentaire n’est requise. Les nouveaux modèles incluent leur nature, la clé historique `survey` conserve sa résolution particulière. Un type historique ou déjà référencé ne change pas de nature.

V112 ajoute `events.role_capacities`, une colonne additive de capacités facultatives par identité de rôle, vide par défaut. Les événements existants conservent leurs besoins, leurs modes et leurs réponses. Avant activation en production, vérifier sur une copie PostgreSQL isolée et coordonner le renouvellement des clients PWA : les anciens clients ne connaissent pas l’interface de souhaits des stages et entraînements. Après création de ces événements, maintenir un serveur et un client capables de distinguer leur sondage de la sélection.

Les souhaits créés directement dans un événement portent éventuellement `wishEventId` dans la définition JSON du rôle. L’ajout de ce champ est compatible avec les données antérieures. Le nouveau serveur filtre les identités ponctuelles dans les choix réutilisables et valide leur portée lors des mutations ; avant activation en production, éviter une coexistence de serveurs ne comprenant pas ce champ.

V112 ajoute aussi `events.role_poll` (booléen, faux par défaut) pour conserver les sélections historiques et distinguer les nouveaux sondages autonomes.
