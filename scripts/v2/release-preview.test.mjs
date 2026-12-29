import assert from 'node:assert/strict'
import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import { preview } from './release-preview.mjs'
import { assess } from './release-impact.mjs'

test('full fallback keeps review hints but cannot be used as a targeted approval', () => {
  const plan = assess([
    { path: 'apps/web/src/app/pages/user-agenda/user-agenda.ts', diff: '' },
    { path: 'services/api/src/main/resources/db/migration/V999.sql', diff: '' },
  ], () => [], () => true)
  assert.equal(plan.profile, 'full')
  assert.deepEqual(plan.tests, [])
  assert.ok(plan.identified.tests.includes('E1-MEM-001'))
})

test('a failing test is reported even without a product delta', () => {
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  const report = preview(sha, sha, '2.16.0', { playwright: { available: true, tests: [
    { outcome: 'flaky', file: 'e1/member-agenda.mobile.spec.ts', project: 'e1-mobile-member', line: 22 },
  ] } })
  assert.equal(report.failures.length, 1)
  assert.equal(report.review[0].present, true)
  assert.deepEqual(report.review[0].reasons, ['Relance'])
})
