# Story 3.26 : Diffuser les spectacles de La Malice depuis HatCast

Status: in-progress

## Story

En tant qu’organisateur de La Malice, je veux pouvoir diffuser un spectacle sur le site de la troupe lors de sa publication dans HatCast, afin de tenir l’agenda public à jour sans double saisie.

## Acceptance Criteria

1. Un administrateur de troupe ou de plateforme, un organisateur de la saison ou un organisateur du spectacle peut choisir explicitement de diffuser un spectacle d’une troupe listée et hors démo depuis « Publier ». Une date déjà publiée en interne peut aussi être confirmée pour diffusion. Le choix est désactivé par défaut, y compris pour l’historique.
2. Pour diffuser, confirmer le titre et le lieu et valider une description publique et un horaire public. L’horaire interne est repris uniquement après confirmation. Une fiche incomplète peut être publiée pour les membres et reste exclue du flux public avec un retour dans HatCast. La composition et la billetterie sont indépendantes.
3. Une lecture réussie renvoie une liste bornée des spectacles à venir de la troupe demandée, publiés, non archivés et explicitement destinés au public. Le slug désigne une troupe listée dans l’annuaire public et hors démo. Sinon, le flux renvoie `404`. Un curseur est propre à sa troupe. Les brouillons, sondages et autres événements internes sont exclus. Le flux JSON est limité à `id` (UUID stable), `title`, `description`, `location`, `startsAt` et `endsAt` (ISO 8601 avec décalage), `timeZone` (Europe/Paris) et `thumbnailUrl`. Trier par horaire public puis UUID.
4. Une correction ou un report conserve l’UUID. Le retrait de la diffusion, y compris lors d’une annulation, peut laisser la collecte interne ouverte. Un retrait, une remise en brouillon ou un archivage retire la date du flux. Une nouvelle diffusion exige une confirmation explicite. Une date sort du flux quand son début public est passé.
5. Une lecture réussie sans résultat renvoie `200` et une liste vide. Une erreur de lecture renvoie un statut HTTP d’erreur.
6. La recette utilise des fixtures, deux troupes fictives et une horloge fixe pour vérifier l’isolation, l’historique et les statuts, les mises à jour et retraits, les fuseaux d’hiver et d’été ainsi que les lectures bornées, vides et en échec.

### Fin publique et vignette

- Une fin publique peut être renseignée dans HatCast. Si elle est absente, l’API calcule `endsAt` en ajoutant quatre heures réelles à `startsAt`, comme l’export calendrier HatCast (story 6.19). Une fin renseignée doit être strictement postérieure au début. La réponse contient toujours les deux horaires ISO 8601 en Europe/Paris, chacun avec son propre décalage. Vérifier le passage de minuit et les changements d’heure.
- L’API expose `thumbnailUrl` avec une URL publique HTTPS. La vignette dédiée au spectacle est prioritaire, suivie de la vignette de sa catégorie dans la troupe, puis de celle de son format et d’une vignette générique. Associer une vignette réutilisable à la catégorie Apérock couvre les éditions récurrentes. Un spectacle peut utiliser une autre image via sa fiche. Les vignettes dédiées suivent les règles de visibilité du spectacle.
- La fiche de publication indique la vignette utilisée et permet de retirer une image dédiée pour revenir au choix automatique.

## Acceptance Criteria — Material 3 (UI)

- Réutiliser les contrôles Angular Material de publication et de confirmation, avec libellés accessibles en français et indication claire de l’effet sur le site.
- Utiliser les tokens Material pour les styles et des cibles tactiles de 48 dp sur mobile. Vérifier la [checklist Material 3](../../docs/v2/technical/FRONTEND_UI.md) et documenter les écarts éventuels.

## Tasks / Subtasks

- [ ] HatCast — intégrer le choix de diffusion et les champs publics au parcours de publication, puis fournir la lecture JSON et ses tests.

## Dev Notes

- S’appuyer sur la publication interne de la story 3.21. Les pages visiteurs HatCast de la story 4.2 ont leur propre périmètre.
- Lecture anonyme via `GET /v1/public/troupes/{slug}/agenda`. Le site gère son intégration et son rafraîchissement, avec une cible de 15 minutes. Le flux couvre 90 jours et 25 événements par page par défaut, avec un maximum de 180 jours et 100 événements par page. Le client transmet uniquement le curseur pour lire la page suivante.
- Nicolas a donné son accord de principe au déclenchement via « Publier ». La validation éditoriale d’Émilie reste requise avant la mise en service.
