---
feature_branch: codex/23-13-roles-stage
baseline_commit: 8c3510128184b89e328e960bdd1e87a942108cd0
---

# Story 23.13 : Proposer des rôles pour un stage

Status: done

## Story

En tant qu’organisateur, je veux proposer des rôles du catalogue de mon groupe, afin que les membres expriment leurs souhaits pour un stage ou un atelier, notamment leurs disponibilités sur plusieurs créneaux.

Le parcours couvre les natures Stage et Entraînement, quel que soit le nom du type personnalisé. Les ateliers utilisent le sélecteur Activité et le catalogue existants.

**Références :** CAP-4, CAP-5, CAP-10, AD-2, AD-3, AD-5, AD-14 à AD-16, Correct Course B1, UX-DR11. **Prérequis :** 23.12, 23.3a, 23.3 et les valeurs initiales pertinentes de 23.5.

## Acceptance Criteria

1. **Étant donné** le catalogue du groupe, **lorsque** l’organisateur propose des rôles, **alors** leurs besoins peuvent être adaptés à l’événement et toute référence à un autre groupe est refusée.
2. **Étant donné** un rôle proposé, **lorsqu’il** est renommé, **alors** ses souhaits et affectations sont conservés. Une modification des valeurs par défaut ne réinitialise pas silencieusement les besoins existants.
3. **Étant donné** un rôle de l’événement, **lorsque** l’organisateur définit ses besoins, **alors** il peut lui associer une capacité facultative propre à cet événement.
4. **Étant donné** un atelier proposant les rôles personnalisés « Groupe 18 h 20 » et « Groupe 20 h 30 », **lorsqu’un** membre ou un proxy autorisé répond, **alors** il peut cocher l’un ou les deux créneaux, choisir « Pas dispo » (sans créneau) ou effacer sa réponse (Non renseigné). Le parcours conserve les trois états, et les créneaux sont des libellés de rôles, sans imposer un calendrier distinct par rôle.
5. **Étant donné** un atelier ou stage à plusieurs créneaux, **lorsque** le bureau consulte les réponses, **alors** il voit les effectifs par créneau et le total des personnes disponibles, comptées une seule fois même si elles ont choisi plusieurs créneaux. Accueil, agenda et détail conservent le même état personnel. Les souhaits n’engagent aucune place.
6. **Étant donné** un atelier ou stage pour lequel l’organisateur souhaite seulement un sondage, **lorsque** les réponses sont collectées, **alors** aucune composition ou validation de sélection n’est obligatoire. Le parcours de sondage peut rester autonome jusqu’à la fin de l’événement, sans affectation, demande de confirmation, tâche d’équipe incomplète ni rappel de vacance. L’organisateur peut choisir explicitement de passer à la sélection manuelle selon les règles de 23.14 et 23.15 ; aucun tirage ni calcul de chances n’est proposé.
7. Pour un type de nature Stage ou Entraînement, l’administrateur peut préparer des rôles réutilisables, par exemple Coach (1), Groupe 18 h 20 (14) et Groupe 20 h 30 (14). La création en mode souhaits reprend ces valeurs, ajustables par événement. Le passage entre ces deux natures pour un type modifiable conserve ses besoins.
8. Une activité informative ou à disponibilité simple reste accessible directement, y compris avec un type doté de rôles. Seul le choix explicite des souhaits par rôle active les créneaux. « Pas dispo » est une réponse. Les événements existants conservent leur mode et leurs réponses.

9. Le formulaire de création conserve le switch « Demander les disponibilités ». Les souhaits sont facultatifs : sans proposition le sondage reste simple. Un type Stage ou Entraînement fournit les souhaits habituels à l’activation du switch, retirables ou adaptables sur l’événement. Une proposition se choisit parmi les choix réutilisables ou se crée à la volée ; elle est ponctuelle par défaut, et une action explicite peut la rendre réutilisable dans le groupe, sans modifier les valeurs du type ni perdre les réponses.

## Acceptance Criteria — Material 3 (UI)

Appliquer M3-1 à M3-5 du modèle et la checklist `docs/v2/technical/FRONTEND_UI.md` ; vérifier clavier, mobile et libellés longs ; documenter les points non applicables ou dérogations.

## Tasks / Subtasks

- [x] Activer les besoins réutilisables des types Stage et Entraînement.
- [x] Adapter la création et la modification des besoins et capacités par événement.
- [x] Collecter les souhaits multiples et les trois états par soi et proxy, et compter les personnes distinctes.
- [x] Isoler le sondage par rôle des parcours de sélection, de tirage et des rappels de composition.
- [x] Aligner accueil, agenda, détail, contrats API et documentation.
- [x] Vérifier les droits, la compatibilité des données, les tests et la checklist Material 3.

## Dev Notes

- Sources : epic association-groups, spécification CAP-4, CAP-5, CAP-10, architecture AD-2, AD-3, AD-5, AD-14 à AD-16.
- La sélection manuelle explicite relève de 23.14 et la confirmation de 23.15.

## Dev Agent Record

- Le mode `SELECTION` associé aux natures Stage et Entraînement désigne la phase autonome de souhaits. Les endpoints de composition refusent cette phase ; l’activation explicite relève du parcours de sélection manuelle prévu. Les événements informatifs et à disponibilité simple conservent leurs modes et n’acceptent aucun rôle.
- Les types Stage et Entraînement peuvent fournir les besoins initiaux. Les rôles offerts et les capacités facultatives sont éditables sur chaque événement ; V112 ajoute une colonne additive de capacités, avec défaut vide pour les événements existants. L’absence de plafond ne crée aucune affectation.
- Les réponses personnelles et par proxy réutilisent les identités du catalogue et la même disponibilité. Le décompte distinct est repris dans le détail, l’agenda et l’accueil. Les rôles d’un autre groupe sont refusés et le renommage conserve les réponses.
- Tests finaux : 70 tests API (événements, règles et contrôleur des disponibilités) et 190 tests Angular (sept suites), réussis. `git diff --check` réussi. V112 exécutée dans H2, y compris au démarrage offline.
- Recette Chromium 390 × 844 sur la pile offline du worktree : deux créneaux personnalisés sélectionnés successivement au clavier par Charlène, double choix persisté avec un seul membre disponible, passage à Pas dispo puis effacement. Aucun onglet Équipe, aucun débordement horizontal constaté. Le formulaire de Patrice montre les capacités initiales, permet de renseigner la capacité facultative du second créneau et la persiste. Captures ignorées `.local/story-23-13/mobile-deux-creneaux.png`, `.local/story-23-13/mobile-efface.png`, `.local/story-23-13/mobile-editeur.png`.
- M3-1/M3-2 : réutilisation de mat-select, mat-form-field, matInput, mat-checkbox, sondage et tokens existants, sans nouveau CSS ou changement de thème ; M3-3 : clavier, titres longs et affichage mobile contrôlés. Les dimensions tactiles existantes n’ont pas été mesurées individuellement. M3-4 : chrome global hors périmètre. M3-5 : checklist parcourue et tests des templates exécutés.
- Limites de vérification : pas de téléphone physique ni de recette exhaustive desktop. Le test de migration PostgreSQL isolée et la coordination de compatibilité des anciennes PWA restent à traiter avant tout déploiement. La revue de code et la validation humaine restent ouvertes.

## Recette vidéo — 2026-12-20

- Sept séquences (1 min 06 s) enregistrées dans Chromium 440 × 880, pile H2 offline et comptes seed fictifs. Vidéo `.local/story-23-13/recette-video/recette-23-13.mp4`, résultats `.local/story-23-13/recette-video/resultats.json`.
- Création et publication du stage avec les deux créneaux personnalisés et une capacité facultative, choix simple puis multiple au clavier, refus et effacement, saisie proxy et effectifs distincts (2 pour le premier créneau, 1 pour le second, 2 personnes disponibles en tout), concordance accueil/agenda/détail, stage informatif et stage à disponibilité simple avec le même type doté de rôles. Tous les contrôles filmés sont PASS.
- La validation humaine et la revue restent ouvertes.

## Reprise UX après recette — 2026-12-20

- Retour de Patrice : le menu « Participation » et l’empilement des rôles et capacités étaient confus. Le switch « Demander les disponibilités » est rétabli. Un sondage actif sans souhait est une disponibilité simple. Les modèles préremplissent les souhaits habituels dès l’activation ; l’ajout et le retrait n’affectent que l’événement. Les places facultatives sont sur la ligne de chaque souhait.
- Arbitrage explicite : un souhait saisi à la volée est propre à l’événement par défaut, avec bascule explicite « Réutiliser dans le groupe ». Cette création ou promotion est enregistrée en transaction lors de la validation de l’événement. L’identité de la proposition demeure stable lors de sa promotion. Les choix réutilisables et les valeurs des modèles excluent les souhaits ponctuels.
- L’interface de sondage emploie « souhaits ». Les trois modes techniques et les protections du sondage autonome sont conservés. Une activité informative et une disponibilité simple demeurent accessibles. Les modes d’un événement existant ne sont pas modifiés implicitement.
- Vérifications : 120 tests Angular ciblés réussis, dont le nouveau parcours d’ajout de souhait et la réutilisation explicite ; 67 tests du formulaire repassés après ajustement visuel. Tests d’intégration événements et règles de disponibilité réussis, dont isolation du souhait ponctuel et promotion sans changer sa clé. Recette réelle Chromium 390 × 844 réussie (switch, modèle avec deux souhaits, ajout local à 8 places, absence du choix ponctuel dans le catalogue et retour au sondage simple). Captures actualisées sous `.local/story-23-13/reprise-ux/`.
- La vidéo précédente témoigne du parcours initial avant correction UX. Elle est conservée comme trace de recette, mais son formulaire n’est plus la référence visuelle courante. La story reste en revue.

## Ajustement UX des choix — 2026-12-20

- Le switch actif montre les réponses du sondage : Pas dispo et Dispo en mode simple, Pas dispo et les souhaits proposés en mode enrichi. Le CTA « Ajouter un choix » est un bouton texte discret.
- La saisie libre reste vide à l’ouverture. À partir de deux caractères, seuls les choix correspondants sont suggérés, avec leurs émojis du catalogue ; les correspondances exactes puis de début de libellé et du modèle actif sont prioritaires, avec départage alphabétique naturel. Aucun changement de comportement des réponses ni des capacités.
- Les 68 tests du formulaire passent. Recette Chromium 390 × 844 réussie : aperçu simple, recherche vide sans liste, saisie « groupe » proposant les deux créneaux triés et illustrés, Dispo remplacé par le choix ajouté, préremplissage du modèle. Captures ignorées `.local/story-23-13/reprise-ux-choix/`.

## Nouvelle recette vidéo — formulaire des choix

- Six séquences à 440 × 880, 1 min 03 s, sur la pile H2 offline. Vidéo `.local/story-23-13/recette-video-nouveaux-choix/recette-23-13-nouveaux-choix.mp4`. Résultats `.local/story-23-13/recette-video-nouveaux-choix/resultats.json`.
- Les trois parcours demandés sont PASS : sondage simple et réponse membre, modèle avec deux créneaux, choix ponctuel de 8 places et choix réutilisable sans plafond depuis l’éditeur. Les deux nouvelles réponses d'un membre valent une seule personne disponible. Dans un nouvel événement, la recherche est fermée à vide ; après saisie le souhait ponctuel est absent et le souhait réutilisable sélectionnable.
- Le retour de publication conserve le libellé « Spectacle publié » pour un stage (BUG-229). La publication elle-même a réussi.

- Ajustement visuel après recette : le CTA d’ajout partage la ligne des réponses du sondage. La réutilisation explicite apparaît sous forme d’icône disquette avec infobulle et état pressé, seulement pour un souhait ponctuel. Les champs Places utilisent une colonne commune ; les deux boutons sont rapprochés. Dérogation M3-3 documentée : largeur tactile 40 px (hauteur 48 px) pour ces deux actions compactes, avec libellés accessibles. Sur Chromium à 390 px, les quatre champs ont la même position et largeur (91 px), et les icônes sont espacées de 40 px entre leurs axes. Les 68 tests du formulaire passent.

## Recette vidéo finale après ajustements de disposition

- Six séquences (1 min 07 s) sur Chromium 440 × 880, pile H2 et comptes fictifs. Vidéo `.local/story-23-13/recette-video-finale/recette-23-13-finale.mp4`, contrôles `.local/story-23-13/recette-video-finale/resultats.json`.
- PASS : choix simples et CTA sur une ligne, modèle et deux capacités habituelles, ajout ponctuel et réutilisable avec la disquette, quatre champs Places exactement alignés et les deux actions espacées de 40 px, souhaits du membre et décompte distinct, recherche d’un choix réutilisable lors d’un nouvel événement.

## Revue de code — 2026-12-20

- Patrice a validé la dernière recette vidéo. La revue indépendante des critères, cas limites et tests a identifié des corrections de conservation et de validation des données.
- Un choix ponctuel est renommable dans son événement sans nouvelle identité. Le retrait d’un choix ayant reçu des votes est bloqué ; les écritures de réponses et les mutations du sondage partagent le verrou de l’événement. Les libellés, les capacités et les tailles de stockage sont contrôlés, et les statistiques ne révèlent plus de souhaits ponctuels d’autres événements.
- V112 ajoute aussi le marqueur persistant `role_poll` à faux par défaut. Une sélection manuelle historique conserve son comportement ; les nouveaux sondages autonomes interdisent les mutations de composition. Le libellé de confirmation de publication des stages et entraînements a été corrigé (BUG-229).
- Vérifications finales : 72 tests API ciblés, dont la régression de sélection manuelle historique, 314 tests Angular (18 suites), et migration historique jusqu’à V112 sur PostgreSQL 17 isolé : tous réussis. `git diff --check` réussi. La pile de recette précédente est conservée dans son worktree en attendant l’intégration ; la migration PostgreSQL n’a concerné qu’une base jetable.
- La validation sur téléphone physique et le renouvellement des PWA devront être traités au déploiement. La dérogation tactile M3-3 des deux icônes de 40 × 48 px, validée en recette Chromium, reste documentée.

- Clôture locale après la story 23.16 : les deux anomalies de la 23.13 deviennent BUG-229 et BUG-230 afin de conserver BUG-228 pour les cartes agenda.
- Vérification après fusion avec 23.16 : 324 tests Angular (20 suites) réussis sur v2 ; le code API est identique à celui validé en revue. Les deux stories sont au statut done et les médias de recette sont conservés dans le checkout v2.
