# Plan / delivery tracking (HatCast)

**Location:** Repository root. This is the single place for "when" and "in which order"; kept at root so it is easy to open with AGENTS, SPEC, and ARCH.

Slices are incremental deliverables to stabilise and evolve the repo. SPEC.md describes *what*; this plan describes *when* and *how* to get there.

---

## Current status summary

### Migration HatCast vers BMad 7.3

**Bascule locale du 26 décembre 2026.** La référence v6 est `f7ef8677`. Le [bilan de conversion](_bmad-output/migration-v6-v7/migration-v6-v7.md) détaille les reprises et les points en attente. Le [tableau BMad 7](_bmad-output/initiative-hatcast/tickets/tickets.toml) est la source active pour les stories. Le [suivi v6](_bmad-output/initiative-hatcast/archive-v6/sprint-status.yaml) est archivé.

**Organisation.** Un seul dépôt HatCast, une initiative pour le produit et un worktree par story. Les identifiants métier et les noms de branches sont conservés. [Guide officiel](https://docs.bmad-method.org/start/upgrade-from-v6/) · [BMad 7.3](https://github.com/bmad-code-org/BMAD-METHOD/releases/tag/v7.3.0)

#### 1. Établir la référence et préparer le retour arrière

- Partir de la branche locale `v2` propre. Relever son commit, celui d’`origin/v2`, les branches de stories actives et les releases en cours. Préserver les commits locaux. Le point de départ local `f7ef8677` avait cinq commits d’avance sur le distant.
- Créer un clone indépendant sans destination de push, avec son propre historique Git et ses propres dépendances. Sauvegarder `_bmad/`, `_bmad-output/`, les personnalisations et les réglages locaux utiles hors du dépôt. Vérifier la copie et tester la restauration. Garder les secrets et les preuves privées hors des commits.
- Relever les durées disponibles sur les dernières stories, de la demande au premier résultat vérifiable, puis à la clôture. Séparer le temps d’exécution, les corrections et l’attente de validation. Marquer les mesures manquantes comme inconnues.

#### 2. Répéter la conversion de l’historique

À la référence ci-dessus, `_bmad-output/` contient 859 fichiers suivis. Le [tracker v6](_bmad-output/initiative-hatcast/archive-v6/sprint-status.yaml) compte 280 lignes de stories, hors epics et rétrospectives.

| État v6 | Nombre | Traitement proposé |
|---|---:|---|
| `done` | 219 | Conserver la clôture et les preuves. Examiner chaque déclassement signalé par la migration. |
| `backlog` | 55 | Garder l’intention, les critères et les dépendances. Détailler l’implémentation au démarrage. |
| `review` | 2 | Le tracker indique `review` pour 21.4 et 21.5. Leurs fiches indiquent `awaiting-operator`. Conserver cette attente et vérifier les preuves avant de choisir le statut v7. |
| `cancelled` | 4 | Conserver le motif et l’historique. Vérifier que le tableau ne les propose jamais comme prochain travail. |

- Inventorier les quatre fichiers `epics.md`, les deux `stories.yaml`, les spécifications, les stories et les actions de rétrospective. Le contrôleur v6 lisait les epics principaux et ceux des associations. Inclure aussi Anniversaires et Avent. Rapprocher les entrées par numéro et contexte avant de fusionner les doublons. Vérifier les suffixes 23.3a et 23.6a, les accents et les anciens titres.
- Installer la version épinglée dans le clone. Exécuter `/bmad setup`, puis examiner le plan de `/bmad migrate method` avant son application. Utiliser la procédure officielle et ses sauvegardes. Contrôler le résultat avec `tickets.py status` et les vérifications de migration. Réexaminer les migrations encore applicables.
- Produire une correspondance entre ancienne clé, nouveau ticket, dossier de preuves et commit de départ lorsqu’il est connu. Conserver les anciens fichiers dans l’archive prévue par BMad. Pour les sources sans correspondance certaine, documenter le cas et demander un arbitrage uniquement si la décision change le statut ou le périmètre.
- Vérifier les liens et les lecteurs de fichiers, notamment `PLAN.md`, les contrats UX, les scripts de recette, les tests et les manifests de release. Préserver les chemins des preuves opérationnelles ou adapter leurs lecteurs dans le même changement. Contrôler en particulier [A0](_bmad-output/implementation-artifacts/release-a0-manifest/README.md) et le [contrat Avent](_bmad-output/planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md).

**Critère de passage.** Chaque ligne du tracker a une destination justifiée. Les écarts de statut, les liens rompus et les lecteurs incompatibles sont résolus. Vérifier notamment 3.31 terminée, 23.2 avec ses amendements, 21.4 et 21.5 en attente de décision et une story annulée.

#### 3. Adapter le parcours de travail

| Moment | Adaptation HatCast | Vérification |
|---|---|---|
| Choisir la suite | Sofia (`bmad-agent-po`) lit les tickets, les dépendances et les décisions de `PLAN.md`. Elle propose le prochain travail prêt et explique les blocages. | Une story dépendante reste bloquée. Une story annulée reste hors sélection. |
| Ouvrir une story | Adapter [story-branch.sh](scripts/v2/story-branch.sh) et le [bootstrap](scripts/v2/story-worktree-bootstrap.sh). Partir de la référence d’intégration vérifiée, créer ou rouvrir `feat/<clé>`, conserver le commit de départ et restituer le chemin du worktree au chat. | Réouverture sans doublon. Deux stories en parallèle gardent leurs propres ports, preuves et branches. |
| Préparer et coder | Porter les règles de création et de développement dans les personnalisations de Sofia et Amelia. Pour un besoin clair, partir directement de la spec approuvée. Pour un changement métier ou visuel à arbitrer, présenter d’abord la proposition et les critères. | Les règles de branche, les critères Material 3 et les contrats Avent s’appliquent aussi aux demandes directes. |
| Vérifier et revoir | Configurer `bmad-agent-dev` avec `workflow.commit = "none"`, revue légère pour un changement isolé et revue approfondie pour les changements transversaux. Conserver les tests de la story et la revue indépendante quand elle est requise. | Le rapport `*-result.md` lie chaque critère à une commande, une observation, une vidéo ou une vérification encore à faire. |
| Faire la recette | Réutiliser les contrôleurs [E2E](scripts/v2/story-e2e-evidence.sh), [recette](scripts/v2/story-human-smoke-handoff.sh) et [livraison](scripts/v2/story-delivery-gates.sh). Adapter la résolution des tickets et de leur commit de départ. Conserver le parcours vidéo et le panneau macOS de `recette-video` quand Patrice montre lui-même un problème. | La preuve correspond à la bonne branche et au bon code. Une correction rend les preuves concernées à revoir. |
| Clôturer | Remplacer l’écriture du tracker v6 par le contrôleur de tickets v7. Conserver le passage par `built` avant validation. Appeler [story-checks.py](scripts/v2/story-checks.py) avant `done` et vérifier que le code et le ticket sont toujours ceux contrôlés. | Une erreur laisse le statut précédent. Un succès permet la clôture locale selon `AGENTS.md`. |
| Livrer | Adapter la [skill de livraison](skills/hatcast-story-lifecycle/SKILL.md) et la [skill de release](.agents/skills/hatcast-v2-release/SKILL.md). Relier les commits livrés aux rapports de stories pour proposer les notes FR/EN et la recette. | La sélection des tests utilise toujours le diff production → candidat. Les approbations restent liées au commit exact. |

**Points techniques à traiter ensemble**

- Épingler les versions dans [bmad-runtime.env](scripts/v2/bmad-runtime.env). Vérifier Codex et Cursor sur deux installations neuves. Inventorier les usages de Builder, Creative Intelligence, Test Architecture et BMad Loop. Tester les équivalents compatibles avant de retirer une commande utilisée. Garder Loop hors de la livraison automatique.
- Mettre à jour les règles de [worktree](_bmad/custom/story-branch-workflow.md), le modèle de story, les instructions de clôture et les tests des scripts. Proposer une adaptation de la skill globale `bmad-close-story` limitée à la détection du contrôleur HatCast. Préserver les autres projets.
- Gérer les modifications concurrentes de `tickets.toml` par identifiant de story. Tester deux clôtures sur le même epic, dans les deux ordres. Un conflit sur le même ticket impose une réconciliation explicite.
- Conserver les trois contrôles conditionnels de clôture. Compiler Angular en production, exécuter les suites PostgreSQL Avent sur une base temporaire et comparer l’inventaire Playwright à A0 selon les fichiers modifiés. Vérifier qu’un ajout est signalé, qu’une disparition bloque et que la référence approuvée exige une décision explicite.
- Séparer la clôture locale de l’intégration avec publication. Une demande de clôture autorise la fusion locale et le nettoyage du seul worktree concerné après vérification. La voie GitHub conserve la décision de Patrice sur la PR et son commit, les choix `batch` ou `release-now` et l’autorisation explicite d’intégration. La mise en production garde son accord propre.

#### 4. Recette de migration dans le clone

1. Rejouer une story UI et une story technique depuis une référence connue. Tester la reprise dans un second chat, la vidéo mobile et ordinateur, une correction après recette, puis la clôture locale. Vérifier que le rapport distingue les scénarios réels des simulations.
2. Injecter dans des fixtures les trois défauts observés en 2.12.2. Vérifier le blocage sur migration PostgreSQL manquante, dépassement du budget CSS et remplacement d’un test approuvé. Vérifier aussi qu’un marqueur Kotlin temporaire ne bloque pas la publication et qu’un fichier source imprévu la bloque.
3. Simuler une PR avec décision devenue obsolète, une branche divergente et un test en échec. Vérifier les refus, la reprise et la conservation des données. Tester le nettoyage seulement après intégration vérifiée.
4. Rejouer la préparation de la 2.13.1 depuis les références historiques. Comparer les notes et les tests à la release réelle. Vérifier aussi un candidat ciblé, le parcours complet, la reprise A0 sur le même candidat et les contrôles de promotion. Utiliser des fixtures pour les actions externes.
5. Présenter le bilan, les écarts et le plan de bascule sur le dernier commit de `v2`. La demande de migration de Patrice autorise la bascule locale.

#### 5. Basculer et mesurer

- Choisir une fenêtre entre deux stories, hors release en cours. Terminer les unités v6 actives ou convenir de leur reprise. Rafraîchir les sauvegardes, répéter sur le dernier `v2` et vérifier le résultat local avant publication.
- Intégrer la migration comme changement d’outillage identifiable. Conserver les étapes Git de migration et le point de retour v6. Vérifier un nouveau worktree, la reprise d’une story et la préparation d’une release. En cas d’échec, arrêter la bascule et restaurer l’état sauvegardé dans une copie, en préservant les travaux intervenus depuis.
- Sur les trois premières stories réelles, mesurer le temps jusqu’à la première recette, le nombre de demandes de vérification complémentaires, les défauts détectés avant recette et le temps de préparation des notes et tests. Comparer à des stories v6 de taille proche. Séparer le coût initial de migration du coût récurrent. Le pilote 23.2 a rejoué un changement connu et ne fournit pas une mesure de gain.

#### Au quotidien pour Patrice

| Demande habituelle | Formulation utile après migration |
|---|---|
| Choisir la prochaine story | « Quelle story est prête ? Explique les dépendances et recommande-moi la suite. » |
| Lancer le travail | « Implémente cette spec dans un nouveau chat et un worktree dédié. Montre-moi ce qui reste à valider. » |
| Modifier une décision | « Change ce point et vérifie les conséquences sur les stories suivantes. » |
| Vérifier le résultat | « Filme la recette mobile et ordinateur. Montre-moi les critères qui restent sans preuve. » |
| Reprendre plus tard | « Reprends cette story depuis son rapport. Vérifie le code courant et rejoue les contrôles concernés. » |
| Clôturer | « Clôture cette story. » Le contrôleur vérifie les preuves et les contrôles applicables avant intégration locale. |
| Préparer une release | « Prépare le patch. Utilise les rapports des stories pour les notes et la recette, puis vérifie le périmètre des tests. » |

Les demandes en français restent le point d’entrée. Le changement utile est de demander les preuves manquantes et de reprendre depuis le rapport. Les décisions de recette, de publication et de production restent explicites.

Les corrections distinctes 3.30 (brouillons dans les statistiques, BUG-290) et 3.31 (archivage des messages brouillons, BUG-291) sont prévues dans des worktrees dédiés.

### Epic 3 — Statistiques de saison

[Story 3.29](_bmad-output/implementation-artifacts/3-29-consulter-les-statistiques-de-saison-sur-mobile.md) terminée. Refonte mobile et accès direct à l’export, sur la base de 3.6.

### Epic 23 — Essai visuel du 26 décembre 2026

[Amendement de la story 23.2](_bmad-output/implementation-artifacts/23-2-reconnaitre-son-groupe-dans-la-navigation.md#essai-du-26-décembre-2026) — Logo seul dans la navigation membre. Amendement clôturé après validation par Patrice des deux vidéos de recette mobile et ordinateur.

[Correctif du 26 décembre](_bmad-output/implementation-artifacts/23-2-reconnaitre-son-groupe-dans-la-navigation.md#correctif-du-26-décembre-2026--visibilité-et-durabilité-du-logo) — Logo agrandi, présent dans le menu et stockage durable en base. Vérifications automatisées réussies et recette validée. Voir BUG-293.

[Logos par thème de la story 23.2](_bmad-output/implementation-artifacts/23-2-reconnaitre-son-groupe-dans-la-navigation.md#logos-par-thème) — Correctif clôturé après validation par Patrice de la vidéo du 26 décembre, du téléversement au changement de thème sans rechargement.


### Epic 23 — Révision validée le 22 décembre 2026

[Stories et critères d’acceptation](_bmad-output/planning-artifacts/association-groups/epics.md) · [Spec](_bmad-output/specs/spec-association-groups/SPEC.md) · [Architecture](_bmad-output/planning-artifacts/architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md)

| Ordre | Story | Résultat livrable |
|---|---|---|
| 1 | 23.23 — Administration et module Spectacles | Profils, vocabulaire contextuel, formats, rôles et types ordinaires génériques sans nature à configurer. |
| 2 | 23.24 — Création simplifiée | Deux parcours depuis le +, type ordinaire facultatif et participation indépendante des natures historiques ; sélection manuelle de N disponibles sans choix. |
| 3 | 23.25 — Sondages autonomes | Troisième entrée du +, rubrique, Accueil et échéances dans l’agenda. |
| À préparer après 23.25 | 23.27 — Activation du module Sondages | Réglage administrateur par association et cohérence de ses accès ; arbitrages sur la désactivation à préciser. |
| Différée | 23.26 — Constitution des équipes | Après 23.24, indépendamment de 23.25. Tirage et répartition généralisés, confirmation facultative. |

Chaque livraison prioritaire est utilisable seule une fois ses prérequis intégrés. Maintenir la restriction du tirage aux spectacles jusqu’à la prise en charge complète de 23.26. Les contrôles de compatibilité de l’état sélectionné précèdent son activation dans cette même story.

- 23.1 et 23.9 sont remplacées par 23.23. Les périmètres 23.8a et 23.8 sont intégrés à 23.26. Le tracker marque ces quatre anciennes entrées `cancelled` pour éviter un double lancement.
- 23.4 (préférences de rôles par troupe) et 23.7 (bénévolat facultatif) restent différées dans le module Spectacles. Comme 23.26, elles gardent le statut `backlog` et ne bloquent aucune des trois priorités.
- 23.18 reste une opération indépendante. Le suivi des anniversaires relève de l’Epic 26.

### Parcours de référence de l’Epic 23

- **Epic 23 — agenda associatif :** 23.10 → 23.6a → 23.11 → 23.12, puis 23.13 → 23.14 → 23.15 → 23.17 (proposition de répartition des ateliers). La préparation 23.3a, 23.3 et les valeurs pertinentes de 23.5 sont requises pour 23.13 ; le parcours manuel de 23.6 est requis pour 23.14 et dépend de 23.6a. Les catalogues peuvent être préparés en parallèle de l’agenda. Le tracker ajoute les entrées en fin de liste et son ordre physique ne représente pas les dépendances. Voir [l’epic 23](_bmad-output/planning-artifacts/association-groups/epics.md).

- **Epic 23 — [23.18, reprise de l’agenda de La Malice](_bmad-output/planning-artifacts/association-groups/epics.md#story-2318--reprendre-lagenda-de-la-malice-en-préproduction)** — Backlog. Après clôture et intégration de 23.14 et 23.15, la reprise peut avancer indépendamment de 23.17. Sur lancement explicite, sauvegarder et isoler la préproduction, y synchroniser les données de production V2, migrer la copie, simuler puis tester la reprise en préproduction. La décision de bascule en production suivra la recette.

- **Epic 23 — [23.19, créer et modifier un événement en pleine page](_bmad-output/planning-artifacts/association-groups/epics.md#story-2319--créer-et-modifier-un-événement-en-pleine-page)** — Done, [story détaillée](_bmad-output/implementation-artifacts/23-19-creer-et-modifier-un-evenement-en-pleine-page.md). Formulaire pleine page implémenté et recette Mac validée par Patrice ; revalidation après les changements de `v2` et clôture locale autorisée le 22 décembre 2026. Contrôle téléphone physique restant.

- **Epic 23 — [23.20, calendrier mensuel de Mon agenda](_bmad-output/planning-artifacts/association-groups/epics.md#story-2320--naviguer-dans-mon-agenda-avec-un-calendrier-mensuel)** — Done, recette validée par Patrice. Calendrier repliable et lecture par plage de dates associés à la timeline existante, séparateurs mensuels conservés. La reprise de La Malice (23.18) et la synchronisation avec les agendas externes sont indépendantes.

- **Epic 23 — [23.22, créer un événement depuis Mon agenda](_bmad-output/planning-artifacts/association-groups/epics.md#story-2322--créer-un-événement-depuis-mon-agenda)** — Done. Raccourci validé par Patrice, droits et destinations vérifiés, formulaire pleine page de 23.19 réutilisé avec retour vers Mon agenda. Vérifications Angular et E2E réussies ; clôture locale autorisée. Réf. BUG-254.

- **Normative docs (v0.1):** AGENTS.md, SPEC.md, DOMAIN.md, ARCH.md, PLAN.md, DEVELOPMENT.md, and `docs/adr/` are in place. Align code and behaviour with them over time.
- **Monorepo:** Vue 3 SPA (V1) lives under **`legacy/`**; **`apps/web/`** and **`services/api/`** are reserved for the V2 stack. See [docs/shared/technical/MONOREPO.md](docs/shared/technical/MONOREPO.md) and [docs/shared/technical/BRANCH_ENVIRONMENTS.md](docs/shared/technical/BRANCH_ENVIRONMENTS.md).
- **Application:** Firebase backend (Functions, Firestore); CI deploys the **legacy** client build to Firebase Hosting (staging/production). Tests: Playwright + custom runners under `legacy/tests/`; some envs require `test:with-server` when dev server cannot be started by Playwright.
- **Known gaps:** Some docs in `docs/` are topic-heavy and not yet cross-referenced with SPEC/DOMAIN. No formal "definition of done" for feature work beyond "tests pass and deploy works."
- **V2 deploy (Cloud Run + Neon):** **Release train V2.0.x** validé (**E3**, prod **v2.4.1** sur **`https://hatcast.app`**). **Epic 19** Wave D livré (**19.15→19.21** done ; **19.11–19.14** parked). **M4** bascule audience — **préparation immédiate** (décision PO **2026-07-11** : plus de spectacles été ; membres inactifs jusqu’à fin été ; fenêtre technique ouverte). Correctifs patch **v2.4.2** sur branche `v2` (non publiés). Pipeline : [DEPLOYMENT_WORKFLOW.md](docs/v2/technical/DEPLOYMENT_WORKFLOW.md) + **OPS-11**.

## Anniversaires

**[Epic 26 — Les anniversaires de la troupe](_bmad-output/planning-artifacts/birthdays/epics.md)** · Backlog. L’idée initialement appelée 23.21 devient un epic autonome. Aucun import via 23.18. Ordre interne proposé, sans changement de priorité des autres epics.

| Étape | Dépendances et ordre | Sortie vérifiable |
|---|---|---|
| Choix et attention | Démarrer par 26.1. Puis 26.3 → 26.4. Raccorder 26.2 après 26.1 et 23.20, indépendamment du parcours depuis l’accueil. | Deux groupes fictifs, choix distincts, loge privée et grille inchangée. |
| Première locale | Après 26.1 et 26.3, enchaîner 26.5 → 26.6 → 26.7. Puis 26.8 et 26.9 en parallèle, enfin 26.10. | Répéter le Malice Matin avec 0, 1, 3 et beaucoup d’idées. Vérifier les droits, la première à 20 h, le retrait et les deux téléchargements sans IA payante. |
| IA maîtrisée | Après la première locale, 26.11 puis 26.12 et 26.13. | Comparer secours et mise en scène sur les mêmes idées. Simuler échec, retrait en cours de montage et deux fêtes concurrentes. Aucune dépense sans plafonds explicites. |
| Répertoire | Après validation de la chaîne locale et des limites IA, 26.14 → 26.15. | Six catégories jouables, chacune éprouvée sans fournisseur. |

Avant tout pilote réel, valider rétention, retrait, audience historique et 29 février. Avant traitement externe, valider les conditions du fournisseur, le coût maximal et la capacité du rendu isolé. Le suivi reste au statut backlog. Préparer les fiches de développement dans leurs worktrees au démarrage des stories.

## Current roadmap (2026-10-16)

This index separates current candidate work from the historical slice record
below. It does not replace the canonical epic definitions or their generated
tracker.

- **Delivery workflow:** complete the review of human-smoke and delivery gates
  (21.4–21.5), then decide whether the GitHub review controller (21.6) is the
  next workflow investment.
- **User-visible fixes:** resolve the tracked cancellation, mobile chart, and
  test-fixture defects in `ISSUES.md` before starting unrelated feature work.
- **Planned product work:** public season/event pages; composition draw warning;
  guest invitations; audit follow-up; analytics; multi-league; member-stat
  parity; the remaining troupe-hub export; draw factors/formulas; and prestige.
- **Completed recently:** Epic 22, flexible composition slots.
- **Historical/superseded:** Epic 14 and old completed slices remain below for
  traceability and must not be mistaken for active commitments.

---

## Slices (incremental deliverables)

### Proposition — accélération des releases V2 (2026-10-23)

**Décision du 29 décembre 2026.** Le mandat explicite de production couvre une version et le périmètre de `v2` au lancement. Les décisions antérieures sur les accords intermédiaires sont historiques. Objectif de 15 minutes de la demande à la production vérifiée, sans intervention supplémentaire, pour une release sans incident. Mesurer aussi le délai de reprise après défaut. Le parcours et les limites sont décrits dans [la procédure de release](docs/v2/technical/DEPLOYMENT_WORKFLOW.md#mandat-unique-de-production).

1. Préparer sur `v2` les tests concernés depuis la production, identifier les attentes à revoir et les échecs au fil des intégrations. Conserver le parcours complet en cas de couverture indéterminée.
2. Sous mandat, appliquer A2 et A3, vérifier indépendamment les scénarios relancés et réutiliser la campagne Avent du candidat complet lorsque les quatre jobs sont prouvés. Garder les contrôles de version et de révision.
3. Mesurer le chemin critique sur des releases ciblées et complètes. Pour la 2.16.0 RC3, la référence est de 11 min 25 s de tests locaux, 3 min 30 s de construction staging et 10 min pour la dernière branche Avent en production. Mesurer les chevauchements réels. Suivre la détection et la remise en service après incident avant de réduire davantage les tests bloquants.

**Décision du 25 décembre 2026.** Après la 2.12.2, Patrice autorise [l’évaluation du périmètre de chaque release](docs/v2/technical/DEPLOYMENT_WORKFLOW.md#périmètre-des-tests). Pour chaque candidat, obtenir son accord sur les tests avant préproduction, puis son accord de production après recette. Relever les horaires de disponibilité et de fin de la suite complète, les alertes et les interventions. A0 avertit en cas d’incertitude. La sélection suit les dépendances et les parcours couverts. Le parcours complet reste le repli en cas de dépendance inconnue ou d’effet global. A2 et A3 restent à décider.

#### Proposition du 25 décembre 2026 — Réduire les répétitions de tests et évaluer Nx

Deux étapes indépendantes des décisions A2 et A3. Conserver les validations de release et les accords prévus ci-dessus. Mesurer séparément le temps d'attente et les minutes cumulées des jobs.

1. **GitHub Actions — éviter les lancements redondants.** Relever sur les deux dernières releases les déclencheurs, durées et résultats par commit, branche ou tag. Examiner l'échec sur `2309d46` avant de conclure à une répétition inutile. Vérifier les appels du déploiement et des contrôles en arrière-plan. Cibler les déclenchements autonomes Avent et bout en bout, notamment pour les notes de release seules (`f24740d`). Vérifier sur des changements de notes, de code web, d'API et de configuration que chaque contrôle requis se lance. En cas de doute, lancer la suite complète. **Bilan** après deux releases comparables, avec les minutes évitées et les contrôles effectivement exécutés.
2. **Nx local — pilote arrêté le 25 décembre 2026.** Patrice a confirmé l’arrêt après les 18 mesures de la [story 21.7](_bmad-output/implementation-artifacts/21-7-pilote-nx-local.md). Il aurait fallu au moins 393 lectures Angular par semaine pour atteindre 60 minutes nettes. Node ajoutait du délai. Les ajouts Nx ont été retirés. Le gain hebdomadaire reste indéterminé en l’absence d’une semaine d’observation.

Envisager un cache distant seulement si le bilan montre encore des répétitions coûteuses sur GitHub Actions. Vérifier alors le tarif du cache seul et la protection des écritures avant tout essai. Garder les builds de release et les tests de bout en bout hors du pilote Nx.

**Cadrage historique du 23 octobre, remplacé par la décision ci-dessus pour la sélection des tests.** Révision du contrat A
autorisée par Patrice le 2026-10-23 après vérification de parité local/CI :
CI complète de référence, E2E locaux à la demande. Constat détaillé :
[_bmad-output/specs/spec-release-delivery/local-ci-parity.md](_bmad-output/specs/spec-release-delivery/local-ci-parity.md). Demande : séparer la
suppression des répétitions à couverture équivalente de la sélection des gates
par blast radius. Référence factuelle et schémas avant/après :
[audit du 23 octobre](docs/v2/technical/RELEASE_CHAIN_AUDIT_2026-10-23.md).
Limitations suivies : LIMIT-011, LIMIT-012 ; fiabilité E2E : BUG-038.
Les procédures actuelles restent applicables. Ce plan n'autorise aucun push,
tag, changement de gate effective ou déploiement.

**Sens de « couverture équivalente » pour le volet A :** conserver sur le
candidat final les scénarios/assertions via une CI T1 complète de référence,
le staging T2, C1–C5 + delta humain et le contrôle prod. Le local est à la
demande. La diversité poste/runner et les observations répétées ne sont plus
obligatoires ; ce risque est explicitement accepté dans ce contrat de cible.
Les différences de retries/workers restent visibles et leur disposition relève
de Q-3. B reste compatible : il peut sélectionner moins de scénarios bloquants
sur ce même socle, après adoption distincte de ses règles et risques.

#### Ordre et dépendances

**Cible clarifiée par Patrice (2026-10-23) :** clôture de story selon le
contrat existant → intégration dans `v2` → évaluation du blast radius de tout
le delta non livré → proposition de release avec un parcours ou d’attente.
Un accord pour lancer la release déclenche le mécanisme optimisé A avec les
vérifications du parcours B retenu, sous les gates/autorités de release. Un
refus ne lance aucun travail de release ; les E2E locaux restent recommandés
et disponibles à la demande. Les tests/readiness propres à la story et les
workflows déjà déclenchés par son intégration gardent leur contrat distinct.

Cette cible remplace le cadrage « A systématique puis B éventuellement ».
Elle n’active aucun parcours réduit : deux parcours (ciblé/complet) et critères sémantiques sont validés ; les
sélections exactes, preuves et dispositions restent à décider dans l’architecture. A peut être construit
indépendamment ; l’ordre détaillé d’implémentation de la cible reste à arrêter
après ces décisions. Aucune implémentation n’est autorisée dans ce cadrage.

`A0 → A1 → A2 → bilan sur 2–3 releases autorisées`

`A3` peut suivre A1 indépendamment d'A2 ; son gain doit être mesuré séparément.
Chaque étape est livrable et réversible indépendamment. Mettre à jour scripts,
workflows, runbook, skill et contrat de smoke concernés dans le même changement,
sans laisser l'ancienne procédure contredire le nouveau mécanisme.

#### Volet A — mêmes preuves sur le candidat final, moins de répétitions

| Étape | Livraison | Gain attendu | Risque / coût accepté | Critère de validation |
|---|---|---|---|---|
| **A0 — Identifier et mesurer** | Définir le manifeste de release : prod servie, delta, SHA candidat, RC, image staging/prod, suites/projets/environnements requis, résultats avec retries/skips, recette humaine et horodatages. Faire vérifier ces preuves par le préflight de promotion et la révision réellement servie en staging. | Aucun gain direct promis ; rend les suppressions suivantes vérifiables. | Complexité du manifeste et possibles blocages légitimes si preuve manquante. Une ascendance Git seule ne vaut pas résultat de test. | Tests du contrôleur : refus de SHA différent, preuve absente/périmée, couverture insuffisante et staging remplacé ; distinctions pass/failed/blocked/waived ; pas d'acceptation implicite d'un retry/skip. Inspecter aussi les protections externes avant de revendiquer une enforcement complète. |
| **A1 — Un candidat final, un cycle staging** | Préparer merge, version et changelogs avant les validations de release. Conserver T1 CI complet de référence et les deux préflights locaux sur le candidat final jusqu’à A2, build/deploy staging, T2 et C1–C5 + delta humain. RC et preuves désignent ce candidat. Prévoir reprise des pushs partiels, pas d'écrasement de tag. | Évite un cycle staging : ordre de grandeur **13–15 min actives** observées, parfois davantage ; ne pas prendre l'incident Chromium de 8 min comme gain récurrent. | Abandon de la validation de l'état intermédiaire sans version finale. Moins d'observations répétées des défauts intermittents ; couverture du candidat final conservée. Nouveau séquencement Git à sécuriser. | Démontrer un seul cycle staging, mêmes suites/assertions/conditions de skip documentées sur candidat final ; version, notes et métadonnées présentes pendant la recette ; validation finale attachée au RC ; aucun besoin de redéployer pour ajouter sa version. |
| **A2 — Faire référence à la CI complète** | Remplacer les deux préflights E2E locaux obligatoires de release par la vérification de la CI complète du candidat final ; local à la demande. Réutiliser cette preuve à la promotion si elle reste valide. T2 et C1–C5 + delta restent requis. Une preuve CI manquante/invalide exige une nouvelle CI complète. | Jusqu’à deux suites locales obligatoires évitées ; **durée locale non mesurée**. Ne pas confondre durée CI et gain local. | Perte de diversité poste/runner, de retour avant push et d’observations répétées. CI avec deux workers/un retry versus un worker/sans retry en local : disposition explicite requise. | Parité de sélection vérifiée : 110 cas/18 projets, aucun cas local exclusif au 2026-10-23. Refus de preuve CI absente/périmée, candidat ou entrées incompatibles ; suivi des skips/retries ; politique Q-3 à décider. Le local ne remplace pas implicitement la CI manquante. |
| **A3 — Chevaucher build et tests, maîtriser les installations** | Construire l'image staging en parallèle de T1 ; deploy après succès des deux. Ajouter les caches justifiés par les mesures et des clés liées aux entrées ; conserver le même navigateur/version et les mêmes tests. | Jusqu'à **environ 3 min** de chevauchement dans l'échantillon ; caches : gain non chiffré, réduction de variance espérée. | Calcul gaspillé si les tests échouent ; coût et maintenance des caches, risque d'artefact périmé à prévenir. | Deploy impossible avec tests ou build rouges ; comparaison d'identité et de résultats avec/sans cache ; mesure à cache froid et chaud ; aucun déploiement spéculatif. |

**Bilan du volet A sur 2–3 releases autorisées :** vérifier que les preuves
requises restent présentes, que le cycle staging intermédiaire a disparu et
que les suites locales ne sont plus obligatoires. Mesurer candidat prêt → prod
vérifiée et décision → prod, en séparant exécution des gates, attente runner,
préparation locale, travail et attente humains, déploiement et contrôle final.
Relever les relances, skips/retries, incidents et retours arrière ; rapprocher
les durées de l’audit sans inventer une baseline locale/humaine non mesurée.

Patrice juge ensuite si le coût et le délai restants sont acceptables. Si oui,
rester sur A. Si c’est encore trop lourd, décider explicitement de rouvrir
l’étude de B ; aucune activation ni reprise automatique à l’issue du pilote.
Deux ou trois releases ne prouvent pas l’absence de régression. Si les preuves
ne peuvent pas être validées, refuser la promotion jusqu’à vérification
complète du candidat par le chemin supporté ; aucun contournement implicite.

Ne pas annoncer la somme des gains comme une garantie : le chevauchement,
les caches et les attentes interagissent. Le gain A1 est le mieux étayé ; le
gain A2 doit être chronométré. Aucun objectif global « décision → prod » n'est
fixé tant que le temps humain et local n'est pas mesuré.

#### Volet B — cible d’évaluation et de sélection ; règles non activées

**Décision de concurrence staging :** un nouveau candidat autorisé annule les
tests différés de l’ancien au lieu d’attendre leur fin. Arrêter leurs opérations
avant de remplacer staging ; conserver résultats partiels, échecs connus et
statut annulé/incomplet. Aucun verrou jusqu’à fin de régression. Le nouveau
candidat garde sa propre évaluation et ses contrôles obligatoires.

**Étude rétrospective autorisée le 2026-10-23 :** examiner la nature des
changements de maintenance après l’arrivée des utilisateurs en septembre,
avec sensibilité octobre seul. Distinguer changements bornés et lots réellement
livrés ; ne pas comparer les durées historiques de build/test/release, dont la
mécanique évoluait. [Rapport et sources](_bmad-output/planning-artifacts/research/technical-post-opening-v2-release-paths-2026-10-23/research.md).
Cette étude n’autorise aucune implémentation ou activation. La cible est
désormais, après clôture et intégration de la story dans `v2`, de recommander
« livrer maintenant » ou « attendre », puis préciser la vérification requise.
Réutiliser l’intention `batch` / `release-now` d’Epic 21 sans la confondre avec
un accord prod. **Décision Patrice : tout ou rien.** La recommandation porte sur tous les
changements de `v2` non livrés depuis la production réellement servie. Attendre
assume leur accumulation ; à la fin du développement suivant, réévaluer
l’ensemble cumulé, y compris ses interactions. Aucun candidat extrait,
cherry-pick de release ou circuit de hotfix isolé n’est souhaité. Si le delta
évolue, la recommandation et la sélection doivent être réévaluées. Aucun
automatisme de release n’est adopté par cette piste.

Deux parcours et leurs critères sont validés : ciblé si tout le delta cumulé
est démontré borné, complet sinon. Le parcours intermédiaire standard n’est
pas retenu. Les modalités opérationnelles restent à fixer ; aucune sélection
réduite n’est activée. Même une bonne
classification ne promet pas une réduction des tests « sans risque ».

| Étape | Livraison | Gain attendu | Risque / coût accepté | Critère de validation |
|---|---|---|---|---|
| **B1 — Classifier sans alléger** | Établir la grille faible/moyen/élevé sur tout le delta prod→candidat, les dépendances partagées, données, effets externes et réversibilité. Cartographier contrôles et parcours voisins ; mode d'observation qui propose un niveau mais garde toutes les gates. | Aucun gain immédiat ; évite les classifications opportunistes ou fondées sur le nombre de lignes. | Entretien de la cartographie et erreurs de classification encore possibles. Inconnu = renforcé ; l'urgence ne réduit pas le niveau. | Exemples contradictoires testés : CSS local versus tokens globaux, récupération de vue versus auth partagée, petit delta cumulé versus release multi-domaines ; classification justifiée et lisible par l'opérateur. |
| **B2 — Évaluer un fast path sur le delta cumulé** | Tout le delta prod servie → candidat v2 doit être éligible ; aucun correctif extrait ni candidat isolé. Review, régression du bug, tests ciblés des appelants, build, staging, auth/navigation/API et recette persistée du delta livré. Accord prod distinct, contrôles après deploy et repli préparé. | Objectif exploratoire **10–15 min candidat prêt → prod vérifiée**, hors correction et attentes humaines non bornées ; à mesurer, pas un engagement. Évite les suites complètes et le C1–C5 intégral sur le chemin bloquant. | Régression hors périmètre potentiellement livrée puis détectée plus tard ; moins de diversité de vérification qu'en A. Couverture bloquante/différée/omise explicite ; des tests peuvent suivre la MEP sur staging à la bonne révision. Échec = diagnostic puis décision Patrice, sans rollback automatique. Interactions du delta cumulé susceptibles d’élargir le risque. | Éligibilité faible explicite ; pas de migration, auth/permissions, contrat partagé, dépendance, infra, effet externe ou PWA/cache global. Fixtures sûres, assertions persistées ; exercice de repli ; échec ciblé bloque prod. Aucune extraction si une partie du delta est inéligible ; attendre ou choisir la vérification complète. |
| **B3 — Valider les deux parcours en usage** | Ciblé : sélection et recette justifiées sur tout le delta cumulé. Complet : régression complète, API si requise, E1 complet, C1–C5 + delta et risques spécifiques. | Gain à mesurer sur la mécanique alors en place ; aucune comparaison des durées historiques. | Erreur de périmètre ou dépendance inconnue ; complet si doute. Pas de troisième parcours standard sans besoin futur démontré. | Vérifier la reproductibilité des classifications, la validité des preuves, les omissions déclarées et les contrôles de livraison en lecture seule. |

**Activation des parcours :** chaque passage d'une couverture complète vers
une sélection exige l'adoption explicite de son contrat et de ses exclusions.
Un échec connu ne devient pas un contrôle omis parce qu'on choisit fast.
Toute modification du candidat invalide les preuves concernées. Notes de
release, secrets/configuration, contrôles de version/révision et accord prod
restent requis ; aucune recette mutante sur données de production.

**Hors de cette proposition initiale :** promotion d'un digest unique (contrat
de configuration/PWA à repenser), substitution de T2/humain par T1,
sharding aveugle et suppression par simple filtre de chemins des
workflows déclenchés par la sync dev. Ces options ont des arbitrages propres ;
leurs gains ne sont pas inclus dans les chiffres ci-dessus. Réduire les runs
dev parallèles économiserait surtout du calcul, pas nécessairement du temps
avant prod.

---

### Slice 0: Normative docs baseline (current)

- [x] AGENTS.md created
- [x] SPEC.md created
- [x] DOMAIN.md created
- [x] ARCH.md created
- [x] docs/adr/ index + 6 ADRs created
- [x] PLAN.md created
- [x] DEVELOPMENT.md created
- [x] Step 2 consistency report done: see `docs/meta/STEP2-CONSISTENCY.md` (contradictions, OPEN QUESTIONS, recommended next slice). Quick doc fixes are deferred to Slice 1.

**DoD:** All normative files exist; ADR index lists 6 ADRs; no production code changed.

---

### Slice 1: Align README and one-time doc fixes

- [x] Update README: remove or correct Netlify/Vercel sentence; set deployment authority to Firebase + CI.
- [x] Update README structure section: replace Grille.vue with GridBoard.vue and current views/ structure (see `src/main.js`, `src/views/`, `src/components/GridBoard.vue`).
- [x] Add a short "Docs for agents and maintainers" paragraph in README linking to AGENTS.md, SPEC.md, ARCH.md, PLAN.md, DEVELOPMENT.md.
- [x] Fix audit doc link (README → docs/v1/technical/AUDIT.md). Add normative-docs pointer in docs/README.md.

**DoD:** README matches current entrypoints and deployment; links to normative docs work. No behaviour change.

---

### Slice 2: Consistency and open questions

- [x] Run Step 2 checks: list contradictions between new docs and code; list OPEN QUESTIONS that could not be inferred from code. (Done in `docs/meta/STEP2-CONSISTENCY.md`; updated post-Slice 1.)
- [x] For each contradiction: either update the doc or open a tracked issue/task; do not silently change behaviour. (Contradictions 1–2 resolved in Slice 1; 3 resolved by extending `.env.example` and README→DEVELOPMENT link.)
- [x] Add a "Known open questions" section to PLAN (below) for visibility.

**DoD:** Contradictions documented and resolved or tracked; OPEN QUESTIONS visible in a normative doc.

---

### Slice 3: Test and CI baseline (minimal, no refactor)

- [x] Ensure default `npm test` runs a minimal smoke set: `tests/basic.spec.js` (home page load, navigation, route `/seasons`). Document in DEVELOPMENT.md how to run tests with existing server (`test:with-server`) and that deploy workflows do not run Playwright.
- [x] No disabling or removing of existing tests; no behaviour change to "fix" CI.
- [x] Add one spec-compliance check: route `/seasons` returns 200 and body visible (`tests/basic.spec.js`).

**DoD:** DEVELOPMENT.md describes test commands, minimal smoke, and CI note; one critical-route test added; no new flakiness introduced.

---

### Slice 4: Doc–code cross-links (lightweight)

- [x] In SPEC and DOMAIN, add short "Code references" lines for critical flows (selection, cast, availability, auth, admin) pointing to key files.
- [x] In ARCH, make component table "Location / entry" cells use markdown links to files/dirs.
- [x] docs/README.md already has full normative docs pointer (AGENTS, SPEC, DOMAIN, ARCH, PLAN, DEVELOPMENT) from Slice 1.

**DoD:** Readers can jump from normative docs to code for main flows and components; docs/README does not contradict root normative set.

---

### Slice 5: Event-details Availability tab – row click to open availability popup

- [x] In `EventRoleGroupingView.vue`, remove the `AvailabilityCell` from both layouts (all players and by role).
- [x] Make the whole player row/card open the availability modal (reuse existing `openAvailabilityModal`); build the same payload as the cell would emit for `show-availability-modal`.
- [x] In the by-role layout, ensure the two percentage elements use `@click.stop` so they open the chance-detail popup(s) only and do not trigger the row’s availability open.
- [x] Respect disabled state when event is archived; protected players keep existing permission checks when the modal is opened.

**DoD:** SPEC behaviour satisfied (Availability tab has no availability cell; row click opens availability popup; percentage clicks open chance popup only); existing tests pass.

---

### Slice 6: Event-details Info tab – three tabs, default Info

- [x] In [src/components/GridBoard.vue](src/components/GridBoard.vue), turn the collapsible "details" block (content currently controlled by `showEventDetailsSection`) into the content of a **first tab** (e.g. "Info" or "Détails"). Remove the "Plus de détails" / "Masquer les détails" toggle; details are always available in the Info tab.
- [x] Reorder/add tabs in the event-details modal: (1) **Info** (first), (2) **Disponibilités**, (3) **Composition**. (Slice 8 made the Composition tab always visible with an empty state when no draw.)
- [x] When opening the event-details modal **without** a `tab` query parameter, show the **Info** tab by default (replace current logic that defaults to composition or team via `getDefaultTabForEvent()`).
- [x] Support URL query parameter `tab` so that opening event details via URL (e.g. `?event=...&modal=event_details&tab=info|team|compo`) opens the requested tab; align with existing `forceTab` / `tabParam` handling and extend for `info` if needed.
- [x] Update URL when user switches tabs (if the app already syncs tab to URL) so that `tab` reflects the active tab for sharing/bookmarking.
- [x] No change to existing behaviour: availability popup, composition display, permissions, and content of Disponibilités/Composition tabs remain as today.

**DoD:** SPEC "Event-details tabs – Info as first tab" behaviour satisfied; default tab is Info when no `tab` param; `tab` param selects Info, Disponibilités, or Composition; existing tests pass; build succeeds.

---

### Slice 7: Slot click in composition modal – open participation confirmation

- [x] In [SelectionModal.vue](src/components/SelectionModal.vue): Make the **filled slot content** (avatar + name + role) clickable. On click, **emit** an event (e.g. `slot-confirmation-click`) with slot payload: playerName, playerId, roleKey (e.g. `slot.role`), roleLabel, roleEmoji, playerGender (e.g. `getPlayerGenderFromName(slot.player)`), selectionStatus (e.g. `getPlayerSelectionStatus(slot.player)`). Do not trigger this when the user clicks the "×" (clear) button — keep `@click.stop` on the clear button so only the slot area triggers the new behaviour.
- [x] In [GridBoard.vue](src/components/GridBoard.vue): **Listen** for the new event on `SelectionModal` (e.g. `@slot-confirmation-click="handleSelectionModalSlotConfirmationClick"`). In the handler: use `selectionModalEvent` for event id/title/date; call `canModifyConfirmationStatus(slotData.playerName, slotData.playerId, selectionModalEvent.id)`; if false, show the same error message as in `handleCompositionSlotClick`; if true, get `getAvailabilityData(slotData.playerName, selectionModalEvent.id)` for the comment, build the same confirmation payload as in `handleCompositionSlotClick` (playerName, playerId, playerGender, eventId, eventTitle, eventDate, assignedRole, availabilityComment, currentStatus, seasonId), and call `openConfirmationModal(data)`.
- [x] Reuse existing [ConfirmationModal](src/components/ConfirmationModal.vue) and handlers in GridBoard (`handleConfirmationConfirm`, `handleConfirmationDecline`, `handleConfirmationPending`); no change to ConfirmationModal. After the user confirms/declines/pending, cast data updates via existing flow and SelectionModal receives updated `current-selection` via props.

**DoD:** In the composition modal, clicking a filled slot opens the participation confirmation popup when the user is admin or the slot is their own; otherwise an error is shown. Behaviour matches the Composition tab. Build succeeds; existing tests pass or are updated as needed.

---

### Slice 8: Always show Composition tab in event details

- [x] In [GridBoard.vue](src/components/GridBoard.vue), remove the `v-if="hasCompositionForSelectedEvent"` condition from the Composition tab **button** (around line 1013) so the Composition tab is always visible whenever the tabs block is shown (i.e. when `currentUser`). Leave the tabs block itself conditioned on `currentUser` so anonymous users are unchanged.
- [x] Change the Composition tab **content** wrapper so it renders when the Composition tab is active: use `v-if="eventDetailsActiveTab === 'composition'"` (and no longer require `hasCompositionForSelectedEvent` for the outer wrapper).
- [x] Add an explicit **empty state** when there is no composition yet (`!hasCompositionForSelectedEvent`): display a neutral message (e.g. "Aucun tirage pour le moment" or "La composition s'affichera ici une fois le tirage effectué") for both admin and non-admin. No slots, no action buttons in this state; admins continue to use the footer "Composition" button to open the composition modal and run the draw.
- [x] Keep all **existing** content branches when `hasCompositionForSelectedEvent` is true: (1) composition not validated and non-admin: "La composition n'est pas encore validée par l'organisateur"; (2) admin or validated: composition slots grid; (3) existing info banners. No change to permissions or to the Disponibilités tab.

**DoD:** For a logged-in user, the Composition tab is always visible in event details. When there is no draw yet, the tab shows the empty-state message. When a composition exists, behaviour is unchanged (same messages and slots as today). Anonymous users still do not see the tabs block. Build succeeds; existing tests pass or are updated as needed.

---

### Slice 9: Inline composition – move composition into event-details tab, remove popup

- [x] Make the **Composition tab** in the event-details modal host the full composition UI (draw, simulate, validate, unlock, announce, WhatsApp, reset, fill, manual edit, declined section, status, PIN, sub-modals). Reuse or embed the logic and UI currently in [SelectionModal.vue](src/components/SelectionModal.vue) (e.g. as an inline component or by inlining its content into [GridBoard.vue](src/components/GridBoard.vue) Composition tab). Preserve all permission checks and state handling.
- [x] **Always show** the Composition tab in event details (remove the condition that only shows it when `hasCompositionForSelectedEvent`), so users can open the tab and run a first draw or see empty state. Keep visibility of the tabs block itself as today (e.g. when `currentUser`).
- [x] Remove the **composition popup** flow: stop opening SelectionModal as an overlay. Remove or repurpose the "Composition Équipe" / "Composition" buttons in the event-details footer (desktop and mobile) so they no longer open a modal; e.g. remove them or make them switch to the Composition tab.
- [x] Update **entry points**: (1) TimelineView and any other caller of `show-composition-modal` / `openSelectionModal` should open event details with the Composition tab active instead of opening the popup. (2) URL `modal=selection` should be handled by opening event details with the Composition tab (e.g. same as `modal=event_details&tab=compo`). (3) After a draw triggered from outside the modal (e.g. drawProtected), do not reopen SelectionModal; refresh event details / Composition tab if it is open.
- [x] Ensure **slot click** in the Composition tab still opens the confirmation modal (confirm/decline) with the same permissions and data as today. Sub-modals (EventAnnounceModal, DrawAnnounceModal, HowItWorksModal, PIN) remain available from the Composition tab as today.
- [x] Remove or deprecate the **SelectionModal** component as a popup (delete the component only if its content is fully inlined or moved to a dedicated inline component; otherwise keep the component but use it inline inside the tab without overlay).

**DoD:** No composition popup is ever shown; all composition actions are available in the event-details Composition tab with the same permissions and behaviour; Composition tab is always visible in event details; entry points (footer, TimelineView, URL) open event details on Composition tab; existing tests updated or added as needed; build succeeds.

---

### Slice 10: Event details as full screen (canonical URL)

Specification: SPEC.md, section **« Event details as full screen (specification) »**. Detailed requirements and inventory for implementation: plan file `event_details_as_full_screen_a1e84a5e.plan.md` (specification plan, not a step-by-step dev plan). When scheduling this slice, derive the development plan from that document and from SPEC.

- [x] **Route and layout:** When the route is `/season/:slug/event/:eventId`, show event details as a **full screen** (header + content + footer), not as a modal. Do not open the event-details modal when `route.params.eventId` is set; use the same content block in-page. Support query params: `tab`, `showConfirm`, `showAvailability`, `notificationSuccess` (+ email, playerName, eventId), `action=desist&player=...` as specified in SPEC.
- [x] **Header (event mode):** SeasonHeader receives event context (e.g. `isEventScreen`, `eventTitle`, `eventIcon`). Back chevron navigates to `/season/:slug`; left shows event icon; center shows event title; right unchanged (admin + account).
- [x] **Navigation:** Replace all “open event details” actions (grid, timeline, admin, player modal, etc.) with navigation to `/season/:slug/event/:eventId` (with query if needed). Back from event screen goes to `/season/:slug` (no Fermer in content). Redirect `/season/:slug?event=...&modal=event_details` to the canonical event URL.
- [x] **Links sent (client):** Update every event-URL producer to use canonical form: GridBoard (share/copy), MessagePreview (eventDirectLink, confirmUrl), SeasonAdminPage, PlayerModal, emailService (eventUrl, directConfirmUrl), calendarService, MagicLink, notificationActivation, notificationsService. See SPEC and the specification plan for the full list.
- [x] **Links sent (Cloud Functions):** In `functions/index.js`, ensure all event links (reminders, availability reminders, etc.) use `{baseUrl}/season/{slug}/event/{eventId}` (and query when needed). Templates in `functions/emailTemplates.js` receive the new URL from callers.
- [x] **WhatsApp / copy-paste:** MessagePreview and text templates use canonical event URL and confirm URL with `?tab=compo&showConfirm=true` where applicable so shared messages remain functional.
- [x] **Design (full-screen event):** Full-width black content area; no card frame or close button; status badge and event actions (three-dots) in Infos tab only; no footer "Composition Équipe" button (Équipe tab only); SeasonHeader title truncation on mobile; E2E tests updated.

**DoD:** SPEC “Event details as full screen (specification)” satisfied; all acceptance criteria in that section pass; no event link is sent in the old form; build succeeds; existing tests pass or are updated.

---

### Slice 11: Event-details Équipe tab – compact mobile layout

- [x] In [GridBoard.vue](src/components/GridBoard.vue), change the composition slots grid from `grid-cols-1` to `grid-cols-2` at the smallest breakpoint (mobile) so that **two slots per line** are shown on small viewports, matching the Dispos tab pattern in `EventRoleGroupingView.vue`. Keep `sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4` (or adjust for consistency). No change to `CompositionSlot` content or behaviour.

**DoD:** On mobile viewports, the Équipe tab shows two composition slots per row; all existing information and interactions (click, confirm/decline, status) remain; build succeeds; existing tests pass.

---

### Work in progress (checkpoint for release – to resume later)

- **Algorithm replay simulation (WIP):** Headless script `npm run replay` to replay season draws with default, Bruno, Bruno2 algorithms. Loads data from Firestore dev; first event uses real cast; generates JSON with metrics (consecutive plays, participation std dev, unique pairs). See `scripts/replay/`. **Not yet done:** equity score based on participation/availability ratio; integration in UI; analysis tooling for output files.

---

### Slice 12: Composition history stats – selected/available and optional %

- **Spec:** SPEC.md, slice « Composition history statistics – selected vs available (Play, Decorum, Volunteer) ».
- **Summary:** In CastsView stats columns (Play, Decorum, Volunteer), display selected/available (e.g. 2/7) and optionally a rounded percentage below. Enables comparison of how often players were selected vs how often they were available.
- **V1 (main 0.48):** Implemented — `StatRatioDisplay`, CSV export sel/dispo, cherry-picked to `legacy/` on branch `v2`.
- **V2:** Scheduled in story 3.6 — [_bmad-output/implementation-artifacts/3-6-vue-historique-colonnes-roles-mois-export-masquage.md](_bmad-output/implementation-artifacts/3-6-vue-historique-colonnes-roles-mois-export-masquage.md).

---

### Slice 13: Composition history – availability cells with role emojis

- **Spec:** SPEC.md, slice « Composition history – availability cells with role emojis (upcoming events) ».
- **Summary:** In CastsView availability cells for upcoming events, show roles with emojis + percentages instead of full textual labels, for a more visual and compact display.
- No development plan yet; to be scheduled later.

---

### Slice 14: Event-details Équipe tab – message déclinés compact et liste sur demande

- **Spec:** SPEC.md, slice « Event-details Équipe tab – message déclinés compact et liste sur demande ».
- **Summary:** In the Équipe tab, replace the current long message and always-visible "Personnes ayant décliné" block with a **compact clickable badge** below the slots showing the number of people who declined (e.g. "4 personnes ont décliné"). Clicking the badge toggles the "Personnes ayant décliné" section open/closed for a more compact layout.
- **Implemented:** [SelectionModal.vue](src/components/SelectionModal.vue): badge just below slots (centred), section hidden by default, toggle on click; declined list in 2 columns, no top separator; action buttons in two rows (Simuler/Envoyer, Valider/Effacer) with homogeneous width; when no selection, Tirage and Simuler on one centred row. E2E test in [event-details-tabs.spec.js](tests/event-details-tabs.spec.js) (declined badge toggle, skipped when no declined players).

---

## Definition of Done / quality gates (per slice)

- **Doc-only slices:** No production code or config change; only markdown and links. Lint/format markdown if the project has a markdown rule.
- **Slices that touch config or tests:** `npm run build` still succeeds; existing Playwright (or agreed) test suite still passes; no new secrets committed.
- **Any slice:** No removal or rewriting of normative content without updating AGENTS/SPEC/DOMAIN/ARCH/PLAN consistently. Conflicts: report and resolve (see AGENTS.md).

---

## Risks / unknowns

- **Playwright web server start:** In some environments (e.g. sandboxed CI or agents), starting the dev server on a port may fail (EPERM). Mitigation: document and use `test:with-server` with a pre-running server; or run tests in an environment that allows port binding.
- **Firestore indexes:** Adding new queries may require new composite indexes; deploy may fail until `firestore.indexes.json` is updated and deployed. Unknown: whether all prod queries are already covered.
- **Super Admin list:** Location and update process (code vs Firebase/backend config) are not fully documented in repo; changes may require code or console access.
- **GitHub Pages:** Role unclear (secondary deploy or legacy). If deprecated, consider removing or archiving `pages.yml` and deploy script references to avoid confusion.

---

## Known open questions

These could not be inferred from code alone; they are tracked here and in `docs/meta/STEP2-CONSISTENCY.md`. Resolve when making related changes or when product decisions are needed.

- **Super Admin:** Where the list is stored (Firebase project config, Firestore doc, or code) and how it is updated. Code shows a callable or server-side check; the list itself is not in repo.
- **Offline behaviour:** Whether the product intends full offline support for draw/admin or only cache-for-read. Code has offline listeners and cache but no explicit "offline mode" guarantee in comments.
- **GitHub Pages:** Whether `pages.yml` and the `deploy` script (gh-pages) are still supported or legacy. firebase.json defines two hosting targets; pages.yml is workflow_dispatch-only.
- **Invitation lifecycle:** Expiry and single-use semantics for `invitations` and accept flow. Logic is in code but not summarised in one place.
- **Exact availability schema:** Subcollection path and field names for availability are used in `storage.js` and `playerAvailabilityService.js` but not declared in a single schema doc; DOMAIN mentions the ambiguity.

---

## V2 delivery track (BMAD)

### Advent PostHog scheduled refresh

**Status:** Planned. Follow-up to [BUG-145](ISSUES.md#bug-145--advent-posthog-participation-and-scores-are-stale-in-production).

1. Reuse `AdventPosthogPublisher` for a synchronous scheduled invocation on Cloud Run. Add an internal POST endpoint that verifies a Google OIDC token against the configured audience and dedicated Scheduler service account. Reject missing or invalid credentials before reading metrics. Keep publication after eligible game changes and move the midnight refresh to the external schedule so each scheduled refresh has one owner.
2. Plan two Cloud Scheduler jobs in `Europe/Paris`: `0 7-23 * * *` and `1 0 * * *`. Preserve the existing Advent date window. Document job configuration, the service-account binding, and the pause procedure in `docs/v2/technical/AVENT_PRIVATE_ANALYTICS.md` and the deployment runbook. Return an error on scheduled publication failure so it is visible in job logs. Allow a repeated delivery to publish a fresh snapshot with its own ID, keeping the dashboard's latest-complete-batch selection valid.
3. Test the schedule boundaries and the out-of-season guard, caller authentication, successful publication, PostHog failure, and the existing post-commit path. Verify the scheduled endpoint in staging with a mock ingestion target before enabling production jobs.
4. After the approved production rollout, verify an authenticated Scheduler invocation end to end. Confirm a fresh complete batch in PostHog, check the dashboard freshness tile, and verify the first automatically scheduled run. The two jobs and their service-account bindings are production rollout steps.

**Added:** 2026-05-24 — ordre d’exécution V2 Angular + API Spring. Les slices legacy (V1 Firebase) ci-dessus restent inchangées.

**Détail des epics :** [_bmad-output/planning-artifacts/epics.md](_bmad-output/planning-artifacts/epics.md)  
**Vision ligue (long terme) :** [_bmad-output/planning-artifacts/plan-v2-league-journey.md](_bmad-output/planning-artifacts/plan-v2-league-journey.md)  
**Suivi sprint :** [_bmad-output/implementation-artifacts/sprint-status.yaml](_bmad-output/implementation-artifacts/sprint-status.yaml)  
**ADR :** [0011](docs/adr/0011-league-model-and-user-agenda.md), [0012](docs/adr/0012-league-views-travel-leagues-member-stats.md), [0013](docs/adr/0013-troupe-navigation-equity-tags-event-slugs.md)  
**Design Thinking (2026-05-25) :** [_bmad-output/design-thinking-2026-05-25.md](_bmad-output/design-thinking-2026-05-25.md)

---

### V2 MVP — definition (2026-05-24)

**Objectif produit :** un pilote troupe peut enchaîner, sans contournement :

1. **Connexion → agenda personnel** (`/agenda`, FR48–FR49) — pas d’écran intermédiaire, pas de liste `/seasons` comme hub membre.
2. **Navigation depuis un événement** vers la ligue et l’administration troupe/ligue (FR51) — bandeau contexte + routes existantes (`/saison/:troupeSlug/:seasonSlug`, admin participants/membres).
3. **Composition complète** : remplir les rôles **à la main ou par tirage**, **valider**, **confirmer** (ou décliner + combler un trou) jusqu’à l’état **complete** (FR20–FR28).

**Stories MVP (ordre de valeur, deux pistes parallélisables) :**

| Piste | Stories | FR / UX |
|-------|---------|---------|
| **Navigation & entrée** | **12.1** → **12.2** → **12.5** → **12.4** ; puis **12.3** si multi-troupe/ligue ; **12.6** optionnel | FR48–FR49, FR51, UX-DR13–15 |
| **Composition** | **6.5** → **6.6** → **6.7** → **6.4** → **6.9** | FR20–FR28, UX-DR6 |

**Prérequis déjà livrés (baseline) :** Epics 1–2 (auth, troupe), Epic 3 stories **3.1–3.5**, **3.8**, Epic 5 **5.1–5.3**, Epic 6 **6.1–6.3**. Story **2.9** = parité partielle post-login ; **12.5** la finalise vers `/agenda`.

**Definition of Done MVP :**

- [x] Membre connecté arrive sur **`/agenda`** (ou dernière ligue visitée si slug valide).
- [x] Liste d’événements à venir agrégée (`GET /v1/me/agenda`).
- [x] Détail événement : bandeau **Ligue · Troupe** avec liens navigation + admin (⚙ existant).
- [x] Orga : assignation manuelle **ou** tirage pondéré sur un spectacle.
- [x] Orga : validation de la composition ; membre : confirmation ; état **complete** atteignable (y compris après un déclin + action 6.9).

**Pilote validé :** 2026-05-25 — recette admin seul sur spectacles seed `[MVP] 00–05` (La Malice 2026-2027). Réserves UX/perfs pilote : **Story 6.11** clôturée 2026-05-27 (**ISSUES.md** UX-001, UX-002, PERF-001 fermées).

### Pre-prod V2 + migration V1 (itérative)

**Added:** 2026-05-25 — [ADR-0014](docs/adr/0014-v2-preprod-migration-no-seed.md), runbook [preprod-reset-and-migrate.md](docs/v2/migration/preprod-reset-and-migrate.md).  
**Objectif :** déployer V2 en **staging** (sans données seed), alimenter Neon depuis **Firestore V1 production** (`default`), pouvoir **reset + rejouer** la migration jusqu’à la bascule prod (date non fixée).

**Hygiène & ordre d’exécution (2026-05-28, MAJ 2026-06-01) :** [deferred-triage-2026-05.md](_bmad-output/implementation-artifacts/deferred-triage-2026-05.md), SCP [sprint-change-proposal-2026-05-28-deferred-hygiene-before-staging.md](_bmad-output/planning-artifacts/sprint-change-proposal-2026-05-28-deferred-hygiene-before-staging.md). **Hygiene H1 :** **done** (OPS-2, 5-7, 2-10, 12-7, 6-13). **Migration staging :** recette Malice 2025-26 **stats + dispos + compos** validée V1=V2 ; **≥3 cycles** replay déjà joués — **à rejouer from scratch** avant prod (évolutions schéma/data depuis). **Gate prod :** replay frais + **MIG-4** + iso-V1 (§ Wave iso-V1 ci-dessous).

| Slice | Statut | Livrable | DoD |
|-------|--------|----------|-----|
| **M0** Décision & garde-fous | [x] | ADR-0014 ; Flyway `db/seed` hors profil `cloud` | Deploy staging n’insère pas `@seed.improbots.test` |
| **M1** Infra pre-prod | [x] | Env GitHub `staging`, Neon branch, deploy `staging-v2` | SPA + API + Flyway OK ; E2E gate TEST-1 sur staging |
| **M2** Playbook migration (périmètre actuel) | [x] doc | Runbook + scripts `export:v1-*:prod` ; imports CSV 2.3 | Users + membres prod → staging |
| **M3** Boucle reset / rejouer | [x] doc | Procédure C du runbook | ≥ 1 cycle reset documenté (cible : 3 avant cutover) |
| **M4** Cutover production | **en préparation** | Trafic membres V1→V2 ; fenêtre PO **2026-07-11** (été sans spectacles) | **OPS-8** + **E3** [x] ; voir § **Ordre M4 — session 2026-07-11** |

**Backlog ops (PLAN, pas SPEC) :**

| ID | Titre | Priorité | Statut |
|----|-------|----------|--------|
| **OPS-1** | Séparer Flyway schema / seed (profils dev vs cloud) | P0 | [x] |
| **OPS-2** | CI : tests d’intégration API (H2, `api-test.yml`) / profil test documenté (**DW-099**) | P0 | [x] | **Gate M1** — workflow `api-test.yml`, profil H2 documenté |
| **OPS-3** | Smoke PWA — `BASE_URL` staging V2 (**DW-002**) | P2 | backlog | |
| **TEST-1** | Infra E2E V2 — Playwright (`apps/web/e2e/`) + profil API `e2e` (auth mock + fixtures hybrides) + smoke 3.19 (S2–S5) + workflow `e2e-smoke.yml` | P1 | [x] | Clôture **LIMIT-001** (V2) ; palier 2 CI ; gate deploy Cloud Run **staging-v2** via `e2e-smoke` dans `deploy-v2-cloud-run.yml` (pas dev cloud `v2`) |
| **MIG-1** | Runbook reset Neon staging | P0 | [x] |
| **MIG-0** | Bootstrap troupe sur staging/prod vide (sans `db/seed`) | P0 | [x] | Story **2.11** — prérequis import CSV [preprod-reset-and-migrate.md](docs/v2/migration/preprod-reset-and-migrate.md) |
| **MIG-2** | Export V1 → import V2 : saisons + événements **+ `manifest.json`** | P1 | [x] | Story [mig-2](_bmad-output/implementation-artifacts/mig-2-export-v1-seasons-events-and-mapping-manifest.md) ; recette staging OK |
| **MIG-3** | Dispos / compositions (`extract → transform → load`) | P1 | [x] | Story [mig-3](_bmad-output/implementation-artifacts/mig-3-availability-compositions-migration-pipeline.md) ; recette staging OK |
| **MIG-4** | Import : `template_type=deplacement` → **`category=deplacements`** (+ retrait progressif format `deplacement`) | **P1** | [x] | **Gate iso-V1 / prod** — recette staging OK |
| **MIG-5** | Orchestrateur headless `migrate:v2:run` + clé API migration (ADR-0017) | P1 | [x] | Bootstrap API → B1–B5 → smoke ; reprise `--from-step` ; gate replay `migrate:v2:validate-replay` |
| **MIG-6** | Script unique `./scripts/migrate-from-v1.sh` + auto-provision opérateur + CLI `.mjs` | P1 | [x] | Charge `.env.local` ; prompt reset Neon ; `npm run migrate:from-v1` ; dry-run sans faux échec smoke |
| **MIG-7** | Backfill `users.gender` depuis V1 pour comptes **déjà migrés / activés** (`gender IS NULL` only) | **P1** | [x] | Story [mig-7](_bmad-output/implementation-artifacts/mig-7-backfill-users-gender-from-v1.md) ; depends **2.12** ; gate iso-V1 parité genre V1 |

**Hygiene H1 (PLAN, pas SPEC) — stories à créer via BMad :**

| ID | Titre | Priorité | Statut | Source triage |
|----|-------|----------|--------|---------------|
| **5-7** | Summary dispos : lecture sans écriture sur GET (`ensureMembershipParticipants`) | P0 | done | **G-003**, DW-079 — story [5-7](_bmad-output/implementation-artifacts/5-7-summary-dispos-lecture-sans-ecriture.md) |
| **2-10** | Liste membres : corriger N+1 emails | P1 | done | DW-068 |
| **12-7** | Agenda : annulation requêtes obsolètes + verrou navigation post-login | P1 | done | DW-044, DW-054 |
| **6-13** | Publish : notifications hors transaction | P2 | done | DW-085 |
| **DOC-1** | Archive deferred (en-tête + IDs triage 2026-05-28) | P2 | [x] | H-ARCHIVE — [`deferred-work-archive.md`](_bmad-output/implementation-artifacts/deferred-work-archive.md), actif [`deferred-work.md`](_bmad-output/implementation-artifacts/deferred-work.md), triage juin [`deferred-triage-2026-06.md`](_bmad-output/implementation-artifacts/deferred-triage-2026-06.md) (2026-06-04) |

**Pre-prod / migration (PLAN, pas SPEC) — story produit :**

| ID | Titre | Priorité | Statut | Notes |
|----|-------|----------|--------|-------|
| **2.11** | Création d’une troupe (API + UI minimale) | **P0** | [x] | **Gate MIG-0** ; créateur → `TROUPE_ADMIN` ; slug unique ; remplace bootstrap SQL manuel |
| **3.19** | Retrait roster saison (sans désactivation troupe) | **P1** | [x] | SCP [2026-05-31 participant removal](../planning-artifacts/sprint-change-proposal-2026-05-31-participant-removal-three-levels.md) ; recette manuelle PASS ; E2E `recette-3.19.spec.ts` gate `staging-v2` (TEST-1) |

**Explicitement hors MVP V2 (backlog post-pilote) :**

| Epics / stories | Raison |
|-----------------|--------|
| **3.6**, **3.6b** | Statistiques / Historique ligue (FR53–54) |
| **Epic 13** (13.1–13.5 ; **13.6 reporté**) | Multi-saisons actives, roster — **13.6 ligue déplacements** remplacé par tags (ADR 0013) |
| **Epic 14** (14.1–14.5) | **Superseded** par **Epic 17** — SCP [2026-06-01](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-01-epic14-superseded-by-epic17.md) ; ne pas planifier 14.x |
| **Epic 17** (17.1–17.15) | Navigation troupe-first, catégories spectacle, slugs, polish formulaire/Infos — [ADR 0013](docs/adr/0013-troupe-navigation-equity-tags-event-slugs.md) ; détail § Epic 17 ; tirage partitionné tag → **Epic 19.8** (ex-**17.9**) |
| **Epic 19** (19.1–19.22) | Moteur tirage — parité V1, facteurs, **formules & politiques admin** — SCP [2026-06-04](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-04-epic19-draw-weight-engine.md) |
| **Epic 20** (20.1–20.7) | Prestige spectacles — étoiles optionnelles, stats saison, lien **19.13** — SCP [2026-06-05](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-05-epic20-prestige-spectacles.md) |
| **Epic 16** (16.1) | Clin d’œil `/membre/:slug` |
| **Epic 4**, **7**, **8**, **9**, **10**, **11**, **15** | Voir § **Wave iso-V1 — MEP remainder (2026-06-02)** — **4.1**, **8.1/8.3**, **9-0**, **10.2/10.3** **in** MEP ; **9.1**, **4.2**, **7**, **11**, **15** post-MEP |
| **5.4**, **5.5**, **6.8**, **6.10** | Commentaire dispo, proxy dispo, proxy confirmation, partage WhatsApp |

---

### Execution waves (revised)

Les waves **MVP** et **expansion** remplacent l’ancien enchaînement 0→4 où stats et multi-ligues bloquaient la composition.

| Wave | Scope | Stories | Outcome |
|------|--------|---------|---------|
| **MVP-A** | Entrée membre | **12.1**, **12.2**, **12.5** | `/agenda` live ; post-login corrigé |
| **MVP-B** | Navigation événement | **12.4** ; **12.3** si besoin filtres | FR51 ; admin atteignable depuis l’événement |
| **MVP-C** | Composition (// avec A dès baseline OK) | **6.5**, **6.6**, **6.7**, **6.4**, **6.9** | Boucle compo complète |
| **Polish MVP** | Confort | **12.6** ; **12.3** si reporté | Alias `/ligue/:slug` |
| **Post-MVP** | Navigation troupe-first | **Epic 17** **17.1→17.5** | `/troupes`, hub, breadcrumb (ADR 0013) |
| **Post-MVP** | URLs & catégories | **Epic 17** **17.6→17.15** | Slugs, `category`, tirages/stats, UX formulaire/Infos |
| **Post-MVP** | Multi-saisons | **Epic 13** (sans **13.6** travel) | Activation concurrente |
| **Post-MVP** | Clin d’œil | **Epic 16** | `/membre/:slug` |
| **Post-MVP** | Stats & exports | **3.6**, **3.6b**, **17.10** | Statistiques / Historique (ADR 0012) ; filtre compartiments (**17.10**) |
| **Post-MVP** | Draw engine hardening | **Epic 19** **19.1→19.4** (Wave A) | Parité V1 verrouillée, ADR 0019, golden tests |
| **Post-MVP** | Draw factors (extensible) | **Epic 19** **19.5→19.14** | Pipeline + facteurs optionnels (ex-**17.9** → **19.8**) |
| **Post-MVP** | Formules & politiques tirage | **Epic 19** **19.15→19.22** | Catalogue admin, politique troupe/saison, choix orga |
| **Post-MVP** | Prestige spectacles (étoiles) | **Epic 20** **20.1→20.5** (Wave 1) | Saisie optionnelle, affichage fiche + agenda |
| **Post-MVP** | Stats prestige saison | **Epic 20** **20.6→20.7** (Wave 2) | Score agrégé participant |
| **Post-MVP** | Facteur tirage prestige | **Epic 19** **19.13** (Wave C) | Malus 2ᵉ critère — after **19.6** + **20.6** |
| **Post-MVP** | Polish compo (pilote) | **6.11** | Feedback visuel + perfs onglet Équipe (profilage) |
| **Post-MVP** | Genre & parité V1 | **2.12–2.12c**, **6.21**, **16.3** | Profil genre, libellés, avatars ; hint parité ; stats ; prérequis **19.11** |
| **Post-MVP** | Transverse | **5.4+**, **6.10**, **Epics 4**, **7–11**, **15** | Selon priorité produit ; **5.5**, **6.8** livrés pour pilote |

**Ordre de session suggéré (2 stories max — règle retro) :**

1. **12.1** + **12.2**  
2. **12.5** + **12.4**  
3. **6.5** + **6.6**  
4. **6.7** + **6.4** (ou **6.4** avant **6.7** si tirage prioritaire)  
5. **6.9** + **12.3** ou **12.6**  
6. Puis backlog post-MVP (17.x navigation, 3.6, …)

### Execution order revised (2026-06-02)

**Done since 2026-06-01:** **[CR]** **17-29**, **17-28**, **3-20** ; **MIG-4** ; hygiene H1 ; migration recette Malice ; **4.1** (+ **4.3** cartes troupe) annuaire public.

| Phase | Scope | Outcome |
|-------|--------|---------|
| **Clôture epics** | **3**, **17** → done | Hub / stats / filtres stabilisés |
| **MEP iso-V1** | § **Wave iso-V1 — MEP remainder** | **Done** — gate closed |
| **V2.0.0 cutover** | § **Wave V2.0.0** | Code + release train **done** ; **M4** utilisateurs **reporté** |
| **Replay prod gate** | Reset Neon → `./scripts/migrate-from-v1.sh` × **≥3** | [x] **E2** |
| **M4 cutover** | Comms + bascule trafic prod | **Reporté** — pre-M4 : **OPS-M4-1** (bannière V1) ; voir amend. PO ci-dessous |

**Amendement PO — comms V1 pre-M4 (2026-06-19) :** SCP [m4-v1-cutover-comms](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-19-m4-v1-cutover-comms.md). **OPS-M4-1** — bannière sur V1 (`selections.la-malice.fr`) annonçant HatCast 2 + lien `https://hatcast.app` ; activable par env au build ; **déploiement V1 programmé par PO** (indépendant de la date M4).

**Amendement PO — report M4 (2026-06-05) :**

- **Contexte :** fin de saison **V1** sur `selections.la-malice.fr` (~**4 spectacles** jusqu’à **août 2026**) ; démo **V2** au responsable commission spectacle ; accord sur **date** et **périmètre** de bascule prod.
- **Déjà en place :** **`hatcast.app`** sert la **V2 en prod technique** (**OPS-8** [x] live **2026-06-04**, **E3** [x] jusqu’à **v2.0.3** — scripts `deploy_staging` / `release_version` / `deploy_prod` validés bout en bout).
- **Pas encore :** bascule **audience** (arrêt V1 comme outil principal, **OPS-7** branches, fenêtre migration prod si distincte de staging) ; comms in-app = **OPS-M4-1** (backlog).
- **Avant M4 (recommandé) :** ~~**OPS-10**~~ [x] ; ~~**6.17**~~ [x] ; ~~**démo stakeholder**~~ [x] ; **release 2.1.0** (retours démo — en cours) ; recette **1.2** / **1.3** sur prod si pas fait ; **OPS-M4-1** recette staging V1 puis deploy prod (PO) ; accord **date M4** avec commission.

**Amendement PO — démo commission + vague 2.1.0 (2026-06) :**

- **Démo V2** au responsable commission spectacle : **faite** ; retours notés et pris en charge (WIP, presque terminé).
- **Release cible :** **`v2.1.0`** (`./scripts/release_version.sh` → recette staging → `./scripts/deploy_prod.sh`) dès les retours mergés.
- **Epic 19** (moteur tirage, formules & politiques custom) : ~~**reporté version ultérieure**~~ — **repris 2026-06** en parallèle de 2.1.0 (ne bloque ni M4 ni release train) ; voir amendement ci-dessous.

**Amendement PO — reprise Epic 19 (2026-06, MAJ sprint-status) :**

- **Décision :** implémentation **19.1+** reprise après fondations documentaires ; pas d’attente formelle de **2.1.0** / **M4** pour le moteur technique.
- **État :** Waves **A–B** [x] ; Wave **C** partielle — **19.8–19.10** [x], **19.11–19.14 parked** ; **sprint Wave D** actif (**19.15→19.21**, voir § Epic 19) ; **OQ-19-01→04** tranchées.
- **Prod runtime :** pipeline défaut = compartiment `category` + malus participations passées ; facteurs **19.9+** codés **off by default** jusqu’à formules Wave D.

**Ordre M4 — session 2026-07-11 (PO : préparer bascule maintenant, trafic membres fin été) :**

| # | Étape | Story / artefact | Owner | Notes |
|---|--------|------------------|-------|-------|
| **1** | **Guides vidéo page connexion** | **4-4** — [story](_bmad-output/implementation-artifacts/4-4-guides-video-page-connexion.md) | Dev | 3 liens YouTube (membre / orga / admin) sur `/connexion` ; PO fournit les URLs après upload |
| **2** | **Release patch prod** | `./scripts/release_version.sh` → **v2.4.2** + `./scripts/deploy_prod.sh` | Dev / PO | Inclut correctifs locaux (breakdown, H2 JSON, Démo admin) — prod actuelle **v2.4.1** |
| **3** | **Migration données prod** | `./scripts/migrate-from-v1.sh --target=production` | Dev / PO | Neon prod vierge → replay ; runbook [preprod-reset-and-migrate.md](docs/v2/migration/preprod-reset-and-migrate.md) § C4 ; PO valide données La Malice sur `hatcast.app` |
| **4** | **Redirection V1** | **OPS-M4-1** (branche `feat/ops-m4-1-…`) ou projet séparé | PO / Dev | `selections.la-malice.fr` → `https://hatcast.app` ; **après** recette migration ; branche `legacy/` ou autre repo selon PO |
| **5** | **Comms membres** | PO (email / réseaux) | PO | Annoncer HatCast 2 ; trafic effectif attendu fin été |
| **6** | **Clôture M4** | **OPS-7** renommage branches | Dev | **Après** bascule confirmée |

**Prérequis PO (parallèle étape 1) :** publier les 3 vidéos sur YouTube (URLs stables) ; communiquer la bascule quand prêt.

~~**Ordre de session actuel (post-démo) :**~~ *(remplacé par § Ordre M4 — session 2026-07-11)*

1. ~~**Démo V2** stakeholder~~ [x]  
2. ~~**Finaliser retours démo** → **v2.4.x** prod~~ [x] — prod **v2.4.1**  
3. ~~**Epic 19 Wave D**~~ [x]  
4. ~~**Décision fenêtre M4**~~ [x] — PO **2026-07-11** : préparation immédiate

*(Historique ordre SCP 2026-06-02 : waves A–F code + **E1**/**E2**/**E3** — voir `sprint-status.yaml`.)*

*(Historique MEP : SCP [2026-06-02 iso-V1](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-02-iso-v1-mep-scope.md).)*

### Execution order revised (2026-06-01) — historique

| Phase | Scope | Outcome |
|-------|--------|---------|
| **Stabilisation hub** | **[CR]** **17-29**, **17-28**, **3-20** → done | Hub / filtres / stats UI alignés post-refonte |
| **MIG-4** | Déplacements V1 → `category=deplacements` à l’import | Stats/tirage « Déplacements » corrects après migration |
| **Iso-V1** | § Wave iso-V1 (gaps restants) | Parité produit V1 pour cutover La Malice |
| **Replay prod gate** | Reset Neon → `./scripts/migrate-from-v1.sh` × **≥3** cycles | Après MIG-4 + schéma stable ; `migrate:v2:validate-replay --min=3` |
| **M4 cutover** | production-v2, DNS, bascule | Décision PO |

~~**Ordre de session actuel (2 stories max) :**~~ *(remplacé par § 2026-06-02)*

~~1. **`bmad-code-review`** — **17-29**, puis **17-28**, puis **3-20**~~  
~~2. **`bmad-create-story` + dev** — **MIG-4**~~  
~~3. Gaps iso-V1 restants~~  
~~4. Replay migration~~  
~~5. **M4** cutover~~

### Wave iso-V1 (2026-06-01) — état epics

Objectif : parité **usage troupe type La Malice** sur V2 (pas feature parity exhaustive V1 Firebase). Réf. triage [§5](_bmad-output/implementation-artifacts/deferred-triage-2026-05.md).

| Statut | Epics / slices | Action PLAN |
|--------|----------------|-------------|
| **Done — clôturer epic** | **2**, **5**, **6**, **12**, **16**, **17**, **18** ; **4.1** (+ **4.3**) ; MIG-0/2/3/4/5/6 ; hygiene H1 | Marquer epics **done** ; **epic-3** **in-progress** (**3.21** SCP 2026-06-01) ; **epic-4** **in-progress** (**4.2** post-MEP) |
| **Archiver / ne pas rouvrir** | **14** (**superseded** → **17.x**, SCP 2026-06-01), **13.6** (ADR 0013) | Retirer du chemin iso-V1 ; voir `epics.md` |
| **Post-iso explicite** | **7**, **11**, **13** (multi-active sans 13.6), **15**, **1.7**, **9.1** + **9.2** (UI audit), **4.2** | Invitations, analytics, suppression compte, pages publiques saison/événement |
| **Réserve produit (SPEC)** | Historique compositions passées (DW-020–021) | Story dédiée si exigé pour iso — pas dans MVP actuel |

### Wave iso-V1 — MEP remainder (2026-06-02)

**Décision PO :** SCP [sprint-change-proposal-2026-06-02-iso-v1-mep-scope.md](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-02-iso-v1-mep-scope.md). **Bloquant M4** sauf mention contraire.

| ID | Titre | Priorité | Statut | Notes |
|----|-------|----------|--------|-------|
| **4.1** | Annuaire public des troupes (cartes publiques ; hub gated) | **P0** | [x] | Story [4-1](../_bmad-output/implementation-artifacts/4-1-annuaire-public-des-troupes.md) ; **4.3** cartes logo/description |
| **9.0** | Audit — capture backend (append-only, before/after, acteur) | **P0** | done | § Epic 9 |
| **3.21** | Brouillon événement + publication / ouverture dispos | **P0** | done | SCP [2026-06-01 notifications](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-01-notifications-epic8-scope.md) |
| **8.1** | Opt-in global push navigateur | **P0** | done | Prérequis push pour **8.3** |
| **8.3** | Notifications MEP (dispos publish + confirm assignés) | **P0** | done | **8.5**/**8.4** post-MEP |
| **8.5** | Extensions notifs membre (FYI, J-7/J-1, retrait…) | **P1** | done | Après **8.3** ; **8.2** catégories |
| **8.6** | Accusé proxy dispo / participation (orga → sujet lié) | **P1** | done | Stories **5.5** / **6.8** ; complète audit **9.0** |
| **6.10b** | Rappel manuel dispos + garde anti-spam | **P1** | done | Extension 6.10 |
| **8.4** | Notifications ops organisateurs (FR31b) | **P2** | backlog | Post-V2.0.0 |
| **10.2** | Détection mise à jour client PWA (FR41) | **P0** | backlog | → § **Wave V2.0.0** |
| **10.3** | Version app + changelog (footer / dialog) | **P0** | backlog | → § **Wave V2.0.0** |
| **1.3** | Reset mot de passe par email | P0 recette | done | Recette gate — § **Wave V2.0.0** |

**Hors MEP initial (SCP 2026-06-02) — repris en V2.0.0 :** **1.6**, **1.7** (voir § Wave V2.0.0). **Toujours post-V2.0.0 :** **9.2** audit membre ; **4.2** pages publiques saison/événement.

**Gate MEP iso-V1 :** **Closed 2026-06-02** — slice fonctionnelle livrée ; gate prod = **§ Wave V2.0.0** + replay migration.

---

### Wave V2.0.0 — cutover prod (2026-06-02)

**Décision PO :** SCP [sprint-change-proposal-2026-06-02-v2.0.0-cutover-scope.md](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-02-v2.0.0-cutover-scope.md). **Objectif initial :** release **v2.0.x** + bascule prod (**M4**). **État 2026-06-05 :** train release et infra prod **faits** ; **M4** (bascule utilisateurs / fin V1) **reporté** — voir amendement PO § ordre de session.

#### Wave A — PWA, release client & identité visuelle

| ID | Titre | Priorité | Statut | Notes |
|----|-------|----------|--------|-------|
| **10.4** | Recette manifest / icons / SW / `version.txt` | **P0** | backlog | Story à créer |
| **10.2** | Détection MAJ client + bannière « Mettre à jour » (FR41) | **P0** | backlog | Reload au clic ; post-update → changelog |
| **10.3** | Version app + dialog changelog (`changelog.json`) | **P0** | backlog | Story à créer ; parité V1 `ChangelogModal` |
| **10.5** | Aides install contextuelles (iOS / Android / desktop) | **P0** | backlog | Parité V1 `PWAInstallModal` ; contenu à jour |
| **10.6** | Opt-in notifications post-install / standalone | **P0** | backlog | Chemin explicite vers flow **8.1** |
| **10.7** | Icône PWA HatCast 2 (192/512/maskable/favicon) | **P0** | backlog | Signal visuel migration V2 |

#### Wave B — Mon compte & sécurité

| ID | Titre | Priorité | Statut | Notes |
|----|-------|----------|--------|-------|
| **1.2** | Inscription email / mot de passe | P0 recette | done | Code livré (**1-2**) ; **recette gate** cutover (staging → prod) — lien « Créer un compte » sur `/connexion` |
| **1.2b** | UX inscription dédiée (parité V1) | **P0** | backlog | Routes `/connexion` + `/inscription` — spec [ux-design-auth-inscription-1-2b.md](_bmad-output/planning-artifacts/ux-design-auth-inscription-1-2b.md) |
| **17.34** | Mon compte — onglets / sections, raccourcis prefs | **P0** | done | UX [ux-design-mon-compte.md](_bmad-output/planning-artifacts/ux-design-mon-compte.md) |
| **17.35** | Mon compte — pseudo sur profil + libellé rail | **P0** | done | Amendement UX 2026-06-04a |
| **17.36** | Mon compte — fusion Mon profil (4 onglets) | **P0** | done | UX amend. 2026-06-04b ; après **17.35** |
| **1.6** | Changement email + mot de passe connecté | **P0** | done | FR36 ; déclencheurs déplacés vers Mon profil (**17.36**) |
| **1.3** | Reset mot de passe (mot de passe oublié) | P0 recette | done | Gate E2E staging Identity Platform |
| **1.7** | Suppression de compte (zone sensible) | **P0** | done | FR37 ; UI déplacée vers Mon profil (**17.36**) |

#### Wave C — Modales annonces

| ID | Titre | Priorité | Statut | Notes |
|----|-------|----------|--------|-------|
| **6.15** | Refonte modales annonces + notify manuel simplifié | **P0** | done | M3 ; copy/WhatsApp ; anti-spam (pattern **6.10b**) ; intents draw/compo/dispos |
| **6.17** | Dispatch annonce manuelle + `lastNotifiedAt` canal | **P0** | [x] done | Story [6-17](_bmad-output/implementation-artifacts/6-17-dispatch-annonce-manuelle-transparence-dates.md) |
| **6.18** | Aide contextuelle statut composition + espacement chrome détail | **P2** | done | UX [ux-design-composition-status-help.md](_bmad-output/planning-artifacts/ux-design-composition-status-help.md) ; G-002 pilote |
| **6.21** | Hint parité genre sur composition (rôle `player`) | **P2** | backlog | G-011 ; depends **2.12** ; SCP [2026-06-05](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-05-member-gender-parity.md) |

#### Wave C2 — Genre membre & parité (V1 parity — SCP 2026-06-05 G-011)

| ID | Titre | Priorité | Statut | Notes |
|----|-------|----------|--------|-------|
| **2.12** | Genre optionnel — profil, API, Mon compte | **P1** | backlog | Fondation ; gate **`bmad-spec`** + **`bmad-ux`** avant dev |
| **2.12b** | Libellés de rôles adaptés au genre | **P1** | backlog | depends **2.12** ; port V1 `getRoleLabel` |
| **2.12c** | Avatars de repli selon genre | **P1** | backlog | depends **2.12**, **2.6** |
| **16.3** | Stats parité genre saison (`player`) | **P2** | backlog | depends **2.12** ; expose agrégat optionnel |

**Tirage (plus tard) :** **19.11** facteur parité genre — depends **2.12** + **19.6** (inchangé Epic 19).

#### Wave D — Pipeline release (OPS)

| ID | Titre | Priorité | Statut | Notes |
|----|-------|----------|--------|-------|
| **OPS-4** | Release staging par tag (`vX.Y.Z-rc.N`) | **P0** | done | Script `release-staging.sh` |
| **OPS-5** | Prod depuis artefact taggué (sans branche prod dédiée) | **P0** | done | Règle : tag prod = tag validé staging |
| **OPS-6** | Couplage version / CHANGELOG / `changelog.json` / `version.txt` | **P0** | done | Réutilise `version-changelog.sh` |
| **OPS-11** | CLI release V2 simplifiée (4 commandes dev) | **P0** | done | Façades `deploy_staging.sh`, `release_version.sh`, `deploy_prod.sh` — story [ops-11](_bmad-output/implementation-artifacts/ops-11-simplified-release-cli.md) |
| **OPS-12** | Neon scale-to-zero + Hikari (coût Launch / Free) | **P0** | done | BUG-013 Fixed ; Hikari min-idle 0 + session cleanup daily ; Idle+auth /me vérifiés local |
| **OPS-7** | Cutover branches post-M4 | **P0** | backlog | `v1`, `staging-v1` archives ; `v2`→`main` ; `staging-v2`→`staging` |

#### Wave F — Domaine prod `hatcast.app` (2026-06-03)

**Décision PO :** domaine **`hatcast.app`** acheté chez **Cloudflare Registrar** ; prod V2 sur URL canonique **`https://hatcast.app`** ; **staging** et **dev cloud** inchangés (`hatcast-v2-staging` / `-dev` en **`europe-west9`**, URLs `*.run.app`).

| ID | Titre | Priorité | Statut | Notes |
|----|-------|----------|--------|-------|
| **OPS-8** | Prod `hatcast.app` — Cloud Run **`europe-west1`**, domain mapping, CF proxy orange, OAuth/CORS/Firebase | **P0** | [x] done | Live **2026-06-04** ; doc [DEPLOY_V2_CLOUD_RUN.md](docs/v2/technical/DEPLOY_V2_CLOUD_RUN.md) §7 ; story [ops-8](_bmad-output/implementation-artifacts/ops-8-prod-domain-hatcast-app.md) |
| **OPS-9** | PostHog EU — SDK + reverse proxy (`e.hatcast.app`, nuage **gris**) | **P1** | [x] done | Story [ops-9](_bmad-output/implementation-artifacts/ops-9-posthog-hatcast-app.md) |
| **OPS-10** | Adresses `@hatcast.app` (`noreply@`, `info@`) — DNS mail, FROM prod, recette | **P1** | [x] done | Staging 2026-06-05 + prod reset MDP 2026-06-19 ; [ops-10](_bmad-output/implementation-artifacts/ops-10-email-hatcast-app.md) |

**Dev local inchangé :** Neon branche **`local`** + `./scripts/start-dev.sh`. **Dev cloud inchangé :** push **`v2`** → **`europe-west9`**.

**Flux cible (OPS-11 — interface développeur) :**

```
git push (v2) → ./scripts/deploy_staging.sh → ./scripts/release_version.sh [--patch|--minor|--major]
→ recette staging → ./scripts/deploy_prod.sh
```

Détail tags/branches : [DEPLOYMENT_WORKFLOW.md](docs/v2/technical/DEPLOYMENT_WORKFLOW.md). Scripts bas niveau : `scripts/v2/*.sh`.

#### Wave E — Gates cutover

| ID | Titre | Condition |
|----|-------|-----------|
| **E1** | Tour écrans staging | [x] Checklist signée PO 2026-06-04 — [e1-cutover-screen-tour-staging-v2.0.0.md](_bmad-output/implementation-artifacts/e1-cutover-screen-tour-staging-v2.0.0.md) |
| **E2** | Replay migration | [x] Reset Neon → `./scripts/migrate-from-v1.sh` × **≥3** (`validate-replay --min=3`) |
| **E3** | Release semver staging → prod | [x] Pipeline validé ; prod **v2.0.3** (ajustements patch via `release_version.sh`) |
| **M4** | Bascule audience prod | **En préparation** — PO **2026-07-11** ; ordre § **Ordre M4 — session 2026-07-11** ; **pre-M4 : 4-4** + **v2.4.2** + migration prod |
| **E4** | Renommage branches | **OPS-7** — **après M4** |

**Gate release train (code + deploy) :** [x] Waves **A–D** + **OPS-8** + **E1** + **E2** + **E3**.

**Gate M4 (bascule utilisateurs) :** **ouverte — exécution PO 2026-07-11** ; prérequis techniques [x] (**OPS-10**, **6.17**, **11.2**) ; reste : **4-4** guides vidéo → **v2.4.2** prod → migration Neon prod → recette PO → **OPS-M4-1** redirection V1 (option branche séparée).

#### Gate M4 — comms V1 (2026-06-19)

| ID | Titre | Priorité | Statut | Notes |
|----|-------|----------|--------|-------|
| **OPS-M4-1** | Bannière V1 annonce HatCast 2 → `https://hatcast.app` | **P0 M4** | backlog | `legacy/` ; flag `VITE_V2_CUTOVER_ANNOUNCEMENT_ENABLED` ; deploy PO — SCP [2026-06-19](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-19-m4-v1-cutover-comms.md) |

**Checklist go-live M4 (extrait) :**

| # | Item | Owner |
|---|------|-------|
| 1 | **OPS-M4-1** déployé sur V1 prod (annonce activée) | PO |
| 2 | Lien `https://hatcast.app` validé mobile + desktop | PO |
| 3 | Replay migration Neon frais + release V2 au tag convenu | Ops / Dev |
| 4 | Trafic membres basculé vers `hatcast.app` | PO + Ops |
| 5 | **OPS-7** renommage branches **après** M4 | Dev |

**Avant M4 (PO 2026-06-05) :** **OPS-10** [x] staging 2026-06-05 + prod reset MDP 2026-06-19. **OPS-9** [x] (`sprint-status.yaml`). **11.2** identify `email` + `name` sur People PostHog (cutover La Malice ~30 membres).


**Hors V2.0.0 :** voir § **Récap backlog hors vague** ci-dessous.

#### Récap backlog hors vague V2.0.0

| ID / epic | Sujet | Piste décision |
|-----------|--------|----------------|
| **4.2** | Pages publiques saison / événement sans login | Découverte SEO/partage ; après M4 ou si stakeholder le demande |
| **7.x** | Invitations / onboarding troupe | Croissance ; pas bloquant Malice |
| **9.2** | Audit « changements me concernant » (UI membre) | Conformité / transparence ; P1 produit |
| **8.4** | Notifications ops organisateurs (FR31b) | P2 ; extension 8.3 |
| **11.x** | Analytics détaillé (hors **OPS-9** min) | **11.2** identify People M4 [story](_bmad-output/implementation-artifacts/11-2-posthog-identify-person-properties-m4-cutover.md) ; **11.3** funnel V1 modal→V2 [story](_bmad-output/implementation-artifacts/11-3-v1-v2-cutover-funnel-posthog.md) ; **11.4** observabilité organisateur [story](_bmad-output/implementation-artifacts/11-4-observabilite-parcours-organisateur-posthog.md) ; **11.5** observabilité installation PWA PostHog (tableau de bord post-hoc) |
| **13.x** | Multi-saisons actives, roster ligue | Gros chantier ; **13.6** déplacements → tags (ADR-0013) |
| **15.x** | Encounters | Réserve produit |
| **Epic 14** | Hub troupe legacy | **Superseded** par **17.x** — ne pas rouvrir |
| **3.6 / 3.6b** | Stats ligue / historique export | Post-MVP navigation |
| **17.26+** | Hub onglets Saisons/Membres, polish | P2 [growth-backlog](_bmad-output/planning-artifacts/growth-backlog.md) |
| **DW-020–021** | Historique compositions passées | Réserve SPEC si exigé |
| **OPS-7** | Rename branches `main` / `staging` | **Après M4** uniquement |
| **OPS-3** | Smoke PWA automatisé staging | P2 hygiene |
| **BUG-008** | Refresh toggles push Mon compte | Low ; [ISSUES.md](ISSUES.md) ; post-M4 OK |


### Execution order revised (2026-05-28) — historique

| Phase | Scope | Outcome |
|-------|--------|---------|
| **Hygiene H1** | **OPS-2** (gate) ; **DOC-1** ; **5-7**, **2-10**, **12-7**, **6-13** ; **OPS-3** ; validation slugs **MIG-2** (DW-031) | CI fiable ; recette staging sans dette H1 bloquante sur import |
| **M1** | Infra pre-prod | Staging live — **dès OPS-2 vert** (option B PO) |
| **MIG-0** | Story **2.11** — première troupe + admin sur env `cloud` | Import CSV 2.3 possible |
| **MIG-2 → MIG-4** | Export / import V1 sur Neon staging | Données réelles ; tags déplacement |
| **Iso-V1** | Liste §5 [deferred-triage-2026-05.md](_bmad-output/implementation-artifacts/deferred-triage-2026-05.md) ; actif P0–P2 [deferred-triage-2026-06.md](_bmad-output/implementation-artifacts/deferred-triage-2026-06.md) | Parité produit ciblée ; ex. **17.24**, Epic **4** |
| **Hygiene H2 + growth** | Deferred D/C restant, [growth-backlog.md](_bmad-output/planning-artifacts/growth-backlog.md) | Post-staging |

~~**Ordre de session actuel (2 stories max) :**~~ *(remplacé par § 2026-06-01)*

~~1. **OPS-2** (+ **DOC-1** si doc seul)~~  
~~2. **M1** (ops, dès gate CI) en parallèle possible avec **5-7**~~  
~~3. **5-7** + **2-10**~~  
~~4. **12-7** + **6-13** (avant premier **MIG-2** complet)~~  
~~5. **2.11** (création troupe) — **avant** import migration staging~~  
~~6. **MIG-2** (exports + import) puis **MIG-3** / **MIG-4**~~  
~~7. Vague **iso-V1** puis **H2**~~

---

### Epic 17 — Navigation troupe-first, tags d’équité, slugs événements

**Added:** 2026-05-25 — [ADR 0013](docs/adr/0013-troupe-navigation-equity-tags-event-slugs.md), session Design Thinking (sans tests utilisateurs prototype).

**Objectif :** Remplacer `/seasons` comme hub, exposer **/troupes** + **/troupes/:slug**, breadcrumb responsive, admin par scope ; puis **tag d’équité** optionnel sur spectacle et **slugs** dans les URLs.

**Note numérotation :** les stories **15.x** du livrable Design Thinking sont **17.x** ici — **Epic 15** reste *Rencontres liées* (encounters inter-troupes).

| Story | Titre | Priorité | Depends |
|-------|-------|----------|---------|
| **17.1** | Breadcrumb contexte (desktop complet, mobile = logo troupe) ; retirer ⚙ du header global | P0 | — |
| **17.2** | Menu `app-scope-admin-menu` — engrenage + dropdown (troupe / saison / spectacle) | P0 | 17.1 |
| **17.3** | Page `/troupes` — sections Mes troupes + Découvrir, cards (logo, membres, spectacles à venir) | P0 | API compteurs |
| **17.4** | Hub `/troupes/:slug` — logo, saisons, ⚙ admin, préférences (pseudo, rôles) | P0 | 17.3 |
| **17.5** | Redirects `/seasons`, `/ligue/*` ; liens événement → hub troupe ; breadcrumb sur `/troupes` | P0 | 17.4 |
| **17.11** | Breadcrumb pages admin (Participants saison/spectacle, Membres troupe) — clôture LIMIT-002 | P1 | 17.1, 17.2 ; 17.5 recommandé |
| **17.6** | `events.slug` — migration, API, routes `/saison/:troupeSlug/:seasonSlug/event/:eventSlug`, redirect UUID | P1 | — |
| **17.7** | `category` + glossaire catégories par troupe (API) | P1 | ADR 0013 |
| **17.8** | Onglet **Infos** — tag optionnel, autocomplete, aide (pas dans modale spectacle) | P1 | 17.7 |
| **17.9** | Tirage / chances partitionnés par `(saison, equity_tag)` — **impl → 19.8** | P2 | 17.7, **19.6** |
| **17.10** | Stats : filtre multi **groupes de spectacles** (principal + tags) ; retrait bandeau DEPLACEMENT ; export aligné ; lecture legacy `deplacement` sans backfill DB | P2 | 3.6, 17.7, 17.8 ; **19.8** recommandé avant tirage tagué |
| **17.12** | Slug spectacle auto — retirer champ « Identifiant URL » du formulaire | P2 | 17.6 |
| **17.13** | Formulaire spectacle — datepicker + heure/minute Material | P2 | — |
| **17.14** | Infos — type + rôles en modales ; alléger `EventFormDialog` | P2 | 17.8 recommandé |
| **17.15** | Infos — organisateur·ices en modale ; retirer participants du formulaire | P2 | 17.14 recommandé |
| **17.16** | Route admin participants **événement** (breadcrumb, hors dialog) | P1 | 17.11 — fichier story existant |
| **17.17** | Chip organisateur + Promouvoir listes admin | P2 | — — fichier story existant |
| **17.18** | Raccourcis app bar agenda ↔ saison | P1 | 17.1, 12.2 |
| **17.19** | Hub `/accueil` À faire (MVP, agenda API) | P1 | 12.2 ; 17.18 reco. |
| **17.20** | `lastMemberEntryPath` post-login *(optionnel)* | P2 | 17.19 |
| **17.21** | API `GET /me/inbox` (confirmations + actions) | P1 | 6.7, 17.19 |
| **17.22** | Navigation bar M3 membre (3 onglets) | P2 | 17.19 ; 17.21 reco. |
| **17.37** | Détail spectacle — rangée titre + statut hors breadcrumb ; Infos sans titre redondant | P2 | 17.1, chrome alignment | **done** 2026-06-06 |
| **17.41** | Nav shell — onglet **Ma troupe** + `lastVisitedTroupeSlug` | P1 | 17.22, 17.4 | **done** 2026-06-12 |
| **17.42** | Hub troupe — **dashboard collectif** (carte saison, participants, teaser agenda) | P1 | 17.41 | **done** 2026-06-12 |
| **17.43** | Détail spectacle — retrait breadcrumb ; titre inline header ; Infos **Saison** (chips) ; badge statut onglet Équipe | P1 | 17.41 ; parallèle 17.42 possible | **done** 2026-06-12 |
| **17.44** | Hub troupe — mini-chart mois saison *(phase 2)* | P2 | 17.42 | **done** 2026-06-14 |
| **17.26** | ~~Hub troupe — onglets Saisons / Membres~~ — **superseded** par **17.42** (dashboard + roster via workspace) ; idée G-007 partielle | — | voir 17.42 |

**Wave hub membre (2026-05-27) :** livrer **17.18** seul en premier si besoin rapide ; puis **17.19** ; **17.21** avant ou en parallèle de **17.22** ; **17.20** si remember last visit doit inclure `/accueil`. Spec : [_ux-hub-a-faire.md_](_bmad-output/planning-artifacts/ux-hub-a-faire.md).

**Wave univers Ma Troupe (2026-06-10) :** spec normative [_ux-design-ma-troupe-hub.md_](_bmad-output/planning-artifacts/ux-design-ma-troupe-hub.md). **Done** 2026-06-14 — **17.41–17.44** (nav **Ma troupe**, hub dashboard collectif, chrome événement ED1–ED5, mini-chart MT15). **17.45** (done 2026-07-12) : ordre nav **Mes stats · Ma troupe** avant release **v2.4.3**. Distinction : **Mon agenda** = moi cross-troupes ; **Ma troupe** = nous (saison courante). Raccourcis **17.18** conservés sur agenda/saison (PO 2026-06-12).

**DoD phase navigation (17.1–17.5) :** plus de hub `/seasons` ; breadcrumb sur troupe/saison/événement ; admin troupe depuis hub ; lien nom de troupe sur événement → hub.

**Story 17.11** (P1) — aligne le chrome des pages admin Participants / Membres (LIMIT-002) ; fichier story prêt pour dev après **17.5** recommandé.

**DoD phase domaine (17.7–17.10) :** tag persisté (saisie Infos **17.8**) ; tirage respecte compartiments (**19.8**, ex-**17.9**) ; stats filtrables par compartiment(s), sans colonnes DEPLACEMENT dédiées (**17.10**). Migration données `deplacement` → tag : **MIG-4**, pas 17.10.

**UX filtre compartiments (17.10) :** [_bmad-output/planning-artifacts/ux-design-stats-equity-compartment-filter-17-10.md](_bmad-output/planning-artifacts/ux-design-stats-equity-compartment-filter-17-10.md) ; amendement [ux-design-season-historique-statistiques.md](_bmad-output/planning-artifacts/ux-design-season-historique-statistiques.md) (D9).

**DoD polish formulaire (17.12–17.15) :** modale spectacle = noyau planning ; gouvernance (type, rôles, orgas) sur Infos ; participants spectacle hors modale. SCP : [sprint-change-proposal-2026-05-25-epic17-event-form-ux.md](_bmad-output/planning-artifacts/sprint-change-proposal-2026-05-25-epic17-event-form-ux.md).

**UX spec :** [_bmad-output/planning-artifacts/ux-design-journey-league-agenda.md](_bmad-output/planning-artifacts/ux-design-journey-league-agenda.md) (amended 2026-05-25 ; Screen 6 **2026-06-06** — [title row](_bmad-output/planning-artifacts/ux-design-event-detail-title-row-2026-06-06.md), story **17.37** ; **Ma Troupe 2026-06-10** — [ux-design-ma-troupe-hub.md](_bmad-output/planning-artifacts/ux-design-ma-troupe-hub.md), stories **17.41–17.44**).  
**Détail stories :** [_bmad-output/planning-artifacts/epics.md](_bmad-output/planning-artifacts/epics.md) § Epic 17.

---

### Epic 19 — Moteur de tirage pondéré (parité V1, facteurs, formules & politiques)

**Statut PO (2026-06, MAJ pivot Wave D) :** **In progress** — Waves **A–B** [x] ; Wave **C** partielle [x] (**19.8–19.10**) ; **19.11–19.14 parked** (reprise après démo formules). **Sprint actif : Wave D** « Formules administrables — démo E2E » (**19.15→19.21**, voir § ci-dessous). Ne bloque pas **2.1.0** ni **M4**. Détail statuts : `sprint-status.yaml`.

**Added:** 2026-06-04 — SCP [draw weight engine](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-04-epic19-draw-weight-engine.md) ; amendements **(b–c)** formules, politiques par catégorie, choix au tirage.

**Objectif :** Verrouiller parité V1 + golden tests ; pipeline de facteurs ; catalogue **multi-formules** ; **politiques** troupe/saison avec règles **par catégorie de spectacle** ; résolution au niveau **événement** ; choix opérateur **au tirage** si ≥2 formules autorisées (ex. **match** → formule parité genre). **Complète** Epic **6** — ne remplace pas **6.4** / **6.14**.

**Modèle résolution (Wave D) :** `event.category` → règle catégorie dans politique saison (sinon troupe) → sinon `defaultRule` → formule système V1. Pas de politique persistée par événement en MVP.

| Story | Titre | Priorité | Depends |
|-------|-------|----------|---------|
| **19.1** | Spec normative V1 + ADR 0019 | P1 | 6.4, 6.14 |
| **19.2** | Golden tests V1 JS ↔ Kotlin | P1 | 19.1 |
| **19.3** | Fixtures orchestration draw complet | P1 | 19.2 |
| **19.4** | Doc orga/membre — comprendre les cotes | P1 | 19.1 |
| **19.5** | Pipeline `DrawWeightFactor` | P1 | 19.3 |
| **19.6** | `PastParticipationFactor` (= V1) | P1 | 19.5 |
| **19.7** | Breakdown explicabilité par facteur | P2 | 19.6 |
| **19.8** | Durcissement partition `category` (ex-**17.9** done) | P2 | 19.6 |
| **19.9–19.14** | Facteurs optionnels (rejouer, rôle, genre, mix, classe, bénévole) | P2 | 19.6 |
| **19.15** | SPEC/ADR — modèle formules & politiques | P2 | 19.1, 19.5 |
| **19.16** | Persistance formules + défaut système V1 | P2 | 19.15, 19.6 |
| **19.17** | API CRUD formules (admin troupe) | P2 | 19.16 |
| **19.18** | API politiques troupe / saison | P2 | 19.17, 3.5 |
| **19.19** | UI admin — éditeur de formules *(superseded → 19.19a/b/c)* | — | SCP 2026-06-16 |
| **19.19a** | Spec — catalogue params facteurs (malus/bonus) | P2 | 19.15, 19.17 |
| **19.19b** | Runtime — facteurs paramétrés + golden REF-P* | P2 | 19.19a, 19.17 |
| **19.19c** | UI admin — éditeur formules (coefficients) | P2 | 19.19b, 17.2 |
| **19.20** | UI admin — politiques de tirage | P2 | 19.18, 19.19c |
| **19.21** | UI orga — choix formule au tirage | P2 | 19.18, 6.4 |
| **19.22** | Snapshot formule au tirage | P2 | 19.21, 6.14 |

**DoD Wave A (19.1–19.4) :** [x] ADR 0019 ; suite golden CI ; doc cotes ; zéro dérive formulaire vs V1.

**DoD Wave B (19.5–19.7) :** [x] un seul chemin de calcul ; pipeline facteurs ; golden 19.2 vert ; breakdown explicabilité (**19.7**).

**DoD Wave C (19.8–19.14) :** partielle [x] — **19.8–19.10** livrés ; facteurs **off by default** jusqu’à formules Wave D ; **19.11–19.14 parked** (post-démo formules admin).

**DoD Wave D (19.15–19.22) :** catalogue multi-formules ; politique avec règles **par catégorie** ; résolution événement ; sélecteur orga si `CHOICE` ≥2 ; snapshot auditable (**19.22** phase 2 sprint).

**Décisions PO sprint Wave D (2026-06, tranchées) :**

| ID | Sujet | Décision |
|----|--------|----------|
| **OQ-19-01** | Clé résolution politique | **`event.category`** (slug glossaire **17.7**) |
| **OQ-19-02** | Politique MVP sans UI **19.20** | Troupe : **`defaultRule = CHOICE`** + toutes formules publiées ; politique saison optionnelle via API **19.18** |
| **OQ-19-03** | Preview % éditeur (**19.17** AC3) | **Waivable** pour Demo 1 — éditeur sauvegarde seule |
| **OQ-19-04** | Invariant ADR 0019 | **`% affichés = même pipeline que tirage`** dès **19.18** (brancher runtime sur formule persistée) |

**Open questions restantes :** SCP §5b — amendable sans re-ouvrir **6.4** ; règles **par catégorie** avancées (**19.20**) hors MVP sprint.

#### Sprint Epic 19 — Wave D : « Formules administrables — démo E2E »

**Trigger :** **19.10** [x] ; pivot PO — UI formules **avant** nouveaux facteurs **19.11–19.14**.

**Objectif sprint :** démontrer (1) composition de formules en admin à partir des facteurs **déjà codés**, puis (2) choix orga au tirage avec recalcul des %.

**Facteurs exposés dans l’éditeur MVP :** compartiment `category` (**19.8**, toujours actif) ; `past_participation` (**19.6**) ; `immediate_replay` (**19.9**) ; `role_request` (**19.10**). Facteurs **19.11+** masqués « bientôt ».

**Parked (hors sprint) :** **19.11–19.14** — reprise après Demo 2 ; **19.13** reste couplé **Epic 20.6**.

| Phase | Stories | Milestone |
|-------|---------|-----------|
| **Spec + persistance** | **19.15** → **19.16** → **19.17** | Backend formules + seed V1 |
| **Spec params + runtime** | **19.19a** → **19.19b** | Catalogue coefficients + validateur + golden |
| **Demo 1 — admin** | **19.19c** | Éditeur Material 3 — créer/éditer une recette avec coefficients |
| **Demo 2 — orga** | **19.18** → **19.21** | Politique effective + formule par défaut silencieuse ; changement optionnel menu overflow ⋮ ; draw sur pipeline configurée |
| **Phase 2 (hors MVP sprint)** | **19.20**, **19.22** | UI admin politiques par catégorie ; snapshot formule au tirage |

**Ordre de session suggéré (2 stories max / session) :**

1. **19.15** seule — SPEC/DOMAIN + amendement ADR 0019  
2. **19.16** — migration Flyway + formule système V1  
3. **19.17** — API CRUD formules  
4. **19.19a** — catalogue normatif params facteurs (malus/bonus)  
5. **19.19b** — runtime paramétré + golden REF-P* / REF-F09+  
6. **19.19c** — **Demo 1** UI admin (coefficients)  
7. **19.18** — API politiques + runtime draw/`formulaId`  
8. **19.21** — **Demo 2** UI orga formule discrète (overflow ⋮)  

**DoD sprint MVP :** admin crée une formule (ex. V1 + `role_request`) ; orga choisit entre ≥2 formules au tirage ; golden **19.2** vert avec pipeline **DEFAULT** inchangée si formule système V1 ; invariant **OQ-19-04** vérifié sur Dispos + draw.

**Détail stories :** [_bmad-output/planning-artifacts/epics.md](_bmad-output/planning-artifacts/epics.md) § Epic 19.

---

### Epic 20 — Prestige des spectacles (étoiles, stats, lien tirage)

**Added:** 2026-06-05 — SCP [prestige spectacles](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-05-epic20-prestige-spectacles.md) ; source G-009.

**Objectif :** Prestige **optionnel** (1–5 étoiles) sur tout spectacle ; affichage fiche + agenda ; score saison par participant ; malus tirage via **19.13** (2ᵉ critère après nb sélections).

**Règles PO :** null → 0 point ; crédit à validation composition ; JEU 100 %, DECORUM 50 %, bénévole 0 ; formule malus calibrée dans **19.13**.

| Story | Titre | Priorité | Depends |
|-------|-------|----------|---------|
| **20.1** | SPEC + DOMAIN — modèle prestige | P2 | — |
| **20.2** | API — `prestigeStars` événement | P2 | 20.1 |
| **20.3** | UI orga — sélecteur étoiles (formulaire) | P2 | 20.2, 17.13 |
| **20.4** | UI — étoiles fiche Infos | P2 | 20.2 |
| **20.5** | UI — étoiles agenda | P2 | 20.2, 3.3 |
| **20.6** | API — `prestigePointsTotal` participant/saison | P2 | 20.1, 20.2, 3.6 |
| **20.7** | UI — score stats saison | P2 | 20.6, 17.10 |

**DoD Wave 1 (20.1–20.5) :** orga peut renseigner ou laisser vide ; étoiles visibles Infos + agenda ; null = rien affiché.

**DoD Wave 2 (20.6–20.7) :** totaux corrects (mix rôles) en tests ; colonne stats visible.

**Lien Epic 19 :** **19.13** `PrestigeHistoryFactor` — **after 19.6 + 20.6** ; factor off by default.

**Détail stories :** [_bmad-output/planning-artifacts/epics.md](_bmad-output/planning-artifacts/epics.md) § Epic 20.

---

### Epic 22 — Composition flexible pilotée par slots

**Added:** 2026-10-14 — [Sprint Change Proposal — Flexible composition slots](_bmad-output/planning-artifacts/sprint-change-proposal-2026-10-14-flexible-composition-slots.md).

| Story | Outcome | Depends on |
|---|---|---|
| **22.1** | Équipe devient l'unique surface d'édition format + besoins ; Infos devient le résumé lecture seule. | CN-1 safety contract |
| **22.2** | Ajout libre de slot provisoire, choix de rôle, désassignation et suppression structurelle explicite. | 22.1 |
| **22.3** | Application de template sûre : créer manquants, retirer vides, conserver affectés Hors modèle ; mobile focus/scroll. | 22.1, 22.2, CN-1 |
| **22.4** | Retirer l'approche CN-2 et décider CN-3 pour une suppression explicite de slot affecté. | 22.3 |

**Supersession :** CN-2 ne doit pas être intégré comme surface de régularisation autonome. CN-1 reste le garde-fou de préservation/projection, à revalider dans 22.3. `sprint-status.yaml` reste géré uniquement par son synchroniseur.

**Story 22.2 (draft, approval pending):** [_22-2-equipe-edition-libre-slots.md_](_bmad-output/implementation-artifacts/22-2-equipe-edition-libre-slots.md) fixe le provisoire local, les actions distinctes de désassignation et de suppression, et la mutation structurelle atomique proposée. Aucun code de production n'est engagé avant approbation.

**Détail stories :** [_bmad-output/planning-artifacts/epics.md](_bmad-output/planning-artifacts/epics.md) § Epic 22.

---

### Epic 9 — Audit et historique des changements significatifs

**Added:** 2026-06-02 — SCP [iso-V1 MEP scope](_bmad-output/planning-artifacts/sprint-change-proposal-2026-06-02-iso-v1-mep-scope.md).  
**Objectif :** **FR35** — traçabilité horodatée (acteur, sujet si proxy, type d’action, valeurs avant/après) sur les mutations métier sensibles. **MEP = capture backend** ; **UI = post-MEP initial**.

**État actuel (partiel, pré-9.0) :** `recorded_by_user_id` sur dispos proxy (**5.5**, migration V23) ; acteur sur déclin (**6.8**) — **insuffisant** pour FR35 complet (pas de journal unifié, pas de before/after systématique, pas de delete dispo / tirage / validate).

| Story | Titre | Priorité | Phase | Depends |
|-------|-------|----------|-------|---------|
| **9.0** | Capture backend — journal append-only `audit_events` | **P0** | **MEP** | — |
| **9.1** | UI admin/orga — consultation piste audit (scope autorisation) | P1 | Post-MEP | **9.0** |
| **9.2** | UI membre — historique des changements **me concernant** | P2 | Post-MEP | **9.0**, **9.1** reco. |

**Périmètre capture **9.0** (minimum FR35, une entrée par mutation) :**

| Domaine | Actions tracées | Before/after (min.) |
|---------|-----------------|---------------------|
| **Disponibilités** | create, update, **delete** | `status`, `roleKeys`, `comment` |
| **Spectacles / événements** | create, update (tout champ), archive, unarchive | `title`, `slug`, `startsAt`, `location`, `description`, `templateType`, `roleSlots`, `category`, `archived` |
| **Roster saison** | add, update, remove, reinclude | `status`, `displayName`, email, lien user |
| **Roster événement** | add, update, remove ; exclude/include sur roster event | idem + exclusion |
| **Droits troupe** | add, update rôle/statut, deactivate, self-join | `status`, `baselineRole`, `displayName` |
| **Organisateurs** | grant/revoke saison ou événement | délégation (userId) |
| **Composition** | draft publish, validate, unlock, manual assign, lottery draw, slot clear | `lifecycleState`, slot assignments par rôle |
| **Confirmations** | confirm, decline, withdraw (membre + proxy **6.8**) | statut confirmation par slot |
| **Proxy** | dispo (**5.5**), confirmation (**6.8**) | acteur + sujet explicites |

**Corrélation :** toutes les entrées liées à un spectacle partagent **`event_id`** (+ `season_id`, `troupe_id`) — timeline unifiée pour recette et UI **9.1**.

**Chaque entrée :** `occurred_at` (UTC, seconde), `actor_user_id`, `subject_*` (participant / user si pertinent), `action_type`, `scope` (troupe / saison / event ids), `before` / `after` (JSON).

**Points d’accroche code (indicatif) :** `AvailabilityService`, `EventService`, `SeasonParticipantService`, `EventParticipantService`, `EventRosterService`, `TroupeMembershipService`, `OrganizerAccessService`, `CompositionService`, … — **dans** la transaction métier.

**DoD **9.0** (MEP) :** table + service `AuditEventRecorder` ; tests intégration sur au moins **dispo CRUD** + **event create/update** + **season participant remove** + **organizer grant/revoke** + validate compo + confirm/decline ; **pas** d’API GET publique requise pour MEP.

**DoD **9.1** :** route/API filtrée par scope orga/admin ; liste paginée avec acteur, sujet, horodatage, diff lisible.

**DoD **9.2** :** membre voit uniquement les entrées où il est **sujet** ou **acteur** ; admins conservent **9.1**.

**Ordre :** **9.0** → **8.3** (optionnel : audit des envois notif en story séparée post-MEP) → **9.1** → **9.2**.

**Détail stories :** [epics.md](_bmad-output/planning-artifacts/epics.md) § Epic 9.

### Gates

| Gate | Status | Condition |
|------|--------|-----------|
| UX journey (Epic 12) | **Done 2026-05-24** | [ux-design-journey-league-agenda.md](_bmad-output/planning-artifacts/ux-design-journey-league-agenda.md) approuvé |
| **MVP navigation** | **Done 2026-05-25** | **12.1** + **12.2** + **12.5** done |
| **MVP composition** | **Done 2026-05-25** | **6.5** + **6.6** + **6.7** done (minimum) |
| **MVP pilote** | **Done 2026-05-25** | DoD MVP validée (recette `[MVP]` ; admin seul) |
| Post-MVP Epic 13 | Open | Après MVP pilote — priorité produit |
| **Migration staging recette** | **Done 2026-06** | Malice 2025-26 : stats + dispos + compos V1=V2 |
| **Hub / stats reviews** | **Done 2026-06** | **17-28**, **17-29**, **3-20** |
| **MIG-4** | **Done 2026-06** | Import `deplacement` → `category=deplacements` |
| **Annuaire public (4.1)** | **Done 2026-06** | Découvrir sans login ; hub gated membre/admin |
| **Iso-V1 / MEP gate** | **Closed 2026-06-02** | Slice fonctionnelle done — voir `sprint-status.yaml` |
| **V2.0.0 release train** | **Closed** | Code + **E1**/**E2**/**E3** + **OPS-8** ; prod sur `hatcast.app` |
| **V2.1.0 (retours démo)** | **In progress** | Démo commission faite ; implémentation retours presque terminée |
| **M4 cutover gate** | **Deferred** | Après 2.1.0 + accord date ; V1 jusqu’à ~août |
| **Epic 19 (tirage / formules)** | **In progress** | Sprint Wave D **19.15→19.21** ; **19.11–19.14** parked |
| **Domaine prod** | **Live 2026-06-04** | **`https://hatcast.app`** — Cloudflare Registrar + orange proxy → Cloud Run west1 |

### PRD / UX references (V2)

- PRD **FR48–FR52** (agenda, routing, navigation) ; **FR20–FR28** (composition).
- UX : [ux-design-journey-league-agenda.md](_bmad-output/planning-artifacts/ux-design-journey-league-agenda.md) (**amended 2026-05-25**, UX-DR13–21, Epic 17) ; [ux-design-hatcast-v2.md](_bmad-output/planning-artifacts/ux-design-hatcast-v2.md) (onglets événement — dispos, équipe ; complète Screen 6).
- Correct Course stats/déplacements (post-MVP) : [sprint-change-proposal-2026-05-24-league-views-stats-deplacement.md](_bmad-output/planning-artifacts/sprint-change-proposal-2026-05-24-league-views-stats-deplacement.md).

## Proposition — sécurisation des tests Avent avant livraison

**Statut : proposé le 1er novembre 2026, non commencé.** Ce plan découle de la [cartographie des risques et des preuves](_bmad-output/test-artifacts/cartographie-risques-avent-2026-11-01.md), établie sur `d160769d` par analyse statique. Il ne modifie ni les règles produit, ni le tracker des stories, ni les autorisations de release. Les étapes A et B peuvent avancer en parallèle ; C dépend de B, puis D rassemble les preuves sur le candidat. Les scénarios prioritaires sont les risques P0 de la cartographie ; les P1 sont à couvrir avant livraison ou à soumettre à un arbitrage explicite.

| Ordre | Action | Résultat vérifiable |
|---|---|---|
| **A — Rendre les tests existants visibles en CI** | Vérifier les workflows et protections réellement actifs ; faire exécuter les tests Angular pertinents et les tests PostgreSQL Avent sur une base jetable locale, si aucune exécution équivalente ne les couvre déjà. Préserver les suites API et Playwright existantes ; inspecter aussi la sélection des tests d'isolation, motion et service worker. | Rapports attachés au SHA : suites et nombres de tests exécutés, échecs, skips et retries visibles ; aucun succès attribué à une sélection vide ; une régression pertinente fait échouer le contrôle concerné. |
| **B — Préparer une recette automatisée isolée** | Préparer des comptes et quiz fictifs, une base isolée, une vraie API membre et une heure serveur maîtrisée. Vérifier les possibilités existantes avant tout changement ; si une nouvelle injection d'horloge est nécessaire, la limiter à l'environnement de test et prouver que production ignore/refuse toute simulation. Prévoir des contextes navigateur séparés et un état reproductible. | Un test peut fixer l'heure de Paris, avancer au lendemain et distinguer deux membres et deux appareils, sans commande de test exposée en production ni modification de données réelles. Le parcours exercé utilise l'API membre ordinaire. |
| **C1 — Histoires P0 de bout en bout** | Depuis la navigation membre : (1) fermeture, retour même jour sur deux appareils, autre membre, accès volontaire et lendemain ; (2) première découverte interrompue puis achevée ; (3) réponse, avant/après minuit, révélation effectivement affichée puis retour sur l'autre appareil ; (4) double confirmation et réponse réseau perdue, avec réconciliation. | Chaque histoire vérifie écrans et état persistant via vraie API/base, avec assertions positives et négatives ; échec si ouverture, révélation, confidentialité ou réponse unique est incorrecte. Les interruptions avant affichage et l'acquittement incertain sont distingués d'un affichage confirmé. |
| **C2 — Compléter les risques métier et API** | Confronter d'abord les tests existants aux risques : plusieurs jours sautés et non-joueur ; résultat révélable le plus récent ; 24/25 décembre et 15 janvier ; score, série et réponse tardive ; accès et payloads de deux membres ; concurrence et refus des commandes de test. Ajouter les cas réellement manquants au niveau métier/API ou PostgreSQL approprié. | Assertions sur les limites exactes à Paris, les données retournées et les transactions ; aucun indice avant révélation ; zéro point pour les réponses tardives ; protections de production et isolation testées. Ne pas compter un test du seul parcours opérateur comme preuve du parcours membre. |
| **D — Recette et décision sur candidat** | Exécuter les suites retenues sur le SHA candidat, relever échecs/skips/retries et traiter BUG-062 ; contrôler le catalogue validé et les portraits sur l'environnement cible ; effectuer une recette mobile/PWA, clavier, zoom, mouvement réduit et parcours multi-appareils. Identifier la révision réellement servie et conserver les résultats. | Dossier de preuves reliant SHA, environnements, suites, résultats et recette humaine ; tous les P0 passent, aucun échec critique non résolu, P1 manquants et risque résiduel explicitement arbitrés avant décision. Une preuve manquante est « non vérifié », jamais « réussi ». |

Les contenus privés restent hors dépôt ; seules des données fictives servent aux tests automatisés. La promotion des quiz validés reste distincte des réponses et de l'état de jeu. Ce plan ne lance ni synchronisation de données, ni déploiement.

### Organisation des tests et retrait éventuel de l'Avent

L'Avent est une animation temporaire. Concevoir les ajouts de A à C pour qu'ils puissent être identifiés, exécutés et retirés avec la fonctionnalité, sans prévoir sa suppression automatique ni en fixer la date. Maintenir les protections complètes tant que l'Avent est présent et accessible.

- **Périmètre identifiable** : regrouper les scénarios, jeux de données fictifs, préparations d'horloge et utilitaires propres à l'Avent sous des chemins ou projets clairement nommés ; réutiliser les conventions déjà présentes plutôt que disperser des conditions Avent dans les suites générales. Documenter une commande et une sélection CI explicites par niveau, ainsi que les dépendances et les fichiers concernés.
- **Frontières partagées** : laisser dans les suites HatCast les tests des capacités générales (authentification, navigation, stockage, PWA) ; isoler les assertions et scénarios propres à l'Avent. Tester l'interaction entre l'entrée membre et l'Avent sans rendre les tests généraux tributaires des données ou de l'horloge Avent.
- **Exécution et coût** : mesurer durée et sélection réelle par suite et par CI. Une sélection ciblée doit rester non vide et justifiée ; le regroupement ne réduit pas les contrôles requis sur les changements qui peuvent affecter l'Avent. Garder les tests rapides distincts des parcours intégrés plus coûteux et conserver les gates de release applicables.
- **Retrait futur explicite** : conserver un inventaire des suites, fixtures, commandes, jobs, protections et dépendances Avent pour faciliter une suppression cohérente lorsque celle-ci sera demandée. À ce moment-là, décider séparément du traitement et de la conservation des données, migrations et contenus privés ; ne pas déduire une autorisation de suppression de ce plan. Vérifier que les tests généraux nécessaires restent actifs et que la CI ne signale pas un succès sur une suite vide.

## Refonte de la direction artistique Advent Quiz

La DA du kit du 30 octobre est approuvée. Les [contrats UX](./_bmad-output/planning-artifacts/ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md), l'[architecture Avent](./_bmad-output/planning-artifacts/architecture/architecture-hatcast-avent-2026-10-29/ARCHITECTURE-SPINE.md), l'[Epic 25](./_bmad-output/planning-artifacts/hatcast-avent/epics.md) et le [plan de tests](./_bmad-output/test-artifacts/test-design-advent-visual-isolation.md) portent les décisions et vérifications. La 25.1 et la 25.2 sont terminées ; leur reprise visuelle ne réécrit pas leur historique ni leurs comportements.

1. **Inventorier et réconcilier** : confronter les écrans et états réellement implémentés, le replay personnel de test 25.2, les stories futures et le kit ; distinguer les illustrations d'intention des fonctionnalités prévues.
2. **Fixer le contrat durable** : finaliser les rôles de tokens, typographies, composants et états, responsive, illustrations, règles de confidentialité et frontière d'isolation ; mettre à jour l'architecture, la spec et la cartographie des stories sans changer les règles métier.
3. **Compléter le socle isolé** : rendre les styles et primitives propres à l'Avent réutilisables, sans modification de l'identité HatCast ni exposition d'images protégées. Vérifier les styles et overlays hors racine si utilisés.
4. **Aligner l'existant** : adapter découverte et cadeau (25.1), question, confirmation et tous les états y compris replay personnel (25.2) ; respecter les mécanismes d'accès, de focus, de simulation, de réconciliation et de confidentialité existants.
5. **Préparer les futures stories** : pour 25.2a et 25.3–25.6, ajouter des critères visuels et d'isolation adaptés aux seuls écrans qu'elles prévoient ; 25.7 et 25.9 n'acquièrent aucun écran sur la foi des maquettes.
6. **Vérifier et transmettre** : tests unitaires et navigateur, comportement et non-divulgation, contraste, clavier et mouvement réduit, 320/375/390/430 px, tablette et desktop ; comparaison visuelle de l'Avent aux références et d'un écran HatCast avant/après. Garder les captures et résultats reproductibles et signaler toute limite.

**Routage BMAD vérifié dans le catalogue installé :** `bmad-ux` pour les contrats visuels et d’expérience ; `bmad-architecture` pour AD-7 ; `bmad-spec` pour les contrats fonctionnels ; `bmad-create-epics-and-stories` pour les critères des stories ; `bmad-sprint-planning` pour la validation du suivi et les nouvelles entrées ; `bmad-testarch-test-design` pour les risques ; `bmad-build` pour la réalisation et sa revue. L’architecture, les stories, le sprint planning et build sont les étapes requises du catalogue ; UX, spec et test design sont mobilisés ici selon le besoin. Une présence de fichier ne prouve pas à elle seule la finalisation de son workflow.

La planification détaillée et les statuts utilisent le contrôleur prévu : ne pas éditer manuellement le tracker ni modifier les entrées historiques hors périmètre. Les tests et la réalisation progressent par surface réellement disponible, sans ajouter de partage, de compte à rebours ou de fin au 24 décembre issus de l'illustration.

## Avent — préparation des quiz en base

À planifier après la correction de trajectoire approuvée : définir la procédure de préparation et de transfert des seuls quiz entre les bases distinctes, puis adapter l’application et vérifier l’isolation, les parcours de réponse et de révélation et les protections de confidentialité. Préserver l’historique des stories 25.1, 25.2, 25.2a et 25.3 ainsi que le travail non committé du catalogue. Le mécanisme de transfert et les éventuelles migrations restent à préciser avant mise en œuvre ; aucune opération sur les données de production n’est autorisée par ce plan.

- **Epic 23 — story 23.16 :** explorer puis livrer les vignettes dans les cartes Accueil et Mon agenda selon la variante A validée. À développer dans un worktree dédié ; vérifier au démarrage l'état du correctif du mois `032f3679` et préserver son résultat s'il a été intégré. Aucune dépendance d'ordre imposée avec 23.13–23.15.
