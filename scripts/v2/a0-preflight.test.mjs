import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { test } from 'node:test'
import { preflight, inputsDigest } from './a0-preflight.mjs'

const sha = 'a'.repeat(40)
const digest = 'sha256:' + 'b'.repeat(64)
const repo = 'example/hatcast'
const deploy = '.github/workflows/deploy-v2-cloud-run.yml'
const t1 = '.github/workflows/e2e-smoke.yml'
const e1 = '.github/workflows/e1-preprod-gate.yml'
const e1ArtifactUrl = `https://github.com/${repo}/actions/runs/102/artifacts/12`
const revision = 'hatcast-staging-00001-abc'
const service = { name: 'projects/123/locations/europe-west9/services/hatcast-staging', uid: 'uid',
  generation: '7', observedGeneration: '7', ready: true, reconciling: false,
  traffic: [{ revision, percent: 100, tag: null }] }
const time = minute => `2026-12-06T09:${String(minute).padStart(2, '0')}:00Z`

function fixture() {
  const t1Actions = Object.fromEntries([
    'actions/checkout@v4', 'actions/setup-java@v4', 'actions/setup-node@v4', 'actions/upload-artifact@v4',
  ].map(ref => [ref, sha]))
  const selection = [{ assertionIds: ['spec-1'], project: 'chromium', suite: 'playwright' }]
  const inputs = {
    candidateSha: sha, checkId: 't1', context: { environment: 'ci', fixtureIds: ['local-api'] },
    contract: { execution: { filters: [], retries: 0, workers: 1 }, id: 'release-v1', revision: sha, selection, workflows: { [t1]: sha } },
    dependencies: { files: { 'package-lock.json': digest }, images: { postgres: digest } },
    profile: 'hatcast-ci-inputs/v1',
    toolchain: { actions: t1Actions, chromium: '1', gradle: '1', java: '1', node: '1',
      npm: '1', playwright: '1', runnerArch: 'X64', runnerImageOs: 'ubuntu24', runnerImageVersion: '1', runnerOs: 'Linux' },
  }
  const inputDigest = 'sha256:' + createHash('sha256').update(JSON.stringify(inputs)).digest('hex')
  const playwright = { available: true, globalErrorCount: 0, tests: [
    { id: 'spec-1', project: 'chromium', expectedStatus: 'passed', outcome: 'expected',
      attempts: [{ retry: 0, status: 'passed' }] },
  ] }
  const check = (id, workflow, environment) => ({ id, workflow, environment, requirement: 'blocking', inputsDigest: inputDigest, fixtureIds: ['local-api'],
    selection: [{ suite: 'playwright', project: 'chromium', assertionIds: ['spec-1'] }] })
  const checks = [check('t1', t1, 'ci'), check('t2', deploy, 'staging')]
  const attempt = (check, runId) => ({
    checkId: check.id, workflow: check.workflow, runId, attempt: 1, candidateSha: sha,
    runUrl: `https://github.com/${repo}/actions/runs/${runId}`,
    startedAt: time(4), finishedAt: time(7),
    inputsDigest: inputDigest, executed: check.selection, result: 'pass', execution: 'completed', skippedAssertionIds: [],
  })
  const attempts = [attempt(checks[0], '101'), attempt(checks[1], '102')]
  const deployment = { candidateSha: sha, imageDigest: digest, revision,
    project: 'example-project', region: 'europe-west9', service: 'hatcast-staging' }
  const observation = (phase, start, end) => ({
    evidenceVersion: 1, phase, runId: '102', attempt: 1, status: 'matched', sha, expectedDigest: digest,
    urlAttributed: true, fingerprint: 'c'.repeat(64), service: structuredClone(service),
    revision: { name: revision, uid: 'revision-uid', digest }, generationId: 'cloud-run:uid:7',
    observationId: `cloud-run-102-1-${phase}`, startedAt: time(start), completedAt: time(end),
  })
  const deployed = observation('deployed', 1, 2)
  const before = observation('before-e1', 3, 4)
  const after = observation('after-e1', 7, 8)
  for (const sample of [before, after]) Object.assign(sample, {
    deploymentAttempt: '1', deploymentArtifact: 'a0-staging-deploy-102-attempt-1',
    deploymentObservationId: deployed.observationId,
  })
  Object.assign(after, { beforeObservationId: before.observationId, continuity: 'matched' })
  attempts[1].stagingTarget = {
    beforeObservationId: before.observationId, afterObservationId: after.observationId,
    generationId: after.generationId, continuityEvidenceUrl: e1ArtifactUrl,
  }
  const manifest = { schemaVersion: 1, candidate: { sha }, verification: {
    contractId: 'release-v1', contractRevision: sha, checks,
  }, evidence: { attempts, stagingObservations: [before, after].map(sample => ({
    id: sample.observationId, generationId: sample.generationId,
    deployment: { ...deployment, observedAt: sample.completedAt, evidenceUrl: e1ArtifactUrl },
  })) }, decisions: [] }
  const metadata = (id, workflow, job, referenced_workflows = []) => ({
    latestAttempt: 1,
    run: { id, run_attempt: 1, head_sha: sha, path: workflow + '@main', status: 'completed', referenced_workflows },
    jobs: [{ id: id + 100, name: job, run_id: id, head_sha: sha, status: 'completed', conclusion: 'success', steps: [
      { name: 'Staging health check (E1-SAN §0)', started_at: time(4) },
      { name: 'Run E1 Playwright gate', started_at: time(6), completed_at: time(7) },
    ] }],
  })
  const runs = {
    101: metadata(101, t1, 'e2e-smoke'),
    102: metadata(102, deploy, 'e1-preprod-gate / e1-preprod-gate', [{ path: repo + '/' + e1 + '@main', sha }]),
  }
  const summary = (gate, runId, job, workflow, steps) => ({
    evidenceVersion: 1, gate, runId, runAttempt: 1, job, triggerSha: sha, workflowSha: sha,
    workflowRef: repo + '/' + workflow + '@refs/heads/main', jobStatus: 'success',
    checks: Object.fromEntries(steps.split(' ').map(step => [step, { outcome: 'success' }])),
  })
  const artifacts = {
    'a0-t1-101-attempt-1': {
      summary: summary('t1', '101', 'e2e-smoke', t1, 'checkout java node dependencies node_specs postgres chromium multiseason playwright'),
      details: { inputs, results: { playwright, multiseason: structuredClone(playwright),
        nodeSpecs: { available: true, tests: [{ ordinal: 1, outcome: 'passed' }] } } },
    },
    'a0-e1-102-attempt-1': {
      summary: summary('e1', '102', 'e1-preprod-gate', deploy, 'configuration checkout node dependencies health pwa malice_ready fixture chromium playwright'),
      details: { inputs: { checkoutSha: sha, callerWorkflowRef: repo + '/' + deploy + '@refs/heads/main', callerWorkflowSha: sha, unresolved: ['staging-fixture-generation'] }, results: { playwright: structuredClone(playwright) } },
      before, after, url: e1ArtifactUrl,
    },
    'a0-staging-deploy-102-attempt-1': { observed: deployed, image: {
      evidenceVersion: 1, phase: 'publish', status: 'matched', runId: '102', attempt: 1, completedAt: time(0),
      image: { sha, digest, source: 'docker-push-sha-tag' },
    } },
  }
  const fresh = observation('preflight', 9, 10)
  const source = { kind: 'replay', repo, run: async id => runs[id],
    actions: async () => ({ status: 'matched', actions: t1Actions, unresolved: [] }),
    artifact: async (_id, name) => artifacts[name], fresh: async () => fresh }
  return { manifest, source, runs, artifacts, fresh }
}

test('T1 can pass while matching Cloud Run occupancy leaves partial E1 input proof blocked', async () => {
  const { manifest, source } = fixture()
  const report = await preflight(manifest, source)
  assert.equal(report.source, 'replay')
  assert.equal(report.checks[0].verdict, 'pass')
  assert.equal(report.checks[1].attempts[0].staging.status, 'matched')
  assert(report.checks[1].attempts[0].reasons.includes('resolved-input-record-missing'))
  assert.equal(report.verdict, 'blocked')
})

test('T1 enumerates a wrong SHA, digest change, missing coverage, skips and unavailable details', async () => {
  const { manifest, source, runs, artifacts } = fixture()
  const t1 = artifacts['a0-t1-101-attempt-1']
  runs[101].run.head_sha = 'f'.repeat(40)
  t1.details.inputs.context.changed = true
  t1.details.results.playwright.tests[0].id = 'different-spec'
  t1.details.results.playwright.tests[0].attempts[0].status = 'skipped'
  const first = (await preflight(manifest, source)).checks[0].attempts[0]
  for (const reason of ['actions-attempt-identity-unverified', 'observed-input-digest-mismatch',
    'required-coverage-unverified', 'report-not-clean:playwright']) assert(first.reasons.includes(reason))
  assert.equal(first.missingCoverage[0].assertionId, 'spec-1')
  delete t1.details
  const second = (await preflight(manifest, source)).checks[0].attempts[0]
  assert.equal(second.availability, 'incomplete')
  assert(second.reasons.includes('details-artifact-unavailable'))
})

test('retains failed and rerun attempts and does not infer a waiver from a decision record', async () => {
  const { manifest, source, runs, artifacts } = fixture()
  runs[101].jobs[0].conclusion = 'failure'
  manifest.evidence.attempts.push({ ...manifest.evidence.attempts[0], attempt: 2 })
  manifest.decisions.push({ kind: 'waiver', candidateSha: sha, scope: ['t1'] })
  const original = artifacts['a0-t1-101-attempt-1']
  artifacts['a0-t1-101-attempt-2'] = { ...original, summary: { ...original.summary, runAttempt: 2 } }
  const first = structuredClone(runs[101])
  const rerun = structuredClone(runs[101])
  rerun.run.run_attempt = rerun.latestAttempt = first.latestAttempt = 2
  rerun.jobs[0].conclusion = 'success'
  source.run = async (id, attempt) => id === '101' ? (attempt === 1 ? first : rerun) : runs[id]
  const result = (await preflight(manifest, source)).checks[0]
  assert.equal(result.waiverRecorded, true)
  assert.deepEqual(result.attempts.map(row => row.verdict), ['failed', 'blocked'])
  assert(result.attempts[1].reasons.includes('retry-or-ambiguous-history'))
})

test('detects Cloud Run A → B → A and refuses a missing or stale current reading', async () => {
  const { manifest, source, fresh } = fixture()
  fresh.generationId = 'cloud-run:uid:9'
  fresh.service.generation = fresh.service.observedGeneration = '9'
  fresh.fingerprint = 'e'.repeat(64)
  const status = async () => (await preflight(manifest, source)).checks[1].attempts[0].staging.status
  assert.equal(await status(), 'changed')
  fresh.startedAt = time(7)
  assert.equal(await status(), 'unverified')
  source.fresh = async () => { throw new Error('inaccessible') }
  assert.equal(await status(), 'unverified')
})

test('refuses mixed E1 attempts, a mismatched published image and unbracketed E1', async () => {
  const { manifest, source, artifacts, runs } = fixture()
  const report = async () => (await preflight(manifest, source)).checks[1].attempts[0]
  const e1 = artifacts['a0-e1-102-attempt-1']
  e1.before.attempt = 2
  assert((await report()).reasons.includes('e1-observation-references-unverified'))
  e1.before.attempt = 1
  const image = artifacts['a0-staging-deploy-102-attempt-1'].image.image
  image.digest = 'sha256:' + 'd'.repeat(64)
  assert((await report()).reasons.includes('historical-staging-continuity-unverified'))
  image.digest = digest
  runs[102].jobs[0].steps[0].started_at = time(2)
  assert((await report()).reasons.includes('e1-observations-do-not-bracket-campaign'))
})

test('reports an Actions rerun absent from the manifest', async () => {
  const { manifest, source, runs } = fixture()
  runs[101].latestAttempt = 2
  const result = (await preflight(manifest, source)).checks[0].attempts[0]
  assert.equal(result.verdict, 'blocked')
  assert(result.reasons.includes('newer-actions-attempt-exists'))
})

test('checks manifest evidence links and refuses empty resolved input records', async () => {
  const { manifest, source, artifacts } = fixture()
  manifest.evidence.attempts[1].stagingTarget.continuityEvidenceUrl += '0'
  artifacts['a0-t1-101-attempt-1'].details.inputs.dependencies = {}
  const report = await preflight(manifest, source)
  assert(report.checks[0].attempts[0].reasons.includes('input-record-identity-or-shape-mismatch'))
  assert(report.checks[1].attempts[0].reasons.includes('manifest-continuity-artifact-link-mismatch'))
})

test('independently resolves the published OCI index and rejects tampered manifest bytes', async () => {
  const { manifest, source, artifacts } = fixture()
  const image = artifacts['a0-staging-deploy-102-attempt-1'].image.image
  const bytes = Buffer.from(JSON.stringify({
    schemaVersion: 2, mediaType: 'application/vnd.oci.image.index.v1+json',
    manifests: [{ digest, mediaType: 'application/vnd.oci.image.manifest.v1+json',
      platform: { os: 'linux', architecture: 'amd64' } }],
  }))
  Object.assign(image, {
    digest: 'sha256:' + createHash('sha256').update(bytes).digest('hex'),
    runtimeDigest: digest,
    registryManifestBase64: bytes.toString('base64'),
  })
  const check = async () => (await preflight(manifest, source)).checks[1].attempts[0]
  assert.equal((await check()).staging.status, 'matched')
  image.registryManifestBase64 = Buffer.from('tampered').toString('base64')
  assert((await check()).reasons.includes('published-build-evidence-unverified'))
})

test('checks exact action log SHA attribution and the fresh E1 bootstrap marker independently', async () => {
  const { manifest, source, artifacts } = fixture()
  const e1 = artifacts['a0-e1-102-attempt-1']
  Object.assign(e1, {
    fixtureBefore: { profile: 'hatcast-e1-reminder/v1', phase: 'before-e1', runId: '102', attempt: 1, sha,
      startedAt: time(5), observedAt: time(6), generation: digest, status: 'matched' },
    fixtureAfter: { profile: 'hatcast-e1-reminder/v1', phase: 'after-e1', runId: '102', attempt: 1, sha,
      startedAt: time(7), observedAt: time(8), generation: digest, status: 'matched' },
  })
  const fresh = { profile: 'hatcast-e1-reminder/v1', phase: 'preflight',
    startedAt: time(9), observedAt: time(10), generation: digest, status: 'matched' }
  source.freshFixture = async () => fresh
  const report = async () => (await preflight(manifest, source)).checks.map(row => row.attempts[0])
  let [t1, e1Result] = await report()
  assert.equal(t1.executedActions.status, 'matched')
  assert.equal(e1Result.fixture.status, 'matched')
  assert(e1Result.reasons.includes('e1-live-season-baseline-unverified'))

  e1.fixtureBefore.season = 'sha256:' + 'c'.repeat(64)
  e1.fixtureAfter.season = fresh.season = digest
  const inputs = structuredClone(artifacts['a0-t1-101-attempt-1'].details.inputs)
  inputs.checkId = 't2'
  inputs.context = { environment: 'staging', fixtureIds: ['local-api'], fixtureGeneration: digest,
    season: e1.fixtureBefore.season }
  inputs.contract.workflows = { [deploy]: sha, ['.github/workflows/e1-preprod-gate.yml']: sha }
  e1.details.inputs = inputs
  manifest.verification.checks[1].inputsDigest = manifest.evidence.attempts[1].inputsDigest = inputsDigest(inputs)
  assert.equal((await preflight(manifest, source)).verdict, 'pass')
  fresh.season = e1.fixtureBefore.season
  assert((await report())[1].reasons.includes('e1-live-season-baseline-unverified'))

  fresh.generation = 'sha256:' + 'd'.repeat(64)
  delete source.actions
  ;[t1, e1Result] = await report()
  assert(t1.reasons.includes('executed-action-shas-unverified'))
  assert.equal(e1Result.fixture.reason, 'current-fixture-generation-changed')

  e1.fixtureAfter.attempt = 2
  ;[, e1Result] = await report()
  assert.equal(e1Result.fixture.reason, 'fixture-observations-unavailable-or-unattributed')
})

test('job log fallback uses the exact job, preserving action SHA checks', async () => {
  const { readJobActions } = await import('./a0-preflight.mjs')
  const ref = 'actions/checkout@v4'
  const stamp = '2026-12-24T16:27:37.7822178Z '
  const log = stamp + "Download action repository '" + ref + "' (SHA:" + sha + ")\n" +
    stamp + '##[group]Run ' + ref
  const calls = []
  const result = readJobActions('owner/repo', 123, (tool, args) => {
    calls.push([tool, ...args])
    if (args[0] === 'api') throw new Error('unavailable')
    return log.split('\n').map(line => 'job\tUNKNOWN STEP\t' + line).join('\n')
  })
  assert.deepEqual(calls[1], ['gh', 'run', 'view', '--repo', 'github.com/owner/repo', '--job', '123', '--log'])
  assert.deepEqual(result, { actions: { [ref]: sha }, unresolved: [], status: 'matched' })
  assert.throws(() => readJobActions('owner/repo', 123, () => { throw new Error('secret') }),
    /unavailable from both sources: 123/)
  assert.equal(readJobActions('owner/repo', 123, () => 'unattributed').status, 'unverified')
})
