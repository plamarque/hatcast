---
name: Calendrier de l’Avent La Malice
type: architecture-spine
purpose: build-substrate
altitude: feature
paradigm: Architecture en couches à domaine gouverné par l’API
scope: Calendrier de l’Avent 2026 intégré à HatCast
status: final
created: 2026-10-29
updated: 2026-10-30
visual_amendment: in-progress
binds: [FR-1, FR-2, FR-3, FR-4, FR-5, FR-6, FR-7, FR-8, FR-9, FR-10, FR-11, FR-12, FR-13]
sources:
  - ../../prds/prd-hatcast-2026-10-28/prd.md
  - ../../ux-designs/ux-hatcast-avent-2026-10-28/DESIGN.md
  - ../../ux-designs/ux-hatcast-avent-2026-10-28/EXPERIENCE.md
---

# Architecture Spine — Calendrier de l’Avent La Malice

> Le PRD, la spec et l’epic 25 sont réconciliés avec les décisions ci-dessous ; les critères et dépendances des stories révisées ont été validés avec Patrice le 29 octobre 2026.

## Paradigme

Angular présente les parcours ; l’API contrôle accès, temps, divulgation et mutations ; PostgreSQL conserve l’état partagé. Notifications et analytics ne font pas autorité sur les scores.

```mermaid
flowchart LR
  UI[Interface HatCast] --> API[API et domaine Avent]
  API --> DB[(Données du jeu)]
  Job[Planificateur Spring existant] --> API
  API --> Notify[Notifications HatCast]
  UI --> Analytics[PostHog]
```

## Invariants et règles

### AD-1 — Accès et confidentialité [ADOPTED]

**Exception opérateur de mesure approuvée :** Une identité opérateur unique et explicitement configurée peut consulter, dans une source privée authentifiée et sans cache, les scores courants calculés y compris les points en attente. L’accès nécessite une identité vérifiée et une appartenance active ; il ne donne pas accès aux choix ou à la justesse en attente. Cette exception s’applique aussi à AD-4 et AD-6 et ne modifie aucune révélation membre. Les instantanés analytiques sont envoyés directement par le serveur après validation des changements et à la frontière de révélation, sans reprise ni garantie de livraison ; le tableau indique leur date. Toute activation sur la cible réelle requiert une autorisation spécifique.

**Exception de prévisualisation approuvée :** L’exception d’aperçu autorise seulement les deux identités vérifiées et actives à lire leurs contenus et résultats futurs ; elle ne rend rien accessible aux autres personnes.


- **Binds:** FR-1, FR-4, FR-6, FR-10, FR-11, FR-13 ; contenus, API et caches.
- **Prevents:** Accès hors troupe et divulgation des contenus futurs ou de la justesse avant révélation.
- **Rule:** L’API vérifie à chaque lecture et mutation l’appartenance active à la troupe configurée et les dates et modes autorisés ; l’administration plateforme ne dispense pas de cette appartenance. Hors prévisualisation autorisée, les contenus futurs, réponses correctes et compléments révélateurs ne figurent ni dans les bundles, assets publics, caches partagés, notifications ou analytics, ni dans une réponse API anticipée. Pour un quiz jouable autorisé, l’API fournit le portrait, les trois choix et leurs récits complets facultatifs ; en production, hors prévisualisation personnelle autorisée, jusqu’à minuit Paris suivant son jour, aucune réponse, erreur, métadonnée ou donnée dérivée accessible ne révèle sa justesse ou ses points, y compris pour d’autres membres. Les réponses et scores en attente restent côté serveur en production, sauf projection privée des scores pour l’opérateur de mesure autorisé ci-dessus. En test isolé, seule l’exception de classement d’AD-4 permet un indice par le score ; les réponses détaillées et résultats restent soumis à leur révélation simulée. Les portraits sensibles et leurs URL directes sont soumis aux mêmes contrôles. Les lectures sensibles sont privées et non mises en cache (`Cache-Control: no-store`) ; service worker, stockage client et intermédiaires ne doivent pas conserver ou servir des données Avent sensibles périmées ou destinées à un autre compte. La protection ne couvre pas le partage volontaire par une personne ayant découvert un contenu.

### AD-2 — Essais isolés et configuration [ADOPTED]

**Exception de prévisualisation approuvée :** La prévisualisation de production est distincte du mode test et permet uniquement la suppression confirmée de la réponse personnelle au jour sélectionné et son rejeu, sans reset partagé ni changement de date ; la production utilise l’heure réelle.


- **Binds:** FR-13 ; développement, simulation et opérations.
- **Prevents:** Accès au mode test en production ou contamination de la partie réelle.
- **Rule:** Le mode test existe exclusivement en développement isolé, jamais en production ; il est visible et accessible aux membres actifs de la troupe configurée figurant sur la liste dédiée des testeurs. Cette liste ne confère aucun rôle d’administration de troupe ou de plateforme. Chaque testeur peut effacer sa propre réponse et rejouer la case, même passée, sans modifier la date ni les réponses des autres. Le contenu de développement est libre pour les besoins de test ; protéger les données personnelles et les portraits privés utilisés. Isoler effectivement données, notifications et analytics de production et interdire côté serveur toute commande de simulation ou de reset en production. Chaque onglet opérateur conserve sa date simulée en mémoire et la transmet à chaque requête ; le serveur la valide après vérification de l’environnement et de l’identité puis prélève le temps sous le verrou. Cette date ne modifie jamais le temps des autres membres. La remise à zéro ciblée redémarre la partie, sans modifier le décalage de base. Le classement de test présente le score courant de toutes les réponses normales enregistrées dans la base isolée, même non révélées et indépendamment de la date simulée ; il peut ainsi donner un indice sur des points en attente. L’ancien barème et la simulation de 25 quiz ne sont plus applicables. Tester séparément les vraies limites temporelles de production sans autoriser une horloge simulée en production.

### AD-3 — Réponses et état partagés [ADOPTED]

**Exception de prévisualisation approuvée :** Une réponse de prévisualisation est unique et personnelle, et peut être supprimée explicitement par son auteur pour rejouer ; son résultat est immédiatement visible par son auteur, tandis que sa date normale de révélation reste conservée.


- **Binds:** FR-2, FR-4 à FR-7, FR-10, FR-11.
- **Prevents:** Double réponse, calcul incohérent à contenu inchangé, perte ou divulgation du résultat entre appareils ; le risque lié à une modification exceptionnelle du contenu est accepté.
- **Rule:** Le serveur applique les jours civils Europe/Paris : les quiz quotidiens et leurs bonus éventuels des jours 1 à 24 acceptent une confirmation de 00 h inclus à 00 h le lendemain exclu ; toute confirmation attendant encore le verrou à la limite est fermée, même si elle a été reçue avant minuit. La révélation attend la fin d’une transaction déjà en cours. La base garantit une réponse définitive par membre et quiz sous concurrence et réessai ; une transaction sérialise pour un membre les mutations nécessaires au calcul. L’API permet de résoudre une confirmation incertaine sans deuxième réponse et ne retourne qu’un accusé avant révélation. Conserver choix et informations nécessaires à restituer le résultat. Les deux éditeurs autorisés peuvent modifier un quiz existant strictement avant le début de son jour réel à Paris ; les écritures sont sérialisées et contrôlent la version du contenu. Calculer 10 ou 0 points de réponse, 1 de participation et 2 par groupe non chevauchant de trois bonnes réponses successives ; une mauvaise rompt la série, un jour manqué ne la rompt pas. En production, ces données sont conservées mais non exposées avant révélation ; les totaux et rangs n’intègrent que les réponses dont le lendemain a commencé à Paris, indépendamment de la consultation par le membre. En test isolé, le classement utilise toutes les réponses enregistrées conformément à AD-4, sans modifier les règles d’affichage détaillé du résultat.

La fermeture de l’ouverture automatique est persistée par membre et jour, y compris si le contenu apparaît plus tard ; une visite sans contenu ne la consomme pas. La réponse enregistrée empêche l’ouverture automatique sur tous les appareils. Après la première découverte du calendrier, pour le retour, présenter en priorité les résultats non vus du jour révélable le plus récent, dans l’ordre quotidien puis bonus, même si une réponse plus récente attend encore sa révélation ; les résultats plus anciens restent consultables dans leurs cases. Ne marquer vu qu’après affichage effectif de l’écran via un accusé explicite du client, idempotent et persisté côté serveur ; une réponse HTTP perdue avant affichage ne suffit pas. Une interruption ou deux appareils concurrents peuvent afficher le même résultat avant que l’accusé soit reçu : ne pas prétendre garantir un affichage unique distribué ; après enregistrement du vu, les accès suivants en tiennent compte. La consultation d’une case révélée ne rejoue pas la célébration.

### AD-4 — Classement et conservation [ADOPTED]

**Exception de prévisualisation approuvée :** Les réponses de Patrice et Toinou restent hors classement ; l’aperçu ne modifie ni les rangs ni les scores des autres membres.


- **Binds:** FR-5, FR-8 à FR-10 ; conservation après l’animation.
- **Prevents:** Indices via score ou rang, classements incohérents et perte des résultats.
- **Rule:** En production, calculer chaque score personnel et chaque classement exclusivement à partir des points révélables au même instant de référence serveur ; ne publier aux membres aucun sous-total, évolution ou indicateur permettant de déduire la justesse ou les points en attente ; la projection privée de score de l’opérateur constitue l’exception explicitée en AD-1. En test isolé, calculer le classement courant à partir de toutes les réponses normales enregistrées dans la base de test, quelle que soit la date simulée ; ce classement peut donner un indice sur les points en attente. Ne pas reconstruire son état à une date simulée antérieure. Inclure tous les membres classables même sans réponse ; attribuer aux ex æquo le rang le plus bas du groupe (1, 3, 3, 4 ; tous à égalité = rang N), y compris au classement final. La chronologie du classement membre détaille la justesse et les points des quiz révélables, sans exposer les horaires ni les choix exacts. La projection de test isolé qui inclut les réponses en attente ne fournit pas cette chronologie. Exclure les comptes de Patrice et Toinou du classement tout en conservant leur score personnel. Le 25 décembre à 00 h Paris, les résultats du 24 deviennent révélables et le quiz d’association ouvre si ses huit entrées sont prêtes. Le serveur applique le même barème progressif à la révélation et au classement, d’après la taille de la grille enregistrée. Le résultat et les points deviennent révélables le 26 décembre à 00 h Paris, avec le classement final. Les réponses tardives aux quiz des jours 1 à 24 restent possibles jusqu’au 15 janvier sans effet sur le classement final. Conserver réponses et résultats après le 15 janvier ; l’accès membre cesse le 16 janvier à 00 h Paris. Aucun mécanisme spécifique aux changements d’adhésion après clôture n’est prévu.

### AD-5 — Invitation quotidienne [ADOPTED]

- **Binds:** FR-3 ; notifications.
- **Prevents:** Invitation sans quiz disponible à 10 h ou adressée aux membres ayant déjà répondu.
- **Rule:** Réutiliser le planificateur Spring et les mécanismes habituels de rappels HatCast, sans infrastructure, reprise ni garantie supplémentaires propres à l’Avent. Viser 10 h Europe/Paris du 1er au 24 décembre ; à son exécution effective, vérifier la disponibilité du quiz du jour, l’absence de réponse et les préférences habituelles. Un quiz publié après 10 h peut être invité si le traitement démarre après sa publication ; une notification manquée est acceptée. Aucun horodatage dédié ni reprise spécifique. Après la première découverte du calendrier, le lien ouvre le parcours avec priorité à la révélation ; aucun spectacle fictif. Le circuit actuel associe notifications et déduplication à un spectacle : l’adapter à une identité de quiz et de destinataire, sans créer de spectacle factice. Les limites de disponibilité et de déclenchement des rappels existants restent applicables ; le mécanisme choisi ne garantit pas un envoi à heure exacte.

### AD-6 — Mesure de participation [ADOPTED]

**Exception de prévisualisation approuvée :** Les réponses de production des deux comptes exclus peuvent être comptées ; exclure les données de développement isolé et tout contenu sensible des analytics ; les scores courants sont permis exclusivement dans la projection privée de l’opérateur selon AD-1.


- **Binds:** Réussite ; PostHog.
- **Prevents:** Mélange des essais et du jeu réel, exposition de contenus et confusion entre personnes et réponses.
- **Rule:** Mesurer la participation réelle par jour et les parcours observés, en distinguant personnes et réponses. Le dénominateur est le nombre de membres actifs au dernier instantané reçu ; les pourcentages historiques peuvent évoluer et être périmés si un envoi est manqué. Mesurer aussi l’assiduité par jours distincts et plus longue suite de jours consécutifs. Exclure les essais et ne transmettre ni anecdotes, affirmations, choix ni justesse en attente ; les scores courants ne sont permis que pour l’opérateur autorisé selon AD-1. La base fait autorité pour réponses et scores. Les visites et arrivées non enregistrées ne sont pas reconstituées, et une arrivée attribuée ne prouve pas une livraison.

### AD-7 — Identité visuelle Avent isolée [ADOPTED]

- **Binds:** Interface Avent, styles, tokens, composants, polices et ressources graphiques.
- **Prevents:** Modification ou contamination du design system et des autres écrans HatCast.
- **Rule:** Définir une racine de thème et un espace de noms explicites propres à l'Avent ; y limiter les variables, familles typographiques, styles, animations et adaptations de composants Material. Les ressources partagées de police peuvent être chargées sans application globale. Ne pas modifier les styles de base, les tokens HatCast ni les sélecteurs globaux pour installer le thème. Les composants Avent sont identifiables et réutilisables dans ce périmètre ; les surfaces rendues hors de la racine, notamment les overlays éventuels, doivent conserver cette frontière. Vérifier les interactions avec les règles globales existantes et prouver l'absence de fuite par tests visuels et styles calculés sur une page HatCast. Les règles de confidentialité et de temps AD-1–AD-6 restent intactes.

## Conventions et vérifications

- Toute décision temporelle utilise une référence serveur cohérente, jamais l’horloge du navigateur. The private catalogue is a preparation source; a workstation operator compares and synchronizes selected validated characters and complete quizzes independently into a verified target without transferring game state. Private reservations fix a stable identity to each day, even before the quiz exists. A separately confirmed test-only operation deletes selected days and their linked state transactionally, preserves canonical assignments and shared portraits while removing selected target reservations, and is forbidden in production. Runtime continues to read the target database and private portrait store. Development and production databases are distinct; production use requires separate authorization. Editing closes at the real start of the quiz day in Paris.
- Un quiz publié pendant son jour devient jouable jusqu’à minuit ; publié après son jour, il peut être joué une fois sans point après une demande explicite. La notification vérifie la disponibilité à l’exécution effective, selon AD-5.
- Les cases passées non jouées ne deviennent consultables qu’après leur date de révélation. Les écrans du 25 et après respectent la priorité de révélation et l’UX révisée.
- Angular Material et les documents UX gouvernent l’interface. Les configurations, données et effets de développement et de production sont isolés.
- Vérifier API directes, navigateur, service worker et caches sur deux comptes et appareils ; tester concurrence, réessai, 23:59:59/00:00 Paris, 24/25 décembre et 15/16 janvier, y compris contenu publié tardivement et séries interrompues ou non par un jour manqué.

## Questions ouvertes et relais

- **PRD :** reformuler FR-3 simplement : tentative d’invitation à 10 h, sous réserve du quiz disponible à l’exécution et des conditions habituelles ; envoi éventuellement tardif ou manqué sans gravité. Un quiz publié après 10 h peut être invité si le job est retardé. Réconcilier aussi FR-7 avec le résultat révélable non vu le plus récent.
- **Implémentation :** définir la procédure de reset ciblé, les garde-fous d’isolation ; vérifier les conditions de concurrence, de livraison des notifications et de préparation et transfert des seuls quiz entre bases. Définir l’accès ultérieur aux données conservées si nécessaire.
- **Spec :** réconcilier FR-1–FR-13 et AD-1–AD-6 : 24 quiz, confidentialité et projection révélée, frontières Paris, unicité, deux composantes de bonus, dernier résultat non vu, consultation des cases manquées, rangs, 25, notification et simulation retenue ; préserver rétention et mesure compatibles.
- **Epic 25 :** les critères et dépendances des stories 25.1, 25.2, 25.2a, 25.3–25.7 et 25.9 ont été révisés et validés avec Patrice le 29 octobre 2026. Couvrir les tests de fuite et caches, minuit, concurrence, reprise multi-appareils, série et frontières réelles.

**Reveal serialization contract:** Result and ranking reads acquire the same singleton clock row lock as confirmation, sample authoritative time after acquiring it, and read committed answers before releasing it. This serializes a reveal with in-flight confirmations so its scoring snapshot cannot subsequently change. A stalled transaction can delay the read beyond midnight; immediate wall-clock availability is therefore not guaranteed. Verify rollback and concurrent reads on PostgreSQL.

### Livraison du parcours membre direct

Le parcours direct utilise une seule API, une seule partie et les mêmes réponses pour tous les membres dans chaque environnement. Un verrou commun sérialise confirmation, révélations, classement et reset ; l’instant effectif est prélevé après acquisition. Deux comptes vérifiés seulement obtiennent les contrôles de développement isolé et le classement incluant les réponses en attente. Les membres ordinaires reçoivent uniquement les scores révélables. La production conserve l’heure réelle. Les anciennes tables de test sont conservées sans fusion automatique. La route directe ne constitue ni une entrée automatique ni la réalisation du calendrier ou des notifications.

### Mode test choisi explicitement

L’autorisation d’un testeur et l’activation du mode sont distinctes. À l’entrée, le mode est désactivé : même pour un testeur, l’API applique l’horloge serveur normale et le classement limité aux points révélables. Une requête de mode test est validée côté serveur après contrôle de l’environnement, de l’identité et de l’appartenance ; seul ce mode autorise les dates simulées, les commandes de test et le classement courant d’AD-4. Le choix client reste en mémoire pendant le parcours et ne modifie ni la partie ni l’horloge partagée. AD-7 continue de s’appliquer.


### Première découverte du calendrier

Avant la première découverte, l’invitation précède la révélation. Son action persiste l’état membre et retourne la projection initiale du calendrier sous le verrou, sans acquitter de résultat. Chaque accueil consulté avant découverte reçoit une tentative attribuée par le serveur : deux appareils et leurs réessais peuvent ainsi ouvrir le calendrier initial. Les requêtes répétées sont idempotentes ; les retours suivants conservent la priorité de révélation et la confidentialité temporelle.

Les tentatives de découverte expirent 24 heures après leur émission selon l’horloge réelle du serveur, indépendamment de la date simulée. Les lectures et actions de découverte purgent les tentatives expirées sous le verrou. Après expiration, une invitation encore affichée doit être rechargée ; si la découverte est déjà enregistrée, la priorité normale de révélation s’applique.

The shared private Advent bucket stores the private preparation catalogue under `catalogue/` and elf images under `portraits/`. Cloud runtime resolves simple database portrait references under `portraits/`; offline uses the local private directory. Environments retain distinct databases. Migration and deployment require separate authorization; existing objects and game state are preserved.

The V82 reservation and updated workstation operator describe the implementation under review; actual Cloud Run deployment and effective bucket access require separate authorization and verification.

La projection de classement fictif du mode test isolé reste en mémoire dans l’onglet et utilise la liste fournie par le serveur. Aucun score fictif ni réponse ne sont persistés ou partagés ; la projection disparaît à la sortie du classement et aux transitions de session.


### Accès anticipé en test de développement isolé

En développement isolé, le testeur autorisé par le serveur peut, sans activer le mode test, ouvrir et répondre à un quiz futur disponible ; son résultat personnel détaillé reste indisponible jusqu’à minuit Europe/Paris suivant le jour du cadeau, y compris en mode test. Le classement du mode test explicitement activé peut toutefois afficher des points avant révélation et donner un indice ; une date simulée peut atteindre cette échéance. La sélection ne change pas la date simulée ni l’horloge partagée ; les réponses et le rejeu restent personnels. Les cadeaux futurs conservent leur apparence habituelle ; le 25 ouvre un aperçu provisoire du podium, et les contenus manquants conservent leur comportement existant. Les règles de production, de classement et de révélation du jour restent inchangées.

### Aperçu privé de Noël

L’aperçu privé autorisé en préproduction et en production peut aussi projeter le 25 comme bilan avant sa date, indépendamment des autres cadeaux ; l’autorisation serveur et la priorité des révélations sont conservées, et le bilan anticipé reste provisoire. Cette exception ne déverrouille pas les cadeaux futurs pour les membres ordinaires. Si le lot du 25 est complet, le même contrôle d’accès permet de lire la grille et ses portraits en Avent Première. La soumission d’essai valide les associations et calcule le résultat en mémoire. Elle ne crée aucune ligne de jeu et ne modifie aucun point de classement.

### Classement final en test isolé

Le classement du mode test conserve toutes les réponses normales enregistrées, y compris quand sa date simulée est après le 25. Les associations du 25 comptent à partir du 26 décembre à minuit, heure de Paris, selon la date effective. Si des données de test contiennent exceptionnellement une réponse non révélée après le 25, son score peut donner un indice sur cette réponse aux seuls testeurs autorisés ; cette exception ne s’applique pas au classement membre ordinaire, qui reste limité aux réponses révélables. Les réponses détaillées et les horodatages restent côté serveur.


### Modification privée des quiz Avent

Patrice et Antoine, membres actifs avec adresse vérifiée, peuvent modifier les trois affirmations ordonnées, leurs récits facultatifs, le choix faux et l’explication d’un quiz existant jusqu’au début de son jour réel à Paris. L’enregistrement est atomique et refuse une version périmée ; il ne modifie ni identité, portrait, réponses ni scores. La base de chaque environnement fait autorité pour le contenu servi. Le catalogue reste une source de préparation privée et peut diverger après une modification : comparer et réconcilier explicitement chaque cible avant de remplacer son contenu, sans publier ni synchroniser une cible non autorisée.


### Quiz bonus Avent

Les identités quotidiennes et bonus sont distinctes et sérialisées sous le verrou partagé ; une réponse quotidienne enregistrée est exigée avant le bonus. Les scores et révélations suivent l’ordre quotidien puis bonus, avec le même filtre de confidentialité et la même frontière de minuit. Deux réponses à temps pour la même date ajoutent cinq points de participation au résultat du bonus, pris en compte par le même calcul de classement. Les tables additives V87 conservent les données quotidiennes ; le retour arrière conserve les données bonus et exige une stratégie de lecture compatible.
