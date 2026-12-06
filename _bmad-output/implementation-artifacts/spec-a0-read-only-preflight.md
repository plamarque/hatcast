---
title: 'A0 read-only preflight'
type: 'feature'
created: '2026-12-06'
status: 'done'
route: 'oneshot'
review_loop_iteration: 0
context: []
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

**Problem:** A0 records CI and staging evidence without a read-only consumer that evaluates its admissibility.

**Approach:** Add a standalone observer that reads the manifest, matches Actions artifacts to exact attempts, checks CI input and execution evidence, and compares E1 with a fresh Cloud Run observation. Support local replay of representative evidence. Report unknown or conflicting facts explicitly without wiring the verdict into release or deployment.

</frozen-after-approval>

## Implementation Notes

- The standalone CLI reads GitHub attempts, latest attempt numbers and exact artifacts, then samples Cloud Run with the existing observer. Local replay is explicitly marked and can exercise the same evaluator without credentials.
- Existing partial input artifacts leave the preflight blocked in its report. Staging continuity is evaluated independently. Live IAM, artifact delivery, fresh fixture authority, and human smoke/decisions remain separate.
- Seven new evaluator tests and the existing three observer tests pass. The replay CLI returned an adverse diagnostic with a successful process exit against the prepared example and no artifacts.

## Review Triage Log

- High, fixed. E1 campaign bounds use the health step's actual workflow name.
- High, fixed. The latest Actions attempt is checked against the declared attempt, including reruns missing from the manifest.
- High, fixed. The normalized input record requires selection, workflow/Actions pins, execution parameters, fixtures, and dependency/toolchain data before digest comparison.
- Medium, fixed for the evaluated scope. Attempt links and timestamps are checked. Full v1 JSON Schema validation remains outside the standalone observer.
- Medium, fixed. E1 continuity and observation links are compared to the exact Actions artifact resolved by the source.
- Medium, out of scope. Human smoke is explicitly marked unevaluated in the result. Authorization is separate from T1/E1 evidence assessment.
- False. The README command contains one literal line-continuation backslash, confirmed by inspecting the line.
