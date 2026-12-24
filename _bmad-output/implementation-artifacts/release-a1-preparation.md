# A1 — Une seule mise en préproduction

**Prêt pour l’essai sur la prochaine release.** Le travail part de `v2` au commit `4567980e`, qui inclut l’automatisation A0 et la réconciliation de la préproduction. La release inclura les sondages de la story 23.25 et les changements intégrés ensuite.

## Ce qui change

1. On prépare la version complète de HatCast avec son numéro et ses nouveautés. On lance les tests locaux sur cette version.
2. On envoie cette version une seule fois en préproduction. GitHub exécute les tests, déploie HatCast et vérifie le site en ligne.
3. A0 vérifie que les résultats, y compris les contrôles de migration, correspondent à cette version précise. On vérifie ensuite les parcours en préproduction et la sauvegarde des actions.
4. Patrice décide d’abord s’il accepte la recette, puis s’il autorise la production. Le rapport automatique ne donne aucun de ces accords.

## Ce que je vérifierai avant de demander l’accord de production

- Une seule mise en préproduction, avec le bon numéro et les bonnes nouveautés dès le début.
- Un rapport A0 lisible sur GitHub, avec les résultats du bon déploiement. Toute relance, absence de preuve ou différence de version sera signalée.
- Les sondages, les changements suivants et les parcours habituels, avec vérification après rechargement. Les décisions humaines seront enregistrées à part.
- La durée réelle de la release. Le gain estimé de 13 à 15 minutes reste à mesurer.

**Tests locaux.** Les essais couvrent la publication et la reprise après interruption, la détection d’une version différente et la lecture du rapport automatique. L’ancien test de création d’un stage a été remplacé par le test de création d’un événement avec choix, avec l’accord de Patrice. Les tests de sondages figurent dans la sélection actuelle.

L’essai sur GitHub reste à faire lors de la prochaine release autorisée. Les deux passages de tests locaux sont conservés jusqu’à l’étape A2.

[Procédure technique](../../docs/v2/technical/DEPLOYMENT_WORKFLOW.md) · [Tests A1](../../scripts/v2/release-a1.test.mjs) · [Contrôle du rapport A0](../../scripts/v2/a0-review-automatic.test.mjs)
