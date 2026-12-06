---
title: 'A0 staging evidence corrections'
type: 'bugfix'
created: '2026-12-06'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** The observation run revealed an OCI index/manifest comparison error and two intermittent browser-test failures.

**Approach:** Bind the published index to the served runtime manifest with digest-verified registry evidence. Remove the competing service worker registration in the Advent smoke and the nested network wait in the agenda route interception. Keep release gates and evidence disposition unchanged.

</frozen-after-approval>

## Implementation Notes

- BUG-166. The deployment job obtains and verifies exact manifest bytes before exporting the runtime digest. The preflight independently hashes those bytes. The existing E1 reader continues to use Cloud Run read access.
- BUG-164. Both Advent smokes install and assert the production worker URL. The two registrations at the same scope are removed. A new CI run is needed to verify the intermittent failure.
- BUG-165. Prepare the first inbox response using the real isolated API in advance. Leave the live agenda read to preserve coverage of the updated state after saving and drain its handlers before leaving Home.

## Verification

- All 12 A0 tests passed, including index tampering. The new resolver also matched the actual published staging index to the recorded Cloud Run digest.
- The production PWA built successfully. Both the service-worker smoke and all three full-stack Advent scenarios passed. The full-stack run used temporary port substitutions to avoid collision with port 18080 on this machine.
- The light mobile agenda scenario passed three repetitions with retries disabled. The prerequisite member sign-in also passed.
- The corrected workflows still require an authorized staging run for live validation.

## Review Triage Log

- Fixed. Registry reads enforce the evidence size cap while streaming.
- Scoped. The live agenda read preserves the post-save state. The inbox route no longer performs nested reads. It is installed after the old document has been disposed and both routes are drained before navigating.
- Fixed. The preflight tests exercise a real index shape and reject altered bytes.
- Fixed. The evidence contract identifies both digests and the registry bytes retained for replay.
- Fixed. Both Advent smokes verify that the registered production worker controls the page.
