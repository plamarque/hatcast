---
name: hatcast-v2-release
description: >-
  Review HatCast V2 release impact (blast radius), select and justify necessary
  tests, or orchestrate a release: approved smoke contract,
  bilingual release notes, staging RC, human staging smoke, and explicitly
  approved production promotion. Use for V2 test scope, release, RC, staging
  smoke, production promotion, or release notes; not for V1 Firebase releases
  or recurring PostHog analysis.
disable-model-invocation: true
---

# HatCast V2 — release lifecycle

Run an evidence-backed V2 release through the existing V2 scripts. The outcome
is a validated RC lineage and, only when explicitly authorized, a production
tag plus GitHub Release. This skill never turns a green test, CI job, or staging
smoke into authority to push, tag, or deploy production.

The smoke contract is a stable, approved baseline: do not query PostHog as part
of an ordinary release. Use `hatcast-posthog-smoke-analysis` only when the user
explicitly asks to establish or refresh the data-informed contract.

Use the current repository state as authoritative. Read
[`docs/v2/technical/DEPLOYMENT_WORKFLOW.md`](../../../docs/v2/technical/DEPLOYMENT_WORKFLOW.md)
for the supported branch/tag flow. Read
[`references/staging-smoke-contract.md`](references/staging-smoke-contract.md)
when selecting, running, or recording a human staging smoke.

## Modes and authority

| Mode | Trigger | Authority |
|---|---|---|
| `scope` | Impact review or test proposal | Read-only. |
| `preview` | Dry run, preparation discussion or ambiguous release request | Read-only preflight and bilingual notes. |
| `stage` | Explicit staging-only request | Prepare and deploy the requested RC, then stop after staging checks. |
| `promote` | Explicit production approval for an existing RC | Verify that candidate and promote within the stated scope. |
| `mandate` | Explicit instruction to release to production, e.g. « Publie la 2.16.0 en prod » | One authorization from preparation to verified production. |

A mandate covers only the specified version and the cumulative changes at the initial v2 SHA. Record the request, exact SHA, baseline, start time and scope. No second approval for notes, tests, staging, routine corrections, another RC within the same scope or promotion. Keep the operator informed without waiting for replies. A request to prepare a candidate, a test proposal or staging approval alone does not grant production authority.

## Mandate — end-to-end execution

1. Read the cumulative delta. Use the latest `release-preview` from the exact v2 push if available. Recompute the plan against live production. Treat review suggestions as leads. Examine failed or flaky tests early. Resolve obsolete expectations and add missing regression checks before creating a candidate. Match the user's scope and protect unrelated changes. Use a clean, synchronized v2 checkout.
2. Draft the FR/EN notes using the editorial rules below. Write the cutover JSON outside the checkout. Run `./scripts/release_version.sh --minor --mandate=V2_SHA --notes=/absolute/path/to/notes.json` with the requested bump. The script prepares the RC, verifies the scope, publishes staging and synchronizes v2. Use the full path if dependencies or coverage are unclear. Local suites are available on demand.
3. Follow the exact runs as described below. Verify staging identity, the selected assertions, fixture safety, migration when required and the automated evidence. A single failed-then-passed Playwright test is acceptable only after an independent execution of the complete scenario on the same candidate succeeds without retry. Keep both attempts and the confirmation. A skipped, missing or repeatedly failing required test blocks promotion.
4. Perform the relevant staging smoke, retain the video and the results. Reuse an automated observation only when it proves the same outcome, role and persistence. Record any unverified paths explicitly. Do not write to shared fixtures or send real notifications without a reversible, authorized test. If a necessary risk decision remains, report one consolidated blocker.
5. For a defect within the authorized scope, diagnose and correct it, test the fix and prepare a new RC under the same mandate. Verify the intervening v2 diff contains only the release metadata and the scoped corrections. Use the updated v2 SHA with `--mandate` and no bump for the next RC. Stop on unrelated changes, an unresolved failure, a scope change or an irreversible action outside the authorization. Never transfer an exception to a new candidate.
6. Verify the production prerequisites below. For a complete release use `./scripts/deploy_prod.sh --rc-tag=RC --sha=SHA --mandate=V2_SHA --observer=RUN_ID` with the exact A0 observation run. For a targeted release omit the observer. Use the SHA of v2 used to prepare that RC. Record the original mandate separately from the automated evidence. Verify production, follow independent runs through completion and send one final report. The target is 15 minutes from instruction to verified production with zero further user interventions. Track actual time, retries, corrective work and any interruptions.

The separate approval steps below apply to requests that explicitly limit the scope to a preview, a staging action or promotion of an existing candidate.

## Test scope — standalone or within a release

Use [test selection](references/test-selection.md) to review the computed plan
against the actual changes. In scope-only mode, return the proposal and stop.
For a release, review the final candidate again before staging. Under a mandate
the release operator selects the tests and resolves any missing coverage.
Apply the conditional TEA review in the test selection reference in every
release mode, including a production mandate. Recheck high-risk evidence after
staging smoke and before promotion. For an existing candidate, use its recorded
selection and evidence. Keep the TEA verdict advisory.

## 1. Preview — preflight and release notes

1. Run `./scripts/v2/release-context.sh [--patch|--minor|--major] [--json]`.
2. In apply modes, halt on a dirty tree. In preview, report dirt without
   altering it.
3. Apply the test scope review. Read the commit range and matching BMad 7 ticket plans or results.
   Use the ticket reference and verified baseline to select relevant evidence.
   Read historical story artifacts when applicable. Inspect the diff when subjects are too technical.
4. Draft `changes` in French and `changes_en` in English, each with at most
   five customer-visible bullets. Read `argil-editorial.md`,
   `argil-editorial-en.md`, and `examples.md` before drafting.
5. Outside a mandate, present Gate A: explicit approval of both note sets. Until then, do not
   write a cutover, commit, tag, push, or invoke a release script without
   `--dry-run`.

Use the existing cutover JSON schema. `changes` is PWA content; `changes_en`
is for the eventual GitHub Release and is not published on a RC.

## 2. Stage — staging and RC gates

After Gate A, show the proposed cutover JSON and the technical changelog. Gate
B is an explicit instruction to apply the release/staging action.

For each release follow the [scope procedure](../../../docs/v2/technical/DEPLOYMENT_WORKFLOW.md#périmètre-des-tests). The local proposal and staging approval are separate.

1. Write `scripts/v2/changelog-entries/vX.Y.Z-cutover.json` only after the
   notes are approved; commit it with the release artifacts using the project
   Conventional Commit rules.
2. For a release, verify that local and remote v2 agree on the reviewed
   cumulative changes and that staging-v2 is an ancestor. Run
   `./scripts/release_version.sh` with the selected bump directly from v2.
   It prepares the final candidate locally. Reapply the scope review to its SHA.
   Present the exact SHA, cumulative changes,
   reasons, selected tests and deferred checks to Patrice. Wait for explicit approval
   of this scope and staging, then use `--resume=RC --approve-tests=SHA`.
   If a required automated check is missing, verify it separately with evidence
   for this SHA or correct the selection before staging. Do not silently drop it.
   For a targeted release, record the targeted run, human recipe and independent Advent run
   status. Use `node scripts/v2/release-light.mjs review SHA X.Y.Z` for the report.
   Follow the independent run to completion. Use the standard A0 steps only for the
   full plan. Use `./scripts/deploy_staging.sh` only for an explicitly
   requested standalone staging deployment outside a release. Never use
   `--skip-e2e` unless explicitly authorized and recorded.
3. On interruption, inspect remote refs, existing runs and the served revision
   before using `./scripts/release_version.sh --resume=TAG --approve-tests=SHA` on the same RC.
   Confirm that the sync completed. If the refs already match, look for the
   original A0 report. Only if both A0 workflows are confirmed absent, and the same
   candidate is still on staging, use `bash scripts/v2/a0-dispatch-observation.sh SHA staging-v2`.
   Diagnose a failed or ambiguous run before any retry.
4. Wait for the relevant staging deploy and the E1 preprod gate. A T2 warning
   that Malice is absent is not proof of the member/organizer path; report the
   reduced coverage and require an explicit disposition before promotion.
5. For a collection or reading error, use the local replay procedure in
   [A0](../../../_bmad-output/implementation-artifacts/release-a0-manifest/README.md#reprendre-uniquement-lobservation)
   with the original staging and migration run IDs. Retain the original report
   and the replay with its observer SHA. Report any remaining blocked checks.
   The RC script starts two A0 workflows. Track the migration run and the
   separate observer on the same SHA. The observer waits for completed migration
   logs. Read the `a0-automatic-*` artifact from the exact observation run.
   Report missing, blocked, failed, retried or mismatched evidence. If only
   the migration was dispatched, verify its exact ID and candidate before
   starting the missing observation with `gh workflow run deploy-v2-cloud-run.yml --ref staging-v2 -f operation=a0-review -f a0_runtime_digest=SHA -f a0_migration_run_id=RUN`.
   Never start a second migration to recover a missing report.
6. For the first joint A1/A0 trial (23.25 and all subsequent integrated
   changes), count the staging push runs and deployments for the release.
   Verify the final version and notes were already present during testing.
   Find the observation run on staging-v2 with the same SHA and the A0 jobs.
   Once complete, run `node scripts/v2/a0-review-automatic.mjs plamarque/hatcast RC SHA OBSERVER_RUN ATTEMPT`
   with the recorded values. Check the original report, retries, skips,
   migration and current served revision. Record the timings and run links.
   Under a mandate, resolve routine failures and report unresolved risks for decision.
   A missing or ambiguous report needs explicit review. Never infer approval
   from the technical result. Use the same checks for later releases.

Do not create a GitHub Release for an RC. No production action occurs in this
mode.

## 3. Smoke — execute and record the staging contract

Use the approved human journeys from the scope review. Run them against the staging URL only after its deployed revision is
identified and the CI/E1 status is known. Use dedicated fixtures where an
action mutates data. Verify the final persisted state by reload or an
independent view; opening a modal is not a successful journey.

Report, for every path: target revision, role/fixture, actions, observation,
evidence link or event, result, and any mutation/cleanup. Distinguish:

- **pass** — all assertions and persistence checks succeeded;
- **failed** — an expected result did not occur;
- **blocked** — fixture, access, or staging state prevented execution;
- **waived** — an explicit user decision, with reason and residual risk.

Outside a mandate, present Gate C only when all required paths pass or have an explicit waiver.
Under a mandate, record the results without creating a separate human acceptance.

For full releases, record the actual smoke observations and the user's decisions using the A0
manifest procedure. The automatic report covers the automated evidence only;
never infer a human acceptance or production approval from that report. Handle
the evidence bookkeeping for Patrice, and surface only missing information or
an actual decision requiring his judgment.

## 4. Promote — separate production gate

Before promotion, verify the exact remote RC tag and commit, that it is in the
staging lineage, a recent matching staging deployment, CI/E1 result, and the
recorded smoke disposition. Recheck A0 on the full path, or the selected tests
and independent run on the targeted path, for changed staging or missing evidence. Present any problem before production. Run `./scripts/deploy_prod.sh --rc-tag=RC --sha=SHA --dry-run` first if
the user requests a preview or if the target is ambiguous.

Gate D requires explicit production authority, supplied at launch under a mandate.
For a separate promotion run `./scripts/deploy_prod.sh --rc-tag=RC --sha=SHA` with that exact tag and full SHA. Add `--light-approved` for the targeted plan only.
This creates/pushes the production tag and GitHub Release; report both as
external effects. Then verify the production deploy/run and perform a minimal,
read-only production reachability check. Do not create data, change settings,
or run a mutating production journey as a smoke.

## Stops and anti-patterns

- Never use the V1 `scripts/release-version.sh` or the Firebase staging branch.
- Never hand-edit `staging-v2`, tags, changelog JSON, or a production release to
  bypass the supported scripts.
- Suspend publication on a dirty tree, divergent tag, failed required CI/E1 path,
  failed P0 smoke path, unknown fixture mutation, or docs/code conflict. Under a
  mandate, investigate and correct recoverable defects before preparing another RC.
- Do not push, deploy, create a tag, create a GitHub Release, or dismiss an E1
  warning without the specific authority required above.
- A passing local E2E suite, PostHog ranking, or automated staging gate does not
  substitute for the targeted human smoke.
