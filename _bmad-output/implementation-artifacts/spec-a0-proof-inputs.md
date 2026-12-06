---
title: 'A0 observed proof inputs and assertion draft'
type: 'feature'
created: '2026-12-06'
status: 'done'
route: 'oneshot'
---

<frozen-after-approval reason="human-owned intent — do not modify unless human renegotiates">

## Intent

Resolve action SHAs from the exact job attempt, record the E1 staging fixture generation before and after Playwright, and prepare an assertion selection for human validation. Keep preflight observational and surface missing or ambiguous inputs.

</frozen-after-approval>

## Implementation Notes

- The observer reconciles each job log's executed action references with setup SHAs. Read-only verification against Actions run `47641530049` matched all expected references in both jobs.
- The E1 workflow samples the reserved event marker before and after Playwright. The preflight compares it with a fresh read when configured. Historical runs cannot reconstruct this marker from old artifacts.
- The assertion draft was generated from the three local test listings and the Node TAP entry points. All 188 Playwright cases were reconciled with the reports from the reference run. Nine cases require a skip disposition before scope approval.
- Local proof and fixture tests pass. Live fixture collection and the fresh Neon database read were not exercised.

## Review Triage Log

- Fixed. Action attribution fails closed if the source cannot supply the job log.
- Fixed. Nested skips, TODOs and failures are counted independently of unique top-level TAP ordinals.
- Scoped. TAP ordinals belong to the exact candidate and ordered invocation. The draft must be regenerated for changed suite inputs.
- Scoped. The database reading certifies the reserved event marker, not the full season or the identity of a physically cloned database. The broader E1 baseline remains gated in the observational report.
