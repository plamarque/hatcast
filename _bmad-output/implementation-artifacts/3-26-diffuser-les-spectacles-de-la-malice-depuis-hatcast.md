# Story 3.26 : Diffuser les spectacles de La Malice depuis HatCast

Status: backlog

## Story

En tant qu’organisateur de La Malice, je veux pouvoir diffuser un spectacle sur le site de la troupe lors de sa publication dans HatCast, afin de tenir l’agenda public à jour sans double saisie.

## Acceptance Criteria

1. Un administrateur de troupe ou de plateforme, un organisateur de la saison ou un organisateur du spectacle peut choisir explicitement de diffuser un spectacle de La Malice depuis « Publier ». Une date déjà publiée en interne peut aussi être confirmée pour diffusion. Le choix est désactivé par défaut, y compris pour l’historique.
2. Pour diffuser, confirmer le titre et le lieu et valider une description publique et un horaire public. L’horaire interne est repris uniquement après confirmation. Une fiche incomplète peut être publiée pour les membres et reste exclue du flux public avec un retour dans HatCast. La composition et la billetterie sont indépendantes.
3. Une lecture réussie renvoie la liste complète des spectacles à venir de La Malice, publiés, non archivés et explicitement destinés au public. La troupe est fixée côté serveur. Les brouillons, sondages et autres événements internes sont exclus. Le flux JSON est limité à `id` (UUID stable), `title`, `description`, `location`, `startsAt` (ISO 8601 avec décalage) et `timeZone` (Europe/Paris). Trier par horaire public puis UUID.
4. Une correction ou un report conserve l’UUID. Le retrait de la diffusion, y compris lors d’une annulation, peut laisser la collecte interne ouverte. Un retrait, une remise en brouillon ou un archivage retire la date du flux. Une nouvelle diffusion exige une confirmation explicite. Une date sort du flux quand son début public est passé.
5. Le site remplace sa liste à la prochaine lecture réussie, même sur `200` avec `{"events":[]}`. Sur erreur HTTP, délai dépassé ou réponse invalide, il garde les dernières dates valides encore à venir. Sans lecture préalable réussie, il indique que l’agenda est temporairement indisponible.
6. La recette utilise des fixtures, deux troupes fictives et une horloge fixe pour vérifier l’isolation, l’historique et les statuts, les mises à jour et retraits, les fuseaux d’hiver et d’été, ainsi que la séquence liste valide → panne → liste vide.

## Acceptance Criteria — Material 3 (UI)

- Réutiliser les contrôles Angular Material de publication et de confirmation, avec libellés accessibles en français et indication claire de l’effet sur le site.
- Utiliser les tokens Material pour les styles et des cibles tactiles de 48 dp sur mobile. Vérifier la [checklist Material 3](../../docs/v2/technical/FRONTEND_UI.md) et documenter les écarts éventuels.

## Tasks / Subtasks

- [ ] HatCast — intégrer le choix de diffusion et les champs publics au parcours de publication, puis fournir la lecture JSON et ses tests.
- [ ] Site La Malice — intégrer le flux et vérifier l’affichage, le retrait et le comportement en cas d’erreur sur des réponses fictives.

## Dev Notes

- S’appuyer sur la publication interne de la story 3.21. Les pages visiteurs HatCast de la story 4.2 ont leur propre périmètre.
- À convenir avant implémentation avec La Malice : chemin de l’API, mode d’accès, délai de rafraîchissement et transition depuis Linktree.
- Nicolas a donné son accord de principe au déclenchement via « Publier ». La validation éditoriale d’Émilie reste requise avant la mise en service.
