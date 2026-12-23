# Catalogue de rôles par groupe — transition V110

## Correspondance et invariants

La migration ajoute uniquement `troupes.role_catalog` (`TEXT NOT NULL` avec un objet JSON par défaut). Le JSON est un instantané propre à chaque ligne. Les clés sont des identités locales au groupe et ne doivent jamais être recyclées. Les définitions initiales enregistrent la position du rôle, les six formes de libellé de `RoleLabels` et `archived=false`. Les clés et leur sens restent inchangés :

| Clé avant et après | Sens historique | Position catalogue |
| --- | --- | --- |
| `player` | Comédien·ne | 0 |
| `volunteer` | Bénévole | 1 |
| `mc` | MC | 2 |
| `dj` | DJ | 3 |
| `referee` | Arbitre | 4 |
| `assistant_referee` | Assistant.e | 5 |
| `lighting` | Lumière | 6 |
| `coach` | Coach | 7 |
| `stage_manager` | Régisseur.euse | 8 |

La position du catalogue est indépendante de `RoleKeys.PRIORITY_ORDER`, qui continue de gouverner le tirage historique. La migration ne modifie ni `template_type` (notamment `deplacement` et `survey`), ni `role_slots`, ni les réponses, affectations, préférences, historiques, audits et snapshots. Les préférences vides continuent de signifier « tous les rôles » et la réponse wildcard conserve son sens. Les étiquettes des traces d'audit ne sont pas recalculées. Les nouvelles entrées liées aux rôles de participation conservent leurs libellés dans `metadata.roleLabels` ; les entrées antérieures continuent d’utiliser les libellés historiques.

La résolution d'un besoin utilise le catalogue de `event.season.troupe` ou de la saison cible pour une création autorisée. En mode sélection, tous les besoins normalisés sont vérifiés dans ce catalogue. Une définition archivée est encore résoluble. Une augmentation ou une création de besoin positif pour ce rôle est refusée ; le besoin positif déjà offert reste accessible aux actions de disponibilité et d'affectation. Les réponses aux événements, les candidats, les affectations, les tirages, les confirmations et les restaurations vérifient les références du groupe propriétaire en plus des règles de l'événement. Les modes information et disponibilité simple ne résolvent aucun besoin de rôle, et les anciens champs à zéro restent ignorés.

La colonne est insérée à la création et exclue des mises à jour ORM ordinaires du groupe. Les administrateurs gèrent le catalogue par `GET/POST /v1/troupes/{id}/roles`, `PATCH /roles/{roleKey}` et `POST /roles/{roleKey}/archive`. Les mutations du catalogue et les validations de nouveaux besoins prennent un verrou sur la ligne propriétaire. Les clés personnalisées suivent `role_<position sur 10 chiffres>_<UUID hexadécimal sur 32 caractères>`. Le catalogue reste autonome ; la position est croissante, sans réutilisation. Une modification explicite des préférences historiques est toujours vérifiée dans chacune des adhésions auxquelles elle est propagée. Les besoins et disponibilités conservent leurs clés et les événements autorisés exposent le catalogue. Le rapport général fournit les compteurs par rôle et par activité distincte en plus des statistiques théâtre.

## Contrôles avant et après migration

Exécuter sur un clone ou une base de recette PostgreSQL avant toute opération réelle. Vérifier la révision Flyway attendue et réaliser le point de sauvegarde selon le workflow de release. Préparer une comparaison à données constantes (aucune écriture métier pendant les deux relevés).

Le relevé suivant doit retourner zéro ligne avant la migration. Toute clé inattendue doit être analysée avant promotion : aucune substitution silencieuse n'est prévue.

```sql
WITH event_refs(event_id, role_key) AS (
    SELECT id, jsonb_object_keys(role_slots::jsonb) FROM events
    UNION ALL SELECT event_id, jsonb_array_elements_text(role_keys::jsonb) FROM event_availability
    UNION ALL SELECT event_id, role_key FROM event_composition_slots
    UNION ALL SELECT event_id, role_key FROM event_composition_declines
    UNION ALL SELECT event_id, role_key FROM event_draw_chance_snapshots
    UNION ALL SELECT event_id, role_key FROM event_role_chance_baselines
    UNION ALL SELECT event_id, role_key FROM event_role_chance_baseline_entries
    UNION ALL SELECT event_id, role_key FROM event_role_chance_reconstructions
    UNION ALL SELECT event_id, role_key FROM event_role_chance_reconstruction_entries
    UNION ALL SELECT event_id, role_key FROM event_selection_origin_reconstructions
), refs(troupe_id, reference_id, role_key) AS (
    SELECT s.troupe_id, r.event_id, r.role_key
    FROM event_refs r JOIN events e ON e.id = r.event_id JOIN seasons s ON s.id = e.season_id
    UNION ALL SELECT troupe_id, id, jsonb_array_elements_text(preferred_role_keys::jsonb) FROM troupe_memberships
    UNION ALL SELECT NULL::uuid, id, jsonb_array_elements_text(preferred_role_keys::jsonb) FROM users
)
SELECT DISTINCT troupe_id, reference_id, role_key FROM refs
WHERE role_key IS NULL OR role_key NOT IN
    ('player','volunteer','mc','dj','referee','assistant_referee','lighting','coach','stage_manager');
```

Après V110, réexécuter le relevé précédent. Avec les mêmes CTE `event_refs` et `refs`, remplacer son `SELECT` final par le contrôle des références dans leur groupe propriétaire (zéro ligne attendue, les préférences globales de `users` ont déjà été vérifiées par le relevé précédent) :

```sql
SELECT DISTINCT r.troupe_id, r.reference_id, r.role_key
FROM refs r LEFT JOIN troupes t ON t.id = r.troupe_id
WHERE r.role_key IS NULL OR (r.troupe_id IS NOT NULL AND
    (t.id IS NULL OR NOT (t.role_catalog::jsonb ? r.role_key)));
```

Contrôler également que chaque catalogue est exactement l'instantané attendu avant toute personnalisation (zéro ligne attendue, même si tous les groupes ont une même valeur erronée) :

```sql
WITH models(key, pos, label, male, female, plural, male_plural, female_plural) AS (
    VALUES
    ('player',0,'Comédien·ne','Comédien','Comédienne','Comédiens·nes','Comédiens','Comédiennes'),
    ('volunteer',1,'Bénévole','Bénévole','Bénévole','Bénévoles','Bénévoles','Bénévoles'),
    ('mc',2,'MC','MC','MC','MC','MC','MC'),
    ('dj',3,'DJ','DJ','DJ','DJ','DJ','DJ'),
    ('referee',4,'Arbitre','Arbitre','Arbitre','Arbitres','Arbitres','Arbitres'),
    ('assistant_referee',5,'Assistant.e','Assistant','Assistante','Assistant.es','Assistants','Assistantes'),
    ('lighting',6,'Lumière','Lumière','Lumière','Lumières','Lumières','Lumières'),
    ('coach',7,'Coach','Coach','Coach','Coachs','Coachs','Coachs'),
    ('stage_manager',8,'Régisseur.euse','Régisseur','Régisseuse','Régisseur.euses','Régisseurs','Régisseuses')
), expected AS (
    SELECT jsonb_object_agg(key, jsonb_build_object('position',pos, 'label',label,
        'masculineLabel',male, 'feminineLabel',female, 'pluralLabel',plural,
        'masculinePluralLabel',male_plural, 'femininePluralLabel',female_plural, 'archived',false)) AS catalog
    FROM models
)
SELECT t.id FROM troupes t CROSS JOIN expected
WHERE t.role_catalog::jsonb IS DISTINCT FROM expected.catalog;
```

Comparer les relevés des tables `seasons`, `season_participants`, `event_participants`, `events`, `event_availability`, `troupe_memberships`, `users`, `event_compositions`, `event_composition_slots`, `event_composition_declines`, `audit_events`, `event_draw_chance_snapshots`, `event_chance_baseline_events`, `event_role_chance_baselines` et leurs entrées, `event_role_chance_reconstructions` et leurs entrées, `event_selection_origin_reconstructions` (comptes et empreintes des contenus triés ; conserver les résultats hors dépôt). Les données doivent être identiques à activité constante, notamment les listes vides, les compteurs par rôle et les affectations.

Sur recette : créer un groupe avec l'API nouvelle, puis avec l'ancien serveur, vérifier le catalogue, relire et modifier un événement historique, répondre à ses disponibilités, affecter, et comparer les rapports historiques. Vérifier aussi la création, le renommage, l’archivage, le rejet des clés étrangères et l’utilisation d’un rôle personnalisé dans les événements, disponibilités, affectations, tirages et statistiques. Vérifier les préférences historiques inchangées.

## Compatibilité et retour arrière

Les créations d'anciens serveurs ou scripts omettant la colonne reçoivent le défaut SQL. Le nouveau serveur crée le même instantané à partir des modèles existants. Un test compare les deux initialisations, y compris le genre et le pluriel. Les anciens écrivains de métadonnées de troupe mettent à jour les anciennes colonnes et préservent le catalogue. Les anciennes PWA continuent à modifier les besoins historiques via PATCH ; une clé personnalisée omise reste inchangée et sa réduction à zéro nécessite une valeur explicite. La nouvelle API refuse en 409 les modifications de disponibilités sans `roleCatalogAware: true` lorsque l’événement propose un besoin personnalisé positif ou que la réponse existante référence un rôle personnalisé, afin d’éviter la perte de choix non lisibles par une ancienne PWA. Une fois les deux conditions absentes, les écritures anciennes redeviennent possibles. Vérifier l’absence de clients hors contrat (écriture SQL avec liste de colonnes implicite).

Le rollback avant activation de rôles personnalisés consiste à revenir au binaire précédent en conservant V110 et sa valeur par défaut. Aucune rétro-migration destructive ni réécriture d'identité n'est nécessaire. Réinstaller ensuite la version actuelle sans réinitialiser les groupes. La gestion des rôles personnalisés exige une bascule coordonnée du serveur et des lecteurs/écrivains web. Terminer l’arrêt de la révision serveur précédente avant d’ouvrir les mutations du catalogue. Un ancien serveur utilise un convertisseur de besoins limité aux neuf clés historiques : il peut retourner des besoins vides en lisant un événement personnalisé et écraser ensuite la valeur. Le retour à cet ancien binaire est donc bloqué tant que des références personnalisées existent, même si les besoins sont revenus à zéro. Vérifier toutes les références via les CTE ci-dessus et contrôler les audits d’administration du catalogue (`TROUPE_ROLE_*`) dont l’enum serait inconnu de l’ancien serveur. Après la première personnalisation, utiliser une révision corrective compatible ou restaurer une sauvegarde cohérente antérieure à l’activation (avec arrêt des écritures, décision explicite et traitement des changements métier intervenus depuis). La sauvegarde et un essai du retour sont requis avant la promotion réelle.

Le test `GroupRoleCatalogMigrationTest` applique V109 puis V110 au vrai schéma et compare les données historiques. Il utilise H2 par défaut. Une recette supplémentaire peut utiliser un PostgreSQL local jetable (`GROUP_ROLE_CATALOG_TEST_PG_URL=jdbc:postgresql://127.0.0.1:<port>/fixture`, base neuve réservée au test, utilisateur `postgres`, mot de passe de fixture `fixture-only`). Ne jamais le lancer sur une base persistante.

Aucune exécution sur Neon ni sur une base distante dans cette story.

Les définitions personnalisées peuvent porter un champ JSON optionnel `emoji`. Les entrées existantes sans champ utilisent le symbole 🏷️ ; le renommage par un ancien client qui ne fournit pas le champ conserve la valeur. Les neuf rôles historiques conservent leurs symboles.

## Extension module Spectacles et choix

V116 ajoute le profil de création et l'état du module avec les défauts `SHOW_TROUPE` et `true`. Les troupes préexistantes conservent leurs données. V117 classe les définitions dans `SHOW`, `CHOICE` et `LEGACY_SHARED` à partir des besoins des types et événements. Les besoins positifs de spectacle et hors spectacle servent d'inventaire. Les identités historiques partagées, les clés initiales encore utilisables par les anciens clients et les références ponctuelles sont préservées. Aucune table d'événements, de réponses, d'affectations, de statistiques ou d'audit n'est réécrite.

L'API accepte les lectures d'anciennes PWA et l'absence de profil à la création. Une ancienne PWA ne peut pas créer un spectacle si le module est désactivé. Les écritures de type avec capacités explicites nécessitent le nouveau champ `choiceCapacities`, pour éviter d'écraser une offre sans plafond. La création d’une occurrence typée avec des besoins explicites exige `choiceCatalogAware` lorsque le type définit ces capacités ; omettre les besoins permet au serveur de reprendre correctement les défauts. La valeur de capacité absente d'une carte explicite signifie sans plafond. La carte héritée de besoins reste lisible par les anciens clients. Les offres ponctuelles, choix archivés et clés historiques restent résolubles.

Avant une mise en production, sauvegarder les catalogues et la base avec un point de restauration vérifié, vérifier sur une copie les classifications et les références de chaque groupe et comparer les données historiques avant et après. Le serveur précédent ne connaît pas les champs de classification et de capacité dans les JSON et ne contrôle pas le module : ne pas opérer une flotte API mixte. Un retour à cet ancien serveur exige une restauration isolée du point pré-migration ou un serveur correctif qui conserve les colonnes, les identités, les capacités et les gardes. Après des écritures métier sur la version étendue, une restauration pré-migration seule abandonnerait ces écritures ; préparer leur maintien dans un serveur correctif avant de reprendre l'activité. Aucune migration de données réelle ni opération de production n'est effectuée par la recette locale.

### Types ordinaires sans nature imposée

Les nouveaux types ordinaires utilisent `EVENT`. Lorsqu’un administrateur édite un ancien type ordinaire dans le nouvel écran, sa définition devient générique en conservant la même clé et les offres existantes. Aucune migration en masse des types ni des événements n’est nécessaire. Les événements historiques gardent `ANNOUNCEMENT`, `STAGE` ou `TRAINING` et continuent de résoudre le type référencé. `EVENT` permet les modalités de participation ordinaires, sans modifier l’éligibilité au tirage des spectacles. Les anciennes PWA peuvent continuer à lire les fiches historiques ; elles doivent être actualisées pour proposer des nouveaux types et occurrences `EVENT`. Le retour à une API antérieure doit conserver la prise en charge de `EVENT` et des capacités explicites, notamment après toute écriture utilisant cette valeur.


## Équipe sans choix et extension d’offre (V118)

V118 est additive. Les événements existants conservent une capacité globale nulle et tous leurs marqueurs précédents. `simple_team_capacity` n'est renseigné qu'à l'activation d'une équipe de disponibilité simple publiée. La clé `role_simple_team` est réservée aux slots de cette équipe, sans entrée dans `role_catalog` ni dans les besoins de l'événement. Les anciennes PWA peuvent continuer leurs réponses simples. Les commandes de modification du mode incompatibles sont refusées. La nouvelle interface est nécessaire pour afficher l'onglet Équipe des nouveaux événements et comprendre le libellé de la place.

L'activation de cette capacité doit être précédée de la mise à disposition du client compatible et de la vérification des parcours de confirmation. Un retour à un serveur antérieur après activation exige de conserver les nouveaux champs et slots et de suspendre les mutations de ces événements jusqu'à la restauration d'un serveur compatible. Ne pas supprimer les places ou les engagements pour effectuer un retour arrière. Avant toute transition, inventorier les événements dont `simple_team_capacity IS NOT NULL`, leurs slots et leurs confirmations, puis vérifier leur restitution après retour au serveur compatible. Tant qu'aucune équipe simple n'a été activée, le schéma additif reste lisible par l'ancien serveur.

L'ajout explicite d'un choix à un type depuis une fiche crée une identité ordinaire réutilisable et enregistre deux offres indépendantes. Les autres occurrences ne sont pas modifiées. Les anciens clients restent soumis aux protections des écritures de catalogue de types introduites avec V117.
