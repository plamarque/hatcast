---
title: 'A0 Cloud Run evidence around E1'
type: 'feature'
created: '2026-12-06'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** E1 results do not identify the published image and active staging occupancy that they exercised.

**Approach:** Record the candidate SHA and push digest, then capture filtered Cloud Run readings after the staging deployment and on both sides of E1. Publish attempt-scoped observations under the existing A0 contract without changing gate outcomes or deployment commands. Verify locally with synthetic inputs.

</frozen-after-approval>

## Implementation Notes

- The deployment workflow captures Docker's manifest digest for the SHA tag and leaves the existing deployment image reference unchanged.
- The collector reads service state through Cloud Run v2 and the resolved image digest through the Cloud Run v1 revision status. It reads service state again to detect a change during the lookup.
- E1 uses an optional dedicated federated reader. It records incomplete evidence independently of the gate outcome.

- Local verification passed with the Node regression tests and mocked CLI artifact collection, including E1-only reruns, missing credentials and failed SHA pushes. Both workflow files parse as YAML. Live IAM, staging responses and Actions artifact delivery require an authorized run.

## Review Triage Log

- Medium, fixed. E1 now records the original deployment attempt, artifact and observation ID when the deploy job is reused.
- Medium, fixed. A SHA push must report success as well as a matching digest line.
- Medium, fixed. Collector-only edits leave the existing deployment path filters intact.
- Medium, fixed. Missing credentials, denied access and timeouts now have filtered diagnostic codes. The record preserves candidate identifiers when the first API read fails.
- Medium, fixed. Checked-in regression tests cover publication and continuity. A local mocked CLI run also verified that a different E1 attempt cannot reuse a before observation.
