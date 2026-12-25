# Tableau de bord privé de l’Avent

HatCast calcule un instantané agrégé depuis PostgreSQL et le publie directement dans PostHog après les changements de réponses, préférences et appareils, ainsi qu’à 00 h 01 à Paris pendant la période concernée. L’envoi asynchrone après transaction ne bloque pas le jeu ; aucune nouvelle tentative ni livraison garantie. Les changements d’adhésion peuvent attendre le prochain instantané. Le dénominateur est le nombre de membres actifs au dernier instantané reçu et peut être périmé. PostgreSQL demeure la référence des réponses et des scores.

La publication nécessite le profil de production autorisé et `hatcast.advent.posthog-project-token` ; sans token elle est désactivée. Le jeton d’ingestion public ne prouve pas l’origine des événements : des données peuvent être falsifiées. Restreindre l’accès au projet au seul opérateur autorisé. Les événements contiennent des scores en attente, des noms et des agrégats, jamais les textes, choix, URL de portrait ou justesse en attente. L’interface membre et son calendrier de révélation restent inchangés.

Chaque lot porte un identifiant et son nombre de lignes. Les vues recherchent le dernier lot complet et affichent la date et l’âge du calcul ; un envoi perdu ou incomplet peut laisser les données absentes ou anciennes. Le retour HTTP ne prouve pas leur disponibilité dans les requêtes. Les abonnés sont les membres actifs avec préférence activée et au moins un appareil ; cela ne prouve pas la réception d’un rappel. Les anciennes visites et les clics non marqués ne sont pas reconstruits.

## Lectures du palmarès

Dans PostHog, compter les événements `advent_awards_film_started` par personne sur la période choisie. HatCast utilise l’identité PostHog existante et transmet uniquement les propriétés habituelles de version. Le premier événement vidéo `playing` compte une lecture par ouverture du film publié. Les reprises, téléchargements, essais et prévisualisations privées sont exclus. Les lectures antérieures au déploiement ne sont pas reconstituées.

## Préparation de la reprise historique

Après autorisation explicite de la cible, la session de l’opérateur configuré peut lire la projection agrégée `GET /v1/advent/operator-metrics`. Garder l’instantané privé et ne jamais placer de cookie ou jeton dans le dépôt. La commande suivante affiche seulement la cible, la date et les volumes :

```sh
HATCAST_POSTHOG_PROJECT_ID=193437 node scripts/v2/posthog-advent-backfill.mjs --target-project 193437 < instantane-prive.json
```

Après contrôle de la prévisualisation et autorisation explicite, l’envoi unique ajoute `--send --ack-single-send` et nécessite `HATCAST_POSTHOG_PROJECT_TOKEN` et `HATCAST_POSTHOG_PERSONAL_API_KEY` dans l’environnement. Le script lit le projet indiqué via son API privée et compare son `api_token` localement, sans afficher de jeton ; si cette vérification est impossible ou échoue, il refuse l’envoi. Aucun retry n’est effectué. En cas de résultat incertain, vérifier PostHog avant toute action. Le script ne peut pas empêcher une seconde invocation ; aucune reprise n’a été exécutée.

## Déploiement et tableau

La chaîne de déploiement peut transmettre le token serveur dédié et l’identité opérateur lorsqu’ils sont configurés pour la production ; les deux valeurs sont absentes par défaut et ne sont jamais intégrées au code client. Aucun secret ni déploiement n’est créé par ces modifications. La configuration et l’activation effectives restent soumises à l’autorisation propre à la cible.

`node scripts/v2/posthog-advent-dashboard.mjs` affiche sans réseau les six vues base et les trois vues de parcours. Les options `--apply` et `--validate` requièrent le projet, une clé personnelle et l’identifiant d’un tableau existant explicitement autorisé. `--apply` crée seulement les vues absentes : une vue existante identifiée par son marqueur, son nom exact ou sa requête identique est conservée telle quelle, y compris ses requêtes et sa présentation. En cas de correspondances ambiguës, le script s’arrête avant toute création. `--validate` vérifie uniquement leur présence, sans modifier ni exécuter leurs requêtes ; il signale les vues manquantes. Les graphiques de navigation préexistants sont conservés ; leurs vues ne sont créées que si elles manquent. Après autorisation, vérifier les requêtes et la fraîcheur sur la cible réelle ; les tests locaux ne garantissent pas leur résultat.

L’ancienne source REST machine et son manifeste restent inactifs dans le dépôt : la route est refusée par la configuration de sécurité. Ne pas configurer le token de cette ancienne source.
