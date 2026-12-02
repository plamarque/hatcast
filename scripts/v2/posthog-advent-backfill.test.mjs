import { test } from 'node:test'
import assert from 'node:assert/strict'
import { prepareSnapshot, sendSnapshot } from './posthog-advent-backfill.mjs'

const fixture = { generatedAt: '2026-12-02T12:00:00Z', activeMembers: 2, reminderSubscribers: 1,
  days: Array.from({length: 24}, (_, i) => ({ day: i + 1, respondents: 0, activeMembers: 2, solvedRevealed: null, choice: 'SECRET' })),
  players: [{ id: '00000000-0000-4000-8000-000000000001', name: 'Fictif', score: 11, daysAnswered: 1, longestDayStreak: 1, answer: 'SECRET' }] }
test('backfill permits only aggregate rows and excludes arbitrary sensitive fields', () => {
  const prepared = prepareSnapshot(fixture)
  assert.equal(prepared.rowCount, 26)
  assert.equal(new Set(prepared.batch.map(event => event.properties.snapshot_id)).size, 1)
  assert.equal(new Set(prepared.batch.map(event => event.properties.row_id)).size, 26)
  assert.ok(!JSON.stringify(prepared).includes('SECRET'))
  assert.throws(() => prepareSnapshot({ ...fixture, days: [...fixture.days.slice(0, 23), fixture.days[0]] }), /Duplicate/)
})
test('send refuses absent, mismatched and unverifiable project tokens without ingestion', async () => {
  for (const body of [{ id: 193437, api_token: 'other' }, { id: 123, api_token: 'fixture-token' }, { id: 193437 }]) {
    const calls = []
    await assert.rejects(sendSnapshot(prepareSnapshot(fixture), 'fixture-token', '193437', 'personal-fixture', async (url, options) => {
      calls.push({ url, method: options.method }); return { ok: true, json: async () => body }
    }), /cannot be verified|does not match/)
    assert.deepEqual(calls, [{ url: 'https://eu.posthog.com/api/projects/193437/', method: 'GET' }])
  }
  await assert.rejects(sendSnapshot(prepareSnapshot(fixture), 'fixture-token', '193437', '', async () => { throw Error('unexpected') }), /required/)
})
test('verified send makes one capture request and never retries on failure', async () => {
  const calls = []
  await assert.rejects(sendSnapshot(prepareSnapshot(fixture), 'fixture-token', '193437', 'personal-fixture', async (url, options) => {
    calls.push({ url, method: options.method })
    if (options.method === 'GET') return { ok: true, json: async () => ({ id: 193437, api_token: 'fixture-token' }) }
    throw new Error('secret must not escape')
  }), /outcome uncertain/)
  assert.deepEqual(calls, [
    { url: 'https://eu.posthog.com/api/projects/193437/', method: 'GET' },
    { url: 'https://eu.i.posthog.com/batch/', method: 'POST' },
  ])
})
