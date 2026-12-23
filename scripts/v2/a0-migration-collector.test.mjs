import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'

test('publishes filtered outcomes and preserves missing report', t => {
  const dir = mkdtempSync(join(tmpdir(), 'a0-migration-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const env = { ...process.env, GITHUB_RUN_ID: '123', GITHUB_RUN_ATTEMPT: '1', GITHUB_SHA: 'a'.repeat(40),
    A0_JOB_STATUS: 'success', A0_STRUCTURAL_OUTCOME: 'success', A0_PLAYWRIGHT_OUTCOME: 'success' }
  const run = () => execFileSync(process.execPath, ['scripts/v2/a0-migration-collector.mjs', dir], { env })
  run()
  assert.equal(JSON.parse(readFileSync(join(dir, 'results.json'))).available, false)
  writeFileSync(join(dir, 'raw.json'), JSON.stringify({ errors: [], suites: [{ suites: [], specs: [{ id: 'one',
    tests: [{ projectName: 'member', expectedStatus: 'passed', status: 'expected',
      results: [{ retry: 0, status: 'passed', stdout: [{ text: 'secret' }] }] }] }] }] }))
  run()
  const raw = readFileSync(join(dir, 'results.json'), 'utf8')
  assert.equal(JSON.parse(raw).tests[0].id, 'one')
  assert(!raw.includes('secret'))
  assert.equal(JSON.parse(readFileSync(join(dir, 'summary.json'))).candidateSha, 'a'.repeat(40))
})
