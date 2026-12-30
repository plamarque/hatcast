import { execFileSync } from 'node:child_process'

const journeys = {
  availability: ['E1-MEM-030', 'Disponibilités (premières saisies)'],
  composition: ['E1-ORG-001', 'Composition (orgas)'],
  ranking: ['E1-ADV-001', 'Palmarès'],
  quiz: ['E1-ADV-002', 'Quiz'],
}

// Only aggregate counts leave PostHog. The role is inferred from the action.
const query = `SELECT
  uniqExactIf(distinct_id, event = 'availability_first_submission' AND properties.is_proxy = false),
  uniqExactIf(distinct_id, event = 'composition_workspace_opened'),
  uniqExactIf(distinct_id, event = 'advent_screen_viewed' AND properties.screen = 'ranking'),
  uniqExactIf(distinct_id, event = 'advent_screen_viewed' AND properties.screen = 'quiz' AND timestamp >= now() - INTERVAL 3 DAY)
FROM events
WHERE timestamp >= now() - INTERVAL 7 DAY
  AND properties.$host = 'hatcast.app'
  AND coalesce(properties.is_demo_troupe, false) = false
  AND event IN ('availability_first_submission', 'composition_workspace_opened', 'advent_screen_viewed')`

// Only fixed categories and known scope names can reach the workflow log.
async function forbiddenReason(response) {
  if (response.headers?.get('content-type')?.includes('text/html')) return 'réponse HTML en amont'
  const body = await response.json().catch(() => null)
  const detail = String(body?.detail ?? '').toLowerCase()
  const scopes = ['query:read', 'query:write', 'event:read', 'project:read', 'insight:read']
    .filter(scope => detail.includes(scope))
  if (scopes.length) return 'permission indiquée par PostHog : ' + scopes.join(', ')
  if (/scope|permission/.test(detail)) return 'permission ou périmètre insuffisant'
  if (/project|organization|team/.test(detail)) return 'accès au projet ou à l’organisation refusé'
  if (/token|api key|authenticat|credential/.test(detail)) return 'authentification refusée'
  return 'motif non identifié'
}

export async function usage(request = fetch, env = process.env, warn = console.warn) {
  const project = env.HATCAST_POSTHOG_PROJECT_ID
  const key = env.HATCAST_POSTHOG_RELEASE_QUERY_KEY
  const unavailable = reason => {
    warn('PostHog : ' + reason)
    return null
  }
  if (!/^\d+$/.test(project) || !key) return unavailable('configuration manquante ou invalide')
  try {
    const response = await request('https://eu.posthog.com/api/projects/' + project + '/query/', {
      method: 'POST', signal: AbortSignal.timeout(30000),
      headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: { kind: 'HogQLQuery', query } }),
    })
    if (response.status === 403 && response.json) return unavailable('HTTP 403 · ' + await forbiddenReason(response))
    if (!response.ok) return unavailable('HTTP ' + response.status)
    const counts = (await response.json()).results?.[0]
    if (!Array.isArray(counts) || counts.length !== Object.keys(journeys).length ||
        !counts.every(n => Number.isSafeInteger(n) && n >= 0)) {
      return unavailable('résultat incomplet ou inattendu')
    }
    return { measuredAt: new Date().toISOString(), days: 7,
      people: Object.fromEntries(Object.keys(journeys).map((name, i) => [name, counts[i]])) }
  } catch (error) {
    return unavailable(error.name === 'TimeoutError' ? 'délai de 30 secondes dépassé' : 'requête ou lecture impossible')
  }
}

export function prioritize(plan, snapshot, now = Date.now()) {
  const age = now - Date.parse(snapshot?.measuredAt)
  const valid = age >= 0 && age <= 86400000 && snapshot.days === 7 &&
    Object.keys(journeys).every(name => Number.isSafeInteger(snapshot.people?.[name]) && snapshot.people[name] >= 0)
  const usage = valid ? snapshot : null
  if (plan.profile !== 'targeted' || !usage) return { ...plan, usage }
  const tests = new Set(plan.tests)
  const reasons = [...plan.reasons]
  const adventPeak = Math.max(usage.people.ranking, usage.people.quiz)
  for (const [name, [id, label]] of Object.entries(journeys)) {
    const count = usage.people[name]
    if (count > 0 && (!['ranking', 'quiz'].includes(name) || count >= adventPeak / 5)) {
      tests.add(id)
      reasons.push(id + ' ← ' + label + ' · ' + count + ' comptes distincts sur ' + (name === 'quiz' ? 3 : 7) + ' jours')
    }
  }
  return { ...plan, usage, tests: [...tests], reasons }
}

export function durations(candidate, results) {
  const observed = {}
  const sources = new Map()
  for (const test of results?.playwright?.tests ?? []) {
    const file = test.file?.replace(/^e2e\//, '')
    if (!/^(?:e1\/)?[\w-]+(?:\.(?:mobile|desktop))?\.spec\.ts$/.test(file)) continue
    if (!sources.has(file)) {
      const source = execFileSync('git', ['show', candidate + ':apps/web/e2e/' + file], { encoding: 'utf8' })
      sources.set(file, source.split('\n'))
    }
    const line = sources.get(file)[test.line - 1]
    const id = line?.match(/\bE1-(?:MEM|ORG|ADV|SAN|MOB)-\d{3}\b/)?.[0]
    if (!id) continue
    const ms = test.attempts?.reduce((sum, attempt) => sum + attempt.durationMs, 0)
    if (Number.isSafeInteger(ms) && ms >= 0) observed[id] = Math.max(observed[id] ?? 0, ms)
  }
  return observed
}
