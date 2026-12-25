import test from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const script = new URL('./a0-dispatch-observation.sh', import.meta.url).pathname

test('dispatches only the exact candidate to the observational workflow', t => {
  const dir = mkdtempSync(join(tmpdir(), 'a0-dispatch-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const log = join(dir, 'args')
  writeFileSync(join(dir, 'gh'), '#!/bin/sh\nprintf "%s\\n" "$*" >> "$A0_TEST_LOG"\necho https://github.com/owner/repo/actions/runs/123\n', { mode: 0o755 })
  const env = { ...process.env, PATH: dir + ':' + process.env.PATH, A0_TEST_LOG: log }
  const sha = 'a'.repeat(40)
  execFileSync('bash', [script, sha, 'staging-v2'], { env })
  assert.deepEqual(readFileSync(log, 'utf8').trim().split('\n'), [
    'workflow run deploy-v2-cloud-run.yml --ref staging-v2 -f operation=a0-finalize -f a0_runtime_digest=' + sha,
    'workflow run deploy-v2-cloud-run.yml --ref staging-v2 -f operation=a0-review -f a0_runtime_digest=' + sha + ' -f a0_migration_run_id=123',
  ])
  writeFileSync(join(dir, 'gh'), '#!/bin/sh\necho no-id\n', { mode: 0o755 })
  assert.notEqual(spawnSync('bash', [script, sha, 'staging-v2'], { env }).status, 0)
  assert.notEqual(spawnSync('bash', [script, 'invalid', 'staging-v2'], { env }).status, 0)
  assert.notEqual(spawnSync('bash', [script, sha, 'v2'], { env }).status, 0)
})

test('does not hide a failure to dispatch', t => {
  const dir = mkdtempSync(join(tmpdir(), 'a0-dispatch-test-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  writeFileSync(join(dir, 'gh'), '#!/bin/sh\nexit 42\n', { mode: 0o755 })
  const result = spawnSync('bash', [script, 'b'.repeat(40), 'staging-v2'], {
    env: { ...process.env, PATH: dir + ':' + process.env.PATH },
  })
  assert.equal(result.status, 42)
})
