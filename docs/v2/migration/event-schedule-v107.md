# Transition du calendrier interne des événements

La migration V107 ajoute quatre colonnes facultatives à `events` sans modifier les lignes existantes. `schedule_start_date IS NULL` identifie les données historiques. Aucun backfill ne suppose qu’un départ à minuit était une heure inconnue. Le serveur dérive l’instant compatible `starts_at` dans le fuseau Europe/Paris et garde séparément la présence des heures. Pour un horaire explicite dans une heure répétée au changement d’heure, la première occurrence est retenue. Un horaire dans l’heure sautée est refusé. Les listes de saison, l’agenda personnel, les rappels, les statistiques et les règles de composition qui ordonnent les événements continuent de consommer le début compatible. L’export calendrier utilise le calendrier interne quand il est présent. Les dates dont la représentation externe dépasse les années 1 à 9999 sont refusées avec un message explicite dans le détail de l’événement, notamment une journée entière se terminant le 31 décembre 9999 qui exige une borne exclusive au 1er janvier 10000. Le flux public utilise ses propres dates confirmées. La prise en compte de toute la durée pour l’exposition dans la timeline et ses compteurs relève du parcours de publication dans l’agenda.

## Répétition avant déploiement

1. Créer une sauvegarde ou une branche Neon au même point de restauration et tester son accès sur une cible isolée. Avec les écritures suspendues sur cette cible, exporter un état de référence des identifiants, slugs, formats, catégories, rôles, dates, visibilité et champs publics. Recenser aussi les départs historiques à minuit sans leur attribuer de signification.

   ```sql
   SELECT id, season_id, slug, template_type, starts_at
   FROM events
   WHERE (starts_at AT TIME ZONE 'Europe/Paris')::time = TIME '00:00'
   ORDER BY season_id, id;
   ```

2. Exécuter Flyway sur la copie PostgreSQL. Vérifier la version V107, comparer l’état de référence et confirmer que les quatre colonnes sont nulles pour les lignes d’origine. Vérifier quelques fiches publiques et liens historiques à l’identique.
3. Servir l’API compatible avant d’activer le nouveau client. Pour une promotion avec révisions concurrentes, attendre que toutes les requêtes d’écriture soient routées vers l’API compatible avant d’autoriser le nouveau client. Répéter la création d’un brouillon sans heure, un vrai minuit, une plage sur plusieurs jours et le contrôle de l’audit. Avec l’ancienne PWA, éditer le titre du brouillon et vérifier que le calendrier reste identique. Un changement du seul `startsAt` sur un événement déjà doté d’un calendrier doit renvoyer 409 sans écriture partielle. Rejouer aussi un PATCH avec le même `startsAt`.
4. Vérifier l’archivage, l’opt-in public, le refus intersaison et la visibilité par rôle avec les deux versions de client. Relever les erreurs 400, 403 et 409 dans les essais. Répéter le retour arrière ci-dessous avant une migration réelle.

## Retour arrière

Conserver la migration et l’API compatible si seul le client pose problème. Avant la première écriture dans les nouvelles colonnes, l’ancienne API peut reprendre avec le schéma additif. Après la première écriture, ne pas réactiver les anciens écrivains sur la base courante. L’ancienne API pourrait modifier `starts_at` sans maintenir le calendrier. Si un retour de l’API est indispensable, suspendre les mutations d’événements et privilégier une révision compatible corrigée. En dernier recours, restaurer sur une autre cible le point de sauvegarde vérifié, inventorier les écritures depuis ce point et les réconcilier avant réouverture. Ne pas supprimer les colonnes pour un retour arrière.
