# Choosing the tests for a HatCast V2 release

Produce a test proposal for a specific candidate. The scripts determine the
automated selection. Review its sufficiency against the actual changes and
recommend any missing checks. Under a production mandate the operator owns the selection.
A request to review impact alone authorizes only read access.

## Establish the baseline

Use the local v2 checkout unless the user specifies another candidate. Check
`git status -sb` and resolve the full SHA with `git rev-parse --verify v2^{commit}`.
Report local/remote divergence and any uncommitted changes outside the scope.
For a prepared candidate use its approved tag and SHA. For a preview use
`./scripts/v2/release-context.sh --minor --json` with the intended bump; if
unknown, label the projected version as provisional. Read the actual range
rather than the last commit or the changelog alone.

Run `node scripts/v2/release-light.mjs simulate SHA X.Y.Z`. This read-only
command checks the served production version against its remote tag and returns
the base, candidate, changed files, selected tests, reasons and release-tool
changes. If the baseline cannot be verified, label the review provisional and
resolve the discrepancy before staging. Never silently substitute the last RC.

## Decide what is necessary and sufficient

1. Read the production-to-candidate diff and relevant acceptance criteria.
   Identify changed behavior, users, permissions, stored data, interfaces,
   side effects and deployment tooling. Distinguish application changes from
   tests, release metadata and documentation.
2. Follow changed code to its callers and affected screens. Check both versions
   for removed links, shared components, dynamic calls and API consumers.
   Verify the script's assumptions in [the graph](../../../../scripts/v2/release-graph.mjs)
   and [journey mapping](../../../../scripts/v2/release-impact.mjs).
   A test fixture can supply existing data without re-testing the write path.
3. For each changed behavior, name a failure the release could cause and the
   test or human observation that would detect it. Read the actual assertions,
   including role, device, fixture and expected outcome. A matching file name
   or an opened page alone is insufficient. Verify the selected scenarios exist
   in the relevant Playwright projects. Check skips, retries and fixture
   conditions. If a changed interface has multiple consumers, cover each one.
4. Keep the smallest set that covers those failures and the required release
   checks. Group overlaps and avoid additional manual checks where automation
   already proves the same outcome. Include the relevant human journeys from
   [the staging contract](staging-smoke-contract.md). A full plan retains the
   full contract. For a targeted plan distinguish required checks, independent
   background runs and checks that are outside the scope.
5. Where coverage is missing, propose a specific additional assertion, a safe
   manual check or the smallest suite that resolves the uncertainty. State
   which checks are recommendations and which the script will actually run.
   Preserve the full fallback for unresolved impact. If the script selected
   full coverage, explain which dependency triggered it and what evidence would
   permit narrowing. Never bypass the configured gate during the review.

Example: a read-only statistics calculation consumes existing votes and
compositions. Check totals, filters, permissions, the export and the dashboard
that consumes the same result. Re-test voting or assignment only if an affected
dependency changes those flows. Check that the mobile test reaches the detail
view and that the desktop test still shows the correct season.

## Background preparation on v2

The `e2e-smoke` run on v2 publishes `release-preview-SHA-attempt-N` with the
production baseline, proposed scope and affected test files before running Playwright. Check the separate CI evidence for durations, failures and retries.
Use it to examine changed assertions while the development deployment proceeds.
The report includes a targeted selection with aggregate usage. Staging checks and consumes it automatically. Compare its base and SHA to the live production tag and the intended integration
commit. A missing, stale or partial report requires a fresh calculation. A
review hint is not a successful execution. Report recurring failures and propose
repairs at integration time. Keep repairs in a dedicated branch and check
the current behavior before updating any expected result.

## Conditional TEA review

Apply these triggers during scope review, including the final candidate check.
Use the installed BMad workflows directly, without waiting for a request to
name Murat. Reuse a review for the same evidence and unchanged scope. For
read-only modes, keep reports outside the checkout in a temporary project
with the same BMad settings and read-only inputs. Never edit tests through TEA.

- Run `bmad-tea-test-review` if an important changed journey lacks convincing
  evidence, an affected test fails intermittently, or comparable CI runs show
  a slowdown in the affected suite. Use explicit `review_files` for the relevant
  tests only, `context_files` for the changed code, criteria and available run
  evidence, and `generate_inline_comments=false`. If no relevant test exists,
  flag the gap directly. Ask for the smallest remedy and any redundant checks.
- Run `bmad-tea-trace` for a high-risk release, such as a change affecting
  account isolation, permissions, irreversible data changes or external
  deliveries. Use release scope, the exact candidate and its acceptance
  criteria, test results and observations. Distinguish planned checks from
  observed outcomes. Update the review when material staging evidence arrives.
  Treat the verdict as advisory. Apply the existing HatCast release criteria
  to each concrete gap.

For ordinary changes with sufficient evidence, continue directly. If a
workflow is unavailable, perform the same focused review and report the
limitation. Keep the existing scope and approval rules.

## Proposal to Patrice

Use concise French. State the source and candidate versions, affected features
and relevant users. Give a short table with the test or journey, the reason
and the expected result. Identify the background checks, exclusions and any
unresolved gap. Explain the decision in ordinary language. Use links to the
code or test where useful. Distinguish simulated selection, executed tests and
human evidence. Give duration estimates only when supported by comparable
measurements. In scope-only mode, stop here.

For a real release, check the staging release-selection artifact for the actual targeted list. Re-run the review on the final candidate and compare its
selection with the proposal. Under a mandate, correct gaps and proceed within
scope. Ask only for a change of product scope or an unresolved risk.
