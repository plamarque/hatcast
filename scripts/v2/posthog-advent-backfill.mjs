/** One manually authorized aggregate snapshot, never individual answers. No retries. */
import { randomUUID, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export function prepareSnapshot(snapshot) {
  if (!snapshot || !Number.isFinite(Date.parse(snapshot.generatedAt)) || !Number.isInteger(snapshot.activeMembers) || !Number.isInteger(snapshot.reminderSubscribers) || !Array.isArray(snapshot.days) || !Array.isArray(snapshot.players)) throw new Error('Invalid snapshot')
  const generated = snapshot.generatedAt
  const common = { row_id: '', kind: '', generated_at: generated, active_members: -1, reminder_subscribers: -1,
    day: -1, respondents: -1, solved_revealed: -1, name: '', score: -1, days_answered: -1, longest_day_streak: -1 }
  const row = value => ({ ...common, ...value })
  const rows = [row({ row_id: 'summary', kind: 'summary', active_members: snapshot.activeMembers, reminder_subscribers: snapshot.reminderSubscribers })]
  for (const day of snapshot.days) {
    if (!Number.isInteger(day.day) || day.day < 1 || day.day > 24 || !Number.isInteger(day.respondents) || !Number.isInteger(day.activeMembers) || !(day.solvedRevealed === null || Number.isInteger(day.solvedRevealed))) throw new Error('Invalid day')
    rows.push(row({ row_id: `day:${day.day}`, kind: 'day', day: day.day, respondents: day.respondents, active_members: day.activeMembers, solved_revealed: day.solvedRevealed }))
  }
  for (const player of snapshot.players) {
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(player.id ?? '') || typeof player.name !== 'string' || !Number.isInteger(player.score) || !Number.isInteger(player.daysAnswered) || !Number.isInteger(player.longestDayStreak)) throw new Error('Invalid player')
    rows.push(row({ row_id: `player:${player.id}`, kind: 'player', name: player.name, score: player.score, days_answered: player.daysAnswered, longest_day_streak: player.longestDayStreak }))
  }
  if (new Set(rows.map(item => item.row_id)).size !== rows.length || snapshot.days.length !== 24) throw new Error('Duplicate or missing day rows')
  const snapshotId = randomUUID()
  const batch = rows.map(item => ({ event: 'advent_server_snapshot_row', timestamp: generated, uuid: randomUUID(), properties: {
    ...item, snapshot_id: snapshotId, snapshot_rows: rows.length, distinct_id: 'hatcast-advent-private-snapshot', $process_person_profile: false,
  } }))
  return { batch, generatedAt: generated, rowCount: rows.length, playerCount: snapshot.players.length }
}

/** Verify the token against the requested project's private API before sending. */
export async function verifyProjectToken(projectId, token, personalKey, request = fetch) {
  if (!/^[1-9]\d*$/.test(projectId ?? '') || !token || !personalKey) throw new Error('Project ID, ingestion token and personal API key are required')
  let response
  try {
    response = await request(`https://eu.posthog.com/api/projects/${projectId}/`, {
      method: 'GET', headers: { Authorization: `Bearer ${personalKey}` }, redirect: 'error', signal: AbortSignal.timeout(20_000),
    })
  } catch { throw new Error('Cannot verify ingestion token against the target project') }
  if (!response.ok) throw new Error('Cannot verify ingestion token against the target project')
  const body = await response.json().catch(() => null)
  const actual = typeof body?.api_token === 'string' ? Buffer.from(body.api_token) : Buffer.alloc(0)
  const supplied = Buffer.from(token)
  if (String(body?.id) !== projectId || actual.length !== supplied.length || !timingSafeEqual(actual, supplied)) {
    throw new Error('Ingestion token does not match the target project or cannot be verified')
  }
}

export async function sendSnapshot(prepared, token, projectId, personalKey, request = fetch) {
  if (!prepared?.batch?.length) throw new Error('Missing snapshot')
  await verifyProjectToken(projectId, token, personalKey, request)
  let response
  try { response = await request('https://eu.i.posthog.com/batch/', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ api_key: token, batch: prepared.batch }), redirect: 'error', signal: AbortSignal.timeout(20_000) }) }
  catch { throw new Error('PostHog send failed; outcome uncertain; do not retry automatically') }
  if (!response.ok) throw new Error(`PostHog send rejected (HTTP ${response.status}); do not retry automatically`)
  const body = await response.json().catch(() => null)
  if (body?.status !== 1 && body?.status !== 'Ok') throw new Error('PostHog response unconfirmed; do not retry automatically')
}

export async function main(args = process.argv.slice(2)) {
  const send = args.includes('--send')
  const index = args.indexOf('--target-project')
  const target = index >= 0 ? args[index + 1] : ''
  if (!/^\d+$/.test(target) || target !== process.env.HATCAST_POSTHOG_PROJECT_ID) throw new Error('Provide --target-project matching HATCAST_POSTHOG_PROJECT_ID')
  if (send && !args.includes('--ack-single-send')) throw new Error('Single send requires --ack-single-send')
  const snapshot = JSON.parse(readFileSync(0, 'utf8'))
  const prepared = prepareSnapshot(snapshot)
  console.log(`target project=${target}, snapshot=${prepared.generatedAt}, day_rows=${snapshot.days.length}, players=${prepared.playerCount}, rows=${prepared.rowCount}`)
  if (!send) { console.log('PREVIEW ONLY: no network request sent'); return }
  await sendSnapshot(prepared, process.env.HATCAST_POSTHOG_PROJECT_TOKEN, target, process.env.HATCAST_POSTHOG_PERSONAL_API_KEY)
  console.log('One batch accepted; ingestion and query visibility are not confirmed')
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1 })
