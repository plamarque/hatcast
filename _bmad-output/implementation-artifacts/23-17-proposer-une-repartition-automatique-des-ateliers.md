---
feature_branch: codex/23-17-repartition-ateliers
baseline_commit: b5ad7df332878c12cf2b3b894ec0e76f374322e5
---

# Story 23.17 — Proposer une répartition automatique des ateliers

Status: done

## Story

En tant qu’organisateur de stage ou d’entraînement, je veux remplir automatiquement les places des groupes dans Équipe, puis les ajuster manuellement, afin de satisfaire le plus de souhaits possible et d’équilibrer les groupes dans la limite de leurs places.

**Références :** CAP-4, CAP-10, AD-7, AD-8, AD-13 à AD-16, UX-DR11. **Prérequis :** 23.13, 23.14 et parcours de validation et confirmation de 23.15.

## Acceptance Criteria

Source : [epic 23](../planning-artifacts/association-groups/epics.md#story-2317--proposer-une-répartition-automatique-des-ateliers).

1. **Étant donné** un sondage à souhaits de nature Stage ou Entraînement, **lorsque** l’organisateur lance « Répartir automatiquement » depuis Équipe, **alors** les places libres des groupes sont remplies dans la grille du brouillon à partir des réponses et des capacités courantes. Coach reste manuel. Deux rôles alternatifs hors Coach sont utilisés directement, avec choix du périmètre seulement si plus de deux sont proposés.
2. **Étant donné** plusieurs créneaux alternatifs, **lorsque** HatCast construit la proposition, **alors** chaque personne est affectée au plus une fois parmi ces créneaux, uniquement à un créneau qu’elle a souhaité. Les refus et réponses inconnues sont exclus. Lorsqu’une place peut être proposée à chaque volontaire, la proposition répartit tous les volontaires éligibles.
3. **Étant donné** un créneau sursollicité et un autre disposant de places, **lorsque** la proposition est calculée, **alors** elle maximise le nombre de personnes affectées, privilégie celles n’ayant qu’un créneau possible lorsqu’elles sont en concurrence, puis exploite la souplesse de celles ayant plusieurs choix pour équilibrer la fréquentation. À capacités égales, rechercher des effectifs proches. À capacités différentes, tenir compte des taux d’occupation. Un créneau sans plafond conserve cette propriété.
4. **Étant donné** des capacités insuffisantes ou des souhaits incompatibles, **alors** la grille montre les effectifs et places restantes par groupe et un message indique les personnes sans place lorsque les créneaux souhaités sont complets. La répartition respecte les souhaits et capacités.
5. **Étant donné** une composition en brouillon contenant déjà des affectations manuelles, **lorsque** l’organisateur demande une proposition, **alors** les affectations encore compatibles sont conservées et prises en compte. Les autres, y compris les affectations manuelles devenues incompatibles, sont libérées puis recalculées selon les souhaits courants. L’organisateur peut déplacer, retirer ou ajouter des participants dans l’interface Équipe existante tout en respectant les souhaits, l’éligibilité et les places.
6. **Étant donné** la commande automatique, **lorsque** l’organisateur la lance, **alors** le serveur calcule et remplit les places dans une transaction sous le verrou utilisé par 23.14, avec les droits, souhaits, affectations et capacités courants. La libération des places incompatibles et le remplissage des places libres sont atomiques. Le brouillon reste modifiable. Seule la validation explicite déclenche le parcours de publication et de confirmation habituel.
7. **Étant donné** une répartition d’atelier, **alors** elle demeure indépendante du tirage des spectacles : aucune cote, formule de tirage pondérée, statistique d’équité ou historique de tirage n’intervient. Les chances et statistiques des spectacles restent identiques. La grille et les contrôles de composition existants sont réutilisés.

**Cas de recette :** deux groupes de 14 places, 10 volontaires uniquement pour le groupe 1, 8 uniquement pour le groupe 2 et 10 pour les deux. La proposition peut affecter les 28 personnes à raison de 14 dans chaque groupe, tout en respectant les souhaits. Vérifier également un total de volontaires supérieur à la capacité cumulée, un groupe sans plafond, une affectation manuelle préalable, un refus et un retrait de souhait après répartition, le choix de périmètre annulé et deux remplissages concurrents ou une réduction de capacité.

**Décisions validées :** départage pseudo-aléatoire stable par événement et personne à souhaits équivalents, équilibrage des effectifs dès qu’un créneau est sans plafond, équilibrage des taux d’occupation quand tous les créneaux sont plafonnés. Suite au retour de recette de Patrice, la répartition remplit directement les places du brouillon dans la grille Équipe. Deux groupes hors Coach sont pris en compte directement, un choix succinct est présenté si plus de deux rôles hors Coach sont proposés.

## Acceptance Criteria — Material 3 (UI)

réutiliser la grille Équipe, les sélecteurs et les contrôles Material partagés (M3-1), conserver les tokens et thèmes existants (M3-2), rendre les groupes, les compteurs, les conflits et les ajustements lisibles et accessibles au clavier et sur mobile avec cibles de 48 dp (M3-3). Navigation globale inchangée (M3-4 non applicable). Vérifier la checklist `docs/v2/technical/FRONTEND_UI.md` et documenter les écarts (M3-5, UX-DR11).

## Tasks / Subtasks

- [x] Conserver le calcul de répartition et le départage stable (AC 2–3).
- [x] Exécuter le calcul sous verrou et remplir les places libres dans une transaction (AC 5–7).
- [x] Remplacer l’interface par personne par la grille Équipe groupée et le bouton dans la barre d’actions habituelle (AC 1, 4–6, M3-1–5).
- [x] Tester droits, souhaits, capacité, affectations préalables, concurrence et indépendance du tirage (AC 1–7).
- [x] Filmer le parcours direct sur la pile H2 locale.
- [x] Mettre les documents et le contrat API en cohérence.

## Dev Notes

### Décisions métier validées avant le premier développement

| Question | Décision validée | Variante examinée |
| --- | --- | --- |
| Dernière place à souhaits équivalents | Ordre pseudo-aléatoire stable par événement et personne, sans historique. Un recalcul identique garde le même résultat. | Priorité à la première réponse, qui avantage les personnes disponibles dès l’ouverture. |
| Un groupe de 14 et un sans plafond, 20 personnes flexibles | Viser 10 et 10. Avec 32 personnes, viser 14 et 18. | Remplir le groupe limité en priorité, soit 14 et 6 pour 20. |
| Matin, Soir et Coach | Coach reste hors du calcul. Après le retour de recette, remplissage direct avec deux groupes hors Coach, choix succinct si plus de deux. | Mémoriser les alternatives dans le formulaire de l’événement. |

### Intégration et tests

- [Spécification CAP-4 et CAP-10](../specs/spec-association-groups/SPEC.md) et [architecture AD-7, 8 et 13–16](../planning-artifacts/architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md). Utiliser les identités des rôles offerts sur cet événement, sans déduire leur usage du libellé.
- [Équipe](../../apps/web/src/app/pages/event-detail/event-equipe-tab.ts) et [guide M3](../../docs/v2/technical/FRONTEND_UI.md). Isoler les ajustements locaux des actions qui enregistrent immédiatement une affectation.
- [Affectations](../../services/api/src/main/kotlin/com/hatcast/api/composition/CompositionSlotAssignmentService.kt) et [ARCH](../../ARCH.md). Verrouiller l’événement avant la composition. Ne déclencher ni publication ni demande de confirmation lors de l’application.
- Prérequis intégrés sur la base de départ — 23.13 souhaits et capacités, 23.14 affectations manuelles, 23.15 confirmations.
- Recette 14 + 14 — conserver les 10 et 8 choix uniques, puis répartir les 10 flexibles à raison de 4 et 6. Tester aussi un cas où une première affectation flexible doit être révisée pour maximiser le total.
- Hors périmètre — tirage, statistiques et historique des spectacles, liste d’attente, publication automatique.

## Dev Agent Record

### Première recette — historique de la version écartée

- Calcul par flot de coût minimal, avec départage stable par empreinte SHA-256 de l’événement et du participant. Les affectations manuelles éventuellement incompatibles sont signalées, et leur résolution est nécessaire pour appliquer.
- Prévisualisation en dialogue Material depuis Équipe. Les ajustements locaux par sélecteur Material sont validés ensemble sur le serveur. Après application, la grille habituelle reflète la composition et la validation reste explicite.
- AC 1–7 — 39 tests Kotlin (4 allocation, 35 événements), puis 5 tests ciblés après ajout du contrôle de souhait modifié et des droits d’application : cas 14 + 14, surcharge et choix uniques, capacité illimitée, capacités différentes, conservation d’une affectation par rôle et de Coach, prévisualisation sans écriture, refus, ajustements, révision obsolète, concurrence et statistiques.
- AC 1, 4–6 — 113 tests Angular ciblés (111 Équipe, 2 dialogue). Dialogue vérifié sur Chromium en 320, 390, 840 et 1280 px, clair et sombre, clavier/Prévisualiser/Escape, absence de débordement horizontal et boutons/champs de 48 px minimum.
- Recette vidéo mobile émulée (390 × 844, 34 s) sur H2 isolé : 14 + 14, annulation, retrait et réinsertion, réduction concurrente 13 + 14, recalcul, retour à 14 + 14 et application sans validation. Trace locale ignorée : `.local/recette-23-17/recette-finale.webm`. Un brouillon de démonstration demeure accessible via la stack locale sur le port 20066.
- Checklist M3 : composants et tokens Material, champs et boutons libellés, focus et contrastes clair/sombre vérifiés. La navigation globale est hors périmètre. La prévisualisation utilise le dialogue et les sélecteurs Material avec les compteurs par rôle de la grille Équipe. Aucun parcours sur téléphone physique ni suite exhaustive API/Web.

### Première version — fichiers historiques

- 23-17-proposer-une-repartition-automatique-des-ateliers.md
- sprint-status.yaml et planning-artifacts/association-groups/epics.md
- SPEC.md, DOMAIN.md, ARCH.md, spec-association-groups/SPEC.md et services/api/openapi/composition.yaml
- WorkshopAllocation.kt, CompositionSlotAssignmentService.kt, CompositionController.kt et tests API
- composition-api.service.ts, event-equipe-tab.* et workshop-allocation-dialog.*

### Change Log

- 2026-12-20 — Préparation, arbitrages validés, développement, tests et recette vidéo locale.

### Retour de recette Patrice — 20 décembre 2026

La version présentée n’est pas acceptée. Patrice a précisé qu’il attend une commande de remplissage automatique des places dans la grille Équipe existante, analogue au tirage d’un spectacle. Le parcours doit rendre le résultat immédiatement lisible par groupe et permettre les rares corrections directement sur les places.

- Stage de test : deux groupes de dix places, 17 volontaires. Le calcul propose 9/10 et 8/10 sans volontaire non affecté. Patrice a annulé sans appliquer (03:20–04:16).
- Démonstration du parcours de référence : cabaret, affectation préalable de Lætitia puis tirage et consultation des places dans Équipe (05:08–06:21).
- Le dialogue de répartition par personne ne répond pas à l’objectif d’usage. Reprendre la conception de la prévisualisation avec la grille existante.
- Anomalies constatées et enregistrées dans ISSUES.md (BUG-243 et BUG-244). Aucun correctif applicatif effectué lors de cette analyse.

### Nouvelle version — commande directe

- Direction validée par Patrice : un bouton analogue au tirage, remplissage des places dans la grille Équipe par groupe, affectations préalables conservées, ajustements sur les places usuelles.
- Hypothèse de conception : le clic écrit directement dans le brouillon, en cohérence avec le tirage. Deux rôles hors Coach sont utilisés directement. Pour plus de deux rôles hors Coach, seul un petit choix de périmètre précède le calcul. Ces détails restent à confirmer par la recette de Patrice.
- Retrait complet de l’ancien dialogue par personne et des routes preview/apply. La commande unique `POST .../composition/workshop/allocate` effectue le calcul à partir des réponses courantes sous le verrou événement puis composition et appelle les affectations auditées. Elle ne modifie aucun occupant existant, vérifie les incompatibilités préalables, renvoie les noms des volontaires sans place et ne publie pas la composition.
- 39 tests API ciblés réussis (dont 4 tests de l’algorithme et 35 tests événements), avec double commande simultanée, 13 + 14 puis 14 + 14, souhaits refusés ou inconnus, conservation de Coach, ajustements manuels et statistiques des spectacles. Les deux appels simultanés se sérialisent et retournent le brouillon conforme.
- 126 tests Angular ciblés réussis (Équipe et barre d’actions). Les tests vérifient l’absence de dialogue à deux groupes plus Coach et l’annulation du choix de périmètre ambigu. Recette responsive 320 sombre, 390 clair, 840 clair et 1280 sombre : chacun des deux en-têtes précède ses 14 places, aucun débordement horizontal et bouton d’au moins 48 px.
- Film Chromium mobile 390 × 844, 19 s : affectation manuelle préalable, clic unique, deux groupes de 14, retrait puis réaffectation via le sélecteur habituel. Le brouillon reste non validé, sans publication. Trace locale ignorée : `.local/recette-23-17/recette-directe.webm`.
- BUG-243 corrigé localement. BUG-244, spécifique à l’animation des spectacles, reste ouvert et hors de la story.
- Aucune suite complète ni téléphone physique. Le brouillon de démonstration est disponible sur la pile locale du worktree, port 20070.

### Deuxième retour de recette Patrice — Stage XXX

Le 20 décembre, la commande directe satisfait le cas courant : 18 disponibles, résultat 9 + 9. Le journal d’audit de la pile locale confirme 18 identités distinctes toutes compatibles avec leurs souhaits au moment de la première affectation. Après libération de trois places l’après-midi, une nouvelle commande les remplit.

La relance en cas de changement de souhait est refusée par le contrôle des affectations existantes. Céline doit être retirée manuellement après son refus, puis Nico reste l’après-midi bien qu’il ne souhaite plus que le matin. À la fin de la recette, l’API confirme 17 disponibles, 8 affectations le matin et 9 l’après-midi, avec Nico comme unique affectation incompatible. BUG-245 enregistre l’écart d’usage, BUG-246 le décalage ponctuel des compteurs à reproduire.

Patrice attend que la commande traite les souhaits modifiés lors d’un nouveau calcul. Il reste à préciser le sort d’une affectation manuelle incompatible. La story n’est pas validée dans son ensemble. Aucun changement de code pendant cette analyse.


### Décision Patrice après le deuxième retour de recette

Conserver toutes les affectations compatibles et recalculer les autres, même si elles ont été réalisées manuellement. Aucun changement de périmètre ni de commande UX. Les places devenues incompatibles sont libérées et les volontaires encore éligibles participent à nouveau au calcul. En cas de doublon entre deux groupes alternatifs, conserver une seule place compatible selon l’ordre stable des rôles et des indices.


### Correctif BUG-245 — vérification locale

- L’API conserve les affectations correspondant aux souhaits actuels, à l’éligibilité, à l’unicité et à la capacité. Elle libère les places incompatibles et calcule les nouvelles affectations sous verrou, en réutilisant les mutations de composition auditées. Coach et les rôles hors périmètre restent indépendants.
- 39 tests Kotlin ciblés réussis (35 événements et 4 calcul de répartition), avec priorité aux souhaits, invalidation de deux affectations manuelles, conservation exacte des autres places, dédoublonnage et absence de publication.
- Recette Chromium sur le stage H2 de test « Stage · relance après modification » : 18 volontaires, 9 + 9, retrait du souhait d’Alice, 8 + 9, retrait du souhait après-midi de Nico, déplacement automatique vers matin, 9 + 8. Les autres places restent identiques. Vidéo locale ignorée : `.local/recette-23-17/recette-relance.webm`. Les réponses ont été modifiées par l’API de la fixture puis la relance actionnée dans Équipe.
- La pile locale corrigée est disponible sur le port 20066. Le Stage XXX de Patrice conserve ses données pour sa propre recette. BUG-245 corrigé localement. BUG-246 reste à reproduire.

### Recette exacte rejouée par Codex — 20 décembre 2026

Copie du Stage XXX de Patrice dans la même saison et avec les mêmes personnes et souhaits initiaux. La recette reproduit les actions de la vidéo de Patrice depuis les contrôles réels : vote de Patrice le matin, répartition 9 + 9, libération de Hélène/Fermín/Emilie puis répartition 9 + 9, refus par procuration de Céline puis répartition 8 + 9, retrait du seul souhait d’après-midi de Nico puis répartition 9 + 8. Chaque composition est comparée aux souhaits courants, les identités sont uniques et les places compatibles conservées. Aucune publication ou validation. Le Stage XXX original et ses souhaits sont vérifiés inchangés.

BUG-246 reproduit dans le premier enregistrement. Correction du résumé utilisé pour recréer Dispos après un changement d’onglet (97 tests Angular détail événement/Dispos réussis). La reprise filmée finale confirme les compteurs 18/1/13 avant, puis 17/2/13 après Céline et Nico. Vidéo finale Chromium 390 × 844, 40 s, obtenue directement via l’interface. Trace locale ignorée : `.local/recette-23-17/recette-exacte-corrigee.webm`.

### Ajustement visuel de Patrice — BUG-247

Le titre du groupe et son compteur d’effectif sont désormais sur la même ligne, avec compteur insécable. Vérifié sur le cas « Groupe de l’aprem 8 / 10 », à 320 px (sombre), 390 et 1280 px (clair), sans débordement. 113 tests Angular Équipe réussis.


### Clôture locale — 20 décembre 2026

Patrice a accepté la recette et le dernier ajustement visuel, puis demandé la clôture locale. La règle retenue est le remplissage direct du brouillon par la commande Équipe, avec reprise des seules affectations devenues incompatibles, y compris manuelles. Les groupes sont présentés avec leur compteur sur une ligne. Vérifications finales : 39 tests API de la répartition et des événements (tâche Gradle à jour sur le dernier code API) et 223 tests Angular ciblés Équipe, actions de composition, détail événement et Dispos. Recette vidéo exacte sur copie locale du Stage XXX et contrôle responsive Chromium clair/sombre. Aucun test sur téléphone physique ni exécution des suites exhaustives. BUG-243, BUG-245, BUG-246 et BUG-247 sont clôturés avec la story. BUG-244 reste hors périmètre et ouvert. Les travaux de l’epic 26 sur le checkout d’intégration doivent rester non commités et préservés.
