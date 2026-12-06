---
title: 'Fix the 2.10.0 staging verification failures'
type: 'bugfix'
created: '2026-12-06'
status: 'done'
route: 'oneshot'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

Restore the Advent PostHog and PostgreSQL checks and stabilize the T1 mobile help target assertion after the first staging attempt. Verify locally while keeping remote refs and environments unchanged.

</frozen-after-approval>

## Implementation Notes

- BUG-169. Verify the approved selective replay privacy configuration using both Angular and the real SDK. Use the actual template class attributes in the synthetic page, and hide bonus gift identity, conditional points hint and download from recording.
- BUG-170. Apply the existing V98 migration to the two isolated Postgres schemas that exercise current member queries. Keep their privacy and locking assertions.
- BUG-171. Wait for the dialog entrance transform to settle while preserving the original 48 × 48 minimum.

## Review Triage Log

- Fixed. The smoke derives the actual classes of the choices, result, gift name, zero-points hint and download link. Synthetic text and URL markers verify each protected boundary.
- Fixed. The smoke enables the SDK's localhost-only test opt-in, proves that timing for a public request is recorded, and verifies that Advent network URLs, headers and bodies stay outside captured payloads.

## Verification

- Node 20 Angular privacy and Advent suites: 251 passed. Local real SDK smoke passed including the public request timing control.
- Production PWA build completed successfully.
- PostgreSQL 16 isolated container with the five workflow suites: 12 executed, no failures or skips.
- T1 Chromium: three light and three dark runs passed without retries, plus member setup.
- A new staging run is needed to verify the corrected candidate before cutting the RC.
