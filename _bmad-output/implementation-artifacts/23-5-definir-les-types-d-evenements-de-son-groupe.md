---
feature_branch: codex/23-5-types-evenements
baseline_commit: 23383c80
---

# Story 23.5 : Définir les types d’événements de son groupe

Status: done

## Story

En tant qu’administrateur de groupe, je veux gérer des types d’événements adaptés à nos activités, afin de réutiliser des besoins de rôles sans configurer chaque événement à partir de zéro.

## Acceptance Criteria

1. **Étant donné** un groupe nouveau ou existant, **lorsque** son catalogue est initialisé, **alors** il possède ses propres types issus des modèles existants, sans héritage dynamique des modifications ultérieures des modèles ou des autres groupes.
2. **Étant donné** les droits d’administration existants, **lorsque** je crée, renomme ou archive un type, **alors** son identité reste stable et n’est jamais recyclée. Son nom courant apparaît dans les vues courantes, tandis que l’audit historique est préservé.
3. **Étant donné** un type actif, **lorsque** je définis ses besoins de rôles par défaut, **alors** seuls les rôles autorisés de ce groupe sont proposés. La nature de l’événement, le type et la catégorie restent distincts. Un événement informatif ou à disponibilité simple peut être créé sans configurer de type personnalisé.
4. **Étant donné** un nouvel événement individuel, **lorsque** je choisis un type, **alors** ses besoins sont repris comme valeurs initiales et restent modifiables pour cet événement. Des besoins explicitement fournis et valides sont respectés.
5. **Étant donné** un événement existant, **lorsque** les besoins par défaut de son type changent ou que je change son type, **alors** ses besoins ne sont pas réinitialisés silencieusement.
6. **Étant donné** un type archivé, **lorsque** je crée un événement, **alors** il n’est plus proposé ; les événements qui le référencent restent lisibles et utilisables. Les clés et comportements historiques, notamment ceux de `deplacement`, sont préservés.
7. **Étant donné** plusieurs groupes, **lorsqu’un** type est modifié dans l’un, **alors** les autres catalogues restent inchangés et l’API refuse toute référence hors du groupe autorisé.
8. **Étant donné** une nature et un type d’événement, **lorsque** l’organisateur ouvre l’éditeur, **alors** seuls les champs applicables sont proposés. La billetterie est réservée aux spectacles, indépendamment du nom du type personnalisé ; le changement de contexte ne rend pas un champ masqué obligatoire et n’envoie pas sa valeur.

9. L’administrateur rattache un type personnalisé à une nature ; le sélecteur d’activité regroupe les types correspondants, l’API refuse les références incompatibles et les événements sans type personnalisé restent possibles. Un type déjà utilisé conserve sa nature.
10. Avec un type de spectacle actif présélectionné, le titre et la date suffisent. Entraînement, stage et annonce peuvent être ajoutés directement, avec une demande facultative de disponibilités.
11. Les types archivés se consultent séparément. La confirmation d’archivage identifie le type et son activité et reste accessible sans parcourir la liste.

Le choix de confirmation associé au type est introduit avec le parcours de confirmation facultative, sans changement rétroactif des événements existants.

**Couverture produit :** [Epic 23](../planning-artifacts/association-groups/epics.md), CAP-5, AD-2, AD-3, AD-5, AD-13, AD-14, AD-15, UX-DR11.

## Acceptance Criteria — Material 3 (UI)


- M3-1 : contrôles Angular Material (onglets, boutons, champs, selects et dialogs).
- M3-2 : tokens du thème Material existant, onglets conformes au mixin capsule.
- M3-3 : disposition mobile et desktop, libellés accessibles, cibles tactiles de 48 dp.
- M3-4 : chrome global N/A, conserver l’onglet de paramètres existant.
- M3-5 : contrôle de la checklist [FRONTEND_UI.md](../../docs/v2/technical/FRONTEND_UI.md), clavier et mobile.

## Tasks / Subtasks

- [x] Catalogue persistant et migration additive (AC 1, 2, 6, 7).
- [x] Administration, validation et résolution serveur des besoins (AC 2–7).
- [x] Paramètres de groupe et éditeurs existants (AC 3–8, M3-1–M3-5).
- [x] Vérifications API et Angular, mobile et clavier.

## Dev Notes

Réutiliser le verrou de groupe de 23.3 et les éditeurs existants. La nature et la catégorie restent distinctes. Les modifications de type sur les événements personnalisés exigent un client compatible. Les choix de confirmation restent traités par 23.8.

## Dev Agent Record

### Completion Notes List

- Catalogue de types autonome par groupe, identités historiques et UUID nouveaux, archivage sans suppression, audit transactionnel. V111 ne modifie aucune table d’événement.
- Création : modèle résolu côté serveur sous verrou. Modification de type et renommage n’altèrent pas les besoins historiques. Si aucun besoin n’a été modifié dans l’éditeur Équipe, le PATCH n’envoie pas les besoins.
- Les annonces et disponibilités simples utilisent leur parcours sans type personnalisé ; la billetterie reste réservée à la nature spectacle.
- La compatibilité des anciens clients et du retour arrière est décrite dans [group-event-type-catalogs.md](../../docs/v2/migration/group-event-type-catalogs.md).

### Tests (19 décembre 2026)

- API : tests ciblés EventControllerIntegrationTest, EventServiceUpdateTest, GroupRoleCatalogMigrationTest, PublicAgenda*Test et NotificationPayloadBuilderTest réussis.
- Migration : test H2 et PostgreSQL 17 jetable réussi, comparant les tables historiques et les catalogues des groupes existants et nouveaux.
- Angular : compilation development réussie et 237 tests ciblés réussis (7 suites). Node 26 nécessite `NODE_OPTIONS=--no-experimental-webstorage` pour laisser JSDOM fournir localStorage.
- Chromium hors ligne : à 390 et 1280 px, administration des types (création, renommage, archivage, conservation des besoins), action clavier Enter, absence de débordement horizontal. Création réelle depuis la saison avec type personnalisé et sept places copiées, masquage de Type et billetterie pour un entraînement. Pas de test sur téléphone physique.
- Checklist M3 : composants Material, tokens existants, onglets capsule réutilisés, libellés accessibles, boutons de 48 px, formulaire et liste flexibles, navigation globale inchangée. BUG-221 relevé sur la bannière PWA existante ; contourné en la fermant.
- Aucun push ni déploiement. Revue locale et recette humaine possibles.


### Recette filmée de suivi

- Pile V2 redémarrée en mode `--offline`, API UP, front HTTPS et proxy vérifiés.
- BUG-222 détecté au premier passage (sélecteur de type encore désactivé après chargement). Correction par notification de changement de vue à la fin de la requête ; les 60 tests du formulaire passent, dont le nouveau scénario sans interaction.
- Passage complet enregistré : 14 contrôles réussis, avec spectacle A (5 puis 6 places), renommage du type et modèle passé à 8, spectacle B (8 places), archive, changement de type sans réinitialisation, nature entraînement et isolation de deux groupes (référence étrangère refusée en 400).
- Nouveau contrôle sur Chromium à 390 px : catalogue sans débordement horizontal, action clavier, chargement du sélecteur sans interaction, archive exclue et champs adaptés.
- Vidéo explicative de recette `hatcast-story-23-5-recette.mp4` (1 min 32 s, voix française de synthèse et sous-titres).
- BUG-223 signalé sur le calendrier préexistant du dialogue desktop. BUG-221 reste ouvert. Story en revue.


### Ajustements suite à la recette de Patrice (20 décembre 2026)

- Éditeur des types : formulaire initial sans rôle, ajout à la demande depuis les rôles actifs, emoji et quantité sur une ligne, retrait explicite. Les besoins existants et les rôles archivés déjà référencés restent éditables dans les limites applicables.
- Création : sélecteur « Activité » près du titre, regroupant annonces, stages, entraînements et types de spectacle actifs. Pas de second champ Type pour les événements sans sélection de rôles. La participation des activités hors spectacle reste réglable et les valeurs serveur nature/type/catégorie restent distinctes.
- Tests ciblés Angular : 69 réussis, dont création d'un type avec un rôle personnalisé, retrait d'un rôle archivé, exclusion des types archivés, création de spectacle et d'entraînement sans type.
- Vérification Chromium à 390 px : formulaire initial vide, ajout de deux rôles et quantités, enregistrement, sélection du type créé et changement vers entraînement.
- BUG-224 corrigé ; contrôles Material, libellés accessibles, menu et sélecteur standards, boutons de 48 px.


### Rattachement des types à leur nature (recette du 20 décembre)

- Un type personnalisé peut être rattaché à Spectacle, Stage, Entraînement ou Annonce. Le sélecteur Activité regroupe les types selon leur nature et conserve les entrées génériques pour les activités sans type. Le modèle permet de changer la nature d’un type personnalisé encore inutilisé.
- Les besoins par défaut restent activés pour les spectacles. L’usage des besoins par rôle dans les stages relève de 23.13. La disponibilité simple des activités ne dépend d’aucun type.
- Le sondage historique de disponibilités conserve sa clé et son comportement, présenté séparément du groupe Spectacle. La piste des sondages génériques ponctuels est documentée en décision ouverte, distincte des rôles et hors activation de cette story.
- Vérifications de cette extension : 150 tests Angular ciblés réussis, tests serveur de création/modification, migration historique et agenda public réussis.
- Recette Chromium à 390 px : création du type Atelier (Stage), rattachement dans le menu, création de l’événement avec disponibilité simple sans tirage ni billetterie, affichage de Stage · Atelier. BUG-225 corrigé.

### Simplification mobile après recette de Patrice, 20 décembre 2026

- Spectacles en tête et Cabaret présélectionné lorsqu’il est actif. Le début et le lieu sont visibles, la fin, la description et la billetterie se déplient sur demande. Les détails invalides restent accessibles. Hors spectacle, un interrupteur permet de demander les disponibilités.
- Paramètres allégés, types actifs regroupés par activité et archives à part. Édition et confirmation dans des dialogues avec actions en pied. Aucun changement de modèle serveur ni de données historiques.
- Recette Chromium sur la pile hors ligne. À 360 px, trois créations avec réponse HTTP 200, dont un Cabaret avec cinq places de comédien, un entraînement avec disponibilités et un stage informatif sans rôle. À 390 px, ajout de cinq rôles, confirmation au clavier, annulation puis archivage d’un type temporaire et consultation des archives. À 320 px, vérification de la confirmation et des actions. À 1280 px, champs de date et aide lisibles. BUG-223 et BUG-226 corrigés.
- Checklist M3 respectée pour les contrôles, dialogues, onglets, thèmes clair et sombre, cibles tactiles, focus et retour clavier. Navigation globale inchangée. Aucun test sur un téléphone physique par l’agent. Recette humaine ouverte.

### Retour de recette sur les ateliers

- BUG-227 : le passage à une nature hors spectacle retire actuellement les besoins par défaut du type. La création ou modification d’un type signale un homonyme actif dans la même nature. Le retrait des besoins exige une confirmation explicite, et revenir à Spectacle avant enregistrement restaure la saisie.
- Le volet facultatif de création s’intitule « Ajouter des détails ». Les rôles réutilisables des stages et entraînements seront activés par 23.13 selon le contrat existant, avec les cas des deux créneaux, des capacités et des souhaits sans sélection.
- 69 tests Angular ciblés réussis. Vérification du formulaire à 360 px dans Chromium : avertissement, confirmation, retour à Spectacle et annulation sans mutation. Checklist M3 : contrôle Material, libellé et zone tactile, confirmation lisible et accessible. Chrome et navigation inchangés.

### Clôture locale du 20 décembre 2026

Patrice a validé la recette sur téléphone. Les ajustements demandés couvrent le rattachement des types à une nature, la création simplifiée, l’archivage et la prévention du retrait involontaire des besoins. La catégorie et les identités historiques restent distinctes du type. La demande de disponibilités simples réutilise 23.12.

Les critères de 23.13 couvrent les types Stage et Entraînement, les souhaits par créneau et le rôle Coach. L’affectation manuelle relève de 23.14 après 23.6, puis la confirmation de 23.15. Les sondages à questions libres restent une décision ouverte.

Vérifications de clôture réussies sur la version validée, 270 tests Angular dans huit suites et 57 tests API dans six suites dont la migration du catalogue.
