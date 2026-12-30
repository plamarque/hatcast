import assert from 'node:assert/strict'
import { test } from 'node:test'
import { confirmedRetries, recheck, scenarios } from './release-recheck.mjs'

const sha = 'a'.repeat(40)
const first = { retry: 0, status: 'timedOut' }
const passed = { retry: 0, status: 'passed' }
const report = (outcome, results) => ({
  config: { projects: [{ retries: 0 }] }, errors: [],
  suites: [{ specs: [{ id: 'scenario', title: 'Agenda [mobile] (1)', tests: [
    { status: outcome, results, expectedStatus: 'passed', projectName: 'e1-mobile-member' },
  ] }] }],
})

test('a flaky scenario needs a new, exact run with zero retries', () => {
  const initial = report('flaky', [first, { retry: 1, status: 'passed' }])
  const original = { tests: scenarios(initial) }
  const proof = recheck(initial, (project, grep) => {
    assert.equal(project, 'e1-mobile-member')
    assert.match('Agenda [mobile] (1)', new RegExp(grep))
    return report('expected', [passed])
  }, sha)
  assert.equal(confirmedRetries(original, proof, sha).length, 1)
  for (const bad of [null, { ...proof, candidateSha: 'b'.repeat(40) }, { ...proof, tests: [] },
    { ...proof, retries: 1 }, { ...proof, tests: [{ ...proof.tests[0], project: 'desktop' }] }]) {
    assert.deepEqual(confirmedRetries(original, bad, sha), [])
  }
  assert.throws(() => recheck(initial, () => report('unexpected', [first]), sha))
  assert.equal(recheck(report('expected', [passed]), () => assert.fail(), sha), null)
})
