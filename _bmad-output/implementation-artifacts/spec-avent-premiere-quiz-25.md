---
title: 'Test the Christmas matching quiz in Advent Première'
type: 'feature'
created: '2026-12-14'
status: 'done'
route: 'oneshot'
---

<frozen-after-approval reason="human-owned intent">

## Intent

Authorized Advent Première accounts can open the complete December 25 matching quiz early, view its portraits, and check a submitted grid immediately. Preview submissions are transient and replayable, with no change to ordinary answers, scores or release dates. Incomplete content retains the Christmas summary. Synchronization follows the private catalogue controls independently.

</frozen-after-approval>

## Implementation Notes

Reuse the existing authenticated preview gate and the same catalogue rows, validation and scoring as the live quiz.

- Review: label trial points and offer a direct replay. Exercise the preview header on all three endpoints with a signed-in non-operator. Keep the existing Advent Première priority-result routing.
- Publication is blocked while the private December 25 batch contains fewer than eight validated titles.
- Verification: the two Advent Angular suites and the Advent member game and security API suites passed.
