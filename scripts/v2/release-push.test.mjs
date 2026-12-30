import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { parse } from 'yaml'
import { pushPlan, playwrightArgs } from './release-push.mjs'
import { verifyScope } from './release-light.mjs'
import { discover } from './a0-auto-coverage.mjs'
import { scenariosIn } from './release-journeys.mjs'

const before = 'a'.repeat(40)
const candidate = 'b'.repeat(40)

test('a push uses its own previous SHA and never substitutes the production baseline', () => {
  const plan = pushPlan(before, candidate, '2.16.0', (base, head, version, options) => {
    assert.deepEqual([base, head, version, options], [before, candidate, '2.16.0', { push: true }])
    return { profile: 'targeted', tests: ['E1-MEM-022'] }
  })
  assert.equal(plan.profile, 'targeted')
  assert.deepEqual(plan.tests, ['E1-MEM-022'])
})

test('incomplete history, errors and invalid filters revert to full execution', () => {
  for (const base of ['0'.repeat(40), '', 'HEAD']) {
    assert.equal(pushPlan(base, candidate, '2.16.0').profile, 'full')
  }
  assert.equal(pushPlan(before, candidate, '2.16.0', () => { throw new Error('missing ancestor') }).profile, 'full')
  assert.equal(pushPlan(before, candidate, '2.16.0', () => ({ profile: 'targeted', tests: [] })).profile, 'full')
  assert.throws(() => playwrightArgs(['.*']))
  assert.throws(() => playwrightArgs([]))
})

test('a push without an application delta does not require the full Playwright suite', () => {
  const plan = verifyScope('HEAD', 'HEAD', '2.16.0', { push: true })
  assert.equal(plan.profile, 'tooling')
  assert.equal(verifyScope('HEAD', 'HEAD', '2.16.0').profile, 'full')
})

test('the exact filter discovers each selected journey once, including combined and organizer titles', () => {
  const ids = ['E1-SAN-001', 'E1-MEM-022', 'E1-MEM-010', 'E1-MOB-002', 'E1-ORG-010', 'E1-ADV-001']
  const args = playwrightArgs(ids)
  const discovered = scenariosIn(discover(args.slice(1)))
  assert.deepEqual(discovered.filter(test => test.id).map(test => test.id).sort(), ids.sort())
  assert.ok(discovered.every(test => test.id || test.file.endsWith('.setup.ts')))
})

test('the targeted push starts npm in the workflow web directory', t => {
  const workflow = parse(readFileSync('.github/workflows/e2e-smoke.yml', 'utf8'))
  const step = workflow.jobs['e2e-smoke'].steps.find(step => step.id === 'playwright')
  const directory = mkdtempSync(join(tmpdir(), 'hatcast-push-'))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  const report = join(directory, 'report.json')
  writeFileSync(report, JSON.stringify({
    suites: [{ specs: [{ title: 'E1-SAN-001 Smoke', tests: [{ status: 'expected' }] }] }],
  }))
  writeFileSync(join(directory, 'npm'), '#!/bin/sh\npwd > "$PWD_REPORT"\n', { mode: 0o755 })
  const cwd = step['working-directory']
  execFileSync('bash', ['-c', step.run], {
    cwd,
    env: {
      ...process.env,
      PATH: directory + ':' + process.env.PATH,
      PWD_REPORT: join(directory, 'cwd'),
      HATCAST_PUSH_PROFILE: 'targeted',
      HATCAST_TARGETED_TESTS: 'E1-SAN-001',
      PLAYWRIGHT_JSON_OUTPUT_FILE: report,
    },
  })
  assert.equal(readFileSync(join(directory, 'cwd'), 'utf8').trim(), process.cwd() + '/' + cwd)
})

test('the early artifact precedes Playwright and manual, scheduled and reusable runs keep the full path', () => {
  const workflow = parse(readFileSync('.github/workflows/e2e-smoke.yml', 'utf8'))
  const { prepare, 'e2e-smoke': suite, 'test-map': map } = workflow.jobs
  assert.equal(map.needs, 'prepare')
  assert.match(map.if, /github.event_name == 'push'.*refs\/heads\/v2/)
  assert.equal(map.steps.find(step => step.id === 'report').with.name, prepare.steps.at(-1).with.name)
  assert.equal(map.steps.find(step => step.id === 'report')['continue-on-error'], true)
  assert.match(map.steps.at(-1).with.name, /^test-map-/)
  assert.deepEqual(workflow.on.push.branches, ['v2'])
  assert.ok('workflow_dispatch' in workflow.on && 'workflow_call' in workflow.on)
  assert.match(prepare.if, /github.event_name == 'push'/)
  assert.equal(prepare.steps[0].with['fetch-depth'], 0)
  assert.match(prepare.steps.find(step => step.id === 'preview').run, /github.event.before/)
  assert.match(prepare.steps.at(-1).with.name, /^release-preview-/)
  assert.equal(suite.needs, 'prepare')
  assert.match(suite.if, /always\(\).*profile != 'tooling'/)
  assert.match(suite.steps.find(step => step.id === 'checkout').with.ref, /inputs.nightly && 'v2'/)
  assert.match(suite.steps.find(step => step.id === 'multiseason').if, /!= 'targeted'/)
  const command = suite.steps.find(step => step.id === 'playwright').run
  assert.match(command, /release-push.mjs playwright/)
  assert.match(command, /else\s+npm run test:e2e/)
})
