import assert from 'node:assert/strict'
import { test } from 'node:test'
import { executedActions, readFixtureGeneration, sameFixture } from './a0-proof-inputs.mjs'

const sha = 'a'.repeat(40)
const otherSha = 'b'.repeat(40)
const checkout = 'actions/checkout@v4'
const upload = 'actions/upload-artifact@v4'
const prefix = '2026-12-06T09:00:00.0000000Z '
const prepare = (ref, revision) => `Download action repository '${ref}' (SHA:${revision})`
const start = ref => `##[group]Run ${ref}`
const logs = (...lines) => lines.map(line => prefix + line).join('\n')

test('log attribution includes executed actions only and rejects ambiguous setup SHAs', () => {
  assert.deepEqual(executedActions(logs(prepare(checkout, sha), prepare(upload, sha),
    start(checkout), prepare(checkout, otherSha))), {
    actions: { [checkout]: sha }, unresolved: [], status: 'matched',
  })
  assert.deepEqual(executedActions(logs(prepare(checkout, sha), prepare(checkout, otherSha), start(checkout))), {
    actions: {}, unresolved: [checkout], status: 'unverified',
  })
  assert.equal(executedActions(logs(prepare(checkout, sha))).status, 'unverified')
})

const options = { url: 'postgresql://reader:password@ep-fixture.neon.tech/staging',
  troupe: 'example', season: 'season', fixture: 'e1-reminder-fixture' }

test('version reads the reserved row in a read-only transaction and exposes only an opaque digest', async () => {
  function fake(version, queries) {
    return async (_url, callback) => callback({
      async query(sql, params) {
        queries.push(sql)
        if (!sql.includes('SELECT')) return {}
        assert.deepEqual(params, ['example', 'season', 'e1-reminder-fixture', 'c00000e1-0000-4000-8000-000000000001'])
        return { rows: [{ season_id: 'season-id', event_id: 'event-id', opened_at: '1796551201.004500', event_version: version }] }
      },
    })
  }
  const queries = []
  const generation = await readFixtureGeneration(options, { connect: fake('417', queries) })
  assert.match(generation, /^sha256:[a-f0-9]{64}$/)
  assert.equal(queries[0], 'BEGIN READ ONLY')
  assert.equal(queries.at(-1), 'ROLLBACK')
  const observed = { profile: 'hatcast-e1-reminder/v1', status: 'matched', generation }
  const same = await readFixtureGeneration(options, { connect: fake('417', []) })
  const changed = await readFixtureGeneration(options, { connect: fake('418', []) })
  assert(sameFixture([observed, { ...observed, generation: same }]))
  assert(!sameFixture([observed, { ...observed, generation: changed }]))
  assert(!sameFixture([observed, null]))
})

test('refuses unsuspected hosts and production labels before opening a client', async () => {
  const neverConnect = () => assert.fail('database connection attempted')
  for (const url of [
    'postgresql://reader@invalid.example/staging',
    'postgresql://reader@ep-fixture.neon.tech/production',
    'postgresql://reader@ep-fixture.neon.tech/staging?host=invalid.example',
  ]) await assert.rejects(readFixtureGeneration({ ...options, url }, { connect: neverConnect }), /staging Neon/)
})
