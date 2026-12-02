import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
const script = fileURLToPath(new URL('./advent-analytics-env.sh', import.meta.url))
function configure(values) {
  return spawnSync('bash', ['-c', `set -eu; append_env() { printf '%s=%s\n' "$1" "$2"; }; source "$1"; configure_advent_analytics`, 'test', script],
    { encoding: 'utf8', env: { PATH: process.env.PATH, ...values } })
}
const fixture = { ADVENT_ANALYTICS_ENABLED: 'true', ADVENT_ANALYTICS_OPERATOR_ID: '00000000-0000-4000-8000-000000000001', ADVENT_POSTHOG_PROJECT_TOKEN: 'fixture-token' }
test('analytics is off by default and outside production', () => {
  for (const vars of [{ TARGET_ENV: 'production' }, { ...fixture, TARGET_ENV: 'staging' }, { ...fixture, TARGET_ENV: 'development' }]) {
    const result = configure(vars); assert.equal(result.status, 0); assert.equal(result.stdout, '')
  }
})
test('production opt-in requires both settings without logging the token', () => {
  const missing = configure({ TARGET_ENV: 'production', ADVENT_ANALYTICS_ENABLED: 'true', ADVENT_POSTHOG_PROJECT_TOKEN: 'fixture-token' })
  assert.notEqual(missing.status, 0); assert.ok(!missing.stderr.includes('fixture-token')); assert.equal(missing.stdout, '')
  const ready = configure({ ...fixture, TARGET_ENV: 'production' })
  assert.equal(ready.status, 0); assert.match(ready.stdout, /HATCAST_ADVENT_ANALYTICS_OPERATOR_ID=/); assert.match(ready.stdout, /HATCAST_ADVENT_POSTHOG_PROJECT_TOKEN=/)
})
