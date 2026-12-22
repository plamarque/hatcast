import { createHash } from 'node:crypto'
import { writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

const actionRef = '[a-zA-Z0-9._-]+/[a-zA-Z0-9._/-]+@[a-zA-Z0-9._/-]+'
const logPrefix = '^\\d{4}-\\d{2}-\\d{2}T[^ ]+ '
const downloaded = new RegExp(logPrefix + "Download action repository '(" + actionRef + ")' \\(SHA:([a-f0-9]{40})\\)\\r?$", 'gm')
const started = new RegExp(logPrefix + '##\\[group\\]Run (' + actionRef + ')\\r?$', 'gm')

export function executedActions(log) {
  const starts = [...log.matchAll(started)]
  const startup = starts.length ? log.slice(0, starts[0].index) : ''
  const resolved = new Map()
  for (const [, ref, sha] of startup.matchAll(downloaded)) {
    const shas = resolved.get(ref) ?? new Set()
    shas.add(sha)
    resolved.set(ref, shas)
  }

  const refs = [...new Set(starts.map(([, ref]) => ref))].sort()
  const actions = {}
  const unresolved = []
  for (const ref of refs) {
    const shas = resolved.get(ref)
    if (shas?.size === 1) actions[ref] = [...shas][0]
    else unresolved.push(ref)
  }
  return { actions, unresolved, status: refs.length && !unresolved.length ? 'matched' : 'unverified' }
}

const reminderId = 'c00000e1-0000-4000-8000-000000000001'
const slugPattern = /^[a-z0-9][a-z0-9-]{0,79}$/
const digestPattern = /^sha256:[a-f0-9]{64}$/

function fixtureOptions(env, fresh) {
  const url = fresh ? env.A0_E1_DATABASE_URL : env.HATCAST_DATASOURCE_URL
  const troupe = env.HATCAST_E2E_TROUPE_SLUG?.trim() || 'la-malice'
  const season = env.HATCAST_E2E_SEASON_SLUG?.trim()
  const fixture = env.HATCAST_E2E_REMINDER_EVENT_SLUG?.trim() || 'e1-reminder-fixture'
  if (env.HATCAST_E2E_STAGING_TARGET !== 'staging' || !url ||
      ![troupe, season, fixture].every(value => typeof value === 'string' && slugPattern.test(value))) return null
  return { url, troupe, season, fixture }
}

// Read only physical row versions, never payloads, names or contact data.
export async function seasonFingerprint(client, seasonId) {
  const { rows } = await client.query(`
    SELECT c.relname AS relation, array_agg(a.attname::text ORDER BY a.attname) AS columns
    FROM pg_catalog.pg_class c JOIN pg_catalog.pg_attribute a ON c.oid = a.attrelid
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind IN ('r', 'p')
      AND a.atttypid = 'uuid'::regtype AND NOT a.attisdropped
      AND (a.attname IN ('season_id', 'event_id') OR (c.relname = 'seasons' AND a.attname = 'id'))
    GROUP BY c.relname ORDER BY c.relname`)
  for (const required of ['seasons', 'events', 'season_participants', 'event_participants', 'event_availability']) {
    if (!rows.some(row => row.relation === required)) throw new Error('Season scope incomplete')
  }
  const selects = rows.map(({ relation, columns }) => {
    if (!/^[a-z_][a-z0-9_]*$/.test(relation)) throw new Error('Unexpected relation')
    const conditions = columns.map(column => {
      if (column === 'event_id') return 'event_id IN (SELECT id FROM public.events WHERE season_id = $1)'
      if (column === 'season_id') return 'season_id = $1'
      if (column === 'id' && relation === 'seasons') return 'id = $1'
      throw new Error('Unexpected column')
    })
    return `SELECT '${relation}' AS relation, tableoid::text AS oid, ctid::text AS location,
                   xmin::text AS version FROM public."${relation}" WHERE ${conditions.join(' OR ')}`
  })
  const versions = await client.query(selects.join(' UNION ALL ') + ' ORDER BY 1, 2, 3, 4', [seasonId])
  if (!versions.rows.some(row => row.relation === 'seasons')) throw new Error('Season unavailable')
  return 'sha256:' + createHash('sha256').update(JSON.stringify(['season/v1', seasonId, rows, versions.rows])).digest('hex')
}

export async function readFixtureGeneration(options, { connect, includeSeason = false } = {}) {
  const { url, troupe, season, fixture } = options
  const { buildPostgresConnectionUrl } = await import('../migrate-malice-load.mjs')
  const databaseUrl = buildPostgresConnectionUrl(url, {
    username: options.username, password: options.password ?? '',
  })
  const target = new URL(databaseUrl)
  if (!['postgres:', 'postgresql:'].includes(target.protocol) || !target.hostname.endsWith('.neon.tech') ||
      ['host', 'hostaddr', 'service'].some(key => target.searchParams.has(key)) ||
      /(?:^|[-_.\/])prod(?:uction)?(?:[-_.\/]|$)/i.test(target.hostname + target.pathname)) {
    throw new Error('Expected a staging Neon endpoint')
  }

  const withClient = connect ?? (await import('./migrate-lib/neon.mjs')).withClient
  return withClient(databaseUrl, async client => {
    await client.query('BEGIN READ ONLY')
    try {
      if (includeSeason) await client.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ')
      await client.query("SET LOCAL statement_timeout = '5s'")
      const { rows } = await client.query(
        `SELECT s.id::text AS season_id, e.id::text AS event_id,
                extract(epoch FROM e.availability_opened_at)::text AS opened_at,
                e.xmin::text AS event_version
         FROM events e JOIN seasons s ON s.id = e.season_id JOIN troupes t ON t.id = s.troupe_id
         WHERE t.slug = $1 AND s.slug = $2 AND e.slug = $3 AND e.id = $4::uuid AND e.archived = FALSE`,
        [troupe, season, fixture, reminderId],
      )
      if (rows.length !== 1 || !rows[0].opened_at || !rows[0].event_version) return null
      const { season_id, event_id, opened_at, event_version } = rows[0]
      const generation = 'sha256:' + createHash('sha256')
        .update(JSON.stringify(['hatcast-e1-reminder/v1', season_id, event_id, opened_at, event_version]))
        .digest('hex')
      return includeSeason ? { generation, season: await seasonFingerprint(client, season_id) } : generation
    } finally {
      await client.query('ROLLBACK')
    }
  }, { connectionTimeoutMillis: 5000 })
}

export async function fixtureObservation(phase, env = process.env) {
  const fresh = phase === 'preflight'
  const options = fixtureOptions(env, fresh)
  const record = {
    phase, profile: 'hatcast-e1-reminder/v1', startedAt: new Date().toISOString(),
    ...(fresh ? {} : { runId: env.GITHUB_RUN_ID, attempt: Number(env.GITHUB_RUN_ATTEMPT), sha: env.GITHUB_SHA }),
    generation: null, status: 'unverified',
  }
  if (!options) return { ...record, reason: 'fixture-read-config-unavailable' }
  try {
    const snapshot = await readFixtureGeneration({
      ...options, username: fresh ? undefined : env.HATCAST_DATASOURCE_USERNAME,
      password: fresh ? undefined : env.HATCAST_DATASOURCE_PASSWORD,
    }, { includeSeason: true })
    if (snapshot) Object.assign(record, snapshot)
  } catch {
    return { ...record, reason: 'fixture-read-unavailable' }
  }
  record.observedAt = new Date().toISOString()
  return record.generation ? { ...record, status: 'matched' } : { ...record, reason: 'fixture-marker-unavailable' }
}

export function sameFixture(records) {
  return records.length > 0 && records.every(row => row?.status === 'matched' && row.profile === 'hatcast-e1-reminder/v1' &&
    digestPattern.test(row.generation) && row.generation === records[0].generation)
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [phase, output] = process.argv.slice(2)
  if (!['before-e1', 'after-e1'].includes(phase) || !output) throw new Error('Expected E1 evidence phase and output file')
  writeFileSync(output, JSON.stringify(await fixtureObservation(phase), null, 2) + '\n')
}
