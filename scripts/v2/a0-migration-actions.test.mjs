import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { reviewMigrationActions } from './a0-migration-actions.mjs'

const sha = 'a'.repeat(40)
const image = 'sha256:' + 'b'.repeat(64)
const repo = 'example/hatcast'
const workflow = '.github/workflows/migration-staging-gate.yml'
const digest = value => 'sha256:' + createHash('sha256').update(value).digest('hex')
const canonical = value => Array.isArray(value) ? '[' + value.map(canonical).join(',') + ']'
  : value !== null && typeof value === 'object' ? '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}'
    : JSON.stringify(value)

function fixture() {
  const paths = [workflow, '.github/workflows/deploy-v2-cloud-run.yml', 'package-lock.json', 'apps/web/playwright.config.ts',
    'apps/web/e2e/migration/migration-consultation.mobile.spec.ts',
    'apps/web/e2e/migration/migration-consultation.desktop.spec.ts',
  'apps/web/e2e/helpers/migration-malice.ui.ts',
    'scripts/v2/e1-staging-migration-assert.mjs', 'scripts/v2/fixtures/malice-migration-golden.json',
  'scripts/v2/a0-migration-collector.mjs', 'scripts/v2/collect-cloud-run-evidence.mjs']
  const actions = Object.fromEntries(['actions/checkout@v4', 'actions/setup-node@v4', 'actions/upload-artifact@v4',
    'google-github-actions/auth@v2'].map(action => [action, sha]))
  const selection = [{ suite: 'migration', project: 'member', assertionIds: ['one'] }]
  const files = Object.fromEntries(paths.map(path => [path, digest(path)]))
  const fixture = { troupe: 'la-malice', season: 'season' }
  const toolchain = { node: '20', npm: '10', chromium: [{ name: 'chromium', revision: '1' }], runnerOs: 'Linux', runnerArch: 'X64', imageVersion: '1', playwright: '1' }
  const inputs = { profile: 'hatcast-migration-inputs/v1', candidateSha: sha, files, actions, fixture,
    selection, toolchain, strictParity: false }
  const inputsDigest = digest(canonical(inputs))
  const check = { id: 'migration', workflow, fixtureIds: ['malice'], selection, inputsDigest }
  const attempt = { checkId: 'migration', workflow, candidateSha: sha, runId: '123', attempt: 1,
    runUrl: `https://github.com/${repo}/actions/runs/123/attempts/1`, execution: 'completed', result: 'pass',
    inputsDigest, skippedAssertionIds: [] }
  const time = minute => `2026-01-01T10:${String(minute).padStart(2, '0')}:00Z`
  const sample = phase => ({ phase, runId: '123', attempt: 1, sha, status: 'matched', urlAttributed: true,
    expectedDigest: image, generationId: 'cloud-run:uid:7', fingerprint: 'f'.repeat(64),
    revision: { name: 'revision', uid: 'revision-uid', digest: image },
    service: { uid: 'uid', generation: '7', observedGeneration: '7', ready: true, reconciling: false,
      traffic: [{ revision: 'revision', percent: 100 }] },
    startedAt: time(phase === 'before-t3' ? 1 : 7), completedAt: time(phase === 'before-t3' ? 2 : 8) })
  const data = { summary: { evidenceVersion: 1, gate: 'migration', runId: '123', attempt: 1, candidateSha: sha,
    workflowSha: sha, workflowRef: `${repo}/${workflow}@refs/heads/staging-v2`, structural: 'success', playwright: 'success',
    jobStatus: 'success', files, fixture, toolchain, strictParity: false },
  results: { available: true, errors: 0, tests: [{ id: 'one', project: 'member', outcome: 'expected', expectedStatus: 'passed',
    attempts: [{ retry: 0, status: 'passed' }] }] }, before: sample('before-t3'), after: sample('after-t3'), url: 'artifact' }
  const metadata = { latestAttempt: 1, run: { id: 123, run_attempt: 1, head_sha: sha, path: workflow + '@main', status: 'completed', conclusion: 'success' },
    jobs: [{ id: 456, name: 'migration-staging-gate', run_id: 123, head_sha: sha, status: 'completed', conclusion: 'success',
      started_at: time(0), completed_at: time(9), steps: [
        { name: 'Migration counts assert (E1 §6)', conclusion: 'success', started_at: time(3), completed_at: time(4) },
        { name: 'Run migration Playwright gate (MIG-E2E golden Malice)', conclusion: 'success', started_at: time(4), completed_at: time(6) },
      ] }] }
  const source = { repo, run: async () => metadata, artifact: async () => data,
    actions: async () => ({ status: 'matched', actions }), candidateFile: async (_sha, path) => Buffer.from(path) }
  const staging = { status: 'matched', generationId: 'cloud-run:uid:7', digest: image, revision: 'revision', observedAt: time(10) }
  return { check, candidate: { sha }, staging, attempt, source, data, metadata }
}

test('validates exact Actions attempt and candidate-bound proof', async () => {
  const { check, candidate, staging, attempt, source } = fixture()
  const report = await reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })
  assert.equal(report.verdict, 'pass')
  assert.equal(report.source, 'github-actions')
})

test('rejects changed candidate files, skips, reruns and staging drift', async () => {
  const { check, candidate, staging, attempt, source, data, metadata } = fixture()
  data.results.tests[0].outcome = 'skipped'
  data.summary.files[workflow] = image
  staging.generationId = 'changed'
  const report = await reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })
  assert(report.reasons.includes('migration-results-not-clean'))
  assert(report.reasons.includes('migration-candidate-file-mismatch:' + workflow))
  assert(report.reasons.includes('migration-staging-continuity-unverified'))
  metadata.latestAttempt = 2
  assert.equal((await reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })).verdict, 'blocked')
})

test('imports a failed migration without inventing success', async () => {
  const { attachRun } = await import('./a0-attach.mjs')
  const { readFileSync } = await import('node:fs')
  const { check, candidate, source, data, metadata } = fixture()
  const record = JSON.parse(readFileSync(new URL('../../_bmad-output/implementation-artifacts/release-a0-manifest/candidate-prepared.v1.example.json', import.meta.url)))
  record.candidate.sha = candidate.sha
  record.createdAt = record.updatedAt = record.timing.candidateReadyAt = '2020-01-01T00:00:00Z'
  record.decisions[0].candidateSha = candidate.sha
  record.decisions[0].decidedAt = '2020-01-01T00:00:00Z'
  record.verification.checks = [{ ...check, requirement: 'blocking', environment: 'staging', scopeReason: 'test' }]
  metadata.run.conclusion = 'failure'
  metadata.jobs[0].conclusion = 'failure'
  data.summary.structural = 'failure'
  const result = await attachRun(record, source, '123', 1)
  assert.equal(result.evidence.attempts[0].result, 'failed')
  assert.equal(record.evidence.attempts.length, 0)
})

test('attributes a reusable migration workflow to its exact caller and revision', async () => {
  const { check, candidate, staging, attempt, source, data, metadata } = fixture()
  const caller = '.github/workflows/deploy-v2-cloud-run.yml'
  metadata.run.path = caller + '@refs/heads/staging-v2'
  metadata.run.referenced_workflows = [{ path: `${repo}/${workflow}@refs/heads/staging-v2`, sha }]
  metadata.jobs[0].name = 'a0-migration / migration-staging-gate'
  data.summary.workflowRef = `${repo}/${caller}@refs/heads/staging-v2`
  assert.equal((await reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })).verdict, 'pass')
  metadata.run.referenced_workflows[0].sha = 'c'.repeat(40)
  assert.equal((await reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })).verdict, 'blocked')
})

test('reports an attributed failing GitHub migration as failed', async () => {
  const { check, candidate, staging, attempt, source, metadata } = fixture()
  attempt.result = 'failed'
  metadata.run.conclusion = 'failure'
  metadata.jobs[0].conclusion = 'failure'
  const result = await reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })
  assert.equal(result.verdict, 'failed')
  metadata.jobs[0].head_sha = 'c'.repeat(40)
  assert.equal((await reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })).verdict, 'blocked')
})

test('active observer accepts only its own completed migration job', async () => {
  const { check, candidate, staging, attempt, source, data, metadata } = fixture()
  const caller = '.github/workflows/deploy-v2-cloud-run.yml'
  metadata.run.path = caller + '@refs/heads/staging-v2'
  metadata.run.referenced_workflows = [{ path: `${repo}/${workflow}@refs/heads/staging-v2`, sha }]
  metadata.run.status = 'in_progress'
  metadata.run.conclusion = null
  metadata.jobs[0].name = 'a0-migration-auto / migration-staging-gate'
  data.summary.workflowRef = `${repo}/${caller}@refs/heads/staging-v2`
  assert.equal((await reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })).verdict, 'blocked')
  source.ownActiveRun = run => run.id === 123 && run.head_sha === sha && run.status === 'in_progress'
  assert.equal((await reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })).verdict, 'pass')
  metadata.jobs[0].status = 'in_progress'
  assert.equal((await reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })).verdict, 'blocked')
})

test('a later migration attempt requires review even when it passes', async () => {
  const { check, candidate, staging, attempt, source, metadata } = fixture()
  attempt.attempt = 2
  metadata.latestAttempt = 2
  const result = await reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })
  assert.equal(result.verdict, 'blocked')
  assert(result.reasons.includes('migration-retry-history-requires-review'))
})

test('replay accepts only an isolated observer failure in a completed combined workflow', async () => {
  const { combinedObservationFailure } = await import('./a0-review-automatic.mjs')
  const { check, candidate, staging, attempt, source, metadata } = fixture()
  metadata.run.conclusion = 'failure'
  metadata.jobs[0].name = 'a0-migration-auto / migration-staging-gate'
  metadata.jobs.push({ name: 'a0-observe-auto', conclusion: 'failure' })
  const review = () => reviewMigrationActions(check, candidate, staging, attempt, source, { seasonVerified: true })
  assert.equal((await review()).verdict, 'blocked')
  source.combinedFailure = combinedObservationFailure
  const first = await review()
  assert.equal(first.verdict, 'pass')
  assert.deepEqual(await review(), first)
  metadata.jobs.push({ name: 'other', conclusion: 'failure' })
  assert.equal((await review()).verdict, 'blocked')
  metadata.jobs.pop()
  metadata.latestAttempt = 2
  assert.equal((await review()).verdict, 'blocked')
})
