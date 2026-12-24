---
name: association-groups
type: architecture-spine
purpose: build-substrate
altitude: feature
paradigm: architecture en couches et modules métier
scope: Ouverture de HatCast V2 aux groupes associatifs
status: final
created: 2026-10-27
updated: 2026-12-22
binds: [CAP-1, CAP-2, CAP-3, CAP-4, CAP-5, CAP-6, CAP-7, CAP-9, CAP-10, CAP-11, CAP-12]
sources:
  - ../../../specs/spec-association-groups/SPEC.md
  - ../../../specs/spec-association-groups/configuration-contract.md
  - ../../../specs/spec-association-groups/open-decisions.md
  - ../../../specs/spec-association-groups/brownfield.md
  - ../../../specs/spec-association-groups/glossary.md
companions:
  - .memlog.md
---

# Contrat d’architecture — Groupes associatifs

## Paradigme

Faire évoluer les modules métier V2 existants : Angular présente les données et appelle l’API ; les services Kotlin/Spring vérifient les droits, portent les règles et les transactions ; PostgreSQL conserve les données. Pas de branche métier par activité ni de moteur générique de workflow. Les évolutions des modules restent ciblées.

```mermaid
flowchart LR
    UI[Angular : parcours et contexte] --> API[API : autorisation et contrats]
    API --> METIER[Services métier : événements, catalogues, participation]
    METIER --> EVENEMENT[Événement de saison : dates, nature et mode]
    EVENEMENT --> MODE{Mode de participation}
    MODE --> INFO[Information sans réponse]
    MODE --> DISPO[Disponibilité simple]
    MODE --> WISH[Souhaits par choix ou rôle]
    DISPO -->|Équipe demandée| TEAM[Sélection manuelle]
    WISH -->|Équipe demandée| TEAM
    TEAM -->|Aide facultative| AUTO[Tirage ou répartition selon éligibilité]
    METIER --> POLL[Sondage autonome et échéance facultative]
    METIER --> DB[(PostgreSQL)]
    METIER --> AUDIT[Audit transactionnel]
    METIER --> NOTIF[Notifications après commit]
```

## Invariants

### AD-1 — V2 commune [ADOPTED]

- **Binds:** CAP-1 à CAP-7, CAP-9 à CAP-12.
- **Prevents:** les variantes indépendantes théâtre/sport et une refonte générale prématurée.
- **Rule:** Étendre les parcours et services V2 existants uniquement aux points nécessaires aux capacités demandées.

### AD-2 — Identité stable [ADOPTED]

- **Binds:** rôles, types, disponibilités, sélections, préférences, statistiques et audit.
- **Prevents:** la rupture ou la fusion d’historiques lors d’un renommage.
- **Rule:** L’identité d’une définition est indépendante de son libellé ; les clés historiques et leur sens restent compatibles. Le libellé courant s’affiche dans les vues et statistiques ; les traces d’audit et contenus utilisateur conservent leurs données historiques. L’identité n’est jamais recyclée.

### AD-3 — Archivage des définitions [ADOPTED]

- **Binds:** catalogues de rôles et types.
- **Prevents:** les références historiques orphelines et la réutilisation involontaire.
- **Rule:** Une définition archivée reste résoluble pour les références existantes et n’est plus proposée lors de la création de nouveaux événements ou besoins. Les besoins déjà offerts sur un événement restent utilisables pour candidater et affecter ; l’archivage ne retire aucune place ni donnée référencée.

### AD-4 — Information sans confirmation [ADOPTED]

- **Binds:** validation et revalidation sans confirmation, notifications et tâches.
- **Prevents:** une demande de confirmation fictive et les notifications répétées.
- **Rule:** Informer les personnes nouvellement sélectionnées par un message distinct d’une demande de confirmation ; aucune tâche ni rappel de confirmation. Une revalidation inchangée est silencieuse ; après validation d’un remplacement, informer les personnes entrante et sortante. Les modifications de brouillon restent silencieuses. Les notifications suivent le commit de la mutation.

### AD-5 — Catalogues autonomes [ADOPTED]

- **Binds:** CAP-4 et CAP-5.
- **Prevents:** la propagation d’un changement de catalogue vers d’autres groupes.
- **Rule:** Chaque groupe possède ses définitions persistantes de rôles et de types, initialisées depuis les modèles existants. Ceux-ci ne sont pas une source d’héritage dynamique après initialisation. Les références historiques se résolvent avec l’identité du groupe ; chaque ajout est propre à celui-ci.

Les formats partagent le catalogue de rôles de spectacle. Un type générique porte ses choix, sans activité prédéfinie obligatoire. La valeur technique `EVENT` désigne le type ou événement ordinaire générique. Les natures historiques d’annonce, stage et entraînement restent résolubles. Passer un type ordinaire historique à `EVENT` conserve sa clé, ses offres et la nature effective des occurrences existantes ; les références génériques et ordinaires sont compatibles. Interdire les transitions entre les deux catalogues lorsqu’elles invalident une référence existante. Une reprise explicite dans la même association conserve une identité commune, avec capacité propre à chaque offre. Une occurrence peut proposer un choix ponctuel, avec ou sans type. Une action explicite et autorisée peut ajouter ce choix au type de l’occurrence : promouvoir ou partager la même identité, conserver les références et enregistrer atomiquement la définition, l’offre d’événement et l’offre de type. L’autorisation de créer un événement ne confère pas d’autorisation de modifier un catalogue. Les autres offres déjà enregistrées gardent leurs capacités. Aucun rapprochement par libellé. Préserver les références des anciens créneaux, y compris les réponses, affectations et historiques. Ne jamais exposer un choix ponctuel comme rôle de spectacle.

### AD-6 — Préférences de rôles par groupe [ADOPTED]

- **Binds:** préférences de membre, disponibilité, catalogues.
- **Prevents:** la propagation d’une préférence ou d’une clé personnalisée entre groupes.
- **Rule:** Les préférences de rôles de spectacle appartiennent à l’adhésion et sont validées dans le catalogue du groupe. Initialiser depuis les préférences existantes : une liste explicite reste explicite et la valeur vide historique signifie toujours dynamiquement « tous les rôles » du groupe, y compris les futurs rôles. Une modification ultérieure affecte uniquement le groupe choisi. L’ancien chemin global sans contexte groupe ne doit plus écrire sur les adhésions : une mutation ambiguë échoue explicitement ; sa lecture ne prétend pas représenter les préférences d’un groupe. La transition des anciens clients est définie avant tout déploiement. Nom et genre du profil restent communs.

### AD-7 — Statistiques par rôle [ADOPTED]

- **Binds:** statistiques, catégories, rôles et types.
- **Prevents:** l’invisibilité des nouveaux rôles et le double comptage d’un événement multirôle.
- **Rule:** Compter disponibilités, sélections et retraits pour chaque rôle, y compris personnalisé ; compter une personne au plus une fois par événement dans le total d’événements. Un même calcul alimente interface et exports : conserver les prédicats historiques de sélection et de candidatures wildcard, en y intégrant `SELECTED` comme engagement. Préserver les regroupements et calculs théâtre existants sans classer automatiquement les rôles ajoutés dans Jeu, Décorum ou Bénévolat. Conserver catégories et filtres même sans tirage. Une sélection ne prouve pas une présence réelle.

Les statistiques générales par rôle incluent les sélections hors spectacle.
Les prédécesseurs, statistiques de spectacles, calculs d’équité et avertissements
de rejeu utilisent le même périmètre de spectacles dans les vues et exports.
Exclure les événements hors spectacle même après validation de leur composition.
Les comptes de disponibilité simple restent propres à l’événement.

### AD-8 — Tirage et rôles ajoutés [ADOPTED]

- **Binds:** tirage, parité, formules et rôles personnalisés.
- **Prevents:** l’attribution implicite de la sémantique `player` ou `volunteer` à un rôle ajouté.
- **Rule:** Sur un spectacle dont le tirage est activé, tous les rôles offerts sont éligibles, y compris les rôles ajoutés, avec les facteurs communs existants calculés selon leur identité et historique propres. Par défaut, conserver l’ordre historique des rôles existants puis traiter les rôles ajoutés selon un ordre stable défini par le catalogue, avec départage par identité stable. Un administrateur peut définir la priorité des rôles dans une section dédiée aux réglages du tirage ; la priorité choisie est commune au tirage et aux simulations futurs. Un changement de priorité ne réécrit ni les résultats ni les snapshots de chances déjà enregistrés. Préserver les exclusions inter-rôles du tirage et l’indicateur de parité dans son périmètre ; aucune classification automatique ni configuration de parité par rôle. Les rôles restent disponibles pour sélection manuelle et statistiques sans tirage.

Le serveur vérifie la sélection, la méthode effective et le périmètre d’équité pour le tirage, la simulation et les lecteurs de chances. La seule activation de Spectacles ne suffit pas. Pour les événements génériques, refuser par défaut et n’autoriser que les sélections explicitement compatibles. Tant que ce contrat étendu est indisponible, maintenir le refus hors spectacle. Sans tirage, masquer les chances y compris pour le choix manuel.

Le calcul générique isole association, saison, catégorie et identité du choix partagé ou sélection sans choix. Deux libellés identiques ne partagent aucun historique par inférence. Les catégories restent accessibles aux statistiques indépendamment du tirage. Les périmètres historiques des spectacles, y compris les comparaisons entre catégories, gardent leurs propres règles.

### AD-9### AD-9 — Initialisation des groupes [ADOPTED]

- **Binds:** création de groupe et réglages.
- **Prevents:** des comportements initiaux divergents entre groupes et la régression des usages existants.
- **Rule:** Le profil Association initialise Spectacles désactivé et Troupe de spectacle l’active. Activer pour les troupes historiques. L’administration autorisée peut basculer le module. Le serveur contrôle les créations et réglages spécialisés. La désactivation conserve la gestion des engagements et fiches existants, les formats, les droits et les historiques. La réactivation retrouve la configuration. Les spectacles héritent initialement du tirage autorisé et du bénévolat obligatoire si proposé. Confirmation requise par défaut, surcharge par type ou format.

### AD-10### AD-10 — Vocabulaire contextuel [ADOPTED]

- **Binds:** CAP-1, CAP-2, CAP-9 et vues multigroupes.
- **Prevents:** la contamination entre groupes et la dépendance à une traduction générale.
- **Rule:** Résoudre Association ou Troupe selon le contexte autorisé, puis Événement, Type, Choix et Sélection ou Spectacle, Format, Rôle et Composition selon la fiche. Une troupe peut organiser les deux. Dans une vue agrégée, les commandes communes utilisent le vocabulaire général. Les composants, messages serveur, notifications et noms accessibles suivent la même résolution, y compris les formes grammaticales. Aucun dictionnaire à éditer. Préserver les textes saisis et les instantanés d’audit.

### AD-11### AD-11 — Réouverture et désistement [ADOPTED]

- **Binds:** sélection sans confirmation, verrouillage et remplacements.
- **Prevents:** la perte des engagements et la réaffectation implicite d’une personne désistée.
- **Rule:** Déverrouiller conserve les engagements ; revalider sans changement les conserve. Le désistement libère la place et reste dans l’historique ; une revalidation ne réaffecte pas automatiquement la personne. Une nouvelle affectation devient engagement lors de sa validation explicite par l’organisateur, y compris le remplissage autorisé d’une place libre dans une sélection déjà validée.

### AD-12 — Sélectionné distinct de confirmé [ADOPTED]

- **Binds:** états, API, interface, audit, statistiques, notifications et rappels.
- **Prevents:** la présentation d’une décision de l’organisateur comme une confirmation du membre.
- **Rule:** Après validation sans confirmation, une affectation porte l’état persistant `SELECTED`, exposé `selected` dans le contrat API, distinct d’une projection statistique et d’une affectation de brouillon. `CONFIRMED` conserve sa sémantique existante de confirmation, y compris une confirmation enregistrée par proxy avec sa provenance. Les deux états représentent un engagement opérationnel et permettent le désistement, sans prouver la présence réelle. Une équipe dont les places requises sont engagées ou dispensées est complète ; son libellé ne prétend pas que tous ont confirmé. Pour un événement sans confirmation, aucune action de confirmation, y compris par proxy ou agenda, n’est proposée ni acceptée par l’API. Les tâches et rappels de confirmation excluent `SELECTED` ; conserver les couleurs de participation. Tous les lecteurs d’état, API et anciens clients doivent gérer explicitement cette valeur lors de la transition.

### AD-13 — Règles effectives par événement [ADOPTED]

- **Binds:** CAP-3, CAP-5, CAP-6, CAP-7, CAP-10 et création d’événement.
- **Prevents:** la rétroactivité des réglages et les désaccords entre affichage, API et notifications.
- **Rule:** À la création d’un événement en mode sélection, le serveur résout et persiste transactionnellement les règles effectives de tirage, d’obligation bénévole (spectacles uniquement, défaut de la troupe) et de confirmation, ainsi que les besoins issus du type, sur une vue cohérente des défauts. Le choix de confirmation du type est « hériter », « requis » ou « non requis » ; seuls les besoins explicitement fournis et validés à la création remplacent les besoins par défaut. Les consommateurs utilisent les règles de l’événement, jamais les défauts courants pour réinterpréter un événement existant. En bénévolat facultatif, joueur seul, bénévole seul ou les deux sont valides lorsque les rôles correspondants sont offerts ; validation identique pour soi et proxy. Les besoins restent éditables ; un changement de type ne les réinitialise pas implicitement et ne modifie pas les règles effectives. Cette persistance ne crée pas d’éditeur d’override de confirmation ou bénévolat. Le tirage et ses simulations sont refusés côté API lorsque la règle effective le désactive ; les données et contrôles de formule, explications et probabilités ne sont pas exposés dans les parcours de l’événement, y compris le choix manuel de candidats, qui reste disponible. Les couleurs d’état restent visibles.

L’information exclut toute réponse. La collecte seule exclut équipe, bénévolat et confirmation. Distinguer réponse simple et constitution explicite parmi les disponibles. Résoudre méthode, capacité et besoins au niveau de la fiche. Une évolution de modèle ou du module ne réinterprète jamais les réponses historiques.

### AD-14### AD-14 — Autorité et isolation [ADOPTED]

- **Binds:** catalogues, règles, préférences, navigation et vues agrégées.
- **Prevents:** les accès ou références d’un groupe utilisés dans un autre.
- **Rule:** Le serveur dérive le groupe autorisé depuis l’événement, sa saison ou l’adhésion ciblée et vérifie qu’une définition appartient à ce groupe. Il autorise les administrateurs et les organisateurs de la saison ciblée à créer et modifier les informations générales de tous les événements de cette saison, quel que soit leur créateur. Les permissions existantes d’archivage, de lecture, d’invitation et d’administration des organisateurs et catégories restent distinctes. Chaque élément d’un agrégat multigroupe utilise son propre contexte ; le groupe mémorisé de navigation ne fait pas autorité sur un événement. L’audit accompagne la mutation dans sa transaction.

### AD-15 — Transition compatible [ADOPTED]

- **Binds:** données historiques, catalogues, règles effectives et déploiements.
- **Prevents:** la réinterprétation des événements, références et réponses existants.
- **Rule:** Définir une correspondance vérifiable des clés et règles historiques avant toute migration ; les anciens événements conservent leur comportement V2 effectif, y compris les règles spécifiques des types existants comme `deplacement`, et les préférences vides ainsi que les candidatures historiques wildcard gardent leur sens. Préserver identités, affectations, historiques, audit et snapshots de chances. Coordonner la prise en charge du nouvel état par les lecteurs, écrivains, clients PWA et rollback avant toute écriture de cet état ; assurer la compatibilité des lectures/écritures pendant une transition mixte ou empêcher cette transition. Prévoir vérification et retour arrière documentés avant exécution.

La migration additive vérifie les valeurs historiques de nature et de mode,
dont les sondages. Elle conserve les types, slugs, fiches et liens publics.
Elle distingue heure inconnue et minuit réel. Les écritures des anciennes
PWA préservent les nouveaux champs déjà enregistrés.

### AD-16 — Agenda et participation [ADOPTED]

- **Binds:** CAP-10, dates, publication, réponses et affectations.
- **Prevents:** les parcours incohérents entre accueil, agenda, détail, API et rappels.
- **Rule:** Le modèle événement de saison porte le genre événement (`EVENT`) ou spectacle (`SHOW`) et les valeurs historiques de nature, distincts du type et
  de la catégorie, et le mode de participation. Titre et date de début suffisent
  à créer le brouillon. La date de fin reprend celle du début par défaut.
  Les heures et autres détails restent facultatifs pour la création interne.
  Les listes et compteurs incluent les événements en cours jusqu’à leur fin.
- La publication interne suit les règles de visibilité des spectacles. Elle
  peut se faire sans ouvrir les disponibilités. La publication publique exige
  séparément un opt-in et les métadonnées publiques requises.
- Le serveur refuse les réponses pour un événement informatif. En disponibilité
  simple, soi et proxy autorisé écrivent le même état par personne. Le décompte
  distingue Dispo, Pas dispo et Non renseigné. Ces réponses seules excluent affectation
  et confirmation. AD-17 régit la constitution explicite. Les tâches et notifications existantes s’appliquent aux
  actions permises. Information exclut les rappels de disponibilité et
  collecte simple seule exclut les alertes d’équipe incomplète.
- Les stages et ateliers peuvent proposer plusieurs créneaux comme choix.
  Conserver les identités historiques des rôles de créneau. Une personne peut exprimer plusieurs souhaits,
  un refus explicite ou aucune réponse ; les compteurs par rôle et le total
  distinct utilisent la même réponse, y compris par proxy. Le sondage peut rester
  autonome, sans affectation, confirmation, tâche d’équipe incomplète ni rappel de
  vacance. La sélection manuelle est déclenchée explicitement si nécessaire ; le
  libellé de créneau ne porte pas de calendrier indépendant.
- La sélection conserve les identités des choix et rôles offerts. Les capacités
  facultatives appartiennent aux offres de l’événement. Le serveur
  vérifie le plafond dans la transaction d’affectation, y compris en concurrence.
  Une capacité inutilisée ne crée ni équipe incomplète ni rappel de vacance.
  Les stages à places limitées réutilisent la confirmation et les remplacements.

### AD-17 — Constitution des équipes [ADOPTED]

- **Binds:** CAP-3, CAP-5, CAP-7, CAP-10, CAP-11.
- **Prevents:** choix fictif, attribution implicite et confusion entre réponse et engagement.
- **Rule:** Séparer collecte, décision de constituer une équipe, aide facultative et confirmation. Réutiliser l’équipe et sa validation. Pour N places sans choix, vérifier directement l’éligibilité des disponibles et le plafond global, sans créer de rôle au catalogue. Pour des alternatives, respecter souhaits et capacités par offre. Recontrôler les droits, réponses et plafonds dans la transaction, même en concurrence. Le brouillon reste ajustable et silencieux.
- La répartition équilibre les alternatives selon les règles des ateliers, préserve les affectations compatibles et laisse le Coach manuel. Le tirage dépend d’AD-8. La validation seule engage le parcours de confirmation ou l’état sélectionné (AD-4, AD-11 et AD-12). Aucun effet de bord d’une simple consultation.

### AD-18 — Sondage autonome [ADOPTED]

- **Binds:** CAP-12, association, Accueil et agenda.
- **Prevents:** fausse date d’événement, pollution des rôles et cumul de votes après modification.
- **Rule:** La consultation appartient à une association et possède question, options locales, cardinalité, échéance éventuelle et clôture. L’API vérifie les droits et remplace la réponse courante du membre de façon atomique tant que la consultation est ouverte. Une clôture ou échéance atteinte interdit les écritures tardives. Les résultats utilisent les réponses courantes.
- **Décision de droits et de confidentialité (23 décembre 2026).** Autorité de création, modification et clôture au niveau administration du groupe ; réponse pour soi par adhésion membre active, hors EXTERNE. Après validation en recette, résultats nominatifs par option accessibles aux membres autorisés dès la publication, avec noms et avatars. Les audits ne diffusent pas les choix ni une liste nominative de votants. Le modèle autonome et les contrats de lecture additifs préservent les anciennes PWA et l’audit d’événement.
- La rubrique Sondages, l’action sur l’Accueil et l’échéance éventuelle dans l’agenda pointent vers la même consultation autorisée. Aucune saison ni date fictive, aucune affectation, statistique de spectacle ou candidature. Les disponibilités historiques `survey` et les souhaits des ateliers conservent leurs contrats.
- Le module Sondages est indépendant de Spectacles et actif par défaut, y compris pour les nouveaux groupes. L’état persistant au niveau du groupe contrôle les lectures, écritures et projections. Les écritures et la bascule sont sérialisées au niveau du groupe. La suspension conserve les données et le temps réel de l’échéance ; les droits existants sont restaurés à la réactivation selon l’état courant.

## Conventions de cohérence

| Sujet | Règle |
| --- | --- |
| Identités et contrats | Les noms techniques et routes existants peuvent rester stables ; ne pas renommer les données pour changer la copy. Les identités personnalisées sont résolues dans le contexte du groupe et ne peuvent entrer en collision avec les modèles historiques. |
| Navigation | Nom et logo du groupe résolu, avec repli accessible ; groupe, saison et statistiques suivent le même contexte autorisé, y compris après changement ou échec de chargement. |
| Résolution | L’API est autorité des règles effectives ; le client les consomme pour présenter les actions autorisées. Les formulaires self et proxy appliquent la même politique bénévole effective. |
| Accessibilité | Angular Material 3, tokens existants, mobile-first et checklist `docs/v2/technical/FRONTEND_UI.md` ; distinguer état et probabilité sans s’appuyer sur la couleur seule. |
| Opérations | Réutiliser l’enveloppe V2 Angular, API Spring, PostgreSQL/Neon et environnements existants. Aucune nouvelle infrastructure ou promotion n’est décidée par ce contrat. |

## Capacités couvertes

| Capacité | Frontière | Invariants |
| --- | --- | --- |
| CAP-1 / CAP-9 | Module et vocabulaire contextuel | AD-1, AD-9, AD-10, AD-14 |
| CAP-2 | Navigation, groupe et saison | AD-10, AD-14 |
| CAP-3 | Tirage, simulations, probabilités et catégories | AD-7, AD-8, AD-13, AD-14 |
| CAP-4 | Catalogue de rôles et consommateurs | AD-2, AD-3, AD-5 à AD-8, AD-14, AD-15 |
| CAP-5 | Catalogue de types et besoins événement | AD-2, AD-3, AD-5, AD-7, AD-13 à AD-15 |
| CAP-6 | Bénévolat et disponibilités self/proxy | AD-9, AD-13 à AD-15 |
| CAP-7 | Sélection, engagement et notifications | AD-4, AD-11 à AD-15 |
| CAP-10 | Agenda de saison, dates, publication et modes de participation | AD-1, AD-7, AD-8, AD-13 à AD-16 |
| CAP-11 | Constitution et aides facultatives | AD-7, AD-8, AD-13 à AD-17 |
| CAP-12 | Consultation autonome | AD-14, AD-15, AD-18 |

## Différé et réconciliation

- **CAP-8 / Q-5 — séries :** besoin d’entraînement non confirmé ; pas de modèle de récurrence, d’exceptions ou d’édition groupée dans ce contrat. Reprendre après confirmation du besoin.
- **Q-4 — Arbitrages ouverts.** Accès direct hors saison, valeurs proposées par nature,
  filtre de présentation par type ou nature historique et changements permis après réponse ou affectation.
  Préserver les droits de lecture actuels et les données déjà saisies.
- **Contrats racine.** Aligner `SPEC.md`, `DOMAIN.md`, `ARCH.md` et OpenAPI
  lors de l’implémentation.
- **Choix locaux :** forme physique des tables, noms de champs et migration détaillée, libellés grammaticaux précis, tri des rôles, interface de configuration et tests détaillés appartiennent aux unités d’implémentation tant qu’ils respectent les invariants ci-dessus.
- **Rappels informatifs et réglages fins :** préciser la copy et les canaux au niveau de l’implémentation, sans nouvelle demande de confirmation ni création de tâche pour « sélectionné ».
