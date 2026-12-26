---
type: migration
title: Migration HatCast de BMad 6.12.0 à 7.3.0
status: done
created: "2026-12-26"
---

# Migration HatCast vers BMad 7.3.0

## Référence et reprise

Le point de départ est le commit local `f7ef8677e75ed7a34458513d09579d72c33e77ff`.
Le dépôt reste unique. La version 7.3.0 de Method et de Core Tools est installée.
Le [tableau actif](../initiative-hatcast/tickets/tickets.toml) contient 28 epics.
La [référence v6](../initiative-hatcast/archive-v6/sprint-status.yaml) est conservée à l’identique.
Les [réglages historiques](../initiative-hatcast/archive-v6/runtime/) restent consultables.
Les 859 fichiers de travail et les 33 fichiers de configuration v6 ont été vérifiés
dans la sauvegarde indépendante `.v6-v7-migration-backup-20261226-0948` du clone de migration.

La conversion a été réalisée dans le clone avec les règles de migration du module
Method, un inventaire des sources HatCast et un traitement spécifique des identifiants.
Les quatre découpages historiques, les deux fichiers `stories.yaml`, les spécifications,
les fiches de réalisation et les preuves restent aux chemins d’origine pour préserver
les liens et les lecteurs de release. Les plans v7 renvoient à ces sources. Les fichiers
historiques ne servent plus à calculer le statut. Le chemin du tracker v6 a changé.

## Correspondance des tickets

| Source | Traitement |
|---|---|
| 280 stories du tracker | Une correspondance par clé `v6_key`. 219 terminées, 55 au backlog, 2 en revue, 4 annulées (`dropped`). |
| 24.1 à 24.7, dont 24.5a, et 25.14 | Neuf entrées sans statut dans le tracker. Brouillons avec question ouverte, exclus des prochains travaux. |
| Spécification de sécurité des compositions | 27.1 à 27.3 conservent les clés cn-1 à cn-3. La fiche de cn-1 est terminée, cn-2 est remplacée et cn-3 reste à arbitrer. |
| Spécification des worktrees externes | 28.6 à 28.8 conservent les clés de cette spécification, distinctes du tracker de l’epic 21. Reprise suspendue pour éviter la confusion avec le contrôleur GitHub et le pilote Nx. |

Les 295 tickets sont interrogeables avec `tickets.py status`. Les 240 plans
contiennent 127 références de départ vérifiées dans Git. Les références absentes,
ambiguës ou non vérifiables n’ont pas été inventées. Les stories 5.4, 11.7, 22.3,
25.15 et 25.20 restent terminées d’après le tracker, sans fiche individuelle identifiée.
Les tickets 21.4 et 21.5 restent en revue et attendent une action de l’opérateur.
Le 21.6 reste au backlog avec une question ouverte, car la fiche indique `done`.
Les sujets remplacés de l’epic 14 sont exclus des propositions. Les récits distincts
qui réutilisent un numéro restent consultables dans les archives.

## Vérifications

- Correspondance des 280 clés et des statuts, identité du tracker archivé,
  résolution des liens des plans, `tickets.py status`, `trace`, `next` et
  lectures par référence. La vérification `trace` est valide pour les liens
  déclarés. La couverture complète de chaque exigence historique reste à préciser
  lors de la reprise du périmètre concerné.
- Installation réelle dans un clone neuf et création du worktree 26.1 avec le
  plan, le commit de départ et les ports. Les tests de cycle Git, de statut,
  de préparation du runtime, de preuve E2E, de handoff et de livraison passent
  sur leurs fixtures. Une erreur de clôture conserve le statut précédent.
- 61 tests A0, sélection de release et reprise A1 réussis après installation des
  dépendances. Aucun changement de code applicatif, ni publication de release.
- La première story réelle devra confirmer le parcours complet avec Patrice,
  notamment la recette vidéo et la relecture du rapport avant clôture.
  Les modules complémentaires v6 et Loop restent archivés. Leurs usages
  spécifiques nécessitent une validation de compatibilité avant reprise.

## Retour arrière

Le commit `f7ef8677` permet de retrouver la version v6 dans un clone indépendant.
Conserver la sauvegarde et les nouveaux travaux. Pour revenir en arrière,
réconcilier d’abord les tickets créés ou modifiés depuis la migration.
