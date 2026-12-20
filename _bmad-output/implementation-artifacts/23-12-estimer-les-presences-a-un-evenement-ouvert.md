---
feature_branch: codex/23-12-disponibilites-simples
baseline_commit: d7f36ec2a1c47bc052faf18b03282d3f61c4ccf0
---

# Story 23.12 : Estimer les présences à un événement ouvert

Status: done

## Story

En tant que membre, je veux indiquer si je suis disponible, afin que le bureau estime le nombre de participants.

## Acceptance Criteria

1. Dispo, Pas dispo et Non renseigné restent distincts et chaque membre est compté une seule fois.
2. Les mêmes règles s’appliquent aux réponses personnelles et par proxy autorisé ; accueil, agenda et détail concordent.
3. Le parcours réutilise l’interaction de sondage sans imposer son format. Aucune affectation, confirmation ou alerte d’équipe incomplète n’est créée.

## Acceptance Criteria — Material 3 (UI)

- M3-1 à M3-5 : réutiliser les contrôles et tokens existants ; appliquer la checklist de `docs/v2/technical/FRONTEND_UI.md`.
- Vérifier les libellés, le clavier, le mobile, les intitulés longs et l’absence de tâches inapplicables. Documenter les limites et dérogations.

## Tasks / Subtasks

- [x] Autoriser la création d’événements en disponibilité simple indépendamment du format, avec validation serveur des rôles et des droits.
- [x] Réutiliser la saisie personnelle et proxy et préserver les trois états et le décompte par personne.
- [x] Aligner accueil, agenda et détail ; exclure les parcours de sélection et les alertes d’équipe incomplète.
- [x] Mettre à jour les contrats et les documents normatifs concernés.
- [x] Tester API et interface, droits, proxy, régressions et accessibilité ; effectuer la vérification visuelle.

## Dev Notes

- Sources : epic `association-groups`, story 23.12 ; CAP-10 ; architecture AD-14 à AD-16 ; `docs/v2/technical/FRONTEND_UI.md`.
- Prérequis 23.10, 23.6a et 23.11 intégrés au commit de base.
- Les sondages historiques sans rôle sont résolus en mode AVAILABILITY ; ne pas confondre ce mode avec le format `survey`.
- Le serveur accepte les réponses sans rôle pour le mode AVAILABILITY explicite, et conserve la règle historique des sondages. Les événements hors spectacle utilisent leur nature et leur mode indépendamment du format.
- Préserver les frontières d’autorisation de saison, de groupe et de proxy, ainsi que l’opt-in distinct de publication publique.

## Dev Agent Record

- Mode explicite AVAILABILITY dans l’éditeur pour les activités hors spectacle, sans besoins de rôles ni tirage. Les changements de besoins et la validation de sélection sont interdits côté API.
- Décompte des réponses à partir du même roster et du même index que le détail, repris dans les réponses des événements, de Mon agenda et du prochain événement de l’accueil. Les trois états sont affichés en texte. La saisie et le proxy réutilisent les écritures et les droits existants.
- Les onglets Dispos et Activité sont conservés pour une activité ouverte, avec la barre capsule existante. Les parcours historiques de format des sondages restent accessibles.
- La publication interne est distincte de l’opt-in public. Les rappels de disponibilité restent applicables et le rappel d’équipe incomplète exclut ce mode.
- Recette locale H2, Chromium à 390 × 844 : création d’un entraînement à titre long par un admin seed puis réponse personnelle au clavier en tant que Charlène. Les trois compteurs sont lisibles et mis à jour lors du passage de Dispo à Pas dispo, l’API Mon agenda concorde, l’onglet Équipe est absent et la page ne déborde pas horizontalement. Capture ignorée `.local/story-23-12/mobile.png`. Pile arrêtée après recette. Aucun essai sur téléphone physique.
- Checklist M3 : réutilisation de mat-select, mat-form-field, du sondage, de ses contrôles accessibles et de la barre capsule. Aucun nouveau style, token, overlay, icône ou chrome de navigation. Les points applicables (libellés, clavier, petit écran, statut textuel) ont été contrôlés dans Chromium. Les contrôles existants conservent leurs dimensions ; pas de mesure individuelle des cibles, ni de recette desktop exhaustive.
- Vérifications finales : 121 tests API (13 classes) et 218 tests Angular (7 fichiers), tous réussis. Le scénario API couvre le refus en brouillon, les rôles interdits, le format indépendant du sondage, les réponses personnelle et proxy, les droits, les compteurs agenda/détail, le refus du tirage et l’effacement. `git diff --check` réussi. Story prête pour revue locale.

## Review Findings — 2026-12-19

Revue BMad avec trois relectures indépendantes (adversariale, cas limites, couverture) et contrôle des critères de la story par l’agent principal. Constatations regroupées et corrigées :

- BUG-203 : doublon de l’estimation avec des métadonnées et décompte local périmé après saisie ; la mutation renvoie maintenant les totaux serveur, repris par l’accueil et les agendas.
- BUG-204 : refus du membre exclu dès la saisie personnelle, comme pour le proxy, sans modifier la règle historique des spectacles.
- BUG-205 : format imposé refusé en création, présentation des sondages historiques préservée, marqueur de brouillon préservé.
- BUG-206 : les noms accessibles exposent les trois compteurs.
- BUG-207 : les listes chargent les réponses, exclusions et invités par lot et partagent le roster par saison. Les totaux ne chargent pas les avatars.
- Couverture ajoutée : dédoublonnage d’un compte lié à deux lignes saison, remplacement proxy / soi, trois totaux dans l’accueil, agenda et détail, refus de réponse d’un membre exclu, format non applicable, affichage unique et accessible avec description, total serveur après une sauvegarde sur une carte périmée.
- Validation de revue : suite API élargie réussie (122 tests, dont le nouveau scénario d’accueil et de dédoublonnage), puis 63 tests API réussis après les derniers correctifs. Suite Angular élargie : 649/654 au premier passage avec un fichier localStorage Node 26 partagé ; les deux suites contenant les cinq échecs de stockage ont toutes réussi isolément (26 et 45 tests). Dernière vérification ciblée de 53 tests Angular réussie, puis nouveau test de transmission du total dans le dialogue réussi avec sa suite isolée. Aucun test désactivé. `git diff --check` réussi. Statut maintenu à `review`.

## Recette vidéo — 2026-12-19

- Onze séquences assemblées (1 min 31 s) depuis la pile `--offline` H2 locale et Chromium à 440 × 880, comptes fictifs Patrice et Charlène. Vidéo `.local/story-23-12/recette-video/recette-23-12.mp4`, résultats `.local/story-23-12/recette-video/resultats.json` (artefacts ignorés).
- Création par l’éditeur, brouillon invisible dans Mon agenda, publication privée, Dispo / Pas dispo / effacement, saisie depuis Mon agenda, réponse proxy sur le même compte, réponse de l’organisateur. Les 32 participants donnent une estimation identique de 1 Dispo, 1 Pas dispo, 30 Non renseigné sur l’accueil, Mon agenda, agenda saison et détail.
- Annonce informative sans collecte, refus réels de proxy non autorisé (403), tirage (409), rôles et format imposés (400), réponse informative (409). Aucune action de confirmation. Exclusion et réintégration : refus personnel 403 et proxy 404, retrait de la personne du décompte et restauration de sa réponse à la réintégration. Stage et rendez-vous ouverts ont le même parcours sans onglet Équipe. Pas de téléphone physique ni envoi de notification externe.
- Point de libellé mineur découvert : BUG-208 (« Nouveau spectacle » et message de création), consigné pour traitement ultérieur. La recette métier et les droits sont PASS. Le statut reste `review`, en attente de validation humaine.
- Diagnostic complémentaire après vidéo : la lecture agrégée des dispos d’un brouillon par un membre ordinaire retourne bien 403 pour l’activité et le spectacle historique, mais génère dans les deux cas une exception transactionnelle côté serveur (BUG-209). Les contrôles de droits restent conformes ; résultat du diagnostic `.local/story-23-12/recette-video/diagnostic-brouillon.json`.

### Correctifs après recette — 2026-12-19

- BUG-208 : menu « Nouvel événement », confirmation « Événement créé » et message de droits de création générique. Le bandeau d’une activité en brouillon emploie également « événement ».
- BUG-209 : le bootstrap de l’onglet Dispos vérifie le droit de lire le résumé avant d’invoquer le service transactionnel. Pour le membre ordinaire, la fiche par lien direct est disponible sans résumé des dispos, et son écran montre le bandeau de brouillon. Le résumé direct et les écritures restent refusés. Les tests couvrent les deux modes et les deux routes (ID et slug), ainsi que l’accès organisateur.
- Vérifications : 66 tests API et 174 tests Angular ciblés réussis au total, dont la dernière suite du bandeau (19 tests). `git diff --check` réussi. La story reste `review`.

## Clôture locale — 2026-12-19

- Patrice a demandé la clôture locale après la revue, la recette enregistrée et les deux derniers correctifs. La story 23.13 est cadrée séparément pour les ateliers à plusieurs créneaux et sélection facultative.
- Dernière vérification de clôture sur la story : 132 tests API (14 classes) et 354 tests Angular (21 fichiers), tous réussis ; `git diff --check` réussi. Les résultats de la recette et la vidéo sont conservés dans le checkout d’intégration sous `.local/story-23-12/recette-video/` avant retrait du worktree.
- Intégration locale dans `v2`, sans push ni déploiement.
