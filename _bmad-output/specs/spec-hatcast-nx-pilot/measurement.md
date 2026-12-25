# Protocole de mesure du pilote Nx

## Suites de référence

Depuis la racine du dépôt, utiliser les mêmes suites et options dans les trois scénarios.

- Angular, gestion des versions de l’application. `npm run test -w @hatcast/web -- --watch=false --include=src/app/core/app/app-version.service.spec.ts`
- Node, règles de release allégée. `node --test scripts/v2/release-light.test.mjs`

La suite Node lit aussi des fichiers sous `.github/workflows/`. Vérifier qu’une modification locale temporaire d’un fichier lu relance cette suite. Restaurer le fichier après l’essai.

## Comparaison

Utiliser le même commit, les mêmes outils et les mêmes dépendances installées. Mesurer le temps écoulé de la commande complète, démarrage de Nx compris.

1. Commande actuelle sans Nx.
2. Nx avec cache vide pour la tâche mesurée.
3. Nx dans le deuxième worktree avec un résultat produit dans le premier.

Répéter chaque scénario trois fois par suite. Conserver les durées, les rapports et la preuve de lecture du cache ou d’exécution effective. Comparer les résultats en ignorant les écarts de chemin absolu et de durée. Pour chaque changement contrôlé, repartir du même état initial et comparer au résultat de la commande directe sur le même état modifié.

## Gain hebdomadaire

Sur une semaine représentative, compter les lancements réels par suite. Exclure les répétitions du banc de mesure. Pour chaque suite, multiplier le nombre de lectures du cache par la différence entre les médianes sans Nx et avec cache. Ajouter le nombre de nouvelles exécutions multiplié par la différence entre les médianes sans Nx et avec cache vide. Additionner les deux suites, y compris les surcoûts éventuels, puis convertir en minutes.

Présenter séparément les règles à entretenir, notamment les entrées externes aux dossiers des suites. Indiquer les limites de représentativité de la semaine observée.
