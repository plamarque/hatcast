import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dashboardDefinition, main } from './posthog-advent-dashboard.mjs'
import { provision } from './posthog-lifecycle-dashboard.mjs'

test('dashboard uses bounded source and preserves freshness and missing history labels', () => {
  const { insights } = dashboardDefinition()
  assert.equal(insights.length, 9)
  for (const insight of insights.slice(0, 6)) {
    assert.match(insight.query.source.query, /generated_at/)
    assert.match(insight.query.source.query, /age_minutes/)
  }
  assert.match(insights[1].query.source.query, /nullIf\(active_members, 0\)/)
  assert.ok(insights.slice(0, 6).every(insight => insight.query.source.query.includes("uniqExact(properties.row_id)")))
})

test('least solved compares success rates, sorts equal rates by day and keeps zero answers unranked', () => {
  const query = dashboardDefinition().insights.find(insight => insight.key === 'least-solved').query.source.query
  assert.match(query, /100\.0 \* solved_revealed \/ nullIf\(respondents, 0\) AS success_percent/)
  assert.match(query, /ORDER BY success_percent IS NULL, success_percent ASC, day ASC/)
  assert.match(query, /properties\.solved_revealed IS NOT NULL/)
})

test('apply targets only the requested existing dashboard and preserves unrelated insights', async () => {
  const definition = dashboardDefinition()
  const existingTelemetry = ['Visites par écran de l’Avent', 'Jours les plus consultés', 'Arrivées par rappel, par jour du quiz'].map((name, i) => ({ id: 999 + i, name, description: 'unmanaged', dashboards: [1171264] }))
  const calls = []
  const request = async (url, options) => {
    calls.push({ path: url.pathname, method: options.method, body: options.body && JSON.parse(options.body) })
    if (url.pathname.endsWith('/dashboards/1171264/')) return { ok: true, json: async () => ({ id: 1171264 }) }
    if (options.method === 'GET') return { ok: true, json: async () => ({ results: existingTelemetry, next: null }) }
    return { ok: true, json: async () => ({ id: 1000 }) }
  }
  assert.equal(await provision({ projectId: '123', key: 'fake', targetDashboardId: '1171264', definition, preserveExisting: true, request }), 1171264)
  assert.equal(calls.filter(call => call.method === 'POST').length, 6)
  assert.ok(calls.filter(call => call.method === 'POST').every(call => call.path.endsWith('/insights/') && call.body.dashboards[0] === 1171264))
  assert.ok(!calls.some(call => call.path.endsWith('/dashboards/') || existingTelemetry.some(item => call.path.endsWith(`/insights/${item.id}/`))))
  assert.ok(calls.filter(call => call.method === 'POST').every(call => !existingTelemetry.some(item => item.name === call.body.name)))
})

test('Advent apply and validation require an explicit existing dashboard target', async () => {
  const original = process.env.HATCAST_ADVENT_DASHBOARD_ID
  delete process.env.HATCAST_ADVENT_DASHBOARD_ID
  try {
    await assert.rejects(main(['--apply']), /HATCAST_ADVENT_DASHBOARD_ID/)
    await assert.rejects(main(['--validate']), /HATCAST_ADVENT_DASHBOARD_ID/)
  } finally { if (original !== undefined) process.env.HATCAST_ADVENT_DASHBOARD_ID = original }
})



test('apply preserves managed and unmarked existing charts including their changed content', async () => {
  const definition = dashboardDefinition()
  const existing = [
    { id: 11, description: `${definition.marker}:${definition.insights[0].key}`, name: 'Nom personnalisé', query: { custom: true }, dashboards: [1171264, 9] },
    { id: 12, description: 'unmanaged', name: definition.insights[1].name, query: { custom: true }, dashboards: [1171264] },
    { id: 13, description: 'unmanaged', name: 'Autre nom', query: definition.insights[2].query, dashboards: [1171264] },
  ]
  const writes = []
  const request = async (url, options) => {
    if (url.pathname.endsWith('/dashboards/1171264/')) return { ok: true, json: async () => ({ id: 1171264 }) }
    if (options.method === 'GET') return { ok: true, json: async () => ({ results: existing, next: null }) }
    writes.push({ path: url.pathname, method: options.method, body: JSON.parse(options.body) })
    return { ok: true, json: async () => ({ id: 1000 }) }
  }
  await provision({ projectId: '123', key: 'fake', targetDashboardId: '1171264', definition, preserveExisting: true, request })
  assert.equal(writes.length, 6)
  assert.ok(writes.every(call => call.method === 'POST' && call.path.endsWith('/insights/')))
  assert.ok(writes.every(call => !existing.some(item => item.name === call.body.name || item.description === call.body.description)))
})

test('ambiguous existing charts fail before any write', async () => {
  const definition = dashboardDefinition()
  const existing = [
    { id: 11, description: `${definition.marker}:${definition.insights[5].key}`, name: 'Personnalisé' },
    { id: 12, name: definition.insights[5].name },
  ]
  let writes = 0
  await assert.rejects(provision({ projectId: '123', key: 'fake', targetDashboardId: '1171264', definition, preserveExisting: true,
    request: async (url, options) => {
      if (options.method !== 'GET') writes++
      return { ok: true, json: async () => url.pathname.endsWith('/dashboards/1171264/') ? { id: 1171264 } : { results: existing, next: null } }
    },
  }), /Ambiguous existing insight/)
  assert.equal(writes, 0)
})

test('validation preserves changed charts and refuses missing ones without writes', async () => {
  const definition = dashboardDefinition()
  const existing = definition.insights.map((item, index) => ({ id: index + 1, description: `${definition.marker}:${item.key}`, query: { customised: true } }))
  let writes = 0
  const request = async (url, options) => {
    if (options.method !== 'GET') writes++
    return { ok: true, json: async () => url.pathname.endsWith('/dashboards/1171264/') ? { id: 1171264 } : { results: existing, next: null } }
  }
  await provision({ projectId: '123', key: 'fake', targetDashboardId: '1171264', definition, preserveExisting: true, validate: true, request })
  existing.pop()
  await assert.rejects(provision({ projectId: '123', key: 'fake', targetDashboardId: '1171264', definition, preserveExisting: true, validate: true, request }), /missing/)
  assert.equal(writes, 0)
})


test('creates the three bounded journey charts if missing', async () => {
  const definition = dashboardDefinition()
  const existing = definition.insights.slice(0, 6).map((item, index) => ({ id: index + 1, name: item.name, description: `${definition.marker}:${item.key}`, query: { customised: true } }))
  const writes = []
  const request = async (url, options) => {
    if (url.pathname.endsWith('/dashboards/1171264/')) return { ok: true, json: async () => ({ id: 1171264 }) }
    if (options.method === 'GET') return { ok: true, json: async () => ({ results: existing, next: null }) }
    writes.push({ path: url.pathname, method: options.method, body: JSON.parse(options.body) })
    return { ok: true, json: async () => ({ id: 2000 + writes.length }) }
  }
  await provision({ projectId: '123', key: 'fake', targetDashboardId: '1171264', definition, preserveExisting: true, request })
  assert.deepEqual(writes.map(item => item.body.name), ['Visites par écran de l’Avent', 'Jours les plus consultés', 'Arrivées par rappel, par jour du quiz'])
  assert.ok(writes.every(item => item.method === 'POST' && item.path.endsWith('/insights/')))
  assert.match(writes[0].body.query.source.query, /advent_screen_viewed/)
  assert.match(writes[2].body.query.source.query, /advent_reminder_arrived/)
})
