import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parse } from 'yaml'
import { runSelected } from './release-tests.mjs'
import { assess } from './release-impact.mjs'
import { adventLabelOnly, checkEvidence, reviewRuns, verifySelection, reusableAdvent } from './release-light.mjs'

const sha = 'a'.repeat(40)
const run = { head_sha: sha, head_branch: 'staging-v2', event: 'push', status: 'completed',
  conclusion: 'success', run_attempt: 1 }
const staging = { ...run, path: '.github/workflows/deploy-v2-cloud-run.yml' }
const background = { ...run, path: '.github/workflows/release-light-background.yml' }
const jobs = [
  { name: 'deploy', conclusion: 'success' },
  { name: 'selected-tests', conclusion: 'success' },
  { name: 'e1-preprod-gate / e1-preprod-gate', conclusion: 'success', completed_at: '2026-12-25T18:00:00Z' },
]

test('only the exact deployed candidate with a successful targeted journey can proceed', () => {
  const running = { ...background, status: 'in_progress', conclusion: null }
  const result = reviewRuns(sha, [staging, running], jobs)
  assert.equal(result.readyAt, jobs[2].completed_at)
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

test('Avent is reusable only for the exact successful staging campaign', () => {
  const runs = [{ ...staging, id: 5 }]
  const jobs = ['api-and-web', 'browser', 'postgres', 'member-shell'].map(name => ({
    ...run, name: 'advent-regression / ' + name, run_id: 5,
  }))
  assert.equal(reusableAdvent(sha, runs, jobs), true)
  assert.equal(reusableAdvent(sha, runs, jobs.slice(1)), false)
  assert.equal(reusableAdvent(sha, runs, [...jobs, jobs[0]]), false)
  assert.equal(reusableAdvent(sha, [{ ...runs[0], run_attempt: 2 }], jobs), false)
  assert.equal(reusableAdvent('b'.repeat(40), runs, jobs), false)
  assert.equal(reusableAdvent(sha, runs, jobs.map(job => ({ ...job, conclusion: 'skipped' }))), false)
})

test('the background runs independently and deployment still requires the standard gates by default', () => {
  const read = name => parse(readFileSync(new URL('../../.github/workflows/' + name, import.meta.url), 'utf8'))
  const deploy = read('deploy-v2-cloud-run.yml').jobs
  const regression = read('release-light-background.yml')
  const advent = read('advent-regression.yml')
  assert.ok('workflow_call' in advent.on && 'pull_request' in advent.on)
  assert.deepEqual(advent.on.push['branches-ignore'], ['staging-v2'])
  assert.deepEqual(advent.on.push['paths-ignore'], [
    'scripts/v2/changelog-entries/**', 'CHANGELOG.md', 'CHANGELOG_FR.md',
  ])
  assert.equal(deploy['advent-regression'].uses, './.github/workflows/advent-regression.yml')
  assert.equal(regression.jobs['advent-regression'].uses, deploy['advent-regression'].uses)
  assert.deepEqual(regression.on.push.branches, ['staging-v2'])
  assert.deepEqual(Object.keys(regression.jobs), ['advent-regression'])
  for (const job of Object.values(regression.jobs)) assert.match(job.if, /Hatcast-Tests: targeted/)
  assert.match(deploy['classify-ref'].steps.find(step => step.id === 'classify').run, /light=false/)
  assert.match(deploy.deploy.if, /needs.advent-regression.result == 'success'/)
  assert.match(deploy.deploy.if, /needs.e2e-smoke.result == 'success'/)
  assert.match(deploy.deploy.if, /needs.selected-tests.result == 'success'/)
  assert.equal(deploy.build.needs, 'classify-ref')
  const { prepare, 'e2e-smoke': suite } = read('e2e-smoke.yml').jobs
  const preview = prepare.steps.find(step => step.id === 'preview')
  assert.match(prepare.if, /refs\/heads\/v2/)
  assert.equal(suite.needs, 'prepare')
  assert.match(suite.if, /always\(\)/)
  assert.equal(preview['continue-on-error'], true)
  assert.match(preview.run, /release-preview.mjs/)
  assert.equal(suite.steps.find(step => step.id === 'recheck').run, 'node scripts/v2/release-recheck.mjs')
  assert.match(deploy.deploy.if, /needs.build.result == 'success'/)
  assert.match(deploy.deploy.steps.find(step => step.id === 'cloud_run_deploy').run, /--image "\$\{IMAGE_REF\}"/)
  assert.doesNotMatch(deploy.build.steps.find(step => step.id === 'push_image').run, /:latest/)
  const stagingGate = deploy['e1-preprod-gate']
  assert.match(stagingGate.with.light, /outputs.light/)
  // A skipped full-suite ancestor must not implicitly skip the targeted gate.
  assert.match(stagingGate.if, /!cancelled\(\)/)
  assert.match(stagingGate.if, /needs.deploy.result == 'success'/)
  assert.match(stagingGate.if, /needs.classify-ref.outputs.target_env == 'staging'/)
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
  const select = changes => assess(changes, () => [], () => true)
  assert.deepEqual(select([stats]).tests, ['E1-SAN-001', 'E1-MEM-020', 'E1-MEM-021'])
  assert.deepEqual(select([agenda]).tests, ['E1-SAN-001', 'E1-MEM-001'])
  const mixed = select([agenda, stats, hub])
  for (const id of ['E1-MEM-001', 'E1-MEM-020', 'E1-MEM-043']) assert(mixed.tests.includes(id))
  for (const path of ['apps/web/src/app/app.routes.ts', 'services/api/src/main/resources/db/migration/V125.sql',
    'apps/web/src/styles/shared.scss', 'package-lock.json']) {
    assert.equal(select([agenda, { path, diff: '' }]).profile, 'full')
  }
  assert.equal(select([{ ...hub, diff: '+@use "theme";' }]).profile, 'full')
  assert.equal(select([]).profile, 'full')
})

test('a change to the troupe chart threshold also exercises navigation and the updated metric tiles', () => {
  const plan = assess([
    { path: 'apps/web/e2e/e1/member-troupe-hub.mobile.spec.ts', diff: '- countPastStatisticsEvents(statsEvents) < 3' },
    { path: 'apps/web/e2e/helpers/troupe-hub.ui.ts', diff: "-countPastStatisticsEvents\n+ 'Compos validées'" },
  ])
  assert.equal(plan.profile, 'targeted')
  for (const id of ['E1-MEM-043', 'E1-MEM-046', 'E1-MEM-047', 'E1-MEM-048']) assert.ok(plan.tests.includes(id))
})

test('follow callers, not the unrelated producers of the data read by the service', () => {
  const service = 'apps/web/src/app/core/seasons/season-statistics-api.service.ts'
  const hub = 'apps/web/src/app/pages/troupe-hub/troupe-hub.ts'
  const spec = hub.replace('.ts', '.spec.ts')
  const sources = new Map([[service, [hub]], [hub, [spec]]])
  const plan = assess([{ path: service, diff: '' }], file => sources.get(file) ?? [], file => [service, hub, spec].includes(file))
  assert.deepEqual(plan.tests, ['E1-SAN-001', 'E1-MEM-046', 'E1-MEM-047'])
  assert.deepEqual(plan.webTests, [spec.slice('apps/web/'.length)])
  sources.set(service, [hub, 'apps/web/src/app/pages/login/login.ts'])
  assert.equal(assess([{ path: service, diff: '' }], file => sources.get(file) ?? [], file => [service, hub, spec].includes(file)).profile, 'full')
})

test('the runner executes the selected Angular files and Kotlin classes only', () => {
  const calls = []
  runSelected(['src/app/stats.spec.ts'], ['com.hatcast.api.StatsTest'], (command, args) => calls.push([command, args]))
  assert.deepEqual(calls, [
    ['npm', ['test', '--', '--watch=false', '--include=src/app/stats.spec.ts']],
    ['./gradlew', ['test', '--no-daemon', '--tests', 'com.hatcast.api.StatsTest']],
  ])
  assert.throws(() => runSelected(['../../unrelated.spec.ts'], [], () => {}))
})

test('the targeted result must include every selected scenario exactly once', () => {
  const specs = [{ title: 'E1-SAN-001 — agenda', tests: [{ status: 'expected' }] }]
  verifySelection([{ specs }], ['E1-SAN-001'])
  assert.throws(() => verifySelection([{ specs }], ['E1-SAN-001', 'E1-MEM-020']))
  assert.throws(() => verifySelection([{ specs }, { specs }], ['E1-SAN-001']))
})

test('adding a journey identifier alone does not hide a change to the Advent test', () => {
  const path = 'apps/web/e2e/advent-member.spec.ts'
  const diff = "-test('Final film', async () => {\n+test('E1-ADV-001 — Final film', async () => {"
  assert.equal(adventLabelOnly(path, diff), true)
  assert.equal(adventLabelOnly(path, diff + '\n+  expect(result).toBe(true)'), false)
  assert.equal(adventLabelOnly(path, diff.replace('001', '002')), false)
  assert.equal(adventLabelOnly('apps/web/e2e/advent-answer.spec.ts', diff), false)
})
