# ISSUES

This document is the **factual issue registry** for the project. It tracks bugs, defects, limitations, and anomalous behaviors discovered during development, testing, or usage.

This is **not** a planning document. Fixing an issue may result in a task in PLAN.md or be handled opportunistically during a slice. ISSUES.md is **informational (non-normative)**; SPEC, PLAN, and ARCH remain the normative sources for requirements, delivery, and architecture.

**When adding an issue:** use a unique ID (e.g. BUG-002), and include at least: Status, Severity, Affected area, Observed behavior, Expected behavior, Notes/context. Optional: Cause, Fix, Repro.

---

## Current follow-up

### BUG-331 — Ouverture intermittente du portrait dans Ma troupe sur mobile

Le [second passage E1](https://github.com/plamarque/hatcast/actions/runs/52843194401/attempts/2) a réussi les 34 contrôles applicables, y compris E1-MEM-044 au premier essai. La [migration indépendante](https://github.com/plamarque/hatcast/actions/runs/52848504096) a passé les six contrôles sur la même révision. L’observation automatique initiale reste bloquée.

Statut : à diagnostiquer. Sévérité moyenne. Préproduction V2, `v2.16.1-rc.2`, révision `hatcast-v2-staging-00214-77v`. Le [contrôle E1-MEM-044](https://github.com/plamarque/hatcast/actions/runs/52843194401/attempts/1) a échoué le 30 décembre 2026. Le premier clic sur un portrait n’a pas affiché la fiche ou le dialogue sous 5 s. La relance a dépassé le délai pendant la recherche du spectacle de test. La reproduction indépendante du clic a affiché la fiche en 1,3 s. L’échec E1 a bloqué les deux workflows A0 avant la migration.

### BUG-330 — Nouvelle préparation après un candidat local

Statut : corrigé localement. Sévérité moyenne. Release V2. Après une première préparation locale de la 2.16.1, le script réutilisait le numéro du tag déjà présent. Une nouvelle préparation doit conserver le premier tag et numéroter le candidat suivant. Si le précédent candidat est uniquement local et hors de l’historique de v2, le journal reprend le cumul depuis la version précédente. Le contrôle d’ascendance reste obligatoire pour un tag publié.

### BUG-329 — SHA de la dernière release affiché en développement

Statut : correction vérifiée en dev. Gravité : faible. Le fichier `/version.txt` et la page À propos identifient le build de développement. Sur la révision `hatcast-v2-dev-00382-cvf`, la ligne Git indiquait `be086938` pour une image construite depuis `2f133833`. Le script Docker adaptait uniquement le canal. Le workflow transmet désormais le SHA de la source et le build de développement actualise le hash court et la date dans l’image.

Le [déploiement du 30 décembre 2026](https://github.com/plamarque/hatcast/actions/runs/52838017336) a réussi. La révision `hatcast-v2-dev-00387-pgf` servait 100 % du trafic avec l’image du commit `183ba1be`. Le fichier `/version.txt` renvoyait HTTP 200 avec `Git: 183ba1be` et `Build: 2026-12-30T20:56:07.922Z`.

### BUG-328 — Dépassement du seuil de performance Neon pour l’agenda et les disponibilités

Suivi du candidat `v2.16.1-rc.2` (`c713134c`) : dépassement intermittent du seuil de l’agenda, à surveiller. Sur Neon local, premier passage à 524 ms (4/5), puis 454 ms après réexécution complète (5/5). Résumé à 400 puis 395 ms, composition à 371 puis 405 ms. Aucun test ignoré. Le code API est identique à celui du premier candidat.

Statut : corrigé localement. Sévérité moyenne. API V2, contrôle préalable à la préproduction 2.16.1 du 30 décembre 2026 sur `4449039a`. Branche Neon `local` vérifiée, profil `dev`, données Improbots, `HATCAST_NEON_PERF_TEST=true`. Gradle a exécuté les deux classes `NeonAgendaPerformanceIntegrationTest` et `NeonCompositionSummaryPerformanceIntegrationTest` (5 tests, 3 réussis, 2 en échec, aucun ignoré).

Après correction, les cinq tests passent sans omission. Le p95 sur dix appels est de 459 ms pour l’agenda, 423 ms pour le résumé des disponibilités et 365 ms pour la composition. L’agenda partage les lectures de composition et de droits entre les deux vues, le résumé réutilise les participants pour le contrôle d’accès et les exclusions, la composition charge les affectations et les participants ensemble. Les essais intermédiaires ont encore dépassé le seuil sur la composition (2 117 puis 519 ms).

Le p95 attendu est au plus 500 ms sur dix requêtes après préchauffage. Sur `GET /v1/me/agenda`, les dix mesures vont de 1 273 à 1 521 ms (p95 1 521 ms), avec 26 requêtes SQL par appel. Le résumé des disponibilités atteint 671 ms. Le test commun s’arrête à cette assertion avant de vérifier le p95 de la composition. Les deux contrôles distincts de budget SQL passent (10 requêtes et 500 ms maximum), ainsi que le contrôle des en-têtes de l’agenda. Mesures depuis le poste local, cause à établir. Publication suspendue.

### BUG-327 — Contrôles de l’opérateur Avent intermittents dans Playwright

Statut : à surveiller. Sur [le push 2e529ab7](https://github.com/plamarque/hatcast/actions/runs/52817903228), le scénario `verified operator controls use the same Advent URL and member API` dans `advent-member.spec.ts:348` a échoué sur `locator.evaluate: AbortError` au premier passage, puis réussi à la deuxième tentative. Projet `chromium-advent-answer`.

### BUG-326 — Playwright ne démarre pas sur un push v2 ciblé

Statut : corrigé localement. Le script conserve désormais le répertoire du workflow. Le parcours E1-SAN-001 et sa préparation ont réussi localement en mode ciblé. Historique. Sur [le push 2f133833](https://github.com/plamarque/hatcast/actions/runs/52806328994), l’étape Playwright échoue avec `spawnSync npm ENOENT`. Le workflow `e2e-smoke.yml` lance `release-push.mjs playwright` depuis `apps/web`. Le script utilise ensuite `cwd: 'apps/web'`, ce qui donne `apps/web/apps/web`. Reproduction locale avec `spawnSync` et `npm --version` : succès dans `apps/web`, ENOENT dans le répertoire imbriqué. Le profil complet appelle directement npm.

### BUG-325 — Échecs des tests API sur le push v2 du 30 décembre 2026

Statut : corrigé localement. [CI sur 3c7c734e](https://github.com/plamarque/hatcast/actions/runs/52747505232), 5 échecs sur 1 610 tests. Les tests de conversion en externe vérifient désormais la conservation de la participation historique, le refus d’accès à la saison archivée et son absence de l’agenda. Le test du sondage distingue le catalogue des saisons accessibles du filtre lié à une échéance. Le résumé des disponibilités évite les lectures inutiles de composition et de droits, dans la limite de 10 requêtes SQL. Les 91 tests ciblés sur H2 passent, dont l’audit de l’administrateur plateforme. Les trois contrôles de performance Neon exigent un environnement dédié. [Suite complète sur 2e529ab7](https://github.com/plamarque/hatcast/actions/runs/52817903462) : seul l’audit échouait encore. Le test Avent avait utilisé la même adresse avec un autre identifiant Google, ce qui provoquait un refus HTTP 403 à la connexion. Le test d’audit utilise désormais une identité dédiée. Les 28 tests des trois classes Avent, audit et suppression de saison passent ensemble.

### BUG-323 — Mise à jour du tag latest refusée après déploiement dev

Statut : correction vérifiée en dev. Le commit `ef6ab50c` remplace la suppression suivie d’une recréation par une mise à jour sur place, puis vérifie l’empreinte du tag. [Premier déploiement réussi](https://github.com/plamarque/hatcast/actions/runs/52814460815). Quatre déploiements consécutifs ont réussi. Sur le [dernier](https://github.com/plamarque/hatcast/actions/runs/52835001398), le tag `latest`, le commit `69dc4def` et la révision `hatcast-v2-dev-00386-t6p` servant 100 % du trafic correspondent à la même image `sha256:507ada961fd6fc24f53917670b8a6a2e0f87e79b24def4fee5d8784b95c613b6`.

Historique. Le 30 décembre 2026, le [workflow de déploiement](https://github.com/plamarque/hatcast/actions/runs/52747505358) a publié le commit `3c7c734e` et Cloud Run a envoyé 100 % du trafic à `hatcast-v2-dev-00380-gxg`. L’étape suivante a échoué sur `artifactregistry.tags.delete`. Le tag `latest` pointe encore sur une autre image. Le digest de la révision active correspond à celui publié pour ce commit. Le fichier `version.txt` indique toujours le SHA de la dernière release, `be086938`.

### BUG-324 — Réponse JSON vide dans la recette Avent

Nouvelle occurrence du 30 décembre 2026 sur [7da12549](https://github.com/plamarque/hatcast/actions/runs/52839474919), étape « Real API preview and ordinary-member journey », erreur `Unexpected end of JSON input`. Le parcours a réussi sur [34ccdd5c](https://github.com/plamarque/hatcast/actions/runs/52840006480).

Statut : à surveiller. Le [workflow Avent](https://github.com/plamarque/hatcast/actions/runs/52747505270) a reçu une réponse vide lors du chargement de la prévisualisation dans `full-stack-preview.smoke.cjs` sur `3c7c734e`. Le même parcours a réussi dans le workflow de déploiement. La cause reste à établir.


### BUG-322 — Identifiant de parcours E1-ORG-013 partagé par deux tests

Statut : corrigé localement. Gravité : moyenne pour la sélection ciblée. Dans le projet Playwright `e1-desktop-orga`, l’activité orga en mode Tous et les onglets du hub en largeur réduite utilisaient le même identifiant. Le premier conserve `E1-ORG-013`. Le second utilise `E1-ORG-014`. Les deux scénarios sont maintenant distingués dans les inventaires local et préproduction et la référence A0 couvre les deux.

### BUG-321 — Deux identifiants Playwright Avent divergent du socle A0

Statut : corrigé et vérifié localement. Gravité : élevée pour la clôture de stories avec tests E2E. Sur `v2` (7a028b09), `node scripts/v2/story-coverage.mjs` signale deux tests approuvés absents dans `chromium-advent-answer`. Les titres ont reçu les préfixes E1-ADV-001 et E1-ADV-002 dans 0759371f, ce qui a modifié leurs identifiants Playwright. Les deux scénarios sont toujours découverts. Attendu : faire correspondre les preuves aux scénarios approuvés. Après validation de Patrice, les deux identifiants ont été remplacés dans le socle A0. La découverte Playwright ne signale plus de test approuvé absent. Le contrôleur BMad a validé la clôture après inscription du scénario dans un dépôt de test.

### BUG-318 — Compteur de participants de saison périmé

Statut : corrigé localement dans la vue Spectacles de Ma troupe. Gravité : moyenne. Sur le jeu hors ligne du 30 décembre 2026, Apérock 2026 affiche un effectif enregistré de zéro alors que la liste d’administration synchronisée contient 32 personnes. Attendu : même nombre sur la carte et dans la liste. La carte utilise désormais l’effectif de la liste autorisée. Le compteur enregistré peut encore être périmé sur d’autres vues.

### BUG-317 — Ma troupe affiche des compteurs et une frise de périmètres différents

Statut : corrigé localement, à vérifier sur la saison réelle. Signalement du 29 décembre 2026, La Malice 2026-2027. La carte affiche 23 spectacles, 2 compos et 29 personnes. Les sept blocs marron s’arrêtent en décembre. Le compteur de spectacles incluait les événements non archivés de toute nature, celui des compos exigeait une équipe complète et la frise filtrait les dates futures. La couleur de préparation regroupait plusieurs états dont l’attente de confirmations. Le compteur et la frise utilisent désormais les mêmes spectacles publiés. La validation et la confirmation complète sont distinguées. L’ancien seuil de trois spectacles passés de 17.44 est remplacé par la présence d’un spectacle publié.

### BUG-315 — Mon agenda ouvre une période vide dans Passés

[Préproduction 2.16.0 RC3](https://github.com/plamarque/hatcast/actions/runs/52566724967) — Vérification RC3 : sur la révision 00213-pjs, Chromium 402 × 874 et 360 × 780, la période vide de septembre à décembre renvoie le 3 juillet 2026 comme dernier événement. La période avril à juillet s’ouvre automatiquement avec 16 cartes, première carte conservée après rechargement. MIG-E2E-002 passe sans relance.

Statut : correction vérifiée en préproduction sur RC3. Gravité : élevée pour la release. Préproduction 2.16.0 RC2, révision hatcast-v2-staging-00212-vb6, 29 décembre 2026. Le [contrôle E1-MEM-001](https://github.com/plamarque/hatcast/actions/runs/52553348750/job/162615359293) échoue deux fois à la recherche de la première carte dans l’historique de saison. Reproduction en lecture seule sur Chromium 402 × 874 avec le compte membre de test, depuis /saison/la-malice/malice-2025-2026?view=history. Mon agenda interroge le 1er septembre au 31 décembre 2026 (HTTP 200, zéro événement). « Période précédente » charge le 1er mai au 31 août 2026 (HTTP 200, 13 événements et 13 cartes). Attendu selon 23.29 : ouvrir la période du dernier événement passé autorisé. Le test attend la carte du dernier événement. La navigation aboutit, contrairement au délai de chargement signalé dans BUG-265.

Vérification locale : 24 tests d’intégration API, 45 tests Angular et un parcours Chromium mobile avec une horloge avancée de trois ans. Le premier intervalle vide ouvre directement la période du dernier événement accessible. L’API renvoie sa date de fin en heure de Paris, en respectant les droits et les filtres.

### BUG-316 — Délai de chargement du journal de saison en préproduction

[Préproduction 2.16.0 RC3](https://github.com/plamarque/hatcast/actions/runs/52566724967) — RC3 : E1-ORG-011 échoue en 8,7 s puis réussit en 28,7 s. La première consultation manuelle du journal n’a pas confirmé le contenu. La reprise affiche les filtres et quatre entrées. Cause du premier échec non établie.

Statut : à surveiller. Gravité : faible. Contrôle E1-ORG-011 sur le [RC2 2.16.0](https://github.com/plamarque/hatcast/actions/runs/52553348750/job/162615359293), le 29 décembre 2026. La navigation au journal d’audit de saison attend le chargement complet et dépasse le délai du test de 60 s. La seconde tentative réussit en 36 s. Attendu : ouverture et filtres du journal accessibles au premier passage. Cause indéterminée.

Trois consultations en lecture seule sur RC2 avec le compte organisateur ont affiché les filtres et quatre entrées en moins de deux secondes chacune. Le contrôle automatisé attend désormais le document puis le contenu du journal et vérifie l’absence d’erreur. Parcours local E1-ORG-011 réussi.

### BUG-314 — Cinq échecs Playwright sur le RC1 2.16.0

Statut : corrigé localement. Gravité : élevée pour la release, aucun défaut utilisateur reproduit sur les cinq parcours. Suite locale Chromium du 29 décembre 2026 sur 5987cd35, 153 réussites, 7 tests ignorés et 5 échecs. Rapport local dans apps/web/playwright-report/index.html. Publication interrompue.

- Création d’événement, story-23-19-event-form-page.spec.ts:13. Le bouton « Administration de la saison » attendu pour ouvrir le formulaire reste introuvable pendant 60 secondes.
- Sondages, story-23-27-polls-module.spec.ts:82. Le lien « Voir les sondages » attendu après réactivation reste introuvable.
- Sondages, story-23-25-standalone-polls.spec.ts:88. Le contrôle du focus attendu sur « Relancer » échoue car deux boutons correspondent.
- Accueil, accueil-feedback.spec.ts:140. Le focus attendu sur Applications avec le cadeau Avent échoue au clavier sur ordinateur.
- Ma troupe, e1/member-troupe-hub.mobile.spec.ts:179. Après défilement, le bas de la cible Applications est à 726 px alors que la barre de navigation commence à 654 px. Le test attend une cible au-dessus de la barre.

Vérification Chromium sur fix/bug-314-rc2 : les cinq parcours et deux préparations passent. Les tests suivent Mon agenda et Applications, distinguent le bouton de relance de sa confirmation et vérifient le retour du focus après fermeture. Au clavier, Applications suit Mes stats. Sur mobile, la cible doit tenir dans la barre de navigation et dans la fenêtre.

### BUG-313 — Nom de troupe répété dans Applications

Statut : corrigé localement. Gravité : faible. Navigation membre sur mobile, signalement du 29 décembre 2026. Depuis Mon agenda, toucher « La Malice » dans Applications ouvrait un sous-menu dont le seul lien portait le même nom. Le changement c3605cb4 avait retiré le lien vers l’agenda de saison. La ligne ouvre directement la troupe et la roue crantée donne accès à ses paramètres selon les droits.

### BUG-311 — Ouverture au clavier de la grille mobile

Statut : corrigé localement. Gravité : moyenne. Navigation membre à 390 × 844. Entrée sur Applications ouvrait puis refermait la grille à cause du clic synthétique de Material suivi du clic natif. La grille doit rester ouverte. Le bouton neutralise le second clic.

### BUG-312 — Bouton Nouvelle impro recouvert sur mobile

Statut : corrigé localement. Gravité : moyenne. Écran : /departs-impro. Après intégration à la navigation membre, le bouton de compte recouvrait la fin du libellé Nouvelle impro à 390 × 844. Le titre et la commande doivent rester lisibles. L’en-tête réserve désormais la place du compte et permet le retour à la ligne.

### BUG-310 — Encombrement des filtres de Mon agenda

Statut : corrigé localement et validé sur mobile le 29 décembre 2026. Gravité : mineure. Écran : Mon agenda.
Sur mobile, la bascule « À venir / Passés » occupe une rangée permanente au-dessus de Mois (capture du 29 décembre 2026). La saison active et « Tout effacer » occupent une deuxième rangée sous Mois. Ces commandes doivent apparaître uniquement dans le panneau ouvert, avec une pastille sur l’icône pour signaler les filtres actifs.

### BUG-309 — Bandeau d’installation sur Départs d’impro

Statut : corrigé localement. Gravité : moyenne. Écran : /departs-impro. En recette locale du 29 décembre 2026, sur Chromium mobile et ordinateur, le bandeau d’installation recouvre le message « Départs d’impro est indisponible pour cette troupe » à l’ouverture du lien dans une troupe désactivée. Le refus HTTP 403 fonctionne. Le message doit rester lisible avec le bandeau affiché. Fermer le bandeau rend le message visible. Le bandeau occupe désormais sa hauteur réelle. Sur Chromium 390 × 844 et 1280 × 800, le texte commence 18 px sous le bandeau, y compris après rechargement.

### BUG-308 — Libellé bénévole dans le sondage Dispos

Statut : corrigé localement. Gravité : mineure. Écran : détail du spectacle, onglet Dispos.
Sur mobile, la mention « (obligatoire) » chevauche le bouton d’aide de la ligne Bénévole (capture du 29 décembre 2026). Le nom du rôle et l’aide doivent rester lisibles côte à côte. Le sondage affiche désormais le nom seul et conserve l’explication dans l’aide.

### BUG-307 — Inventaire Playwright et référence A0

- **Statut** Ouvert. **Sévérité** Moyenne. **Zone** Contrôle de livraison T1.
- **Observation** Sur la base 14aa1315 de la story 29.4, le contrôle signale cinq tests supplémentaires dans les projets chromium-23-24, chromium-23-25 et chromium-23-27. Les fichiers de ces projets sont identiques à la base.
- **Attendu** Vérifier les cinq ajouts et obtenir la validation de la référence avant clôture. Aucun test approuvé absent après rétablissement du titre BUG-250.

### BUG-306 — Chargement du profil cloud dans le test de session

- **Statut** Correctif local. **Sévérité** Moyenne. **Zone** Tests API, configuration de session.
- **Observation** Le 27 décembre 2026, le contrôle GitHub 52157438276 échoue sur `HatcastSessionCookieConfigurationTest`. L’appel à `single()` rejette le second document YAML du profil cloud avant la vérification du cookie. Échec reproduit localement.
- **Attendu** Charger tous les documents du profil dans leur ordre de priorité et contrôler la présence de `Secure` dans le cookie produit par le sérialiseur.
- **Correctif** Le test lit successivement les documents YAML, le dernier étant prioritaire. La configuration et le comportement de production restent inchangés.

### BUG-305 — Reprise et droits des films personnels

- **Statut** Corrigé en revue locale 25.47. **Sévérité** Moyenne. **Zone** Avent, lecteur et invitations.
- **Observation** Dans la première version du lecteur, une session expirée bloquait la relance et un échec réseau à la fermeture pouvait masquer la sortie de secours. Un titulaire passé externe pouvait encore recevoir une invitation alors que son calendrier masquait le film.
- **Attendu** Renouveler la session, rendre la sortie accessible et réserver les invitations et les lectures aux titulaires toujours membres.
- **Vérification** Tests de régression Angular sur les deux erreurs et tests de rôle de l’API et de la tâche planifiée.

### BUG-304 — Simulation de release sans différence de fichiers

- **Statut** Ouvert. **Sévérité** Faible. **Zone** `scripts/v2/release-light.mjs simulate`.
- **Observation** Le 27 décembre 2026, sur la synchronisation `54635001` de la version 2.14.0, le diff vide entraîne un appel de Git avec un chemin vide et une sortie 128.
- **Attendu** Indiquer que les deux arbres sont identiques et que le candidat doit encore être préparé.

### BUG-303 — Test de navigation des paramètres après ajout de Google Agenda

- **Statut** Correctif local. **Sévérité** Moyenne. **Zone** Playwright 19-20-E2E-01.
- **Observation** Le candidat 2.14.0-rc.1 échoue sur le nombre de boutons attendu (six). La navigation admin inclut aussi Google Agenda expérimental.
- **Attendu** Vérifier les sept boutons, le module Google Agenda désactivé par défaut et l’absence de l’ancien onglet Politiques.

### BUG-300 — Visages coupés dans la correction du quiz du 25 décembre

- **Statut** Correctif local. **Sévérité** Faible. **Zone** Avent, résultat des associations.
- **Observation** Sur mobile, le médaillon agrandit le portrait à 235 % et coupe le visage.
- **Attendu** Chaque visage est visible et identifiable avec son anecdote.
- **Correctif** Carrousel de portraits entiers avec récit sous chaque lutin (25.44).

### BUG-298 — Portraits absents après adoption

- **Statut** Correctif local. **Sévérité** Moyenne. **Zone** Avatars V2.
- **Observation** La Malice affiche des initiales malgré 19 adoptions. Sur 300 requêtes de portraits en production, 267 réponses 404.
- **Cause** Le disque temporaire de Cloud Run ne partage pas les fichiers entre instances.
- **Attendu** Servir les portraits des comptes autorisés depuis un stockage durable.

### BUG-299 — Bouton +N dans Personnes

- **Statut** Correctif local. **Sévérité** Faible. **Zone** Hub troupe.
- **Observation** Le lien prévu par MT10 ouvre l’agenda.
- **Attendu** Déplier les personnes de la saison sur place.

### BUG-302 — Appui sur la case quotidienne avec bonus

- **Statut** Correctif local. **Sévérité** Moyenne. **Zone** Calendrier Avent.
- **Observation** À 390 px de largeur, le bouton bonus interceptait un appui au centre de la case quotidienne.
- **Attendu** Les deux portraits ouvrent chacun leur quiz. Le décalage vertical du bonus rétablit les deux cibles, vérifiées à 320 et 390 px.

### BUG-301 — Portraits du calendrier et navigation au clavier

- **Statut** Correctif local. **Sévérité** Moyenne. **Zone** Avent, story 25.45.
- **Observation** Sur la copie hors ligne, 17 requêtes sur 24 ont échoué avec un délai de verrouillage H2. Plusieurs visages étaient coupés. Après activation au clavier, le focus revenait au corps de page.
- **Attendu** Charger les portraits en limitant la concurrence avant la lecture en base, cadrer les visages et placer le focus sur le cadeau à ouvrir.

### BUG-297 — Réglages Google Agenda affichés dans la navigation

- **Statut** Correctif local. **Sévérité** Faible. **Zone** Paramètres de la troupe.
- **Observation** Pendant la recette 5.11a, le consentement et les actions occupaient la colonne de navigation gauche.
- **Attendu** Interrupteur à gauche et réglages dans le panneau de droite. Sur mobile, une rubrique dédiée ouvre les réglages.

### BUG-296 — Détails du spectacle masqués aux lecteurs Google Agenda

Correctif local avant recette. Le calendrier partagé utilisait la visibilité `private` pour chaque événement. Selon [Google](https://developers.google.com/workspace/calendar/api/concepts/sharing), cette valeur réserve les détails aux personnes autorisées à écrire. Le calendrier de troupe doit conserver ses lecteurs et les événements doivent hériter de ses droits. Détecté avant la recette réelle de 5.11a.

### BUG-295 — Icône et libellé décalés dans le bouton Google Agenda

- **Status:** Correctif local vérifié. **Severity:** Low. **Affected area:** Vérification personnelle Google Agenda.
- **Observed behavior:** L’icône du bouton de contrôle est plus haute que son libellé dans la recette du 26 décembre.
- **Expected behavior:** L’icône et le libellé sont centrés verticalement sur la même ligne.
- **Fix:** Aligner le contenu du bouton avec un conteneur flex, y compris pendant le chargement. Écart mesuré de 0 px sur les états Vérifier, Conflit, Libre et Sans horaire en 390 × 844 et 1280 × 800.

### BUG-294 — Minuit affiché pour un événement sans heure de début

- **Status:** Correctif local vérifié en recette mobile émulée. **Severity:** Medium. **Affected area:** Dialogue de disponibilité.
- **Observed behavior:** La recette mobile 5.11 du 26 décembre affiche 00:00 dans le dialogue de Mon agenda pour une rencontre sans heure, alors que le contrôle Google signale une heure inconnue.
- **Expected behavior:** Afficher la date seule sans heure de début et conserver 00:00 pour un début explicite à minuit.
- **Fix:** Transmettre l’information depuis l’événement dans Mon agenda, la saison et la troupe. Vérifier les deux cas dans le test du dialogue.

### BUG-293 — Logo de troupe peu lisible et perdu après redémarrage

- **Status:** Résolu localement, recette validée le 26 décembre 2026. **Severity:** Medium. **Affected area:** Navigation membre et logos de troupe.
- **Observed behavior:** Le logo La Malice apparaît petit, avec un fond sombre, et disparaît parfois des paramètres. Le menu utilise une icône générique.
- **Expected behavior:** Le logo est lisible dans la navigation et le menu, et reste disponible après un déploiement.
- **Notes/context:** Les fichiers étaient écrits sur le disque temporaire de l’API. Un fond intégré au fichier image reste visible même avec un fond CSS transparent. Les nouveaux fichiers sont conservés dans PostgreSQL. Un fichier déjà perdu doit être téléversé à nouveau.
### BUG-290 — Brouillons présents dans le détail des statistiques de saison

- **Status:** Correctif local validé. **Severity:** Medium. **Affected area:** Saison → Statistiques → détail des participations.
- **Observed behavior:** La liste des activités affiche aussi des spectacles en brouillon, d’après la capture mobile signalée le 26 décembre 2026.
- **Expected behavior:** Les brouillons ne figurent pas dans les détails statistiques ni dans les agrégats correspondants.
- **Notes/context:** Vérifier les deux périmètres, familles de rôles et tous rôles, ainsi que les filtres et l’export. Le service charge les événements non archivés sans filtre explicite de publication.
- **Correction locale :** Le service filtre les événements publiés avant les filtres de sélection et les calculs des deux périmètres. Le test de régression compare la réponse complète avec et sans brouillons. Patrice a validé la recette mobile des deux périmètres et du CSV.

### BUG-292 — Baseline indisponible lors de la vérification d’une branche de story

- **Status:** Ouvert. **Severity:** Low. **Affected area:** scripts/v2/story-branch.sh, commande assert.
- **Observed behavior:** Sur la branche 3.30, la vérification réussit mais renvoie `BASELINE_COMMIT=unavailable`. La lecture des artefacts par awk signale une erreur de conversion sur un PNG.
- **Expected behavior:** La vérification retrouve le commit de création et lit uniquement les métadonnées des fiches de story.
- **Notes/context:** Le journal Git de la branche et le parent du commit de synchronisation du tracker confirment la baseline `9b6da2fa0445a6909b5c08f86bc174ec424b892f`. La locale C évite l’erreur awk mais la baseline reste indisponible.

### BUG-291 — Retrait d’un message en brouillon indisponible pour son auteur

- **Status:** Correctif local. **Severity:** Medium. **Affected area:** Gestion des messages et annonces en brouillon.
- **Observed behavior:** Le signalement indique qu’un message brouillon ne peut pas être supprimé ou archivé depuis le parcours utilisé.
- **Expected behavior:** Une personne autorisée peut retirer un brouillon, au minimum par archivage réversible.
- **Fix:** La story 3.31 permet aux administrateurs et aux organisateurs de saison membres actifs d’archiver et de restaurer un brouillon INFORMATION depuis sa fiche. Le serveur vérifie la publication sous verrou. Recette locale validée.


### BUG-289 — Fichier de session Kotlin pendant la préparation du RC

- **Status:** Correctif local. **Severity:** Medium. **Affected area:** Préparation de la 2.13.1-rc.1.
- **Observed behavior:** Après les tests locaux, Git a détecté un fichier temporaire du compilateur Kotlin et la publication s’est arrêtée. Le fichier a disparu à la fin du processus.
- **Fix:** Ignorer uniquement les marqueurs `kotlin-compiler-*.salive` du répertoire `services/api/.kotlin/sessions/`. Les autres fichiers restent soumis au contrôle de propreté.

### BUG-288 — Diagnostic de migration pendant la préparation du profil A0

- **Status:** Correctif local. **Severity:** Low. **Affected area:** A0.
- **Observed behavior:** La relecture du RC9 sur une révision staging différente signalait aussi une divergence d’empreinte de migration liée à la valeur provisoire du profil.
- **Fix:** Le rapport signale le profil non validé et conserve le blocage de continuité. Les empreintes approuvées restent vérifiées.


### BUG-287 — Relance du test de suspension des sondages

- **Status:** À surveiller. **Severity:** Low. **Affected area:** Test des sondages en CI.
- **Observed behavior:** Sur la 2.13.0-rc.2, le [test 23.27](https://github.com/plamarque/hatcast/actions/runs/51856056228/job/160319846570) de suspension puis de réactivation d’un sondage avec réponses existantes a réussi après relance.
- **Expected behavior:** Réussite dès la première tentative.
- **Notes/context:** Le résultat de la suite est positif. Cause de la première tentative non établie.

### BUG-286 — Délai dépassé lors de la navigation mobile vers les statistiques

- **Status:** À surveiller. **Severity:** Low. **Affected area:** Test de préproduction E1-MEM-047.
- **Observed behavior:** Sur la 2.13.0-rc.2, la première tentative de la recette locale sur la préproduction a dépassé 60 s pendant la sélection de saison. La seconde a réussi en 33 s.
- **Expected behavior:** Accéder aux statistiques de la saison sélectionnée dès la première tentative.
- **Notes/context:** Le délai de la première tentative a expiré avant d’ouvrir les statistiques. Cause non établie.

### BUG-285 — Réponse vide pendant la prévisualisation de l’Avent

- **Status:** À surveiller. **Severity:** Low. **Affected area:** GitHub, contrôle de prévisualisation de l’Avent.
- **Observed behavior:** Sur la 2.13.0-rc.2, le [test navigateur](https://github.com/plamarque/hatcast/actions/runs/51856056358/attempts/1) a échoué à la lecture JSON dans `full-stack-preview.smoke.cjs`. La relance du seul job en échec a réussi sur le même commit.
- **Expected behavior:** Réponse JSON exploitable dès le premier essai.
- **Notes/context:** Les 27 tests navigateur précédents ont réussi. L’exécution sur le tag et celle de la suite indépendante ont réussi.

### BUG-284 — Contrôle ciblé après déploiement ignoré sur GitHub

- **Status:** Correctif local. **Severity:** High. **Affected area:** Préproduction, sélection ciblée.
- **Observed behavior:** La [2.13.0-rc.2](https://github.com/plamarque/hatcast/actions/runs/51856056249) a été déployée, mais GitHub a ignoré `e1-preprod-gate`. Le script de vérification refuse donc la promotion. Les quatre scénarios ont été joués depuis le poste local sur la révision déployée.
- **Expected behavior:** Exécuter le contrôle après un déploiement staging réussi, même quand les suites complètes sont volontairement différées.
- **Notes/context:** La condition du job ne neutralisait pas l’effet des tâches parentes ignorées. Ajout de `!cancelled()` avec maintien des conditions de succès et de cible. À confirmer sur GitHub avec un nouveau candidat.

### BUG-283 — Les tests des scripts de release échouent sur GitHub sans ripgrep

- **Status:** Correctif local. **Severity:** High. **Affected area:** Préproduction V2, parcours ciblé.
- **Observed behavior:** La 2.13.0-rc.1 s’arrête avant déploiement. Trois tests de promotion échouent avec `rg: command not found` sur le [runner GitHub](https://github.com/plamarque/hatcast/actions/runs/51854217305/job/160314041597).
- **Expected behavior:** Vérifier la présence du contrôle Avent et l’existence du tag distant avec les outils disponibles sur le runner.
- **Notes/context:** Remplacement de ripgrep par une recherche littérale avec grep et contrôle de la réponse Git. Vérification GitHub à refaire sur le prochain candidat.

### BUG-282 — Totaux de saison incohérents avec une sélection de plusieurs spectacles

- **Status:** Corrigé localement. **Severity:** Medium. **Affected area:** Saison → Statistiques.
- **Observed behavior:** Le filtre de plusieurs spectacles limitait les dates affichées mais les compteurs annuels pouvaient inclure toute la saison.
- **Expected behavior:** Calculer les compteurs sur les seuls spectacles retenus.
- **Notes/context:** Le filtre transmet désormais les identifiants au service avant agrégation. Vérifié avec la sélection de novembre 2026 sur la copie locale.

### BUG-281 — Lecture et navigation difficiles dans les statistiques de saison sur mobile

- **Status:** Corrigé localement, recette validée. **Severity:** Medium. **Affected area:** Saison → Statistiques, sur téléphone.
- **Observed behavior:** La vue juxtapose les familles de rôles et les mois, puis présente les rôles dans un second tableau. Déplier les détails ajoute des colonnes. Sur téléphone, suivre une personne et comparer les participations demande de parcourir les tableaux horizontalement et verticalement.
- **Expected behavior:** Sur téléphone, pouvoir comparer les membres et retrouver le détail d’une participation sans perdre le contexte de la comparaison.
- **Notes/context:** Difficulté signalée le 25 décembre 2026. Structure constatée dans `season-statistics.html` et `season-statistics.scss`. Aucun défaut de calcul signalé.

### BUG-280 — Le contrôle A0 attend encore le scénario de la cérémonie HTML

- **Vérification RC8:** Le contrôle T1 est passé avec la référence corrigée. Le [rapport A0](https://github.com/plamarque/hatcast/actions/runs/51811132244/artifacts/17859692059) reste bloqué sur BUG-265 et BUG-275.
- **Status:** Référence corrigée et vérifiée sur les résultats de la RC7. **Severity:** High. **Affected area:** Vérification de la couverture T1 en préparation.
- **Observed behavior:** La RC7 est déployée et les contrôles T1, E1 et migration ont réussi. Le rapport A0 bloque sur la couverture de T1. La comparaison des résultats avec la découverte Playwright de la RC7 ne montre aucun écart. La référence approuvée exige encore l’ancien identifiant `cef9dacffbb804679945-f54d6f076cf29364bc30`.
- **Expected behavior:** La référence approuvée reflète les scénarios attendus pour le parcours vidéo.
- **Notes/context:** Le test de la cérémonie HTML a été remplacé par le test vidéo depuis le classement et le calendrier. Le nouveau test `cef9dacffbb804679945-62864466058ec0d60b13` a réussi. Après validation du remplacement, les références T1 et E1 correspondent aux résultats de la RC7. [Rapport A0](https://github.com/plamarque/hatcast/actions/runs/51805512640/artifacts/17857761443).

### BUG-279 — Les styles de l’Avent bloquent la compilation de la RC6

- **Status:** Corrigé localement. **Severity:** High. **Affected area:** Compilation web en préparation.
- **Observed behavior:** La compilation de la 2.12.2-rc.6 échoue sur `advent-test.scss` avec 12,39 ko pour une limite de 12 ko.
- **Expected behavior:** La compilation respecte la limite de taille par feuille de style.
- **Fix:** Les règles du lecteur sont chargées depuis une feuille dédiée dans le même composant. La compilation locale réussit à 11,75 ko pour la feuille principale. Le contrôle de confidentialité du cache réussit.
- **Evidence:** [Contrôle de la RC6](https://github.com/plamarque/hatcast/actions/runs/51802906974).

### BUG-278 — Le bandeau d’installation décale le bas du lecteur hors écran

- **Status:** Ouvert. **Severity:** Low. **Affected area:** Avent, lecture mobile du film en prévisualisation privée.
- **Observed behavior:** Sur Chrome en 390 × 844, le lecteur se termine à 919 px quand le bandeau d’installation est affiché. Sa partie basse peut nécessiter un défilement pour atteindre les commandes.
- **Expected behavior:** Le cadre de lecture et les commandes tiennent dans l’espace disponible sous les barres visibles.
- **Notes/context:** Vérifié sur la copie locale hors ligne le 25 décembre. Fermer le bandeau ramène le bas du lecteur à 844 px. Le fichier vidéo est lu correctement.

### BUG-277 — Les palmes de difficulté illustrent une anecdote vraie

- **Status:** Film privé corrigé et vérifié dans le calendrier hors ligne. Le choix du texte dans `finalAwards` reste ouvert. **Severity:** Medium. **Affected area:** Avent, contenu des deux palmes de difficulté.
- **Observed behavior:** Le film privé illustre une affirmation vraie pour chacune des deux palmes. Les taux et les lauréats correspondent bien aux fausses affirmations repérées.
- **Expected behavior:** Pour ces deux palmes, illustrer la fausse affirmation du quiz quotidien dont on calcule le taux de découverte.
- **Notes/context:** Le 25 décembre, la comparaison des 24 quiz avec les réponses classables a confirmé les deux extrêmes. Dans `AdventMemberGame.finalAwards`, le calcul compare `choice` à `correct_choice`, mais le texte associé au quiz provient du premier indice différent de `falseChoice`. Le MP4 contient ses propres illustrations et textes. Les clins d’œil des palmes de joueurs sont distincts.

### BUG-276 — Icône du palmarès peu lisible dans la barre du quiz

- **Status:** Corrigé localement et vérifié à 320, 390 et 1 280 px. **Severity:** Medium. **Affected area:** Avent, navigation après publication.
- **Observed behavior:** Sur la vidéo mobile de la 2.12.2-rc.5, la médaille est gris foncé sur fond rouge.
- **Expected behavior:** L’icône reprend le blanc des autres commandes de la barre.
- **Notes/context:** Le bouton est dans le composant `AdventAwardsPreviewTrigger`. La règle de couleur du composant parent ne le cible pas.

### BUG-275 — Observation A0 bloquée sur les versions des actions de migration

- **Correction RC9:** L’observation attend la fin du workflow de migration identifié par son numéro et le commit du candidat. Les tests locaux vérifient la séparation des deux exécutions.
- **Reprise locale:** Le vérificateur peut relire les journaux après la fin du workflow combiné lorsque seul le job d’observation a échoué.
- **RC8:** Les six scénarios ont réussi sur la révision `hatcast-v2-staging-00203-mvf`. Le rapport A0 reproduit les deux motifs de la RC5. Les quatre versions sont lisibles une fois le workflow terminé. La relecture complète renvoie alors `migration-actions-identity-unverified` car le workflow qui porte la migration et l’observation se termine en échec.
- **Status:** Ouvert. **Severity:** High. **Affected area:** A0, contrôle des migrations en préproduction.
- **Observed behavior:** Sur la 2.12.2-rc.5, les six scénarios de migration ont réussi. Le [rapport A0](https://github.com/plamarque/hatcast/actions/runs/51746567733/artifacts/17834533435) bloque sur `migration-action-versions-unverified` et `migration-input-digest-mismatch`.
- **Expected behavior:** Vérifier les quatre versions utilisées et calculer l’empreinte des entrées observées.
- **Notes/context:** Le journal du [job de migration](https://github.com/plamarque/hatcast/actions/runs/51746567733/job/159979877596) contient les quatre références et leurs identifiants complets lors de la lecture depuis le poste opérateur. L’empreinte inclut ces versions. La cause de l’échec sur le runner reste à établir. Voir BUG-273.

### BUG-274 — Sections et lignes en double dans le journal technique de release

- **Status:** Correction locale, vérification sur le prochain candidat. **Severity:** Low. **Affected area:** CHANGELOG.md, CHANGELOG_FR.md, scripts de release V2.
- **Observed behavior:** La préparation du RC2 2.12.2 a ajouté une deuxième section 2.12.2. Les deux historiques réconciliés contiennent aussi des sujets de commits répétés.
- **Expected behavior:** Une seule section pour la version courante avec le cumul complet, les sujets identiques affichés une seule fois et les versions antérieures conservées.
- **Fix:** Régénérer la section courante depuis la plage du premier RC et remplacer ses entrées précédentes. Test de régression sur deux RC et historique factice.

### BUG-273 — Lecture du journal de tests impossible dans l’observation A0

- **Status:** Lecture de secours testée localement, essai GitHub attendu. **Severity:** High. **Affected area:** A0, lecture des journaux Actions de la préproduction.
- **Observed behavior:** Le [run A0 51624718171](https://github.com/plamarque/hatcast/actions/runs/51624718171) a trouvé le bon candidat 2.12.2-rc.2 et exécuté les contrôles de migration. La lecture du journal du job 159569124677 par gh api a échoué. Le [rapport](https://github.com/plamarque/hatcast/actions/runs/51624718171/artifacts/17786135589) indique blocked.
- **Expected behavior:** Vérifier les versions des actions réellement employées et publier un diagnostic détaillé pour le candidat.
- **Notes/context:** Le journal est disponible depuis le poste opérateur. La cause de l’échec sur le runner reste à établir. En cas d’échec de la lecture directe, A0 lit maintenant le même job via gh run view --job --log. Les deux méthodes ont donné les mêmes références d’actions pour les trois jobs réels du RC2. La lecture locale ne valide pas l’observation automatique. La relance du test Avent (BUG-272) nécessite son propre examen.

### BUG-272 — Hauteur intermittente de la commande de fermeture du cadeau

- **Status:** Correction du test validée localement, à confirmer sur GitHub. **Severity:** Medium. **Affected area:** Avent, test opérateur sur écran de 320 px.
- **Observed behavior:** Le [job 159569124677](https://github.com/plamarque/hatcast/actions/runs/51624718031/job/159569124677) a mesuré 38,4 px au lieu de 44 px minimum à la ligne 411 de `advent-member.spec.ts`. Le test a réussi à la relance automatique.
- **Expected behavior:** Vérifier la taille de la commande « Refermer mon cadeau du jour et effacer ma réponse » sur le menu effectivement affiché, dès la première tentative.
- **Notes/context:** Le test attend une hauteur suffisante puis effectue une mesure distincte. Sur trois essais instrumentés, le menu Material démarre à 80 % de sa taille avec une hauteur apparente de 38,4 px pour une commande de 48 px. Le test attend désormais la fin de l’animation du menu avant la mesure, conserve le seuil de 44 px et a réussi cinq fois. Le job Avent séparé était vert.

### BUG-271 — Tests du menu de groupe obsolètes après l’ajout de Sondages

- **Status:** Tests corrigés et validés localement et sur GitHub pour 2.12.2-rc.2. **Severity:** Medium. **Affected area:** 3.25-E2E-10 et E1-MEM-040 à 042.
- **Observed behavior:** Le premier candidat local échoue sur quatre contrôles. Le nom de l’icône du calendrier est inclus dans le texte brut de la saison invitée. Le lien Sondages décale les entrées Agenda et Statistiques pour les membres du groupe.
- **Expected behavior:** Vérifier le texte visible et le nom accessible de la saison invitée, les trois destinations existantes et la présence du lien Sondages selon le réglage de l’association.
- **Notes/context:** Le premier candidat a été arrêté avant publication en préproduction. Les identifiants des quatre scénarios et les contrôles de navigation sont conservés. Les quatre contrôles ont réussi sur le candidat corrigé. Les trois parcours mobiles ont également réussi en préproduction.

### BUG-270 — A0 attendait encore l’ancien test de création d’un stage

- **Status:** Référence remplacée localement avec l’accord de Patrice. **Severity:** Medium. **Affected area:** `scripts/v2/a0-approved-coverage.json` et scénario 23.19.
- **Observed behavior:** La découverte Playwright sur `4567980e` ne retrouve plus l’identifiant du scénario 23.19, remplacé lors de la refonte 23.24. A0 aurait signalé une couverture incomplète.
- **Expected behavior:** Vérifier le scénario actuel de création et modification d’un événement avec choix et sa persistance, ainsi que tout nouveau test découvert sur le candidat.
- **Notes/context:** Référence `dea0f3410e751d330b91-4e381e9b69e9b98cbe95` remplacée par `dea0f3410e751d330b91-269980d230b270e66292`. Toutes les références Playwright approuvées sont présentes après correction. Vérification réelle prévue avec A1.

### BUG-269 — Tentative de migration ultérieure acceptée sans revoir l'historique

- **Status:** Correctif local en cours de validation. **Severity:** Medium. **Affected area:** V2, observation des preuves de migration A0.
- **Observed behavior:** Le vérificateur de migration pouvait accepter la deuxième tentative GitHub d'un même run lorsque celle-ci était aussi la dernière, sans examiner la première.
- **Expected behavior:** Une relance conserve un verdict nécessitant réexamen ; elle n'est pas assimilée à un passage réussi dès la première tentative.
- **Fix:** Les tentatives ultérieures sont bloquées pour réexamen, même si elles ont réussi.

### BUG-268 — Sondages reste visible dans le menu du groupe après désactivation

- **Status:** Corrigé en 23.27, validé par Patrice. **Severity:** Medium. **Affected area:** V2, menu du groupe sur téléphone et ordinateur.
- **Observed behavior:** Patrice peut ouvrir Sondages après désactivation et reçoit un refus d’accès.
- **Expected behavior:** Le menu masque Sondages pour ce groupe jusqu’à réactivation.
- **Notes:** Le menu partagé vérifie désormais le réglage de l’association en plus des droits du compte. Bascule vérifiée à 390 et 1280 px.

### BUG-267 — Réconciliation documentaire de la branche staging après l'essai A0

- **Status:** Historique réconcilié localement ; à publier avec la prochaine release. **Severity:** Low. **Affected area:** V2, préparation de release.
- **Observed behavior:** La simulation de fusion de `v2` dans le candidat staging expérimental `5947b616` relève trois conflits de documentation : la story A0, son guide opérateur et le guide de déploiement. Le contrôle a été effectué sans modifier les branches.
- **Expected behavior:** Réconcilier ces documents en conservant la preuve réelle, la procédure actuelle et les changements ultérieurs de `v2` avant la prochaine promotion staging.
- **Diagnosis:** Le candidat expérimental a été isolé sur le RC2 pour limiter le contenu déployé ; les historiques et la documentation ont ensuite évolué séparément. Aucun conflit de code n'a été détecté dans cette simulation.
- **Fix:** Les commits de l'essai sont déjà intégrés dans `v2`. Une fusion locale de leur historique conserve exactement le contenu de `v2` ; la préproduction devient un ancêtre du candidat préparé.

### BUG-266 — Contrôle de santé staging temporairement sans réponse

- **Status:** À surveiller. **Severity:** Low. **Affected area:** V2, disponibilité de préproduction et campagne de migration.
- **Observed behavior:** Le 24 décembre, pendant la [campagne 51580055081](https://github.com/plamarque/hatcast/actions/runs/51580055081), `/actuator/health` ne répondait pas en dix secondes alors que `version.txt` répondait et que Cloud Run déclarait la révision prête. Le contrôle a ensuite répondu 200 et la campagne a repris.
- **Expected behavior:** Le contrôle de santé répond dans un délai court et les tests ne restent pas bloqués sans diagnostic.
- **Diagnosis:** Cause non établie ; une nouvelle occurrence est nécessaire pour identifier la source de l'attente.

### BUG-265 — Test agenda E1 intermittent en préproduction

[Préproduction 2.16.0 RC3](https://github.com/plamarque/hatcast/actions/runs/52566724967) — RC3 : E1-MEM-001 dépasse 60 s puis réussit en 41,3 s. L’historique corrigé a été vérifié séparément sur les deux formats mobiles. La cause du délai reste indéterminée.

- **Correction RC9:** La navigation attend le chargement du document puis les contrôles vérifient l’affichage de l’historique et le titre du dernier événement. Le délai global de 60 secondes reste applicable.
- **RC8:** Le [contrôle E1](https://github.com/plamarque/hatcast/actions/runs/51811131863/job/160183034046) reproduit le délai dépassé sur l’historique de saison à la ligne 43. La seconde tentative réussit. A0 conserve les deux tentatives.
- **Status:** À surveiller. **Severity:** Low. **Affected area:** V2, recette automatisée E1.
- **Observed behavior:** Le [run de préproduction 51559091171](https://github.com/plamarque/hatcast/actions/runs/51559091171) a dépassé le délai de 60 secondes pendant la navigation vers l'historique de saison dans E1-MEM-001, puis réussi à la relance automatique. GitHub indique le job réussi ; A0 bloque correctement cette preuve avec `report-not-clean:playwright`.
- **Expected behavior:** Le parcours réussit dès sa première exécution ; une éventuelle intermittence reste visible dans la preuve.
- **Diagnosis:** Délai dépassé à `page.goto` ; la cause précise de la lenteur reste à déterminer.

### BUG-264 — Lancement direct indisponible pour le contrôle de migration

- **Status:** Correctif validé sur staging le 24 décembre 2026 ; intégration locale en cours. **Severity:** Medium. **Affected area:** V2, workflow de migration et preuve A0.
- **Observed behavior:** Le 24 décembre, GitHub répond 404 au lancement de `migration-staging-gate.yml` car le workflow n'est pas enregistré sur la branche principale du dépôt.
- **Expected behavior:** Lancer la campagne de migration sur la référence staging souhaitée et attribuer ses résultats au candidat testé.
- **Fix:** Le workflow de déploiement V2 enregistré propose une opération dédiée `a0-migration` qui appelle le workflow de migration sur `staging-v2`. Les autres opérations et les gates restent distinctes. Le diagnostic A0 vérifie le workflow appelé et sa révision.
- **Vérification:** [Campagne Actions 51564045956](https://github.com/plamarque/hatcast/actions/runs/51564045956) : contrôle structurel et quatre parcours réussis sans relance, identité du candidat et continuité staging vérifiées par A0.

### BUG-263 — Date, heure et titre du formulaire de publication publique

- **Status:** Corrigé localement en 23.24, recettes vidéo validées par Patrice le 23 décembre 2026. **Severity:** Low. **Affected area:** V2, publication d’un spectacle sur le site.
- **Observed behavior:** La fin de la vidéo de création mobile 23.24 montre le dialogue « Modifier le spectacle » destiné au site, avec date de début et heure sur deux lignes. Patrice signale que ce titre prête à confusion avec l’éditeur pleine page.
- **Expected behavior:** Réutiliser la ligne combinée du formulaire interne (cf. BUG-235), en conservant l’heure obligatoire pour la publication. Identifier explicitement le formulaire public dans son titre.
- **Cause:** Le dialogue de publication utilisait encore une branche de template avec un sélecteur d’heure distinct.
- **Fix:** Partager le cadre Material, le calendrier et la saisie native de l’heure entre les deux parcours ; les validations publiques demeurent applicables. Renommer le dialogue « Informations pour le site public ». Vérification H2 filmée à 390 px, date et heure alignées dans les deux parcours. Régression Playwright à 320, 390 et 1280 px pour la publication.

### BUG-262 — Zone Équipe tronquée lors d’une sélection manuelle

- **Status:** Corrigé localement en 23.24, recettes vidéo validées par Patrice le 23 décembre 2026. **Severity:** Medium. **Affected area:** V2, onglet Équipe du détail événement.
- **Observed behavior:** La vidéo mobile 23.24 montre la liste des places partiellement visible pendant l’activation et les affectations successives, avec une grande zone vide sous les lignes tronquées. Les affectations existent bien : une réouverture de la fiche affiche 12 personnes.
- **Expected behavior:** Le panneau suit la hauteur du contenu, et les places peuvent toutes être atteintes par défilement même pendant les mises à jour successives.
- **Fix:** Supprimer l’animation de hauteur de Material sur les onglets du détail événement ; le contenu prend sa hauteur naturelle. Recette avec 12 places, retrait et réaffectation, retour depuis Dispos à 390 px : la grille entière est contenue dans le panneau, sans débordement horizontal. Régression Playwright avec activation et 12 affectations successives, hauteur contrôlée après chaque opération et après validation.

### BUG-261 — Éditeur pleine page inaccessible pour une nouvelle troupe

- **Status:** Corrigé et recette D2 réussie sur `v2.12.1-rc.2`. **Severity:** High (parcours P0 D2). **Affected area:** V2, éditeur d'événement pleine page.
- **Observed behavior:** La création depuis Mon agenda réussit, mais l'ouverture de l'éditeur de l'événement renvoie HTTP 403 et affiche « Impossible de charger cet événement ou accès non autorisé ».
- **Expected behavior:** L'organisateur peut charger et modifier l'événement créé, y compris dans une troupe dont les catégories n'ont jamais été consultées.
- **Cause:** Les deux points d'entrée de `EventPageService` ouvrent une transaction en lecture seule alors que le chargement peut synchroniser les participants et initialiser la catégorie Déplacements. PostgreSQL refuse l'INSERT dans `troupe_categories` (révision `hatcast-v2-staging-00191-gc2`, 22 décembre 2026 à 14:00 UTC).
- **Fix:** Utiliser une transaction autorisant les écritures de synchronisation et d'initialisation déjà effectuées par les services appelés. Appliquer le même contrat au chargement agrégé de la saison et des catégories invitées qui effectuent cette même initialisation.
- **Verification:** 71 tests API ciblés H2 réussis ; 3 tests de régression réussis sur PostgreSQL 17.12 local vierge (éditeur par slug, par identifiant et espace saison). Initialisation persistée une seule fois et modification de l'événement relue après sauvegarde.
- **Recette RC2:** `5ff4746f`, Cloud Run `hatcast-v2-staging-00193-x2g`. Création depuis Mon agenda sur troupe fictive neuve, ouverture de l'éditeur, modification, sauvegarde HTTP valide puis relecture de la description depuis une nouvelle session (API et « Voir plus »). T1/E1 verts sur le même candidat.

### BUG-260 — Relance intermittente du test de préservation Accueil par l'Avent

- **Status:** Observé, job CI vert après relance. **Severity:** Low. **Affected area:** V2, Playwright Advent.
- **Observed behavior:** Le job navigateur de régression Avent du RC 2.12.1 signale un test flaky, `Advent preserves the HatCast home at 1280px`, puis 26 tests réussis.
- **Expected behavior:** Vérifier le parcours à 1280 px sans dépendre d'une relance.
- **Notes/context:** [Job RC 157678592465](https://github.com/plamarque/hatcast/actions/runs/51067269270/job/157678592465). Le T1 A0 du même RC rapporte zéro relance ; il s'agit d'un job distinct.

### BUG-259 — Recette T3 historique désalignée du parcours actuel et du compte E2E

- **Status:** Tests historiques alignés et validés sur staging le 24 décembre 2026 ; intégration locale en cours. **Severity:** Low. **Affected area:** V2, vérification migration T3.
- **Observed behavior:** Le contrôle SQL structurel passe. Les quatre tests historiques Playwright rencontrent le Quiz de l'Avent ouvert automatiquement. Après fermeture du quiz, les consultations agenda, déplacement, historique, activité, statistiques saison et audit sont possibles. Le golden personnel `20 / 12 / 3` ne correspond plus au compte E2E configuré : sur la saison 2025-2026 explicitement sélectionnée, `1 / 0 / 0` est affiché.
- **Expected behavior:** Vérifier les routes et filtres actuels, sur une identité de recette dont le jeu de données golden est défini et reproductible.
- **Diagnosis:** La lecture agrégée V115 en production montre `0 / 0 / 0` pour l'identité E2E ; la seule disponibilité positive de staging a été saisie pendant le gate E1 du RC. Les contrôles de référence avant/après V116/V117 sont conservés dans le rapport A0. Ne pas modifier le golden métier sans recaler son identité et sa base.
- **Recette RC2:** Les quatre parcours sont réussis sur le RC2 en sélectionnant les vues historiques actuelles et l'identité golden définie dans `scripts/v2/fixtures/malice-migration-golden.json`, consultée depuis les comptes de recette. Les KPI `20 / 12 / 3` concordent entre l'interface et l'API sur la saison historique. L'assertion SQL structurelle passe.
- **Vérification automatisée:** Les quatre parcours alignés et le contrôle structurel passent sans relance dans la [campagne 51564045956](https://github.com/plamarque/hatcast/actions/runs/51564045956).

### BUG-258 — Fixture organisateur E1 absente après restauration staging

- **Status:** Fixture staging restaurée et E1 relancé avec succès le 22 décembre 2026. **Severity:** Low. **Affected area:** V2, bootstrap de recette E1 sur staging.
- **Observed behavior:** Le run staging `51061676279`, tentative 1, échoue avant Playwright avec « Reminder organizer has no dedicated troupe membership in the selected staging troupe » après la reprise de staging depuis la production.
- **Expected behavior:** Le compte E2E dédié au rappel existe sur staging avec une adhésion active `MEMBER` dans la troupe de recette. Le bootstrap gère ensuite son droit organisateur saison et son exclusion du roster.
- **Fix:** Récupération de l'identité de recette et de son adhésion seule depuis la branche staging de récupération. Vérification d'absence de collision et restauration transactionnelle sur staging, puis relance du même run.
- **Verification:** Tentative 2 du run `51061676279` : E1 vert, 34 cas réussis, 3 skips prévus. La preuve complète du RC est vérifiée séparément.

### BUG-257 — Assertions E2E obsolètes après les stories 23.23 et cartes agenda

- **Status:** Corrigé, vérifié par les deux recettes E2E ciblées (11 et 10 tests réussis). **Severity:** Low. **Affected area:** V2, E2E de release.
- **Observed behavior:** La suite locale 2.12.1 échoue sur les anciens libellés « Actions du spectacle » pour un stage et « Prochains spectacles » dans le hub collectif, ainsi que sur les attentes d'anciens onglets de paramètres. À 375 px, un écart de 6,953 px échoue également à la borne entière de 7 px du test Accueil.
- **Expected behavior:** Vérifier les libellés contextualisés et les rubriques de la story 23.23, ainsi que l'espacement visuel en pixels CSS entiers.
- **Fix:** Aligner les assertions sur les libellés et la navigation validés, conserver le contrôle des liens directs et des formules, arrondir la mesure géométrique au pixel le plus proche avant de contrôler l'intervalle de 7 à 9 px.

### BUG-256 — URL manquante pour le membre dans le test de rappel isolé

- **Status:** Configuration A0 corrigée localement. **Severity:** Low. **Affected area:** Playwright, rappels isolés.
- **Observed behavior:** Le 22 décembre, les trois variantes échouaient avec Invalid URL dans le second contexte navigateur quand seule la valeur par défaut Playwright était disponible.
- **Expected behavior:** Le membre peut répondre avant la vérification des destinataires.
- **Notes/context:** Le second contexte lit directement PLAYWRIGHT_BASE_URL. Le job A0 fournit explicitement https://localhost:4200. Avec les transports désactivés seuls, les trois cas recevaient zéro livraison. Le simulateur du profil E2E est donc activé pour cette commande. Les trois connexions et les trois scénarios ont réussi sans relance.

### BUG-255 — Espacement déséquilibré des cartes de Mon agenda

- **Status:** Corrigé localement, rendu validé par Patrice. **Severity:** Low. **Affected area:** V2, cartes événement partagées (Mon agenda, Accueil, agenda et historique de saison, Ma troupe).
- **Observed behavior:** La capture de Patrice du 22 décembre 2026 montre une colonne date serrée contre le bord et le séparateur, ainsi qu’un bloc vignette, description et adresse visuellement trop dense.
- **Expected behavior:** Préserver les données utiles à la consultation rapide avec une marge régulière, un espacement lisible des deux colonnes et un descriptif plus léger sur mobile.
- **Fix:** Ajuster le composant partagé et la marge latérale de Mon agenda. Séparer davantage les colonnes et les informations, limiter l’aperçu à deux lignes sur téléphone.
- **Vérification:** 119 tests Angular ciblés réussis. Chromium sur l’instance H2 isolée, Agenda à 320, 360, 393, 480 et 1280 px, Accueil et agenda de saison à 393 px : aucun débordement horizontal, marges de la date, séparation et espacements mesurés ; description limitée à deux lignes sur mobile. Captures réelles à 320 et 360 px en thème sombre. Rendu accepté par Patrice le 22 décembre 2026.

### BUG-254 — Création d’événement difficile à trouver depuis Mon agenda

- **Status:** Corrigé localement, placement validé par Patrice. **Severity:** Low. **Affected area:** V2, navigation organisateur et création d’événement.
- **Observed behavior:** Un organisateur a signalé qu’il ne retrouvait plus la commande de création d’événement. Elle est accessible depuis le menu de la saison, ce qui impose de rejoindre cet écran depuis le parcours membre.
- **Expected behavior:** L’accès à la création d’événement doit être facile à retrouver pour les utilisateurs qui disposent de ce droit.
- **Notes:** L’analyse PostHog du 21 décembre 2026 confirme que Mon agenda est l’écran le plus visité par l’organisateur concerné sur les 90 derniers jours. Le formulaire de création pleine page commun à la saison et ses permissions sont réutilisés.
- **Fix:** Bouton circulaire dans l’en-tête de Mon agenda, réservé aux utilisateurs ayant au moins une saison autorisée, choix des destinations le cas échéant et retour sur le calendrier lors d’une annulation.
- **Vérification:** 300 tests Angular ciblés et E2E isolé `chromium-23-22` réussi deux fois (3 tests chacune, authentification incluse). Création réelle sur fixture E2E, retour avec date conservée, accès direct refusé au membre ordinaire. Placement et correction des cartes déjà validés par Patrice.

### BUG-253 — Cartes de l’agenda de saison restées à l’ancien format

- **Status:** Corrigé localement, rendu validé par Patrice. **Severity:** Low. **Affected area:** V2, Agenda et Historique de saison, aperçu Ma troupe.
- **Observed behavior:** Sur l’agenda Malice 2026-2027, le statut personnel reste un carré à droite et les cartes omettent l’heure, la vignette, la description et le lieu présents dans Accueil et Mon agenda.
- **Expected behavior:** Réutiliser la carte commune des événements, en conservant les catégories de saison, les filtres et les droits des actions.
- **Fix:** Utiliser `AgendaEventCard` dans `SeasonAgenda`, avec les données de l’événement de saison et ses règles existantes d’interaction.
- **Vérification:** Stack H2 avec compte fictif et Chromium à 320, 390 et 1280 px. Bandeau de participation pleine largeur sans débordement horizontal, ouverture du dialogue et de la fiche du spectacle, historique en lecture seule. La date affiche le jour de semaine, le numéro du jour, le mois et l’heure connue sur des lignes distinctes. La description est espacée de la vignette.

### BUG-252 — Sélecteur E2E ambigu sur les statistiques de saison

- **Status:** Corrigé localement, 5 tests E2E ciblés réussis. **Severity:** High (gate de release). **Affected area:** V2, E1-ORG-010 et consultation des statistiques.
- **Observed behavior:** Le gate du RC 2.12.0-rc.2 (run GitHub 50695735693) échoue deux fois sur E1-ORG-010, car le sélecteur commun correspond à la grille principale et au tableau de participation par rôle.
- **Expected behavior:** Vérifier le chargement effectif de la grille de participation principale et ses lignes, y compris lorsque la table des rôles est présente.
- **Fix:** Cibler la région accessible de la grille principale, attendre la grille ou son état vide et compter uniquement ses lignes dans les assertions E1 et migration.

### BUG-251 — Résumé collectif et libellés de mode superflus sur les cartes événement

- **Status:** Corrigé et intégré localement dans v2. Recette sur téléphone acceptée par Patrice. **Severity:** Low. **Affected area:** V2, cartes d’atelier en sondage avec souhaits dans Accueil, Mon agenda, l’agenda de saison et le détail de l’atelier.
- **Observed behavior:** La recette 23.18 sur staging affiche « 0 Dispo · 0 Pas dispo · 29 Non renseigné » et « Sondage avec souhaits » dans les cartes d’atelier, en plus du statut personnel.
- **Expected behavior:** Les cartes d’événement restent compactes, avec le statut personnel et l’accès aux détails de participation. Les compteurs collectifs sont réservés à Dispos, y compris pour les annonces et les disponibilités simples. Les états de brouillon et d’équipe restent visibles. Le détail de l’activité évite aussi de répéter son nom lorsque la nature et le type se nomment Atelier.
- **Notes:** Correction demandée par Patrice après recette de la reprise provisoire. La présentation est partagée entre les cartes et leurs libellés accessibles pour toutes les natures, y compris la disponibilité simple.

### BUG-250 — Raccourci Avent au-dessus du bouton Mois sur mobile

- **Status:** Corrigé localement dans v2, vérification visuelle sur copie de recette et test E2E ciblé réussis. **Severity:** Low. **Affected area:** V2, Mon agenda et raccourci Avent sur mobile.
- **Observed behavior:** Sur Chromium émulé à 393 × 851 px, le pictogramme cadeau Avent chevauche le bord supérieur droit du bouton « Mois ». Le parcours du calendrier reste possible et les points correspondent aux cartes.
- **Expected behavior:** Le raccourci Avent et les commandes de Mon agenda disposent de cibles distinctes sans recouvrement, y compris quand le calendrier est déplié.
- **Fix:** Retirer le mois répété, placer les commandes Mois et Filtre dans une rangée en flux sous le titre, en réservant la place du cadeau et du profil sur mobile.
- **Vérification:** Chromium à 320, 360 et 402 px, format court 320 × 480, paysage 667 × 375 et bureau 1728 × 1117. Ouverture du calendrier et des filtres vérifiée. Le raccourci Avent est présenté par une réponse simulée en navigateur sur la copie locale.

### BUG-249 — Fixture PostgreSQL de confidentialité Avent incomplète après V105

- **Status:** Corrigé localement, CI à confirmer. **Severity:** High (gate de release). **Affected area:** V2, CI Advent privacy regression.
- **Observed behavior:** Le run GitHub 50679395438 échoue dans `AdventMemberPostgresTest`, test de prévisualisation privée, avec une erreur SQL PostgreSQL à la lecture du résultat. La fixture s’arrête à V99 tandis que le calcul du score consulte la table de compensations créée en V105.
- **Expected behavior:** Vérifier la prévisualisation isolée avec les migrations utilisées par le calcul courant, sans modifier les assertions de confidentialité.
- **Fix:** Appliquer V105 à la fixture PostgreSQL isolée du test de prévisualisation.
- **Vérification:** Les cinq suites PostgreSQL du gate (12 tests, zéro échec ni test ignoré) passent après recompilation propre sur PostgreSQL 16 local jetable.

### BUG-248 — Fixtures et assertions E2E obsolètes lors de la release 2.12.0

- **Status:** Corrigé localement, suite complète et CI à confirmer. **Severity:** Medium. **Affected area:** V2, gate de release E2E local et CI.
- **Observed behavior:** Le test de sélection manuelle 23.6a attend l’onglet Équipe sur un stage sans sondage de souhaits ni capacité configurée. Le test 19.20 attend deux onglets de paramètres alors que les stories 23.3 et 23.5 ont ajouté Rôles et Types. Le passage T1 du 20 décembre 2026 échoue sur ces deux tests (142 réussis, 7 ignorés, 2 non exécutés).
- **Expected behavior:** Vérifier une sélection manuelle de stage à places limitées, sans tirage ni exposition des chances, et vérifier les quatre onglets de paramètres actuels avec absence de l’ancien onglet Politiques.
- **Fix:** Initialiser et réinitialiser les paramètres de souhaits et capacités de la fixture E1, et vérifier explicitement les libellés des onglets actuels.
- **Vérification:** Projets Playwright `e1-desktop-orga` et `chromium-19-20`, 13 tests réussis.


### BUG-247 — Compteur d’un groupe d’atelier sur une ligne séparée

- **Status:** Clos localement avec la story 23.17, recette acceptée par Patrice. **Severity:** Low. **Affected area:** V2, en-têtes de groupes dans Équipe.
- **Observed behavior:** Patrice montre que le compteur « 8 / 10 » apparaît sous « Groupe de l’aprem » sur la capture de recette.
- **Expected behavior:** Présenter le nom et le compteur sur la même ligne lorsque la largeur le permet, en conservant le compteur insécable.
- **Fix:** Aligner le titre et le compteur sur leur ligne de base avec un conteneur flex, le libellé pouvant se replier s’il est exceptionnellement long.
- **Vérification:** Chromium à 320 px en thème sombre, 390 et 1280 px en thème clair : titre et compteur sur la même ligne, sans débordement horizontal. Les 113 tests de l’onglet Équipe passent.


### BUG-246 — Compteur des disponibles décalé après retour dans Dispos

- **Status:** Clos localement avec la story 23.17, recette reproduite et acceptée par Patrice. **Severity:** Low. **Affected area:** V2, Dispos d’un stage.
- **Observed behavior:** La vidéo du Stage XXX montre 18 disponibles au premier calcul. Entre 01:33 et 01:38, l’indicateur de Dispos paraît passer de 17 à 16 après le refus de Céline. À 02:18, il affiche de nouveau 17. Le journal d’audit local établit 18 personnes disponibles au premier calcul et 17 après le refus. Le résumé API final confirme 17 disponibles, 2 indisponibles et 13 sans réponse.
- **Expected behavior:** Le compteur affiché suit le dernier état des réponses, y compris au retour de l’onglet Équipe.
- **Cause:** `EventDetail` conserve un résumé de démarrage de l’onglet Dispos distinct du résumé courant. Les votes modifiaient uniquement ce dernier. La recréation de l’onglet au retour d’Équipe réutilisait donc les réponses initiales.
- **Fix:** Les changements du résumé courant actualisent également le résumé utilisé pour rouvrir l’onglet, y compris les rafraîchissements réussis. Une réponse relative à un autre événement est ignorée.
- **Vérification:** 97 tests Angular ciblés Dispos/détail événement dont un test de changement d’onglet après vote. Reproduction exacte sur une copie de Stage XXX par les contrôles de l’interface : 18 disponibles, puis 17 disponibles et 2 indisponibles après le refus de Céline ; le retrait d’un seul souhait de Nico conserve ces compteurs. Toutes les affectations résultantes respectent les souhaits.

### BUG-245 — Répartition d’atelier bloquée après modification d’un souhait

- **Status:** Clos localement avec la story 23.17, recette acceptée par Patrice. **Severity:** Medium. **Affected area:** V2, répartition automatique Stage/Entraînement (23.17).
- **Observed behavior:** Sur Stage XXX, 18 volontaires sont initialement répartis en 9 + 9, tous selon leurs souhaits (lecture du journal d’audit). Céline devient indisponible après sa sélection le matin. La relance refuse toute répartition (409) jusqu’à son retrait manuel, puis affiche 8 + 9. Nico retire son souhait d’après-midi alors qu’il occupe une place l’après-midi. La relance est de nouveau refusée. Le résumé API final confirme qu’il souhaite uniquement le matin et reste assigné l’après-midi, alors que le matin a deux places libres.
- **Expected behavior:** Une relance du calcul doit prendre en compte la modification de disponibilité des participants et produire une composition compatible. Conserver les affectations compatibles, puis libérer et recalculer les autres, y compris les affectations manuelles devenues incompatibles (décision Patrice).
- **Cause:** `CompositionSlotAssignmentService.allocateWorkshop` refuse l’ensemble de la transaction dès qu’une affectation existante ne figure plus dans les souhaits courants. Le message générique n’indique ni les personnes ni les places concernées.
- **Notes:** Recette vidéo 01:33–02:43, contrôlée contre les affectations et souhaits enregistrés en lecture seule sur H2.
- **Fix:** La répartition filtre les affectations courantes sous verrou, conserve les places compatibles, libère les autres et recalcule les places libres dans la même transaction, avec audit des retraits et des nouvelles affectations. En cas de doublon entre groupes alternatifs une seule place compatible est conservée selon l’ordre stable des places.
- **Vérification:** 39 tests API ciblés réussis, avec retrait d’un souhait, refus, affectations manuelles préalables, doublon, répartition 14 + 14 et concurrence. Recette Chromium émulée sur un stage H2 distinct de deux groupes de dix : 9 + 9, refus d’Alice (8 + 9), retrait du souhait après-midi de Nico (9 + 8, Nico déplacé au matin). Toutes les autres places sont conservées et le brouillon reste non validé. Le Stage XXX de Patrice a été consulté en lecture seule.

### BUG-244 — Affectations déjà en place momentanément masquées pendant le tirage

- **Status:** Ouvert, constat visuel et cause vérifiée dans le code le 20 décembre 2026. **Severity:** Low. **Affected area:** V2, Équipe et animation du tirage des spectacles.
- **Observed behavior:** Lors de la recette de Patrice de la story 23.17 (05:14–05:20), Lætitia est affectée manuellement avant un tirage sur un rôle partiellement rempli. Sa ligne apparaît vide pendant la préparation/animation avant de retrouver son occupant dans le résultat final.
- **Expected behavior:** Pendant un remplissage qui conserve les affectations existantes, ces personnes restent visibles sur leurs places.
- **Cause:** `EventEquipeTab.draw()` appelle `beginDrawPrepare({ preserveExistingSlots: false })` puis initialise l’animation avec une liste vide, alors que le serveur conserve les occupants des rôles partiellement remplis. Aucun retrait persistant observé.

### BUG-243 — Places des groupes d’atelier difficiles à distinguer dans Équipe

- **Status:** Clos localement avec la story 23.17, recette acceptée par Patrice. **Severity:** Medium. **Affected area:** V2, Équipe Stage et Entraînement.
- **Observed behavior:** Deux groupes dont les noms commencent par « Groupe » présentent leurs compteurs en tête de l’écran, puis leurs places dans une grille commune. Au défilement, les libellés de rôles tronqués se ressemblent et la limite entre groupes n’est pas identifiable (vidéo 02:56–03:20).
- **Expected behavior:** L’organisateur peut reconnaître le groupe de chaque place et retrouver ses effectifs associés pendant le parcours de sélection.
- **Cause:** Le rendu présente les en-têtes dans une section séparée, puis `slotRows()` aplatit les lignes de tous les groupes (`workshopRoles().flatMap(...)`).
- **Fix:** Les en-têtes complets et compteurs sont insérés juste avant leurs places respectives. Les lignes réutilisent les contrôles de sélection et retrait d’Équipe. Le libellé de rôle répétitif est retiré des lignes d’atelier. Vérifié sur la recette Chromium à 390 px, deux groupes de 14 places.

### BUG-242 — Confirmation de stage ouverte sur le mauvais rôle

- **Status:** Corrigé localement en 23.15. **Severity:** Medium. **Affected area:** V2, notifications, agenda et dialogue de participation.
- **Observed behavior:** Le lien de confirmation ouvrait le premier rôle de la personne, même déjà confirmé. La demande ne précisait pas le rôle restant. Depuis l’agenda, la réponse ne transmettait pas l’identité attendue après réutilisation de la place (voir BUG-241). Sur Chromium, le focus restait sur le document et Tab atteignait Annuler avant Confirmer.
- **Expected behavior:** Ouvrir un rôle encore en attente, protéger la nouvelle affectation et placer le focus sur le titre du dialogue.
- **Fix:** Vérification des places en attente lors de l’envoi, filtrage du lien de stage, identité attendue depuis l’agenda et focus Material sur le titre.

### BUG-241 — Actions périmées après réutilisation d’une place de stage

- **Status:** Clos localement avec la story 23.14. **Severity:** High. **Affected area:** V2, sélection manuelle de stage et entraînement.
- **Observed behavior:** Lors de la revue, une action ouverte avant le remplacement d’une personne pouvait viser le nouvel occupant de la même place. Le rafraîchissement après conflit pouvait garder une ancienne capacité à l’écran.
- **Expected behavior:** Préserver le nouvel occupant et présenter les capacités et affectations actuelles après un conflit.
- **Fix:** Le client transmet l’identité attendue lors du retrait ou de la réponse par procuration. Le serveur la compare sous verrou. Le client recharge les deux données avant de réactiver les commandes. Tests de réutilisation de place et de conflit HTTP 409.

### BUG-240 — Retrait manuel sur une composition validée et contrat OpenAPI

- **Status:** Clos localement avec la story 23.14 (contrat OpenAPI). **Severity:** Medium. **Affected area:** V2, contrat de composition.
- **Observed behavior:** Avant la story 23.14, `services/api/openapi/composition.yaml` annonçait déjà un conflit 409 pour le retrait sur une place occupée après validation. Dans `CompositionSlotAssignmentService.assignSlot`, un organisateur peut libérer cette place avec `participantId: null`. Le remplacement direct est refusé.
- **Expected behavior:** Le contrat et le serveur doivent indiquer la même règle pour ce retrait.
- **Notes:** Vérifié dans le code de `06166190` après BUG-232 et reproduit sur H2 avec la sélection manuelle de stage. Le remplacement direct est refusé avec 409. Le retrait puis la nouvelle affectation réussissent. Patrice a confirmé la mise en conformité de la documentation. Le contrat OpenAPI décrit le retrait autorisé et les conflits 409 conformément au serveur.

### BUG-239 — Choix en cours de saisie perdu à l’enregistrement d’un stage

- **Status:** Clos localement, recette validée par Patrice le 20 décembre 2026. **Severity:** Medium. **Affected area:** V2, formulaire de création et de modification des stages et entraînements.
- **Observed behavior:** Après activation des disponibilités, un choix saisi dans « Nouveau choix » peut être ignoré lors de l’enregistrement s’il n’a pas été ajouté à la liste. La touche Entrée ne valide pas un nouveau libellé sans suggestion du catalogue.
- **Expected behavior:** Valider un nouveau libellé sans ambiguïté au clavier et signaler une saisie non terminée avant l’enregistrement.
- **Fix:** La touche Entrée ajoute le nouveau choix sans suggestion concurrente. Le formulaire refuse l’enregistrement tant qu’un libellé reste en cours de saisie, puis conserve l’ensemble des choix ajoutés. Vérification sur Chromium mobile à 390 px : activation des disponibilités d’un stage informatif, ajout de AAA, saisie de BBB, refus de sauvegarde prématurée, validation de BBB au clavier, PATCH réussi et réouverture des deux choix après rechargement complet.
- **Notes:** Constat reproduit pendant la recette de Patrice. Son événement précis n’a pas été identifié dans les données consultées.

### BUG-238 — Disponibilités non modifiables après création d'un événement

- **Status:** Clos localement, recette validée par Patrice le 20 décembre 2026. **Severity:** Medium. **Affected area:** V2, modification d'un événement hors spectacle.
- **Observed behavior:** Le formulaire de création propose « Demander les disponibilités », mais le formulaire de modification n'expose pas ce réglage. Un stage créé comme annonce ne peut pas ouvrir les disponibilités ensuite, et un stage créé avec des choix ne peut pas être rebasculé en mode informatif.
- **Expected behavior:** L'organisateur peut corriger le choix du mode après la création, activer les disponibilités et, lorsque les règles de conservation des données le permettent, les désactiver.
- **Notes:** Le PATCH accepte désormais le mode de participation. La désactivation conserve les souhaits, capacités et réponses, et la réactivation du même mode les retrouve. Patrice a confirmé que la pause est permise même pour une composition validée et que tout l’historique doit être conservé. La pause suspend donc les actions et rappels, conserve les affectations et confirmations et permet de retrouver la composition à la reprise. La conversion qui réinterpréterait des réponses ou des affectations reste refusée. Vérifications : 191 tests API ciblés, 2 463 tests Angular, recette Chromium mobile de pause et reprise d’une composition validée.

### BUG-237 — Activer une saison désactive les autres saisons de la troupe

- **Status:** Corrigé localement le 30 décembre 2026. **Severity:** Medium. **Affected area:** V2, activation de saison.
- **Correction:** L’activation verrouille la saison ciblée comme l’archivage et la réactivation. Le test `SeasonControllerIntegrationTest` vérifie que la première saison activée reste active après activation de la seconde.
- **Observed behavior:** `SeasonService.activate` appelle `SeasonRepository.deactivateAllActiveInTroupe` avant d’activer la saison choisie. Cette requête retire le marqueur `is_active` à toutes les autres saisons actives de la troupe.
- **Expected behavior:** Selon DOMAIN.md et l’ADR 0011 §2, plusieurs saisons peuvent être actives simultanément et l’activation de l’une doit préserver les autres.
- **Notes:** La requête de l’agenda membre filtre les saisons archivées et les droits de visibilité indépendamment de ce marqueur. Aucune activation exécutée lors du diagnostic.

### BUG-236 — Heure fictive dans l’annonce de composition d’un stage sans horaire

- **Status:** Ouvert. **Severity:** Low. **Affected area:** V2, partage de composition et calendrier civil.
- **Observed behavior:** Lors de la vidéo de recette 23.14, le stage du 30 janvier 2031 a été créé avec `schedule.startDate` sans heure. Après publication, la boîte « Annoncer la compo » inclut « à 00:00 » dans son message.
- **Expected behavior:** Indiquer la date sans inventer d’heure lorsque l’horaire est inconnu.
- **Notes:** Reproduit sur la stack H2 de 23.14. Le chemin de partage transmet `ev.startsAt` comme `eventDateIso`. Cette observation complète le périmètre de BUG-194.

### BUG-235 — Saisie des dates et heures sur quatre lignes dans le formulaire d’événement

- **Status:** Clos localement, recette validée par Patrice le 20 décembre 2026. **Severity:** Low. **Affected area:** V2, création et modification d’un événement interne.
- **Observed behavior:** Sur téléphone, chaque date et son heure occupent deux lignes distinctes. La saisie des horaires demande plus de défilement.
- **Expected behavior:** Réunir chaque date et son heure sur une ligne. Seule la date de début est obligatoire parmi ces quatre valeurs.
- **Notes:** Signalé le 20 décembre 2026 sur la création d’un stage. La fin reste dans les détails à la création. La publication sur le site conserve son formulaire distinct.
- **Fix:** Les dates et heures partagent un cadre Material par ligne, avec calendrier et saisie native de l’heure. Les valeurs facultatives restent indépendantes.
- **Vérification:** Chromium à 320, 375 et 1280 px et WebKit à 390 px, en thèmes clair et sombre. Création avec heure de fin seule puis modification avec début à minuit et date de fin au lendemain sans heure : les deux requêtes API H2 répondent 200 avec les valeurs attendues. Recette sur téléphone validée par Patrice.
- **Clôture:** Relance ciblée sur la base v2 du 20 décembre 2026 : 70 tests Angular réussis.

### BUG-234 — Débordement horizontal de la liste des participants sur mobile

- **Status:** Clos localement, recette validée par Patrice le 20 décembre 2026. **Severity:** Low. **Affected area:** V2, administration des participants de saison et d'événement sur mobile.
- **Observed behavior:** En recette H2 du BUG-233, après connexion et filtrage sur un participant seed, Chromium mobile émulé à 412 px présente une largeur de document de 468 px, y compris après fermeture du bandeau d'installation. Le champ de recherche et les commandes de fin de ligne dépassent de l'écran. Le menu de nomination reste utilisable.
- **Expected behavior:** Les champs et les commandes de la liste restent accessibles dans la largeur de l'écran, sans défilement horizontal de la page.
- **Cause:** Reproduit sur `276af038` à 412 px avec une identité de test longue : largeur de document de 501 px dans les deux écrans. Les colonnes implicites des grilles conservaient leur minimum intrinsèque et le nom sans rupture débordait de sa ligne. À 320 px, un titre de saison long pouvait également élargir le fil d'Ariane au-delà de son conteneur flex.
- **Fix:** Les grilles partagées des deux écrans utilisent une colonne `minmax(0, 1fr)`. En mobile, l'identité peut se replier et les puces de rôle et boutons disposent d'une ligne dédiée. Le fil d'Ariane peut se contracter à côté du bouton de compte. Les menus de rôle et les cibles tactiles des icônes mesurent 48 px.
- **Vérification:** Chromium sur H2 isolé, liste et filtrage à 320, 360, 390, 412, 480, 768 et 1280 px pour la saison et l'événement. Les 42 mesures de largeur égalent le viewport, toutes les actions tiennent à l'écran. Nomination réelle d'Angie et ouverture des dialogues Ajouter, Modifier et Retirer vérifiées. 28 tests unitaires Angular et les cinq tests Playwright du projet 3.19 réussis (dont un test de préparation). Les mesures et captures de cette recette automatisée ont été effectuées sous Chromium émulé.
- **Clôture:** Relance ciblée le 20 décembre 2026 : 28 tests unitaires Angular et 2 tests Playwright réussis (préparation et régression BUG-234).

### BUG-233 — Échec de la notification de nomination d’un organisateur de saison

- **Status:** Clos localement, recette validée par Patrice le 20 décembre 2026. **Severity:** Medium. **Affected area:** V2, notifications de droits organisateur.
- **Observed behavior:** Sur H2, l’attribution des droits de saison réussit mais le traitement après validation de la transaction échoue sur la clé étrangère `notification_reminder_marks.event_id` (SQLState 23506). Le test de confirmation par procuration passe malgré l’exception du listener.
- **Expected behavior:** Le traitement de la notification de nomination doit pouvoir enregistrer sa marque de déduplication pour le périmètre concerné.
- **Cause:** Reproduit de nouveau sur `06166190` avec `CompositionParticipationIntegrationTest`, cas `season organizer can proxy confirm on foreign slot`. Le test passe malgré `TransactionSynchronization.afterCompletion threw exception`, SQLState 23506. `OrganizerScopeGrantedNotificationService` transmet l’identifiant du périmètre comme `eventId`, alors que V51 impose une référence à `events.id`. La promotion admin de groupe présente le même défaut de clé étrangère ; une nomination d'événement possède la référence valide.
- **Fix:** V114 ajoute les références de saison et de groupe à `notification_reminder_marks`, conserve les marques d'événement et impose exactement un périmètre. La réservation atomique dans une transaction indépendante ignore les doublons de clé unique et laisse remonter les autres violations d'intégrité. L'envoi reste après commit, limité au compte promu, email transactionnel et push selon l'éligibilité existante. Aucune reprise rétroactive.
- **Vérification:** Les tests d'intégration capturent les emails MIME et les requêtes push avec transport de test et vérifient les trois périmètres, la déduplication, les droits persistés, les refus et les annulations de transaction. Suite ciblée élargie H2 : 297 réussis, quatre tests PostgreSQL Avent optionnels non exécutés. `ProxyNotificationIntegrationTest` réutilise le participant synchronisé par BUG-232 pour maintenir sa fixture de compte lié via l'adhésion. PostgreSQL 17 jetable valide V114 sur des marques V51/V61 existantes, y compris les échéances et dates civiles des rappels, les clés étrangères, les suppressions en cascade et la réservation concurrente. Recette API H2 locale sur une saison sans événement : deux nominations renvoient 200, une seule tentative de notification est traitée, Charlène obtient les droits de saison. Chromium mobile : Angie peut être promue et conserve son rôle après reconnexion.
- **Clôture:** 39 tests ciblés réussis le 20 décembre 2026, dont la migration, les nominations et les notifications par procuration. Aucune exception du listener après commit dans les rapports.

### BUG-232 — Participants non synchronisés dans une saison neuve lors de la lecture des candidats

- **Status:** Clos localement, recette validée par Patrice le 20 décembre 2026. **Severity:** High. **Affected area:** V2, roster saison et disponibilités de spectacle.
- **Observed behavior:** Créer un groupe et une saison via l’API, créer un spectacle, ouvrir les disponibilités et répondre disponible avec le compte administrateur du groupe. `GET .../availability/me` retourne disponible mais le résumé ne contient aucun participant et la liste des candidats est vide. Reproduit avec tirage activé et désactivé. L’ajout explicite d’un participant dans une autre saison de recette permet la sélection manuelle.
- **Expected behavior:** Un membre actif éligible synchronisé dans la saison apparaît avec sa réponse et peut être proposé pour les rôles choisis.
- **Cause:** La création enregistrait la saison sans ses participants. La réponse du membre était enregistrée par compte, mais le résumé lisait les participants actifs de la saison. Dans `getCandidates`, la synchronisation rejoignait la transaction en lecture seule et ne persistait pas les lignes manquantes. Sur H2 à `425e472f`, le compteur restait à zéro après ces lectures. La liste d’administration des participants le faisait passer à un et rendait la réponse visible sans nouveau vote.
- **Fix:** `SeasonService.create` appelle `ensureMembershipParticipants` dans sa transaction d’écriture avant de renvoyer le compteur. `getCandidates` lit les participants persistés et conserve les contrôles d’accès et les filtres d’éligibilité. Aucune reprise en masse des saisons existantes.
- **Vérification:** `TroupeCreationIntegrationTest` couvre les deux modes depuis la création du groupe, sans synchronisation forcée. Recette H2 et Chromium mobile le 20 décembre 2026 avec le même identifiant de participant du résumé à l’équipe publiée. Sans tirage, aucune cote ni commande et refus du tirage par l’API (409). Avec tirage, 100 % pour le seul candidat, puis 50 % chacun sur un autre spectacle avec deux membres sans historique.
- **Clôture:** Bilan de 752 tests réussis après relance des suites adaptées, trois tests de performance Neon hors recette H2. Les 23 tests ciblés de clôture réussissent également.

### BUG-231 — Portraits peu lisibles dans la course de l’Avent

- **Status:** Corrigé localement. **Severity:** Low. **Affected area:** V2, classement de l’Avent.
- **Observed behavior:** Sur la capture du 20 décembre, le traîneau de profil recouvre le bas du portrait et certains prénoms masquent le lutin suivant. La largeur affichée des portraits reste à 29 px même sur grand écran. Après agrandissement, les lutins proches se masquent encore sur mobile.
- **Expected behavior:** Le portrait domine la luge vue de face, les deux patins indiquent sa position et les prénoms laissent les visages dégagés.
- **Fix:** Taille adaptée au couloir, deux positions latérales sur piste large et décalage progressif des lutins proches sur piste étroite. Masquage des prénoms sans espace libre. Une superposition partielle reste possible, surtout à partir de trois lutins groupés. Un appui donne accès à tout le couloir.

### BUG-230 — Incohérences lors de la modification des souhaits

- **Status:** Corrigé en revue 23.13. **Severity:** High. **Affected area:** V2, sondages Stage/Entraînement.
- **Observed behavior:** Le retrait d’un choix voté laissait des réponses disponibles sans choix ; un souhait ponctuel ne pouvait pas être renommé ; des libellés ambigus et des capacités non entières pouvaient être soumis ; un choix ponctuel apparaissait dans les statistiques d’autres saisons.
- **Expected behavior:** Préserver les réponses et leurs identités, refuser les valeurs ambiguës, limiter les choix ponctuels aux événements concernés.
- **Fix:** Protection transactionnelle du retrait, renommage stable, validation des données, filtrage des statistiques et mode de sondage explicite préservant les anciennes sélections.

### BUG-229 — Libellé de publication orienté spectacle pour les stages

- **Status:** Corrigé en revue 23.13. **Severity:** Low. **Affected area:** V2, confirmation de publication d'une activité.
- **Observed behavior:** La recette vidéo de la story 23.13 montre le message « Spectacle publié. » après publication réussie d'un stage à disponibilité simple et d'un stage avec souhaits.
- **Expected behavior:** Le message de confirmation décrit la publication de l'événement avec un libellé adapté à sa nature.
- **Notes:** Constat dans `event-infos-tab.ts`, `event-detail-draft-banner.ts` et `event-detail.ts`; le parcours de publication reste fonctionnel.
- **Fix:** Les trois chemins affichent une confirmation adaptée à la nature de l’événement.

### BUG-228 — Mois absent des cartes agenda

- **Status:** Corrigé localement ; recette utilisateur validée. **Severity:** Low. **Affected area:** V2, cartes agenda et accueil.
- **Observed behavior:** La carte affichait le jour et éventuellement l’heure, sans préciser le mois.
- **Fix:** Affichage du mois abrégé et adaptation de la disposition des cartes, en conservant les informations et actions des activités. Tests ciblés du composant ; recette utilisateur validée.

### BUG-227 — Retrait silencieux des besoins lors du changement de nature et doublons de noms

- **Status:** Corrigé côté interface dans le worktree 23.5. **Severity:** Medium. **Affected area:** V2, types d’événements.
- **Observed behavior:** Un Atelier rattaché à Spectacle avec des besoins par défaut est passé à Entraînement lors de la recette. Les besoins ont été retirés sans avertissement et un Atelier de même nom déjà actif est resté visible.
- **Expected behavior:** Prévenir avant d’enregistrer un type dont les besoins seront retirés et signaler un nom identique déjà actif dans l’activité.
- **Fix:** Confirmation explicite dans le formulaire et avertissement de doublon. Les rôles du catalogue et les identités des types sont conservés. Le parcours de souhaits par créneau pour les ateliers relève de 23.13.

### BUG-226 — Confirmation d’archivage hors écran et types archivés mélangés aux actifs

- **Status:** Corrigé dans le worktree 23.5. **Severity:** High. **Affected area:** V2, paramètres de la troupe, Types.
- **Observed behavior:** Sur le téléphone de Patrice, le clic sur Archiver affichait une confirmation après toute la liste. Les archives restaient mêlées aux types utilisables. À 320 px, les onglets longs pouvaient aussi masquer Types.
- **Expected behavior:** Confirmer ou annuler sans rechercher le bouton. Réserver la liste courante aux types actifs et rendre les archives consultables à la demande.
- **Fix:** Dialogue Material avec nom et activité, vue Archives séparée, édition en dialogue et barre d’onglets compacte. Essai local sur un type temporaire avec annulation puis confirmation.

### BUG-225 — Les types personnalisés sont tous classés comme spectacles

- **Status:** Corrigé et vérifié dans le worktree 23.5. **Severity:** Medium. **Affected area:** V2, catalogue des types et sélecteur d’activité.
- **Observed behavior:** Lors de la recette sur téléphone, un type « Atelier » créé dans le catalogue était proposé parmi les spectacles, indépendamment de son activité.
- **Expected behavior:** Un type appartient à une nature d’événement choisie dans les paramètres ; le sélecteur affiche le type dans le groupe correspondant. Le sondage de disponibilité historique reste compatible.
- **Fix:** Rattachement de nature enregistré dans le catalogue, validation serveur et regroupement par nature ; recette de création d’un Atelier de nature Stage avec disponibilité simple réussie.

### BUG-224 — Parcours de type d’événement trop longs et ambigus

- **Status:** Corrigé et vérifié dans le worktree 23.5. **Severity:** Medium. **Affected area:** V2, paramètres du groupe et création d’événement.
- **Observed behavior:** La recette sur téléphone de Patrice a mis en évidence un formulaire présentant tous les rôles, même à zéro, sans leurs emojis. La création présentait la nature et le type de spectacle dans deux champs éloignés.
- **Expected behavior:** Un formulaire de type court, avec ajout explicite de rôles et quantité par ligne ; un seul choix d’activité à la création distinguant les types de spectacle et les autres activités dans le sélecteur.
- **Fix:** Éditeur de besoins clair et compact ; sélection groupée placée après le titre ; distinction nature/type préservée dans les données.

### BUG-223 — Champs de date très étroits dans le dialogue événement sur desktop

- **Status:** Corrigé dans le worktree 23.5. **Severity:** Low. **Affected area:** V2, dialogue de création d’événement.
- **Observed behavior:** Dans la recette Chromium à 1280 px, la colonne date est comprimée par la colonne heure et les libellés de date sont tronqués ; l’aide de date de fin se répartit sur plusieurs lignes et déborde sur le champ suivant.
- **Expected behavior:** Dates, libellés et aides entièrement lisibles dans le dialogue desktop.
- **Fix:** Date et heure en pleine largeur avec aide dynamique. Rendu vérifié sous Chromium à 1280 px avec les champs de fin dépliés.

### BUG-222 — Sélecteur de type désactivé après le chargement du catalogue

- **Status:** Corrigé et vérifié dans le worktree 23.5 (test Angular et recettes Chromium desktop/mobile). **Severity:** Medium. **Affected area:** V2, création d’événement.
- **Observed behavior:** En recette Chromium, ouvrir directement le sélecteur Type sans renseigner les autres champs restait impossible après la réception du catalogue. Une autre interaction pouvait actualiser la vue.
- **Expected behavior:** Le sélecteur devient utilisable dès la fin du chargement, sans interaction préalable.
- **Fix:** Demander explicitement la mise à jour de la vue après le chargement asynchrone, y compris en cas d’erreur.

### BUG-221 — Bannière d’installation masquant le menu de saison sur mobile

- **Status:** Ouvert. **Severity:** Low. **Affected area:** V2, agenda de saison et bannière d’installation PWA.
- **Observed behavior:** Lors d’une visite sur Chromium en largeur 390 px, la bannière d’installation intercepte les clics sur le menu « Administration de la saison » tant qu’elle reste affichée.
- **Expected behavior:** Le menu doit rester accessible sans superposition de contrôles, y compris si la bannière est présente.
- **Notes:** Constat en recette locale de la story 23.5. Fermer la bannière permet de poursuivre. Pas de modification de la bannière dans cette story. Observé aussi lors de la recette locale 23.27 (390 × 844 px) : la bannière intercepte le clic sur Retour dans la fiche d’un sondage désactivé.

### BUG-220 — Mock de comptage des événements à venir invalide

- **Status:** Corrigé et vérifié localement (6 tests de la classe réussis). **Severity:** Low. **Affected area:** V2, suite API de gestion des adhésions.
- **Observed behavior:** La suite complète échouait dans `TroupeMembershipServiceTest` en construisant l'argument `fromDate` par défaut avec `any()` renvoyant `null`, puis dans le test suivant à cause des matchers Mockito résiduels. Le test et la méthode étaient identiques au commit de base 23.3.
- **Expected behavior:** Vérifier le comptage agrégé sans échec de préparation du mock.
- **Fix:** Fournir explicitement les quatre arguments du mock, sans changer le code de production.

### BUG-214 — Besoins d'événement et rôles archivés lors d'un changement de type

- **Status:** Corrigé et vérifié par tests ciblés (revue 23.3). **Severity:** High. **Affected area:** V2, formulaires événement et équipe.
- **Observed behavior:** Un formulaire pouvait reproposer un rôle historique archivé, tandis que l'autre pouvait ramener un rôle personnalisé déjà offert à zéro lors d'un changement de type.
- **Expected behavior:** Préserver les besoins personnalisés existants, ne pas augmenter un besoin archivé, présenter les valeurs effectives avant enregistrement.

### BUG-215 — Anciennes PWA bloquées après suppression des besoins personnalisés

- **Status:** Corrigé et vérifié par tests ciblés (revue 23.3). **Severity:** Medium. **Affected area:** V2, disponibilités.
- **Observed behavior:** La présence d'une clé personnalisée à zéro pouvait bloquer indéfiniment une ancienne PWA.
- **Expected behavior:** Protéger les offres et réponses personnalisées sans bloquer une écriture compatible après leur retrait.

### BUG-216 — Instantané de catalogue périmé lors d'une écriture événement

- **Status:** Corrigé et vérifié par tests ciblés (revue 23.3). **Severity:** Medium. **Affected area:** V2, catalogue, événements et audit.
- **Observed behavior:** Une validation pouvait lire le catalogue sous verrou alors que l'entité du groupe utilisée pour la réponse et l'audit conservait un instantané chargé auparavant.
- **Expected behavior:** La validation, la réponse et l'audit utilisent des définitions cohérentes dans la transaction.

### BUG-217 — Libellés et décompte des rapports par rôle

- **Status:** Corrigé et vérifié par tests ciblés (revue 23.3). **Severity:** Medium. **Affected area:** V2, statistiques et exports.
- **Observed behavior:** Les abréviations historiques pouvaient masquer les renommages et un retrait pouvait exclure une autre affectation au même rôle. Le ratio global pouvait déduire un retrait partiel d'une disponibilité distincte.
- **Expected behavior:** Afficher les libellés courants, préserver les affectations survivantes, décompter une seule fois les événements dans chaque total distinct.

### BUG-218 — Interprétation en formule des libellés exportés

- **Status:** Corrigé et vérifié par tests ciblés (revue 23.3). **Severity:** High. **Affected area:** V2, exports CSV.
- **Observed behavior:** Un libellé de rôle commençant par un préfixe de formule pouvait être interprété comme une formule dans un tableur.
- **Expected behavior:** Les cellules textuelles contenant des libellés restent du texte.

### BUG-219 — Renommage des formes grammaticales d'un rôle

- **Status:** Corrigé et vérifié par tests ciblés (revue 23.3). **Severity:** Medium. **Affected area:** V2, paramètres des rôles.
- **Observed behavior:** La modification du libellé neutre pouvait remplacer une forme grammaticale explicitement conservée par l'administrateur.
- **Expected behavior:** Les valeurs explicitement fournies restent inchangées.

### BUG-211 — Références historiques de rôle insuffisamment vérifiées dans le catalogue du groupe

- **Status:** Corrigé et vérifié localement (revue 23.3a). **Severity:** Medium. **Affected area:** V2, préparation du catalogue et participation.
- **Observed behavior:** Avec un catalogue incomplet injecté en recette, une création à besoins partiels pouvait stocker des clés normalisées absentes et les parcours disponibilité, candidats, affectation et tirage continuaient à utiliser les seules clés historiques offertes.
- **Expected behavior:** Vérifier les références dans le groupe propriétaire après autorisation, y compris les rôles archivés déjà offerts. Les anciennes références restent lisibles.
- **Fix:** Vérification des besoins normalisés en sélection et garde de référence historique partagée dans les écritures concernées. Cas de recette avec catalogue incomplet et rôle archivé.

### BUG-212 — Les modes sans rôles validaient les champs ignorés des anciens clients

- **Status:** Corrigé et vérifié localement (revue 23.3a). **Severity:** Low. **Affected area:** V2, création d'événement informatif ou à disponibilité simple.
- **Observed behavior:** La première version de la validation de catalogue refusait une clé inconnue à zéro dans les champs historiques, alors que le mode ne propose aucun rôle et ignorait cette valeur.
- **Expected behavior:** Conserver l'absence de résolution de besoins dans ces modes et refuser les propositions effectives de rôles.
- **Fix:** Limiter la validation au mode sélection et vérifier la compatibilité des champs ignorés.

### BUG-213 — Une mise à jour ordinaire du groupe pouvait écraser son instantané de rôles

- **Status:** Corrigé et vérifié localement (revue 23.3a). **Severity:** Medium. **Affected area:** V2, persistance du catalogue.
- **Observed behavior:** La première version de la colonne autorisait Hibernate à l'inclure dans une écriture du groupe. Une entité chargée avant une modification de l'instantané pouvait le réécrire en sauvegardant uniquement le nom.
- **Expected behavior:** Les mutations ordinaires du groupe ne touchent pas aux définitions préparées.
- **Fix:** Exclure la colonne des `UPDATE` ORM jusqu'à l'introduction d'un chemin dédié, avec test sur deux transactions indépendantes.

### BUG-210 — Champ de billetterie proposé pour les activités hors spectacle

- **Status:** Corrigé localement et validé sur téléphone par Patrice le 19 décembre 2026. **Severity:** Medium. **Affected area:** V2, éditeur, fiche, partage et agenda public.
- **Observed behavior:** La billetterie restait proposée pour une annonce, un stage ou un entraînement. Le serveur acceptait et pouvait exposer des liens non applicables à ces activités.
- **Expected behavior:** Le champ et le lien sont réservés aux spectacles, indépendamment du mode de participation. Un champ masqué ne bloque pas la création et sa valeur n’est pas envoyée.
- **Fix:** Choix de la nature en tête du formulaire et contrôle conditionnel de la billetterie, validation serveur pour toute écriture non vide et masquage des liens historiques hors spectacle sans suppression de données.
- **Validation :** 47 tests API et 109 tests Angular réussis ; recette vidéo locale (quatre natures et retour à Spectacle), puis validation humaine sur téléphone via Tailscale. Correctif intégré dans `v2` au commit `9fb9a280`.

### BUG-209 — Erreur transactionnelle dans le journal lors de la lecture des dispos d’un brouillon

- **Status:** Corrigé localement (recette 23.12). **Severity:** Low. **Affected area:** V2, bootstrap de la fiche en brouillon.
- **Observed behavior:** Un membre ordinaire reçoit HTTP 403 à la lecture de `/page?tab=dispos` d’un brouillon. Une `UnexpectedRollbackException` est néanmoins enregistrée côté serveur. Reproduit en H2 aussi bien pour AVAILABILITY/TRAINING que pour SELECTION/SHOW.
- **Expected behavior:** Le lien direct permet de consulter le bandeau de brouillon, sans données de disponibilités. L’accès direct au résumé reste refusé (403) et les listes membre restent filtrées.
- **Fix:** Vérifier le droit de lecture des dispos avant d’appeler le service transactionnel. Le bootstrap agrégé retourne 200 sans résumé ni indication de relance, permettant le bandeau de brouillon prévu. La lecture directe du résumé reste à 403. Tests de non-régression par identifiant et slug pour les deux modes, et vérification du bandeau côté Angular.

### BUG-208 — Libellé de création orienté spectacle pour les activités associatives

- **Status:** Corrigé localement (recette 23.12). **Severity:** Low. **Affected area:** V2, menu de saison et retour de création.
- **Observed behavior:** Le menu indique « Nouveau spectacle » et le retour de création peut afficher « Spectacle créé » pour un entraînement ouvert, alors que le formulaire et le détail identifient l’activité.
- **Expected behavior:** Le menu et la confirmation de création emploient un libellé générique adapté aux activités associatives.
- **Fix:** « Nouvel événement », « Événement créé » et message de refus générique. Test du menu et du retour de création.

### BUG-203 — Estimation de présence dupliquée ou périmée après réponse

- **Status:** Corrigé localement (revue 23.12). **Severity:** High. **Affected area:** V2, cartes d’agenda et accueil.
- **Observed behavior:** Avec un lieu ou une description, la carte répétait les trois compteurs. Après une réponse depuis un dialogue ouvert sur une carte périmée, le client pouvait modifier le mauvais compteur.
- **Expected behavior:** Afficher une seule estimation et utiliser les compteurs du serveur après l’écriture.
- **Fix:** Les réponses d’écriture fournissent les trois agrégats autoritaires, repris par les cartes sans correction arithmétique locale. Tests du rendu et du remplacement d’un état périmé.

### BUG-204 — Réponse personnelle hors roster pour une activité ouverte

- **Status:** Corrigé localement (revue 23.12). **Severity:** High. **Affected area:** V2, droits de disponibilité simple.
- **Observed behavior:** Un membre exclu de l’événement pouvait écrire une réponse personnelle alors que son identité était absente du décompte et que la saisie proxy était refusée.
- **Expected behavior:** La réponse est enregistrée seulement pour une personne éligible.
- **Fix:** Vérification du roster éligible avant l’écriture personnelle, circonscrite au mode AVAILABILITY explicite. Le test couvre aussi le refus proxy.

### BUG-205 — Format inapplicable et affichage des anciens sondages

- **Status:** Corrigé localement (revue 23.12). **Severity:** Medium. **Affected area:** V2, éditeur et agenda de saison.
- **Observed behavior:** Un appel de création AVAILABILITY pouvait imposer un format interdit ensuite en modification. La carte d’un sondage historique perdait son icône de format et son badge.
- **Expected behavior:** Le mode simple explicite utilise la valeur technique neutre et les cartes des sondages historiques gardent leur présentation.
- **Fix:** Validation à la création et condition d’affichage limitée aux activités hors spectacle. Le marqueur de brouillon de l’agenda personnel reste disponible pour ces activités.

### BUG-206 — Estimation de présence inaccessible au lecteur d’écran

- **Status:** Corrigé localement (revue 23.12). **Severity:** Medium. **Affected area:** V2, cartes et historique.
- **Observed behavior:** Le nom accessible explicite masquait le texte des compteurs incorporés à la carte.
- **Expected behavior:** Les trois totaux sont annoncés avec les informations de la carte.
- **Fix:** Libellés accessibles complétés et test du nom de la carte.

### BUG-207 — Chargement répété du roster dans les listes d’activités

- **Status:** Corrigé localement (revue 23.12). **Severity:** Medium. **Affected area:** V2, API agenda et liste de saison.
- **Observed behavior:** Le calcul individuel pour chaque événement relisait le roster de saison et chargeait aussi les avatars et informations de présentation inutiles aux totaux.
- **Expected behavior:** Charger les ensembles de données nécessaires en lots et réutiliser le roster par saison.
- **Fix:** Lecture des exclusions, invités et réponses par lot. Les projections de décompte évitent les informations de présentation.

### BUG-200 — Sollicitation de disponibilité possible sur une annonce informative

- **Status:** Corrigé localement (revue 23.11). **Severity:** High. **Affected area:** V2, publication et partage.
- **Observed behavior:** L’intention historique de notification manuelle `event` pouvait solliciter des disponibilités malgré le mode INFORMATION. La notification de création de brouillon invitait également à ouvrir les dispos.
- **Expected behavior:** Aucun envoi de demande de disponibilité ni rappel pour une annonce. Le partage informatif reste disponible.
- **Fix:** Refus serveur de l’intention historique et suppression du déclencheur de brouillon spécifique aux spectacles, couverture intégrée avec vérification de non-dispatch.

### BUG-201 — Les annonces consomment la limite de calcul des tâches de disponibilité

- **Status:** Corrigé localement (revue 23.11). **Severity:** Medium. **Affected area:** V2, accueil membre.
- **Observed behavior:** Une série d’annonces avant un spectacle pouvait repousser ce spectacle au-delà de la page de 50 événements et masquer sa tâche de disponibilité.
- **Expected behavior:** L’accueil inclut les annonces dans ses prochains événements et calcule les réponses attendues sur les événements concernés.
- **Fix:** Page complémentaire filtrée en amont lorsque des annonces occupent la page initiale.

### BUG-202 — Date et état accessible incohérents pour une annonce plurijournalière

- **Status:** Corrigé localement (revue 23.11). **Severity:** Low. **Affected area:** V2, filtre événement, historique et audit.
- **Observed behavior:** Le sélecteur classait une annonce au second jour comme passée. L’historique annonçait une disponibilité non renseignée au lecteur d’écran et l’audit nommait une ouverture de disponibilités.
- **Expected behavior:** La fin civile détermine le classement, et les libellés accessibles et d’audit décrivent la publication informative.
- **Fix:** Fin civile du calendrier et libellés adaptés au mode, sans changer les identifiants historiques d’audit.


### BUG-197 — Chance de restauration non retrouvée après changement d’identité d’un participant invité

- **Status:** Ouvert, anomalie antérieure à 23.6a. **Severity:** Low. **Affected area:** V2, restauration d’un retrait dans une composition de spectacle.
- **Observed behavior:** Lorsqu’un participant anciennement invité est maintenant intégré à la saison, `resolveAssignee` peut retrouver une autre identité pour le même compte. La recherche d’une chance utilise encore l’identifiant historique du retrait au lieu de l’identifiant éligible résolu. La chance de restauration peut donc rester vide.
- **Expected behavior:** Une restauration légitime associe la chance à l’identité résolue si une chance a été calculée pour cette identité.
- **Notes/context:** Constat lors de la revue 23.6a. La provenance manuelle historique du spectacle est préservée par le correctif 23.6a ; le traitement de l’alias est indépendant.

### BUG-198 — Mode historique des sondages figé lors de la transition V108

- **Status:** Corrigé localement, test de migration réussi. **Severity:** High. **Affected area:** V2, compatibilité de l’éligibilité au tirage.
- **Observed behavior:** La migration initiale figeait un sondage historique vide en disponibilité simple. Un ancien écrivain pouvait ensuite ajouter des rôles sans rétablir son mode de sélection.
- **Expected behavior:** La résolution du mode des sondages historiques reflète toujours leur format et leurs places, y compris après une écriture ancienne. Les futurs modes explicites restent indépendants.
- **Notes/context:** Revue 23.6a avant publication V108.

### BUG-199 — Affichage résiduel des chances en mode sélection manuelle

- **Status:** Corrigé localement, tests ciblés réussis. **Severity:** Medium. **Affected area:** V2, onglets Équipe et Dispos.
- **Observed behavior:** Un aperçu ouvert pouvait rester visible après désactivation du tirage et les indications pouvaient proposer un tirage indisponible. Une réponse de disponibilité pouvait aussi supprimer ou dupliquer temporairement une affectation publiée.
- **Expected behavior:** Aucun aperçu ni consigne de tirage sur un événement sans tirage ; conserver une seule ligne par affectation publiée avec son statut.
- **Notes/context:** Revue 23.6a, corrigé avant publication.


### BUG-192 — Perte de précision d’un début historique lors de la modification de sa fin

- **Status:** Corrigé localement, vérifications ciblées réussies. **Affected area:** Formulaire de modification d’événement et calendrier interne.
- **Observed behavior:** La conversion d’un événement historique en calendrier interne reconstruit le début à la minute et choisit la première occurrence d’une heure répétée. Modifier uniquement la fin peut ainsi modifier l’instant historique, notamment ses secondes ou la seconde occurrence du changement d’heure.
- **Expected behavior:** Préserver exactement le début historique lorsque seul le calendrier de fin change.

### BUG-193 — Limites de dates et fuseaux de l’export calendrier

- **Status:** Corrigé localement pour les dates représentables ; limite explicitement signalée pour les bornes hors années 1–9999. **Affected area:** Export ICS, Google et Outlook.
- **Observed behavior:** Le calendrier interne accepte les années 1 à 9999, mais l’export suppose des décalages de Paris de une ou deux heures et calcule incorrectement le lendemain du 31 décembre 9999. Certaines dates acceptées ne peuvent donc pas être exportées correctement.
- **Expected behavior:** Exporter les dates acceptées en respectant les règles historiques du fuseau et les limites de représentation.

### BUG-194 — Heure inconnue et préremplissage dans les parcours existants

- **Status:** Corrigé localement, vérifications ciblées réussies. **Affected area:** Agenda personnel, accueil et confirmation de fiche publique.
- **Observed behavior:** Des projections existantes utilisent uniquement l’instant de début et ne transportent pas le statut de l’horaire. Le préremplissage public utilise le fuseau du navigateur, ce qui peut diverger du calendrier civil Europe/Paris.
- **Expected behavior:** Conserver la distinction entre heure inconnue et minuit dans les parcours concernés et respecter le calendrier civil lors du préremplissage.

### BUG-195 — Délégation de composition sans contrôle d’adhésion active

- **Status:** Corrigé localement, vérifications ciblées réussies. **Affected area:** Autorisation de gestion de composition et publication.
- **Observed behavior:** La requête `canManageCompositionForUser` accepte des délégations de saison ou d’événement sans vérifier l’adhésion active correspondante. Les mutations de format et de publication réutilisent ce contrôle.
- **Expected behavior:** Appliquer les droits de délégation seulement lorsque l’accès correspondant reste valide.

### BUG-191 — Export calendrier ignore le calendrier interne d’un événement

- **Status:** Corrigé localement, tests ciblés réussis. **Affected area:** Export Google, Outlook et ICS depuis le détail d’événement.
- **Observed behavior:** L’export utilise uniquement `startsAt` et ajoute quatre heures. Pour un événement avec horaire inconnu, il exporte le minuit technique comme horaire réel ; pour un événement de plusieurs jours, il ignore la date de fin interne.
- **Expected behavior:** L’export représente fidèlement les dates et les horaires connus, sans inventer une heure pour un événement dont elle est absente.
- **Notes/context:** Constat lors de la revue locale de la story 23.10. L’export utilise les dates internes et les heures connues. Une plage dont une heure manque est exportée sur journée entière avec les heures connues dans la description.

### BUG-196 — Le bouton d’administration de saison chevauche le sélecteur à 320 px

- **Status:** Ouvert. **Affected area:** En-tête de saison, volet agenda sur écran étroit.
- **Observed behavior:** Sur la pile locale hors ligne, sous Chromium avec un écran tactile simulé de 320 × 640, la cible tactile du sélecteur de contexte intercepte le clic au centre du bouton « Administration de la saison ». Sélectionner le bouton au clavier puis appuyer sur Entrée ouvre le menu.
- **Expected behavior:** Les deux commandes restent accessibles au toucher sans chevauchement.
### BUG-190 — Description du spectacle différente de celle diffusée

- **Status:** Clos localement après validation par Patrice de la description renvoyée par l’API ; déploiement à faire. La cause de la valeur initiale reste à établir. **Severity:** Élevée. **Affected area:** Édition des spectacles et agenda public.
- **Observed behavior:** Pour le spectacle de la salle Capranie, Patrice a constaté sur le site une description provenant du spectacle contre l'Abîme, absente du formulaire de modification du spectacle ; le champ rencontré lors de la publication paraissait vide et optionnel. Le flux public consulté le 17 décembre 2026 renvoie une description de la rencontre contre Solycate ; il ne permet pas de retrouver la valeur antérieure.
- **Expected behavior:** Une seule description du spectacle est éditable et diffusée par l'API ; la publication ne présente pas une deuxième description indépendante.
- **Notes/context:** Le code conserve actuellement `description` et `public_description` séparément ; le formulaire de modification lit la première, le flux public la seconde. La source exacte du texte précédent et le décalage entre le champ observé et le formulaire public requis par le code restent à vérifier.

### BUG-189 — Échecs des tests API sur la candidate 2.11.1

- **Status:** Correctifs locaux validés par la suite API complète : 1479 tests, aucun échec, 19 ignorés. **Severity:** Moyenne (gate de release). **Affected area:** Fixtures Avent, identité simulée et résumé des disponibilités.
- **Observed behavior:** La CI API a échoué sur quatre tests de fixtures Advent utilisant un schéma incomplet, deux tests d'identité sans adresse vérifiée simulée et un dépassement du budget SQL du résumé (11 requêtes au lieu de 10).
- **Expected behavior:** Préparer les migrations requises dans la fixture, représenter la vérification d'adresse et respecter le budget sans modifier les droits d'accès.

### BUG-188 — Les tests E2E ne suivent pas le parcours d'invitation

- **Status:** Scénarios ciblés corrigés et vérifiés ; suite complète à relancer. **Severity:** Moyenne (gate de release). **Affected area:** Tests E2E d'inscription et d'ajout de participants.
- **Observed behavior:** La suite précédant la release 2.11.1 échoue lorsque les tests attendent l'ancien parcours d'inscription ou la fermeture de toutes les fenêtres après ajout, alors qu'une proposition d'invitation s'ouvre.
- **Expected behavior:** Vérifier la reprise avec une adresse vérifiée simulée et fermer explicitement la proposition d'invitation avant de poursuivre les scénarios.

### BUG-186 — L’animation du tirage ne reçoit pas les avatars des candidats

- **Status:** Corrigé localement, tests automatisés réussis ; vérification visuelle avec portraits fictifs non établie. **Severity:** Faible. **Affected area:** Animation du tirage de composition.
- **Observed behavior:** La réponse des étapes du tirage ne contient pas d’URL d’avatar et `CompositionDrawAnimation` initialise les avatars de ces candidats à `null`. La vue de tirage en cours affiche les noms sans composant d’avatar, même lorsqu’un portrait existe.
- **Expected behavior:** L’animation affiche l’avatar du compte lié lorsque celui-ci est accessible.
- **Notes/context:** Constat indépendant du type d’avatar, établi sur le code local le 15 décembre 2026 ; pas de reproduction en production pendant ce contrôle.

### BUG-185 — Certains liens indirects de participant ne transmettent pas l’avatar

- **Status:** Corrigé localement et testé ; vérification UI des liens indirects non établie. **Severity:** À évaluer. **Affected area:** Sélection manuelle et détails de chances de composition.
- **Observed behavior:** `ParticipantAvatarResolver` recherche uniquement le compte directement lié à une participation. Il ignore les comptes accessibles via l’adhésion à la troupe ou la participation de saison, contrairement à `ParticipantRowPresentation.linkedUser`. Ces écrans peuvent alors recevoir un avatar nul malgré un compte et un avatar existants.
- **Expected behavior:** Résoudre le même compte lié que les autres écrans de participants avant de fournir son avatar.
- **Notes/context:** Vérification de production en lecture seule le 15 décembre 2026 : aucune participation de saison ou de spectacle correspondant à ces liens indirects ne portait un avatar au moment du contrôle. Ce défaut ne démontre donc pas la cause du faible nombre de lutins visibles dans la liste des membres.

### BUG-187 — Barre supérieure inaccessible sur un iPhone en portrait

- **Status:** Contournement local testé ; validation sur iPhone réel et déploiement restent à faire. **Severity:** À évaluer. **Affected area:** Navigation mobile iOS.
- **Observed behavior:** Le 15 décembre 2026, sur l'iPhone de Nicolas, la barre rouge supérieure de l'Avent est masquée en portrait. En remontant, elle apparaît brièvement puis le contenu revient juste en dessous ; elle est difficilement visible en paysage.
- **Expected behavior:** La barre supérieure reste accessible en portrait et en paysage.
- **Notes/context:** Une session iOS de 21 h 55 à 22 h 08, heure de Paris, comprend des visites sur l'accueil et l'Avent dans les deux orientations. Le replay identifié ne restitue pas le masquage observé sur le téléphone. La barre est dans le flux défilant et certaines transitions déplacent le focus vers le contenu ; leur rôle, les zones de sécurité et le comportement de WebKit restent à vérifier sur l'appareil réel. Cause non établie.
- **Local mitigation:** Barre de navigation maintenue en haut pendant le défilement, avec marges pour les zones de sécurité et espace de défilement pour les titres ciblés. Vérification sur Chromium et WebKit de bureau aux tailles 402 × 874, 874 × 402 et 320 × 568 ; ces tests ne reproduisent pas les zones de sécurité matérielles ni le défaut initial sur l'iPhone.
- **Simulateur:** Sur iPhone 18 Pro simulé (iOS 27.3), dans Safari avec la version locale corrigée, la barre et ses icônes restent visibles en portrait pendant une descente et une remontée, puis en paysage après défilement.
- **Comparaison PWA sur simulateur:** En production installée, sur l'écran d'attente, les commandes de la barre passent sous la zone de statut iOS et restent masquées après remontée ; dans Safari elles sont visibles. Sur la PWA locale corrigée, en plein écran sur le même simulateur, les commandes sont visibles sous la zone de statut. Après configuration des données locales, le calendrier et le classement ont été ouverts et la barre reste accessible après défilement du classement en portrait. L'écran d'attente local équivalent reste à vérifier ; l'iPhone physique de Nicolas n'a pas été testé.

### BUG-184 — Liaison par e-mail sans contrôle général de vérification

- **Status:** Correction locale testée sur le rattachement par e-mail et la connexion par mot de passe. Validation avec fournisseur réel à faire. **Severity:** À évaluer. **Affected area:** Connexion V2 et liaison des participants.
- **Observed behavior:** `AuthController` appelle `AuthUserLinkService` avant d'enregistrer l'indicateur de vérification de l'adresse en session. Le service peut retrouver un compte par e-mail et `ParticipantLinkService` rattache les participations en attente par adresse, sans recevoir cet indicateur. Un contrôle spécifique existe pour certains comptes de développement.
- **Expected behavior:** Vérifier que la liaison d'une identité et de participations respecte la preuve de possession attendue pour chaque méthode de connexion, sans rattachement indu.
- **Notes/context:** Un test HTTP local avec vérificateur d'identité simulé et `emailVerified=false` confirme qu'une identité est liée à un compte précréé pour la même adresse. Il ne prouve pas qu'un fournisseur réel émet un tel jeton ni une exploitation en production. La liaison de participants est établie par lecture du code, sans reproduction séparée ici.

### BUG-183 — Le test des données fictives Noël attendait sept lutins

- **Status:** Corrigé pendant la synchronisation de la story 25.37 avec V2. **Severity:** Faible. **Affected area:** Test API `AdventOfflineFixturesTest`.
- **Observed behavior:** Le test attendait sept entrées après initialisation, alors que le jeu de recette V2 en fournit huit.
- **Expected behavior:** Vérifier huit entrées après deux initialisations successives, conformément au quiz de Noël V2.

### BUG-182 — Signalement de disponibilité Externe clarifié

- **Status:** Clos, aucun défaut de disponibilité signalé après clarification le 14 décembre 2026. **Severity:** Sans objet. **Affected area:** Disponibilités HatCast, hors Avent.
- **Observed behavior:** Le retour de recette portait sur la règle souhaitée. Un Externe ne doit pas obtenir le droit de renseigner ses disponibilités du seul fait de son rattachement à la troupe. Le compte fictif de la recette 25.37 disposait déjà d’une invitation active à la saison.
- **Expected behavior:** Selon la story 3.25, une invitation à la saison autorise la saisie sur les spectacles publiés et ouverts de cette saison, dans la limite des exclusions. Une invitation au spectacle limite la saisie à ce spectacle.
- **Notes/context:** Ce retour confirme la règle existante. Il ne valide pas les indicateurs du hub.

### BUG-181 — Échec du test du bouton de compte du shell sur Mon compte

- **Status:** Corrigé localement. **Severity:** Faible (suite Angular). **Affected area:** `member-shell.spec.ts`.
- **Observed behavior:** Le test attendait l’absence du déclencheur mobile sur `/compte`.
- **Expected behavior:** Le menu avatar du shell reste visible sur mobile ; le contrat et le test sont alignés sur cette décision de Patrice du 15 décembre 2026.
- **Notes/context:** Reproduit sous Node 22 sur V2 pendant la vérification de la story 25.37, avec les 23 autres tests du shell réussis.

### BUG-178 — Le cadeau de l’Avent chevauche la déconnexion sur Mon compte

- **Status:** Corrigé localement. **Severity:** Faible. **Affected area:** En-tête mobile de Mon compte pendant l’Avent.
- **Observed behavior:** Le raccourci fixe du cadeau empiète sur le bouton de déconnexion.
- **Expected behavior:** Le cadeau et l’avatar du menu utilisateur restent distincts. La déconnexion mobile est accessible depuis ce menu.

### BUG-179 — Deux tests de redirection après session invalide échouent sur Mon compte

- **Status:** Reproduit sous Node 26 sur le commit de départ `aa82c730`. Les deux tests passent sous Node 22. **Severity:** Faible dans la suite locale. **Affected area:** Tests Angular de Mon compte.
- **Observed behavior:** Lors des deux tests de session invalide, `getPendingPostLoginRedirect()` renvoie `null`.
- **Expected behavior:** Les tests attendent respectivement `/compte` et `/compte/notifications`. Node 26 signalait que `localStorage` n’était pas disponible sans fichier de stockage.

### BUG-175 — Advent surprise gift omits the bonus elf portrait

- **Status:** Corrected locally; staging verification pending. **Severity:** Low. **Affected area:** Advent surprise gift.
- **Observed behavior:** When an assigned bonus elf has no questionnaire, the gift screen shows its name and points alongside a generic gift image.
- **Expected behavior:** Present the assigned elf's portrait with the gift and its points. Keep the questionnaire hidden until its content is complete.

### BUG-174 — Operators cannot fill pending Advent bonus quizzes in the editor

- **Status:** Corrected locally; staging verification pending. **Severity:** Medium. **Affected area:** Advent quiz editor.
- **Observed behavior:** The pending bonus assignments for December 19 and 23 exist in production. Their questionnaire fields are empty and the operator cannot open them in the editor.
- **Cause:** The editor list and lookup require an existing false choice. The interface offers its edit action inside an already loaded quiz.
- **Impact:** Operators need the catalogue synchronization workflow to complete an existing pending bonus before its editorial deadline.

### BUG-173 — Planned December bonus elves are absent from staging data

- **Status:** Four assignments and personal portrait mappings verified on staging and production. **Severity:** Medium. **Affected area:** Advent bonus elves, story 25.32.
- **Observed behavior:** The planned December 11, 15, 19, and 23 bonus elves have no assignments in the private catalogue or staging database. The daily quizzes exist for all four days.
- **Expected behavior:** After consent, account verification, and authorized staging synchronization, each planned elf is available according to its scheduled reveal. An assignment with a quiz in preparation grants the surprise gift and does not expose a playable bonus quiz.
- **Verification:** Private catalogue generation `1796584101473375` and staging both contain the four pending assignments. A separate read-only comparison confirmed their identities and portrait references. Healthy staging revision `hatcast-v2-staging-00176-vnk` assigns each portrait to exactly one verified active account and points to the verified gift illustration. Both mappings are saved in the staging deployment configuration. Live member checks are subject to the scheduled reveals.
- **Quiz finalization:** Catalogue generation `1796588010147688` completes the quizzes for December 11 and 15. A read-only staging check confirmed that their statements, stories, answers and portraits match the published entries. The quizzes for December 19 and 23 remain in preparation.
- **Production:** HatCast `v2.10.0` is healthy on revision `hatcast-v2-00036-fv2`. The two complete quizzes and two pending assignments match the approved catalogue in the production database. The serving configuration contains the four verified account and gift illustration associations.

### BUG-172 — Advent day 1 portrait actions are absent on staging

- **Status:** Corrected on staging. Patrice validated the owner path on Android. **Severity:** Medium. **Affected area:** Advent historical result, story 25.31.
- **Observed behavior:** On Android, a signed-in Patrice can reopen the December 1 gift result and see his portrait, but tapping the medallion opens nothing.
- **Expected behavior:** On the historical result, the associated account can open the medallion and use the portrait as its HatCast avatar or download it. Other members have no access to those personal actions for that portrait.
- **Cause:** On staging `v2.10.0-rc.1` (`298558ff`), the daily quiz had a portrait reference without an owner in the deployed mapping. The authenticated response used by the historical result returned `ownElf: false`.
- **Fix:** Added the single missing association to the staging configuration and its GitHub environment secret. Cloud Run revision `hatcast-v2-staging-00174-sb9` serves the same RC image with the updated mapping.
- **Verification:** In Chrome, the owner reopened the December 1 result, opened the medallion, reached the avatar confirmation, and downloaded the PNG. The deployed mapping assigns this reference to exactly one account. An API regression test with two synthetic members confirms that both see the portrait and only the owner receives `ownElf` and the gift illustration from the history and day endpoints. The live second-member path was unavailable.

### BUG-180 — Le détail du classement affiche un barème de Noël périmé

- **Status:** Corrigé localement durant l’intégration des stories 25.35 et 25.36. **Severity:** Faible. **Affected area:** Légende du classement Avent.
- **Observed behavior:** La légende annonçait cinq points par association alors que le barème est progressif et plafonné à 25 points.
- **Expected behavior:** La légende présente le plafond et rattache le gain au nombre de bonnes associations.

### BUG-171 — Mobile availability help hit target misses 48 px on first attempt

- **Status:** Corrected locally; light and dark passed three times each without retries. Staging CI verification pending. **Severity:** Medium (T1 evidence). **Affected area:** Mobile availability dialog help control in Chromium.
- **Observed behavior:** The light mobile test measured a width of 47.9359 px against the 48 px requirement on its first attempt.
- **Expected behavior:** The accessible help control measures at least 48 px on the first attempt.
- **Evidence:** GitHub Actions run `47656439958`, T1 job `146103855305`.

### BUG-169 — Advent PostHog privacy test expects the previous replay configuration

- **Status:** Corrected locally; Angular and real SDK privacy tests passed. Staging CI verification pending. **Severity:** High (required release gate). **Affected area:** Advent browser analytics privacy regression.
- **Observed behavior:** The test expects `blockClass: ph-no-capture`. The client config uses `ph-no-replay`, a separate legacy block selector and network masking after the deliberate Advent replay change.
- **Expected behavior:** The regression verifies the approved privacy configuration and confirms private Advent subtrees and network payloads remain hidden.
- **Browser smoke:** The SDK recorded a synthetic choice marker placed directly inside the Advent root without the `ph-no-replay` marker. The result establishes a failure of the synthetic privacy scenario. The application's protected subtrees still require direct verification.
- **Evidence:** GitHub Actions run `47656439958`, jobs `146103855274` and `146103855300`.

### BUG-170 — Advent PostgreSQL fixtures omit the bonus gift name column

- **Status:** Corrected locally; all five PostgreSQL suites passed on PostgreSQL 16. Staging CI verification pending. **Severity:** High (required release gate). **Affected area:** Isolated Advent PostgreSQL privacy and concurrency tests.
- **Observed behavior:** Two cases fail because their hand-built `advent_member_answers` table lacks `bonus_gift_name`, which the member queries now use. Migration V98 defines the column.
- **Expected behavior:** The isolated fixtures match the schema expected by the tested queries and exercise preview privacy and ranking under lock.
- **Evidence:** GitHub Actions run `47656439958`, job `146103855294`.

### BUG-164 — Android users report crashes during the Advent sleigh race

- **Status:** Mitigation verified locally on a 2 GiB Android emulator; production rollout and affected-device verification pending. **Severity:** High for affected players. **Affected area:** V2 Advent sleigh race on Android.
- **Observed behavior:** Two players reported that the app crashed during the race. PostHog shows Advent leaderboard views on Android in Chrome and Samsung Internet. The race has no dedicated analytics event, and Advent content is excluded from session replay. No JavaScript exception was recorded for the examined period.
- **Session evidence:** Chrome reached the leaderboard twice on 2.9.1, with a subsequent page load after the first visit. The Samsung Internet recording with two leaderboard views was on 2.8.4, before the race shipped. A later Samsung Internet session updated to 2.9.1 and returned to Advent, with no leaderboard view recorded.
- **Expected behavior:** Players can open and finish the race on supported mobile browsers.
- **Production evidence:** Between December 6 at 00:25 and 10:00 Europe/Paris, Cloud Run logged 28 ranking requests and 36 race portrait requests, all HTTP 200. The largest portrait response was 2,975,611 bytes.
- **Working hypothesis:** Decoding full-size PNG portraits while animating the sleighs may increase memory pressure on mobile. Verify on an affected Android device and compare the race with generic portraits and with resized thumbnails.
- **Local mitigation:** The race portrait endpoint now returns a transparent PNG capped at 192 pixels on its longest side. Production rollout and reproduction on an affected Android device are pending.
- **Local verification:** Mobile Chromium through the private Tailscale preview completed all 24 days with 29 synthetic players, 638 scored player-days and 23 thumbnails. All portrait requests succeeded and no page errors were recorded. Physical Android verification is pending.
- **Android emulator verification:** Chrome 124 on an Android 15 ARM64 emulator with 2 GiB configured RAM and 2,022,316 KiB reported by the guest reached December 24 five times in the same tab with the same fixture. All 23 portrait requests succeeded and no tab crashes or JavaScript errors were recorded.

### BUG-166 — A0 compares an OCI index digest to the served manifest digest

- **Status:** Corrected locally; the published index from the staging run resolves to the recorded runtime digest with the new resolver. Corrected Actions run pending. **Severity:** Medium (A0 evidence validity). **Affected area:** SHA-to-image and staging continuity evidence.
- **Observed behavior:** The SHA-tag push for `9564924c` recorded the OCI index digest, while Cloud Run reported the Linux amd64 child manifest digest. A0 marked the observation unverified because the two digests differ. A read of Artifact Registry confirmed that the index bytes hashed to the published digest and that the served manifest is listed in the index.
- **Expected behavior:** Evidence verifies the immutable registry relationship between the published index and the manifest resolved by Cloud Run before comparing staging observations.
- **Evidence:** GitHub Actions run `47628874905`, deployment artifact `15979059961`.

### BUG-167 — Advent full-stack preview opens to a blank page in CI

- **Status:** Both smokes now register the production worker at the shared scope and passed locally. The original cause remains unconfirmed and staging CI verification is pending. **Severity:** High (staging gate). **Affected area:** Advent full-stack preview smoke.
- **Observed behavior:** The first attempt for staging SHA `9564924c` established the preview session, but the page had no visible welcome button or calendar after 12 seconds. The failure skipped staging deployment and E1.
- **Expected behavior:** An authorized preview session consistently renders the welcome screen or calendar in the isolated smoke test.
- **Evidence:** GitHub Actions run `47628874905`, browser jobs `146016564044` and `146019435509`.

### BUG-168 — T1 mobile agenda test can handle a mocked route twice

- **Status:** The inbox fixture response is now prepared before navigation and outstanding routes are drained before leaving Home. Three local runs passed without retries. Staging CI verification is pending. **Severity:** Medium (T1 proof quality). **Affected area:** Mobile agenda participation Playwright test.
- **Observed behavior:** The light mobile explicit save, cancel and reopen scenario initially failed with `route.fulfill: Route is already handled!` and passed on retry. The workflow job concluded success.
- **Expected behavior:** Each intercepted request has one handler and the assertion passes on the first attempt.
- **Evidence:** GitHub Actions job `146016563902`, `recette-agenda-participation-cell.spec.ts:196`.

### BUG-163 — Advent portrait upload exceeds the avatar limit

- **Status:** Corrected locally; production deployment pending. **Severity:** Medium. **Affected area:** Advent portrait confirmation in HatCast 2.9.1.
- **Observed behavior:** Production returned HTTP 413 for a 2.81 MB avatar upload. The Advent picker sent the original portrait PNG as a multipart upload.
- **Expected behavior:** Use a resized image for the avatar while retaining the original image for download.

### BUG-165 — Simulated Advent votes can be omitted from the aggregate

- **Status:** Open. **Severity:** Low. **Affected area:** Isolated Advent date simulation.
- **Observed behavior:** Confirmation uses the simulated date to accept a vote, then persists the real clock as `answered_at`. A vote made outside the real Paris day for that quiz is therefore omitted from the historical aggregate when an operator advances the simulated date.
- **Expected behavior:** An isolated smoke test using only the simulated date can exercise on-time vote totals.
- **Notes:** Member-mode totals deliberately use actual stored timestamps. The isolation does not alter production date rules.

### BUG-160 — Advent result styles block the production build

- **Status:** Corrected locally; production build passed. **Severity:** High (release gate). **Affected area:** V2 Angular production build in staging CI.
- **Observed behavior:** On staging commit `147eb2f7`, the production PWA build reported 13.46 kB for `advent-result.scss`, above the 12.00 kB component-style budget. The browser regression step passed before the build failed.
- **Expected behavior:** The production PWA builds within the configured component-style budget.
- **Fix:** Load the personal portrait styles from a separate scoped stylesheet, immediately after the result stylesheet. The production build reports 10.88 kB for `advent-result.scss` with the original budget.
- **Evidence:** GitHub Actions run `47613884568`.

### BUG-158 — Advent avatar story phone preview shows unavailable elf

- **Status:** Reported on phone. **Severity:** Medium. **Affected area:** Local story 25.31 preview over Tailscale.
- **Observed behavior:** The phone displays « Le lutin est indisponible. Réessaie. » on the Advent screen at port 20038.
- **Expected behavior:** The local demo account can open the two prepared December 1 results and its elf options.
- **Notes:** A fresh Chromium mobile session through the same Tailscale origin reached both results and downloaded both images. The account, browser state and failing request from the original phone session remain unverified.

### BUG-161 — Troupe identity is squeezed by mobile top actions

- **Status:** Fixed locally; mobile recording approved. **Severity:** Medium. **Affected area:** V2 troupe hub on mobile.
- **Observed behavior:** On the La Malice hub, the troupe name and the link to other troupes occupy a narrow column beside the Advent gift, settings, and account controls.
- **Expected behavior:** The troupe identity has its own row below the top actions. Members with multiple troupes can return to the list via a back arrow.
- **Fix:** Separate the top actions from the identity and replace the text link with an accessible arrow to `/troupes`.
- **Verification:** Mobile browser at 390 px with the La Malice logo and description; the back arrow opens the troupe list.

### BUG-159 — Double Advent result is hard to read on mobile

- **Status:** Corrected in the story worktree, pending phone confirmation. **Severity:** Medium. **Affected area:** Story 25.31, double result in the local preview.
- **Observed behavior:** The phone screenshot showed white portrait labels over the snowy illustration. The personal image actions were absent while the bonus result was selected.
- **Expected behavior:** Both portraits have readable labels, and the personal image actions are available from either result.
- **Fix:** Place both portrait controls on an opaque surface above the illustration and keep the personal action near them when either result is active.

### BUG-156 — PostHog survey blocks the staging member smoke test

- **Status:** Corrected in staging survey targeting. **Severity:** High (release gate). **Affected area:** Staging E1 mobile member path.
- **Observed behavior:** In RC2 run 47497681121, test E1-MEM-034 located the candidate gauge but a PostHog survey intercepted pointer events on both attempts. The E1 run reported 33 passed, 1 failed, and 2 skipped.
- **Expected behavior:** The member can open the candidate gauge and inspect the breakdown without the survey intercepting the interaction.
- **Verification:** The survey now excludes staging Cloud Run hosts. E1 passed on the unchanged RC2 commit in run 47497681121, attempt 2.

### BUG-157 — La Malice member loses troupe access after deactivation

- **Status:** Access restored in production. Member phone retest pending. **Severity:** High for the affected member. **Affected area:** V2 troupe membership.
- **Observed behavior:** On December 5 a member reported that the La Malice hub displayed “Tu n’es pas membre de cette troupe.”
- **Cause:** The production audit records an admin membership update from active to inactive on December 4 at 19:27 Europe/Paris. The reason for the admin change is unknown.
- **Expected behavior:** An active La Malice member can open the troupe hub.
- **Correction:** Reactivated the existing membership through member administration. Production confirms the membership and both associated seasons are active for the member.

### Member management — Names and emails are clipped on mobile

- **Status:** Open. **Severity:** High. **Affected area:** V2 troupe member administration on mobile.
- **Observed behavior:** Inline edit, role, activation and removal controls squeeze names and email addresses down to a few characters. An administrator reported being unable to distinguish two entries named Victor.
- **Expected behavior:** Administrators can read the full name and email and tell whether an entry is linked to a HatCast account before changing or removing it.

### BUG-155 — Sleigh replay falls back to avatars in staging

- **Status:** Deployed to staging; signed-in visual retest pending. **Severity:** Medium. **Affected area:** Advent leaderboard replay on 2.9.0 staging.
- **Observed behavior:** The deployed service has no `HATCAST_ADVENT_RACE_PORTRAITS` mapping. The replay shows a mixture of the generic elf and profile avatar placeholders.
- **Expected behavior:** Use the player's verified elf portrait after its reveal. Use the generic elf when a personal portrait is unavailable.
- **Correction:** Configured the 23 eligible mappings privately and removed the profile-avatar fallback in staging revision `hatcast-v2-staging-00165-5xd`.

### BUG-154 — Staging cannot render small public agenda JPEGs

- **Status:** Corrected on staging; phone retest pending. **Severity:** High. **Affected area:** Show thumbnail previews and small public agenda images on Cloud Run staging.
- **Observed behavior:** The 2.9.0 RC logs show `UnsatisfiedLinkError: no javajpeg` in `PublicAgendaThumbnailService.small` when ImageIO initializes its JPEG decoder.
- **Mobile report (December 5):** All six built-in posters appear as broken images under “Affiches par format” in the show thumbnail picker. Each preview requests `size=small`, which uses the failing JPEG path.
- **Expected behavior:** The deployed API serves resized JPEG thumbnails successfully.
- **Verification:** Revision `hatcast-v2-staging-00166-5qk` served the same public agenda JPEG as a 1080 × 1080 original and a 256 × 256 thumbnail, both HTTP 200.
- **Local fix:** Install the full Alpine OpenJDK runtime in the Cloud Run image to provide the native JPEG codec. Staging verification remains pending.

### BUG-153 — Advent ranking returns HTTP 503 in staging

- **Status:** Staging configuration corrected; signed-in retest pending. **Severity:** High. **Affected area:** Advent leaderboard and sleigh race on `v2.9.0-rc.1` staging.
- **Observed behavior:** Cloud Run records repeated HTTP 503 responses from `/v1/advent/ranking` around 06:58 Europe/Paris on December 5. The calendar remains visible and the UI reports that the leaderboard could not be loaded.
- **Expected behavior:** A signed-in, eligible member can load the leaderboard and open the sleigh race.
- **Cause:** Only one of the two exclusion IDs configured in staging exists in its database. The missing ID is also absent from production, so resetting staging from production would leave the ranking unavailable. Both IDs configured in production exist in both databases.
- **Correction:** On December 5, aligned the staging GitHub variable and Cloud Run configuration with the two verified IDs, reset staging from production while preserving its prior state, and restarted the same release. Revision `hatcast-v2-staging-00163-942` serves 100% of traffic. Health is UP, Flyway is at V96, and both accounts exist in staging.

### BUG-152 — Stale event date selector blocks the staging gate

- **Status:** Corrected. **Severity:** High (release gate). **Affected area:** V2 Playwright staging checks.
- **Observed behavior:** During the 2.9.0 promotion, test 17.46 in `recette-agenda-participation-cell.spec.ts` failed because the event header no longer contains `.event-infos__month-year`. The current header renders the full date inside `time`.
- **Expected behavior:** The test verifies that the header shows the date including the year on the current layout, then checks the calendar control and remaining tabs.
- **Notes/context:** The header markup changed in `2ee19ca5`. The local staging gate stopped before updating `staging-v2`.
- **Fix:** Assert the year on the semantic `time` element. The targeted Playwright run passed both setup and scenario 17.46.

### BUG-150 — Advent PostgreSQL ranking tests omit the avatar timestamp

- **Status:** Corrected locally. **Severity:** Low. **Affected area:** Required Advent PostgreSQL regression tests.
- **Observed behavior:** The locking assertions in `AdventMemberPostgresTest` and `AdventRankingPostgresTest` fail when the ranking queries select `users.avatar_updated_at`.
- **Expected behavior:** Both tests verify that rankings observe committed answers after acquiring the lock.
- **Fix:** The two test schemas now include the nullable column defined by migration V12.

### BUG-149 — Advent bonus replay test collides with existing quiz fixtures

- **Status:** Corrected locally. **Severity:** Low. **Affected area:** Advent API integration tests.
- **Observed behavior:** `AdventMemberGameTest` intermittently fails with a duplicate key when the day 7 daily quiz has already been seeded.
- **Expected behavior:** The bonus replay test passes regardless of the initial quiz fixtures.
- **Fix:** The test replaces the day 7 daily and bonus fixtures before exercising replay.

### BUG-147 — Show editor tests target the former banner button

- **Status:** Corrected in the story 3.27 worktree. **Severity:** Low. **Affected area:** Angular event detail tests.
- **Observed behavior:** Two editor tests look for the former standalone edit button. A third test expects the show format in the compact header, although it moved to the expanded details.
- **Expected behavior:** The editor tests use the current « Actions du spectacle → Modifier » menu, and the format test expands the details.

### BUG-146 — Advent gift missing after a La Malice member is added

- **Status:** In progress. Reported in production on December 4, 2026. **Severity:** Medium. **Affected area:** Member onboarding and Advent access.
- **Observed behavior:** An administrator reported that a newly added member could not see the Advent gift. Production data shows an active `MEMBER` record for the invited address, with neither a Google nor an Identity Platform identity linked. A similarly named account uses a different address and belongs to the demo troupe only.
- **Expected behavior:** When signed in to the account linked to an active La Malice membership, a member can open the Advent quiz and see its entry point in member navigation.
- **Notes/context:** The Advent API checks La Malice membership against the signed-in user ID. The account used on the member's device has yet to be confirmed.

### BUG-145 — Advent PostHog participation and scores are stale in production

- **Status:** Still reproducible on configured production revision `hatcast-v2-00032-8pc`. Two successful reminder preference updates on December 4 at 08:19 Paris time produced no newer batch in PostHog at the follow-up check. No publisher warning was found. **Severity:** Medium. **Affected area:** Advent operator analytics.
- **Observed behavior:** On December 4, PostHog still held only the complete December 2 snapshot, while screen and reminder arrival events were already arriving.
- **Expected behavior:** When production publishing is enabled, the dashboard uses the latest complete snapshot sent after eligible changes or the daily refresh.
- **Cause:** The previous revision `hatcast-v2-00031-mwb` lacked the server token. The current revision carries it but still uses request-based CPU allocation, while the publisher sends asynchronously after commit. The cause of the failed post-deploy test remains unconfirmed.

### BUG-144 — Advent auto-open interrupts staging E1 journeys

- **Status:** E1 isolation implemented locally. **Severity:** High for release verification. **Affected area:** Staging E1 smoke during Advent.
- **Observed behavior:** Run 46980866292 failed 22 tests. All 32 failure snapshots showed the Advent screen instead of the member or organizer route under test.
- **Expected behavior:** E1 reaches the requested business routes while dedicated Advent tests exercise the real automatic opening.
- **Correction:** E1 browser fixtures use the existing unavailable response (HTTP 404) for the Advent entry request, independently of the real calendar date.

### BUG-143 — Home availability smoke releases the event fixture before navigation

- **Status:** Playwright assertion adjusted locally. **Severity:** Low. **Affected area:** Required staging E2E smoke.
- **Observed behavior:** In staging CI run 46976779907, removing the Home routes before the final click let unrelated event cards replace the fixture, causing a strict-mode failure.
- **Expected behavior:** Open the specific event used throughout the availability scenario and verify its route before releasing the Home fixtures.

### BUG-142 — Advent replay smoke expects outdated confirmation text

- **Status:** Test assertion updated. **Severity:** Low. **Affected area:** Local and CI Advent E2E smoke.
- **Observed behavior:** The staging promotion smoke fails while waiting for the old confirmation text.
- **Expected behavior:** The smoke verifies the confirmation text that explains the daily and bonus answers are cleared together.
- **Cause:** Commit `bae5575d` updated the dialog but left the E2E assertion on the previous text.

### BUG-141 — Legacy Advent answer integration tests fail after the calendar starts

- **Status:** Corrected locally. Previously reproduced on revision `1ff58f4e5216726b6cf77540eb1b4e6eec86edfd` on 2 December 2026. **Severity:** Low. **Affected area:** Legacy Advent test answers and result integration suites.
- **Observed behavior:** `AdventTestAnswersIntegrationTest` and `AdventResultIntegrationTest` fail with unexpected answer states and missing revealed results.
- **Expected behavior:** The legacy simulated-calendar tests pass independently of the real date.
- **Cause:** The tests supplied simulated receipt timestamps while the service read the processing clock from the host after acquiring the database lock. The later host time could close a day before its simulated answer was recorded.
- **Fix:** Both suites supply a controlled processing clock. The lock-across-midnight test advances that clock before releasing the lock.
- **Additional CI evidence:** Staging run 46974277665 previously failed in `AdventResultPostgresTest.kt:145`. The required PostgreSQL test already supplies a fixed processing clock for the same reason.

### BUG-140 — Advent preview replay blocked by bonus answer

- **Status:** Fixed locally; deployment and user verification pending. **Severity:** Medium. **Affected area:** Advent preview personal replay.
- **Observed behavior:** Replaying a daily quiz returns an error when the same member has answered its bonus quiz.
- **Expected behavior:** Reset the member's daily and bonus answers for that day together, so both can be replayed.
- **Cause:** The replay endpoint explicitly rejected the daily reset when a bonus answer existed.

### BUG-191 — Production instances terminate while Advent loads

- **Status:** Production mitigation applied; durable fix under validation. **Severity:** High. **Affected area:** Production Advent and requests sharing the same Cloud Run instances.
- **Observed behavior:** On 18 December 2026, the Advent quiz displays “Le lutin est indisponible”. Cloud Run revision `hatcast-v2-00039-mnd` repeatedly exceeded its 1024 MiB memory limit and was terminated; Advent door and ranking portrait requests returned 503 during instance termination.
- **Expected behavior:** Advent opens without the service exhausting its memory limit or interrupting requests.
- **Context:** Production logs confirm memory exhaustion; the precise cause of the memory consumption remains under investigation. Concurrent ranking portrait requests are observed when some instances terminate, but causality has not been established. Revision `hatcast-v2-00040-lrf` was raised to 2 GiB on 18 December with approval. The local fix preserves that limit in the deploy workflow, bounds concurrent race portrait processing, reuses the storage client and supports private precomputed thumbnails tied to each avatar generation. Thirty-seven thumbnails covering all 29 distinct production race references were published privately with creation-only preconditions and verified on 18 December. The code is not yet deployed; production validation remains necessary.

### BUG-139 — Advent preview returns 403 in staging

- **Status:** Staging configuration corrected on 23 November 2026; signed-in retest pending. **Affected area:** Advent access and direct day links.
- **Observed behavior:** Opening the 7 December preview displays « Le lutin est indisponible. Réessaie. » Cloud Run records HTTP 403 for Advent session and preview-capability requests before quiz loading.
- **Cause:** Staging revision `hatcast-v2-staging-00155-v9z` pointed `HATCAST_ADVENT_TROUPE_ID` to a troupe UUID absent from the staging database. The affected preview account has an active administrator membership in the staging La Malice troupe. The day 7 bonus was already synchronized and verified in staging.
- **Correction:** The same troupe setting worked on 8 November. After staging data was synchronized from production, the two databases had the same La Malice UUID. Updated the GitHub staging variable and Cloud Run revision `hatcast-v2-staging-00156-v4l` to the current staging UUID. The day 7 bonus is present.

### BUG-138 — Google profile photos missing in V2

- **Status:** Missing avatars confirmed in production; individual import history unverified. **Severity:** Low. **Affected area:** Google sign-in and member avatars.
- **Observed behavior:** On 23 November 2026, Patrice reported that Google profile photos were missing in V2 and recalled that V1 picked them up automatically.
- **Expected behavior under the current V2 contract:** When Google supplies a photo and the member has no avatar, offer to import it at the first Google sign-in. Account settings also offer an import action when the Google photo is available. Display the avatar after a successful import.
- **Production check (23 November 2026):** 17 of 32 non-deleted Google-linked accounts have no stored avatar, including 6 of 19 active members of La Malice. Patrice's La Malice account has a stored avatar. The query did not verify each member's Google photo, import history or image rendering.
- **Context:** [V1 auth](legacy/src/services/authState.js#L83) automatically synchronized the Firebase profile photo to associated player records. The [Firebase account SQL generator](scripts/v1/generate-users-sql-from-firebase-export.js#L71) copies the Google account link without the photo. [V2 story 2.6](_bmad-output/implementation-artifacts/2-6-avatar-et-option-image-de-profil-google.md) requires consent for import. In the current code, « Utiliser ma photo Google » is available to linked accounts, but the action from account settings [requires the photo URL in the active session](services/api/src/main/kotlin/com/hatcast/api/avatar/ProfileAvatarController.kt#L53), where it is [set on Google sign-in if the token supplies it](services/api/src/main/kotlin/com/hatcast/api/auth/AuthController.kt#L81). Without it, the import returns HTTP 400.

### BUG-137 — Availability remains open when a spectacle has no required roles

- **Status:** Fixed locally; development verification pending. **Severity:** Medium. **Affected area:** Availability collection for spectacles without required slots.
- **Observed behavior:** After all four player slots were deleted from Match à Nantes, its availability poll continued to show and accept general responses despite there being no roles to fill.
- **Expected behavior:** Close availability entry while no role is required, retain existing responses, and allow general availability for the simple survey format.
- **Context:** Reported on 22 November 2026; production audit records the four structural slot deletions on 20 November.

### BUG-136 — False warning after validating a composition

- **Status:** Fixed locally; development verification pending. **Severity:** Low. **Affected area:** Composition validation and recorded-chance refresh.
- **Observed behavior:** After successful validation, a warning says recorded chances are unavailable even though the follow-up composition request succeeds.
- **Expected behavior:** A successful refresh must not be reported as unavailable solely because equivalent validation timestamps have different precision.
- **Context:** On Match Caprani in development on 22 November 2026, validation and the follow-up read both returned HTTP 200. The validation audit contains nanosecond precision while PostgreSQL stores the same instant to microsecond precision; the client compares timestamp strings strictly. The composition has recorded individual chances and reconstructed capture entries.

### BUG-135 — Newly available candidate missing from expanded role

- **Status:** Fixed locally; development verification pending. **Severity:** Medium. **Affected area:** Availability poll with an expanded role and chance display.
- **Observed behavior:** When a person adds a role, the response is saved but their new candidate entry has no calculated chance yet; the expanded list renders only candidates with a percentage and omits that person.
- **Expected behavior:** Show the newly available person immediately and refresh the chance display after the vote is saved.
- **Context:** Reported for Patrice, coach on Match Pau, in development on 22 November 2026. Audit confirms the role was added and subsequently removed during the test.

### BUG-134 — Uncaptured available candidates cannot open their chances

- **Status:** Fixed locally; development verification pending. **Severity:** Medium. **Affected area:** Published availability chance details.
- **Observed behavior:** An available candidate absent from the role capture was disabled, preventing access to a current estimate. A role-wide warning obscured the capture heading.
- **Expected behavior:** Retain the dated role heading and allow eligible uncaptured candidates to open a clearly labelled current estimate. Mention late availability only when the role-specific audit supports it.
- **Context:** Reported for Patrice, MC at Apérock café, in development on 22 November 2026.

### BUG-133 — Replayed capture dates are hidden or shared across people

- **Status:** Fixed locally; development verification pending. **Severity:** Medium. **Affected area:** Published chance explanation.
- **Observed behavior:** Reconstructed selections showed no recording date, while other candidates could see the role-level date rather than the timestamp associated with their own reconstructed value. Repeated caveats obscured the result.
- **Expected behavior:** Show each recorded evidence timestamp when available and use concise capture wording without repeated caveats; do not invent dates when evidence is missing.
- **Context:** Reported for Apérock café in development on 22 November 2026. Replay evidence already contains individual decision timestamps.

### BUG-132 — Historical chances hidden by role-wide replay gate

- **Status:** Fixed locally; staging verification pending. **Severity:** Medium. **Affected area:** Published availability chances and historical replay.
- **Observed behavior:** The availability grid omitted recorded individual chances when a role photograph was missing. An ambiguous earlier draw also blocked later, independently reconstructible manual selections for the entire role.
- **Expected behavior:** Display recorded individual chances when no role capture exists, and reconstruct later manual selections independently when their own evidence is sufficient.
- **Context:** Caprani DJ and referee have recorded individual chances; Cambo volunteer has two later manual selections. Other candidates without supported values remain unavailable.

### BUG-131 — Draw photograph omits available volunteers

- **Status:** Fixed locally; development verification pending. **Severity:** Medium. **Affected area:** Role chance references after a draw and historical replay.
- **Observed behavior:** After a draw on Match Caprani, available people disappeared from the role chance photograph when they were assigned to another role or retained in an already filled slot.
- **Expected behavior:** Each successful draw captures a role reference for all available volunteers, including people not selected and people retained or assigned elsewhere. Actual draw-step chances remain separate and preserve eligibility exclusions.
- **Context:** Reproduced by Patrice in development on 21 November 2026. Replay and live draw use the same full role reference rule.

### BUG-130 — Flat availability list opens empty when chances are enabled

- **Status:** Fixed locally; development verification pending. **Severity:** Medium. **Affected area:** Availability poll for events without configured role slots.
- **Observed behavior:** On Match à Nantes, the available count is 11 but expanding the available row shows an empty panel.
- **Expected behavior:** Expanding the row lists available people, including when chance explainability is enabled.
- **Context:** Reproduced in development on 21 November 2026. Flat availability has no role-specific chance pool and must show the neutral participant list.
- **Nantes investigation (22 November 2026):** The neutral list is now visible but its participants have no role-specific chance to open. The event has no configured slots in development or production: four assigned player slots were deleted individually on 20 November after a draw, as recorded by `SLOT_DELETED` audit events. Consequently the team tab has no role slots to display. The audit retains the deleted assignments; no restoration was performed during this investigation.

### BUG-129 — Selected member sheet hides reconstructed chance

- **Status:** Fixed locally; deployment verification pending. **Severity:** Medium. **Affected area:** Published composition chance explanation.
- **Observed behavior:** The candidate list displays a reconstructed percentage, but opening a selected participant with no individual recorded chance says the chance is unavailable.
- **Expected behavior:** When an individual recorded chance is absent, display the supported reconstruction as an estimate; a recorded individual chance retains priority.
- **Context:** Reported on development on 21 November 2026 for Manolo, Apérock café.

### BUG-128 — Historical selection origin replay loses trace across slot changes

- **Status:** Fixed locally; development replay verification pending. **Severity:** Medium. **Affected area:** Story 19.26 historical selection origin reconstruction.
- **Observed behavior:** The origin replay marks six current-season selections unknown despite relevant audit history: it does not shift later slot indices after a structural deletion, and it discards a known draw origin when a subsequent draw leaves the same participant in place.
- **Expected behavior:** Replay structural deletion with the same slot compaction as the application and preserve a known draw origin when an unchanged slot either remains assigned or is selected again by a draw. A previously manual origin may remain ambiguous after an unchanged draw.
- **Context:** Read-only diagnostic on the development copy of production on 21 November 2026: four Cambo player slots after deletion of slot 0, and one player each for CCAS and Apérock. No database changes were made by this diagnostic.

### BUG-127 — Advent catalogue database test misses bonus schema

- **Status:** Fixed locally; CI verification pending. **Severity:** Medium. **Affected area:** Advent catalogue database integration test.
- **Observed behavior:** PostgreSQL and H2 catalogue integration tests fail because their disposable databases apply migrations only through V85, while deletion and synchronization also access bonus tables introduced by V87.
- **Expected behavior:** The fixture includes the required bonus schema and verifies that deleting one test day preserves other days.
- **Context:** Reproduced by CI on 21 November 2026, including the pre-existing code at the parent revision. The local PostgreSQL and H2 tests now apply V87 and verify bonus records for adjacent days.

### BUG-126 — Agenda and draw history show different roles for Cambo

- **Status:** Fixed locally in story 12.8; mobile review accepted, deployment pending. **Severity:** Medium. **Affected area:** Staging member agenda and draw chance explanations.
- **Observed behavior:** On 21 November 2026, Patrice's agenda screenshot showed only Bénévole for Match Cambo on 12 December, while the staging database contained confirmed volunteer and assistant referee assignments for the same participant in its validated composition. The assistant referee assignment contributes to the Caprani role history.
- **Expected behavior:** The member can understand their assigned roles and the history used in their chance explanation consistently.
- **Context:** The shared participant summary selects one role using an order that places volunteer before assistant referee. Multi-role assignments are allowed. The match is in the future.

### BUG-124 — Ouvertures de liens de notification surcomptées

- **Status:** Correctif intégré localement depuis la [PR #21](https://github.com/plamarque/hatcast/pull/21) ; vérification après déploiement en attente. **Severity:** Medium. **Affected area:** V2, métrique PostHog `notification_link_opened` sur la fiche événement.
- **Observed behavior:** Les changements d’onglet et certains rechargements silencieux peuvent déclencher cette métrique sans ouverture d’un lien de notification. Les rapports qui l’utilisent peuvent donc surestimer les ouvertures.
- **Expected behavior:** Ne pas comptabiliser les changements d’onglet et les rechargements silencieux comme des ouvertures de lien.
- **Limite connue:** Les URL de notification ne portent pas de marqueur de provenance ; une arrivée par favori ou lien partagé peut aussi être comptabilisée.

### BUG-123 — Staging release checks fail after data refresh

- **December 5 follow-up:** After refreshing staging from production, E1 run 47491213012 stopped before Playwright because the dedicated reminder organizer membership was missing. Cloud Run deployment and the pre-deployment Playwright and Advent checks passed.

- **Status:** Correction locale en cours de vérification ; validation staging à effectuer. **Severity:** High. **Affected area:** Staging E1 release gate and health reporting.
- **Observed behavior:** Run 43962761217 attempt 2 failed the reminder organizer participant boundary and four hub assertions. The latter expected the 2025–2026 season while the hub displayed 2026–2027. Staging health returns 503 when a disabled email service's configured SMTP server rejects authentication.
- **Expected behavior:** Release tests select their intended season and create a stable isolated reminder fixture; health reflects dependencies used by the configured service.
- **Context:** Organizer authentication and permissions succeeded. The existing fixture does not create an absent removed participant, allowing normal membership synchronization to add one. One chance-detail test passed on retry; its cause is not established.

### BUG-125 — Advent bonus review exposed journey and catalogue inconsistencies

- **Status:** Fixed locally in story 25.28; human acceptance completed, deployment pending. **Severity:** High. **Affected area:** Advent bonus results, replay and private catalogue synchronization.
- **Observed behavior:** During review of the initial local implementation, a late bonus offer promised points; a result acknowledgment could race the next reveal; reconciling an uncertain daily answer could omit the bonus offer; replaying the daily answer could leave an inaccessible bonus answer; and ordinary catalogue synchronization did not check character identities already assigned to bonuses.
- **Expected behavior:** Late play explains that it earns no points; results advance in order; the bonus remains recoverable; replay preserves a coherent daily-before-bonus state; and character identity conflicts are rejected in both synchronization directions.
- **Context:** These findings concern unreleased work, not an observed production incident. The local corrections have targeted UI, game, security and catalogue tests; Patrice accepted the recorded journey on 19 November 2026.

### BUG-122 — Playwright CI cannot install Chromium on Ubuntu 26.04

- **Status:** Runner pinned locally; CI verification pending. **Severity:** High. **Affected area:** V2 release and browser CI gates.
- **Observed behavior:** CI browser installation failed before tests on Ubuntu 26.04; release run 43961109861 failed at both Chromium installation steps.
- **Expected behavior:** Browser checks install Chromium and execute on a compatible runner.
- **Context:** An earlier run reported Playwright 1.60 does not support Ubuntu 26.04. Four Chromium jobs are pinned to Ubuntu 24.04 pending validation.

### BUG-120 — Historical chance breakdown can mix current and recorded pools

- **Status:** Fix in progress locally in story 19.24. **Severity:** Medium. **Affected area:** V2 historical draw chance explanations.
- **Observed:** Code inspection shows that a recorded target chance can be compared with reference and peer values calculated from the current pool, so the displayed base and ranking may describe different pools.
- **Expected:** Historical explanations clearly distinguish recorded values from current estimates and do not imply an unrecoverable historical ranking.
- **Context:** Found during story 19.23 review; production impact and UI paths have not been independently reproduced. Recorded snapshots do not contain all historical peer probabilities.

### BUG-119 — Role request explanation can misattribute a pool effect

- **Status:** Open. **Severity:** Medium. **Affected area:** V2 draw chance breakdown with role request factor.
- **Observed:** The role-request label describes the target's requests even when a nonzero change comes from other candidates. For example, a target with zero requests can lose chance when another candidate receives a request bonus and still see a label saying the target requested the role zero times.
- **Expected:** Attribute a pool effect to the other candidates and a personal factor to the target only when applicable.
- **Context:** Identified by code analysis during story 19.23 review; not independently reproduced in production.

### BUG-121 — Agenda session expiry triggers duplicate login feedback
- **ID**: BUG-121
- **Status**: Open (2026-11-14)
- **Severity**: Low
- **Affected area**: V2 member agenda bootstrap
- **Observed behavior**: When both the parallel session check and agenda request return 401, `UserAgenda.loadAgenda()` and `ngOnInit()` each call `redirectToLogin()`. A targeted test confirmed two snackbar calls and two navigations to login for one bootstrap.
- **Expected behavior**: A single session expiry should lead to one login redirection and one notification.
- **Evidence**: `apps/web/src/app/pages/user-agenda/user-agenda.ts` (`ngOnInit`, `loadAgenda`, `redirectToLogin`); `user-agenda.spec.ts` invalid-session scenario under Node 20. The API endpoint requires authentication and returns 401 to anonymous requests.

### BUG-118 — Displayed draw probability can differ from the actual draw probability

- **Status:** Open. **Severity:** Medium. **Affected area:** V2 weighted draw chance display.
- **Observed:** The multiple-place probability calculator uses an expected-removal approximation although the draw picks weighted candidates sequentially without replacement. For the 16-player Caprani pool observed on 2026-11-13, with ten weights of 1, three weights of 0.5 and three excluded candidates, the calculator yields 41.87% (displayed 42%) while enumeration of all possible draw sequences yields 42.82% (rounded 43%) for a weight-1 candidate.
- **Expected:** The displayed probability is explained consistently with its documented approximation; any move to exact rounded probabilities requires a product decision.
- **Context:** The current normative specification explicitly uses an expected-removal approximation and documents a ±1 percentage point golden-test tolerance for unequal weights and multiple places. Production pool and Cambo assignments were read only. The screenshot displays 42%; exact reconstruction depends on the selected formula and historical inputs at capture time. This concerns the chance display; it does not establish a defect in the weighted selection itself. Exact precision is deferred by the 2026-11-14 change proposal.

### BUG-117 — Draw explanation can misattribute the previous show

- **Status:** Open. **Severity:** Medium. **Affected area:** V2 draw chance breakdown.
- **Observed:** A screenshot reported on 2026-11-13 shows Rachid receiving +5 points beside « Déjà Comédien au spectacle “Match Cambo” », although Nicolas reports that Rachid was not selected for that show.
- **Expected:** The explanation distinguishes a candidate who played the previous show from one whose chance increases because other candidates are penalized.
- **Context:** Read-only production check on 2026-11-13: the validated 12 December 2026 Match Cambo composition has four assigned players and Rachid is not assigned. The breakdown calculates each factor's change across the whole pool, but the immediate replay factor's label always says the target played the previous show, even when its own replay predicate is false. The exact 42% calculation has not been independently reproduced.

### BUG-116 — Notification confirmation can overlap release notes

- **Status:** Open; diagnosis and remediation pending. **Severity:** Medium. **Affected area:** V2 notification deep links and release notes.
- **Observed:** The PostHog report describes a participation dialog opening over release notes after an update reload and a `showConfirm` query parameter remaining in the URL.
- **Expected:** Dialogs do not overlap, and an already handled link does not repeat the action after reloading.
- **Context:** [PostHog report](https://eu.posthog.com/project/193437/inbox/01a17924-c6b4-7e9c-bfc2-157d4a7e5302) and [PR #20](https://github.com/plamarque/hatcast/pull/20). The PR proposal may consume the link before the dialog actually opens; investigate separately from BUG-115.

### BUG-115 — PWA update banner can return after applying

- **Status:** Fixed locally and validated on a phone; deployment pending. **Severity:** Medium. **Affected area:** V2 PWA update flow.
- **Observed:** In a production session on 2026-11-10, two update requests each reloaded release `2.7.0:20d972b0` and were followed by another fallback update banner. A `version_ready` event appeared later in the same session. The user also reported recurring update banners.
- **Expected:** An update request loads the available release, or clearly reports that it is still preparing, could not be applied, or could not be verified.
- **Context:** [PostHog report](https://eu.posthog.com/project/193437/inbox/01a17924-c6b4-7e9c-bfc2-157d4a7e5302) and [PR #20](https://github.com/plamarque/hatcast/pull/20), closed without merging. The cause and frequency are not established; a fallback worker signal does not itself prove that an application version is ready. On 2026-11-11, the user installed the isolated local PWA, applied a subsequent local build, observed release notes, and confirmed the banner did not return.

### BUG-114 — Release checks require retries on several journeys

- **Status:** Open. **Severity:** Medium. **Affected area:** V2 staging CI and E1 preproduction checks.
- **Observed:** On RC `v2.8.1-rc.1`, the staging CI smoke reported three flaky tests (composition publication, member re-addition via typeahead, and mobile availability save/reopen). E1 reported one flaky organizer statistics test. Each passed on retry; both jobs concluded successfully.
- **Expected:** These release checks pass reliably on their first attempt.
- **Context:** GitHub Actions run 42507226496, commit `f66d8e0d5b8ce0cf5a493f5b99004bc599010226`. Root causes are not established; the composition case may relate to BUG-038.

### BUG-113 — Private editor isolation test blocks the staging gate

- **Status:** Fixed locally; full release gate pending. **Severity:** Medium. **Affected area:** V2 release E2E test.
- **Observed:** On `63eb2f45`, the private editor home-style isolation test fails waiting for a visible gift image before entering the editor. The staging promotion stops; the full run reported 140 passed, 7 skipped and 1 failed.
- **Expected:** The test reaches the editor and verifies home styles before and after the visit using consistent fixture conditions.
- **Context:** The test returns HTTP 404 for the entry endpoint while the shared home setup waits for the entry image. This apparent fixture contradiction has not yet been corrected or independently retested.

### BUG-112 — Mobile navigation content too close to the top

- **Status:** Fixed locally; validated by the user on a Pixel 9a and Safari on a simulated iPhone.
- **Severity:** Low. **Affected area:** Member mobile navigation.
- **Observed:** Icons and labels sit too close to the top of the bar on a Pixel 9a and an iPhone 17, as shown in user-provided screenshots.
- **Expected:** Balance spacing above and below the navigation content while respecting device safe areas.
- **Notes/context:** A 10 px upward offset was introduced for a Pixel 9a where Chrome did not expose a bottom safe-area inset.

### BUG-111 — Production release blocked by missing Advent configuration

- **Status:** Resolved by production configuration and successful deployment. **Severity:** High. **Affected area:** V2 production deployment.
- **Observed:** The v2.8.0 deployment stopped before invoking Cloud Run because the production GitHub environment lacks `HATCAST_ADVENT_TROUPE_ID` and `HATCAST_ADVENT_EXCLUDED_USER_IDS`.
- **Expected:** The production environment supplies a validated troupe UUID and two distinct excluded user UUIDs for its own database.
- **Context:** GitHub Actions run 42499864632 initially failed on 2026-11-08. The validated production identifiers were configured and the same run succeeded on retry.

### BUG-110 — Advent isolation screenshot intermittently differs

- **Status:** Test corrected locally; targeted Playwright suite passed (7 tests). **Severity:** Low. **Affected area:** Release E2E visual isolation test.
- **Recurrence:** On `54341314`, the local staging gate reported 142 passed, 7 skipped and 1 failed. The 430 px before/after screenshots differed within a 37 × 34 px region at the gift. Staging promotion stopped.
- **Observed:** The 430 px before/after screenshot comparison failed during production promotion; differences were confined to the Advent gift image.
- **Expected:** Compare the same fully rendered home page before and after the Advent journey.
- **Context:** The first capture showed a blurred gift. Image decoding and rendering timing are the suspected cause; the test now waits for both before each capture. Root cause is not conclusively proven.

### BUG-109 — Christmas personal score missing

- **Status:** Fixed locally; staging validation pending.
- **Severity:** Medium. **Affected area:** Advent Christmas recap.
- **Observed:** The recap omitted the player's personal score and rank, including when no podium was available.
- **Expected:** Show the personal score, including zero, and the server-provided rank when available; do not invent a rank for excluded members.
- **Context:** Reported while inspecting the local Christmas preview on 2026-11-07.

This index is the active reading surface. Full evidence remains in the
historical registry below.

### Open defects and limitations

BUG-105 (local availability controls fail to render after development-session changes; restart mitigates).

BUG-096 (an Advent contribution was published with incomplete anecdotes).

BUG-071 (Advent catalogue PostgreSQL integration test loses its connection in CI).

BUG-072 (V2 Playwright smoke suite fails on commit b560afa4).

BUG-069 (late Advent answer confirmation incorrectly asks the player to return tomorrow).

BUG-067 (failed ranking load leaves a past result).

BUG-062 (intermittent Advent loading failure; bounded read retry implemented locally, root cause unknown).

BUG-054 (PWA banner overflows at 200% text size on a narrow screen).

BUG-049 (production scheduled reminder encountered a database connection timeout).

LIMIT-011 (repeated release validation and deployment cycles), and LIMIT-012
(release evidence is not fully bound to the promoted candidate).

BUG-041 (manual PWA application-version check), and BUG-042 (analytics bootstrap import failure).

BUG-039 (PR #15: denied sessionStorage access escapes chunk recovery handler).

BUG-038 (intermittent composition smoke assertions observed on v2.6.3-rc.2).

BUG-BMAD-001 (accented versus ASCII story keys in sprint controller).

BUG-BMAD-002 (sprint tracker timestamp rejected by BMAD validator).

BUG-023 (stale Home badge), LIMIT-009 (Dispos
view), BUG-018 (staging traffic), LIMIT-008 (Loop policy), LIMIT-007 (web unit
stability), LIMIT-004 (seed roster), LIMIT-001
(legacy E2E), LIMIT-003 (development PWA install), and LIMIT-002 (shared API
integration database).

### Pending verification or operational follow-up

BUG-107 is corrected locally and its desktop screenshot validated; mobile human verification remains pending.

BUG-106 is corrected and verified against local PostgreSQL; staging CI must verify the fix.
BUG-108 is corrected and verified locally in story 17.46; integration is local.

BUG-095 is corrected locally; the development deployment must be verified.

BUG-094 is corrected locally and validated by Patrice on a phone; deployment remains separate.

BUG-093 is corrected locally and validated by Patrice on a phone; deployment remains separate.

BUG-081 is closed as an accepted shared-browser-subscription behavior; the Advent opt-out isolation is covered by targeted tests.

BUG-082 is corrected locally in the unintegrated story 25.7 worktree; integration remains pending.

BUG-083 is deferred at Patrice's request; the intended quiz use is one phone per member.

BUG-084 is deferred at Patrice's request; real-device push verification is planned separately.

BUG-086 is corrected and verified locally in story 25.7; integration remains pending.

BUG-085 is corrected and verified locally in story 25.7; integration remains pending.

BUG-073 is corrected locally and verified with the live Cloud Run configuration; integration remains pending.

BUG-056 is corrected locally in story 25.2; integration and real-browser isolation verification remain pending.

BUG-POSTHOG-002 is closed locally with its reviewed fix integrated into v2 and regression tests passing; corrected CI execution remains pending.

BUG-033 needs an authorised production data repair. BUG-027, BUG-026, BUG-025,
BUG-024, and BUG-021 have local fixes but still require their stated review,
human-smoke, integration, or validation gate.

BUG-037 and BUG-029 have fixture-only corrections verified by the complete API suite and independent review; integration remains pending.

### BUG-107 — Advent gift shortcut shifted outside desktop rail
- **Status**: Corrected locally; desktop screenshot validated; mobile human verification pending
- **Severity**: Low
- **Affected area**: V2 member desktop navigation
- **Observed behavior**: The Advent gift shortcut is partly outside the left edge of the navigation rail.
- **Expected behavior**: The shortcut is centered in the rail above the account control.
- **Notes**: The desktop button inherited mobile positioning offsets, and its image overflowed the padded button content. The desktop override resets the offsets and centers the image without changing the mobile shortcut.

### BUG-106 — Advent PostgreSQL ranking fixture lacks received_at

- **Status:** Corrected locally; staging CI verification pending
- **Severity:** High (staging release gate blocked)
- **Affected area:** Advent PostgreSQL ranking regression test.
- **Observed behavior:** On staging commit `8cf10c35`, CI run 42351194320 fails `AdventRankingPostgresTest` because its `advent_test_answers` fixture lacks `received_at`, which the ranking query selects.
- **Expected behavior:** The test fixture matches the columns used by the ranking query and the PostgreSQL regression suite passes.
- **Notes:** The production migration V70 defines `received_at`; this failure alone does not establish a production schema defect.
- **Fix:** Add `received_at` and a non-null receipt time to the ranking fixture. All four PostgreSQL gate suites passed locally (10 tests).

### BUG-105 — Availability controls stop rendering during local development
- **Status**: Open — local smoke session restored by restarting its owned offline stack; root cause not established.
- **Severity**: Medium (blocks the availability subject selector and unanswered-list disclosure during local human testing).
- **Affected area**: V2 offline development stack, event availability tab.
- **Observed behavior**: In a long-running development session after story changes, the participant selector showed only its arrow. The unanswered-list chevron changed its expanded state, but its list remained empty. Browser logs reported `mat-form-field must contain a MatFormFieldControl` and an Angular expression-changed error.
- **Expected behavior**: The subject selector renders its selected participant, and expanding the unanswered section renders its names.
- **Evidence/limits**: The isolated Playwright suite passed with fresh servers before the report. A controlled restart of the same worktree offline stack restored both controls on the same seed event; opening and closing the unanswered list and opening the subject selector were verified in the browser. Hot module replacement or shared development cache state is a hypothesis, not a confirmed cause; persistence across clean production builds has not been demonstrated.
### BUG-108 — Format editing permission differs between UI and API
- **Status**: Corrected locally in story 17.46; local integration.
- **Severity**: Medium (authorized-looking action can fail).
- **Affected area**: Event format editing for event-scoped organizers.
- **Observed behavior before correction**: The Équipe format action was exposed to composition managers, but `EventService.update` required troupe management for every update, so event organizers without troupe permission could not save it.
- **Expected behavior**: The action and server authorization agree with the intended permission policy.
- **Correction and verification**: The approved event-scoped exception permits composition managers to update only format and role needs. Integration tests pass for authorized organizers, unrelated events, unauthorized members, mixed payloads and troupe administrators; existing assignment-reconciliation tests also pass.

### BUG-103 — Advent journey can check a late result before confirmation completes
- **Status**: Corrected locally; subsequent real-clock journey passed the late-answer step.
- **Severity**: Medium (acceptance-test reliability).
- **Affected area**: Isolated Advent journey late-answer verification.
- **Observed behavior**: The second recorded journey stopped at the late answer on 5 December with a generic assertion failure; the screenshot showed the answer confirmation. The test requested the result immediately after the confirmation click, without waiting for the asynchronous reveal.
- **Expected behavior**: The test waits for the reveal before checking the persisted result and reports the failing status or field without private values.
- **Notes**: The recorded evidence does not identify the exact assertion; a timing race is plausible, not proven. Chromium tests cover delayed reveal and sanitized diagnostics. This does not establish whether BUG-069 occurred in this run.

### BUG-102 — Advent journey recording stalls after clock jumps
- **Status**: Corrected locally; subsequent real-clock journey produced a playable recording.
- **Severity**: Medium (acceptance evidence).
- **Affected area**: Isolated Advent journey video and shutdown.
- **Observed behavior**: The evidence report reached 26 December, but the recorded WebM remained on the 1 December waiting scene for almost its entire 417-second duration and the journey process remained alive after interruption.
- **Expected behavior**: A reviewable video covers the exercised days and finalization terminates promptly.
- **Notes**: A system-clock discontinuity affecting Playwright video timing is suspected, not established. A fixed-rate screenshot encoder was tested with synthetic discontinuities and 26 browser screens; a subsequent real-clock journey produced an 80.5-second playable recording. The day-26 entry ranking was asserted but not distinctly captured.

### BUG-104 — Isolated Advent preview server returns generic image MIME types
- **Status**: Fixed locally 2026-11-04; verified by three existing mocked UI diagnostics, including the previously failing welcome test.
- **Severity**: Low (local test infrastructure).
- **Affected area**: `apps/web/e2e/advent-isolation/full-stack-preview-server.cjs`.
- **Observed behavior**: The server returned `application/octet-stream` for a WebP image, causing the welcome Playwright test to fail its image content-type assertion.
- **Expected behavior**: Known image extensions are served with their image MIME types.
- **Notes**: Observed against a local production PWA build with mocked API responses; this does not establish production behavior.

### BUG-101 — Previous Advent result not shown on test notification opening
- **Status**: Observed behavior explained by an existing seen marker; origin of the marker unverified. Device recipe accepted with the combined unseen-result scenario untested.
- **Severity**: Undetermined.
- **Affected area**: Advent test reminder and priority reveal on Android.
- **Observed behavior**: During an Android test, the operator viewed a recorded answer on simulated December 8, advanced to December 9 without seeing its result, sent a test reminder, closed the app and opened the notification; the December 9 quiz appeared without the December 8 result. Screenshots show the neutral confirmation, December 9, accepted send and received notification.
- **Expected behavior**: An eligible unseen result takes priority before the requested quiz, including in authorized test mode.
- **Notes**: Actual notification receipt and opening were confirmed. A read-only check on the Cloud Run development database found the operator's day 8 answer already had a non-null `seen_at`, explaining why it was not treated as unseen. A fresh day 9 answer revealed correctly on advancing to day 10. The interaction that produced the earlier marker remains unverified. Patrice accepted the device recipe on 2026-11-07 without expanding test mode. No game data was modified.

### BUG-100 — Offline CORS test reads an unresolved placeholder
- **Status**: Correction in progress; CI validation pending.
- **Severity**: Medium.
- **Affected area**: API regression suite, offline CORS configuration test.
- **Observed behavior**: The test reads a raw YAML value containing an environment placeholder and treats it as a resolved list, causing its Tailscale origin assertion to fail.
- **Expected behavior**: Resolve the property through a Spring environment before checking the configured default origins.
- **Notes**: Observed in GitHub Actions run 42199681602; this is a test failure and does not establish a runtime CORS defect.

### BUG-099 — Catalogue database test can connect during initialization
- **Status**: Correction in progress; CI validation pending.
- **Severity**: Medium.
- **Affected area**: Advent catalogue PostgreSQL test.
- **Observed behavior**: The disposable database test reported an unexpectedly terminated connection immediately after its readiness check in GitHub Actions run 42198776176.
- **Expected behavior**: Wait for the final PostgreSQL server to accept TCP connections before running integration tests.
- **Notes**: The local-socket readiness check can succeed during PostgreSQL's temporary initialization server; this is a suspected race, pending validation.

### BUG-098 — Advent test action changes keyboard regression order
- **Status**: Correction in progress; CI validation pending.
- **Severity**: Medium.
- **Affected area**: Advent browser regression gate.
- **Observed behavior**: The new reminder test button takes keyboard focus before the test actions menu, so the existing test fails on its previous tab-order assertion.
- **Expected behavior**: Verify that both buttons are reached in order and the menu remains usable by keyboard.
- **Notes**: Observed in GitHub Actions run 42198776314.

### BUG-097 — Advent result PostgreSQL fixture lacks story columns
- **Status**: Correction in progress; CI validation pending.
- **Severity**: Medium.
- **Affected area**: Advent PostgreSQL regression gate.
- **Observed behavior**: The result test creates the quiz schema with migration V75 alone, while result reads now require the story columns introduced by V84.
- **Expected behavior**: The fixture applies the relevant migration and continues exercising reveal serialization against PostgreSQL.
- **Notes**: Observed in GitHub Actions run 42198776314; no production database was modified.

### BUG-096 — Advent contribution published with incomplete anecdotes
- **Status**: Open; correction and synchronized publication pending.
- **Severity**: Medium.
- **Affected area**: Private Advent catalogue and synchronized quiz data.
- **Observed behavior**: A real contribution was prepared from a multi-paragraph draft using an extraction that retained only the first paragraph of each anecdote, and the incomplete text was synchronized to local, development, staging and production data.
- **Expected behavior**: Prepared quiz content matches the complete approved contribution or a deliberately approved concise version; source narratives are preserved for the agreed reveal experience.
- **Notes**: The source draft remains private. No personal content or answers are recorded here. A local mockup was approved; application support and content repair are not yet deployed.

### BUG-095 — Advent browser gate rejects changed waiting text
- **Status**: Corrected locally; development deployment pending.
- **Severity**: Medium.
- **Affected area**: Advent waiting screen and deployment regression gate.
- **Observed behavior**: Story 25.19 changed the ordinary waiting message; its existing browser test failed and blocked the development deploy.
- **Expected behavior**: Keep the ordinary waiting message, with a specific later-date message when revisiting a future gift.
- **Notes**: Reported by GitHub Actions deployment run 41934865531; no test was disabled.

### BUG-094 — Development tester sees a future Advent result immediately
- **Status**: Corrected locally and validated by Patrice on a phone; deployment remains separate. Reported during story 25.19 human testing.
- **Severity**: Medium.
- **Affected area**: Advent gift access for authorized development testers.
- **Observed behavior**: After a future quiz answer, the neutral confirmation is followed by the personal result; API result, calendar and history paths also permit early disclosure to that tester.
- **Expected behavior**: The tester remains on neutral confirmation until the applicable reveal boundary, while retaining future gift access. The boundary is midnight Europe/Paris following the gift’s calendar day.
- **Notes**: The implementation intentionally extended private production-preview immediate result semantics to development testers; ordinary-member and production-preview paths are distinct. Existing test-mode rankings can include unrevealed scores. Previously acknowledged answers remain seen and are available in history after revelation; they do not reappear as unseen priority results.

### BUG-093 — Development future gift access changed calendar appearance and locked day 25
- **Status**: Corrected locally and validated by Patrice on a phone; deployment remains separate.
- **Severity**: Medium.
- **Affected area**: Advent calendar for authorized development testers.
- **Observed behavior**: Available future gifts appeared red and day 25 remained locked.
- **Expected behavior**: Preserve the usual future appearance while allowing access; the authorized tester can open the existing day 25 recap.
- **Notes**: Reported during story 25.19 human testing. Production preview's current code also locks day 25; production behavior is unchanged by this development correction.

### BUG-092 — Advent domain contract disagrees with production preview replay
- **Status**: Resolved 2026-11-02.
- **Severity**: Low (documentation conflict).
- **Affected area**: Advent normative domain and preview contracts.
- **Observed behavior**: DOMAIN.md § « Réponses et classement membres Avent » prohibits deletion and replay in production, including the two authorized preview testers. SPEC.md, EXPERIENCE.md, the Advent architecture and the corrected DESIGN.md permit confirmed personal replay by those testers, who are excluded from the ranking.
- **Expected behavior**: The domain contract reflects the clarified rule: only authorized testers excluded from the ranking can erase their own answer; answers by ranked players are final.
- **Notes/context**: DESIGN.md and DOMAIN.md were reconciled on 2026-11-02 following the user's clarification; application behavior was not changed.

### BUG-091 — Advent preview unit test expects a hidden message
- **Status**: Corrected locally 2026-11-03; observed 2026-11-02.
- **Severity**: Low (test failure).
- **Affected area**: Angular Advent preview test, `apps/web/src/app/pages/advent-test/advent-test.spec.ts`.
- **Observed behavior**: The focused Advent suite fails the “opens the authorized direct preview, records a final answer and recovers it” test when it expects the replay message immediately after asserting that the calendar is open.
- **Expected behavior**: The test and the intended preview state agree, so the suite can verify the message at the appropriate point in the journey.
- **Notes/context**: The baseline commit `5d8bc04a6625ba8ab9c33d6b4920c1d4f5b70030` already contains both the assertion and the template condition hiding the message while `calendarOpen()` is true. The test now checks that the message is absent on the calendar and present after a response is recorded; 162 focused Angular tests passed.

### BUG-090 — Advent preview briefly reports a failed replay reload
- **Status**: Corrected locally; staging human verification pending. Reported on 2026-11-02.
- **Severity**: Low.
- **Affected area**: Private Advent preview, personal answer deletion and replay.
- **Observed behavior**: After confirming deletion of the host's answer, the interface briefly says the quiz could not be reloaded, then displays the quiz again. Observed on mobile staging revision `hatcast-v2-staging-00131-dn8`.
- **Expected behavior**: While the quiz reload is pending, do not display a failure; display the retry message only if the reload actually fails.
- **Notes/context**: The frontend sets `replayReloadFailed` before awaiting the content request and clears it on success, which explains the transient error display. Actual failed reads must remain visible and retryable. The user also reported that the preview action menu is not clearly identified.

### BUG-089 — Mobile install banner covers the Advent entry
- **Status**: Closed on 2026-11-02; existing behavior accepted by Patrice.
- **Severity**: Not classified as a defect.
- **Affected area**: V2 mobile member shell and PWA install banner.
- **Observed behavior**: At a 390 × 844 viewport in the isolated offline stack, the visible install banner intercepted pointer events on the Advent gift after returning from the quiz.
- **Expected behavior**: The member may dismiss the banner before using the gift; no change to the existing banner behavior is requested.
- **Notes**: Observed in a real-browser local test on 2026-11-02. After dismissal, the gift was accessible and the Advent path worked. Production occurrence has not been checked. No complete blockage was established.

### BUG-084 — In-flight Advent reminder can follow an account switch
- **Status**: Deferred on 2026-11-01 at Patrice's request; identified by code review, not reproduced on a real push service.
- **Severity**: Medium.
- **Affected area**: A reminder being sent while the same browser endpoint is transferred to another account.
- **Observed behavior**: The sender can read the previous account's Avent device immediately before the normal HatCast registration transfers the endpoint; its already prepared push may then reach the newly signed-in account. The endpoint ownership lock serializes registrations, but does not cover network delivery.
- **Expected behavior**: A reminder for the former account does not reach a browser after its endpoint has been transferred to another account, without making HatCast notification operations wait on an Avent network send.
- **Notes/context**: The sender now rechecks device ownership immediately before each attempt without locking HatCast during network delivery. A notification already handed to a push provider cannot be recalled; the neutral payload contains no quiz or result. This residual delivery window remains to be reported accurately; the issue number must be reconciled with the integration branch.

### BUG-083 — Advent device remains associated with a previous account
- **Status**: Deferred on 2026-11-01 at Patrice's request; intended usage is one phone per member.
- **Severity**: Medium.
- **Affected area**: Activating Advent reminders after changing accounts on one browser.
- **Observed behavior**: An endpoint registered to a previous account is rejected for a second account. A HatCast account switch can transfer a general subscription, but Avent alone provides no equivalent reassignment or release.
- **Expected behavior**: A member can activate the reminder after an account change without sending the previous member's reminder to the new member or changing the other account's HatCast notifications.
- **Notes/context**: An endpoint and matching subscription keys transfer only the Avent registration; the other account's HatCast subscription and preferences are unchanged. Concurrent registrations are serialized on PostgreSQL. If another member signs in without registering the device for either service, the former member's Avent device record is not updated. A session-reconciliation approach was reviewed and removed because stale requests could remove or recreate a newer association. The issue number must be reconciled with the current integration branch.

### BUG-082 — Advent activation can misreport and delay HatCast notifications
- **Status**: Corrected locally in the unintegrated story 25.7 worktree; integration pending.
- **Severity**: High.
- **Affected area**: HatCast notification status and scheduling after adding Avent reminders.
- **Observed behavior**: An Avent-only browser subscription could appear as an enabled HatCast device when the account had another HatCast device. Advent network sends also shared HatCast's single scheduler thread.
- **Expected behavior**: HatCast reports the current device's actual HatCast registration, and Avent sends do not delay HatCast scheduled tasks.
- **Notes/context**: The current device registration is checked on the authenticated server; Advent uses a separate scheduler. Targeted frontend and API tests pass. The issue number must be reconciled with the current integration branch before integration.

### BUG-081 — Advent and HatCast share a browser push subscription
- **Status**: Closed on 2026-11-01 following the user's clarification.
- **Affected area**: Advent reminders and HatCast browser push notifications.
- **Observed behavior**: Both features reuse the browser's service-worker subscription, so turning off HatCast notifications may also stop Avent reminders.
- **Decision**: This direction of dependency is accepted. Unchecking the Advent reminder must only change the Advent preference and must not unsubscribe the browser or alter HatCast notifications.
- **Notes/context**: Targeted frontend and API tests cover Advent opt-out and preservation of HatCast subscriptions and category dispatch. Real-device delivery remains to be verified.

### BUG-086 — Advent reminder appears active before save completes
- **Status**: Corrected locally in the unintegrated 25.7 worktree; integration pending.
- **Severity**: Medium.
- **Affected area**: Advent reminder checkbox while an activation request is pending.
- **Observed behavior**: A browser initially displayed the checkbox as checked before device registration and the shared preference save had completed.
- **Expected behavior**: The previous choice remains visible until the server confirms the new preference.
- **Notes/context**: The control now restores the previous state during the request. A deferred-response unit test and an isolated browser scenario verify the state and operation order.

### BUG-085 — Advent reminder permission message splits a word at enlarged text size
- **Status**: Corrected locally in the unintegrated 25.7 worktree; integration pending.
- **Severity**: Low.
- **Affected area**: Advent reminder permission error on narrow screens.
- **Observed behavior**: At a 320 px viewport and 200% root text size, the French word « notifications » breaks between letters across lines.
- **Expected behavior**: The message remains readable at enlarged text sizes without awkward word breaks.
- **Notes/context**: Observed in Chromium with notification permission denied; the reminder remains within its container. The message was shortened and checked in Chromium at 320 px / 200% text size; automated checks verify the word remains on one line and the text contrast is at least 4.5:1. Other accessibility checks remain open.

### BUG-087 — Advent catalogue deployment regression test uses a stale anchor
- **Status**: Corrected; catalogue CI passed on commit a49a453d.
- **Severity**: High (catalogue CI fails).
- **Affected area**: Advent deployment configuration regression test.
- **Observed behavior**: The test cannot locate a conditional removed from the deployment workflow and stops before validating the shared portrait configuration.
- **Expected behavior**: The test exercises the current deployment block for development, staging and production without omitting its existing safety checks.
- **Notes/context**: CI run 41357887230 failed one of 56 catalogue tests.

### BUG-088 — Advent full-stack scenarios race server shutdown
- **Status**: Corrected locally; GitHub verification pending.
- **Severity**: High (required release gate can fail).
- **Affected area**: Isolated Advent full-stack privacy smoke test.
- **Observed behavior**: The next date-boundary scenario can start while the preceding API still holds port 18080, failing with EADDRINUSE.
- **Expected behavior**: Each scenario starts only once the previous isolated servers have released their ports, or fails if they do not stop.
- **Notes/context**: GitHub run 41357887231 passed the first scenario before failing to start the next one. All three scenarios passed locally after the correction.

### BUG-082 — Event details E2E expects removed dialog
- **Status**: Corrected locally; full release and CI verification pending.
- **Severity**: High (staging gate blocked).
- **Affected area**: Event details Playwright regression.
- **Observed behavior**: The test waits for the removed « Plus d’informations » dialog while the current interface uses expandable « Voir plus » details.
- **Expected behavior**: The test exercises expansion, season information and collapse in the current interface.

### BUG-081 — Release 2.8.0 checks fail on Advent and event tests
- **Status**: Corrected locally; full release and CI verification pending.
- **Severity**: High (release checks blocked).
- **Affected area**: Advent answer cards, production CSS budget, event update unit tests.
- **Observed behavior**: The answer label overlay intercepts radio clicks; the Advent stylesheet exceeds its 12 kB error budget; seven event update tests receive 403 after an authorization check was added. An Advent E2E assertion still expects a late-answer label removed by the approved result simplification.
- **Expected behavior**: Radio and card remain clickable, the production build stays within budget, and tests configure the authorized actor explicitly.
- **Notes/context**: Observed in the local staging gate and CI runs 42377114305, 42376385968 and 42376385972.

### BUG-080 — Availability E2E interception races with navigation
- **Status**: Mitigation verified locally; CI verification pending.
- **Severity**: High (required release gate fails).
- **Affected area**: Playwright availability save-and-reopen regression.
- **Observed behavior**: The GitHub release suite failed twice with an already-handled inbox route while the test was changing pages.
- **Expected behavior**: Network interception completes before navigation and the real save, persistence and navigation checks remain active.
- **Notes/context**: CI run 41350700737; the exact source of the already-handled route has not been proven.

### BUG-079 — Advent gift intercepts desktop navigation
- **Status**: Corrected locally; deployment verification pending.
- **Severity**: High (desktop member navigation blocked while the gift is visible).
- **Affected area**: Desktop member navigation rail.
- **Observed behavior**: The gift's Material focus indicator spans the rail and intercepts clicks on navigation links.
- **Expected behavior**: The gift and navigation remain independently clickable and keyboard accessible.

### BUG-078 — Advent release checks fail in local and CI environments
- **Status**: Corrected locally; full delivery verification pending.
- **Severity**: High (staging release blocked).
- **Affected area**: Advent visual-isolation fixture and privacy regression workflow.
- **Observed behavior**: Six visual-isolation tests receive an incomplete discovery response; the CI PWA build requires an ignored local environment file unavailable on clean runners.
- **Expected behavior**: The fixture reflects the discovery contract and the CI build uses tracked, non-secret configuration with the production service worker.

### BUG-077 — Advent content is not marked private for analytics capture
- **Status**: Corrected locally; remote replay configuration and integration remain to verify.
- **Severity**: High (potential disclosure of private quiz content).
- **Affected area**: Advent UI and PostHog autocapture/session replay.
- **Observed behavior**: The Advent root lacked the exclusion class recognized by the installed PostHog SDK, while autocapture and replay may be enabled in production.
- **Expected behavior**: Quiz choices, explanations and personal results are excluded from automatic analytics and session recordings.
- **Notes/context**: The Advent root now uses `ph-no-capture`; the SDK initialization explicitly sets the replay block class. Local tests verify the marker. The effective remote configuration and production behavior have not been inspected or tested.

### BUG-076 — Advent stylesheet exceeds the production build budget
- **Status**: Corrected locally; integration pending.
- **Severity**: High (production-local build blocked).
- **Affected area**: Advent Angular component stylesheet.
- **Observed behavior**: The production-local build failed because the component stylesheet compiled to 12.53 kB, exceeding its 12 kB error budget. The GitHub Actions run 42460659806 later failed at 12.22 kB, 223 bytes above the same limit.
- **Expected behavior**: The production-local build succeeds within the existing error budget while preserving the Advent visual contract.
- **Notes/context**: Removed generated scenery pseudo-elements already hidden by the illustrated design and an unused selector. The prior build succeeded at 11.74 kB. After the later CI failure, waiting-screen rules were extracted unchanged into a separate component stylesheet; the production build succeeds at 11.25 kB. The existing 9 kB warning remains; no budget was increased.

### BUG-075 — Late test replay is closed on its simulated day
- **Status**: Closed on 2026-11-01 at Patrice's request; deployed and verified in development.
- **Severity**: Medium.
- **Affected area**: Advent isolated test replay.
- **Observed behavior**: After a late December 1 answer was erased and the clock moved back to December 1, its quiz displayed as closed. Development database read-only inspection found the retained day 1 replay marker was late.
- **Expected behavior**: The authorized tester can replay on that simulated day without points or premature revelation; ordinary late answers retain their existing rules.
- **Notes/context**: Reproduced in Chrome on 2026-11-01. Only the operator's December 1 and 2 answers were erased; no global reset was performed. Fix `d56eca5c` was deployed to revision `hatcast-v2-dev-00260-klz`; browser verification confirmed the quiz opened with the zero-point warning. No answer was submitted in the live check; confirmation, score, and reveal behavior were covered by automated tests.

### BUG-074 — Advent test mode opens ranking instead of current day's state
- **Status**: Closed on 2026-11-01 at Patrice's request; further correction deployed and verified in development.
- **Severity**: Medium.
- **Affected area**: Advent test-mode entry in development.
- **Observed behavior**: On 2026-11-01, activating test mode at simulated December 1 displayed the ranking instead of the day's lutin, available result, or pending-result state.
- **Expected behavior**: Show the appropriate current-day state, while preserving priority for an unseen result.
- **Notes/context**: Fix `b9c14575` addressed activation but not the date arrows. In Chrome on development revision `hatcast-v2-dev-00258-2lg`, returning from December 3 to an already-answered December 2 opened the ranking, where the date arrows were unavailable. Follow-up `fa000926` was deployed and browser-verified: answered days kept their navigation controls and the available December 3 quiz opened.

### BUG-073 — Advent catalogue synchronization refuses an additional zero-traffic revision
- **Status**: Corrected locally; live verification passed; integration pending.
- **Severity**: Medium (content synchronization blocked).
- **Affected area**: Advent private catalogue operator, Cloud Run target verification.
- **Observed behavior**: The operator refuses synchronization when the development service reports a current revision receiving 100% of traffic alongside another traffic status with no percentage, because the verifier requires exactly one status. This also blocks verification of the other environments.
- **Expected behavior**: Safely verify the active revision and environment isolation when Cloud Run reports additional zero-traffic statuses, or provide an actionable diagnosis if they prevent verification.
- **Notes/context**: Observed on 2026-11-01 while preparing a production character sync. The zero-traffic revision has a direct tagged URL and uses the development database. The local correction verifies databases of tagged revisions and refuses ambiguous traffic; targeted tests and live read-only checks passed.

### BUG-071 — Advent catalogue PostgreSQL integration test loses connection in CI
- **Status**: Open.
- **Severity**: Medium (CI verification).
- **Affected area**: Advent catalogue database integration tests.
- **Observed behavior**: On commit `b560afa4`, the disposable PostgreSQL integration step ends with `Connection terminated unexpectedly`; the preceding catalogue unit tests pass and the subsequent H2 step is skipped.
- **Expected behavior**: The PostgreSQL and H2 integration checks run to completion reliably.
- **Notes/context**: [CI run 41316036008](https://github.com/plamarque/hatcast/actions/runs/41316036008). The script checks `pg_isready` before connecting, but the log does not establish the cause of the disconnect.

### BUG-072 — V2 Playwright smoke suite fails
- **Status**: Open.
- **Severity**: Medium (CI verification).
- **Affected area**: V2 Playwright E2E suite.
- **Observed behavior**: On commit `b560afa4`, 9 tests fail, 2 are flaky, 4 are skipped, 5 do not run and 106 pass. Failures include Advent home isolation at six viewport widths, two home feedback cases and one agenda participation case.
- **Expected behavior**: The smoke suite completes successfully and consistently.
- **Notes/context**: [CI run 41316035842](https://github.com/plamarque/hatcast/actions/runs/41316035842). The prior `677d7e55` smoke run also failed; the relationship and individual causes require investigation.

### BUG-069 — Late Advent answer confirmation misstates reveal timing
- **Status**: Open.
- **Severity**: Low.
- **Affected area**: Advent member quiz, late-play confirmation.
- **Observed behavior**: After answering the December 5 quiz on simulated December 11 in development, the confirmation says “Reviens demain pour découvrir le résultat !” although the result is already available through the calendar.
- **Expected behavior**: The confirmation accurately indicates when the result is available for a late answer.
- **Notes**: Observed on 2026-11-01 in development; the result itself showed the correct answer and zero points for late play. No clock or other member's answers were modified.

### BUG-070 — Advent catalogue rejects healthy Cloud Run configuration
- **Status**: Corrected locally; live read-only verification passed; synchronization still requires operator authorization.
- **Severity**: Medium.
- **Affected area**: Advent private catalogue operator, Cloud Run V2 target verification.
- **Observed behavior**: Development synchronization refused a healthy revision because Cloud Run v2 omitted default false reconciliation fields, returned a short revision ID in traffic status and used a default Compute Engine service-account address.
- **Expected behavior**: Accept the equivalent verified healthy v2 representations while still rejecting reconciliation, wrong revisions and ambiguous environments.
- **Notes/context**: Observed on development revision `hatcast-v2-dev-00254-rat`; verified using read-only API calls and synthetic regression tests. This configuration check does not prove effective runtime access to private objects.

### BUG-068 — Advent CI tests target obsolete behavior
- **Status**: Corrected locally; CI verification pending.
- **Severity**: Medium.
- **Affected area**: API integration and browser smoke suites.
- **Observed behavior**: An offline API test calls retired test routes, while the browser test expects the former ranking presentation and a removed test-mode message.
- **Expected behavior**: Tests exercise the supported member API and the current ranking while retaining security and keyboard coverage.

### BUG-067 — Missing Advent cases resemble unplayed cases
- **Status**: Corrected locally; awaiting human verification.
- **Severity**: Low.
- **Affected area**: Advent calendar.
- **Observed behavior**: Missing content and past unplayed cases had the same visual treatment.
- **Expected behavior**: The missing case has a visible symbol as well as its accessible label.

### BUG-067 — Failed ranking load leaves a past result
- **Status**: Open.
- **Severity**: Low.
- **Affected area**: Advent past-result navigation.
- **Observed behavior**: Opening the ranking from a past result clears the result before the ranking request succeeds; a failure returns to the calendar with an error.
- **Expected behavior**: The member can retry without losing the result being read.
- **Notes/context**: The calendar and its ranking control remain available; the result can be reopened.

### BUG-066 — Christmas score failure lacks recovery
- **Status**: Corrected locally; awaiting human verification.
- **Severity**: Medium.
- **Affected area**: Advent calendar Christmas case.
- **Observed behavior**: A failed score request after selecting the 25th closed the calendar without a clear retry.
- **Expected behavior**: The calendar stays visible and offers a retry.

### BUG-065 — Priority result hidden by calendar or ranking
- **Status**: Corrected locally; awaiting human verification.
- **Severity**: High.
- **Affected area**: Advent priority revelation.
- **Observed behavior**: If a priority result became available during navigation, the previous calendar or ranking view could remain visible above it.
- **Expected behavior**: The priority result replaces the previous view before navigation continues.

### BUG-064 — Advent test mutations fail through Tailscale Serve
- **Status**: Corrected locally; awaiting human verification.
- **Severity**: High for the local mobile test journey.
- **Affected area**: Offline API CORS configuration and mobile test access via Tailscale Serve.
- **Observed behavior**: On the HTTPS Tailscale origin without an explicit port, the answer reconciliation request returns 403 and the quiz reports that it cannot verify the answer. The equivalent request from localhost and the Tailscale origin on port 4200 succeeds.
- **Expected behavior**: Authorized offline test requests work from the Tailscale Serve HTTPS origin, with existing authentication and CSRF protections.
- **Notes/context**: The offline profile allowed only the Tailscale origin pattern with port 4200; the standard HTTPS port is now included. No production CORS configuration is changed.

### BUG-063 — Played Advent doors resemble the current day
- **Status**: Corrected locally; awaiting human verification.
- **Severity**: Low.
- **Affected area**: Advent calendar.
- **Observed behavior**: Multiple played doors used the same dark green as the current day, making past played cases appear to be today when navigating simulated dates.
- **Expected behavior**: Only the current day uses the dark green emphasis; earlier played doors retain their open shape and a distinct light treatment.
- **Notes/context**: The current date is determined from the existing server-derived or authorized simulated date; a played current day remains identifiable as both played and today.

### BUG-062 — Advent quiz intermittently fails to load in development
- **Status**: Mitigation implemented locally; root cause not established.
- **Severity**: Undetermined.
- **Affected area**: Advent member journey in the development environment.
- **Observed behavior**: On 2026-10-31, navigating to the 2 December quiz displayed “Le lutin est indisponible. Réessaie.”; a later retry loaded the quiz successfully.
- **Expected behavior**: An available quiz loads reliably, with a retry offered if a transient failure occurs.
- **Notes/context**: The client uses one generic error for network, HTTP, and timeout failures. A priority result lookup at 11:32:36 UTC took 40.7 seconds and returned HTTP 200, beyond the client’s 10-second deadline; another lookup completed in 0.19 seconds. This is consistent with, but does not conclusively identify, the failure. Subsequent quiz requests succeeded. A single retry of transient GET failures is implemented locally; prolonged or repeated failures can still occur. Do not infer that the portrait or database was missing.

### BUG-061 — Advent test controls wrap on mobile
- **Status**: Corrected locally; awaiting human verification.
- **Severity**: Low.
- **Affected area**: Advent test header on mobile.
- **Observed behavior**: Test controls wrap onto a second line and push the quiz content down.
- **Expected behavior**: Test controls stay on one line on mobile, using the space occupied by the quiz title.
- **Notes/context**: Reported with a phone screenshot during story 25.4. Chromium checks passed at widths from 320 to 430 px with all controls visible and 44 px touch targets.

### BUG-060 — Advent test reveal obscures the simulated day
- **Status**: Corrected locally; human verification accepted on 2026-10-31.
- **Severity**: Low.
- **Affected area**: V2 isolated Advent test navigation.
- **Observed behavior**: A reveal shows the quiz date while the shared simulated date is not displayed, making the day and the effect of Continue ambiguous.
- **Expected behavior**: The simulated day is visible between the test arrows; Continue opens the current day without advancing the clock.
- **Notes/context**: Reported during story 25.3a human testing. The existing continuation reads the shared clock; no extra clock-advance request was found in the code. Regression coverage verifies the 8-to-9 journey; Patrice accepted the UX after testing.

### BUG-059 — Revisiting an answered Advent test day shows a closed gift
- **Status**: Corrected locally; awaiting human verification.
- **Affected area**: V2 isolated Advent test navigation.
- **Observed behavior**: Navigating back to an answered day redisplayed the unopened gift until it was tapped again.
- **Expected behavior**: An answered day opens directly to its recorded state without reopening the gift.
- **Notes/context**: Reported with a mobile recording. Angular tests and a real Tailscale browser navigation check passed. Detailed result reveal remains part of story 25.3.

### BUG-058 — Offline seed accounts cannot access Advent test
- **Status**: Corrected locally; verified with an offline seed session through the Tailscale proxy.
- **Affected area**: V2 offline Advent test access.
- **Observed behavior**: The development seed identity verifier leaves `emailVerified` false, while the Advent test controller requires a verified email session even offline. Thus the documented seed sign-in cannot access the Advent preview.
- **Expected behavior**: An eligible offline seed account can access the isolated Advent test while verified-email protection remains appropriate for real identities.
- **Notes/context**: Validated seed credentials now produce a verified synthetic identity; real identities retain the provider verification result. The offline seed sign-in, protected Advent read, and CSRF-protected reconciliation were verified through Tailscale. `DEVELOPMENT.md` documents offline seed access to the preview.

### BUG-057 — Advent test can wait indefinitely on a stalled request
- **Status**: Fixed locally in the unintegrated story 25.2 implementation; integration and browser network-stall verification remain pending.
- **Affected area**: V2 isolated Advent test interface.
- **Observed behavior**: A fetch that never settles leaves the interface loading, checking, or submitting without a timeout or retry; relevant test-day controls remain disabled. The close link remains available.
- **Expected behavior**: A stalled request can be recovered without an indefinite wait while preserving safe answer reconciliation.
- **Notes/context**: Requests and response parsing now time out after 10 seconds. A timed-out confirmation is reconciled before retry; a timed-out reconciliation remains uncertain. Component tests cover stalled preview, reconciliation and confirmation. No network-stall browser test has yet been run.

### BUG-056 — Uncertain Advent submission may allow a conflicting retry
- **Status**: Corrected locally; integration pending.
- **Affected area**: V2 isolated Advent test answer confirmation.
- **Observed behavior**: After a failed confirmation response, the state check can return available while the initial confirmation is still being processed. A member may change their choice and retry, while the original selection can still be recorded.
- **Expected behavior**: An uncertain confirmation must be reconciled without allowing a conflicting choice to be submitted.
- **Notes/context**: A server-side reservation and reconciliation generation invalidate delayed confirmations and reservations. The targeted H2 integration tests cover both confirmation/reconciliation orders, delayed reservation and member isolation; Angular tests cover a lost response and reopening. Offline API tests check verified-email access. Browser tests use mocked API responses and do not establish real API/CSRF or service-worker cache isolation; PostgreSQL concurrency and integration remain to be verified.

### BUG-055 — Late Advent test answer alters a revealable bonus
- **Status**: Corrected locally; integration pending.
- **Severity**: High (result data can change after it is eligible for reveal).
- **Affected area**: V2 isolated Advent test answer scoring.
- **Observed behavior**: A quiz response received earlier but persisted after later responses can cause their stored streak bonuses to be recalculated, including after their reveal time.
- **Expected behavior**: Pending confirmations close at midnight and scoring data remains stable when results become revealable.
- **Notes/context**: The late-lock and simulated-clock reproductions now pass locally after the 2026-10-30 decision. A transaction paused after its deadline check and before commit remains unverified; the issue stays open pending a complete guarantee. The feature has not been integrated or deployed.

### BUG-054 — PWA banner overflows at increased text size
- **Status**: Corrected locally; integration pending.
- **Severity**: Medium (content may require horizontal scrolling at increased text size).
- **Affected area**: V2 PWA system banner on `/avent-test`.
- **Observed behavior**: In Chromium at a 320 px viewport with the root text size at 200%, the banner actions extend beyond the viewport and the document scrolls horizontally. The Advent quiz fits after dismissing the banner.
- **Expected behavior**: The banner and its actions remain within the viewport and readable at increased text size.
- **Notes/context**: Observed with fictional quiz content and intercepted API responses during story 25.2 browser verification. This is distinct from BUG-050, which concerned a banner covering the test label. On 2026-10-31, the same overflow was observed on `/avent` in a mocked Chromium member-ranking test at 320 px and 200% text size: banner actions reached approximately 343–347 px. Real devices have not been checked. On 2026-11-01, the issue was also reproduced on `/accueil`; the navigation and an agenda badge also overflowed at 320 px with browser zoom at 200%. Responsive fixes were applied locally and the same browser check no longer reports document overflow.

### BUG-053 — Development Google sign-in rejected the Cloud Run origin
- **Status**: OAuth configuration updated; awaiting end-to-end user verification.
- **Affected area**: V2 development Google sign-in on the Cloud Run `-od.a.run.app` hostname.
- **Observed behavior**: Google returned HTTP 400 `origin_mismatch` because the development service origin was missing from the OAuth client’s authorized JavaScript origins.
- **Expected behavior**: The development URL can initiate Google sign-in and return to the requested test page.
- **Notes**: The missing origin was added on 2026-10-30. Google reports that propagation may take from five minutes to several hours.

### BUG-052 — Unverified identity email can link an existing account
- **Status**: Mitigated for the two development testers; the general account-linking behavior remains open.
- **Affected area**: Identity Platform sign-in and email-based account linking.
- **Observed behavior**: The Identity Platform token payload does not carry email verification state, and a sign-in may link an existing user by email without checking that the email was verified. The proposed Advent test allowlist relies on that session email.
- **Expected behavior**: Access to the Advent preview must establish possession of the allowed address using the current authenticated identity; an unverified identity must not claim an existing tester account.
- **Notes**: The actual exploitability depends on Identity Platform account configuration; do not deploy the email-based preview until the boundary is verified and protected.

### BUG-051 — Advent preview diverged from approved design
- **Status**: Reopened for the approved 2026-10-30 visual direction; alignment in progress.
- **Affected area**: V2 Advent stories 25.1 and 25.2 test preview.
- **Observed behavior**: The original preview lacked the festive palette, decorated full-page door, floating ornaments and visible opening with light from the approved UX direction.
- **Expected behavior**: The preview reflects the approved door and quiz direction, including an equivalent reduced-motion experience.
- **Notes**: Automatic entry on eligible visits belongs to story 25.6 and is not implemented in this preview. The 2026-10-30 approved design handoff is the current visual reference. A 390 px capture of the current confirmation shows a closer hierarchy but lacks the full festive setting of the reference; remaining work is recorded in the Advent visual foundation spec.

### BUG-050 — PWA banner masked the Advent test label
- **Status**: Fixed locally in story 25.1; integration and deployment not yet verified.
- **Severity**: Medium (the test-only label was hidden on mobile).
- **Affected area**: V2 `/avent-test`, PWA install/update banners.
- **Observed behavior**: The fixed install banner covered the test label and part of the title at 320–375 px.
- **Expected behavior**: The test label and page content remain visible below banners, including at increased zoom.
- **Notes**: The Advent route places the existing banners in normal flow. Local Chromium captures used fictional data and intercepted all network requests; browser checks cover one or two banners and 200% zoom. Other routes were not changed.

### PERF-003 — Accueil shifts when an empty-inbox confirmation appears after revalidation
- **Status**: Fixed locally — human smoke accepted; real-device and production CLS checks pending
- **Severity**: Medium (visual stability on mobile)
- **Affected area**: `apps/web` — `/accueil`, `MemberHomeTodo`
- **Observed behavior**: PR #14 reports repeated production shifts around 0.140 at 375×766 when the “Tout est à jour” banner is inserted above existing cached content.
- **Expected behavior**: Reserve the eligible confirmation's space with a visible skeleton. Do not replay unchanged empty feedback. Newly received tasks remain visible and cancel dismissal. The approved transient confirmation intentionally collapses after its fade; this movement must be assessed separately from the initial insertion defect.
- **Verification**: 62 focused unit tests plus 34 auth/shell tests passed in isolated runs; production build passed; 12 controlled-response Chromium/WebKit mobile/desktop checks passed. Independent review findings addressed. Firefox could not launch locally; real devices and production metrics remain unverified.
- **Evidence**: [PR #14](https://github.com/plamarque/hatcast/pull/14); local source analysis. Production frequency remains unquantified.

### Historical registry

### BUG-049 — Scheduled reminder failed to acquire a database connection
- **Status**: Open — observed in production logs; impact and recurrence not established.
- **Severity**: Undetermined.
- **Affected area**: V2 API `AssigneePresenceReminderJob`, datasource connection acquisition.
- **Observed behavior**: On 2026-10-28 at approximately 08:00 Paris time, the scheduled job logged `CannotCreateTransactionException` following a Hikari connection acquisition timeout. Whether any eligible reminder was missed is unknown.
- **Expected behavior**: Scheduled reminder processing can access its database or recover from a transient failure.
- **Notes/context**: Observed during a read-only Cloud Run log inspection on 2026-10-29; no production data or infrastructure was changed. Root cause, retry behavior and relation to CPU allocation remain unverified.

### BUG-DOC-002 — ARCH retains a deferred V2 release topology
- **Status**: Fixed locally — ARCH now distinguishes the existing V2 Cloud Run release topology from the historical V1 Firebase description.
- **Severity**: Medium (conflicting architecture inputs).
- **Affected area**: `ARCH.md`, section « Évolution V2 »; V2 release-delivery architecture planning.
- **Observed behavior**: `ARCH.md` says staging/production Cloud Run are deferred and production remains V1. The V2 deployment runbook, release skill and 2026-10-23 release audit describe the staging/prod chain; `.github/workflows/deploy-v2-cloud-run.yml` configures staging branch and production-tag targets.
- **Expected behavior**: Normative as-is architecture and release documentation agree on the deployed product line and release topology.
- **Notes/context**: Found during planning-only `bmad-architecture` activation on 2026-10-23. Corrected on 2026-10-27 with Patrice's approval using the existing workflow and deployment runbook; no runtime change or fresh cloud inspection.

### BUG-048 — Event details fail when a new troupe has unseeded categories
- **Status**: Open — correction deferred; explicitly accepted as non-blocking for release 2.7.0 by Patrice on 2026-10-23. Reproduced on staging `v2.7.0-rc.2`, revision `hatcast-v2-staging-00129-pr4`. Not fixed.
- **Severity**: High (opening an event can fail for a newly created troupe).
- **Affected area**: `EventPageService.loadPageById/loadPageBySlug` → `TroupeCategoryService.ensureDeplacementsSeed`.
- **Observed behavior**: The isolated E2E troupe `e2e-rc2-accueil-20261023` has six visible agenda events and one active MEMBER_SYNC participant. Clicking event 04 from Accueil navigates to its detail URL then returns to `/agenda`. Authenticated GET of the event itself and `/page?tab=dispos` succeed; `/page?tab=infos` returns HTTP 403. Cloud Run logs show `cannot execute INSERT in a read-only transaction` while inserting into `troupe_categories`, through `ensureDeplacementsSeed` inside the read-only event-page transaction.
- **Expected behavior**: Opening a visible event in a new troupe loads its information without failing category initialization.
- **Release disposition (2026-10-23)**: Patrice confirms production currently has a single, already initialized troupe, so the missing-category trigger does not apply to the intended production scope. He explicitly accepts deferring this fix without blocking production validation for 2.7.0. This is a scoped acceptance of the defect, not a passing reproduction or authorization to deploy. Reassess before introducing a new or uninitialized troupe; production initialization was stated by the owner, not independently queried for this disposition.
- **Evidence and limits**: `/private/tmp/hatcast-2.7.0-rc2-proof/event-detail-error.txt` and RC2 browser report. Five-card display, full-agenda navigation, and persisted availability from card 04 passed. CI/E1 green does not cover this fresh-troupe case. No category seeding workaround, code change, production reproduction or production promotion performed; no regression attribution to the Accueil delta established.

### LIMIT-011 — V2 release repeats full validation and staging deployment
- **Status**: Open — audited 2026-10-23; no gate changed.
- **Severity**: Medium (delivery latency and repeated CI work).
- **Affected area**: V2 staging/release/prod scripts and GitHub Actions.
- **Observed behavior**: `deploy_staging.sh` runs the full local E2E suite, then pushes staging (full CI E2E, image build/deploy, E1 T2). `release_version.sh` changes release metadata and pushes staging again, triggering another full cycle, then syncs to `v2` and triggers its matching workflows. `deploy_prod.sh` runs the full local E2E suite again. On 23 October, staging runs [39897194431](https://github.com/plamarque/hatcast/actions/runs/39897194431) and [39899222776](https://github.com/plamarque/hatcast/actions/runs/39899222776) took 13:47 and 22:18; their intervening Git diff contains only six version/changelog files. The latter includes 8:01 installing Chromium, not executing tests.
- **Expected behavior**: Make repeated work and actual coverage explicit; any removal or risk-based selection requires an approved release contract. Existing gates remain applicable.
- **Evidence**: [Release chain audit](docs/v2/technical/RELEASE_CHAIN_AUDIT_2026-10-23.md). Local and human times were not measured; no one-hour end-to-end timing is claimed from CI alone.

### LIMIT-012 — Release checks do not mechanically attest all candidate evidence
- **Status**: Open — source audit 2026-10-23; no invalid production promotion established.
- **Severity**: Medium (confidence and provenance of release validation).
- **Affected area**: `scripts/v2/promote-tag-to-prod.sh`, `promote-to-staging.sh`, and E1 preprod workflow/specs.
- **Observed behavior**: Local pre-push E2E runs on the current checkout, without explicitly checking out the promoted RC (prod) or the final merged candidate (staging). The prod script checks tag identity and staging ancestry, but does not itself read CI/T2 results or human smoke disposition; the release skill delegates those checks to the operator. E1 uses a mutable staging URL; its YAML has no explicit expected-SHA assertion. Missing Malice probe results skip Playwright with a warning. E1-MEM-031/032 skip persistence writes on staging, and E1-ORG-001–002 can return after visibility alone when drawing is unavailable.
- **Expected behavior**: Treat these as distinct, bounded proofs; a green E1 result must not be described as complete persisted C2/C3 validation. Any future fast path must bind required evidence to its exact candidate and record omitted/waived coverage.
- **Notes/context**: Detailed T2 runs inspected did execute Playwright (34 passed, 2 skipped). The human smoke contract already requires persisted outcomes. External GitHub environment/branch protection was not inspected. No gate bypass, data corruption or deployed regression is inferred from this limitation.
- **Evidence**: [Release chain audit](docs/v2/technical/RELEASE_CHAIN_AUDIT_2026-10-23.md); [E1 run](https://github.com/plamarque/hatcast/actions/runs/39897194431).

### LIMIT-013 — Le premier RC peut ancrer le changelog technique sur un RC non livré

- **Status:** Open — écart documenté et reproduit sur dépôt fictif le 22 décembre 2026. **Severity:** Low. **Affected area:** `scripts/lib/version-changelog.sh` (`hatcast_staging_changelog_range`), `scripts/v2/release-context.sh`, OPS-6.
- **Observed behavior:** Pour `rc.1` d'une version patch, le helper préfère le dernier RC du patch précédent au dernier tag prod antérieur. Si le RC précédent contient des commits jamais déployés en production, cette ancre peut écarter ces commits du changelog technique et du contexte de préparation de release.
- **Expected behavior:** Le runbook OPS-6 décrit pour `rc.1` une ancre au dernier tag prod strictement antérieur. Le contrat de livraison évalue le cumul depuis la production réellement servie. L'ancre opérationnelle est à arbitrer.
- **Notes/context:** Le test [de préparation A1](_bmad-output/implementation-artifacts/release-a1-preparation/git-rehearsal.test.mjs) démontre l'écart de plages avec un ancien RC fictif plus avancé que le tag prod. Aucun changelog de production particulier n'a été établi incomplet dans cette investigation.

### LIMIT-014 — Le dry-run RC peut partager les références Git du worktree source

- **Status:** Corrigé localement avec A1. Le test de simulation depuis un worktree confirme que ses références restent intactes. **Severity:** Medium. **Affected area:** `scripts/v2/release-staging.sh` (`create_dry_run_sandbox`).
- **Observed behavior:** La simulation copie les entrées de la racine, dont `.git`, puis manipule Git dans la copie. Si le dépôt source est un worktree lié, `.git` est un fichier qui désigne le gitdir du worktree source ; une copie de ce fichier peut manipuler les mêmes références Git.
- **Expected behavior:** La simulation conserve l'arbre et les références Git du dépôt de release intacts.
- **Notes/context:** Le test de préparation A1 copie le gitfile d'un worktree fictif et confirme qu'une branche créée depuis la copie apparaît dans le dépôt fictif source. Aucune exécution de la simulation opérationnelle n'a été effectuée dans le worktree réel. La simulation A1 utilise un clone temporaire doté de références indépendantes.

### LIMIT-016 — Retrait Google Agenda en attente après une indisponibilité

Le retrait d’un lecteur peut rester en attente si Google est indisponible ou si le compte de l’admin doit être reconnecté. Le suivi local conserve la demande et permet une reprise par l’admin. Sans nouvelle interaction, le délai de retrait est indéterminé. Le partage expérimental reste désactivé par défaut.

### LIMIT-015 — La simulation peut ignorer les notes locales sur macOS

- **Status:** Ouvert. **Severity:** Low. **Affected area:** `scripts/v2/release-staging.sh`, copie du fichier de notes en mode `--dry-run`.
- **Observed behavior:** Le 26 décembre 2026, `./scripts/release_version.sh --patch --dry-run` signale « Cutover manquant » pour la 2.13.1 alors que le JSON bilingue existe dans le checkout source et n’est pas encore commité.
- **Expected behavior:** La simulation prend en compte les notes locales avant leur commit.
- **Notes/context:** Sur ce Mac, le chemin temporaire commence par `/var/` et Git renvoie un chemin physique sous `/private/var/`. Le retrait du préfixe du dossier temporaire dépend de leur écriture exacte. Avec le même fichier, `TMPDIR=/private/tmp ./scripts/release_version.sh --patch --dry-run` réussit. Aucun échec établi pour une préparation avec les notes déjà commitées.

### BUG-047 — Google sign-in reports an unapproved V2 staging origin
- **Status**: Open — Google sign-in failure reported on 2.7.1-rc.1; OAuth configuration investigation in progress.
- **Severity**: High (Google sign-in blocked on the staging URL provided for release testing).
- **Affected area**: Google Identity Services on `https://hatcast-v2-staging-gz5evlelnq-od.a.run.app/connexion`.
- **Observed behavior**: The login page emits `[GSI_LOGGER]: The given origin is not allowed for the given client ID.` Browser extensions emit separate unrelated warnings.
- **Expected behavior**: A supported staging login origin is accepted by the configured Google OAuth web client.
- **Evidence and limits**: Browser console during the 2026-10-23 RC smoke, revision `hatcast-v2-staging-00127-r66`; email/password login passed for both configured E2E roles. On 2026-11-07, the user reported Google OAuth HTTP 400 `origin_mismatch` when attempting staging sign-in after deployment of 2.7.1-rc.1. The exact origin in the Google error details has not been independently verified; no production impact is established.
- **2 December 2026 evidence**: Google returned HTTP 400 `origin_mismatch` on the `a.run.app` origin during the day-7 Advent staging smoke. The documented regional `run.app` origin returned HTTP 200 on the health endpoint. Google sign-in on that origin is still to be verified.

### BUG-046 — Guest navigation E2E expects an incomplete fixture title
- **Status**: Fixed locally — complete E2E suite passed (100 passed, 4 skipped); CI verification pending.
- **Severity**: Low (release verification blocked; no application defect established).
- **Affected area**: `apps/web/e2e/recette-3-25.spec.ts`, scenario 3.25-E2E-10.
- **Observed behavior**: CI run [39851377774](https://github.com/plamarque/hatcast/actions/runs/39851377774) fails because the season menu displays `Guest 325 Ruben EVENT` while the assertion expects `Guest 325 Ruben`.
- **Expected behavior**: Assert the complete season title created by `E2eStory325FixtureService`, preserving the destination URL and navigation checks.
- **Cause and correction**: The fixture explicitly creates `Guest 325 Ruben EVENT`; the menu correctly uses the season title. Correct only the exact text expectation; no production behavior or fixture changes.

### BUG-045 — Unlock rejected while composition appears validated
- **Status**: Closed locally on 2026-10-22 — Patrice accepted the phone recipe and authorized local closure. Not deployed.
- **Severity**: Medium (conditional organizer blockage after concurrent unlock).
- **Affected area**: Event Équipe tab, composition unlock lifecycle.
- **Observed behavior**: Patrice's CCAS screen retained “Annoncer la compo” and “Déverrouiller” after the API returned “La composition n'est pas validée”. Repeated clicks could not recover.
- **Confirmed cause**: The activity-journal screenshot supplied by Patrice shows “Composition déverrouillée” at **15:42:35**, attributed to Nicolas (N), after Patrice loaded Équipe at approximately **15:42:09** and before his first rejected unlock around **15:43:37**. Patrice retained a formerly valid screen while Nicolas changed the server state. The journal also shows Nicolas assigning Antoine at 15:43:13, assigning/releasing Viviane at 15:43:22/26, and assigning Aurélien at 15:45:16. This is a confirmed concurrent-edit case; its production frequency has not been measured.
- **Fix**: On unlock HTTP 409, reload the authoritative composition, propagate it to the parent, and restore draft actions. Acknowledge an already-unlocked draft only after a successful read. Preserve assignments/statuses, retain other errors, ignore responses after navigation/destruction, and keep interactions blocked through recovery. The backend contract is unchanged.
- **Verification**: 158 tests passed across the Équipe component and event-detail parent, including 18 new recovery cases; production build passed. Independent review findings addressed. Patrice verified the prepared two-tab scenario on his phone and explicitly accepted closure. Existing Material controls and layout are reused, with no checklist waiver.
- **Replay evidence**: Patrice's [recording](https://eu.posthog.com/project/193437/replay/home?sessionRecordingId=01a163d8-be3e-7feb-bb5b-4b0c4c7ba97d), release `2.6.3:c93d2c81`, shows Équipe GET 200 around 00:18, then three unlock conflicts at 01:46, 01:50 and 02:12 with no subsequent composition refresh. These refused requests did not perform an unlock. Nicolas's [later recording](https://eu.posthog.com/project/193437/replay/home?sessionRecordingId=01a16416-762e-7413-b635-ade2e3c4d720) starts at 16:49:16 Paris on the same event and shows publication of the spectacle, an already editable draft, then composition validation. The journal screenshot places validation at 16:50:03. The later replay does not contain the earlier unlock; the journal resolves that provenance.
- **Scope/limits**: Recovery is validated for this incident pattern. This does not add live synchronization or prevent concurrent edits. Production records were inspected through the provided replays and screenshots; no production data was modified.

### LIMIT-010 — Troupe hub navigation links depend on displayed content
- **Status**: Closed locally on 2026-10-22 under the approved member-troupe-navigation contract; Patrice accepted the mobile recipe. Not deployed.
- **Severity**: Low (alternative routes exist, but direct page navigation is conditional).
- **Affected area**: `apps/web/src/app/pages/troupe-hub/troupe-hub.html` and `season-hub-mini-chart.utils.ts`.
- **Observed behavior**: The selected season's "Voir tous les spectacles" link is rendered only with a nonempty upcoming-event teaser. "Voir toutes les stats" is inside `showSeasonMiniChart()`, whose chart builder returns null with fewer than three past events. Loading/error states can also hide these links. Selecting another season in the hub changes the dashboard rather than opening its workspace.
- **Implemented behavior**: A compact group directly below the selected season title exposes agenda and permitted statistics links independently of teaser/chart content. Season guest restrictions remain enforced.
- **Evidence/limits**: Template regression tests cover direct links without the mini-chart or upcoming teaser and during dashboard errors. Patrice confirmed human acceptance on 2026-10-22. Existing seasonal view controls and troupe breadcrumb are preserved.

### BUG-044 — Phone recovery fixture cannot always be restarted with another client open
- **ID**: BUG-044
- **Status**: Closed — repeated two-client checks pass; Patrice confirmed phone repeatability 2026-10-21; temporary fixture removed at closure
- **Severity**: Medium (blocks repeated human verification)
- **Affected area**: Temporary phone fixture reset dashboard at Tailscale :8443, service-worker cache reset.
- **Observed behavior**: Patrice reports that the scenario works only once. Three consecutive single-client cycles pass; keeping a second client open on B reproduces a timeout loading the reset A home. The old worker can remain associated with a live client while its caches are cleared.
- **Expected behavior**: Reset always starts a fresh A screen and permits another complete recovery, including when Chrome and the installed PWA remain open.
- **Notes/context**: Fix: test reset preserves worker registrations and caches needed by other live clients, restores server A, and bypasses worker navigation only for its initial test Home document. Three consecutive complete cycles pass with another B client left open. Keep this separate from production ChunkRecoveryService. Phone screenshot also requests primary-left / dismiss-right actions in one row; scoped dialog CSS and DOM order corrected. Actual dark-theme Chromium at 320px: primary width151px/height56px, dismiss width81px/height48px, same row, no overflow. Patrice confirmed repeatability on Android. Temporary fixture and phone access removed at closure.


### BUG-043 — Optional storage failure can prevent reload after PWA activation
- **ID**: BUG-043
- **Status**: Fixed locally — optional changelog storage isolated; post-activation reload regression passes; not deployed
- **Severity**: Medium (conditional mixed-version runtime after user-confirmed update)
- **Affected area**: `apps/web/src/app/core/pwa/pwa-update.service.ts`, `applyUpdate()`.
- **Observed behavior**: The method activates the worker version, writes the optional changelog flag to sessionStorage, then reloads. If the storage getter/setItem throws after successful activation, the catch clears refreshing without reloading, leaving old JavaScript running after the client-version switch.
- **Expected behavior**: Optional storage bookkeeping must not prevent full navigation after a successful activation; it should be isolated as best effort.
- **Verification (2026-10-21)**: Executed the exact existing applyUpdate method with activateUpdate resolving true and setItem throwing: activation happened, reload did not, refreshing became false. This is a deterministic method-level test, not a production frequency or browser reproduction.
- **Context**: See `pr-15-recovery-party-review.md`, R7. The ordinary update path keeps its existing activation policy with only the optional storage flag guarded; recovery uses a separate readiness-check/full-navigation path.

### BUG-040 — Stale client cannot load removed lazy chunks after deployment
- **ID**: BUG-040
- **Status**: Fixed locally — recovery verified; phone smoke accepted 2026-10-21; not deployed
- **Severity**: Medium (navigation can remain blocked until update/reload)
- **Affected area**: V2 static asset serving, router lazy imports and PWA client lifecycle.
- **Observed behavior**: [PR #15](https://github.com/plamarque/hatcast/pull/15), reviewed at `8740a147c63397623b5cc7bd3e2cadc1197491cb`, describes an old open client requesting removed hashed chunks and receiving HTML instead. Its one occurrence in 30 days is author-reported, not a fresh analytics measurement. Its blind reload did not establish coherent active-SW recovery. The replacement uses consent-only readiness checks and full navigation; six real-browser fixture cases, including a real active worker, pass locally.
- **Expected behavior**: Global generic update dialog after detected failure, explicit consent, ready-version check followed by full navigation when controlled, and exact destination restoration in web and installed PWA.
- **Notes/context**: A healthy SW prefetches old chunks, so controlled-client reproduction must include cache loss. Use this free ID instead of the PR's colliding BUG-038. See `spec-pr-15-stale-client-recovery.md` and supporting investigation/verification artifacts. Bootstrap-before-shell failures are outside modal reach. Accepted rare residual: NO_NEW_VERSION_DETECTED is broadcast to all worker clients; a simultaneous check against a different manifest can make an inconclusive local check appear known. A consented reload may then need another refresh. No cross-tab correlation is added for this low-impact case.

### BUG-041 — Manual PWA check does not request Angular application-version check
- **ID**: BUG-041
- **Status**: Open — pre-existing behavior identified during PR #15 investigation; not included as a general manual-check refactor
- **Severity**: Medium (manual update feedback may miss a deploy with unchanged worker script)
- **Affected area**: `apps/web/src/app/core/pwa/pwa-update.service.ts`, `checkForUpdatesManually()` and `pollForAppUpdate()`.
- **Observed behavior**: These methods call registration.update() and await VERSION_READY/waiting worker, but never call SwUpdate.checkForUpdate(). Updating the worker script is distinct from checking the Angular app manifest; deployment may change app chunks without changing the worker script.
- **Expected behavior**: An explicit application-update check requests Angular's application-version check and distinguishes no update from failure.
- **Evidence/limits**: Source inspection against baseline `3a0a08482a4e9d1961f9b2469123ffc874a685c5`, installed Angular 21.2.9 and official SwUpdate documentation. A recovery-specific API is planned; no standalone manual-check browser reproduction or fix is claimed.

### BUG-042 — Failed lazy analytics import can prevent application bootstrap
- **ID**: BUG-042
- **Status**: Open — pre-existing source-level finding; outside the post-bootstrap recovery scope
- **Severity**: Medium (conditional failure before recovery UI exists)
- **Affected area**: `apps/web/src/app/app.config.ts`, `core/analytics/product-analytics.service.ts` and `posthog-browser.client.ts`.
- **Observed behavior**: The app initializer awaits ProductAnalyticsService.bootstrap(); ensureInitialized() propagates rejection from the lazy posthog-js import when configured. A failed import can reject bootstrap before App and its recovery dialog exist.
- **Expected behavior**: A failed optional analytics initialization should not prevent the application shell from starting.
- **Evidence/limits**: Verified promise chain in the integration baseline; conditional on analytics being configured and the import failing. No production frequency or browser reproduction established. Record separately rather than claiming the recovery modal covers a shell that never starts.

### BUG-039 — PR #15 chunk recovery throws when storage access is denied
- **ID**: BUG-039
- **Status**: Open — review finding on PR #15 at `8740a147c63397623b5cc7bd3e2cadc1197491cb`; not a confirmed deployed defect
- **Severity**: Medium (navigation error handling fails under browser storage restrictions)
- **Affected area**: `apps/web/src/app/core/app/chunk-load-recovery.ts:22` and its registration in `app.config.ts` in [PR #15](https://github.com/plamarque/hatcast/pull/15).
- **Observed behavior (2026-10-21)**: The default argument `storage = sessionStorage` reads the browser property before the function body and its `try`. If that getter throws `SecurityError`, the router error handler throws instead of returning `false`, including for unrelated navigation errors. The existing unavailable-storage test only makes `getItem()` throw on an explicitly supplied object.
- **Expected behavior**: Classify the navigation error first, then resolve default browser storage inside the guarded block; denied storage access returns `false` without replacing the original error.
- **Verification**: Reproduced against the exact PR helper, transpiled with the installed TypeScript compiler: a throwing global `sessionStorage` getter escapes for both chunk and unrelated errors. Direct checks also verified first recovery, suppression inside the guard window, and handling of an injected `getItem()` failure. This is focused helper evidence, not browser or full-suite verification.
- **Additional PR review finding**: The PR assigns `BUG-038` to stale chunks, but the integration branch already assigns it to composition smoke retries below (commit `c70139a9`). Use a free identifier for the stale-chunk issue before integration; preserve the existing record.

### BUG-POSTHOG-002 — Production promotion capture fails its acceptance guard
- **ID**: BUG-POSTHOG-002
- **Status**: Closed locally (2026-10-23) — reviewed correction integrated into local v2; regression tests pass; corrected CI execution pending. Historical deployment workflows remain unchanged.
- **Recurrence (2026-10-23)**: Production 2.7.0 [workflow 39910450325](https://github.com/plamarque/hatcast/actions/runs/39910450325), commit `37e1bfd27c9107aaca3d44dd796255de1ed70187`: deploy succeeded; revision `hatcast-v2-00026-wn2` serves 100% of traffic. The PostHog job fails with the same acceptance-guard message. Public version 2.7.0 / production channel, health UP and PWA smoke passed in the historical release evidence. This observability failure did not undo deployment. No quota/billing/credential change or retry performed; the message alone does not prove quota exhaustion.
- **Severity**: Medium (release observability incomplete; deployment remains successful)
- **Affected area**: `scripts/v2/posthog-lifecycle-dashboard.mjs`, production workflow `posthog-lifecycle` job.
- **Observed behavior**: [Workflow 39130429450](https://github.com/plamarque/hatcast/actions/runs/39130429450), commit `a5fb7f487d73672a3388e4b32ef200c4f314d1aa`: deployment succeeded, revision `hatcast-v2-00024-5n9` serves 100% of traffic, but lifecycle synchronization failed with `PostHog promotion capture was not accepted without quota limits`. Overall workflow is red despite its successful deployment job. Read-only checks returned version 2.6.3, production channel, and health UP.
- **Expected behavior**: Promotion capture is accepted without quota limitation and lifecycle dashboard synchronization completes.
- **Notes/context**: The guard raises for either `status !== 1` or a nonempty `quota_limited` list; the redacted log does not distinguish those cases, so a quota exhaustion diagnosis is not established. Dashboard provisioning is not reached after this error. No retry, quota/billing change, credential change, or production rollback was performed. The prior staging E1 gate was green; user approved production using the existing human recipe and requested no repeat tests.
- **Established defect**: The guard requires numeric `1`, whereas the EU capture success contract returns the string `"Ok"` ([official response contract](https://posthog.com/docs/api#responses)). The [capture implementation](https://github.com/PostHog/posthog/blob/master/rust/capture/src/api.rs) derives Serde serialization for enum `CaptureResponseCode::Ok`: its Rust discriminant `= 1` does not make its JSON serialization numeric. Thus even an accepted, non-limited response is rejected before dashboard provisioning. HTTP success alone remains insufficient because quota-limited captures also return HTTP 200.
- **Remote evidence (read-only, 2026-10-23)**: In EU project `193437`, the SQL below returned exactly two rows: `2.7.0:20d972b0`, count `1`, first promotion `2026-10-23T06:20:55Z`; `2.6.3:c93d2c81`, count `1`, first promotion `2026-10-18T13:16:04Z`. The 2.7.0 timestamp equals the successful `deploy` job's completion in the saved `ci-final.json`. Both real promotion events were ingested despite failed observability jobs; no new capture was required. The existing lifecycle dashboard `1032942` also reads 2.7.0 as its latest release reference. GitHub production environment metadata confirms the three expected secrets exist (`HATCAST_POSTHOG_PROJECT_API_KEY`, `HATCAST_POSTHOG_PERSONAL_API_KEY`, `HATCAST_POSTHOG_PROJECT_ID`), with no project-ID variable override. Secret values were neither fetched nor logged; existence alone does not attest current private-key permissions.
- **Production identity cross-check (2026-10-23)**: A fresh read of `https://hatcast.app/version.txt` returns `2.7.0`, `Production build - 2026-10-23`, `Git: 20d972b0`. `parseRelease` therefore derives exactly the ingested reference `2.7.0:20d972b0`, not an RC version. Local tags `v2.7.0` and `v2.7.0-rc.2` both resolve to promotion commit `37e1bfd27c9107aaca3d44dd796255de1ed70187`; the event identity uses the embedded version-file Git field, not the tag commit SHA. Docker patches the channel line for production without changing this identity. No backfill is necessary for this release reference. This does not attest every client event or execution of the corrected synchronization job.
- **Correction**: Extract capture acceptance into `capturePromotion`; accept exact `"Ok"` and legacy numeric `1`, only with absent or empty-array quota metadata. Nonempty quota arrays, malformed quota metadata, unknown status, HTTP failure, invalid JSON and transport failure remain errors and stop provisioning. Diagnostics contain only HTTP code, a fixed status classification, and quota absence/invalidity/count; no raw body, status value, resource names, token or authentication headers. Payload identity, promotion date, ownership and deployment gates are unchanged.
- **Verification**: `node --test scripts/v2/posthog-lifecycle-dashboard.test.mjs` passes all 8 tests, including EU/legacy success, quota rejection, malformed replies, HTTP/JSON/transport errors, sensitive diagnostic redaction, and `--apply` ordering (provision after acceptance; no provisioning after rejection). Existing ownership/idempotent-provisioning and no-ingestion validation tests remain green. Manifest preview and `git diff --check` pass.
- **Limits / delivery**: The historical response bodies and quota fields were not recorded and cannot be reconstructed; do not claim a captured historical `quota_limited=[]` or a full billing audit. The protocol mismatch is established by the official contract/source and the real ingested release references. No isolated `--validate` run was needed: it would mutate managed dashboard objects and would not exercise capture. No remote mutation, event, workflow rerun, release/promotion script, tag, traffic change, credentials/permissions/billing change, or push was performed for this fix. Local integration into v2 was authorized separately at closure. Current private API access and end-to-end success of the corrected CI job remain unverified. Historical reports under `/private/tmp/hatcast-2.7.0-prod-proof/` were read only and are not evidence that this correction has shipped.

Read-only diagnostic query (no People fields, distinct IDs or raw properties):

```sql
SELECT properties.release_id AS release_id, count() AS occurrences,
       min(timestamp) AS first_promoted_at
FROM events WHERE event = 'hatcast_release_promoted'
GROUP BY release_id ORDER BY first_promoted_at DESC LIMIT 10
```

### BUG-038 — Composition smoke tests intermittently require retry

[Préproduction 2.16.0 RC3](https://github.com/plamarque/hatcast/actions/runs/52566724967) — RC3 : E1-ORG-001–002 dépasse 60 s puis réussit en 41,2 s. Aucune cause confirmée pour cette tentative.
- **ID**: BUG-038
- **Status**: Open — observed during v2.6.3-rc.2 validation; cause not established
- **Severity**: Medium (smoke reliability; no confirmed production defect)
- **Affected area**: `apps/web/e2e/e1/orga-composition.desktop.spec.ts` and `apps/web/e2e/draw-formula-choice.spec.ts`.
- **Observed behavior (2026-10-18)**: [RC2 workflow 39105565455](https://github.com/plamarque/hatcast/actions/runs/39105565455), commit `a5fb7f487d73672a3388e4b32ef200c4f314d1aa`: E1-ORG-001–002 first failed waiting for the dialog after publication (15 s); E2E-WD-05 first failed pool preview with HTTP 400 `Rôle inconnu pour cet événement`. Both passed on automatic retry. Final local-profile CI smoke: 92 passed, 2 flaky, 4 skipped; job succeeded. This is not evidence of a clean first-attempt run.
- **Expected behavior**: Composition smoke journeys pass without retry, with deterministic fixture state and assertions aligned to supported behavior.
- **Audit follow-up (2026-10-23)**: [RC workflow 39899222776](https://github.com/plamarque/hatcast/actions/runs/39899222776) again reports E1-ORG-001–002 passing only on retry after a missing publication dialog; final T1 result is 99 passed, 1 flaky, 4 skipped. This recurrence does not establish a production defect or the root cause.
- **2.9.0 preflight**: E1-ORG-001–002 failed twice in the local staging gate. The helper now selects the exact composition action within its toolbar. The targeted project passed on retry, so the intermittent missing dialog remains open.
- **2.9.0 trace**: With two workers, the draw returned 200 and validation returned 409 (`Aucune composition à valider`). E1 projects reset the same fixture and can delete the composition between those calls. Playwright now runs the shared fixtures in one worker.
- **Notes/context**: Local preflight passed 94 tests with four skips. The separate deployed-staging E1 gate passed 34 tests with two skips, without reported retries. No tests were disabled or changed for these observations. Investigation and any fix remain separate from the API fixture correction; the production promotion and human staging smoke are not authorized by these green automated jobs.

### BUG-037 — API regression fixtures assume unsynchronized shared memberships
- **ID**: BUG-037
- **Status**: Fixed locally — complete regression and independent review verified; integration pending
- **Severity**: Medium (API regression suite fails; no production behavior change)
- **Affected area**: Agenda, inbox, member glance/profile, audit, availability, lifecycle integration tests and member statistics unit fixtures.
- **Observed behavior**: The v2.6.3 lineage full API run reports 1189 tests, 37 failures and five environment-specific skips (GitHub runs 39100395161 and 38815714661; reproduced locally). Nine affected classes report 102 tests and 32 failures when run together; lifecycle passes 7/7 in isolation.
- **Cause**: Shared seed memberships now synchronize participants after BUG-033, adding projection scopes and duplicate participant setup. Lifecycle conversion payloads omit active seasons created by other classes sharing H2. Three statistics fixtures omit required role counts, so CN-1 correctly excludes their assignments. The remaining performance failure is tracked as BUG-029.
- **Expected behavior**: Explicit isolated troupe/season fixtures preserve automatic synchronization, exact business assertions, and valid required-slot indices; all enabled tests pass in both targeted and complete runs.
- **Fix**: Test-owned troupe/season scopes, reuse of synchronized audit participants, explicit legacy unsynchronized summary precondition, and required role-slot needs. Production code, seeds, migrations and CI gates are unchanged; business expectations are preserved and selected response assertions strengthened.
- **Verification (2026-10-18)**: JDK 21, nine affected classes: 102 tests, zero failures/errors/skips. Each of the nine classes also passed in its own Gradle invocation after review patches. Final complete `./gradlew test --no-daemon`: 1189 tests across 170 classes, zero failures/errors, five unchanged environment-specific skips (two Neon agenda and three Neon composition performance tests), BUILD SUCCESSFUL in 5m 27s. `git diff --check` passes. Three independent review lenses completed; all retained findings resolved, nothing deferred. Integration remains pending.

#### Initial release investigation (before the fixture correction)

- **Status:** Open — qualified during the v2.6.3 staging release on 2026-10-18; release validation blocked pending test remediation or explicit disposition.
- **Severity:** High for release validation; production impact not established.
- **Affected area:** `services/api` full Gradle test suite on GitHub Actions.
- **Observed behavior:** [Run 39100395161](https://github.com/plamarque/hatcast/actions/runs/39100395161), commit `d7dc3c15`, reports 1189 tests completed, 37 failed, 5 skipped. Failures span agenda (including performance), audit, availability summary, inbox, member profile/season glance, composition statistics and membership lifecycle tests. Local Playwright T1 passed separately (94 passed, 4 skipped), as did the staging workflow's E2E step.
- **Expected behavior:** The API regression suite passes or each failing case has an explicitly qualified disposition before production promotion.
- **Investigation (2026-10-18):** The same 37 named failures already occur in [run 38815714661](https://github.com/plamarque/hatcast/actions/runs/38815714661), commit `b39ccfc5`, which is an ancestor of `v2.6.2-rc.1`. [Run 38422699386](https://github.com/plamarque/hatcast/actions/runs/38422699386) on 2026-10-13 already reports the three statistics failures plus the agenda performance fixture failure. These are not newly introduced by the v2.6.3 delta.
- **Reproduction:** Current `v2` full `./gradlew test --no-daemon`: 1189 tests, 37 failures, 5 skipped (5m02s). Running only the nine affected classes: 102 tests, 32 failures; all seven membership lifecycle tests pass in that targeted run. Full-run report: `services/api/build/reports/tests/test/index.html`.
- **Qualified causes:**
  - **28 failures — membership fixture assumptions:** `0eaa9238` (BUG-033) synchronizes self-joined/added members across the troupe's seasons. Helpers join the shared seed troupe but expect an empty or narrowly scoped agenda/inbox/profile. The actual responses contain seed and other test seasons. Audit setup attempts to add an already-synchronized participant (409, "Un participant avec ce nom existe déjà dans la saison."). Availability's read-only test fails its setup precondition before the GET because joining has already created the participant. Breakdown: agenda 15, inbox 9, audit 1, availability 1, season glance 1, member profile 1.
  - **3 failures — statistics fixtures omit required slots:** `b9b0b17c` filters slots with `isRequiredBy(event.roleSlots)` as required by CN-1. The failing unit fixtures construct events with default empty `roleSlots`, then assign slots (index 1) and expect them to count. The resulting null/neutral output follows the required-position rule; the fixtures need explicit matching needs and valid indices.
  - **1 failure — date-dependent performance fixture:** BUG-029 reproduced: the seed now contains 18 upcoming events while the test requires at least 20. It fails before the latency assertion; no performance regression is established.
  - **5 failures — shared database / execution-order dependency:** Membership lifecycle tests pass in the targeted run but fail in the full suite with HTTP 400, "Choisissez pour chaque saison active : externe saison ou retrait du roster." Their conversion payload accounts only for the locally created seasons, while synchronized memberships include additional active seasons in the shared `jdbc:h2:mem:hatcast_test` database. This is related to the isolation concern in LIMIT-002, with a distinct observed symptom.
- **Proposed remediation:** Isolate fixture troupes/seasons and database state, update setup to explicitly create the intended membership/roster scope, provide required-slot needs in the statistics fixtures, and generate a date-independent future-event set for the performance test. Preserve the business rules and assertions; do not waive or disable tests. No test or production implementation changed during this investigation.
- **Notes/context:** The CI result arrived after `v2.6.3-rc.1` was pushed (`c2a6a4c2`) and its artifacts synchronized to `v2` (`fa1a27b2`). No production promotion was performed. Do not infer runtime regression or waive the failures from green E2E alone.
- **RC operational evidence:** [Run 39100935125](https://github.com/plamarque/hatcast/actions/runs/39100935125) completed successfully: staging E2E 93 passed / 4 skipped, Cloud Run revision `hatcast-v2-staging-00123-nz4` serving 100% traffic, E1 preprod 33 passed / 2 skipped. The staging `version.txt` reports `2.6.3`. Automated gates do not replace human staging smoke or disposition of the API failures.

### BUG-BMAD-002 — Sprint tracker timestamp rejected by BMAD validator

- **Status:** Open
- **Severity:** Low
- **Affected area:** `sprint-status.yaml` and `bmad-sprint-planning` validation.
- **Observed behavior:** On 2026-10-30, `sprint_plan.py validate` returned `valid: false` because `last_updated` is `2026-10-30T00:31:05+01:00` while the validator expects `%m-%d-%Y %H:%M`.
- **Expected behavior:** The tracker produced by the supported controller and its validator agree on the timestamp format.
- **Notes/context:** Validation was read-only. The tracker was not edited or regenerated; the source of the format mismatch has not been investigated.

### BUG-BMAD-001 — Sprint controller disagrees with registered ASCII story keys

- **Status:** Open; explicit PO exception for the targeted 11.5 closure only (2026-10-18).
- **Severity:** Low (local tracking tooling).
- **Affected area:** BMad `sprint_plan.py generate --set` and `story-status-sync.py` key compatibility.
- **Observed behavior:** The registered `11-5-observabilite-installation-pwa-posthog` key is rejected by the sprint generator, which derives `11-5-observabilité-installation-pwa-posthog` from the canonical heading. The additive registration controller cannot change statuses.
- **Expected behavior:** Registered story keys can be updated without replacing historical entries or regenerating unrelated tracking state.
- **Notes/context:** The PO explicitly authorized correcting only the existing ASCII 11.5 entry to `done`. The controller itself is unchanged; the exception does not authorize future manual tracker changes.

### BUG-036 — Incomplete organizer analytics at composition boundaries

- **Status:** Fixed in Story 11.4; automated verification and human local smoke passed. Live PostHog delivery remains a post-deployment check.
- **Severity:** Medium (product observability).
- **Affected area:** V2 organizer composition and announcement analytics.
- **Observed behavior:** Direct Équipe bootstrap could omit workspace entry; animated draws could omit a persisted success; closing an announcement after choosing a channel could record an abandonment. Storage denial and cross-account dedupe could also lose or duplicate entries.
- **Expected behavior:** Count actual workspace entries once per event/session, confirmed mutations independently of animation, and dismissal only without a channel choice.
- **Fix:** Shared workspace capture boundary, API-success draw capture, explicit bounded announcement choices, storage fallback/session reset, allow-listed payload projection and caller regression tests. Operator funnels exclude refused outcomes and hold event context constant.

Entries below preserve the original evidence. A `Fixed` status means history,
not active work; items listed in the two sections above remain actionable.

### BUG-POSTHOG-001 — Lifecycle provisioning sends a scalar dashboard filter

- **ID**: BUG-POSTHOG-001
- **Status**: Fixed — regression passed and real CI validation succeeded on 2026-10-18
- **Severity**: Medium (lifecycle dashboard provisioning stops before insights are created)
- **Affected area**: `scripts/v2/posthog-lifecycle-dashboard.mjs`, manual PostHog CI validation.
- **Observed behavior**: CI run `39099092816`, attempt 2, reached PostHog but `GET /insights/?dashboards=<id>` returned HTTP 500.
- **Expected behavior**: List the owned dashboard's insights using the API's JSON-encoded array parameter.
- **Cause**: Official PostHog Insights code JSON-decodes `dashboards` and iterates dashboard IDs; a scalar number is not iterable.
- **Fix**: Send URL-encoded `[dashboard_id]` and assert that exact decoded array in the provisioning regression.
- **Notes/context**: No deployment or release-promotion event was sent. The temporary GitHub production branch exception was removed after the failed run. The dashboard itself may have been created before the list failure; the next attempt finds it by its ownership marker.
- **Verification**: Corrected commit `83bf536b`, CI run `39099343937`: all six owned insights computed successfully; lifecycle dashboard `1032942`. The temporary branch exception was removed after success and the original `v*` tag-only environment policy was verified restored.

### BUG-035 — Organiser view does not restore the selected participant's availability checks
- **ID**: BUG-035
- **Status**: Open — reported from replay; not reproduced by the focused regression test on the current checkout
- **Severity**: Medium (an organiser can mistake an already-recorded response for an unanswered one)
- **Affected area**: V2 event-detail **Dispos** tab, `EventDisposTab` / `AvailabilityPoll` subject switch.
- **Observed behavior**: An organiser opens **Dispos**, selects another participant, and their already-recorded availability checks appear unloaded.
- **Expected behavior**: Switching the subject must immediately render the selected participant's persisted status and every selected role; it must not inherit the previous participant's state or show an empty response.
- **Code evidence / current hypothesis**: The current path carries `SummaryParticipant.status` and `roleKeys` from the availability summary into `AvailabilityPoll`; `isRoleChecked()` derives each check from that selected subject. The regression now drives the organizer subject selector to a participant with two saved roles and asserts both are checked, an unsaved role remains unchecked, and neither self nor proxy availability API is written. It passes on the current checkout. No root cause is established; the replay may involve production data, a different deployed revision, or another interaction sequence.
- **Repro to complete**: Repeat the focused scenario against the replay's deployed revision and original event data. Capture the event id, participant id, stored response, and screen/replay timestamp if it fails.

### BUG-034 — Availability comments are persisted but unavailable to organisers outside the selected poll subject
- **ID**: BUG-034
- **Status**: Fixed — integrated in `v2` by `478a51f9`; included in tag `v2.6.3`.
- **Severity**: Medium (information entered by a participant cannot inform composition)
- **Affected area**: V2 availability summary, **Dispos** tab and composition workspace.
- **Observed behavior**: A participant can save an availability comment, but an organiser cannot see it while composing the team. In **Dispos**, it is only displayed in the editable/read-only comment field for the single participant selected in the subject picker; opening a candidate/name or filtering a member does not surface it.
- **Expected behavior**: An organiser can consult a participant's saved availability comment from the availability and composition decision paths, without editing that response.
- **Cause**: The API persists and returns `SummaryParticipant.comment`, and the Dispos subject poll binds it to the selected person's textarea. No candidate list, availability pool, composition slot/picker, or participant filter renders this field.
- **Verification**: `apps/web` focused `event-dispos-tab` + `availability-poll` tests: 34/34 passed on 2026-10-17. This verifies the existing poll behavior, not the missing organiser presentation.
- **Fix evidence**: The completed `spec-bug-034-organizer-availability-comments.md` records targeted API and Angular tests and an accepted local human smoke. The candidate picker now displays `availabilityComment` and the availability selector indicates comments. Deployment currently serving this change was not checked.

### BUG-033 — Une adhésion active peut manquer du roster de saison

- **ID**: BUG-033
- **Status**: Fixed locally — targeted verification passed; production data repair pending explicit approval
- **Severity**: High (le membre peut ne plus voir les spectacles auxquels son adhésion de troupe lui donne accès)
- **Affected area**: V2 membership lifecycle and season participant synchronization (`TroupeMembershipService`, CSV member import).
- **Observed behavior**: Un membre ajouté par l'administration, importé par CSV, ou rejoignant une troupe ouverte pouvait avoir une adhésion `ACTIVE` sans ligne `season_participants`. Les projections Accueil / agenda s'appuient sur cette ligne et pouvaient donc n'afficher que les spectacles d'une autre troupe, par exemple la troupe démo.
- **Expected behavior**: Toute création ou réactivation d'adhésion membre active synchronise le roster de toutes les saisons de la troupe. Les retraits CSV inactivent aussi ces participations sans écraser un retrait explicite par l'administration de saison.
- **Cause**: Les chemins de création d'adhésion directe, d'import CSV et de self-join ne déclenchaient pas tous `SeasonParticipantMembershipSync`; seule une partie des réactivations était synchronisée.
- **Fix**: Le correctif appelle la synchronisation centrale après chaque création/réactivation concernée et couvre les transitions CSV active/inactive ainsi que self-join. Un ré-ajout administratif ou une ligne CSV inchangée guérit aussi une participation manquante, sans réactiver un retrait explicite de saison.
- **Notes/context**: Le code empêche une nouvelle dérive. Les adhésions créées avant son déploiement nécessitent un diagnostic de production en lecture seule puis une autorisation explicite avant toute réparation des données existantes.

### BUG-032 — Équipe mobile : le rôle masque les noms

- **ID**: BUG-032
- **Status**: Fixed (2026-10-14)
- **Severity**: Medium (la composition reste visible, mais les personnes assignées ne sont plus identifiables sur un téléphone étroit)
- **Affected area**: V2 `apps/web` — onglet Équipe, lignes de créneaux de composition.
- **Observed behavior**: À largeur mobile, la colonne fixe du rôle et son libellé occupaient assez de place pour tronquer, voire masquer visuellement, le nom de la personne assignée.
- **Expected behavior**: À `≤ 480 px`, chaque rôle reste identifiable par son emoji, tandis que le nom de la personne conserve l'espace horizontal prioritaire. Les libellés complets restent affichés au-delà de ce breakpoint.
- **Fix**: La colonne de rôle passe de `7.5rem` à `2.75rem` sur mobile, et le chip Équipe n'affiche que son emoji ; les actions et la grille existantes sont inchangées.
- **Notes/context**: Signalé avec la capture de l'onglet Équipe sur iPhone. Le contrôle de pool interactif conserve son `aria-label` complet.

### BUG-031 — « Annuler » dans Format et besoins vide les besoins

- **ID**: BUG-031
- **Status**: Fixed — `20aee054` intégré dans `v2`, inclus dans le tag `v2.6.1`.
- **Severity**: High (une action ponctuelle peut masquer toute une équipe déjà composée)
- **Affected area**: V2 « Format et besoins » (`EventTypeRolesDialog` / `PATCH events.roleSlots`) et projection Équipe.
- **Observed behavior**: Sur « Spectacle Long format Microphone », Nicolas a indiqué avoir voulu retirer uniquement le rôle Bénévole. Après avoir ouvert « Format et besoins », le bouton de pied de modale `Annuler` a persisté tous les effectifs à zéro ; l'onglet Équipe ne projette alors plus aucun créneau requis, bien que les affectations stockées existent encore. Un incident analogue a été signalé le 2026-10-12 pour « Apérock café ».
- **Expected behavior**: `Annuler` doit fermer sans émettre aucun PATCH. Réduire ou retirer un rôle ne doit pas effacer silencieusement les besoins restants ni rendre invisible une équipe constituée.
- **Cause confirmée**: L'attribut nu `mat-dialog-close` transmet la chaîne vide (`""`) au vrai clic Angular Material, et non `undefined`. `EventInfosTab.openTypeRolesDialog` ignore uniquement `undefined` : il appelle donc `persistTypeRoles("")`. À l'exécution, `result.templateType` et `result.roleSlots` sont alors `undefined`; `normalizeRoleSlots(undefined)` produit une map complète de zéros. `JSON.stringify` omet `templateType` mais envoie `roleSlots` à zéro. Le serveur accepte ce remplacement complet et persiste ces zéros. La re-sélection du format n'est pas nécessaire à l'incident, même si elle fait partie du parcours observé.
- **Reproduction vérifiée**: Le test temporaire a cliqué le vrai bouton `button[mat-dialog-close]` dans le dialogue Angular : `MatDialogRef.close` a reçu `""` (et non `undefined`). La chaîne client puis serveur ci-dessus a été vérifiée dans le code. Le test était volontairement rouge contre l'attendu fonctionnel et a été retiré après diagnostic pour ne pas laisser la branche en échec.
- **Notes/context**: Les événements de type sondage / personnalisé peuvent légitimement ne pas nécessiter de rôle : le correctif ne doit donc pas interdire globalement la valeur vide. Il doit distinguer explicitement une fermeture sans résultat d'une sauvegarde. CN-1 conserve désormais les créneaux affectés hors besoins pour les organisateurs, mais ne prévient pas l'écriture vide et ne les réaffiche pas encore dans l'UI. Voir aussi le chat Codex `01a130ec-46cd-7c60-b532-7634e1c5cfd4`.
- **Fix evidence**: La spec `spec-bug-031-cancel-role-slots.md` est terminée et rapporte les tests ciblés. Le bouton renvoie explicitement `undefined` ; le parcours actuel dans Équipe ignore une fermeture sans résultat. La révision actuellement servie n'a pas été vérifiée.

### BUG-030 — Seed login via MagicDNS is rejected by offline CORS

- **ID**: BUG-030
- **Status**: Fixed
- **Severity**: Medium
- **Affected area**: Offline local development — `SecurityConfig`, `application-offline.yml`
- **Observed behavior**: A seed member connecting from a phone through `https://<machine>.ts.net:4200` receives the generic 403 message « Ce compte n’est pas autorisé à accéder à HatCast », although the same token succeeds without an `Origin` header.
- **Cause**: The Angular proxy forwards the MagicDNS `Origin`; the offline CORS configuration allowed only localhost origins, so Spring rejected the request before seed authentication.
- **Fix**: Offline configuration now permits the scoped MagicDNS development origin pattern `https://*.ts.net:4200`.

### BUG-029 — Agenda performance fixture has too few future events
- **ID**: BUG-029
- **Status**: Fixed locally — complete regression and independent review verified; integration pending
- **Severity**: Low (blocks a complete local API regression run, not runtime behavior)
- **Affected area**: `UserAgendaPerformanceIntegrationTest` seeded agenda fixture.
- **Observed behavior**: On 2026-10-12, `./gradlew test` fails before the performance assertion because the fixture exposes 19 upcoming events while the test requires at least 20.
- **Expected behavior**: The test fixture remains date-independent and supplies the documented minimum of 20 future events.
- **Repro**: Run `./gradlew test` in `services/api`; `UserAgendaPerformanceIntegrationTest` fails with `content.length=19`.
- **Notes/context**: Found while verifying CN-1. CN-1 targeted API/domain tests pass; this failure is unrelated to the reconciliation contract.
- **Follow-up evidence (2026-10-18)**: The fixed calendar exposes only 18 upcoming events. Replaced the shared seed dependency with a dedicated troupe, season, 24 published shows relative to execution time, 24 roster participants, 576 availability rows and 72 required composition slots. The existing >=20 result assertion and p95 <=500 ms threshold remain unchanged and pass in the targeted run and complete 1189-test regression (zero failures, five unchanged skips).
- **Review follow-up**: Warmup now checks returned fixture IDs, actual available status, composed/pending versus collecting projections. This exposed and corrected the linked member's fixture availability subject (`user_id`, not `season_participant_id`), while guest responses retain participant subjects. Final standalone performance test and complete regression pass with these assertions.

### BUG-028 — Mobile troupe hub season chart stacks month columns vertically
- **ID**: BUG-028
- **Status**: Fixed — `aa89f644` integrated in `v2`; included in tag `v2.6.0`.
- **Severity**: Medium (collective season overview is not usable on narrow mobile viewports)
- **Affected area**: V2 `troupe-hub` season mini-chart (`/troupes/:slug`).
- **Observed behavior**: On a narrow Android viewport, the mini-chart shown for La Malice renders month columns one below another. The chart becomes taller than the viewport and visually continues behind the fixed member navigation.
- **Expected behavior**: Months form a horizontal timeline inside the season-card chart; event blocks for each month stack vertically, and any extra width scrolls horizontally inside the chart. The final chart CTA must remain reachable above the member navigation.
- **Cause**: `troupe-hub.html` renders `.member-profile__chart-month` elements directly in the chart container, omitting `.member-profile__chart-timeline` and `.member-profile__chart-months`. The shared chart SCSS applies its horizontal flex layout only to the omitted months wrapper.
- **Repro**: On staging, sign in to a member account and open `/troupes/la-malice` on a narrow Android viewport with at least three past events in the selected season.
- **Notes/context**: The fixed bottom navigation is not established as causal: `member-shell.scss` already reserves its height plus safe-area. The corrective mobile E2E will verify CTA reachability before any shell/navigation change is considered. UX spec `ux-design-hub-mini-chart-17-44.md` MC10 requires horizontal in-card scrolling.
- **Fix evidence**: The current template contains the timeline and months wrappers; the correction includes component and mobile E2E coverage. The currently served revision was not checked.

### BUG-027 — Review controller dirties its own checkout
- **ID**: BUG-027
- **Status**: Fixed locally — regression coverage added; review pending
- **Severity**: High (blocks recording a delivery decision)
- **Affected area**: `scripts/v2/github_review_decision_controller.py`.
- **Observed behavior**: Running the controller can create `scripts/v2/__pycache__/` while it imports its validator. Its own clean-`v2` precondition then fails, and it emits only the generic `review controller unavailable` result before recording any GitHub decision.
- **Expected behavior**: The controller must leave the checkout unchanged while it snapshots and validates a PR; a clean checkout must remain eligible for a decision.
- **Cause**: Python bytecode writing was enabled before importing `validate_pr_preflight`.
- **Repro**: From a clean `v2` checkout, run the controller `record` command for an open eligible PR.
- **Notes/context**: The regression test copies the controller into its checked Git fixture and asserts both that no `__pycache__` is created and that `git status --porcelain` stays empty.

### BUG-026 — Human smoke handoff times out while Angular is compiling
- **ID**: BUG-026
- **Status**: Fixed locally — hermetic handoff coverage passed; live smoke rerun pending
- **Severity**: High (blocks the required human smoke handoff)
- **Affected area**: `scripts/v2/story-human-smoke-handoff.sh` startup wait and diagnostics.
- **Observed behavior**: The handoff records no usable URL because its endpoint wait ends before the Angular development server is ready on a cold start. The owned API can already be healthy on 8080 while `ng serve` is still compiling. The controller redirects the owned `start-dev.sh` output to `/dev/null`, leaving no startup reason in the handoff result.
- **Expected behavior**: The handoff waits for the bounded normal cold-start window, distinguishes an in-progress front build from a failed process, and retains a redacted diagnostic reference when startup fails.
- **Repro**: From a ready 21.4 unit with free 8080/4200, run `story-human-smoke-handoff.sh start --guide docs/v2/smoke/21-4-login-page.json`. In the observed run, 8080 was listening while the handoff had already failed and the Angular endpoint was still unavailable.
- **Notes/context**: The owned smoke group was stopped cleanly; no unrelated process was stopped. The handoff now allows a bounded 180-second cold-start window (maximum 300 seconds when overridden). Three older `start-dev.sh` processes in temporary test fixtures were observed separately and were left untouched.

### BUG-025 — Mes Stats defaults to a prior active season
- **ID**: BUG-025
- **Status**: Fixed locally — targeted verification passed; review pending
- **Severity**: High
- **Affected area**: V2 member season glance API and the “Mes Stats” page default scope.
- **Observed behavior**: With multiple active eligible seasons and no explicit season filter, “Mes Stats” can render the previous season by default. When the API resolves any default season, the page leaves its filter signals unset, so it displays “Toutes les…” rather than the actual displayed scope.
- **Expected behavior**: The default scope is the newest active eligible season and the filter visibly identifies that returned troupe and season; an explicit season filter remains authoritative.
- **Cause**: `MemberSeasonGlanceService.selectPrimarySeason` uses `maxWith` with descending start-date and update-date comparators. Under `maxWith`, that ordering selects the older date when candidates have the same active state. `MemberSeasonGlance` does not hydrate its unset filter signals from the API's `resolvedSeasonId` and `troupeId`.
- **Repro**: A member participates in active seasons beginning 2025-09-01 and 2026-09-01, then opens `/membre/{userSlug}` without a season query parameter.
- **Notes/context**: The client correctly leaves an unset default to server-side resolution. The correction retains one-season aggregation and access checks, hydrates the existing filter from the returned scope, and is covered by focused backend (4 tests) and web (8 tests) suites.

### BUG-022 — Aperçu des relances : éligibilité email sans préférence
- **ID**: BUG-022
- **Status**: Fixed (2026-09-17)
- **Severity**: Medium
- **Affected area**: `ShareRecipientsService.buildResponse`, GET `share-recipients` et compteurs du POST `share-recipients/notify`.
- **Observed behavior**: `channels.email.eligible` dépend uniquement de la présence d'une adresse participant. La préférence email de la catégorie `AVAILABILITY_REQUEST` n'est pas consultée dans cet aperçu, alors que le dispatcher vérifie les préférences pour les utilisateurs liés. `notifiableCount` peut donc inclure des personnes qui ont désactivé ce canal ; le POST reprend ce nombre comme `notifiedCount`, sans preuve de livraison.
- **Expected behavior**: Un aperçu destiné à confirmer un envoi doit refléter les règles effectives de sélection et de canal ; distinguer demande acceptée et livraison constatée.
- **Notes/context**: Corrigé par la relance avec confirmation : l’aperçu et le POST utilisent désormais le compte lié, ses préférences de disponibilité et les canaux réellement disponibles. Les changements entre aperçu et confirmation produisent un conflit sans envoi.

### BUG-023 — Home can retain a stale badge after saved response
- **ID**: BUG-023
- **Status**: Open — found during BUG-024 review; outside volunteer-rule scope
- **Severity**: Medium
- **Affected area**: V2 `member-home-todo.ts` availability/participation actions.
- **Observed behavior**: Code review shows `openAvailability` and `openParticipation` discard the returned updated item and only reload inbox. If that refresh fails after a successful save, `fetchInbox` retains the previously loaded card.
- **Expected behavior**: Keep the successful saved result visible even if the subsequent inbox refresh fails.
- **Evidence**: `member-home-todo.ts:309-314` and its `fetchInbox` loaded-error path. This behavior exists in the incorporated BUG-021 dependency before the volunteer correction; no live production reproduction claimed.

### BUG-024 — Available participants can opt out of volunteer availability
- **ID**: BUG-024
- **Status**: Fixed locally — verification recorded; pending human smoke and integration
- **Severity**: Medium
- **Affected area**: V2 availability dialog/form, availability poll, shared role rules and self/proxy availability API.
- **Observed behavior**: The tested dialog starts an available draft without selected roles. Selecting player adds volunteer and displays a player-specific explanatory paragraph. Volunteer can then be unchecked and saved. Other roles do not trigger the rule. The screenshot matches the checkbox dialog in the BUG-021 worktree, not the current integration baseline.
- **Expected behavior**: User requests volunteer to be selected and non-removable as soon as availability is selected, with all other roles optional and volunteer-only availability allowed. Explain the rule beside the volunteer control with touch/keyboard-accessible help, replacing the player-specific paragraph. User confirmed on 2026-09-17: apply this rule only when volunteer is offered by the event; never add it to events that exclude it.
- **Cause**: `AvailabilityForm` and `AvailabilityPoll` retain explicit volunteer opt-out state. Both TypeScript and Kotlin normalizers only add volunteer for player when volunteer slots are positive; the API accepts `applyVolunteerRule=false`. This implements the former PRD FR16 opt-out contract, which the user now requests to replace.
- **Repro**: Open own availability for an event offering player and volunteer → select Dispo → select player → uncheck volunteer → save.
- **Notes/context**: Preserve BUG-021 checkbox/unified-save changes at commit `531256812b212a3145085236302169b857daf924`. Historical empty-role availability has wildcard candidacy semantics; no bulk migration or silent read-time narrowing is authorized. Correction adds mandatory offered volunteer to available writes and explicit drafts; verification recorded in the BUG-024 implementation report.

### BUG-021 — Agenda : rôles sélectionnés peu lisibles et sauvegarde distincte
- **ID**: BUG-021
- **Status**: Correctif implémenté et vérifié (API 29/29, E2E 10/10), revue et validation humaine restantes — cause de l’affectation DJ non établie
- **Severity**: Medium
- **Affected area**: V2 `AvailabilityDialog`, `AvailabilityForm`, `RoleToggleChipSet` ; agendas personnel et saison.
- **Observed behavior**: Retour transmis le 2026-09-17 : un membre souhaitait être comédien pour CCAS mais rapporte une affectation DJ. La capture montre la modale « Disponibilité de … » au-dessus de « Mon agenda », avec Comédien·ne rempli et DJ/MC en contour. Le code utilise `[highlighted]` sans coche visible ; les rôles restent un brouillon jusqu'au bouton « Enregistrer rôles et commentaire », placé après le commentaire dans le contenu défilant. « Fermer » ferme sans sauvegarder ce brouillon ni avertir. Le statut Dispo, lui, est enregistré immédiatement.
- **Expected behavior**: Rendre sans ambiguïté les rôles choisis et leur état d'enregistrement ; éviter qu'une fermeture soit comprise comme une validation. Solution autorisée : cases à cocher, validation groupée explicite, annulation du brouillon et rôle requis pour les nouvelles écritures disponibles proposant des rôles.
- **Correction**: Carte/actions partagées Accueil et agenda ; formulaire à brouillon, cases explicites, footer Enregistrer persistant ; annulation sans résultat ; échec conservant le brouillon. API self/proxy : rôle normalisé obligatoire si proposé, avant mutation. Historique vide préservé.
- **Repro initiale**: Mon agenda → badge personnel de disponibilité d'un spectacle pour lequel le membre actif n'est pas dans l'équipe et n'a pas un état de retrait → Dispo → modifier un rôle → Fermer sans utiliser le bouton d'enregistrement. Le clic sur le titre ouvre le détail spectacle, dont l'onglet Dispos utilise un sondage différent avec sauvegarde au clic sur les rôles.
- **Notes/context**: Parcours identifié dans le code local (`user-agenda.ts`, `open-agenda-availability-dialog.ts`, `availability-form.ts`, `availability-dialog.ts`), également appelé par `season-home.ts`. Pas de distinction administrateur/membre pour choisir la modale personnelle. Sur la capture, le rendu indique Comédien·ne sélectionné dans le formulaire, sans preuve de sauvegarde. Ni historique serveur de CCAS ni reproduction en production : aucune inversion DJ/comédien ou cause d'affectation n'est démontrée. Préserver la distinction disponibilité déclarée / affectation dans l'équipe.

- **Human smoke follow-up (2026-09-17)**: Initial single-column square checkboxes required excessive scrolling on a six-role match; errors appeared below the scroll. Changed to the poll's round multiple-selection checkmarks in two columns, with errors replacing the fixed-footer dirty hint. Verified visually in the local Chrome match dialog and with 27 targeted tests; full E2E rerun pending after this visual adjustment.

### BUG-020 — Relance dispos hidden until Dispos tab is opened
- **ID**: BUG-020
- **Status**: Fixed (2026-09-16)
- **Severity**: Medium (orga cannot relance from Infos)
- **Affected area**: Event detail gear menu — `event-detail` `canRelanceDispos` + PERF-03 tab-gated `availability/summary`
- **Observed behavior**: On Infos, gear shows Modifier / Annoncer / Participants / Désactiver. **Relance dispos** appears only after visiting the Dispos tab (summary then loaded).
- **Expected behavior**: Story **6.10c** AC1 — Relance dispos visible on every event-detail tab when published + `canManageComposition` + ≥1 unknown, without requiring a prior Dispos visit.
- **Cause**: PERF-03 gated summary load to Dispos; menu visibility required `disposSummary()`.
- **Fix**: Event page BFF `hasUnknownAvailability` on all tabs (no full summary on Infos); menu uses that flag until a live summary is present.
- **Repro**: Published event with unanswered members → Infos → gear (2026-09-16, Apérock café).

### BUG-019 — Dispos « Pas disponible » : dépliage vide (noms invisibles)
- **ID**: BUG-019
- **Status**: Fixed (2026-09-28, local verification)
- **Severity**: Medium (orga cannot see who is unavailable; roles still expand)
- **Affected area**: Onglet Dispos — `availability-poll` / `availability-poll-row` (spectacle publié, explainability on)
- **Observed behavior**: Tap on the « Pas disponible » gauge, counter, or avatars expands the row but shows no names. Role rows (Arbitre, MC, …) do expand with names.
- **Expected behavior**: Expanding « Pas disponible » lists the unavailable members by name (same as the compact avatar stack).
- **Cause**: Neutral name chips render only when `explainabilityEnabled` is false (`unavailablePoolShowNeutral`). On a published event, explainability is on, and unavailable people have no `chancePercent`, so none of the three pool branches (`chance preview` / `neutral` / `chances unavailable`) match — empty body.
- **Repro**: Event detail → Dispos → tap avatars/gauge on « Pas disponible » (screenshot orga Impro, 2026-09-16).
- **Reported by**: Organizer feedback (Nicolas Nasciet) via Patrice.
- **Verification**: `availability-poll.spec.ts` clicks the unavailable gauge with explainability enabled, confirms the unavailable member is rendered, and confirms no chance-summary request is made; `npm test -- --watch=false --include='src/app/shared/availability/availability-poll.spec.ts'` passes (22 tests).

### LIMIT-009 — Dispos V2 : plus d’entrée « Tous » ni liste des non-répondants
- **ID**: LIMIT-009
- **Status**: Open
- **Severity**: Medium (orga cannot scan the full troupe for one date)
- **Affected area**: Onglet Dispos — `availability-subject-selector` + sondage unifié (story 5.8)
- **Observed behavior**: The Participant pulldown lists individuals only (proxy edit). There is no « Tous ». The poll shows role/unavailable gauges + 3 avatars; members with status `unknown` do not appear. Organizers cannot see who has not answered.
- **Expected behavior (V1)**: Pulldown first option « Tous » (`selectedTeamPlayer.id === 'all'`) rendered `EventRoleGroupingView` — named candidates per role. Combined with the season grid, orgs could also see unanswered cells.
- **Notes**: Story 5.8 D1 removed Moi/Tous in favor of a WhatsApp-style poll (saisie + collective on one screen). Named unavailable list was an explicit non-goal (MVP+). Relance dispos (cog menu) still targets `unknown` but does not display the list. Organizer request 2026-09-16: restore a troupe overview, especially unanswered members.
- **Reported by**: Organizer feedback (Nicolas Nasciet) via Patrice.
- **Story 5.10**: The unanswered-participant list is addressed by the in-progress story; the broader requested overview remains open until separately resolved.

### BUG-018 — Staging Cloud Run traffic stuck on a named revision
- **ID**: BUG-018
- **Status**: Open (workaround 2026-09-16 — traffic moved to `hatcast-v2-staging-00107-brq`)
- **Severity**: High (staging served stale 2.4.4 while CI deploys succeeded)
- **Affected area**: Cloud Run `hatcast-v2-staging` (`europe-west9`)
- **Observed behavior**: After `gcloud run deploy` from GitHub Actions, new revisions (`00104`–`00107`) were created then Retired. 100% of traffic stayed on `hatcast-v2-staging-00103-mr9` (2.4.4, 2026-07-12). `/version.txt` and the Formules UI stayed on that build. 2.4.5 never received live traffic.
- **Expected behavior**: A successful staging deploy serves the new revision at `https://hatcast-v2-staging-730278491306.europe-west9.run.app`.
- **Cause**: Traffic allocated to a **named** revision, not `LATEST`. Cloud Run then leaves existing split unchanged on deploy.
- **Fix / workaround**: `gcloud run services update-traffic hatcast-v2-staging --region=europe-west9 --project=impro-selector --to-revisions=hatcast-v2-staging-00107-brq=100` (or `--to-latest` after the new revision is Ready). Durable fix: stop pinning named revisions, or add `--to-latest` in CI after deploy.
- **Evidence**: Recette 2.4.6-rc.1 ; CI deploy jobs green while live `version.txt` still showed `2.4.4` / `010452ce`.

### BUG-017 — Human smoke stop did not reach job-control child groups
- **ID**: BUG-017
- **Status**: Fixed (2026-08-26)
- **Severity**: High (owned development stack could remain running)
- **Affected area**: `scripts/start-dev.sh`; `scripts/v2/story-human-smoke-handoff.sh`
- **Observed behavior**: A human smoke handoff sent `TERM` to its verified
  `start-dev.sh` group, but job control had placed Gradle/API and the web
  process in separate groups. The parent remained waiting and the controller
  refused to record a clean stop.
- **Expected behavior**: The verified smoke group contains the stack it owns,
  and a bounded clean stop records completion only after both reserved ports
  are free.
- **Cause**: `start-dev.sh` enabled job control before parsing the dedicated
  smoke-owner option; the controller also timed out before the API's bounded
  cleanup period could complete.
- **Fix**: Disable job control only for the marked human-smoke invocation,
  extend the bounded stop wait, and safely record a stop that completed after
  the controller's earlier timeout only when the former PID is verifiably gone.
- **Repro**: Start a smoke handoff, then run its `stop` command while the API
  and front development processes are active.

### BUG-016 — Human smoke handoff rejected its declared prior E2E evidence
- **ID**: BUG-016
- **Status**: Fixed (2026-08-26)
- **Severity**: High (delivery smoke blocked)
- **Affected area**: `scripts/v2/story-human-smoke-handoff.sh` evidence gate
- **Observed behavior**: The 21.4 handoff derived an E2E evidence path from its
  own story key, although its Epic contract requires the prior 21.3 attestation.
  It therefore rejected a valid 21.3 evidence file before starting the stack.
- **Expected behavior**: The controller consumes the non-secret prior evidence
  reference declared by the feature spec and verifies that the referenced file
  matches its own evidence `story_key`.
- **Cause**: The initial implementation conflated the smoke-handoff story key
  with the already-validated E2E story key.
- **Fix**: Add `prior_e2e_evidence` to the feature spec; resolve and validate
  that declared repository-relative reference in the controller and its
  hermetic black-box test.
- **Repro**: From `feat/21-4-human-smoke-handoff`, start with the 21.3
  attestation present and no synthetic 21.4 attestation.

### BUG-015 — Targeted E2E attestations lost the selected coverage
- **ID**: BUG-015
- **Status**: Fixed (2026-08-26)
- **Severity**: High (verification evidence integrity)
- **Affected area**: `scripts/v2/story-e2e-evidence.sh` JSON attestation
- **Observed behavior**: A successful targeted execution wrote an empty
  `selection` array and duplicated selected entries under `discovered`.
- **Expected behavior**: The attestation keeps selected coverage separate from
  the complete discovered coverage list.
- **Cause**: The Python JSON writer treated both positional separators as the
  same marker, so it switched to the discovered bucket before reading selection.
- **Fix**: Use distinct `--selected` and `--discovered` markers and assert both
  arrays in the hermetic black-box test.

### LIMIT-008 — BMad Loop local policy does not match versioned Codex integration
- **ID**: LIMIT-008
- **Status**: Open
- **Severity**: Medium (workflow automation unavailable)
- **Affected area**: BMad Loop 0.11.1 local policy, CLI adapter and skill registration
- **Observed behavior**: `bmad-loop validate --project . --json` selects Claude for dev/review/triage, but `claude`, `.claude` hooks and required `.claude/skills` are absent. The repository instead versions Codex hooks. `.bmad-loop/policy.toml` is ignored and absent.
- **Expected behavior**: The operator-selected adapter, hooks and required skills agree, and Loop preflight is green before a real run.
- **Notes/context**: This is the first prerequisite in `_bmad-output/planning-artifacts/epic-worktree-delivery-readiness.md`; policy must not contain secrets.

### LIMIT-007 — V2 web unit suite is red and non-deterministic
- **ID**: LIMIT-007
- **Status**: Fixed locally under Node 20 and 22 (2026-11-14)
- **Severity**: Medium (development confidence / CI readiness)
- **Affected area**: V2 Angular/Vitest unit suite (`apps/web`)
- **Observed behavior**: On the same commit and dependency lock, three executions of `npm run test -w @hatcast/web -- --watch=false` failed with different aggregates: 20/89, 18/78, then 16/76 failed files/tests. Each run also reported one unhandled error.
- **Maintenance evidence (2026-11-14)**: On Node 20 at `8ae87e8c8e6912848658865d768803b781931e83`, a baseline run had 53 failures and one unhandled error among 2,281 tests. An intermediate run after partial fixture corrections had 11 failures and one unhandled rejection.
- **Verification (2026-11-14)**: Under Node 20.20.2, two consecutive full runs passed all 202 files and 2,281 tests without unhandled errors. Test files run in isolated Vitest contexts; stale fixtures were corrected and global storage stubs restored. A subsequent Node 22.12.0 run also passed all 202 files and 2,281 tests without unhandled errors. This is local evidence.
- **Expected behavior**: The suite is reproducible on unchanged inputs and eventually green before it becomes a CI gate. A failure must identify either a product regression or the stale test/mock that needs updating.
- **Evidence**: Baseline and remediation order: `_bmad-output/implementation-artifacts/deferred-work.md` (DW-120). The observed clusters include incomplete troupe/season resolver doubles, canonical-route expectations, authentication expectations after BUG-014, and member bootstrap expectations.
- **Notes/context**: Run at `0d77badfb4b49134627c43126db9c96e5e8f76a9` with Node `v22.12.0`, npm `10.9.0`, and root `package-lock.json` SHA-256 `e29ea70abcd8d15866a29ee14c7898948153b1a1702cc9c4dc2c6024c3d5a11d`.
- **Additional observation (2026-11-14):** In the story 6.25 worktree with Node 20, two full runs reported 15 failed files with 57 then 46 failed tests and one unhandled error each. Examples include incomplete `findTroupeBySlug` and `resolveSeasonInTroupe` doubles. Whether each failure occurs at the story baseline has not been established.
- **Baseline comparison (2026-11-14):** Restoring the four changed Angular files to story baseline `950d5660463af5af9158fe7b90c187a4f8091c02` produced 47 failing tests in 16 files and one unhandled error; 45 failures also appeared in the story run. The single failure unique to the story run was a PWA analytics test, which passed in isolation with the story files restored (36/36 in its file). Two baseline-only failures did not reproduce in that story run. At that point the suite was nondeterministic; attribution of every intermittent failure was not proven.

### LIMIT-006 — Fresh Git worktrees need live validation of BMad provisioning
- **ID**: LIMIT-006
- **Status**: Fixed (2026-08-25; live provisioning installed and verified the required skills)
- **Severity**: Medium (development workflow / parallel story isolation)
- **Affected area**: BMad local installation and fresh Git worktrees
- **Observed behavior**: A worktree created from `v2` contains tracked BMad customizations but not ignored local skills, so its runtime could not be verified reproducibly.
- **Expected behavior**: A dedicated story worktree can validate the project-standard manual BMad runtime without copying an untracked developer installation by hand.
- **Cause**: A fresh Git worktree contains the tracked BMad manifest, so BMad 6.11.0 treats it as an existing installation. The bootstrap passed `--action install`, which that state rejects before writing the ignored IDE skill files.
- **Fix**: `scripts/v2/story-worktree-bootstrap.sh` invokes the pinned `bmad-method` installer only in the requested clean unit and verifies the real `bmad-create-story`, `bmad-dev-story`, and `bmad-code-review` skills with `_bmad/scripts/memlog.py` and tracked custom policy. It uses BMad's update flow for a worktree containing the tracked manifest, then restores only the tracked `_bmad/` files so the ignored IDE skills are added without rewriting project-owned runtime configuration. A network download requires explicit `HATCAST_BMAD_ALLOW_NETWORK=1`; tests inject a local provisioner. `story-branch.sh start` preserves the unit for inspection if bootstrap fails. A live approved run on 2026-08-25 passed BMad 6.11.0 verification.

### BUG-014 — Mobile remembered session lost when the browser closes
- **ID**: BUG-014
- **Status**: Fixed (2026-08-24)
- **Severity**: High (authentication — returning mobile user)
- **Affected area**: V2 API Spring Session JDBC / `HATCAST_SESSION`; Angular Google and Identity Platform recovery paths
- **Observed behavior**: `rememberMe=true` selected the 30-day server inactivity interval but emitted a browser-session `HATCAST_SESSION` cookie. Closing a mobile browser removed the only Google GIS authentication handle, so `/v1/auth/me` could not restore the session.
- **Expected behavior**: A remembered Google or Identity Platform connection keeps a secure HttpOnly handle with `Max-Age=30 days` from its issuance or reissue; reopening within that still-valid cookie window restores the session when the sliding 30-day server inactivity limit has not expired. A non-remembered connection keeps its 30-minute server interval and browser-session cookie (no `Max-Age` / `Expires`). Browser session restoration can retain that latter cookie across a restart; HatCast does not add a client-side forced logout merely to override this user-agent behaviour.
- **Cause**: Spring Session cookie configuration had no per-sign-in persistence decision; the front-end boolean is not a credential and Google GIS intentionally does not establish a Firebase client session.
- **Fix**: `HatcastSessionCookieSerializer` uses the existing `rememberMe` request decision to issue `Max-Age=2592000` only for remembered sign-ins, while preserving `HttpOnly`, `SameSite=Lax`, and Cloud `Secure`. Omitted `rememberMe` remains `true`. Identity Platform can still re-exchange an existing Firebase user token after a missing cookie; Google relies on the persistent HatCast cookie and otherwise signs in again. Web Push delivery remains subscription-based, not session-based.
- **Evidence**: API integration and serializer tests assert both Google/IdP intervals and cookie attributes; Angular tests distinguish Google’s no-Firebase fallback from the Identity Platform fallback; `WebPushNotificationSenderTest` verifies the sender reads `user_push_subscriptions` by user ID without an `HttpSession`.

### BUG-013 — Neon Launch bill ~$78/mo while scale-to-zero enabled (Hikari pool)
- **ID**: BUG-013
- **Status**: Fixed (2026-08-04 — OPS-12)
- **Severity**: High (ops cost — ~$78/mo with near-zero product traffic)
- **Affected area**: V2 API Spring datasource / HikariCP defaults ; Neon compute (ADR-0009)
- **Observed behavior**: After leaving Neon Free for Launch, invoice ≈ **$78/month** despite scale-to-zero enabled and little/no app usage. Matches ~1 CU always-on compute (`730 h × $0.106`).
- **Expected behavior**: After ~5 minutes without SQL activity, Neon compute reaches **Idle** and compute charges approach **$0** (Free plan quota or Launch pay-per-use).
- **Cause**: HikariCP defaults (`minimumIdle` = `maximumPoolSize` ≈ 10) recreate connections after Neon suspends, preventing sustained Idle. Secondary wake: Spring Session JDBC cleanup cron default (**every minute**). No explicit `spring.datasource.hikari.*` / session cleanup override in cloud/dev YAML.
- **Fix**: OPS-12 (`ops-12-neon-hikari-scale-to-zero`) — `minimum-idle: 0`, `idle-timeout: 60s`, `connection-timeout: 20s`, `maximum-pool-size: 5`; `management.health.db.enabled: false`; `spring.session.jdbc.cleanup-cron` daily; docs Free CU-h + `--offline`. Verified Idle on Neon branche `local` with JVM still running.
- **Notes/context**: Cold start latency acceptable (PO). Related: [ADR-0009](docs/adr/0009-neon-postgres-environments.md); story `_bmad-output/implementation-artifacts/ops-12-neon-hikari-scale-to-zero.md`.

### BUG-012 — Chance breakdown showed false cross-category penalty (equity_tag line)
- **ID**: BUG-012
- **Status**: Fixed (2026-06-23)
- **Severity**: Medium (UX — misleading explainability; draw weights were already correct)
- **Affected area**: V2 API `ChanceBreakdownCalculator` ; UI `app-chance-breakdown-sheet` (story **19.7** / **19.8**)
- **Observed behavior**: Waterfall displayed « Compté dans un autre type de spectacle » with a negative delta (e.g. −23 pt) when a participant had validated selections in another event category (déplacements, etc.), implying a penalty on principal draws.
- **Expected behavior**: Category compartments isolate history; déplacements must not appear as a breakdown penalty on principal events. Only category-scoped `past_participation` should appear (e.g. « Déjà Comédienne 5 fois »).
- **Cause**: Story **19.8** explainability step simulated unscoped history as a separate waterfall factor (`compartmentExplainabilityPercent`).
- **Fix**: Skip `CategoryCompartmentFactor` in breakdown adjustments; tests + E2E guard. Spec: `_bmad-output/implementation-artifacts/spec-fix-breakdown-no-equity-tag-line.md`.
- **Repro**: Member with déplacement history → open Dispos/Équipe chance breakdown on principal match → previously showed equity_tag line (Patrice, 2026-06-23).

### BUG-010 — Participant add typeahead shows internal option key in name field
- **ID**: BUG-010
- **Status**: Fixed (2026-06-06)
- **Severity**: Medium (UX — confusing display; submit could still work via `selectedSuggestion`)
- **Affected area**: V2 `apps/web` — `add-participant-dialog`, `add-event-participant-dialog` (story **3.8d**)
- **Observed behavior**: After selecting a typeahead suggestion, the **Nom affiché** input displayed the internal mat-option value (e.g. `m:e0000001-0000-4000-8000-000000000018`) instead of the participant display name.
- **Expected behavior**: Input shows the human-readable name (e.g. `Max`) after selection.
- **Cause**: `mat-autocomplete` option `[value]` is the stable suggestion key; input used one-way `[value]` binding without `[displayWith]`.
- **Fix**: `[displayWith]="displaySuggestionLabel"` + `findParticipantAddSuggestionByKey()` lookup.
- **Repro**: Manual recette 3.8d scénario C (2026-06-06, Patrice).

### BUG-011 — Re-adding excluded season member via event typeahead lands in Externes section
- **ID**: BUG-011
- **Status**: Fixed (2026-06-06)
- **Severity**: High (functional — wrong roster section / duplicate event-only row)
- **Affected area**: V2 `apps/web` — `add-event-participant-dialog` ; API `EventParticipantService.createMemberEventParticipant` (unchanged — front now routes correctly)
- **Observed behavior**: After excluding a **troupe member** (e.g. Angie) from a spectacle roster, re-adding via typeahead created an **event-only** participant row (`source: EVENT`) shown under **Externes** instead of re-including the season row under **Membres**.
- **Expected behavior**: Re-add should call `POST …/participants/roster/season/{id}` (`includeSeasonParticipantOnEvent`) — same as reversing an exclusion.
- **Fix**: Event add dialog detects troupe-member selection with an ACTIVE season row and calls `includeSeasonParticipantOnEvent` instead of `createEventParticipant`.
- **Repro**: Manual recette 3.8d scénario H alternative Angie (2026-06-06, Patrice).

### LIMIT-004 — Apérock 2026 seed roster empty until first admin list (auto-sync)
- **ID**: LIMIT-004
- **Status**: Open (by design — `ensureMembershipParticipants`)
- **Severity**: Low (dev recette / test data only)
- **Affected area**: API `SeasonParticipantService.ensureMembershipParticipants` ; seed `V30` (`aperock-2026`, `participant_count: 0`)
- **Observed behavior**: First visit to admin participants (or any code path listing season participants) on **Apérock 2026** auto-creates ACTIVE rows for **all** troupe members. Recette 3.8d scénario C assumed an empty roster — requires removing members first or using **retirer + ré-ajouter** on the main season (story 3.23 option A).
- **Expected behavior**: Documented in recette ; E2E should use fixture reset or explicit single-member removal, not assume persistent empty roster.
- **Notes/context**: Manual recette 3.8d (2026-06-06). Not a product bug for organizers — new seasons intentionally sync membership.

### BUG-008 — Push opt-in does not refresh notification preference toggles until tab revisit
- **ID**: BUG-008
- **Status**: Fixed — `afea893d` integrated in `v2`; included in tag `v2.3.0`.
- **Severity**: Low (UX — confusing but not blocking; accepted at E1 cutover 2026-06-04)
- **Affected area**: V2 `apps/web` — Mon compte → onglet **Notifications** ; global push activation vs per-category email/push switches
- **Observed behavior**: After enabling browser push from the account hub, the per-category push toggles in the Notifications tab do not update visually immediately; leaving the tab and returning shows they were enabled automatically in the background.
- **Expected behavior**: Toggles reflect the new push subscription state without requiring navigation away from the tab (or show a brief loading/sync state).
- **Notes/context**: Found during gate **E1** staging screen tour ([e1-cutover-screen-tour-staging-v2.0.0.md](_bmad-output/implementation-artifacts/e1-cutover-screen-tour-staging-v2.0.0.md) §2.4). PO accepted for V2.0.0 cutover; fix can wait until post-M4 unless prioritized.
- **Fix evidence**: The shared push state now controls whether category toggles are enabled; a component test checks the transition without revisiting the tab. Device activation does not overwrite stored category preferences. The currently served revision was not checked.

### BUG-009 — changelog.json user notes wrong on first RC of a semver line
- **ID**: BUG-009
- **Status**: Fixed (2026-06-04)
- **Severity**: High (PWA « Nouveautés » — misleading release notes)
- **Affected area**: `scripts/lib/version-changelog.sh` (`hatcast_staging_changelog_range`), `scripts/generate-changelog.js`, `apps/web/public/changelog.json`
- **Observed behavior**: For `vX.Y.Z-rc.1`, the changelog range fell back to bare `git log HEAD` (~entire repo history) when tag `vX.Y.Z` did not exist yet. OpenAI then produced generic HatCast bullets (Dispos, modales, Saisons…) unrelated to the actual RC delta. `CHANGELOG.md` sections for `2.0.1`–`2.0.2` were similarly inflated.
- **Expected behavior**: Range = previous RC tag or latest **production** tag strictly older than the target version; empty `changes[]` when the diff has no user-facing commits; OpenAI must not invent features absent from the source commit list.
- **Fix**: `hatcast_latest_prod_tag_before` + RC fallback on prior patch line; fail fast instead of `HEAD`; skip OpenAI when no feat/fix commits; stricter prompt; corrected `changelog.json` entries for `2.0.1`–`2.0.3`.

### BUG-007 — Member shell chrome hidden on canonical saison URLs
- **ID**: BUG-007
- **Status**: Fixed (2026-06-03)
- **Severity**: Medium (UX — rail Accueil · Agenda · Stats and mobile account trigger missing)
- **Affected area**: V2 `apps/web` — `member-shell-nav-visibility.ts` after canonical routes `/saison/:troupeSlug/:seasonSlug/…`
- **Observed behavior**: Workspace, event, and admin pages under canonical saison URLs rendered without member navigation chrome (patterns only matched legacy `/saison/:seasonSlug/…`).
- **Expected behavior**: Same chrome as legacy routes; query params (`?view=agenda`, `?tab=equipe`) must not affect path matching.
- **Fix**: Extended `MEMBER_NAV_PATH_PATTERNS` for canonical paths; admin breadcrumb `seasonSlug` param reads `seasonSlug` route param (not legacy `slug`).

### BUG-006 — MIG-3 left migrated spectacles as drafts (availability_opened_at)
- **ID**: BUG-006
- **Status**: Fixed (2026-06-02) — pipeline `load-ac.sql` backfill; manual SQL in preprod-reset-and-migrate.md for existing loads
- **Severity**: High (functional — whole migrated season invisible in member agenda)
- **Affected area**: V1→V2 migration (MIG-2/MIG-3), Story 3.21 event draft gate
- **Observed behavior**: After `migrate-from-v1`, all spectacles of migrated season (e.g. La Malice 2025-2026) showed as **brouillon** (`availabilityOpenedAt` null). Manual publish was slow and could show « Publication impossible » while the server had applied open-availability.
- **Expected behavior**: Migrated V1 events are **published** (open for availability / visible in agendas), matching V1 where events were already public.
- **Cause**: MIG-2 `INSERT INTO events` did not set `availability_opened_at`; Flyway V45 backfill runs only on schema migrate, before data load.
- **Fix**: `buildMigratedEventsOpenAvailabilityBackfillSql` appended to `load-ac.sql` (rejouer migration sur base vierge) ; front `openAvailabilityResilient` for slow open-availability responses.

### BUG-005 — Archived events unreachable for reactivation in season workspace
- **ID**: BUG-005
- **Status**: Fixed (2026-06-01)
- **Severity**: High (functional dead-end for organizers)
- **Affected area**: Season workspace spectacle picker (`filter-event-picker`), agenda filtering (`season-home`), event detail admin menu, API events lifecycle
- **Observed behavior**: After archiving an event, it disappeared from the agenda and did not appear in the spectacle picker when checking « Inactifs » (especially archived past events). There was no API/UI path to unarchive.
- **Expected behavior**: Picker « Inactifs » lists all inactive events (V1 GridBoard matrix); selecting an inactive event shows it in the agenda/history grid; organizers can **Réactiver** from event detail to restore it to the agenda.
- **Fix**: V1 filter matrix in `filterEventPickerVisibleOptions`; pinned fetch of selected out-of-scope events in `season-home`; `POST …/actions/unarchive` + menu **Réactiver** on inactive event detail.

### LIMIT-001 — E2E tests depend on live base state; need fixture re-architecture
- **ID**: LIMIT-001
- **Status**: Open (V1 legacy) / **mitigated for V2** (2026-05-31 — TEST-1)
- **Severity**: Medium (tests are runnable but flaky / high maintenance, not blocking delivery)
- **Affected area**: E2E tests (Playwright); fixtures / test data
- **Observed behavior**: State-dependent E2E tests (e.g. composition status flows, event-details tabs, undo/transition scenarios) are unstable and difficult to pass. They rely heavily on the current state of the database (seasons, events, composition status, casts). Results vary with data; many tests end up skipped or failing depending on the base.
- **Expected behavior** (future): A fixture system that allows injecting known data sets (or using a dedicated test DB/emulator with seeded data) so E2E tests can assert transitions and statuses reliably without depending on live content.
- **Notes/context**: **V2 (2026-05-31):** infra E2E under `apps/web/e2e/` + API profile `e2e` (H2 + seeds + mock Google auth + `POST /v1/e2e/fixtures/story-3-19/reset`) + smoke 3.19 green target in CI (`e2e-smoke.yml`). Legacy V1 Playwright (`legacy/tests/`) still state-dependent — not migrated in this slice. See PLAN **TEST-1**, ARCH.md § Testing V2.

### LIMIT-003 — PWA install blocked on Tailscale dev URL (self-signed TLS)
- **ID**: LIMIT-003
- **Status**: Open (dev environment)
- **Severity**: Low (dev/recette only; production uses trusted certs)
- **Affected area**: PWA install (Story 10.1) — Chrome desktop on `*.ts.net` (Tailscale Serve) with Angular basic-ssl / self-signed certificate
- **Observed behavior**: Chrome shows « Not Secure » despite `https://`. Install banner and address-bar ⊕ icon appear, but clicking **Installer** or the native install control does nothing ( `beforeinstallprompt.prompt()` may hang ).
- **Expected behavior**: On trusted HTTPS (production) or `https://localhost:4200`, native install works. On dev Tailscale URL, native install is skipped (manual steps dialog only); limitation documented for developers in [DEVELOPMENT.md](DEVELOPMENT.md) and this issue — not shown to end users in production.
- **Notes/context**: Discovered 2026-06-02 during Story 10.2 recette. Workaround: test desktop PWA install via `https://localhost:4200` with `--with-push`. Mobile tailnet install may work if cert is accepted on device.

### LIMIT-002 — API integration suite shares one DB; `TroupeMembershipIntegrationTest` flaky in full run
- **ID**: LIMIT-002
- **Status**: Open
- **Severity**: Low (not blocking; targeted runs are green, only the full-suite run is affected)
- **Affected area**: `services/api` Spring integration tests — `@SpringBootTest` with a shared `test` H2 database; `TroupeMembershipIntegrationTest` (platform-admin / join-policy / active-member-count cases).
- **Observed behavior**: `./gradlew test` (full suite) intermittently fails ~1–3 methods in `TroupeMembershipIntegrationTest` with `expected:<200> but was:<409>`. The same suite passes when run in isolation (`--tests '*TroupeMembershipIntegrationTest*'`). Reproduced on `v2` **without** any participant-service changes (baseline 2026-05-31), so it is pre-existing and independent of Story 3.19.
- **Expected behavior**: Deterministic results regardless of execution order — per-test isolation (transactional rollback / `@DirtiesContext` / unique fixtures) so shared seed-troupe state cannot leak between tests.
- **Notes/context**: Likely cross-test state accumulation on the shared seed troupe / reused `sub-platform-members-admin` identity. Discovered 2026-05-31 while validating the re-add reactivation work. Recommend isolating the suite or resetting state between tests before relying on the full-suite gate in CI.

---

## Fixed

### BUG-176 — Vignette Apérocks illisible en petit format

- **Statut** — Corrigé localement.
- **Constat** — La photo de scène contient trop de détails pour identifier rapidement Apérocks dans le sélecteur de vignettes.
- **Correction** — Reprendre la vignette Cabaret d’impro et agrandir le logo de l’Apérock en le superposant à droite sur une partie des personnages. Le titre et le logo restent distincts dans un aperçu de 96 px.

### BUG-151 — Advent gift overlaps mobile event settings

- **Status:** Fixed locally and accepted on December 4, 2026. **Severity:** Medium. **Affected area:** Mobile event, season, and troupe headers.
- **Observed behavior:** The Advent gift overlaps the event settings icon when both shortcuts are visible.
- **Expected behavior:** Event settings, the Advent gift, and the account avatar each have their own touch target.
- **Fix:** On mobile, the gift moves to the left of the settings button when both are visible. The settings button and avatar keep their positions.
- **Notes/context:** Verified on the real event detail page in a mobile Chromium viewport, then accepted by Patrice. The separate show-sharing issue retains BUG-148.

### BUG-148 — Share action falls below the mobile viewport

- **Status**: Fixed. **Severity**: Medium. **Affected area**: Show sharing dialog.
- **Observed behavior**: A full-size preview and repeated message pushed the share button below the visible area.
- **Expected behavior**: A member can reach the share button without scrolling the preview.
- **Fix**: Cap the preview height, collapse the message and keep the main action in the footer.
- **Notes/context**: Story 3.28 phone recipe. The revised dialog was checked at 390 × 500 CSS pixels and approved by Patrice.

### BUG-004 — Season `event_count` drift after bulk import and archive
- **ID**: BUG-004
- **Status**: Fixed
- **Severity**: Medium (misleading hub troupe season cards; data trust)
- **Affected area**: `seasons.event_count` denormalized column; V1→V2 migration SQL load; `EventService.archive`; `app-season-card` / troupe hub
- **Observed behavior**: After troupe/season import (bulk `INSERT INTO events`), season list cards show **0 spectacles** while the season workspace agenda lists events. Creating events via API increments the counter; archiving does not decrement it. Seeds manually run `UPDATE seasons SET event_count = COUNT(*)` but migration pipeline does not.
- **Expected behavior**: `SeasonResponse.eventCount` matches the number of **non-archived** events for the season, including after import and after archive/unarchive lifecycle changes.
- **Fix**: Story **17-30** — `SeasonEventCountSync.recountEvents()` on archive; reconcile SQL appended to MIG-2 `load.sql`; migration pipeline smoke reconciles and asserts `season_event_count`; admin script `scripts/v2/reconcile-season-event-counts.mjs` for imported troupes. Canonical rule: non-archived events only (seeds V6/V26/V34 aligned).
- **Notes/context**: Discovered 2026-05-31 on imported troupe (La Malice). UX spec [ux-design-troupe-hub.md](_bmad-output/planning-artifacts/ux-design-troupe-hub.md) T14.

### BUG-003 — Dispos « Tous » hint « estimés » trompeur après tirage multi-rôles
- **ID**: BUG-003
- **Status**: Fixed
- **Severity**: Medium (recette manuelle 2026-05-31)
- **Affected area**: `CompositionDrawService` ; `AvailabilityService` ; UI `availability-tous-panel`
- **Observed behavior**: Après tirage sur événement passé **AAAA**, hint global **« estimés »** alors que la majorité des % étaient capturés ; candidats multi-rôles (Max mc, Sophie dj) sans snapshot **player**.
- **Expected behavior**: Snapshots à l'**ouverture** du tirage par rôle ; hint **« capturés »** si snapshots existent ; avertissement **par rôle** seulement en cas de repli partiel.
- **Cause**: Snapshots pris par itération de slot avec `crossRoleExcluded` cumulatif (ordre dj→mc→player) ; `chanceSource` global `estimated` dès un candidat sans snapshot.
- **Fix**: `captureOpeningDrawSnapshots()` ; `chanceSource=snapshot` si snapshots ; `hasPartialEstimatedChances` + icône/tooltip par rôle.
- **Notes/context**: Story **6.14** ; re-draw nécessaire sur événements déjà tirés pour régénérer les snapshots.

### BUG-002 — Member glance stats ignore decline-only compositions (V1 parity gap)
- **ID**: BUG-002
- **Status**: Fixed
- **Severity**: Medium (post-migration recette: stats « Mes stats » diverge from V1 prod)
- **Affected area**: V2 API `SeasonGlanceStatsProvider` (`services/api/.../memberprofile/`); member profile UI (`apps/web/.../member-profile/`). **Not** MIG-3 load — declines are in `event_composition_declines`.
- **Observed behavior**: After La Malice migration cycle 1 (2026-05-29), member stats on staging show **0 désistements** and fewer **sélections** than V1 prod for the same user (e.g. Patrice: V1 3 declines / 10 selections vs V2 0 / 8). Disponibilités match. Decline rows exist in migrated SQL (`load-ac.sql`).
- **Expected behavior**: V1 parity (`GridBoard.vue` `getPlayerStats`): a player who was selected then declined counts toward **initial selections** and **désistements** even when they appear only in `cast.declined` (no slot in `cast.roles`). V2 should treat `event_composition_declines` without a matching slot the same way.
- **Cause**: `hasInitialSelection()` only considers `event_composition_slots` and excludes declined slots; decline-only migrated records are ignored. `chartBlockForEvent` may show decline-only as unavailable instead of declined.
- **Fix**: `SeasonGlanceStatsProvider` — `hasDeclineOnlyInitialSelection()` for MIG-3 decline-only rows; `hasSlottedInitialSelection()` kept for effective availability (V1 `countEffectiveAvailability`); `chartBlockForEvent` surfaces decline-only as `declined`. Tests: `SeasonGlanceStatsProviderTest`.
- **Notes/context**: Documented in `_bmad-output/implementation-artifacts/migration-recette-malicie-cycle-1-findings.md` (FINDING-001). Discovered during manual migration recette; **does not fail** automated migrate smoke.

### BUG-DOC-001 — V1 export docs/scripts use `--database=default` instead of `(default)`
- **ID**: BUG-DOC-001
- **Status**: Fixed
- **Severity**: Medium (blocked V1 production exports/migration until the correct id is used)
- **Affected area**: Migration tooling — `docs/v2/migration/preprod-reset-and-migrate.md`, `scripts/v1-export-*.js`, `scripts/replay/loadSeasonData.js`, ADR-0014
- **Observed behavior**: Running V1 export/inspection against production with `--database=default` fails with gRPC `5 NOT_FOUND`. `firebase-admin` `getFirestore(app, 'default')` looks for a database literally named `default`, which does not exist.
- **Expected behavior**: Production Firestore default database id is `(default)`. Commands must pass `--database='(default)'` (or scripts should normalize `default` → `(default)`).
- **Cause**: Docs/scripts conflate the human label "default" with the Firestore default database id `(default)` (already noted correctly in ADR-0002/ADR-0014 context).
- **Fix**: Story **MIG-2** — added `normalizeDatabaseId()` in `scripts/replay/loadSeasonData.js`; `getDb` now maps `default`/empty → `(default)`, so both `--database=default` and `--database='(default)'` work. Runbook `preprod-reset-and-migrate.md` updated (matrix + note).
- **Notes/context**: Discovered 2026-05-29 while profiling La Malice for MIG-3 (ADR-0016); fixed same day with MIG-2.

### UX-001 — Onglet Équipe : mutations lentes sans retour visuel global
- **ID**: UX-001
- **Status**: Fixed
- **Severity**: Medium
- **Affected area**: V2 `apps/web` — `event-equipe-tab`
- **Observed behavior** (recette MVP pilote, 2026-05-25) : mutations composition sans feedback visible global.
- **Expected behavior**: Retour immédiat pendant appels API et rechargements.
- **Fix**: Story **6.11** — overlay onglet pour mutations courantes ; tirage : panneau « Nous préparons le tirage… », animation visible, slots remplis progressivement ; plus de `loadEvent` redondant.
- **Notes/context**: Recette validée 2026-05-27. Clôture story **6.11**.

### UX-002 — Bouton « Déverrouiller » peu identifiable comme action
- **ID**: UX-002
- **Status**: Fixed
- **Severity**: Low
- **Affected area**: V2 `event-equipe-tab`
- **Observed behavior**: Déverrouiller peu distinct de Valider.
- **Expected behavior**: Bouton secondaire Material (`mat-stroked-button`).
- **Fix**: Story **6.11** — `mat-stroked-button` sur Déverrouiller.
- **Notes/context**: Recette validée 2026-05-27.

### PERF-001 — Actions composition (API + rechargements) anormalement lentes en dev
- **ID**: PERF-001
- **Status**: Fixed (accepted residual)
- **Severity**: Medium
- **Affected area**: V2 API composition + front `event-detail`
- **Observed behavior**: Mutations composition ressenties lentes en recette MVP.
- **Expected behavior**: Réduire allers-retours front ; latence API acceptable pour opérations peu fréquentes.
- **Fix**: Story **6.11** — suppression rechargements redondants (`loadEvent`, GET composition post-tirage) ; fast path API mutations (commit `a92d260`). Résiduel ~1 s sur `POST /composition/draw` en dev : **pas de profiling serveur supplémentaire** (décision produit 2026-05-27, tirage non fréquent).
- **Notes/context**: Perçu acceptable après panneau préparation + animation.

### PERF-002 — Lenteur globale pages membre V2 (sur-fetch API)
- **ID**: PERF-002
- **Status**: Open (Vague 1 done — Vague 2 in progress)
- **Severity**: Medium
- **Affected area**: V2 `apps/web` — agenda, season-home, event-detail, member-shell, accueil
- **Observed behavior** (dev local `--with-push`, 2026-06-09): Pages membre ressenties lentes malgré peu de données ; baseline Playwright agenda **5,9 s** / **37** appels `/v1/*` (32× preferences).
- **Post Vague 1** (`.local/perf-profile/web-perf-2026-06-09T19-46-21-738Z.json`, pages prioritaires) : Accueil **1501 ms**, Agenda **1940 ms**, Event Infos **1951 ms**, Dispos **2231 ms**, Équipe **2263 ms** — au-dessus des cibles ; goulots : `me/agenda` ~900 ms, bootstrap event ~10 appels, composition+summary ~1 s Dispos.
- **Expected behavior**: Pages prioritaires ≤ **1,0–1,5 s** ; NFR-P1/P2 ([perf-improvement-plan-v2-wave2.md](_bmad-output/planning-artifacts/perf-improvement-plan-v2-wave2.md)).
- **Fix**: Epic **perf-v2** — Vague 1 **PERF-01…08** done ; Vague 2 **PERF-09…15** (BFF event-detail, API agenda, accueil progressif, lazy dispos).
- **Notes/context**: Script `page.goto` sur-estime vs navigation in-app — PERF-14 prévu.
- **Mesure locale du 2026-12-06** (stack offline H2 déjà lancée, seed Improbots, HEAD `e26e311c` avec modifications locales Advent) : sur dix lectures de `GET /v1/me/agenda?page=0&size=10&scope=upcoming`, l’API annonce **30 instructions SQL** par réponse, **5–6 ms** dans le pilote et **15–16 ms** de traitement HTTP. Un chargement direct de l’Accueil a déclenché deux GET agenda identiques. Les temps de page du profileur incluent `networkidle` et le scénario SPA a expiré sur Dispos. La latence côté serveur déployé reste à mesurer.
- **Avant/après du correctif Accueil** (Chromium, stack offline H2 du worktree PERF-002, API déjà optimisée dans les deux séries, dix rechargements avec cache inbox valide après deux passages de chauffe par série) : **2 → 1 GET Agenda**, **54 → 27 instructions SQL** cumulées pour ces GET et **19,1 → 9,5 ko** de réponses Agenda par chargement. Médiane jusqu’à l’affichage des cinq cartes : **120,5 → 110 ms**. Le prochain spectacle s’affiche depuis le cache pendant la revalidation et la liste se charge ensuite une fois, y compris si la revalidation échoue temporairement.

### LIMIT-002 — Admin back-office pages still use legacy header (chevron back, no breadcrumb)
- **ID**: LIMIT-002
- **Status**: Fixed
- **Severity**: Low (UX inconsistency; navigation works)
- **Affected area**: V2 `apps/web` — admin chrome on `/saison/:slug/admin/participants`, `/troupes/:slug/admin/membres` (and legacy aliases)
- **Observed behavior** (recette post–Story 17.2, 2026-05-25): These screens kept a **chevron back** and **no** `app-context-breadcrumb`.
- **Expected behavior**: Breadcrumb (troupe › saison › … › admin leaf) and **no** redundant back chevron; consistent with member-facing deep screens (ADR 0013).
- **Fix**: Story **17.11** — extended `app-context-breadcrumb` with `leafTitle`, `layout="troupe"`, and event admin link support; refactored `AdminParticipants` and `AdminMembres` headers (breadcrumb + account menu, mobile page title). Event-scoped participant admin: route `/saison/:troupeSlug/:seasonSlug/event/:eventSlug/admin/participants` (**17.16**); dialog removed.
- **Notes/context**: Closed 2026-05-25 with Story 17.11.

### BUG-001 — Unlock composition clears all player confirmation statuses
- **ID**: BUG-001
- **Status**: Fixed
- **Severity**: Medium
- **Affected area**: Composition / Storage
- **Observed behavior**: When an administrator clicks "Déverrouiller" (unlock) on a composition, all players who had confirmed (or declined) are reset to "à confirmer" (pending). The information about who had already confirmed is lost.
- **Expected behavior**: Unlocking should only clear the organizer's lock (`confirmed` / `confirmedByAllPlayers`). Individual player statuses (confirmed, declined, pending) should be preserved so that admins do not lose that information and are not forced to ask everyone to confirm again.
- **Cause**: In [src/services/storage.js](src/services/storage.js), `unconfirmCast` reads current data from the subcollection **`selections`** to preserve `playerStatuses`, but the cast data (including `playerStatuses`) is stored in the **`casts`** subcollection. The read therefore typically returns no or wrong data; `preservedPlayerStatuses` is empty and the update overwrites `playerStatuses` with an empty object.
- **Fix**: In `unconfirmCast`, use `getDocument('seasons', seasonId, 'casts', eventId)` instead of `getDocument('seasons', seasonId, 'selections', eventId)` when reading the current cast to preserve `playerStatuses`. The rest of the logic (copying current `playerStatuses` into the update) already intends to preserve them.
- **Notes/context**: Code comments and variable names in `unconfirmCast` explicitly state the intent to preserve player statuses; this is an implementation bug (wrong collection name), not a deliberate design choice. **Fixed:** Read in `unconfirmCast` was switched from `selections` to `casts` so preserved statuses are applied correctly.

---

## Deferred / Accepted Issues

### LIMIT-005 — Pas de bascule membre → externe après import V1 (ex. Laetitia Landelle)
- **ID**: LIMIT-005
- **Status**: Resolved — story **2.26** + [ADR-0022](docs/adr/0022-season-participation-mode-role-lifecycle.md) (2026-07-12)
- **Severity**: Low (workaround manuel possible ; friction orga)
- **Affected area**: V1→V2 migration (`export:v1-members` / import CSV 2.3) ; admin **Membres** (`edit-troupe-member-dialog`, `add-member-dialog`) ; API `TroupeMembershipService.updateMember` / `TroupeMemberCsvImportService` ; ADR-0021 (carnet `EXTERNE`)
- **Observed behavior** (2026-07-12, Patrice, prod `hatcast.app` — La Malice) : après migration M4, **Laetitia Landelle** apparaissait comme **membre** troupe (import V1). L’organisateur souhaitait la traiter comme **externe** sur la saison passée et la nouvelle saison, mais **aucun parcours UI** ne permettait de basculer un membre existant vers le carnet Externe (LIMIT-005).
- **Resolution (2026-07-12, story 2.26) :** chip rôle **Membres** admin (*Membre* / *Administrateur·ice* / *Externe*) ; conversion bidirectionnelle + **season participation mode** ([ADR-0022](docs/adr/0022-season-participation-mode-role-lifecycle.md)).
- **Cause (historique, by design before 2.26) :**
  - Export V1 `members.csv` : `baselineRole` ∈ `{ MEMBER, TROUPE_ADMIN }` seulement — pas de statut externe V1 ([`scripts/v1/troupeMembersCsv.js`](scripts/v1/troupeMembersCsv.js)).
  - API refuse `MEMBER` → `EXTERNE` via `PATCH` membre et via import CSV membre : *« Utilisez l'ajout Externe pour les entrées carnet. »* ([`TroupeMembershipService.kt`](services/api/src/main/kotlin/com/hatcast/api/troupe/TroupeMembershipService.kt), [`TroupeMemberCsvImportService.kt`](services/api/src/main/kotlin/com/hatcast/api/troupe/TroupeMemberCsvImportService.kt)).
  - UI édition membre : pas de changement de rôle vers Externe ([`edit-troupe-member-dialog.ts`](apps/web/src/app/pages/admin-membres/edit-troupe-member-dialog.ts)).
- **Notes/context** : Investigation 2026-07-12 → [member-externe-conversion-investigation.md](_bmad-output/implementation-artifacts/investigations/member-externe-conversion-investigation.md). **Décision produit :** conversion bidirectionnelle + **mode de participation par saison** ([ADR-0022](docs/adr/0022-season-participation-mode-role-lifecycle.md)). **Livré :** story **2.26** (recette OK 2026-07-12).

### LIMIT-007 — Complément de preuve : attente de test agenda antérieure au chargement parallèle
- **Status**: Resolved (2026-11-14; parallel loading confirmed, separate BUG-121 recorded)
- **Observed behavior**: `user-agenda.spec.ts` attend zéro appel agenda en cas de session invalide, tandis que `ngOnInit` lance session, agenda et préférences dans `Promise.all`. Le test et ce bloc sont identiques au baseline `aaf7dbb4c6e2da395e9baeb4c91e2dec03b28a6c`. Vérification ciblée sous Node 26 avec `NODE_OPTIONS=--no-experimental-webstorage` : seule cette attente échoue ; le reste des tests pages passe.
- **Resolution**: Le chargement parallèle est validé. L’API exige une session authentifiée et limite les données au principal ; le test couvre une réponse agenda 401 et la redirection. Le double feedback lorsque les deux requêtes échouent est suivi par BUG-121.
