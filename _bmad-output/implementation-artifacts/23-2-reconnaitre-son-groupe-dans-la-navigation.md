---
feature_branch: feat/23-2-reconnaitre-son-groupe-dans-la-navigation
baseline_commit: 922cc75e
---

# Story 23.2 : Reconnaître son groupe dans la navigation

Status: done

## Logos par thème

**Recette vidéo validée par Patrice le 26 décembre 2026.** Chromium mobile 414 × 896, pile hors ligne, troupe de recette La Malice. Vidéo de 18,32 s conservée hors dépôt dans `/private/tmp/La-Malice-themes.mp4`.

- À 3,56 s, sélection du PNG noir original pour le thème clair. À 4,55 s, sélection de la version bleue transparente validée pour le thème sombre. À 6,15 s, confirmation de l’enregistrement.
- À 12 s, passage au sombre, retour au clair à 14,5 s puis au sombre à 16,5 s. Le menu reste ouvert. Le logo change dans l’en-tête, la barre et le menu.
- Les deux fichiers servis par l’API sont identiques aux fichiers envoyés. Aucune navigation du cadre principal pendant les bascules. Migration V126 appliquée sur la base de recette. 125 tests Angular et 7 tests API réussis.
- Clôture locale autorisée par Patrice. Le logo bleu reste à téléverser en production après déploiement.

Patrice a validé le 26 décembre 2026 le logo noir sur fond clair et le bleu sur fond sombre. Les aperçus utilisaient une simulation locale. La réalisation s’applique à toutes les troupes.

- Dans Paramètres → Général → Identité du groupe, un administrateur choisit ou supprime chaque image séparément. Les deux aperçus suivent leur thème respectif. Chaque fichier conserve les formats et la limite de 2 Mo.
- Le logo existant devient la version claire. Avec une seule version, les deux thèmes utilisent ce fichier. Le changement de préférence système actualise la navigation, le menu, les cartes, le hub et les fils d’Ariane.
- V126 ajoute les références de la version sombre. Les deux fichiers sont conservés dans le stockage durable V125. Chaque opération est transactionnelle. En cas d’échec du second envoi, le premier reste enregistré et le dialogue permet de réessayer.
- Revue Material 3 effectuée sur les contrôles du dialogue, les aperçus, les couleurs du thème et les libellés. Les tests ciblés couvrent le dialogue, la navigation et les accès publics et membres. Le statut historique de la story reste conservé.


## Correctif du 26 décembre 2026 — visibilité et durabilité du logo

Retour de Patrice après la première validation, suivi dans [BUG-289](../../ISSUES.md). Les preuves précédentes restent valables pour leur version.

- **AC complémentaire 1** — Logo seul de 52 px sur mobile et ordinateur, proportions et transparence du fichier conservées. Le nom accessible et le repli restent disponibles.
- **AC complémentaire 2** — La première entrée du menu affiche le logo de la troupe. En cas d’échec, l’icône générique reste disponible.
- **AC complémentaire 3** — Les nouveaux logos sont stockés en PostgreSQL dans la transaction de mise à jour de la troupe. La lecture des anciens fichiers locaux reste possible lorsqu’ils existent. Un fichier déjà perdu doit être téléversé à nouveau.
- **Vérifications automatisées** — 40 tests `MemberNav` et 5 tests d’intégration `TroupeLogoIntegrationTest` réussis. La transparence d’un fichier source opaque ne peut pas être restaurée par CSS.
- **Revue M3** — Navigation et menu Material conservés, image décorative, nom accessible et cibles existantes conservés. Aucun changement de thème.
- **Recette vidéo locale** — Les premières prises utilisaient un dessin de substitution et sont retirées comme preuve. Les prises corrigées utilisent le PNG original fourni par Patrice, sans transformation. L’API restitue des octets identiques au fichier envoyé. Chromium sombre, mobile 390 × 844 et ordinateur 1200 × 850. Prises dans `/private/tmp/hatcast-logo-proof-original/mobile.mp4` et `/private/tmp/hatcast-logo-proof-original/desktop.mp4` (fichiers temporaires hors dépôt). À 0,8 s, logo dans la navigation. À 2,4 s, logo dans la première entrée du menu. Après rechargement, menu rouvert vers 6,6 s avec logo visible. Aucun rectangle opaque ni rognage visible. La partie noire du logo manque de contraste sur fond sombre, surtout sur mobile. Les vidéos sont sans audio. La persistance en base est vérifiée par le test API, le redémarrage de l’API n’a pas été filmé. Cette prise a précédé la validation des deux variantes.
- **Fichiers** — `member-nav`, `TroupeLogoService`, `TroupeLogoFiles`, migration V125, tests associés, `ARCH.md`, `SPEC.md`, contrat de navigation et `ISSUES.md`.

Le correctif est validé avec la recette des deux thèmes. La story 23.2 reste `done`.

## Essai du 26 décembre 2026

Patrice souhaite essayer le logo seul dans la navigation. Cet amendement remplace le critère 1 et précise le critère 2 pour le bouton du menu de troupe. La décision du 21 décembre et les preuves de la livraison initiale sont conservées ci-dessous.

- **Avec logo** — Sur mobile et ordinateur, seul le logo centré de 28 px apparaît. Le nom complet figure dans le libellé accessible, l’infobulle et la première entrée du menu.
- **Sans logo ou en cas d’erreur** — L’icône et le nom réapparaissent sur les deux supports. Le nom peut occuper deux lignes.
- **Vérification** — 39 tests de `MemberNav` réussis, notamment le repli, le changement de troupe, l’ordre et l’état actif des boutons. Depuis `apps/web`, exécuter `NODE_OPTIONS=--no-experimental-webstorage npm exec -- ng test --watch=false --include=src/app/shared/member-nav/member-nav.spec.ts` avec Node 26.
- **Material 3** — Composants existants, thème, libellé accessible et navigation clavier vérifiés dans le code et les tests. Dialogues et formulaires hors périmètre. Cibles mesurées à 97,5 × 71 px sur mobile et 72 × 72 px sur ordinateur.
- **Validation du 26 décembre 2026** — Patrice a validé les deux vidéos de recette Chromium en thème sombre, mobile 390 × 844 et ordinateur 1200 × 850. Parcours local avec La Malice (logo seul) puis Les Improbots (icône et nom), menu ouvert et retour à Mon agenda. Vérification visuelle sur ces deux formats.

## Story

En tant que **membre de plusieurs groupes**, je veux **voir l’identité du groupe auquel mène le menu**, afin de **naviguer vers le bon groupe, sa saison et ses statistiques en confiance**.

## Acceptance Criteria

1. Le déclencheur du menu de groupe affiche le nom et le logo ou l’icône du groupe accessible résolu, avec un nom accessible explicite.
2. En l’absence de logo ou si son chargement échoue, l’icône de groupe conserve un repère visuel et son nom reste lisible sur mobile. Les contrôles restent utilisables. Le nom complet est accessible, y compris si un nom exceptionnellement long doit être tronqué.
3. Les trois destinations du menu (nom du groupe, titre de la saison, « Statistiques ») partagent un même contexte autorisé et respectent les droits existants.
4. Après un changement de groupe, le déclencheur et les destinations suivent le nouveau contexte autorisé sans exposer de données du groupe précédent.
5. En cas de chargement, d’échec ou de saison indisponible, afficher un état adapté, désactiver les destinations non résolues et permettre un nouvel essai. Aucun contexte périmé ou non autorisé ne fournit de destination. La liste « Mes troupes » reste le repli en l’absence confirmée de groupe accessible.
6. Dans une vue multigroupe, chaque événement conserve son propre contexte de groupe autorisé pour son affichage et son ouverture, indépendamment de la mémoire de navigation.

**Source :** [Epic 23, story 23.2](../planning-artifacts/association-groups/epics.md#story-232--reconnaître-son-groupe-dans-la-navigation) ; CAP-2, AD-10, AD-14, UX-DR11.

## Acceptance Criteria — Material 3 (UI)

- **M3-1.** Réutiliser la navigation Material existante (`mat-tab-link`, `mat-list-item`, `mat-menu`) et les primitives d’icônes existantes. Conserver clavier, focus et fermeture standard du menu.
- **M3-2.** Conserver les couleurs, états et surfaces du thème `--mat-sys-*`. Le logo est une image décorative associée au nom du groupe. Aucune modification du thème global.
- **M3-3.** Vérifier les cibles ≥ 48 × 48 dp, la lisibilité à partir de 320 px et jusqu’à 480 px, les noms longs, le logo absent ou en échec, et le nom accessible français complet sur chaque déclencheur.
- **M3-4.** Garder les quatre destinations de la barre basse actuelle et leur équivalent dans le rail dès 840 px, selon le [contrat de navigation membre](../planning-artifacts/ux-hub-a-faire.md). Respecter les app bars des pages.
- **M3-5.** Vérifier la [checklist M3 HatCast](../../docs/v2/technical/FRONTEND_UI.md) en clair et sombre, sur mobile et desktop, et documenter les éventuelles dérogations.

## Tasks / Subtasks

- [x] Valider la maquette avec le PO (AC 1–2, M3-1–4).
- [x] Faire évoluer le déclencheur mobile et desktop, la gestion d’erreur d’image et les états accessibles (AC 1–2, 5, M3-1–4).
- [x] Réutiliser et sécuriser la résolution du menu aux changements de visite et de compte, y compris les réponses asynchrones et les erreurs (AC 3–5).
- [x] Vérifier les liens groupe/saison/statistiques et l’indépendance du contexte route de chaque événement multigroupe (AC 3–6).
- [x] Mettre à jour le contrat de navigation concerné pour le nouveau déclencheur. Exécuter `npm run test -w @hatcast/web`, les vérifications ciblées et la recette vidéo locale sur la pile hors ligne (AC 1–6, M3-1–5).

## Dev Notes

### Product and UX rules

- Direction validée par Patrice le 21 décembre 2026 : logo de taille comparable aux autres pictogrammes et nom en dessous, sur deux lignes si nécessaire. Même déclencheur dans le rail. Menu à trois destinations existant.
- Le [contrat du menu](../specs/spec-member-troupe-navigation/navigation-contract.md) définit déjà la résolution de la paire troupe-saison et les cas de repli. La story amende le déclencheur générique « Ma troupe » dans ce contrat, conformément à l’epic et à l’intention du PO.
- Réutiliser `MemberTroupeMenuService` (`apps/web/src/app/core/navigation/member-troupe-menu.service.ts`), actuellement rafraîchi à l’ouverture, pour fournir l’identité dès l’affichage du shell. Vérifier la synchronisation avec les visites effectivement résolues et le changement de compte, ainsi que l’invalidation des cibles pendant une nouvelle résolution.
- `MemberNav` (`apps/web/src/app/shared/member-nav/`) porte les deux variantes. `TroupeListItem.logoUrl` est déjà disponible, et `shared/troupe-card` possède un exemple de gestion de logo en échec.
- `TroupeHub` et `SeasonHome` mémorisent la visite après résolution. Le détail événement résout sa propre saison avec `TroupeSeasonResolverService` depuis les slugs de la route. Vérifier que l’origine multigroupe reste indépendante du dernier groupe mémorisé.
- Le menu collectif et « Mes stats » personnelles ont des fonctions distinctes dans le contrat existant.

### Frontend implementation guardrails

| Concern | Action |
|---|---|
| Material | Réutiliser les contrôles du shell |
| Tokens | `--mat-sys-*` |
| Contexte | Une paire groupe-saison par résolution, autorisation conservée |
| Accessibilité | Nom explicite, image décorative, focus, cibles tactiles |

### Explicit non-goals

- Refonte lexicale globale (23.1 et 23.9), nouveau sélecteur ou changement des routes et permissions.

### Dependencies

| Story | Status | Relationship |
|---|---|---|
| 17.41 | done | Navigation membre et mémoire de troupe déjà disponibles |

## Dev Agent Record

### Completion Notes List

- Base `922cc75e`, worktree Codex dédié, branche story créée et bootstrap BMAD 6.12.0 vérifié.
- Maquette mobile et desktop validée par Patrice.
- Le shell affiche l’identité de `MemberTroupeMenuService` dès son montage. Les écritures des mémoires de visite déclenchent une nouvelle résolution après visite/saison effectivement résolue, y compris sans changement de route. Le changement de session remet à zéro le snapshot et invalide les réponses en vol. L’ouverture du menu revalide les destinations.
- Repli sur l’icône de groupe pour un logo absent ou en erreur. Le nom utilise jusqu’à deux lignes et reste intégral dans le libellé accessible et l’attribut title. Les trois entrées du menu partagent toujours la même paire autorisée ; les entrées indisponibles n’ont pas de lien. Le déclencheur indique « Indisponible » si le groupe ne peut pas être revalidé.
- Tests Angular complets : 210 fichiers, 2 493 tests réussis après relance avec deux workers (premier lancement concurrent : délais d’attente). Après ajout du cas de changement de session, les cinq suites ciblées totalisent 92 tests réussis. Build Angular de la pile locale réussi.
- Recette Chromium sur la stack `start-dev.sh --offline --no-tailscale` du worktree (front 20072, API 20073), base H2 locale et compte seed. La Malice et Les Improvisateurs du mercredi sont des groupes de recette créés dans cette base. Mobile 393 × 851 : identité, navigation vers la saison, statistiques, retour groupe, passage à Les Improbots (repli sans logo, menu cohérent). Desktop 1200 × 850 : événement Les Improbots ouvert depuis l’agenda avec La Malice mémorisée, groupe et saison propres visibles dans les infos, navigation saison/statistiques, passage au groupe à nom long sans saison (deux destinations désactivées). Les vidéos présentent ces parcours réels.
- Vérifications complémentaires Chromium en thème sombre à 320 px : logo indisponible simulé, erreur 503 temporaire du contexte, entrées sans lien pendant l’échec, reprise en rouvrant le menu, nom long et absence de débordement horizontal. Les droits invités et l’absence de groupe sont couverts par les tests de résolution existants.
- Checklist M3 : `mat-tab-link`, `mat-list-item` et `mat-menu` réutilisés ; tokens existants, clavier/focus et libellé français ; rail à 840 px ; cibles mesurées 80 × 71 px à 320 px et 72 × 72 px sur le rail ; logo décoratif, texte complet accessible et deux lignes pour les longs noms. Aucun écart volontaire. Contrôles en clair et sombre sur Chromium ; recette mobile en émulation.
- Patrice a validé les recettes vidéo mobile et desktop et autorisé la clôture locale dans le fil de la story.

### File List

- `_bmad-output/implementation-artifacts/23-2-reconnaitre-son-groupe-dans-la-navigation.md`
- `_bmad-output/implementation-artifacts/sprint-status.yaml`
- `SPEC.md`, `_bmad-output/specs/spec-member-troupe-navigation/`, `_bmad-output/planning-artifacts/ux-design-ma-troupe-hub.md`
- `apps/web/src/app/core/navigation/last-visited-{troupe,season}-storage.ts`
- `apps/web/src/app/core/navigation/member-troupe-menu.service{,.spec}.ts`
- `apps/web/src/app/shared/member-nav/member-nav.{ts,html,scss,spec.ts}`
- `apps/web/e2e/helpers/member-nav.ui.ts`, `apps/web/e2e/recette-3-25.spec.ts`

### Change Log

- 2026-12-21 : préparation de la story et proposition UX, validée par Patrice.
- 2026-12-22 : implémentation, tests, recette vidéo mobile et desktop, validation PO et clôture locale.

### Validation create-story

- [x] AC métier numérotés et sourcés.
- [x] Section Material 3 adaptée.
- [x] Tasks référencent les AC.
- [x] Composants et services existants identifiés.
- [x] Tests Angular et recette locale prévus.
