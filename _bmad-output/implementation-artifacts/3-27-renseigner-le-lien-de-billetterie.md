# Story 3.27 : Renseigner le lien de billetterie

Status: backlog

## Story

En tant qu’organisateur de spectacle, je veux pouvoir renseigner ou modifier un lien de billetterie, y compris après publication, afin de préparer le futur bouton « Réserver » de l’agenda public de La Malice quand les réservations ouvrent.

## Acceptance Criteria

1. Le champ « Lien de billetterie » est facultatif à la création. Un spectacle sans lien peut être enregistré en brouillon et publié dans HatCast. Les spectacles existants s’ouvrent et se modifient avec un champ vide, sans reprise de données.
2. Depuis « Modifier », un organisateur de la saison ou du spectacle peut ajouter, remplacer ou retirer le lien sur un spectacle actif, en brouillon comme publié. La valeur enregistrée est restaurée à la réouverture. L’action conserve le statut de publication, les disponibilités et la composition.
3. Le serveur contrôle les droits sur le spectacle ciblé. Les administrateurs déjà habilités conservent leurs droits. L’autorisation accordée aux organisateurs porte sur la billetterie seule. Un membre ordinaire ou un organisateur hors périmètre ne peut pas modifier le lien, même par appel direct à l’API. Une requête combinant un changement autorisé du lien et une modification interdite est rejetée intégralement.
4. Le lien accepte une URL absolue HTTP ou HTTPS avec un hôte, après retrait des espaces de bord. Une valeur invalide est refusée par le serveur et produit une erreur explicite dans le formulaire. L’API distingue le champ omis lors d’une modification (conserver la valeur) de l’effacement explicite (stocker une valeur absente). Le formulaire envoie un effacement explicite si le champ est vidé.
5. Le lien enregistré reste une donnée du spectacle. Son ajout ne déclenche ni diffusion publique ni notification de changement de spectacle. Le futur agenda pourra proposer « Réserver » uniquement pour une date publiable qui possède un lien.

**Couverture produit** — Demande de billetterie pour les spectacles et parcours de publication interne de la story 3.21.

## Acceptance Criteria — Material 3 (UI)

- **M3-1. Composants et accessibilité** — Réutiliser le dialogue de création et de modification avec `mat-form-field`, `matInput`, un libellé visible, une indication du caractère facultatif et un `mat-error` associé au champ. Vérifier la navigation au clavier et la conservation de la saisie après erreur.
- **M3-2. Thème** — Réutiliser la présentation du formulaire et les tokens `--mat-sys-*` pour les styles éventuels.
- **M3-3. Mobile et revue** — Vérifier à 480 px et moins la lisibilité du champ et de l’erreur, ainsi que les cibles de 48 × 48 dp. Documenter les écarts éventuels à la [checklist Material 3](../../docs/v2/technical/FRONTEND_UI.md).

## Tasks / Subtasks

- [ ] **API et persistance (AC 1 à 5)** — Ajouter un champ nullable avec migrations compatibles avec H2 et PostgreSQL. Étendre les DTO, la désérialisation PATCH, la validation et les droits d’édition du lien. Tester la compatibilité des anciens clients et spectacles, les opérations d’écriture, le refus atomique des requêtes mixtes et l’absence de notification. Exécuter `./gradlew test` depuis `services/api/`.
- [ ] **Angular (AC 1 à 4, M3-1 à M3-3)** — Étendre le contrat client et le dialogue partagé. Aligner la visibilité et l’édition du champ sur les droits API, y compris pour un organisateur du spectacle. Tester création sans lien, ajout après publication, remplacement, effacement et URL invalide avec les tests web (`npm run test` depuis `apps/web/`).
- [ ] **Recette et documentation (AC 1 à 5)** — Vérifier depuis le parcours normal qu’un spectacle déjà publié sans lien reste utilisable, puis ajouter, remplacer et retirer son lien en tant qu’organisateur habilité. Mettre à jour la documentation normative concernée avec l’implémentation.

## Dev Notes

- Points d’entrée existants — [dialogue partagé](../../apps/web/src/app/pages/season-home/event-form-dialog.ts), [fiche spectacle](../../apps/web/src/app/pages/event-detail/event-detail.ts), [contrat client](../../apps/web/src/app/core/events/event-api.service.ts), [entité](../../services/api/src/main/kotlin/com/hatcast/api/event/EventEntity.kt), [service](../../services/api/src/main/kotlin/com/hatcast/api/event/EventService.kt) et [désérialisation PATCH](../../services/api/src/main/kotlin/com/hatcast/api/event/dto/UpdateEventRequestDeserializer.kt).
- Dans le service actuel, l’exception au droit administrateur sur PATCH concerne le format et les besoins de composition. Vérifier les droits de saison et de spectacle indépendamment du droit à modifier les autres métadonnées.
- La [story 3.26](3-26-diffuser-les-spectacles-de-la-malice-depuis-hatcast.md) définit un flux public dont la liste actuelle de champs exclut la billetterie. L’exposition du lien dans un flux et l’affichage du bouton « Réserver » relèvent du chantier agenda public. Le partage depuis HatCast, la transition Linktree et l’intégration au site de La Malice ont leur propre périmètre.

## Dev Agent Record

À renseigner lors de l’implémentation.
