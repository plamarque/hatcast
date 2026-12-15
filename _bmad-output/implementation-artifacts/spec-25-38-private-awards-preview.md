---
title: Private preview of the Advent awards ceremony
type: feature
created: '2026-12-13'
status: done
baseline_commit: 451a870f2804ff2a2f7dd4bf9a37192b9da25e13
route: dispatch
review_loop_iteration: 0
context:
  - docs/v2/technical/FRONTEND_UI.md
  - _bmad-output/implementation-artifacts/25-38-reveler-le-palmares-final-de-l-avent.md
---

<frozen-after-approval reason="human-owned intent">

## Intent

Let the authorized production Advent preview audience open “Voir le palmarès provisoire” from the preview calendar and play the reviewed December 13 simulation on a phone. Preserve its five award scenes, animated recipients, moving village, compact controls, reduced-motion experience, and provisional podium. Return to the same calendar on close.

## Boundaries & Constraints

The visible timestamp is December 13 at 19:37 Paris time. The snapshot includes the twelve closed days and the private animated artwork approved for this simulation. Serve the reviewed artifact from private storage after checking the current request. Ship application code and fictional test content in Git. Production preview access uses the existing verified preview audience and active membership checks. Opening, replaying and closing the ceremony are read-only operations.

The public December 26 ceremony and the Christmas quiz confirmation are separate delivery steps of story 25.38. The provisional snapshot is only for the existing private preview, including after December 26.

## I/O & Edge-Case Matrix

| Scenario | Input / state | Expected behavior |
|---|---|---|
| Authorized preview | Member opens the preview calendar after completing any priority reveal | Action opens the dated ceremony. Close returns focus to the action. |
| Ordinary member or disallowed mode | Direct request with missing or forged preview context, simulated clock or active test mode | Existing server access rules apply before any storage read. The ordinary calendar offers no preview action. |
| Missing artifact or network interruption | Read fails or exceeds the size bound | Show a recoverable French error and allow return or retry. |
| Stale response | Account, session, calendar or component changes while loading | Discard the response, tear down the viewer, release resources. |
| Small viewport or reduced motion | Phone opens, advances and closes the preview | All controls stay reachable. Respect motion preference and display the podium and award text legibly. |

</frozen-after-approval>

## Code Map

- `apps/web/src/app/pages/advent-test/advent-test.ts` selects productionPreview from the URL and server session. Reuse sessionHeaders, credentialed reads, cancellation and session invalidation.
- `apps/web/src/app/pages/advent-test/advent-test.html` owns the calendar and priority surfaces. Use the calendar branch and a Material trigger and close control.
- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventMemberController.kt` owns authorize, preview validation and bounded reads from the private bucket.
- `services/api/src/main/kotlin/com/hatcast/api/advent/AdventNoStoreFilter.kt` applies private, no-store to Advent responses. SecurityConfig requires authentication for the API namespace.

## Tasks & Acceptance

- [x] Add an authenticated, read-only endpoint serving a fixed private object. Require affirmative preview authorization. Return binary content with nosniff, no-store and controlled error handling. Accept no caller-supplied object paths.
- [x] Add the calendar trigger and a dismissible viewer in the existing Advent visual scope. Use a sandboxed frame with scripts enabled and opaque origin. Restrict resource loading to embedded artwork and inline ceremony code using CSP. Keep the HTML out of the parent DOM, public bundles, cache storage, analytics and logs.
- [x] Update `SPEC.md` and `ARCH.md` with access, scope and storage semantics. Prepare the versioned artifact in the private storage path using create-only semantics and verify integrity before release.
- [x] Extend the existing controller security tests and Angular Advent tests with fictional fixtures for access, priority, retry, stale responses, closing and focus.
- Given an authorized previewer, when they open the calendar action, then the correct provisional ceremony plays and identifies its snapshot date.
- Given an ordinary account, when it requests the artifact, then the API denies access without returning any content.
- Given a closed viewer, when the account changes or the calendar reopens, then archived content from a prior session cannot reappear.
- Given a production release, when the private object and access checks are verified, then record the deployed revision and the result of the authorized device check.

## Implementation Notes

The create-only private object has generation `1797201261732043`, size 1,510,916 bytes, and the same MD5 as the approved local file (`6K4nXCxeqVS56fL3ALmkmA==`). Bucket public access prevention is enforced with uniform bucket-level access. The object response metadata is private/no-store and application/octet-stream. No real simulation data is present in the repository.

## Spec Change Log

## Review Triage Log

| Review observation | Disposition and evidence |
| --- | --- |
| Snapshot identity | Verified upload size, checksum and generation against the approved file. |
| Oversized browser response | The private server rejects a generation above the bound before reading its body, serves only its validated bytes, and the client checks the received blob. A streaming client limit would duplicate the trusted origin boundary. |
| A blank reader can pass unit tests | Added a local browser regression using a fictional interactive document. It checks inline scripts, an opaque origin, CSP rejection of a test image and focus restoration. |
| Leaving preview with a loaded URL | Covered by the component regression for leaving preview. |
| Manual pause on the design prototype | The approved frozen simulation and public fictional prototype have separate lifecycles. The current delivery embeds the approved private file. |
| Live announcement of awards | A follow-up for the final ceremony. Current delivery preserves the approved snapshot. |
| Stable focus during first-place suspense | A follow-up for the final ceremony. The integration itself restores calendar focus on close. |
| Final summary of all awards | Belongs to the public final delivery specified in the story, after the frozen simulation. |
| Location of functional description | Moved the paragraph under calendar entry. |
| Scoring precision in epic context | Restored the numerical daily scoring and streak rules. |
| Superseded preview initialization | Added an epoch and identity check after loading editor permissions. |
| Priority result released while the calendar remains open | Check priority on opening the viewer, in addition to the calendar check. |
| Canvas context unavailable | The fictional prototype now skips the animated journey when no 2D context is available. The approved frozen object was preserved. |
| Synthetic browser CSP coverage | Covered by the new browser scenario described above. |
| GCS generation check | Added a storage regression for a stable object, a changed generation and an oversized object. |


## Verification

Run the relevant Gradle security tests, Angular component tests and web build. Verify the actual viewer with a synthetic standalone ceremony on a narrow phone viewport and in reduced motion. Check the ordinary member route separately. Follow the HatCast staging and production release workflow for deployment.

Local verification passed on December 13 with 261 Angular tests, 19 targeted API tests and the production web build under Node 22. The fictional browser test verified the iframe CSP, script execution and focus restoration. Visible Chrome exercised the approved simulation on 320px and 390px viewports with a local fixture transport, including retry and the reduced-motion podium. Physical phone and deployed preview checks remain pending until release. Material consultation dialog, shared dismiss control, calendar trigger and focus return were verified. No changes were made to global HatCast styling.

The revised snapshot is stored as version v2 with generation `1797287787812187`, size 1,511,442 bytes and MD5 `JXOQJauglMkP6qVejxO6dA==`, matching the approved local file.
