# Story 3.28 : Partager une vignette de spectacle

Status: backlog

## Story

En tant que membre de La Malice, je veux partager une vignette de spectacle depuis HatCast, afin de faire connaître la date autour de moi et de transmettre le lien de réservation lorsqu’il existe.

## Acceptance Criteria

1. Depuis la fiche d’un spectacle à venir autorisé à la communication externe, un membre de la troupe ou un organisateur habilité peut ouvrir « Partager le spectacle ». Un organisateur doit avoir validé la communication et ses informations publiques. La publication interne seule ne suffit pas. Les brouillons, les spectacles archivés et les dates dont la communication a été retirée sont inéligibles, y compris au chargement direct de l’aperçu.
2. Le dialogue affiche un aperçu de la vignette avec le titre, la troupe, la date, l’heure publique et le lieu. Le message associé reprend ces informations et ajoute « Réserver » suivi de l’URL cliquable lorsque la billetterie existe. Sans lien, la vignette et le message restent partageables. L’aperçu, l’image et le message utilisent uniquement les informations validées pour communication externe.
3. « Partager… » ouvre la feuille de partage du téléphone ou du navigateur compatible. Elle transmet la vignette sous forme d’image et le message lorsque le contexte permet de partager les deux. Si seul le texte est pris en charge, le message complet reste partageable. La vignette est aussi téléchargeable séparément pour les applications qui imposent de joindre l’image manuellement. Quand la feuille native est indisponible, « Copier le message » et « WhatsApp » restent proposés.
4. « WhatsApp » ouvre une conversation à choisir avec le message prérempli. Le membre choisit les destinataires et confirme l’envoi dans l’application de destination. Le raccourci direct prépare le texte ; l’image passe par la feuille native ou par ajout manuel. Fermer la feuille de partage ramène à l’aperçu. Une erreur laisse les autres options utilisables.
5. Le contenu partagé est autonome pour un destinataire sans compte HatCast. Les données d’organisation interne (composition, disponibilités, notes, liens privés) sont exclues de l’image et du message. Une modification de l’horaire, du lieu ou de la billetterie validés est répercutée au prochain partage. Une vignette déjà envoyée reste une copie de l’annonce au moment du partage.

## Acceptance Criteria — Material 3 (UI)

- **M3-1. Aperçu et actions** — Réutiliser `MatDialog`, les boutons Material et les tokens `--mat-sys-*`. Donner des libellés accessibles aux actions et un équivalent textuel aux informations présentes dans la vignette.
- **M3-2. Mobile et revue** — Vérifier l’aperçu à 480 px et moins, les cibles de 48 × 48 dp, la navigation clavier et le focus à la fermeture. Documenter les écarts éventuels à la [checklist Material 3](../../docs/v2/technical/FRONTEND_UI.md).

## Tasks / Subtasks

- [ ] **Éligibilité et données (AC 1, 2, 5)** — Définir côté serveur les droits de partage et la projection des informations validées. Réutiliser le circuit de validation publique de 3.26 s’il existe au moment de l’implémentation, ou prévoir une validation ciblée pour le partage. Tester les droits, les statuts, le retrait et l’isolement entre troupes.
- [ ] **Vignette et canaux (AC 2 à 5, M3-1 et M3-2)** — Implémenter l’aperçu et le téléchargement, réutiliser la construction du lien WhatsApp et intégrer la feuille native avec détection des capacités. Tester avec et sans billetterie, partage de fichier indisponible, copie, annulation et erreur.
- [ ] **Recette (AC 1 à 5)** — Vérifier sur iPhone et Android la réception de la vignette et du texte selon les possibilités de la cible, notamment WhatsApp. Vérifier aussi le parcours ordinateur et le lien de réservation depuis un message reçu hors HatCast. Exécuter les suites web et API concernées.

## Dev Notes

- La [story 3.27](3-27-renseigner-le-lien-de-billetterie.md) fournit le lien facultatif. L’intégration du flux au site de La Malice et la transition depuis Linktree sont suivies séparément.
- Réutiliser le [constructeur d’URL WhatsApp](../../apps/web/src/app/core/messaging/share-announce-messages.ts) et les composants pertinents. Le [dialogue existant](../../apps/web/src/app/shared/share-announce/share-announce-dialog.ts) est conçu pour les annonces organisateur. Le partage par les membres a son propre contenu et son contrôle d’accès.

## Dev Agent Record

À renseigner lors de l’implémentation.
