/** Prepare a private dashboard. No network access unless --apply or --validate is supplied. */
import { fileURLToPath } from 'node:url'
import { provision } from './posthog-lifecycle-dashboard.mjs'

const sql = query => ({ kind: 'DataVisualizationNode', source: { kind: 'HogQLQuery', query }, display: 'ActionsTable' })
export const dashboardName = 'HatCast — Avent privé'
export const marker = 'hatcast-managed:advent-private-v1'
export function dashboardDefinition() {
  // Only a complete snapshot may supply the six views. PostHog delivery is best effort.
  const latest = `(SELECT properties.snapshot_id FROM events WHERE event = 'advent_server_snapshot_row' GROUP BY properties.snapshot_id HAVING uniqExact(properties.row_id) = max(toInt(properties.snapshot_rows)) ORDER BY max(timestamp) DESC LIMIT 1)`
  const source = `FROM events WHERE event = 'advent_server_snapshot_row' AND properties.snapshot_id = ${latest}`
  const age = "properties.generated_at AS generated_at, dateDiff('minute', toDateTime(properties.generated_at), now()) AS age_minutes"
  const insights = [
    { key: 'freshness', name: 'Fraîcheur et abonnés avec appareil — vérifier l’âge', query: sql(`SELECT ${age}, properties.active_members, properties.reminder_subscribers ${source} AND properties.kind = 'summary'`) },
    { key: 'participation', name: 'Participation quotidienne — membres actifs au dernier envoi', query: sql(`SELECT properties.day AS day, properties.respondents AS respondents, properties.active_members AS active_members, 100.0 * respondents / nullIf(active_members, 0) AS percent, ${age} ${source} AND properties.kind = 'day' ORDER BY day`) },
    { key: 'least-solved', name: 'Quiz révélés — taux de bonnes réponses', query: sql(`SELECT properties.day AS day, properties.solved_revealed AS solved_revealed, properties.respondents AS respondents, 100.0 * solved_revealed / nullIf(respondents, 0) AS success_percent, ${age} ${source} AND properties.kind = 'day' AND properties.solved_revealed IS NOT NULL ORDER BY success_percent IS NULL, success_percent ASC, day ASC`) },
    { key: 'points', name: 'Classement privé — points au dernier envoi', query: sql(`SELECT properties.name AS name, properties.score AS score, ${age} ${source} AND properties.kind = 'player' ORDER BY score DESC, name`) },
    { key: 'days', name: 'Assiduité — jours distincts', query: sql(`SELECT properties.name AS name, properties.days_answered AS days_answered, ${age} ${source} AND properties.kind = 'player' ORDER BY days_answered DESC, name`) },
    { key: 'streak', name: 'Assiduité — jours consécutifs', query: sql(`SELECT properties.name AS name, properties.longest_day_streak AS longest_day_streak, ${age} ${source} AND properties.kind = 'player' ORDER BY longest_day_streak DESC, name`) },
    { key: 'screens', name: 'Visites par écran de l’Avent', query: sql("SELECT properties.screen AS screen, count() AS views, uniqExact(distinct_id) AS people FROM events WHERE event = 'advent_screen_viewed' AND {filters} GROUP BY screen ORDER BY views DESC") },
    { key: 'viewed-days', name: 'Jours les plus consultés', query: sql("SELECT properties.day AS day, count() AS views FROM events WHERE event = 'advent_screen_viewed' AND properties.day IS NOT NULL AND {filters} GROUP BY day ORDER BY views DESC") },
    { key: 'arrivals', name: 'Arrivées par rappel, par jour du quiz', query: sql("SELECT properties.day AS day, count() AS arrivals, uniqExact(distinct_id) AS people FROM events WHERE event = 'advent_reminder_arrived' AND {filters} GROUP BY day ORDER BY day") },
  ]
  return { dashboardName, marker, insights }
}
export async function main(args = process.argv.slice(2)) {
  const definition = dashboardDefinition()
  if (!args.includes('--apply') && !args.includes('--validate')) { console.log(JSON.stringify(definition, null, 2)); return }
  if (args.includes('--apply') && args.includes('--validate')) throw new Error('Choose apply or validate')
  const targetDashboardId = process.env.HATCAST_ADVENT_DASHBOARD_ID
  if (!/^[1-9]\d*$/.test(targetDashboardId ?? '')) throw new Error('Set HATCAST_ADVENT_DASHBOARD_ID to an explicitly authorized existing dashboard')
  const id = await provision({ projectId: process.env.HATCAST_POSTHOG_PROJECT_ID, key: process.env.HATCAST_POSTHOG_PERSONAL_API_KEY,
    targetDashboardId, definition, preserveExisting: true, validate: args.includes('--validate'), report: console.log })
  console.log(`Managed Advent dashboard id=${id}`)
}
if (process.argv[1] === fileURLToPath(import.meta.url)) main().catch(error => { console.error(error.message); process.exitCode = 1 })
