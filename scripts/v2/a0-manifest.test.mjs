import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync, mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { validateRecord, reviewRecord, saveRecord } from './a0-manifest.mjs'
import { disposition, missingTransfers, selection } from './a0-selection.mjs'
import { seasonFingerprint } from './a0-proof-inputs.mjs'

const example = name => JSON.parse(readFileSync(new URL(
  '../../_bmad-output/implementation-artifacts/release-a0-manifest/candidate-' + name + '.v1.example.json', import.meta.url)))

test('atomic local revision rejects stale writers and frozen candidate changes', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'a0-git-'))
  t.after(() => rmSync(cwd, { recursive: true, force: true }))
  const git = (...args) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim()
  git('init', '-q', '-b', 'main')
  git('config', 'user.name', 'test')
  git('config', 'user.email', 'test@example.invalid')
  const record = example('prepared')
  const first = saveRecord(record, 'new', cwd)
  record.recordRevision++
  const second = saveRecord(record, first, cwd)
  assert.throws(() => saveRecord(record, first, cwd))
  assert.equal(git('rev-parse', 'release-evidence'), second)
  assert.equal(git('status', '--porcelain'), '')
  record.recordRevision++
  record.decisions[0].reason = 'edited'
  assert.throws(() => saveRecord(record, second, cwd), /History/)
  record.candidate.version = '10.0.0'
  record.candidate.rcRef = 'refs/tags/v10.0.0-rc.1'
  assert.throws(() => saveRecord(record, second, cwd), /Frozen/)
  assert.throws(() => validateRecord({ ...record, unexpected: true }), /Invalid manifest/)
})

test('recipe requires all scenarios on current staging and keeps production separate', () => {
  const record = example('with-evidence')
  const target = record.evidence.stagingObservations.at(-1)
  const staging = { status: 'matched', generationId: target.generationId, digest: target.deployment.imageDigest,
    revision: target.deployment.revision, observedAt: record.updatedAt }
  const report = reviewRecord(record, staging)
  assert.deepEqual(report.humanSmoke.missing, [])
  assert.equal(report.productionGoRecorded, false)
  assert.equal(report.elapsedMs, 23 * 60000)
  record.timing.intervals.push(record.timing.intervals[0])
  record.evidence.humanSmoke[0].persistence = 'not-verified'
  assert.equal(reviewRecord(record, staging).waitMs, 120000)
  assert.deepEqual(reviewRecord(record, staging).humanSmoke.missing, ['C1'])
  assert.equal(reviewRecord(record, { ...staging, generationId: 'other' }).humanSmoke.status, 'blocked')
})

test('a transferred skip never converts a failure or an unknown test to success', () => {
  const test = { project: 'e1-desktop-orga', id: 'c995c729da00c88282e3-b3af110bea335d45589b',
    outcome: 'skipped', attempts: [{ status: 'skipped', retry: 0 }] }
  assert.equal(disposition('e1', 'playwright', test), 't1')
  assert.equal(disposition('e1', 'playwright', { ...test, id: 'unknown' }), null)
  assert.equal(disposition('e1', 'playwright', { ...test, outcome: 'unexpected' }), null)
  assert.deepEqual(selection({ playwright: { tests: [test] } }, 'e1'), [])
  assert.equal(missingTransfers({}).length, 6)
})

test('season fingerprints change when a participant changes version', async () => {
  const relations = ['seasons', 'events', 'season_participants', 'event_participants', 'event_availability']
  const client = version => ({ query: async sql => sql.includes('pg_catalog')
    ? { rows: relations.map(relation => ({ relation, columns: [relation === 'seasons' ? 'id' : 'season_id'] })) }
    : { rows: [{ relation: 'seasons', version: '1' }, { relation: 'season_participants', version }] } })
  assert.notEqual(await seasonFingerprint(client('1'), 'a'), await seasonFingerprint(client('2'), 'a'))
})

test('imports the exact job, rejects a duplicate, a different candidate and incomplete sources', async () => {
  const { attachRun } = await import('./a0-attach.mjs')
  const record = example('prepared')
  const start = '2020-01-01T00:00:00Z'
  record.createdAt = start
  record.updatedAt = start
  record.timing.candidateReadyAt = start
  record.decisions[0].decidedAt = start
  const sha = record.candidate.sha
  const job = { id: 5, name: 'e2e-smoke / e2e-smoke', head_sha: sha, conclusion: 'success',
    started_at: record.createdAt, completed_at: record.updatedAt }
  const run = { id: 42, run_attempt: 1, head_sha: sha, status: 'completed' }
  const source = { repo: 'example/test', run: async () => ({ run, jobs: [job] }), artifact: async () => null }
  const next = await attachRun(record, source, '42', 1)
  assert.equal(next.evidence.attempts[0].result, 'blocked')
  assert.equal(record.evidence.attempts.length, 0)
  await assert.rejects(attachRun(next, source, '42', 1), /Invalid attempt/)
  run.head_sha = 'f'.repeat(40)
  await assert.rejects(attachRun(record, source, '42', 1), /does not match/)
})

test('prepares from independently approved profiles and rejects unverified inputs', async () => {
  const { prepareRecord, resolveInputs } = await import('./a0-preflight.mjs')
  const template = example('prepared')
  const context = {
    productionBaseline: template.productionBaseline, candidate: template.candidate,
    humanScenarioIds: template.verification.humanScenarioIds, releaseDecision: template.decisions[0],
    candidateReadyAt: template.createdAt, migration: false,
  }
  const sha = context.candidate.sha
  const digest = 'sha256:' + 'd'.repeat(64)
  const actions = { status: 'matched', shas: { 'actions/checkout@v4': sha } }
  const profiles = {}
  for (const id of ['t1', 'e1']) {
    const ci = id === 't1'
    const workflow = ci ? 'e2e-smoke' : 'e1-preprod-gate'
    profiles[id] = resolveInputs({
      inputs: {
        checkoutSha: sha, callerWorkflowSha: sha, files: { 'package-lock.json': digest },
        workflows: { ['.github/workflows/' + workflow + '.yml']: digest, '.github/workflows/deploy-v2-cloud-run.yml': digest },
        context: { environment: ci ? 'ci' : 'staging', fixtures: ['sample'] },
        toolchain: { runnerOs: 'Linux', runnerArch: 'X64', runnerImageOs: 'ubuntu24', runnerImageVersion: '1',
          node: '20', npm: '10', java: '21', gradle: '8', playwright: '1', chromium: [{ revision: '1' }], postgresImageId: digest },
        unresolved: ['external-action-commit-shas'],
      },
      results: { ...(ci && { reminders: { available: true, tests: [] } }), playwright: { projects: [{ name: 'browser', retries: 1 }], workers: 1,
        tests: [{ id: 'scenario', project: 'browser', outcome: 'expected' }] } },
    }, actions, { generation: digest, beforeSeason: digest, seasonVerified: true }, id)
  }
  const prepared = prepareRecord(context, profiles)
  assert.equal(prepared.verification.checks.length, 2)
  assert.equal(prepared.evidence.attempts.length, 0)
  assert.throws(() => prepareRecord({ ...context, migration: true }, profiles), /migration proof/)
  profiles.e1.unresolved.push('missing')
  assert.throws(() => prepareRecord(context, profiles), /Invalid approved profile/)
})

test('recognizes a scoped waiver without changing the original smoke result', () => {
  const record = example('with-evidence')
  const smoke = record.evidence.humanSmoke[0]
  const acceptance = record.decisions.find(row => row.kind === 'staging-acceptance')
  smoke.result = 'blocked'
  smoke.persistence = 'not-verified'
  const waiver = { ...acceptance, kind: 'waiver', scope: [smoke.scenarioId, smoke.id] }
  record.decisions.splice(record.decisions.indexOf(acceptance), 0, waiver)
  const target = record.evidence.stagingObservations.at(-1)
  const staging = { status: 'matched', generationId: target.generationId, digest: target.deployment.imageDigest,
    revision: target.deployment.revision, observedAt: record.updatedAt }
  let report = reviewRecord(record, staging)
  assert.equal(report.humanSmoke.status, 'waived')
  assert.equal(report.humanSmoke.waived[0].recordedResult, 'blocked')
  waiver.scope = [smoke.scenarioId]
  report = reviewRecord(record, staging)
  assert.deepEqual(report.humanSmoke.missing, [smoke.scenarioId])
  waiver.scope = [smoke.scenarioId, smoke.id]
  waiver.decidedAt = "2026-12-10T09:21:00Z"
  assert.deepEqual(reviewRecord(record, staging).humanSmoke.missing, [smoke.scenarioId])
  assert.equal(reviewRecord(record, { ...staging, generationId: 'other' }).humanSmoke.status, 'blocked')
})
