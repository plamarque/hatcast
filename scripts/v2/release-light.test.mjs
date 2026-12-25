import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { assess } from './release-impact.mjs'
import { checkEvidence, reviewRuns, verifySelection } from './release-light.mjs'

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
  for (const job of Object.values(regression.jobs)) assert.match(job.if, /Hatcast-Tests: targeted/)
  assert.match(deploy['classify-ref'].steps.at(-1).run, /light=false/)
  assert.match(deploy.deploy.if, /needs.advent-regression.result == 'success'/)
  assert.match(deploy.deploy.if, /needs.e2e-smoke.result == 'success'/)
  assert.match(deploy['e1-preprod-gate'].with.light, /outputs.light/)
  const targeted = read('e1-preprod-gate.yml')
  assert.equal(targeted.on.workflow_call.inputs.light.default, false)
  assert.match(targeted.jobs['e1-preprod-gate'].steps.find(step => step.id === 'playwright').run, /--grep "\$HATCAST_TARGETED_TESTS"/)
})

test('the proposed journeys depend on the complete production delta', () => {
  const style = page => ({ path: 'apps/web/src/app/pages/' + page + '/' + page + '.scss',
    diff: '-.title { gap: 4px; }\n+.title { gap: 6px; }' })
  const stats = style('member-season-glance')
  const agenda = style('user-agenda')
  const hub = style('troupe-hub')
  assert.deepEqual(assess([stats]).tests, ['E1-SAN-001', 'E1-MEM-020', 'E1-MEM-021'])
  assert.deepEqual(assess([agenda]).tests, ['E1-SAN-001', 'E1-MEM-001'])
  assert.equal(assess([hub]).risk, 'faible')
  const mixed = assess([agenda, stats, hub])
  assert.equal(mixed.risk, 'moyen')
  for (const id of ['E1-MEM-001', 'E1-MEM-020', 'E1-MEM-043', 'E1-MEM-042']) assert(mixed.tests.includes(id))
  for (const path of ['apps/web/src/app/app.routes.ts', 'services/api/src/main/resources/db/migration/V125.sql',
    'apps/web/src/styles/shared.scss', 'package-lock.json']) {
    assert.equal(assess([agenda, { path, diff: '' }]).profile, 'full')
  }
  assert.equal(assess([{ ...hub, diff: '+@use "theme";' }]).profile, 'full')
  assert.equal(assess([]).profile, 'full')
  const shared = { path: 'apps/web/src/app/shared/card.scss', diff: stats.diff,
    consumers: [agenda.path, stats.path] }
  assert.equal(assess([shared]).risk, 'moyen')
  assert.equal(assess([{ ...shared, consumers: [...shared.consumers, 'apps/web/src/app/pages/login/login.html'] }]).profile, 'full')
})

test('the targeted result must include every selected scenario exactly once', () => {
  const specs = [{ title: 'E1-SAN-001 — agenda', tests: [{ status: 'expected' }] }]
  verifySelection([{ specs }], ['E1-SAN-001'])
  assert.throws(() => verifySelection([{ specs }], ['E1-SAN-001', 'E1-MEM-020']))
  assert.throws(() => verifySelection([{ specs }, { specs }], ['E1-SAN-001']))
})
