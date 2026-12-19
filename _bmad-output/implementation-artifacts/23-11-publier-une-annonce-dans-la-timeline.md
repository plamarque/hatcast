---
feature_branch: codex/23-11-annonce-timeline
baseline_commit: 9a1a9bed9e53bedfdbf9a6fd18fb6c69779be894
---

# Story 23.11 : Publier une annonce dans la timeline

Status: done

## Story

En tant qu’organisateur, je veux publier une annonce sans demander de réponse, afin que les membres retrouvent les dates de la saison.

## Acceptance Criteria

1. Une annonce publiée est incluse dans l’agenda de saison et l’agenda membre jusqu’à la date de fin civile incluse. Un brouillon garde sa visibilité actuelle. [Epic 23.11, CAP-10, AD-14 à AD-16, A2]
2. L’annonce présente ses informations sans action de disponibilité ou d’équipe. Les écritures personnelles et par proxy sont refusées. Aucune tâche ni relance de disponibilité n’est produite. [CAP-10, AD-16]
3. La publication interne est autorisée selon les droits existants. La diffusion publique conserve son opt-in propre, son périmètre et les métadonnées publiques requises. [AD-14, AD-16]
4. Le serveur refuse le tirage et la simulation pour les événements hors spectacle. L’ajout d’un stage et d’un entraînement à une saison de spectacles préserve les probabilités, prédécesseurs, avertissements de rejeu et statistiques des spectacles. [AD-7, AD-8, 23.6a]

## Acceptance Criteria — Material 3 (UI)

- M3-1 : réutiliser le dialogue de création et les contrôles Angular Material existants (mat-select, mat-form-field, mat-dialog, mat-button).
- M3-2 : conserver les tokens du thème et les styles de cartes existants.
- M3-3 : vérifier les libellés, les actions clavier, les cibles mobiles et les titres longs à 480 px et moins. Les cartes indiquent le mode informatif et la fin quand elle diffère du début.
- M3-4 : préserver le chrome membre. La vue informative présente uniquement les informations sans onglets Dispos et Équipe.
- M3-5 : consigner la checklist de [FRONTEND_UI.md](../../docs/v2/technical/FRONTEND_UI.md) et les limites de la vérification.

## Tasks / Subtasks

- [x] Confirmer les prérequis, droits et règles de publication (AC 1 à 4).
- [x] Créer et publier les événements informatifs via le modèle et l’éditeur existants (AC 1, 3).
- [x] Adapter toutes les listes paginées et les actions de participation concernées (AC 1, 2).
- [x] Refuser les écritures et exclure les tâches et rappels de disponibilité (AC 2).
- [x] Préserver l’opt-in public et les protections du tirage livrées par 23.6a (AC 3, 4).
- [x] Aligner les contrats OpenAPI et les documents normatifs (AC 1 à 4).
- [x] Terminer les vérifications ciblées, la revue visuelle mobile et clavier (AC 1 à 4, M3-1 à M3-5).

## Dev Notes

- Sources : [epic association-groups](../planning-artifacts/association-groups/epics.md), [spec association-groups](../specs/spec-association-groups/SPEC.md), [contrat des modes](../specs/spec-association-groups/configuration-contract.md), [architecture AD-16](../planning-artifacts/architecture/architecture-association-groups-2026-10-27/ARCHITECTURE-SPINE.md).
- 23.10 (dates civiles, éditeur et autorisations de saison) et 23.6a (règles communes d’équité) sont intégrées et marquées done au démarrage.
- Les modes de réponse simple et de sélection de stages restent dans 23.12 à 23.15. Cette étape accepte INFORMATION pour annonce, stage et entraînement.
- Le serveur conserve le timestamp historique comme marqueur de publication interne. Le mode INFORMATION est l’autorité du droit à répondre et interdit les besoins de rôle. Les anciens clients peuvent continuer à lire le marqueur mais doivent être actualisés pour afficher correctement l’absence d’action.
- Le formulaire public reste séparé. Pour l’information, la publication initiale interne ne déclenche pas l’opt-in, même dans un groupe éligible.
- Contrôler les bornes par date civile Europe/Paris avant pagination. Les événements historiques sans calendrier interne continuent d’utiliser startsAt.

## Dev Agent Record

### Agent Model Used

Codex

### Completion Notes List

- Tests API ciblés de la première passe réussis (événements, tirage, avertissements de rejeu, statistiques, agenda, accueil et rappels).
- Nouveau scénario API jour 2 : brouillon masqué de la timeline membre, refus de publication au membre, publication interne admin, refus d’écriture personnelle et proxy, exclusion de la collecte et inclusion uniquement dans la liste à venir pendant le dernier jour.
- Première passe Angular : 192 tests réussis sur six fichiers. Dernière passe étendue, 307 tests réussis sur 308 ; le test de stockage local de l’accueil a réussi en relançant sa suite seule (51/51), avec un fichier de stockage Node 26 dédié. Le test supplémentaire de partage informatif a réussi (7/7 dans la suite de messages).
- Recette locale H2, Chromium à 390 × 844 et 1280 × 900 : création d’une annonce sur deux jours par un admin seed, publication interne privée, carte visible au jour 2 dans Mon agenda, dans la saison et à l’accueil, sans tâche ni réponse. Navigation clavier depuis la carte, titre long lisible, aucun débordement horizontal constaté, détail sans onglets Dispos/Équipe. Partage informatif confirmé. Métadonnées publiques manquantes bloquées, opt-in explicite et retrait vérifiés dans la pile locale uniquement. Aucun envoi.
- La checklist Material 3 a été parcourue : réutilisation des contrôles existants, tokens et structure des cartes, noms accessibles et vérification clavier/mobile du parcours. Les contrôles nouveaux utilisent les composants Material standard. Aucun nouveau dialogue ou chrome global, aucune nouvelle palette. Vérification sur navigateur émulé, sans téléphone physique.
- Tests API complémentaires : EventPageIntegrationTest, EventDrawEligibilityTest, TroupeMembershipIntegrationTest, PublicAgendaIntegrationTest et scénario d’annonce enrichi avec refus de métadonnées publiques incomplètes, refus au membre et opt-in admin réussi.

### Review Findings — 2026-12-19

Trois relectures indépendantes (adversariale, cas limites et couverture) puis confrontation aux critères d’acceptation par l’agent principal.

- [x] BUG-200 : appel direct de notification historique `event` bloqué pour INFORMATION. Le partage par copie ou WhatsApp est conservé. Le brouillon informatif ne déclenche pas le message qui demande d’ouvrir les disponibilités.
- [x] BUG-201 : lorsque les annonces saturent la première page, rechercher les événements à réponse attendue séparément. La carte du prochain événement reste indépendante.
- [x] BUG-202 : le sélecteur d’événements tient compte de la fin civile, l’historique n’annonce plus un état de disponibilité et l’audit libelle la publication/remise en brouillon comme telle sans modifier les identifiants historiques.
- [x] Cohérence du formulaire : accès à la publication interne même lorsque la diffusion publique est possible, format incompatible refusé dès la création, actions de disponibilité bloquées dans le hub de groupe en plus de l’agenda.
- [x] Couverture renforcée : les trois natures via le formulaire, opt-in distinct, transmission du partage informatif, agenda personnel et accueil, refus HTTP du tirage et de la simulation pour stage/entraînement créés via l’API, absence de dispatch d’invitation/relance et volume de 51 annonces précédant un spectacle.

**Validation de la revue.** 113 tests Angular (formulaire, agenda, hub), puis 107 tests (détail, sélecteur, audit, partage). Suite API élargie : 89/90 réussis initialement, échec de la nouvelle assertion d’agenda attribué au roster non synchronisé de la fixture ; après synchronisation, le scénario enrichi et le nouveau scénario d’accumulation de 51 annonces ont réussi. Les tests de tirage et d’avertissement de rejeu ont réussi pendant la suite élargie. Recette vidéo de 21 secondes enregistrée sur Chromium mobile émulé et H2 local : création sur deux jours, publication privée, choix public distinct, consultation par un membre le dernier jour dans Mon agenda, le détail et la timeline de saison. Le fichier MP4 est livré dans le chat. La pile locale a été arrêtée après l’enregistrement.

**Statut de la revue :** revue terminée localement et passage à `review` avant la clôture explicite.

### Complément visuel — 2026-12-19

- Les natures ANNOUNCEMENT, STAGE et TRAINING affichent respectivement 📣 Annonce, 🎓 Stage et 🏃 Entraînement indépendamment du mode de participation. L’éditeur, les agendas, la fiche et l’export calendrier réutilisent cette identité.
- Trois illustrations JPEG standard de 1080 × 1080, dans la continuité graphique de la bibliothèque, sont ajoutées. La nature détermine l’affiche par défaut, y compris pour un événement interne privé. Les sélections explicites conservent leur priorité et aucune publication publique ne découle du choix d’une vignette.
- V109 étend les clés de vignette existantes. Pour le retour arrière après sélection explicite d’une des nouvelles illustrations, se reporter à la note ARCH.md sur la compatibilité des clés de sélection.
- 142 tests Angular ciblés réussis, ainsi que l’intégration API des trois images par défaut et de leur sélection. Recette Chromium mobile dans H2 : emoji dans Mon agenda, image sur la fiche privée, bibliothèque complète, changement d’affiche puis retour à celle par défaut vérifiés.
- La réponse simple demeure prévue en 23.12, les besoins de rôle et la sélection de stages en 23.13 à 23.15. Cette adaptation ne change aucune règle de participation.

### Clôture locale — 2026-12-19

- Validation explicite par Patrice de la recette et de la preuve vidéo de l’association automatique des trois illustrations, sans choix manuel.
- Vérification finale sur la version complète : 283 tests Angular sur 13 fichiers et 126 tests API sur huit classes, tous réussis. La migration V109 a été exécutée dans les bases H2 locales et de test.
- Statut `done` synchronisé via le contrôleur du tracker ; intégration locale autorisée dans `v2`. Aucun push ni déploiement.

### File List

Voir le diff du worktree : services/api (API, agenda, équité, rappels, tests et OpenAPI), apps/web (éditeur, cartes, détail, actions et tests), SPEC.md, DOMAIN.md, ARCH.md.

### Change Log

- 2026-12-19 : préparation et implémentation dans le worktree dédié.

### Validation create-story

- [x] AC métier numérotés et sourcés.
- [x] Section Material 3 remplie.
- [x] Tasks référencent les AC.
- [x] Contrats et prérequis référencés.

