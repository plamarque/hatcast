import test from 'node:test'
import assert from 'node:assert/strict'
import { checkAutomaticCoverage } from './a0-auto-coverage.mjs'

const row = ids => [{ suite: 'playwright', project: 'member', assertionIds: ids }]
const listing = ids => ({ errors: [], suites: [{ specs: ids.map(id => ({ id, tests: [{ projectName: 'member' }] })) }] })

test('requires both the approved baseline and the candidate discovery', () => {
  assert.equal(checkAutomaticCoverage(row(['a']), row(['a', 'b']), { playwright: listing(['a', 'b']) }, 't1').ok, true)
  assert.equal(checkAutomaticCoverage(row(['a']), row(['a']), { playwright: listing(['a', 'b']) }, 't1').ok, false)
  assert.equal(checkAutomaticCoverage(row(['a', 'b']), row(['a']), { playwright: listing(['a']) }, 't1').ok, false)
  assert.equal(checkAutomaticCoverage(row(['a']), row(['a', 'b']), { playwright: listing(['a']) }, 't1').ok, false)
})

test('rejects empty or ambiguous discovered and observed coverage', () => {
  assert.throws(() => checkAutomaticCoverage(row(['a']), row(['a', 'a']), { playwright: listing(['a']) }, 't1'))
  assert.throws(() => checkAutomaticCoverage(row(['a']), row(['a']), { playwright: listing([]) }, 't1'))
  assert.throws(() => checkAutomaticCoverage(row(['a']), row(['a']), { playwright: listing(['a', 'a']) }, 't1'))
})

test('allows only the previously approved exact E1 transfers', () => {
  const id = '24764b1c9c1b8d12e3e2-a8ec5c44ed28eb21be3f'
  const report = { errors: [], suites: [{ specs: [
    { id, tests: [{ projectName: 'e1-mobile-member' }] },
    { id: 'required', tests: [{ projectName: 'member' }] },
  ] }] }
  assert.equal(checkAutomaticCoverage(row(['required']), row(['required']), { playwright: report }, 'e1').ok, true)
  assert.equal(checkAutomaticCoverage(row(['required']), row(['required']), { playwright: report }, 't1').ok, false)
})
