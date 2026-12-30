import assert from 'node:assert/strict'
import { test } from 'node:test'
import { execFileSync } from 'node:child_process'
import { manifest, reuse, selection } from './release-selection.mjs'
import { durations, prioritize, usage } from './release-usage.mjs'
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

const agenda = { path: 'apps/web/src/app/pages/user-agenda/user-agenda.scss', diff: '+.title { gap: 6px; }' }
const snapshot = { measuredAt: new Date().toISOString(), days: 7,
  people: { availability: 4, composition: 2, ranking: 29, quiz: 0 } }

test('seasonal usage adds the ranking without the quiz and preserves the organizer journey', () => {
  const plan = assess([agenda], () => [], () => true)
  const selected = prioritize(plan, snapshot)
  assert.deepEqual(selected.tests, ['E1-SAN-001', 'E1-MEM-001', 'E1-MEM-030', 'E1-ORG-001', 'E1-ADV-001'])
  const rare = { ...snapshot, people: { ...snapshot.people, quiz: 1 } }
  assert.ok(!prioritize(plan, rare).tests.includes('E1-ADV-002'))
  const active = { ...snapshot, people: { ...snapshot.people, quiz: 20 } }
  assert.ok(prioritize(plan, active).tests.includes('E1-ADV-002'))
  assert.deepEqual(prioritize(plan, snapshot, Date.now() + 86400001).tests, plan.tests)
  const changedQuiz = assess([agenda, { path: 'apps/web/src/app/pages/advent-test/advent-test.ts', diff: '' }],
    () => [], () => true)
  assert.equal(prioritize(changedQuiz, snapshot).profile, 'full')
})

test('only aggregate PostHog counts enter the report and errors leave usage unknown', async () => {
  const env = { HATCAST_POSTHOG_PROJECT_ID: '123', HATCAST_POSTHOG_RELEASE_QUERY_KEY: 'test' }
  const productionOnly = { HATCAST_POSTHOG_PROJECT_ID: '123', HATCAST_POSTHOG_PERSONAL_API_KEY: 'production' }
  const requests = []
  assert.equal(await usage(async () => requests.push('request'), productionOnly, () => {}), null)
  assert.deepEqual(requests, [])
  const result = await usage(async (_, options) => {
    assert.equal(options.headers.Authorization, 'Bearer test')
    assert.match(JSON.parse(options.body).query.query, /uniqExactIf/)
    return { ok: true, json: async () => ({ results: [[4, 2, 29, 0]] }) }
  }, env)
  assert.deepEqual(result.people, snapshot.people)
  const warnings = []
  const warn = message => warnings.push(message)
  assert.equal(await usage(async () => { throw new Error('offline') }, env, warn), null)
  assert.equal(await usage(async () => ({ ok: false, status: 403 }), env, warn), null)
  assert.equal(await usage(async () => { throw new DOMException('timeout', 'TimeoutError') }, env, warn), null)
  assert.deepEqual(warnings, ['PostHog : requête ou lecture impossible', 'PostHog : HTTP 403',
    'PostHog : délai de 30 secondes dépassé'])
  assert.equal(await usage(async () => ({ ok: true, json: async () => ({ results: [[1, 2]] }) }), env, warn), null)
  const forbidden = { ok: false, status: 403, json: async () => ({ detail: 'Missing query:read for private value' }) }
  assert.equal(await usage(async () => forbidden, env, warn), null)
  assert.equal(warnings.at(-1), 'PostHog : HTTP 403 · permission indiquée par PostHog : query:read')
})

test('the exact integration can reuse a fresh plan, but a different base, policy or code forces recalculation', () => {
  const git = ref => execFileSync('git', ['rev-parse', ref], { encoding: 'utf8' }).trim()
  const sha = git('HEAD')
  const base = git('HEAD^')
  const plan = prioritize({ ...assess([agenda], () => [], () => true), paths: [agenda.path], releaseChecks: [] }, snapshot)
  const report = manifest(base, sha, plan, {})
  assert.deepEqual(reuse(report, base, sha, sha, '2.16.0').tests, plan.tests)
  assert.equal(reuse(report, sha, sha, sha, '2.16.0'), null)
  assert.equal(reuse({ ...report, policy: 0 }, base, sha, sha, '2.16.0'), null)
  assert.equal(reuse(report, base, sha, sha, '2.16.0', Date.now() + 86400001), null)
  assert.equal(reuse({ ...report, candidate: base }, base, base, sha, '2.16.0'), null)
  assert.equal(selection(base, sha, '2.16.0', '', () => plan).source, 'recalcul')
})

test('Playwright paths relative to the test directory retain the duration of all attempts', () => {
  const file = 'e1/sanity.mobile.spec.ts'
  const source = execFileSync('git', ['show', 'HEAD:apps/web/e2e/' + file], { encoding: 'utf8' })
  const line = source.split('\n').findIndex(row => row.includes('E1-SAN-001')) + 1
  assert.ok(line)
  for (const path of [file, 'e2e/' + file]) {
    const results = { playwright: { tests: [{ file: path, line, attempts: [{ durationMs: 200 }, { durationMs: 300 }] }] } }
    assert.equal(durations('HEAD', results)['E1-SAN-001'], 500)
  }
})
