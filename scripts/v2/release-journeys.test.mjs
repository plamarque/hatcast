import assert from 'node:assert/strict'
import { test } from 'node:test'
import { existsSync } from 'node:fs'
import { dependencies } from './release-graph.mjs'
import { discover } from './a0-auto-coverage.mjs'
import { assess } from './release-impact.mjs'
import { catalog, checkRegistration, scenariosIn, validateCatalog } from './release-journeys.mjs'
import { prioritize, usage } from './release-usage.mjs'

const id = 'E1-MEM-022'
const entry = catalog()[id]
const source = entry.sources[0]
const scenario = { id, file: entry.spec, title: id + ' — Activité', project: 'e1-mobile-member' }
const registered = { [id]: entry }
const available = () => true

test('closure rejects unregistered, duplicate and staging-incompatible journeys', () => {
  const tests = [scenario]
  assert.throws(() => checkRegistration({}, tests, [], tests, []), /inscrire le nouveau parcours/)
  assert.throws(() => checkRegistration(registered, [...tests, scenario], [], tests, []), /un seul scénario/)
  assert.throws(() => checkRegistration(registered, tests, [], [], []), /préproduction/)
  assert.throws(() => checkRegistration(registered, tests, [], [{ ...scenario, skipped: true }], []), /préproduction/)
  assert.doesNotThrow(() => checkRegistration(registered, tests, [], tests, []))
  assert.doesNotThrow(() => checkRegistration({}, tests, tests, tests, []))
  assert.throws(() => checkRegistration({}, [], [], [], ['apps/web/e2e/' + entry.spec]), /aucun scénario/)
  assert.throws(() => validateCatalog({ [id]: { ...entry, sources: [] } }), /fichiers applicatifs/)
})

test('the discovered title identifies a new scenario within an existing file', () => {
  const report = { suites: [{ specs: [{ file: entry.spec, title: scenario.title,
    tests: [{ projectName: scenario.project, expectedStatus: 'passed' }] }] }] }
  const tests = scenariosIn(report)
  assert.equal(tests[0].id, id)
  assert.throws(() => checkRegistration({}, tests, [{ ...scenario, title: 'Ancien test' }], tests, []))
})

test('a touched journey is selected without usage, directly, through a caller or through its spec', () => {
  const shared = 'apps/web/src/app/shared/service.ts'
  const callers = file => file === shared ? [source] : []
  for (const path of [source, shared, 'apps/web/e2e/' + entry.spec]) {
    const plan = assess([{ path, diff: '' }], callers, available, registered)
    assert.equal(plan.profile, 'targeted')
    assert.ok(prioritize(plan, null).tests.includes(id))
  }
  const local = { 'HC-LOCAL-01': entry }
  const full = assess([{ path: source, diff: '' }], callers, available, local)
  assert.equal(full.profile, 'full')
  assert.ok(full.identified.tests.includes('HC-LOCAL-01'))
})

test('an optional event adds a journey with real usage and never removes a touched one', async () => {
  const entries = { [id]: { ...entry, event: 'activity_opened' } }
  const env = { HATCAST_POSTHOG_PROJECT_ID: '123', HATCAST_POSTHOG_RELEASE_QUERY_KEY: 'test' }
  const snapshot = await usage(async (_, options) => {
    assert.match(JSON.parse(options.body).query.query, /event = 'activity_opened'/)
    return { ok: true, json: async () => ({ results: [[0, 0, 0, 0, 3]] }) }
  }, env, () => {}, entries)
  const plan = { profile: 'targeted', tests: ['E1-SAN-001'], reasons: [], registered: entries }
  assert.ok(prioritize(plan, snapshot).tests.includes(id))
  snapshot.people[id] = 0
  assert.ok(!prioritize(plan, snapshot).tests.includes(id))
  const touched = assess([{ path: source, diff: '' }], () => [], available, entries)
  assert.ok(prioritize({ ...touched, registered: entries }, snapshot).tests.includes(id))
  assert.throws(() => validateCatalog({ [id]: { ...entry, event: "event' OR 1" } }), /PostHog/)
})

test('navigation and audit journeys follow the real dependency graph even without telemetry', () => {
  const entries = validateCatalog(catalog())
  const callers = dependencies('HEAD')
  for (const id of ['E1-MEM-040', 'E1-MEM-041', 'E1-MEM-042', 'E1-ORG-011', 'E1-ORG-012']) {
    for (const path of entries[id].sources) {
      const plan = prioritize(assess([{ path, diff: '' }], callers, existsSync, entries), null)
      assert.ok((plan.identified ?? plan).tests.includes(id), id + ' ← ' + path)
      assert.ok(plan.reasons.some(reason => reason.startsWith(id + ' ← ')))
    }
  }
})

test('the two organizer journeys have distinct identities in local and staging discovery', () => {
  for (const mode of ['', '1']) {
    const scenarios = scenariosIn(discover(['--project=e1-desktop-orga'], { PLAYWRIGHT_STAGING_E2E: mode }))
    for (const [id, file] of [['E1-ORG-013', 'orga-composition'], ['E1-ORG-014', 'orga-stats-audit']]) {
      const matches = scenarios.filter(test => test.id === id)
      assert.equal(matches.length, 1)
      assert.ok(matches[0].file.includes(file))
    }
  }
})
