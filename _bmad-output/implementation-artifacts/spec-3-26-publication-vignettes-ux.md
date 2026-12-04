---
title: 'Refine show publication and thumbnail selection'
type: 'feature'
created: '2026-12-04'
status: 'done'
baseline_commit: '25dce517e9b6de9252935e46ff6c2fa500297330'
route: 'dispatch'
review_loop_iteration: 0
context: ['{project-root}/docs/v2/technical/FRONTEND_UI.md']
---

<frozen-after-approval reason="human-owned intent">

## Intent

Organizers manage show visibility and artwork directly from the show card. Use the approved compact card, one draft publication action and a reusable troupe thumbnail library.

## Boundaries & Constraints

Keep the title in the app bar. Arrange the card in three columns with no dividers. Date and calendar on the left set the target height. A modest landscape image and optional location sit in the center. Status, format, and Voir plus sit on the right, with a contextual menu above them. In drafts, keep the purple surface, Brouillon badge and prominent right-aligned Publier button. Place a pencil directly on the thumbnail. Restrict changes to permitted organizers and administrators, with server checks; show members the image and visibility as read-only.

For eligible drafts use one confirmation titled « Publier le spectacle ? » and exact body « Les membres pourront saisir leurs disponibilités. La date sera publique et pourra être relayée sur vos canaux officiels. » Use Annuler and Publier. Confirm required public fields before the final confirmation. Publish availability and listing together. Keep the existing internal publication path for troupes ineligible for public listing. Do not send anything to external channels.

Use only one Public / Privé visibility selector, reached from the badge. Privé removes the event from the anonymous feed and its public thumbnail route while retaining internal availability. Public validates the required public fields and restores public listing. Keep eligibility and withdrawal permission rules. The contextual menu hosts authorized show actions; it has no duplicate diffusion actions.

The picker prioritizes the event-format default and relevant troupe artwork, and lists reusable troupe images. Keep a default for every supported format with a generic fallback. Seed the reusable Cabaret à l’Apérock entry in the appropriate troupe, with cabaret imagery and the official logo once supplied. Use approved artwork or a clearly identified temporary preview pending that asset. For a new upload, collect a short visible name and preview before applying. Applying stores it in the troupe library and selects it for this show. A separate pencil on each editable name renames the library entry without altering its image or show associations.

## I/O & Edge-Case Matrix

| Scenario | Expected behavior |
|---|---|
| Draft cancel or rejected publication | Keep draft and public feed unchanged. Surface any missing public field. |
| Eligible draft confirmed | Open availability and expose the listing together. |
| Public changed to Privé | Retain internal agenda and availability; remove public results. |
| Privé changed to Public | Restore listing only after successful validation. Preserve the prior state on failure. |
| Upload cancelled or rejected | Leave selected image and library unchanged. |
| Two shows use one image, then it is renamed | Both still use that image. The library displays the new name. |
| A caller requests another troupe's image | Reject without returning its data or changing the show. |

</frozen-after-approval>

## Code Map

- `apps/web/src/app/pages/event-detail/event-infos-tab.{html,scss,ts}` owns the card and the existing publication, withdrawal and thumbnail entry points. Reuse Material components and the existing calendar and maps actions.
- `apps/web/src/app/pages/event-detail/public-listing-dialog.ts` and `apps/web/src/app/pages/season-home/event-form-dialog.ts` share planning/publication fields. Keep their eligible publication behavior aligned.
- `apps/web/src/app/shared/public-thumbnail/` contains the current picker and preview. Preserve the category configuration path in troupe settings.
- `services/api/src/main/kotlin/com/hatcast/api/event/PublicAgendaThumbnail{Controller,Service}.kt` owns image handling and rendition. Reuse the current JPEG pipeline and public eligibility checks.
- `services/api/src/main/kotlin/com/hatcast/api/event/EventService.kt` owns the existing availability and listing writes. Reuse its permission and validation paths.

## Tasks & Acceptance

- [ ] `apps/web/src/app/pages/event-detail/` and `apps/web/src/app/pages/season-home/event-form-dialog.ts` — implement compact card, exact confirmation and visibility selector. Given a member, when they open the card, then its thumbnail and visibility are readable and management actions are unavailable.
- [ ] `apps/web/src/app/shared/public-thumbnail/`, `apps/web/src/app/core/events/event-api.service.ts` and `services/api/src/main/kotlin/com/hatcast/api/event/` — add named library selection, upload and rename. Add an additive migration under `services/api/src/main/resources/db/migration/`, preserving existing artwork and precedence.
- [ ] `services/api/openapi/events.yaml`, `SPEC.md` and `ARCH.md` — update the publication and image contracts with the code change.
- [ ] `services/api/src/test/kotlin/com/hatcast/api/event/` and the Angular specs alongside the modified components — verify the matrix, read-only rendering and permission parity.

## Implementation Notes

- Patrice approved the UI and requested local closure. The compact visibility label was measured at 20 px with a 48 px touch target, and the 390 px recording exercised both changes of visibility. The final targeted Angular suite passed all 85 tests.

- Focused verification passed: 19 API tests, 85 Angular tests, and an isolated 390 px Playwright run covering cancel and publish, upload and rename, withdrawal and relisting, and member read-only access. The Apérock entry carries temporary artwork pending the official logo.

- Final UI recipe approved on 2026-12-04. The card now groups status and visibility at the top, then the square poster, show title, date and time, and venue. The existing show form handles public listing details. The picker offers one poster per show format, the dedicated Apérock artwork and troupe uploads. Large JPEG and PNG sources are resized before upload. The browser requests the 256 px variant, while distribution can use the bounded 1080 px rendition. Final verification passed the focused API suite and 84 Angular tests. The seven-option recipe was verified after removing the temporary import fixture.

## Spec Change Log

## Review Triage Log

- Fixed the edit-form publication bypass for eligible drafts and survey-to-show conversions. The show card is the publication entry point for these cases.
- Fixed omitted selection IDs, invalid control characters in names, thumbnail access status documentation, missing loading retry and eager library previews. The API test now compares the two selected show thumbnails to the actual uploaded rendition.
- Public detail corrections currently require switching to private and back to public. A separate public-details action was removed at the owner's request. Existing internal publication API callers retain compatibility.
- The initial Apérock entry is created when La Malice is present at migration time. The official artwork and a persistent replacement on that entry remain outstanding. Guest-specific access and publication from the alternate form have not been independently retested in the browser.

## Verification

Run the focused Gradle and Angular suites. Inspect the offline stack at 390 px and with a long location. Check both themes, keyboard focus, touch targets, and all five approved mockup views. Present the running demo for Patrice's UI recipe.
