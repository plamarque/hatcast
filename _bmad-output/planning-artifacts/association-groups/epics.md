---
stepsCompleted: [1, 2, 3, 4]
inputDocuments:
  - ../sprint-change-proposal-2026-12-17.md
  - ../../specs/spec-association-groups/SPEC.md
  - ../../specs/spec-association-groups/glossary.md
  - ../../specs/spec-association-groups/brownfield.md
  - ../../specs/spec-association-groups/configuration-contract.md
  - ../../specs/spec-association-groups/open-decisions.md
  - ../../specs/spec-association-groups/.memlog.md
  - ../architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md
  - ../architecture/architecture-association-groups-2026-10-27/.memlog.md
  - ../architecture/architecture-association-groups-2026-10-27/reviews/review-rubric.md
  - ../architecture/architecture-association-groups-2026-10-27/reviews/review-adversary.md
  - ../architecture/architecture-association-groups-2026-10-27/reviews/review-reality.md
  - ../../../docs/v2/technical/FRONTEND_UI.md
---

# HatCast — Découpage association-groups

## Vue d’ensemble

Révision validée le 22 décembre 2026. Les contrats des parcours livrés servent de référence de compatibilité. Les quatre nouvelles stories décrivent les évolutions du produit. Voir [le plan](../../../PLAN.md) pour les priorités.

## Inventaire des exigences

### Exigences fonctionnelles

- **CAP-1 — Vocabulaire contextuel.** Association ou Troupe selon le contexte, puis vocabulaire propre à chaque fiche, y compris dans les messages et noms accessibles.
- **CAP-2 — Identité et navigation :** afficher le logo seul dans la navigation, avec icône et nom lisible en repli ; groupe, saison et statistiques partagent le contexte autorisé, y compris au changement de groupe et en cas de données indisponibles.
- **CAP-3 — Tirage facultatif :** activation explicite par type ou format compatible pour les sélections ; sans tirage, interdire tirage et simulations dans l’API et masquer formules, calculs et informations de chance, y compris dans le choix manuel ; conserver affectation, publication, couleurs de participation, catégories et statistiques.
- **CAP-4 — Rôles et préférences :** catalogues autonomes par groupe initialisés depuis les modèles existants ; créer, renommer et archiver sans impact intergroupe, avec identités et références historiques stables ; préserver les besoins déjà offerts après archivage ; préférences par adhésion, initialisées sans changer leur sens ; statistiques par rôle, total par personne compté une fois par événement, regroupements théâtre préservés.
- **CAP-5 — Types :** catalogue autonome par groupe, création, renommage et archivage avec identité stable ; types avec choix locaux ou partagés explicitement, formats avec rôles, besoins par défaut et choix de confirmation à trois valeurs ; besoins propres à l’événement éditables et non écrasés silencieusement ; nature, type et catégorie restent distincts.
- **CAP-6 — Bénévolat :** défaut de groupe seul, obligatoire ou facultatif pour les nouveaux spectacles avec sélection ; en facultatif, candidatures joueur seul, bénévole seul ou les deux valides si les rôles sont offerts, pour soi comme par proxy ; rôles non offerts indisponibles.
- **CAP-7 — Confirmation facultative :** choix par type avec défaut de groupe et règle effective durable ; sans confirmation, validation établit un engagement « sélectionné », notifié sans tâche ni demande de confirmation, avec désistement ; déverrouillage préserve les engagements, revalidation inchangée silencieuse, retrait non inversé et remplacement validé notifié aux personnes entrante et sortante ; aucune présence réelle ni acceptation fictive déduite.
- **CAP-9 — Spectacles.** Profils initiaux et module réversible, actif pour les troupes existantes.
- **CAP-11 — Équipe.** Sélection de N disponibles ou par choix, manuelle ou assistée. Validation explicite.
- **CAP-12 — Sondages.** Consultations autonomes dans l’association, sur l’Accueil et à échéance dans l’agenda.
- **CAP-10 / Q-4 — Agenda de saison**. Les admins et organisateurs de la saison
  créent un brouillon avec titre et date de début. Les organisateurs modifient
  les informations générales de tous les événements de leur saison, quel que
  soit leur créateur. Les droits actuels d’archivage restent applicables. La timeline présente des
  événements informatifs, à disponibilité simple ou à sélection par rôle.
  La visibilité reprend les règles des spectacles et la publication publique
  conserve son opt-in. Une annonce n’attend aucune réponse. La disponibilité
  simple décompte Dispo, Pas dispo et Non renseigné.
- **CAP-8 / Q-5 — Séries d’événements**. Report maintenu.

### Exigences non fonctionnelles et de préservation

- **NFR-1 — Continuité :** conserver identités, accès, adhésions, données théâtre, événements, disponibilités, affectations, historique, audit et snapshots de chances ; pas de réinterprétation silencieuse.
- **NFR-2 — Isolation et sécurité :** dériver l’autorité du groupe depuis événement, saison ou adhésion et les permissions existantes ; vérifier chaque référence ; agrégats multigroupes résolus par élément ; mutations et audit transactionnels, notifications après commit (AD-14).
- **NFR-3 — Stabilité temporelle :** les règles effectives et besoins résolus à la création ne sont pas modifiés par les défauts ultérieurs ni par un changement de type ; aucun éditeur implicite de règle de confirmation ou de bénévolat par événement (AD-13).
- **NFR-4 — Compatibilité :** préserver clés historiques et cas spéciaux dont `deplacement`, préférences vides dynamiques « tous les rôles » et disponibilités wildcard ; préparer correspondance, vérifications, transition mixte et retour arrière, y compris anciens clients PWA et lecteurs d’état (AD-15).
- **NFR-5 — Accessibilité et responsive :** mobile-first et desktop, Material 3 et tokens, navigation clavier, noms accessibles, contrastes et sens indépendant de la couleur ; appliquer la checklist UX-DR11.
- **NFR-6 — Cohérence :** UI et exports partagent le calcul statistique ; les états sélectionné et confirmé restent distincts, sans déduction de présence réelle ; les données d’un groupe ne contaminent pas un autre.

### Exigences architecturales complémentaires

- **AD-1 :** évolution ciblée de la V2 Angular / Kotlin-Spring / PostgreSQL existante, sans fork par activité, moteur générique ni infrastructure nouvelle.
- **AD-2 / AD-3 / AD-5 :** identités indépendantes des libellés, non recyclées ; catalogues persistants autonomes, sans héritage dynamique ; archives résolubles pour références et besoins existants, exclues des nouveaux choix.
- **AD-6 :** préférences portées par adhésion ; ancienne mutation globale ambiguë échoue explicitement et ne propage plus ; préparer transition des anciens clients.
- **AD-7 / AD-8 :** préserver calculs et regroupements théâtre, candidatures wildcard et parité existante ; rôles ajoutés comptés et éligibles au tirage autorisé, sans classification implicite ; ordre historique puis ordre stable du catalogue avec départage par identité, exclusions inter-rôles conservées. Tirage et simulation soumis à la méthode effective et au périmètre d’équité. Les activités hors spectacle restent exclues de l’historique de tirage, du rejeu, de l’équité et des statistiques des spectacles.
- **AD-9 :** profil à la création, spectacles initialisés avec tirage autorisé, bénévolat obligatoire si proposé et confirmation requise par défaut.
- **AD-10 :** formes grammaticales explicites avec repli commun, y compris messages serveur et accessibilité ; ne pas réécrire audit ni contenu rédigé.
- **AD-4 / AD-11 / AD-12 :** statut persistant `SELECTED`, API `selected`, distinct de `CONFIRMED` et du brouillon ; engagements et équipe complète reconnus sans libellé fictif ; proxy, retrait, notifications, tâches, rappels et lecteurs cohérents.
- **AD-13 / AD-14 / AD-15 :** résolution serveur transactionnelle sur vue cohérente, autorisation contextualisée et transition compatible documentée avant toute opération réelle. Aucune migration exécutée dans ce cadrage.
- **AD-16**. Événement et timeline communs, dates de début et fin, trois modes, publication publique distincte et capacité contrôlée par rôle.

- **AD-17 / AD-18.** Séparer réponses et constitution, distinguer consultation autonome et disponibilité datée.

### Exigences UX

- **UX-1 :** afficher le logo seul dans la navigation, avec icône et nom lisible en repli ; conserver un contexte cohérent et autorisé pour navigation et raccourcis.
- **UX-2 :** appliquer les termes communs et spécialisés aux libellés, formes grammaticales, aides, erreurs, noms accessibles et messages ; employer les mots communs pour le chrome multigroupe.
- **UX-3 :** sans tirage, retirer les commandes de tirage et formule et toute présentation de chance, sans masquer les actions manuelles, catégories, filtres ou états de participation.
- **UX-4 :** distinguer clairement sélectionné, confirmé, en attente et retrait sans dépendre uniquement de la couleur ; ne pas proposer d’action de confirmation aux sélectionnés sans confirmation.
- **UX-5 :** fournir les réglages autorisés de groupe, catalogues, préférences et type avec états d’erreur, repli, archivage et besoins existants compréhensibles ; composants Material, tokens, clavier et cibles tactiles selon UX-DR11.
- **UX-6 :** conserver les parcours et composants de disponibilité self/proxy, leur comportement mobile et les règles de participation applicables à chaque événement.

### Carte de couverture

| Capacités | Stories et parcours |
|---|---|
| CAP-1, CAP-2, CAP-9 | 23.2, 23.23 et 23.24 · identité et vocabulaire |
| CAP-4, CAP-5, CAP-6 | 23.3a, 23.3, 23.5, 23.23, 23.24, 23.4 et 23.7 · catalogues, préférences et bénévolat |
| CAP-10 | 23.10 à 23.20, 23.22 et 23.24 · agenda et création |
| CAP-3, CAP-7, CAP-11 | 23.6a, 23.6, 23.13 à 23.15, 23.17, 23.24 et 23.26 · équipe, équité et confirmation |
| CAP-12 | 23.25 · sondages autonomes |

## Epic et stories

## Epic 23 : Organiser les activités de son association avec HatCast

Les associations configurent leurs types, choix, règles et module Spectacles, recueillent les disponibilités et organisent leurs sélections avec ou sans tirage et confirmation, en préservant les usages et données théâtre.

L’agenda de saison rassemble aussi les annonces, rendez-vous ouverts,
entraînements et stages. L’epic couvre CAP-1 à CAP-7, CAP-9 à CAP-12.

### Référence historique des parcours agenda, stages et ateliers

| Repère | Résultat et critères à reprendre |
|---|---|
| A1 | Un admin ou organisateur de la saison crée un brouillon dans l’éditeur existant avec titre et date. La fin reprend la date de début par défaut. Les horaires inconnus restent vides et les renseignements peuvent suivre. Refuser les écritures hors périmètre et préserver formats, slugs et fiches publiques existants. |
| A2 | Un membre voit l’annonce publiée dans la timeline, encore visible au second jour. Un brouillon garde sa visibilité actuelle. L’API refuse les réponses et aucun rappel de dispo ne part. La publication publique garde son opt-in et ses champs requis. |
| A3 | Le bureau estime les présences. Réutiliser le parcours de sondage sans imposer son format. Compter une fois par personne, avec trois états distincts et les mêmes règles pour soi et par proxy. Accueil, agenda et détail concordent. Aucune affectation, confirmation ni alerte d’équipe incomplète. |
| B1 | L’organisateur réutilise le catalogue du groupe en respectant la frontière d’activation de 23.3a et 23.3. Les paramètres du type restent des valeurs initiales. Conserver les souhaits et affectations après renommage et refuser les clés d’un autre groupe. Un stage ou un atelier peut proposer plusieurs créneaux comme rôles, recueillir les souhaits et rester un sondage sans sélection. |
| B2 | Pour un rôle offrant 12 places, accepter 20 souhaits et valider à 9. Refuser la 13e affectation même en concurrence. Un rôle sans plafond permet de sélectionner dès le premier souhait. Masquer les chances dans les listes de candidats, réponses et snapshots. |
| B3 | Les personnes retenues confirment, refusent ou sont remplacées selon les règles actuelles. Préserver les confirmations à la revalidation et vérifier audit, libellés, préférences et absence de doublons. Les places inutilisées ne déclenchent aucun rappel de vacance. |

**Condition A2.** Avant d’exposer les événements hors spectacle, appliquer la
règle commune livrée par 23.6a et vérifier le refus API du tirage et de la
simulation. Comparer les probabilités, prédécesseurs, avertissements de rejeu
et statistiques des spectacles avant et après ajout d’un stage et d’un
entraînement. Refaire la comparaison avec une composition manuelle validée
pour B2. Le réglage de priorité des rôles et la confirmation facultative
de 23.26 ne sont pas requis pour ces parcours.

Réutiliser l’éditeur, la timeline et les onglets Infos, Dispos et Équipe selon
le mode. Vérifier la checklist Material 3, le clavier, le mobile, les intitulés
longs et l’absence de tâches inapplicables. La vue mensuelle de Mon agenda
relève de 23.20. La création depuis un jour du calendrier reste reportée.
Les arbitrages Q-4 portent
sur les liens hors saison, les valeurs
par nature, le filtre et les changements après réponse ou affectation.

### Story 23.1 : Employer un vocabulaire commun aux associations

Périmètre repris par **23.23**. Identifiant historique conservé pour la traçabilité.

### Story 23.2 : Reconnaître son groupe dans la navigation

En tant que membre de plusieurs groupes, je veux voir l’identité du groupe auquel mène le menu, afin de naviguer vers le bon groupe, sa saison et ses statistiques en confiance.

**Références :** CAP-2, AD-10, AD-14, UX-DR11.

**Critères d’acceptation :**

1. **Étant donné** un groupe accessible résolu, **lorsque** le menu de groupe est affiché, **alors** son déclencheur présente le logo seul sur mobile et ordinateur, avec le nom complet dans le libellé accessible et l’infobulle.
2. **Étant donné** un logo absent ou indisponible, **lorsque** le déclencheur est affiché, **alors** l’icône de groupe et son nom sont visibles. Sur mobile, son nom reste lisible et les contrôles restent utilisables.
3. **Étant donné** le contexte de groupe autorisé, **lorsque** j’ouvre les destinations Groupe, Saison ou Statistiques, **alors** chacune correspond à ce même contexte et respecte les droits existants.
4. **Étant donné** un changement de groupe, **lorsque** la navigation est résolue à nouveau, **alors** l’identité et les destinations reflètent le nouveau contexte autorisé, sans afficher les données du groupe précédent.
5. **Étant donné** un chargement en cours, un échec ou une saison indisponible, **lorsque** le contexte ne peut pas être résolu, **alors** l’interface présente un état adapté et ne propose pas une destination fondée sur un contexte périmé ou non autorisé.
6. **Étant donné** un événement dans une vue multigroupe, **lorsque** ses données sont affichées ou ouvertes, **alors** son propre groupe autorisé détermine son contexte, indépendamment du dernier groupe mémorisé dans la navigation.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle de story et la checklist `docs/v2/technical/FRONTEND_UI.md` aux surfaces modifiées ; documenter les points non applicables ou dérogations.

### Story 23.3a : Préparer les catalogues de rôles par groupe

En tant que responsable technique, je veux préparer des catalogues de rôles propres à chaque groupe, afin de préserver les données existantes avant d’activer les rôles personnalisés.

**Références :** CAP-4, AD-2, AD-3, AD-5, AD-14, AD-15.

**Critères d’acceptation :**

1. Chaque groupe nouveau ou existant dispose de définitions autonomes initialisées depuis les modèles existants ; leurs identités restent stables et les clés historiques conservent leur sens.
2. Les références sont résolues et vérifiées dans le contexte du groupe autorisé. Les données, affectations, historiques et audits existants sont préservés ; une correspondance vérifiable, une transition compatible et un retour arrière sont préparés avant toute opération réelle.
3. Les définitions archivées restent résolubles pour les références existantes et les besoins déjà offerts restent utilisables.
4. Cette étape ne propose pas de nouveaux rôles personnalisés dans les événements ni ne permet leur activation par un autre chemin avant la livraison complète de 23.3. Les rôles historiques restent utilisables comme auparavant.

**UI : N/A** — préparation technique sans nouvelle interface.

### Story 23.3 : Gérer les rôles de son groupe

En tant qu’administrateur de groupe, je veux créer, renommer et archiver les rôles propres à mon groupe, afin de décrire ses activités sans modifier les rôles des autres groupes.

**Références :** CAP-4, AD-2, AD-3, AD-5, AD-7, AD-8, AD-14, AD-15, UX-DR11. **Prérequis :** 23.3a.

Les nouveaux rôles ne sont activés qu’avec la prise en charge complète des parcours et statistiques ci-dessous.

**Critères d’acceptation :**

1. **Étant donné** un groupe nouveau ou existant, **lorsque** son catalogue est initialisé, **alors** il contient ses propres définitions issues des modèles existants. Une modification ultérieure des modèles ou d’un autre groupe ne modifie pas ce catalogue.
2. **Étant donné** les droits d’administration existants, **lorsque** je crée ou renomme un rôle, **alors** il possède une identité stable, indépendante de son libellé ; le nom courant apparaît dans les vues courantes et les traces d’audit historiques restent intactes.
3. **Étant donné** un rôle archivé, **lorsque** je crée de nouveaux besoins, **alors** il n’est plus proposé. Les besoins déjà offerts dans les événements existants restent lisibles et utilisables pour les candidatures et affectations ; aucune place ni donnée n’est supprimée.
4. **Étant donné** deux groupes, **lorsque** une définition est créée, modifiée ou archivée dans l’un, **alors** le catalogue et les références de l’autre restent inchangés. L’API rejette une référence qui n’appartient pas au groupe autorisé.
5. **Étant donné** les rôles et événements historiques, **lorsque** le catalogue est introduit, **alors** les clés et leur sens, les affectations, l’historique et l’audit sont préservés. La transition prévoit une correspondance vérifiable et un retour arrière avant toute exécution réelle.
6. **Étant donné** un rôle ajouté, **lorsqu’il** est proposé sur un événement, **alors** il ne reçoit pas implicitement la sémantique `player` ou `volunteer`. Les rôles historiques continuent de fonctionner comme auparavant.

7. **Étant donné** un rôle personnalisé offert sur un événement, **lorsque** ses besoins, disponibilités, affectations manuelles et tirages sont utilisés, **alors** tous ces parcours le prennent en charge dès cette livraison, avec les facteurs communs, son historique propre, l’ordre historique suivi de l’ordre stable du catalogue et les exclusions inter-rôles existantes ; il n’est pas assimilé à `player` ou `volunteer` et la parité conserve son périmètre.
8. **Étant donné** un rôle historique ou personnalisé, **lorsque** les statistiques ou exports sont consultés, **alors** disponibilités, sélections et retraits sont calculés par rôle avec le libellé courant ; une personne multirôle compte au plus une fois par événement dans le total, sans perdre ses compteurs par rôle.
9. **Étant donné** les données théâtre, les réponses wildcard et les catégories, **lorsque** statistiques et exports sont calculés, **alors** les prédicats, regroupements Jeu, Décorum et Bénévolat et filtres historiques sont préservés ; les rôles ajoutés ne sont pas classés implicitement, aucun rôle ni donnée ne fuit entre groupes et un calcul commun alimente interface et exports. Une sélection ne prouve pas une présence réelle.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle de story et la checklist `docs/v2/technical/FRONTEND_UI.md` aux surfaces modifiées ; documenter les points non applicables ou dérogations.

### Story 23.4 : Choisir ses rôles préférés pour chaque groupe

**Périmètre Spectacles.** Cette règle concerne les rôles de spectacle de la troupe. Les choix des événements génériques restent indépendants.

En tant que membre de plusieurs groupes, je veux définir mes préférences de rôles séparément dans chacun, afin que mes choix correspondent aux activités de chaque association.

**Références :** CAP-4, AD-3, AD-6, AD-14, AD-15, UX-DR11.

**Critères d’acceptation :**

1. **Étant donné** que j’accède aux préférences de rôles depuis un contexte de groupe identifié, **lorsque** je les consulte ou les modifie, **alors** l’interface indique clairement le groupe concerné et présente ses rôles et mes préférences pour cette adhésion.
2. **Étant donné** deux adhésions, **lorsque** je modifie mes préférences dans l’une, **alors** celles de l’autre restent inchangées. Une référence à un rôle d’un autre groupe est rejetée par l’API.
3. **Étant donné** des préférences historiques explicites, **lorsque** les préférences par groupe sont initialisées, **alors** elles conservent leur signification. Une préférence historique vide continue de signifier tous les rôles du groupe, y compris les rôles ajoutés ultérieurement.
4. **Étant donné** un ancien client ou une requête sans contexte de groupe, **lorsqu’une** modification de préférences est ambiguë, **alors** elle échoue explicitement sans écraser les préférences des adhésions. La transition de ces clients est définie avant déploiement.
5. **Étant donné** un rôle archivé ou une réponse historique wildcard, **lorsque** les préférences et disponibilités existantes sont lues, **alors** leur sens et les références historiques sont préservés ; les nouveaux choix respectent le catalogue actif.
6. **Étant donné** que j’appartiens à plusieurs groupes, **lorsque** j’accède aux préférences de chacun, **alors** je peux identifier sans ambiguïté le groupe concerné et modifier ses préférences séparément. Mon nom et mon genre restent communs à mon profil.

Le chemin précis — sélecteur dans les préférences ou accès depuis chaque groupe — est à concevoir ; il doit rester clair et praticable pour tous les groupes accessibles.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle de story et la checklist `docs/v2/technical/FRONTEND_UI.md` aux surfaces modifiées ; documenter les points non applicables ou dérogations.

### Story 23.5 : Définir les types d’événements de son groupe

En tant qu’administrateur de groupe, je veux gérer des types d’événements adaptés à nos activités, afin de réutiliser des besoins de rôles sans configurer chaque événement à partir de zéro.

**Références :** CAP-5, AD-2, AD-3, AD-5, AD-13, AD-14, AD-15, UX-DR11.

**Critères d’acceptation :**

1. **Étant donné** un groupe nouveau ou existant, **lorsque** son catalogue est initialisé, **alors** il possède ses propres types issus des modèles existants, sans héritage dynamique des modifications ultérieures des modèles ou des autres groupes.
2. **Étant donné** les droits d’administration existants, **lorsque** je crée, renomme ou archive un type, **alors** son identité reste stable et n’est jamais recyclée. Son nom courant apparaît dans les vues courantes, tandis que l’audit historique est préservé.
3. **Étant donné** un type actif, **lorsque** je définis ses besoins de rôles par défaut, **alors** seuls les rôles autorisés de ce groupe sont proposés. La nature de l’événement, le type et la catégorie restent distincts. Un événement informatif ou à disponibilité simple peut être créé sans configurer de type personnalisé.
4. **Étant donné** un nouvel événement individuel, **lorsque** je choisis un type, **alors** ses besoins sont repris comme valeurs initiales et restent modifiables pour cet événement. Des besoins explicitement fournis et valides sont respectés.
5. **Étant donné** un événement existant, **lorsque** les besoins par défaut de son type changent ou que je change son type, **alors** ses besoins ne sont pas réinitialisés silencieusement.
6. **Étant donné** un type archivé, **lorsque** je crée un événement, **alors** il n’est plus proposé ; les événements qui le référencent restent lisibles et utilisables. Les clés et comportements historiques, notamment ceux de `deplacement`, sont préservés.
7. **Étant donné** plusieurs groupes, **lorsqu’un** type est modifié dans l’un, **alors** les autres catalogues restent inchangés et l’API refuse toute référence hors du groupe autorisé.
8. **Étant donné** une nature et un type d’événement, **lorsque** l’organisateur ouvre l’éditeur, **alors** seuls les champs applicables sont proposés. La billetterie est réservée aux spectacles, indépendamment du nom du type personnalisé ; le changement de contexte ne rend pas un champ masqué obligatoire et n’envoie pas sa valeur.
9. **Étant donné** un type personnalisé, **lorsque** l’administrateur le définit, **alors** il le rattache à une nature d’événement. Les nouveaux choix sont regroupés par nature ; une activité sans type personnalisé reste possible. L’API refuse les références incompatibles et un type déjà utilisé conserve sa nature. Les clés historiques restent compatibles. Le sondage de disponibilité historique reste un parcours distinct des choix de spectacle.
10. Les spectacles apparaissent en premier. Un titre et une date suffisent avec le type de spectacle présélectionné. Pour les autres activités, la demande de disponibilités simples reste facultative.
11. Les archives se consultent séparément. La confirmation d’archivage identifie le type et son activité. L’éditeur signale un homonyme actif et exige une confirmation avant de retirer les besoins lors d’un changement de nature.

Le choix de confirmation associé au type est introduit avec le parcours de confirmation facultative, sans changement rétroactif des événements existants.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle de story et la checklist `docs/v2/technical/FRONTEND_UI.md` aux surfaces modifiées ; documenter les points non applicables ou dérogations.

### Story 23.6a : Préserver l’équité des spectacles dans l’agenda

En tant que membre, je veux que les activités associatives préservent les chances et statistiques des spectacles, afin de retrouver un agenda commun sans modifier l’équité des sélections.

**Références :** CAP-3, CAP-10, AD-7, AD-8, AD-13 à AD-16, Correct Course A2 et B2, UX-DR11. **Prérequis :** 23.10 pour les données d’événement nécessaires ; cette story précède l’exposition des événements hors spectacle en 23.11.

**Critères d’acceptation :**

1. **Étant donné** un événement de saison, **lorsque** sa nature et son mode sont résolus, **alors** une règle serveur commune autorise le tirage uniquement pour un spectacle en mode sélection avec tirage activé. Les événements historiques conservent leur comportement et leurs données après transition compatible.
2. **Étant donné** un événement hors spectacle, **lorsqu’une** requête de tirage ou de simulation est soumise, **alors** le serveur la refuse, y compris si le défaut du groupe active le tirage.
3. **Étant donné** un événement dont le tirage est désactivé, **lorsque** ses parcours sont consultés, **alors** les commandes, formules, explications et données de chance ne sont pas exposées, y compris dans les choix manuels, réponses et nouveaux snapshots. Les actions manuelles applicables et les couleurs de participation restent disponibles.
4. **Étant donné** une saison de spectacles de référence, **lorsqu’un** stage et un entraînement sont ajoutés, **alors** les probabilités, prédécesseurs, avertissements de rejeu et statistiques des spectacles restent identiques dans les vues et exports. Une sélection manuelle validée hors spectacle reste exclue de ces calculs. Les rapports généraux par rôle conservent leur périmètre propre.
5. **Étant donné** un spectacle avec tirage activé, **lorsqu’un** tirage ou une simulation est exécuté, **alors** tous les rôles offerts restent éligibles et les règles, résultats historiques et snapshots de chances sont préservés.
6. **Étant donné** la transition des événements historiques et des clients, **lorsqu’elle** est préparée, **alors** la correspondance, les vérifications, la compatibilité des lecteurs et le retour arrière sont documentés avant toute opération réelle.

La règle partagée est livrable sans l’éditeur de priorité ni les réglages de groupe de 23.6. Les scénarios de stage et de sélection validée peuvent utiliser des données de recette avant l’ouverture des parcours correspondants.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle et la checklist `docs/v2/technical/FRONTEND_UI.md` aux surfaces modifiées ; vérifier clavier, mobile, états accessibles et absence de données de chance ; documenter les points non applicables ou dérogations.

### Story 23.6 : Organiser une sélection sans tirage et régler la priorité des rôles

En tant qu’administrateur de groupe, je veux désactiver le tirage pour les nouveaux spectacles ou régler la priorité des rôles lorsqu’il est actif, afin d’organiser les sélections selon les besoins de mon association.

**Références :** CAP-3, CAP-4, AD-7, AD-8, AD-9, AD-13, AD-14, AD-15, UX-DR11. **Prérequis :** 23.6a pour la règle commune d’éligibilité et d’isolation.

**Critères d’acceptation :**

1. **Étant donné** un nouveau groupe, **lorsqu’il** est créé, **alors** le tirage est autorisé par défaut. Un administrateur autorisé peut modifier ce défaut pour les nouveaux spectacles en mode sélection.
2. **Étant donné** le défaut de tirage du groupe, **lorsqu’un** événement individuel est créé, **alors** le serveur résout et conserve sa règle effective. Seul un spectacle en mode sélection peut hériter d’un tirage activé. Un changement ultérieur du défaut ne modifie pas le comportement des événements existants.
3. **Étant donné** un événement dont le tirage est désactivé, **lorsqu’un** utilisateur consulte ses parcours, **alors** les commandes de tirage et de simulation, choix de formule, pourcentages, couleurs de probabilité et explications de chance ne sont pas présentés, y compris dans le choix manuel de candidats.
4. **Étant donné** ce même événement, **lorsqu’une** requête tente d’exécuter ou de simuler un tirage, **alors** l’API la refuse ; les parcours de candidats ne divulguent pas de données de chance tout en restant utilisables pour l’affectation manuelle.
5. **Étant donné** un événement sans tirage, **lorsque** l’organisateur prépare et publie sa sélection, **alors** l’affectation manuelle, les couleurs de participation, la gestion des catégories et leurs filtres statistiques restent disponibles.
6. **Étant donné** les paramètres de tirage, **lorsqu’un** administrateur autorisé consulte ou modifie la priorité des rôles, **alors** une section dédiée affiche leur ordre et explique que les rôles traités en premier peuvent réduire les candidatures disponibles pour les suivants. Le nouvel ordre s’applique aux tirages et simulations futurs ; les résultats et snapshots déjà enregistrés ne sont pas réécrits.
7. **Étant donné** un groupe sans ordre personnalisé, **lorsqu’un** tirage ou une simulation est effectué, **alors** les rôles historiques conservent leur ordre existant et les rôles ajoutés suivent l’ordre stable du catalogue avec départage par identité. Sur un spectacle avec tirage activé, tous les rôles offerts sont inclus ; facteurs communs, historique propre, exclusions entre rôles et périmètre de parité existant sont préservés.
8. **Étant donné** des événements théâtre existants, **lorsque** cette capacité est introduite, **alors** leurs règles, données et snapshots historiques de chances sont préservés ; la transition et le retour arrière sont documentés avant toute opération réelle.

**Décision Patrice du 27 octobre 2026 :** priorité modifiable dans un réglage dédié au tirage ; ordre décrit par AD-8 utilisé comme valeur initiale. Cette décision fait évoluer AD-8 ; le contrat d’architecture est aligné sur cette décision.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle de story et la checklist `docs/v2/technical/FRONTEND_UI.md` aux surfaces modifiées ; documenter les points non applicables ou dérogations.

### Story 23.7 : Rendre le bénévolat facultatif

**Périmètre Spectacles.** Cette règle concerne les rôles de spectacle de la troupe. Les choix des événements génériques restent indépendants.

En tant qu’administrateur de groupe, je veux décider si une disponibilité implique aussi une candidature bénévole, afin que les membres puissent répondre selon l’organisation de leur association.

**Références :** CAP-6, AD-9, AD-13, AD-14, AD-15, UX-DR11.

**Critères d’acceptation :**

1. **Étant donné** un nouveau groupe, **lorsqu’il** est créé, **alors** le bénévolat est obligatoire par défaut lorsque l’événement propose des places bénévoles. Un administrateur autorisé peut rendre cette obligation facultative pour les nouveaux événements.
2. **Étant donné** le réglage du groupe, **lorsqu’un** événement individuel est créé, **alors** le serveur résout et conserve sa règle effective. Modifier le réglage ne change ni les événements existants ni leurs réponses. Aucun réglage distinct n’est ajouté au type ou à l’événement.
3. **Étant donné** un événement où le bénévolat est facultatif et où les rôles correspondants sont offerts, **lorsqu’une** disponibilité est saisie pour soi ou par proxy, **alors** les candidatures joueur seul, bénévole seul et les deux sont acceptées selon les mêmes règles.
4. **Étant donné** un rôle non offert sur l’événement, **lorsqu’une** disponibilité est saisie, **alors** ce rôle ne peut pas être choisi. Les rôles personnalisés ne sont pas automatiquement assimilés à `player` ou `volunteer`.
5. **Étant donné** un événement dont la règle effective conserve le bénévolat obligatoire, **lorsqu’une** disponibilité est saisie pour soi ou par proxy, **alors** le comportement historique applicable est conservé. Les réponses historiques, notamment wildcard, ne sont pas réécrites lors de leur lecture.
6. **Étant donné** les formulaires de disponibilité, **lorsque** l’utilisateur répond sur mobile ou au clavier, **alors** les choix et éventuelles obligations sont compréhensibles et accessibles, conformément à la checklist Material 3.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle de story et la checklist `docs/v2/technical/FRONTEND_UI.md` aux surfaces modifiées ; documenter les points non applicables ou dérogations.

### Story 23.8a : Préparer la compatibilité de l’état sélectionné

Périmètre repris par **23.26**. Identifiant historique conservé pour la traçabilité.

### Story 23.8 : Sélectionner sans demander de confirmation

Périmètre repris par **23.26**. Identifiant historique conservé pour la traçabilité.

### Story 23.9 : Adapter le vocabulaire à son groupe

Périmètre repris par **23.23**. Identifiant historique conservé pour la traçabilité.

### Story 23.10 : Créer un événement de saison avec ses dates

En tant qu’administrateur ou organisateur de saison, je veux créer un brouillon avec un titre et une date, afin d’inscrire un rendez-vous à l’agenda dès que je le connais.

**Références :** CAP-10, AD-14 à AD-16, Correct Course A1, UX-DR11.

**Critères d’acceptation :**

1. **Étant donné** une saison sur laquelle j’ai les droits de création, **lorsque** je saisis un titre et une date de début dans le formulaire existant, **alors** je peux enregistrer un brouillon.
2. **Étant donné** une date de fin non renseignée, **lorsque** j’enregistre, **alors** elle reprend la date de début. Je peux saisir une date de fin ultérieure.
3. **Étant donné** des informations encore inconnues, **lorsque** j’enregistre, **alors** les horaires, le lieu et les autres renseignements peuvent rester vides et être complétés ultérieurement. Une heure inconnue reste distincte de minuit.
4. **Étant donné** une demande de création hors saison autorisée, **lorsque** elle atteint le serveur, **alors** elle est refusée. Les règles actuelles de visibilité des brouillons s’appliquent.
5. **Étant donné** des données existantes et des clients PWA anciens, **lorsque** la transition a lieu, **alors** les formats, slugs et fiches publiques sont préservés et les écritures des anciens clients conservent les nouveaux champs.
6. **Étant donné** un organisateur de saison, **lorsqu’il** modifie les informations générales d’un événement de sa saison créé par lui ou par une autre personne, **alors** la modification est autorisée et auditée. Une modification hors de sa saison est refusée par le serveur.
7. **Étant donné** une demande d’archivage ou d’administration des organisateurs ou catégories, **lorsqu’elle** est soumise, **alors** les permissions distinctes existantes sont appliquées.

**Décision :** les organisateurs de saison peuvent modifier les informations générales de tous les événements de leur saison. Les droits d’archivage restent ceux en vigueur.

**Acceptance Criteria — Material 3 (UI) :** réutiliser les composants Material et tokens HatCast, assurer clavier et cibles tactiles sur mobile, appliquer M3-1 à M3-5 du modèle et la checklist `docs/v2/technical/FRONTEND_UI.md` ; documenter les points non applicables ou dérogations.

### Story 23.11 : Publier une annonce dans la timeline

En tant qu’organisateur, je veux publier une annonce sans demander de réponse, afin que les membres retrouvent les dates de la saison.

**Références :** CAP-10, AD-7, AD-8, AD-14 à AD-16, Correct Course A2, UX-DR11. **Prérequis :** 23.10 et 23.6a avant exposition des événements hors spectacle.

**Critères d’acceptation :**

1. **Étant donné** une annonce publiée, **lorsqu’un** membre autorisé consulte la timeline, **alors** il la voit jusqu’à sa date de fin, y compris le deuxième jour d’un événement sur plusieurs jours. Un brouillon garde sa visibilité actuelle.
2. **Étant donné** une annonce informative, **lorsqu’elle** est consultée ou qu’une réponse est soumise, **alors** aucune action ou tâche de disponibilité n’est affichée, l’API refuse la réponse et aucun rappel de disponibilité n’est envoyé.
3. **Étant donné** une publication publique, **lorsqu’elle** est demandée, **alors** elle exige un opt-in distinct et les informations publiques requises.
4. **Étant donné** un événement hors spectacle, **lorsqu’un** tirage ou une simulation est demandé, **alors** le serveur le refuse. Ajouter un stage et un entraînement à une saison de spectacles préserve les probabilités, prédécesseurs, avertissements de rejeu et statistiques des spectacles.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle et la checklist `docs/v2/technical/FRONTEND_UI.md` aux surfaces modifiées ; vérifier clavier, mobile, libellés longs et absence de tâches inapplicables ; documenter les points non applicables ou dérogations.

### Story 23.12 : Estimer les présences à un événement ouvert

En tant que membre, je veux indiquer si je suis disponible, afin que le bureau estime le nombre de participants.

**Références :** CAP-10, AD-14 à AD-16, Correct Course A3, UX-DR11. **Prérequis :** 23.11.

**Critères d’acceptation :**

1. **Étant donné** un événement ouvert aux réponses simples, **lorsqu’un** membre répond ou reste sans réponse, **alors** Dispo, Pas dispo et Non renseigné restent distincts et chaque membre est compté une seule fois.
2. **Étant donné** un proxy autorisé, **lorsqu’il** saisit une réponse, **alors** les mêmes règles que pour une saisie personnelle s’appliquent. L’accueil, l’agenda et le détail affichent des états et comptes cohérents.
3. **Étant donné** une réponse simple, **lorsqu’elle** est enregistrée, **alors** le parcours réutilise l’interaction de sondage existante sans imposer son format à l’événement. Aucune affectation, confirmation ou alerte d’équipe incomplète n’est créée.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle et la checklist `docs/v2/technical/FRONTEND_UI.md` ; vérifier clavier, mobile, libellés longs et absence de tâches inapplicables ; documenter les points non applicables ou dérogations.

### Story 23.13 : Proposer des rôles pour un stage

En tant qu’organisateur, je veux proposer des rôles du catalogue de mon groupe, afin que les membres expriment leurs souhaits pour un stage ou un atelier, notamment leurs disponibilités sur plusieurs créneaux.

Le parcours couvre les natures Stage et Atelier, quel que soit le nom du type personnalisé. Les ateliers utilisent le sélecteur Activité et le catalogue existants.

**Références :** CAP-4, CAP-5, CAP-10, AD-2, AD-3, AD-5, AD-14 à AD-16, Correct Course B1, UX-DR11. **Prérequis :** 23.12, 23.3a, 23.3 et les valeurs initiales pertinentes de 23.5.

**Critères d’acceptation :**

1. **Étant donné** le catalogue du groupe, **lorsque** l’organisateur propose des rôles, **alors** leurs besoins peuvent être adaptés à l’événement et toute référence à un autre groupe est refusée.
2. **Étant donné** un rôle proposé, **lorsqu’il** est renommé, **alors** ses souhaits et affectations sont conservés. Une modification des valeurs par défaut ne réinitialise pas silencieusement les besoins existants.
3. **Étant donné** un rôle de l’événement, **lorsque** l’organisateur définit ses besoins, **alors** il peut lui associer une capacité facultative propre à cet événement.
4. **Étant donné** un atelier proposant les rôles personnalisés « Groupe 18 h 20 » et « Groupe 20 h 30 », **lorsqu’un** membre ou un proxy autorisé répond, **alors** il peut cocher l’un ou les deux créneaux, choisir « Pas dispo » (sans créneau) ou effacer sa réponse (Non renseigné). Le parcours conserve les trois états, et les créneaux sont des libellés de rôles, sans imposer un calendrier distinct par rôle.
5. **Étant donné** un atelier ou stage à plusieurs créneaux, **lorsque** le bureau consulte les réponses, **alors** il voit les effectifs par créneau et le total des personnes disponibles, comptées une seule fois même si elles ont choisi plusieurs créneaux. Accueil, agenda et détail conservent le même état personnel. Les souhaits n’engagent aucune place.
6. **Étant donné** un atelier ou stage pour lequel l’organisateur souhaite seulement un sondage, **lorsque** les réponses sont collectées, **alors** aucune composition ou validation de sélection n’est obligatoire. Le parcours de sondage peut rester autonome jusqu’à la fin de l’événement, sans affectation, demande de confirmation, tâche d’équipe incomplète ni rappel de vacance. L’organisateur peut consulter Équipe dès le sondage et passer à la sélection manuelle par sa première affectation réussie selon les règles de 23.14 et 23.15 ; aucun tirage ni calcul de chances n’est proposé.
7. Pour un type de nature Stage ou Atelier, l’administrateur peut préparer des rôles réutilisables, par exemple Coach (1), Groupe 18 h 20 (14) et Groupe 20 h 30 (14). La création en mode souhaits reprend ces valeurs, ajustables par événement. Le passage entre ces deux natures pour un type modifiable conserve ses besoins.
8. Une activité informative ou à disponibilité simple reste accessible directement, y compris avec un type doté de rôles. Seul le choix explicite des souhaits par rôle active les créneaux. « Pas dispo » est une réponse. Le mode et les réponses des événements existants sont conservés sans modification implicite.

9. Le formulaire de création conserve le switch « Demander les disponibilités ». Les souhaits sont facultatifs : sans proposition le sondage reste simple. Un type Stage ou Atelier fournit les souhaits habituels à l’activation du switch, retirables ou adaptables sur l’événement. Une proposition se choisit parmi les choix réutilisables ou se crée à la volée ; elle est ponctuelle par défaut, et une action explicite peut la rendre réutilisable dans le groupe, sans modifier les valeurs du type ni perdre les réponses.

10. Le commutateur « Demander les disponibilités » reste disponible à la modification des événements hors spectacle. La désactivation suspend les demandes et conserve les choix, capacités et réponses. La réactivation du même mode les restaure, sans changement de la publication interne. Les réponses ne sont pas réinterprétées automatiquement entre disponibilité simple et souhaits par rôle.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle et la checklist `docs/v2/technical/FRONTEND_UI.md` ; vérifier clavier, mobile et libellés longs ; documenter les points non applicables ou dérogations.

### Story 23.14 : Composer un stage à places limitées

En tant qu’organisateur, je veux sélectionner manuellement des volontaires dans la limite des places disponibles, afin de composer un stage.

**Références :** CAP-3, CAP-4, CAP-10, AD-7, AD-8, AD-13 à AD-16, Correct Course B2, UX-DR11. **Prérequis :** 23.13 et parcours manuel partagé de 23.6.

**Critères d’acceptation :**

1. **Étant donné** un rôle de 12 places, **lorsque** 20 personnes expriment un souhait, **alors** tous les souhaits sont acceptés et une composition de 9 personnes peut être validée.
2. **Étant donné** un rôle limité à 12 places, **lorsqu’une** treizième affectation est demandée, **alors** le serveur la refuse, y compris en cas de demandes concurrentes.
3. **Étant donné** un rôle sans plafond, **lorsqu’un** premier souhait est exprimé, **alors** la sélection est possible. Un souhait ne réserve pas de place.
4. **Étant donné** un stage en sélection manuelle, **lorsqu’on** consulte les candidats, réponses ou snapshots, **alors** aucune chance n’est exposée. La composition validée ne modifie ni l’équité ni les statistiques des spectacles.
5. Pour un atelier de nature Stage ou Atelier, l’organisateur peut affecter manuellement une personne volontaire au rôle Coach et répartir les participants entre les créneaux selon leurs souhaits et la capacité de chaque rôle.
6. L’onglet Équipe est accessible dès le sondage à souhaits. Un organisateur choisit un volontaire depuis une place vacante dans la grille commune aux spectacles pour un rôle plafonné, ou via Ajouter pour un rôle sans plafond. La première affectation réussie active la sélection. Les places vacantes restent facultatives.

7. L’organisateur peut suspendre les disponibilités même après validation de la composition. Les affectations, confirmations, retraits, dates, audit et statistiques historiques sont conservés. Les actions de composition et confirmations en attente ainsi que les rappels sont suspendus. Réactiver le mode de sélection restaure la composition et ses statuts sans nouvelle validation ni confirmation en double.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle et la checklist `docs/v2/technical/FRONTEND_UI.md` ; vérifier clavier, mobile et libellés longs ; documenter les points non applicables ou dérogations.

### Story 23.15 : Confirmer sa sélection pour un stage

En tant que personne sélectionnée pour un stage ou un entraînement, je veux confirmer ou refuser ma place, afin que l’organisateur connaisse la composition retenue.

**Références :** CAP-10, AD-4, AD-14 à AD-16, Correct Course B3, UX-DR11. **Prérequis :** 23.14. La confirmation facultative de 23.26 n’est pas nécessaire.

**Critères d’acceptation :**

1. **Étant donné** une personne sélectionnée, **lorsqu’elle** confirme ou refuse, **alors** les parcours existants de confirmation, refus et remplacement s’appliquent aussi aux proxys autorisés.
2. **Étant donné** une composition déjà validée, **lorsqu’elle** est revalidée, **alors** les confirmations sont préservées. Les remplacements et notifications respectent les préférences existantes sans demandes en double.
3. **Étant donné** des places inutilisées, **lorsqu’une** composition est suivie, **alors** aucun rappel de vacance ne part. Les libellés de rôles et les événements d’audit restent cohérents.

**Acceptance Criteria — Material 3 (UI) :** appliquer M3-1 à M3-5 du modèle et la checklist `docs/v2/technical/FRONTEND_UI.md` ; vérifier clavier, mobile, libellés longs et absence de tâches inapplicables ; documenter les points non applicables ou dérogations.

### Story 23.16 : Reconnaître les événements dans les timelines

En tant que membre, je veux voir la vignette de chaque événement dans les timelines Accueil et Mon agenda, afin de reconnaître rapidement sa nature tout en retrouvant facilement la date et ma disponibilité ou mon rôle.

**Direction UX validée :** vignette à côté du titre ; disponibilité ou rôle en bandeau allongé sous le contenu de la carte (variante A du [comparatif](../ux-timeline-vignettes-comparatif.html)). Préserver les actions et états existants, les images complètes et la lisibilité mobile en clair et sombre. UX-DR11 et checklist Material 3 applicables. Voir la story détaillée 23.16.

### Story 23.17 : Proposer une répartition automatique des ateliers

En tant qu’organisateur de stage ou d’entraînement, je veux remplir automatiquement les places des groupes dans Équipe, puis les ajuster manuellement, afin de satisfaire le plus de souhaits possible et d’équilibrer les groupes dans la limite de leurs places.

**Références :** CAP-4, CAP-10, AD-7, AD-8, AD-13 à AD-16, UX-DR11. **Prérequis :** 23.13, 23.14 et parcours de validation et confirmation de 23.15.

**Critères d’acceptation :**

1. **Étant donné** un sondage à souhaits de nature Stage ou Atelier, **lorsque** l’organisateur lance « Répartir automatiquement » depuis Équipe, **alors** les places libres des groupes sont remplies dans la grille du brouillon à partir des réponses et des capacités courantes. Coach reste manuel. Deux rôles alternatifs hors Coach sont utilisés directement, avec choix du périmètre seulement si plus de deux sont proposés.
2. **Étant donné** plusieurs créneaux alternatifs, **lorsque** HatCast construit la proposition, **alors** chaque personne est affectée au plus une fois parmi ces créneaux, uniquement à un créneau qu’elle a souhaité. Les refus et réponses inconnues sont exclus. Lorsqu’une place peut être proposée à chaque volontaire, la proposition répartit tous les volontaires éligibles.
3. **Étant donné** un créneau sursollicité et un autre disposant de places, **lorsque** la proposition est calculée, **alors** elle maximise le nombre de personnes affectées, privilégie celles n’ayant qu’un créneau possible lorsqu’elles sont en concurrence, puis exploite la souplesse de celles ayant plusieurs choix pour équilibrer la fréquentation. À capacités égales, rechercher des effectifs proches. À capacités différentes, tenir compte des taux d’occupation. Un créneau sans plafond conserve cette propriété.
4. **Étant donné** des capacités insuffisantes ou des souhaits incompatibles, **alors** la grille montre les effectifs et places restantes par groupe et un message indique les personnes sans place lorsque les créneaux souhaités sont complets. La répartition respecte les souhaits et capacités.
5. **Étant donné** une composition en brouillon contenant déjà des affectations manuelles, **lorsque** l’organisateur demande une proposition, **alors** les affectations encore compatibles sont conservées et prises en compte. Les autres, y compris les affectations manuelles devenues incompatibles, sont libérées puis recalculées selon les souhaits courants. L’organisateur peut déplacer, retirer ou ajouter des participants dans l’interface Équipe existante tout en respectant les souhaits, l’éligibilité et les places.
6. **Étant donné** la commande automatique, **lorsque** l’organisateur la lance, **alors** le serveur calcule et remplit les places dans une transaction sous le verrou utilisé par 23.14, avec les droits, souhaits, affectations et capacités courants. La libération des places incompatibles et le remplissage des places libres sont atomiques. Le brouillon reste modifiable. Seule la validation explicite déclenche le parcours de publication et de confirmation habituel.
7. **Étant donné** une répartition d’atelier, **alors** elle demeure indépendante du tirage des spectacles : aucune cote, formule de tirage pondérée, statistique d’équité ou historique de tirage n’intervient. Les chances et statistiques des spectacles restent identiques. La grille et les contrôles de composition existants sont réutilisés.

**Cas de recette :** deux groupes de 14 places, 10 volontaires uniquement pour le groupe 1, 8 uniquement pour le groupe 2 et 10 pour les deux. La proposition peut affecter les 28 personnes à raison de 14 dans chaque groupe, tout en respectant les souhaits. Vérifier également un total de volontaires supérieur à la capacité cumulée, un groupe sans plafond, une affectation manuelle préalable, un refus et un retrait de souhait après répartition, le choix de périmètre annulé et deux remplissages concurrents ou une réduction de capacité.

**Décisions validées :** départage pseudo-aléatoire stable par événement et personne à souhaits équivalents, équilibrage des effectifs dès qu’un créneau est sans plafond, équilibrage des taux d’occupation quand tous les créneaux sont plafonnés. Suite au retour de recette de Patrice, la répartition remplit directement les places du brouillon dans la grille Équipe. Deux groupes hors Coach sont pris en compte directement, un choix succinct est présenté si plus de deux rôles hors Coach sont proposés.

**Acceptance Criteria — Material 3 (UI) :** réutiliser la grille Équipe, les sélecteurs et les contrôles Material partagés (M3-1), conserver les tokens et thèmes existants (M3-2), rendre les groupes, les compteurs, les conflits et les ajustements lisibles et accessibles au clavier et sur mobile avec cibles de 48 dp (M3-3). Navigation globale inchangée (M3-4 non applicable). Vérifier la checklist `docs/v2/technical/FRONTEND_UI.md` et documenter les écarts (M3-5, UX-DR11).

### Story 23.18 : Reprendre l’agenda de La Malice en préproduction

En tant qu’organisateur de La Malice, je veux retrouver la saison 2026–2027 dans l’Historique et l’Agenda de HatCast pour vérifier que le bureau peut y gérer les activités de l’association tout en conservant les réponses et les équipes existantes.

**Références** — CAP-4, CAP-5, CAP-10, AD-7, AD-8, AD-14 à AD-16. Prérequis de reprise et ordre des opérations dans [PLAN.md](../../../PLAN.md). Le bureau peut répartir les groupes manuellement avec 23.14 et recueillir les confirmations avec 23.15. La proposition automatique de 23.17 est facultative.

**Relevé de référence du 20 décembre 2026**

Le document privé `agenda-la-malice-2026-2027.md` contient les dates, les intervenants et les rapprochements. Garder la capture, le relevé nominatif, le fichier d’import et les rapports détaillés hors du dépôt public. Les volumes incluent les brouillons de l’agenda et dépendent des arbitrages et des évolutions de la saison.

| Famille | Cible | Fiches à réutiliser | Créations prévues |
|---|---:|---:|---:|
| Spectacles, matchs, déplacements, CCAS et Aperock hors festival | 21 | 20 | 1 |
| Festibask à Bidart | 4 | 1 | 3 |
| Ateliers | 20 | 0 | 20 |
| Stages | 2 | 0 | 2 |
| Vie associative | 6 | 0 | 6 |
| **Total** | **53** | **21** | **32** |

Au relevé, 19 événements sont passés (12 à ajouter) et 34 à venir (20 à ajouter). Deux brouillons d’essai hors calendrier sont à conserver à part, soit 55 fiches techniques si le scénario se confirme. Recalculer les volumes et la frontière passé/avenir en Europe/Paris sur la copie du jour.

**Critères d’acceptation**

1. **Préproduction.** Vérifier la cible, sauvegarder les données et paramètres propres à la préproduction, isoler les tâches planifiées, intégrations, courriels et notifications réelles avant la synchronisation depuis la production V2. Vérifier la version du schéma puis appliquer les migrations de la version intégrée à la copie. Tester la restauration. Les écritures de cette story sont limitées à la préproduction.
2. **Simulation.** Cibler la saison existante `la-malice / malice-2026-2027` par ses identifiants vérifiés, indépendamment du marqueur d’activation (BUG-237). Produire un plan sans écriture avec une clé stable par occurrence, les dates civiles, la nature, le type, les choix et la visibilité. Rapprocher par identifiant, puis examiner date, lieu, catégorie et alias ensemble. Distinguer conservation, modification, création et arbitrage. Suspendre les lignes ambiguës ou modifiées depuis la simulation. Expliquer tout écart au relevé.
3. **Historique et visibilité.** Rendre les activités passées accessibles dans l’Historique aux membres autorisés avec les informations connues. Éviter toute réponse, présence individuelle, affectation ou confirmation fictive et toute relance rétroactive. Garder les horaires inconnus vides, les nouvelles dates en négociation en brouillon et les publications publiques existantes sous contrôle distinct. Préserver les types, catégories et règles de tirage des spectacles conservés.
4. **Ateliers.** Présaisir une fiche par mardi retenu, de nature Atelier (`TRAINING`) et type Atelier, avec l’intervenant dans le titre. Réutiliser le catalogue du groupe et les libellés « Groupe 18 h 20 » et « Groupe 20 h 30 ». Conserver les deux horaires dans le descriptif historique. Pour les ateliers à venir, permettre un ou deux choix, le refus ou l’effacement, pour soi ou par procuration. Compter une fois chaque personne dans le total. Vérifier les plafonds avant sélection et distinguer l’intervenant annoncé d’une candidature Coach.
5. **Stages.** Conserver une fiche par week-end. Pour les 26–27 septembre, mentionner la participation de tout le groupe dans le descriptif historique. Pour les 9–10 janvier, proposer samedi et dimanche comme deux souhaits datés. Une personne peut choisir les deux jours. Avant de valider, le bureau vérifie une seule journée attribuée par personne, les disponibilités contraintes, les capacités et l’équilibre obtenu grâce aux volontaires flexibles. Accepter un écart si les souhaits l’imposent.
6. **Festibask.** Préparer quatre brouillons indépendants à Bidart, un format long et un match par jour les 1er et 2 mai 2027. Préfixer les titres par « Festibask: » et indiquer le format provisoire et le jour. Après vérification du brouillon Tikifestibask, réutiliser son identifiant et son slug pour le format long du samedi, revoir le format Cabaret hérité et l’horaire de 8 h. Configurer sur chacune des quatre fiches joueurs, bénévoles, arbitres, coaches et autres besoins propres au spectacle. Compléter les rôles absents des modèles, notamment Long Form, à l’échelle de l’événement. Valider les effectifs et les horaires avant ouverture.
7. **Vie associative.** Reprendre l’apéro de rentrée, les week-ends d’intégration et de désintégration, l’AG avec Secret Santa, la raclette et la cidrerie comme annonces internes. Utiliser les disponibilités simples pour estimer les présences souhaitées par le bureau. Vérifier si l’AG du 15 décembre se termine le 15 ou le 16.
8. **Dates à rapprocher.** Conserver le Centro du 12 mars déjà ouvert avec ses réponses et vérifier son statut. Préparer le CCAS manquant du 16 avril en brouillon, catégorie `ccas`. Garder provisoirement le brouillon Aperock du mardi 1er juin et vérifier l’écart avec le 2 juin sur la capture. Traiter les 17 et 25 juin comme deux options probables pour un seul CCAS. Garder le brouillon du 17 et déplacer cette fiche si le 25 est confirmé.
9. **Application et reprise.** Appliquer le lot approuvé avec contrôle des droits, audit et transaction ou journal de reprise par fiche. Intercepter aussi les notifications de création de brouillon et d’ouverture. Vérifier les compteurs, la reprise après interruption, puis une seconde simulation et un rejeu sans doublon, modification supplémentaire ni envoi réel.
10. **Intégrité et recette.** Comparer avant et après sur la copie, avant toute réponse de test. Le relevé initial compte 23 fiches, 339 réponses, 10 équipes validées, 8 autres fiches ouvertes, 5 brouillons et 29 participants actifs. Préserver les identifiants, slugs, réponses, compositions, confirmations, droits et publications existants. Vérifier que les activités hors spectacle laissent intactes les chances et statistiques des spectacles. Consigner les résultats et les écarts pour la décision de bascule.

**Cas de recette**

- Vérifier avec les profils membre et organisateur, sur téléphone et ordinateur, l’Accueil, Mon agenda, l’Historique, le deuxième jour d’une activité, les horaires inconnus, les brouillons et la séparation entre agenda interne et site public.
- Pour le stage, avec 6 personnes disponibles uniquement le samedi, 4 uniquement le dimanche et 6 les deux jours, obtenir 8 personnes par jour et 16 personnes distinctes si les capacités le permettent. Tester aussi un déséquilibre imposé, un plafond atteint, la confirmation, le refus et le remplacement.
- Pour le Festibask, retrouver deux spectacles par jour et quatre identifiants distincts. Vérifier qu’une réponse ou une affectation sur une fiche préserve les trois autres.

**Périmètre** — Présaisir les Aperock et ateliers individuellement. Les huit mentions « Vac. Malicieux » indiquent une absence d’atelier. Exclure les jours particuliers, les repères sportifs et les vacances scolaires. Les anniversaires et la vue mensuelle relèvent de stories dédiées. Les libellés des créneaux et le préfixe du festival suffisent pour cette reprise. La récurrence, les horaires structurés par créneau et le regroupement par festival sont hors périmètre.

**UI : N/A** — Paramétrage, reprise de données et recette sur les écrans existants.

### Story 23.19 : Créer et modifier un événement en pleine page

En tant qu’administrateur ou organisateur autorisé, je veux créer et modifier un événement dans un formulaire pleine page, afin d’utiliser la hauteur et la largeur disponibles pour renseigner ses informations et configurer sa participation confortablement sur téléphone comme sur ordinateur.

**Références :** CAP-4, CAP-5, CAP-10, A1–A3, B1, UX-DR11. Décision PO du 20 décembre 2026 et [maquette interactive validée](../ux-event-form-full-page.html), avec sélection du cas de figure, du mode création/modification et du format ordinateur/mobile. Les données d’exemple sont fictives et les styles de production suivent le thème HatCast.

**Critères d’acceptation**

1. **Accès et contexte.** Étant donné les actions existantes de création depuis la saison et de modification depuis la fiche événement, lorsqu’un utilisateur autorisé les actionne, alors un écran dédié occupe l’espace de travail disponible. Le titre s’adapte au mode et à la nature de l’événement. Le fil d’Ariane comporte la troupe et la saison effectivement concernées, via les composants de contexte et les routes canoniques existants. Un retour ramène au contexte d’origine. La page résout ce contexte après actualisation et protège les accès directs selon les droits et l’état de l’événement.
2. **Organisation du formulaire.** Étant donné un écran large, alors les sections Informations générales et Date et lieu occupent la partie gauche, et Participation, Détails, Organisateur·ices et Publication la partie droite selon leur pertinence. Les champs et leurs aides conservent leurs libellés, leur sens et leur ordre logique. Sur téléphone, les sections s’enchaînent sur une seule colonne avec des marges réduites, les dates et heures se regroupent lorsqu’elles tiennent sur la largeur. L’écran de saisie dispose du maximum d’espace, y compris via le masquage temporaire de la navigation globale proposé dans la maquette. La barre d’actions Annuler et Créer/Enregistrer reste accessible pendant le défilement, avec les erreurs et les zones sûres du téléphone prises en compte. Le dernier champ reste accessible au clavier et au défilement.
3. **Informations générales.** Étant donné une création ou une modification, alors le titre, le type d’activité, les dates civiles, horaires facultatifs, lieu, description, catégorie et organisateur·ices restent disponibles selon les règles actuelles, avec les valeurs initiales et la validation existantes. La fin peut rester facultative et suivre la date de début selon le contrat actuel. Le lien de billetterie reste réservé aux spectacles selon les droits. Les types et catégories archivés ou manquants, les formats verrouillés, les événements anciens et les permissions partielles sont traités comme aujourd’hui.
4. **Participation simple.** Étant donné la création d’un stage, d’un entraînement ou d’une annonce, alors la section Participation contient le contrôle « Demander les disponibilités ». Lorsque ce contrôle est désactivé, le formulaire présente le parcours informatif. Lorsqu’il est activé, il présente les réponses « Pas dispo » et « Dispo », puis les choix configurables lorsque la nature le permet. La modification reflète le mode existant et respecte les règles de changement de nature et de participation livrées par les stories précédentes. Les annonces informatives, les activités en collecte, les disponibilités suspendues/reprises et les spectacles conservent leurs comportements métier.
5. **Sondage à choix.** Étant donné un stage ou un entraînement disposant de plusieurs souhaits, alors la section Participation rassemble « Pas dispo », les choix et leurs capacités sur des lignes lisibles, avec l’ajout, la recherche ou création, le retrait, le renommage, la réutilisation et « Tout retirer » selon les possibilités actuelles. Les places peuvent être comprises entre 1 et 100 ou laissées vides pour un choix sans plafond. La maquette couvre notamment un stage avec Stagiaire (12), Coach (2), Observation et Aide à l’organisation (sans plafond). Les choix du catalogue, les identités historiques, l’ordre, les valeurs par défaut du type, les restrictions de retrait et les contrôles protégeant réponses et affectations sont conservés. Une erreur de choix ou de capacité reste visible et corrigeable.
6. **Publication et droits.** Étant donné les droits de modification, de composition, de billetterie ou de gestion des organisateur·ices, alors les champs et actions réellement autorisés restent accessibles et l’API conserve ses contrôles. La publication dans l’agenda, la remise en brouillon et le parcours distinct de publication sur le site public gardent leurs conditions, libellés et confirmation existants. La modification des informations publiques via le dialogue spécialisé de prévisualisation et confirmation reste fonctionnelle.
7. **Validation et retour.** Étant donné un formulaire valide, Créer ou Enregistrer déclenchent les opérations existantes une seule fois, avec retour vers la fiche créée ou modifiée, rafraîchissement du contexte et confirmation habituelle. Les erreurs API laissent la saisie éditable sur place. Annuler, le retour du navigateur ou un lien du fil d’Ariane tiennent compte des modifications non enregistrées et évitent leur perte involontaire. Les opérations d’organisation qui sont déjà enregistrées immédiatement gardent leur sémantique actuelle ; le retour reflète les changements effectivement persistés.
8. **Recette.** Vérifier les cinq cas proposés par la maquette en création et modification : spectacle, stage avec plusieurs choix, entraînement avec disponibilité simple, entraînement avec plusieurs choix et annonce sans sondage. Ajouter le stage sans souhait personnalisé, l’annonce avec disponibilité activée, des choix nombreux et longs, des capacités absentes, invalides et limitées, un événement existant possédant déjà des réponses/affectations, un brouillon publié ou remis en brouillon, l’annulation, les erreurs, les droits partiels et le dialogue de publication publique. Vérifier également l’accès direct, le retour, le clavier, les thèmes clair et sombre et la recette manuelle à partir d’un téléphone et d’un ordinateur.

**Acceptance Criteria — Material 3 (UI)**

- **M3-1.** Réutiliser Angular Material pour `mat-form-field`, sélecteurs, dates, boutons, chips, `mat-slide-toggle`, autocomplétion et confirmations ; réutiliser le fil d’Ariane partagé et les contrôles métier existants. Préserver focus, ordre de tabulation, noms accessibles et validation.
- **M3-2.** Utiliser les tokens `--mat-sys-*` et les couleurs sémantiques du thème HatCast ; vérifier les deux thèmes et le contraste.
- **M3-3.** Vérifier les cibles de 48 × 48 dp, la lisibilité à ≤ 480 px et jusqu’aux petites largeurs de téléphone, l’absence de chevauchement avec le clavier, les zones sûres et les actions persistantes. Les actions à icône seule ont un nom accessible français.
- **M3-4.** Respecter la top app bar et le contexte troupe/saison ; le formulaire constitue un écran de saisie dédié qui libère l’espace de la navigation globale pendant son ouverture. Restaurer la navigation habituelle au retour.
- **M3-5.** Parcourir la checklist de [FRONTEND_UI.md](../../../docs/v2/technical/FRONTEND_UI.md) et documenter les points applicables, N/A et éventuelles dérogations.

**Notes de préparation du développement**

- Périmètre principal Angular `apps/web/` ; réutiliser le formulaire et les validations de `pages/season-home/event-form-dialog.{ts,html,scss,spec.ts}` en isolant sa logique partagée de son hébergement. Les deux points d’entrée sont `season-home.ts` et `event-detail.ts` ; prendre en compte le mode spécialisé `publicListing` consommé par `event-infos-tab.ts`.
- Examiner les routes Angular, `core/navigation/troupe-routes.ts`, `shared/context-breadcrumb/` et `layout/member-shell/member-shell-nav-visibility.ts` pour la navigation, la résolution du contexte et les gardes. Les titres, types, catégories et rôles sont chargés à partir du contexte autorisé réel.
- Préparer la story détaillée depuis le modèle `story-template.md` dans son worktree de développement dédié. Couvrir les AC 1–8 et M3-1–5 avec des tests Angular ciblés du formulaire, des routes, des entrées création/modification et du parcours de publication, ainsi qu’une recette locale responsive avec le stack V2 documenté. Mettre à jour la documentation normative pertinente lors de l’implémentation.

### Story 23.20 : Naviguer dans Mon agenda avec un calendrier mensuel

En tant que membre d’un ou plusieurs groupes, je veux repérer les jours où une activité est prévue et rejoindre rapidement la date de mon choix, afin de consulter mes événements et de répondre depuis la timeline habituelle, même sur téléphone.

**Direction UX validée le 20 décembre 2026 — option A.** Sur `/agenda`, le calendrier mensuel dépliable sert à naviguer dans une seule timeline. La grille montre les dates et la présence d’événements. Les cartes portent les informations métier et les actions. Référence visuelle privée `mon-agenda-mois.html`, première maquette. Références produit CAP-10, 23.10–23.13, 23.16, ADR 0011 et UX-DR11.

**Critères d’acceptation**

1. **Ouverture et préférence.** À la première visite, la timeline actuelle occupe toute la hauteur disponible. Le bouton « Mois » déplie le calendrier au-dessus des cartes et indique son état. Le replier rend la place aux cartes en conservant la date de référence, le défilement et les filtres. À la visite suivante, retrouver la préférence de la personne connectée.
2. **Lecture du mois.** Afficher le mois entier sur sept colonnes, avec le numéro de chaque jour et un point par événement visible, dans une seule couleur du thème. Un jour vide affiche simplement son numéro. Distinguer aujourd’hui par un contour et la sélection par un fond plein, y compris si les deux coïncident. Relier visuellement les jours d’un même événement continu. La grille se lit sans légende, titre, pictogramme d’activité ni couleur de participation. Les points appartiennent à la cible tactile du jour.
3. **Navigation directe.** Balayer horizontalement la grille ou utiliser les flèches pour changer de mois. Toucher le nom du mois ouvre le choix direct du mois et de l’année, par exemple pour aller de décembre à mai. « Aujourd’hui » ramène à la date courante. Ces commandes restent utilisables au clavier. Le balayage laisse le défilement vertical disponible.
4. **Du jour aux cartes.** Sélectionner une date positionne la timeline sur cette journée. Présenter tous ses événements, y compris ceux commencés auparavant et encore en cours, puis laisser défiler les suivants. Si la date est vide, conserver la sélection, indiquer sobrement l’absence d’événement ce jour-là et laisser les prochains rendez-vous accessibles. Un mois vide reste navigable.
5. **Des cartes au mois.** En parcourant la timeline vers le passé ou l’avenir, le mois affiché et la date de référence suivent la journée consultée, sans sauts ni boucles de défilement. Le mois reste lisible lorsque la grille est repliée. Après ouverture d’une fiche puis retour, restaurer la date, le mois, la position, les filtres et l’état du calendrier dans le contexte encore autorisé.
6. **Cartes et participation.** Réutiliser les cartes partagées avec l’Accueil, leurs vignettes, horaires connus, lieux, types, rôles, états et couleurs sémantiques. Conserver l’ouverture du détail, les disponibilités et les confirmations autorisées depuis les cartes. Le passé se consulte en lecture seule dans la timeline. Une réponse met à jour la carte sur place et conserve les points neutres.
7. **Filtres et droits.** Appliquer les mêmes filtres de groupe et de saison aux points et aux cartes. Respecter les droits sur les brouillons, les invitations limitées, les exclusions, les archives et l’historique. Un événement masqué ne laisse aucune indication, même dans un compteur ou un libellé accessible. Actualiser ensemble la grille et la liste lors d’un changement de filtre ou de contexte.
8. **Couverture des dates.** Charger les événements qui recoupent la période consultée, dates civiles incluses en Europe/Paris, même au changement de mois ou d’année. Compter une fois chaque événement par journée couverte et conserver une seule fiche par événement dans la timeline. Préserver les événements historiques et les horaires inconnus. La pagination ne doit masquer aucun point. Lors de changements rapides, seule la dernière demande pertinente peut actualiser l’écran. Distinguer chargement, erreur avec nouvel essai et absence d’événement.
9. **Adaptation aux écrans.** Sur téléphone, garder le mois déplié à portée pendant la consultation des cartes et laisser suffisamment de hauteur pour lire et utiliser la timeline, même un mois de six semaines. Sur grand écran, placer le calendrier et les filtres à gauche et la timeline à droite. Le calendrier peut se replier pour élargir la liste. Conserver les mêmes interactions et le même contexte.

**Cas de recette**

- Parcourir décembre puis rejoindre directement mai, revenir à aujourd’hui, sélectionner un jour vide, changer de groupe, ouvrir une fiche et revenir à la même carte. Vérifier la préférence après réouverture et l’isolation entre comptes.
- Reproduire sur données de test un stage les 9 et 10 janvier et deux spectacles par jour les 1er et 2 mai. Le stage relie deux dates et reste accessible depuis chacune. Au Festibask, chaque jour affiche deux points et permet de retrouver ses deux spectacles indépendants. Distinguer deux événements successifs d’un événement continu.
- Comparer les mardis avec et sans atelier. Répondre, confirmer puis vérifier que seuls les états des cartes évoluent. Comparer les droits membre, organisateur et invité. Tester aussi un événement à cheval sur deux mois, une période dépassant une page, un mois vide, une erreur réseau et plusieurs changements de mois rapides.

**Acceptance Criteria — Material 3 (UI)**

- **M3-1.** Privilégier Angular Material pour le calendrier, le sélecteur de période et les boutons. Réutiliser les filtres et cartes existants. Prévoir le parcours clavier de la grille, le focus visible et des libellés français annonçant date complète, nombre d’événements visibles, sélection et jour courant.
- **M3-2.** Employer les tokens `--mat-sys-*` du thème HatCast. Vérifier contrastes, points, contour, sélection et liaison entre dates en clair et sombre. Réserver les couleurs de participation aux cartes.
- **M3-3.** Viser 48 × 48 dp par cible. Pour les sept colonnes aux plus petites largeurs, autoriser 40 × 40 dp minimum par jour si nécessaire pour conserver la semaine entière sans chevauchement ni défilement horizontal. Vérifier de 320 à 480 px, en portrait et paysage.
- **M3-4.** Intégrer les commandes à Mon agenda dans le cadre de la [navigation membre](../ux-hub-a-faire.md), en conservant la barre supérieure et les accès existants.
- **M3-5.** Vérifier la [checklist Material 3](../../../docs/v2/technical/FRONTEND_UI.md) et documenter les éventuelles dérogations. Prévoir une recette filmée sur mobile et ordinateur.

**Notes de préparation du développement**

- Côté Angular, partir de `pages/user-agenda/`, `UserAgendaApiService`, `AgendaEventCard` et `AgendaEventActionsService`. Côté API, étendre la lecture de `/v1/me/agenda` par plage de dates en conservant le contrat actuel `scope=upcoming` des appelants existants. Couvrir les droits, la pagination, les bornes et la synchronisation par des tests API et Angular ciblés.
- Maintenir les exports ponctuels Google Agenda, Outlook et ICS. La synchronisation externe, les conflits avec un agenda personnel, la création depuis une case et la refonte de l’Accueil ou de l’Historique de saison sont hors périmètre.
- **À préciser en conception détaillée** — représentation compacte si les points d’une journée dépassent l’espace disponible. Le nombre exact doit rester accessible et toutes les cartes consultables.

### Story 23.22 : Créer un événement depuis Mon agenda

En tant qu’organisateur de saison ou administrateur autorisé à créer des événements, je veux disposer d’un accès direct dans Mon agenda, afin de retrouver facilement le formulaire de création depuis mon écran habituel.

**Références :** FR12, FR34, UX-DR11, 23.20, BUG-254. Direction visuelle validée par Patrice le 21 décembre 2026 : bouton circulaire violet clair « + » à droite du titre, entre le cadeau Avent et l’avatar compte sur téléphone. L’analyse PostHog de production sur 90 jours relève 359 pages vues de Mon agenda, devant les fiches événement et l’Accueil pour l’organisateur étudié.

**Critères d’acceptation**

1. **Droits.** Afficher le raccourci sur `/agenda` si l’utilisateur peut créer au moins un événement de saison dans une saison accessible et non archivée. Vérifier les droits réels de création, indépendamment de la présence d’événements, des filtres d’affichage ou des droits sur une seule fiche. Les membres ordinaires et organisateurs d’un seul événement sans droit de création ne voient pas le raccourci. L’API conserve ses contrôles à chaque création.
2. **Accès direct.** Si une seule saison est éligible, ouvrir directement le même formulaire de création que « Nouvel événement » depuis la saison. Si plusieurs le sont, proposer le choix de la troupe et de la saison parmi les destinations autorisées, avec la saison filtrée placée en tête lorsqu’elle est éligible. Afficher des libellés de troupe et de saison explicites.
3. **Réutilisation.** Utiliser le formulaire et le chemin de création existants avec leurs valeurs initiales, validations, publication et permissions. Lorsque la story 23.19 est intégrée, le raccourci utilise son écran pleine page. Annuler ramène à Mon agenda avec le calendrier, les filtres et la position conservés. Une création réussie ouvre la fiche créée comme dans le parcours saison.
4. **Adaptation visuelle.** Le bouton circulaire porte un plus centré. Sur mobile, aligner les trois contrôles dans l’ordre cadeau (si présent), plus, compte. Sans cadeau, le plus reste à côté du compte. Préserver le titre, le bouton Mois, le filtre et les accès existants. Sur grand écran, placer l’action dans l’en-tête de Mon agenda.
5. **Recette.** Vérifier les comptes avec et sans droits, une et plusieurs saisons, une saison vide, les filtres, l’annulation et une création réellement enregistrée. Tester également une révocation, l’erreur de chargement, les deux thèmes et les petits écrans avec et sans entrée Avent.

**Acceptance Criteria — Material 3 (UI)**

- **M3-1.** Réutiliser Angular Material pour le bouton à icône, le menu ou dialogue de choix et le formulaire existant.
- **M3-2.** Utiliser les tokens Material 3, avec un fond tonal violet sur le thème sombre de la maquette validée.
- **M3-3.** Cible tactile 48 × 48 dp, `aria-label="Nouvel événement"`, focus visible et absence de recouvrement dès 320 px en portrait et paysage.
- **M3-4.** Respecter la navigation membre et le rail desktop. Le bouton appartient à Mon agenda uniquement.
- **M3-5.** Vérifier la checklist [FRONTEND_UI.md](../../../docs/v2/technical/FRONTEND_UI.md) et documenter la recette responsive.

**Notes de préparation** — Réutiliser les permissions de création de saison, les routes et le formulaire existants ; le catalogue des destinations doit rester indépendant du contenu filtré de l’agenda. Coordonner la story 23.19, qui remplace la modale actuelle par un formulaire pleine page, afin d’éviter deux parcours de création.

### Story 23.23 : Simplifier l’administration et spécialiser les spectacles

En tant qu’administrateur, je veux préparer les activités de mon association sans devoir gérer des rôles de scène pour chaque atelier.

**Références** — CAP-1, CAP-2, CAP-4, CAP-5, CAP-9, AD-2 à AD-5, AD-9, AD-10, AD-14 et AD-15. Reprend 23.1 et 23.9. Réutilise 23.2, 23.3a, 23.3 et 23.5.

**Critères d’acceptation**

1. À la création, Association initialise Spectacles désactivé et Troupe de spectacle l’active. Une troupe existante retrouve ses formats, rôles, règles et historiques avec le module actif.
2. Un administrateur peut désactiver puis réactiver Spectacles avec un interrupteur dans la rubrique Spectacles des paramètres. Les sous-rubriques spécialisées apparaissent uniquement lorsque le module est actif. Vérifier les droits côté serveur, y compris par lien direct. Désactivé, le module retire la création et les réglages spécialisés. Les événements ordinaires, fiches existantes, liens publics et engagements restent utilisables. Réactiver restitue la configuration.
3. Une troupe administre séparément Formats et Rôles de spectacle, et Types d’événements avec leurs choix et capacités. La création et la modification d’un type ordinaire ne demandent aucune nature prédéfinie ; le nom est libre et le type relève de `EVENT`. Présenter ensemble les types ordinaires, y compris les anciens types. La conversion d’un type ordinaire historique conserve sa clé et les données de ses occurrences existantes. Un atelier peut proposer deux groupes de 15 sans intervention dans le catalogue spectacle. Les créneaux existants restent identifiables après renommage ou archivage.
4. Deux types peuvent reprendre explicitement le même choix dans une association, chacun avec sa capacité. Un homonyme créé séparément garde son identité. Refuser les références étrangères et préserver les offres, réponses et affectations passées.
5. Les écrans, aides, erreurs, notifications et noms accessibles emploient le vocabulaire du glossaire. Tester une troupe présentant simultanément un cabaret et un atelier, puis une vue multi-association. Préserver les contenus saisis et l’audit. Aucun réglage lexical libre.
6. Comparer avant et après sur des données de référence les droits, clés historiques, souhaits, compositions, statistiques et chances. Documenter compatibilité des anciens clients et retour arrière avant toute conversion.

**Acceptance Criteria — Material 3 (UI)**

M3-1 à M3-5, UX-DR11, UX-1, UX-2 et UX-5. Réutiliser les contrôles Material et tokens du thème. Vérifier le basculement au clavier, le focus, les libellés longs, les cibles tactiles et les deux thèmes sur téléphone et ordinateur.

### Story 23.24 : Simplifier la création des spectacles et événements

En tant qu’organisateur, je veux ouvrir un formulaire adapté à mon activité et pouvoir retenir des personnes disponibles sans inventer de rôle.

**Références** — CAP-1, CAP-5, CAP-9 à CAP-11, AD-13 à AD-17. Réutilise 23.10 à 23.15, 23.17, 23.19, 23.22 et les catalogues de 23.23.

**Critères d’acceptation**

1. Depuis le + de Mon agenda et la création de saison, résoudre la destination autorisée puis proposer Spectacle si actif et Événement. Vérifier plusieurs saisons, révocation des droits, accès direct et retour au calendrier avec filtres et position.
2. Réutiliser l’éditeur pleine page en création et modification. Spectacle propose format, rôles et effectifs, billetterie et publication publique selon les droits et le consentement existants. Événement propose un type facultatif, des valeurs standard et des choix éventuels. Le parcours de création ordinaire ne demande plus de nature « Atelier », « Stage » ou « Annonce » : toute nouvelle occurrence ordinaire utilise `EVENT`. L’utilisateur choisit les modalités de participation, avec les défauts du type choisi. La modification des occurrences existantes préserve leurs natures historiques et leurs réponses/affectations. En l’absence de type ordinaire actif, ouvrir directement le formulaire standard sans sélecteur de type. Dès qu’un type ordinaire actif existe, permettre de choisir explicitement entre Événement standard (sans type) et les types personnalisés actifs. Aucun champ masqué ne bloque ou ne transmet une valeur obsolète.
3. Créer une annonce avec titre et date, une activité à disponibilité simple ou une activité avec choix. Reprendre les valeurs du modèle lorsque l’événement possède un type. Un événement standard sans type peut recevoir directement des choix ponctuels et leurs capacités, y compris si le catalogue des types est vide. Lorsqu’un type est sélectionné, ses choix et capacités servent de valeurs de départ. Permettre l’ajout de choix, le retrait compatible d’un choix et l’adaptation des capacités sur la fiche. Un nouveau choix reste propre à l’événement par défaut ; l’administrateur autorisé peut demander explicitement de l’ajouter également au type sélectionné, avec la même identité et une capacité par offre. Enregistrer cette intention avec la fiche dans une opération cohérente, en contrôlant les droits et les références côté serveur. Les occurrences antérieures et les autres types restent indépendants. Les formats de spectacle continuent à fournir les rôles et effectifs par défaut, adaptables pour chaque spectacle dans le catalogue de scène. Conserver les réponses lors des modifications compatibles et empêcher la suppression silencieuse d’un choix utilisé.
4. Une collecte seule conserve les compteurs distincts, le refus et l’absence de réponse, y compris par procuration. Aucune affectation, tâche de confirmation ou alerte d’équipe incomplète. Préserver les anciens sondages datés et la répartition des ateliers.
5. Pour 20 disponibles, l’organisateur peut activer explicitement une équipe de 12 et sélectionner manuellement 12 personnes sans créer de choix. Rejeter une treizième affectation concurrente et les candidatures devenues indisponibles. Utiliser le parcours existant de validation et confirmation.
6. Vérifier un événement sur plusieurs jours, un atelier à deux créneaux et un cabaret. Maintenir les règles de tirage et d’isolation existantes. La sélection simple doit fonctionner avec les seules aides déjà autorisées.

**Acceptance Criteria — Material 3 (UI)**

M3-1 à M3-5, UX-DR11, UX-1 à UX-3 et UX-6. Réutiliser le bouton et l’éditeur Material. Tester focus au retour, navigation clavier, validation lisible, contrastes et commandes tactiles en clair et sombre sur téléphone et ordinateur.

### Story 23.25 : Créer des sondages autonomes

En tant qu’organisateur, je veux consulter les membres sans devoir programmer un événement pour recueillir leurs réponses.

**Références** — CAP-12, AD-14, AD-15, AD-18. Réutilise le + de 23.24, l’Accueil et Mon agenda.

**Critères d’acceptation**

1. Proposer Sondage dans le + pour les personnes habilitées, y compris sans Spectacles. Résoudre l’association autorisée indépendamment du droit de créer un événement dans une saison. Documenter les droits de création, de consultation des résultats et de clôture avant développement.
2. Saisir une question, des choix propres au sondage, une réponse unique ou multiple et éventuellement une échéance. Publier sans date d’événement. Refuser les options étrangères et les réponses incompatibles avec la cardinalité.
3. Retrouver la consultation dans la rubrique Sondages de l’association. Sur l’Accueil, présenter l’action aux membres concernés tant qu’une réponse est attendue. Chaque changement de choix s’enregistre automatiquement, sans quitter la fiche. Une réponse retire l’action et reste modifiable pendant l’ouverture. Effacer la réponse, y compris en décochant le dernier choix multiple, restaure l’action sur l’Accueil.
4. Avec échéance, afficher la carte illustrée dans la timeline À venir de l’Accueil et dans Mon agenda, y compris après réponse, et ouvrir la même consultation. Sans échéance, ne créer aucune entrée datée. Tester les limites de date et les comptes appartenant à plusieurs associations.
5. Les résultats reflètent la dernière réponse de chacun. Une modification remplace le vote précédent. La clôture manuelle ou l’échéance interdit toute nouvelle réponse jusqu’à réouverture explicite, y compris par requête concurrente. Les administrateurs peuvent rouvrir avec une échéance future facultative en conservant les votes, et modifier un sondage ouvert. Les choix conservés conservent leurs votes ; aucun choix voté ne peut être retiré. Le responsable retrouve les résultats clôturés.
6. Vérifier l’absence d’effet sur rôles, disponibilités, équipes, statistiques et chances. Préserver les sondages historiques et les souhaits des ateliers.

**Acceptance Criteria — Material 3 (UI)**

M3-1 à M3-5 et UX-DR11. Réutiliser les lignes réelles de saisie de l’onglet Dispos et ses tuiles de compteurs par choix, selon les droits d’accès à la consultation. Afficher les noms et avatars des votants par choix dès publication aux membres autorisés, comme dans Dispos. Utiliser radios et cases Material, tokens et noms accessibles. Le menu association affiche une icône pour chaque destination. Tester annonce des erreurs et de la clôture, clavier, focus, résultats lisibles sans couleur seule et cibles tactiles en clair et sombre sur téléphone et ordinateur.

### Story 23.26 : Généraliser la constitution des équipes

En tant qu’organisateur, je veux choisir une méthode adaptée aux places disponibles et pouvoir valider la sélection avec ou sans seconde réponse.

**Références** — CAP-3, CAP-5, CAP-7, CAP-11, AD-4, AD-7 à AD-9, AD-11 à AD-17. Étend 23.6, 23.6a, 23.13 à 23.17 et 23.24. Reprend 23.8a et 23.8. Indépendante des sondages autonomes.

**Critères d’acceptation**

Les méthodes s’appliquent aux événements ordinaires selon les règles de sélection effectives, indépendamment du nom du type et des natures historiques. Préserver la répartition des ateliers existants.

1. Configurer par type ou format la collecte, la constitution facultative et l’aide compatible. La sélection manuelle reste disponible. Conserver les règles effectives des fiches antérieures et les plafonds globaux ou par choix.
2. Pour un match de hockey, autoriser le tirage équitable et sa simulation sur une sélection explicitement configurée. Sinon, refuser les commandes côté serveur et masquer formules, probabilités et explications, y compris dans les candidatures manuelles. Conserver les couleurs de participation.
3. Conserver les catégories pour les filtres et statistiques avec ou sans tirage. Vérifier le partage volontaire d’historique entre deux types pour une identité et une catégorie communes, l’isolation des homonymes, saisons et associations et le cas sans choix. Comparer les résultats, prédécesseurs, chances, rejeux et exports des spectacles historiques.
4. Pour plusieurs alternatives, maximiser les souhaits satisfaits, privilégier les personnes avec un seul choix puis équilibrer les groupes selon les capacités. Préserver les affectations compatibles, le Coach manuel, le départage stable et les contrôles transactionnels de 23.17. L’organisateur ajuste le brouillon avant validation.
5. Avant toute écriture de SELECTED, vérifier lecteurs, API, agenda, statistiques, tâches, rappels, notifications, anciennes PWA et retour arrière. Empêcher une transition mixte incompatible. Préserver les confirmations existantes et leur provenance.
6. Résoudre la confirmation par type ou format avec héritage de l’association. Si elle est requise, conserver le parcours membre et proxy. Sinon, la validation engage la personne comme « sélectionnée », informe sans tâche, demande ni rappel et permet de compléter l’équipe sans attester une présence.
7. Le déverrouillage conserve les engagements. Une revalidation identique reste silencieuse. Un retrait libère la place et ne peut être annulé implicitement. Un remplacement validé informe une seule fois les personnes entrante et sortante après la transaction. Tester aussi le remplissage ultérieur d’une place libre.

**Acceptance Criteria — Material 3 (UI)**

M3-1 à M3-5, UX-DR11, UX-3 à UX-6. Réutiliser Équipe et les composants Material. Vérifier au clavier et au toucher les aides disponibles, les états sélectionné et confirmé sans couleur seule, le focus et les contrastes en clair et sombre sur téléphone et ordinateur.


### Story 23.27 : Activer ou désactiver le module Sondages

En tant qu’administrateur d’association, je veux pouvoir activer ou désactiver les sondages autonomes selon les besoins de mon association.

**Références** — CAP-12, 23.25 et réglage du module Spectacles en 23.23. Demande de Patrice pendant la recette de 23.25 ; il confirme une story de suivi dédiée. À préparer après 23.25, indépendamment de 23.26.

**Critères à préciser avant développement**

1. Ajouter un réglage Sondages au niveau de l’association, avec une commande réservée aux administrateurs et protégée côté serveur.
2. Préciser le comportement du +, du menu association, de la rubrique, des actions Accueil, des échéances dans l’agenda et des accès directs quand le module est désactivé.
3. Définir les valeurs par défaut pour les associations nouvelles et existantes, et les effets sur les sondages en cours, les sondages clôturés et les échéances lors de la désactivation puis de la réactivation. Préserver les données existantes et les réponses individuelles.
4. Le réglage porte sur les sondages autonomes. Vérifier la compatibilité des sondages historiques et des choix liés à un événement.

**Acceptance Criteria — Material 3 (UI)**

M3-1 à M3-5 et UX-DR11. Réutiliser les réglages de modules administratifs existants, avec libellés, état et éventuelle confirmation accessibles. Tester le menu, les raccourcis et les accès directs sur téléphone et ordinateur.
