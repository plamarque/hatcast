---
feature_branch: feat/release-a0-finalisation
baseline_commit: 54341314b4a2c609a209fd9ed3b35d2baf960059
---

# Story A0 — Manifeste de release V2 et préflight des preuves

Status: review

## Story

En tant qu’opérateur de release HatCast, je veux rattacher les preuves au candidat final et à la révision réellement servie en staging, afin de savoir si les contrôles requis sont valides et de mesurer le coût du cycle de release.

## Contrat du manifeste

Une fiche durable par release sur la branche Git de preuves dédiée, commune à toutes les releases et distincte de `v2` et `staging-v2`. Les rapports détaillés restent dans GitHub Actions. Le tableau définit le contenu attendu. Le contrôleur utilise localement la branche release-evidence et le schéma JSON v1 validé.

| Bloc | Contenu attendu |
| --- | --- |
| Identité | Version du schéma, identifiant stable de la fiche et version de l’enregistrement. SHA, version et révision réellement servis en production au départ, référence du delta cumulé, SHA final avec version et notes, version cible et référence RC. |
| Artefacts et environnements | Identité du build, digest d’image, service, environnement et révision Cloud Run pour staging et production, liés au candidat. Une observation manquante ou encore attendue est explicite. |
| Contrat de vérification | Référence versionnée du contrat, contrôles requis ou hors périmètre, workflows, suites, projets, assertions, environnement, identifiants des entrées pertinentes et des fixtures sans données sensibles. |
| Preuves automatisées | Contrôle associé, SHA testé, workflow, identifiant et URL du run, tentative, couverture réellement exécutée, résultats et motifs. En staging, révisions servies avant et après et preuve de continuité de la même occupation. Historique des tentatives, skips, annulations et résultats partiels. |
| Recette et décisions | SHA et révision de la recette, rôle et fixture, actions et résultat attendu/observé, persistance vérifiée lorsque requise, contexte appareil si pertinent. Auteur, date, périmètre et motif pour l’autorisation de release, la recette, les dérogations et l’autorisation de production. |
| Chronologie | Début et fin des étapes, temps d’exécution et d’attente identifiés, relances et incidents. Les durées parallèles sont visibles séparément du temps écoulé. |

## Acceptance Criteria

1. **Given** un candidat final figé, **when** le contrôleur crée sa fiche, **then** celle-ci lie la production effectivement servie, le delta cumulé, le SHA final, la version et le RC. Un nouveau commit sur `v2` ne change pas cette identité. Les observations staging et production peuvent être ajoutées lorsqu’elles deviennent disponibles. [PLAN A0, AD-1, AD-3]
2. **Given** un contrôle déclaré, **when** le contrôleur rattache une exécution Actions, **then** il vérifie SHA, workflow, tentative, sélection exécutée et entrées pertinentes. Une correspondance ambiguë ou un détail inaccessible produit un diagnostic de preuve manquante. Les rapports restent dans Actions. Le contrôleur conserve les tentatives et distingue `pass`, `failed`, `blocked` et `waived`. Un skip, une annulation ou une réussite après relance ne vaut pas réussite complète au premier passage. [AD-3, AD-4, contrat de vérification]
3. **Given** deux mises à jour concurrentes, **when** la première avance la branche de preuves, **then** la seconde est rejetée. Le contrôleur relit l’état avant tout nouvel essai. Une décision humaine conflictuelle requiert une nouvelle résolution explicite. [AD-3, contrat de vérification]
4. **Given** une fiche complète, **when** le préflight de promotion est exercé en lecture seule, **then** il explique, contrôle par contrôle, si la preuve est recevable. Il refuse un SHA différent, une preuve obligatoire absente ou inaccessible, une couverture insuffisante, des entrées incompatibles ou un résultat dont la validité ne peut être établie. Une dérogation reste identifiable et requiert l’autorité prévue par le contrat. La disponibilité des artefacts Actions et la validité des preuves sont évaluées séparément. [PLAN A0, AD-2, AD-4]
5. **Given** des preuves de staging et une recette humaine, **when** le préflight vérifie le staging courant, **then** il établit le lien candidat → build → digest → révision effectivement servie et vérifie que les preuves et la recette se rapportent à cette révision. Si le staging a été remplacé, si la continuité d’occupation est indémontrable ou si le trafic servi est ambigu, le verdict est bloquant. Le hash de `version.txt` est une observation à recouper. [AD-2, AD-4, AD-7]
6. **Given** des résultats recevables, **when** le préflight rend son verdict, **then** il distingue l’état des preuves, l’acceptation humaine du staging et la décision explicite de production. Il permet de lire la durée écoulée du cycle et les attentes connues sans cumuler des travaux parallèles. [PLAN A0, AD-2, AD-3]

**UI : N/A** — Scripts, intégrations CI en lecture et documentation opérateur.

## Tasks / Subtasks

- [x] **AC 1–3** — Écrire le schéma versionné et deux exemples fictifs, un candidat préparé et un candidat avec preuves. Choisir le format, la convention de nommage et les champs requis par phase. Vérifier la lisibilité et l’absence de secrets.
- [x] **AC 2, 4–5** — Inventorier ce que les workflows exposent aujourd’hui, y compris les détails de runs réussis et les preuves de révision servie. Identifier les champs réellement vérifiables et les preuves à rendre accessibles.
- [x] **AC 1–3** — Spécifier puis mettre en œuvre les mises à jour du contrôleur par avance non forcée. Tester l’échec sur avance concurrente et la reprise avec relecture dans un dépôt de test.
- [x] **AC 2, 4–6** — Exercer le préflight en mode lecture seule avec des preuves représentatives. Tester la fiche valide, le mauvais SHA, la couverture partielle, l’expiration ou la perte d’accès, les statuts et relances, la divergence d’image, le changement de staging et l’absence de décision humaine.
- [x] **AC 4–6** — Inventorier les chemins de promotion réels et leurs protections externes, dont pushes, tags et déclenchements manuels. Documenter ceux qui resteraient sans contrôle effectif avant activation. Vérifier les réglages réels de rétention Actions et les surcharges par artefact.

## Dev Notes

- **Point de départ** — [PLAN A0](../../PLAN.md#volet-a--mêmes-preuves-sur-le-candidat-final-moins-de-répétitions), [audit de la chaîne](../../docs/v2/technical/RELEASE_CHAIN_AUDIT_2026-10-23.md), [architecture AD-1 à AD-7](../specs/spec-release-delivery/ARCHITECTURE-SPINE.md) et [contrat des preuves](../specs/spec-release-delivery/verification-contract.md).
- **Entrées existantes** — [T1](../../.github/workflows/e2e-smoke.yml), [déploiement Cloud Run](../../.github/workflows/deploy-v2-cloud-run.yml), [promotion staging](../../scripts/v2/promote-to-staging.sh) et [promotion production](../../scripts/v2/promote-tag-to-prod.sh). Distinguer une source consultée d’une source qui établit réellement la preuve.
- **Décisions ouvertes** — Q-1 pour le schéma, les permissions et la vérifiabilité des sources. Q-3 pour les dispositions précises des retries, skips et dérogations. Q-5 pour la preuve de continuité staging et l’application effective aux chemins de promotion. Un contrôle requis dont la preuve est indéterminée reste bloqué dans le préflight.
- **Périmètre du cadrage** — Le premier livrable à valider est le schéma et ses exemples. Le préflight A0 est exercé en observation. L’activation d’une porte de promotion relève d’une décision distincte. Le cycle staging unique relève d’A1, le remplacement des préflights locaux d’A2 et le chevauchement build/tests d’A3.

## Dev Agent Record

### Finalisation locale du 22 décembre 2026

Le schéma v1 et les exemples du 6 décembre ont été repris depuis v2. Le contrôleur valide la fiche, fige le candidat, conserve les tentatives et rejette une écriture concurrente. La vérification sépare les résultats automatisés, la recette enregistrée et les décisions. L’autorité des décisions reste vérifiée par l’opérateur. A0 est en observation.

Patrice a validé la répartition des dix cas ignorés, la comparaison de la saison après les tests et la vérification réelle à la prochaine release. [Procédure et protections externes](release-a0-manifest/README.md#reprise-du-22-décembre-2026).

- [Run staging du 21 décembre](https://github.com/plamarque/hatcast/actions/runs/50701081726) relu via GitHub. Les trois cas ignorés sur staging ont réussi en T1. Les trois rappels isolés, la version de Gradle et la référence complète de la saison manquent sur cet ancien candidat. Les quatre cas de migration sont réservés au workflow de migration.
- Tests locaux du manifeste, des écritures concurrentes, du préflight, des données et de Cloud Run. Les trois rappels et trois connexions ont réussi en isolation avec simulation des envois. PostgreSQL 16 a détecté une modification liée à un événement et ignoré une modification hors saison.
- La preuve de bout en bout avec les nouveaux collecteurs est prévue au [prochain RC](../../docs/v2/technical/DEPLOYMENT_WORKFLOW.md#contrôle-a0-à-la-prochaine-release-staging). L’activation d’un blocage et le cycle unique A1 demandent une décision distincte.

### Suivi après la release 2.12.1

La release réelle a confirmé les preuves automatisées et les accords. Le diagnostic prend maintenant en compte la dérogation C5 et accepte l'examen d'une campagne distincte, en conservant son statut attribué par l'opérateur. L'authentification indépendante de la campagne de migration et de sa correspondance aux contrôles requis demeure ouverte. Le constat historique ne vaut pas exécution Actions.

### Preuve de migration Actions

Le workflow historique a été adapté pour attribuer ses quatre contrôles au candidat et exporter leurs résultats filtrés avec les observations staging. Le préflight vérifie l'identité de la tentative, les fichiers et versions résolues, le périmètre et la continuité. Le RC2 2.12.1 conserve la preuve séparée d'origine.

### Essai réel du 24 décembre 2026

Un candidat expérimental fondé sur le RC2 et contenant les collecteurs A0 a été déployé en préproduction, sans créer de release ni déployer en production. La [première campagne de migration](https://github.com/plamarque/hatcast/actions/runs/51537548846) a révélé des tests historiques à aligner ; elle reste consignée comme échec. La [campagne corrigée](https://github.com/plamarque/hatcast/actions/runs/51564045956) réussit ses quatre parcours et le contrôle structurel sans relance. Le préflight authentifie la campagne, son candidat, ses entrées et la continuité de la révision de préproduction.

Le [déploiement 51559091171](https://github.com/plamarque/hatcast/actions/runs/51559091171) a produit des preuves T1 et migration recevables ; E1 a été correctement bloqué parce qu'un parcours agenda a nécessité une relance automatique (BUG-265). La saison observée après les tests correspondait à son état lors du préflight. Cet essai n'enregistre ni recette humaine ni décision de production pour le candidat expérimental. La dérogation historique du RC2 reste liée à la release réelle, sans être reportée sur l'essai.

Une nouvelle campagne sur le même candidat `5947b616` a ensuite été menée : [déploiement et suites T1/E1](https://github.com/plamarque/hatcast/actions/runs/51567494716), puis [migration](https://github.com/plamarque/hatcast/actions/runs/51580055081). Le contrôle de santé a tardé à répondre avant de se rétablir (BUG-266). Le préflight en observation a rendu `pass` pour les trois contrôles automatisés : sélection, résultats sans relance, identité du candidat, image, révision, continuité et état actuel de la saison vérifiés. Les sélections T1/E1 ont été comparées au contrat approuvé du RC2 ; les entrées de migration et le workflow réellement appelé ont été contrôlés.

Le [rapport du préflight expérimental](release-a0-manifest/observation-experimentale-2026-12-24.json) conserve le résultat et les références des preuves ; les rapports détaillés restent sur Actions. Cette validation confirme le fonctionnement technique d'A0 en conditions réelles. Elle ne constitue pas l'acceptation humaine ni l'autorisation de production du candidat expérimental ; aucun de ces accords n'a été inventé. A0 reste en observation : l'activation d'un blocage de promotion relève d'une décision distincte.
