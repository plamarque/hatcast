import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { checkEvidence, reviewRuns } from './release-light.mjs'

const sha = 'a'.repeat(40)
const run = { head_sha: sha, head_branch: 'staging-v2', event: 'push', status: 'completed',
  conclusion: 'success', run_attempt: 1 }
const staging = { ...run, path: '.github/workflows/deploy-v2-cloud-run.yml' }
const background = { ...run, path: '.github/workflows/release-light-background.yml' }
const jobs = [
  { name: 'deploy', conclusion: 'success' },
  { name: 'e1-preprod-gate / e1-preprod-gate', conclusion: 'success', completed_at: '2026-12-25T18:00:00Z' },
]

test('only the exact deployed candidate with a successful targeted journey can proceed', () => {
  const running = { ...background, status: 'in_progress', conclusion: null }
  const result = reviewRuns(sha, [staging, running], jobs)
  assert.equal(result.readyAt, jobs[1].completed_at)
  assert.equal(result.completedAt, null)
  assert.throws(() => reviewRuns(sha, [staging, running], [jobs[0]]))
  assert.throws(() => reviewRuns(sha, [{ ...staging, head_sha: 'b'.repeat(40) }, running], jobs))
  assert.throws(() => reviewRuns(sha, [staging, { ...background, conclusion: 'failure' }], jobs))
  assert.throws(() => reviewRuns(sha, [staging], jobs))
})

test('retries are visible, skipped or failed tests and mismatched deployments are rejected', () => {
  const observation = { sha, status: 'matched', continuity: 'matched' }
  const stats = { unexpected: 0, skipped: 0, expected: 2, flaky: 1 }
  assert.equal(checkEvidence(observation, observation, sha, stats), true)
  assert.equal(checkEvidence(observation, observation, sha, { ...stats, flaky: 0 }), false)
  assert.throws(() => checkEvidence(observation, observation, sha, { ...stats, skipped: 1 }))
  assert.throws(() => checkEvidence(observation, observation, sha, { ...stats, unexpected: 1 }))
  assert.throws(() => checkEvidence(observation, { ...observation, continuity: 'changed' }, sha, stats))
  assert.throws(() => checkEvidence(observation, observation, 'b'.repeat(40), stats))
})

test('the background runs independently and deployment still requires the standard gates by default', () => {
  const read = name => parse(readFileSync(new URL('../../.github/workflows/' + name, import.meta.url), 'utf8'))
  const deploy = read('deploy-v2-cloud-run.yml').jobs
  const regression = read('release-light-background.yml')
  assert.deepEqual(regression.on.push.branches, ['staging-v2'])
  assert.deepEqual(Object.keys(regression.jobs), ['e2e-smoke', 'advent-regression'])
  for (const job of Object.values(regression.jobs)) assert.match(job.if, /Hatcast-Tests: calendrier/)
  assert.match(deploy['classify-ref'].steps.at(-1).run, /light=false/)
  assert.match(deploy.deploy.if, /needs.advent-regression.result == 'success'/)
  assert.match(deploy.deploy.if, /needs.e2e-smoke.result == 'success'/)
  assert.match(deploy['e1-preprod-gate'].with.light, /outputs.light/)
  const targeted = read('e1-preprod-gate.yml')
  assert.equal(targeted.on.workflow_call.inputs.light.default, false)
  assert.match(targeted.jobs['e1-preprod-gate'].steps.find(step => step.id === 'playwright').run, /--grep E1-SAN-001/)
})
