# Story 3.28 : Partager une vignette de spectacle

Status: done

## Story

En tant que membre de La Malice, je veux partager une vignette de spectacle depuis HatCast, afin de faire connaître la date autour de moi et de transmettre le lien de réservation lorsqu’il existe.

## Acceptance Criteria

1. Dans le menu « Actions du spectacle » (⋮) de l’en-tête, l’entrée « Partager » utilise l’icône Material `share`. Elle est accessible aux membres de la troupe et aux organisateurs habilités pour un spectacle public à venir, même si le membre ne dispose d’aucune action de gestion. Les brouillons, les spectacles archivés et les dates dont la communication a été retirée sont inéligibles, y compris au chargement direct de l’aperçu.
2. Le dialogue affiche l’image qui sera envoyée. Elle reprend la vignette et la présentation de l’en-tête, avec le titre, la troupe, la date, l’heure publique et le lieu. Le message associé reprend ces informations et ajoute « Réserver » suivi de l’URL quand la billetterie existe. L’URL est transmise dans le texte pour pouvoir être ouverte dans l’application de destination. Sans lien, la carte et le message restent partageables.
3. « Partager… » ouvre la feuille de partage du système. La personne y choisit l’application, dont WhatsApp si le téléphone la propose. HatCast transmet l’image et le message lorsque le navigateur accepte le partage de fichier. Si seul le texte est pris en charge, le message complet reste partageable.
4. L’aperçu propose aussi « Copier le message » et « Télécharger l’image » pour les navigateurs sans partage natif et les applications qui ne reprennent qu’une partie du contenu. Cela permet notamment de coller le lien de billetterie si l’application a reçu l’image seule. Fermer la feuille de partage ramène à l’aperçu. Une erreur laisse les autres options utilisables.
5. Le contenu partagé est autonome pour un destinataire sans compte HatCast. Les données d’organisation interne (composition, disponibilités, notes, liens privés) sont exclues de l’image et du message. Une modification de l’horaire, du lieu ou de la billetterie validés est répercutée au prochain partage. Une vignette déjà envoyée reste une copie de l’annonce au moment du partage.

## Acceptance Criteria — Material 3 (UI)

- **M3-1. Aperçu et actions** — Réutiliser `mat-menu`, `MatDialog`, les boutons Material et les tokens `--mat-sys-*`. Donner des libellés accessibles aux actions et un équivalent textuel aux informations présentes dans la vignette.
- **M3-2. Mobile et revue** — Limiter la hauteur de l’aperçu, replier le texte sous « Voir le message » quand l’image est disponible et garder « Partager… » dans le pied du dialogue, hors de la zone défilante. Vérifier l’aperçu à 480 px et moins, les cibles de 48 × 48 dp, la navigation clavier et le focus à la fermeture. Documenter les écarts éventuels à la [checklist Material 3](../../docs/v2/technical/FRONTEND_UI.md).

## Tasks / Subtasks

- [x] Reuse the authenticated show read and public thumbnail eligibility to prepare the card from confirmed public fields.
- [x] Add the Material menu action, compact preview, native share, copy and download.
- [x] Verify the mobile layout on the local Tailscale stack and record the remaining cross-device and ticketing coverage.

## Dev Agent Record

- Angular compilation and both targeted suites passed (46 tests). The dialog tests cover a public message with and without a booking URL and withholding content after public access is withdrawn.
- Chromium confirmed member access, a visible share button at 390 × 500 CSS pixels, and the JPEG and text payload passed to a stub of the native share API. Patrice approved the phone recipe after the layout revision.
- The booking URL is covered with a simulated API response. Verify the complete booking flow when story 3.27 supplies the URL. The native WhatsApp receipt on both iPhone and Android was not independently verified.
