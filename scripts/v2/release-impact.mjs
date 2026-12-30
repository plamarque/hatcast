// The UI journeys are explicit. The set of impacted consumers and their
// unit tests is computed from the candidate, not from a risk score.
export const journeys = {
  'user-agenda': { label: 'Mon agenda et calendrier', tests: ['E1-MEM-001'] },
  'member-season-glance': { label: 'Mes Stats', tests: ['E1-MEM-020', 'E1-MEM-021'] },
  'troupe-hub': { label: 'Accueil de la troupe', tests: ['E1-MEM-043', 'E1-MEM-044', 'E1-MEM-045'] },
  'season-home': { label: 'Statistiques de saison', tests: ['E1-ORG-010', 'E1-MEM-047'] },
  'event-detail': { label: 'Équipe et disponibilités', tests: ['E1-MEM-010', 'E1-MOB-002'] },
}
const page = file => /^apps\/web\/src\/app\/pages\/([\w-]+)\//.exec(file)?.[1]
const web = 'apps/web/src/app/'
const api = 'services/api/src/main/kotlin/'
const globalChange = /^(?:new|deleted) file mode|^[-+].*(?:@import|@use|::ng-deep|:root|@keyframes|\[routerLink\]|\bpermission|\bauth|\bguard)/im
const belongsToStats = file => /\/season-home\/(?:season-statistics[.\-]|season-view-toolbar\.|season-view\.types\.|stat-ratio-display\.)/.test(file)
const full = (reasons, identified) => ({
  profile: 'full', reasons, tests: [], webTests: [], apiTests: [],
  identified,
  description: 'Suite complète GitHub, Avent, préproduction complète et migration. Tests locaux à la demande sous mandat.',
})

export function assess(changes, callers = () => [], exists = () => false, registered = {}) {
  const tests = new Map([['E1-SAN-001', 'Ouverture de l’application et navigation membre']])
  const webTests = new Map()
  const apiTests = new Map()
  const reasons = []
  const unknown = []
  const visited = new Set()

  function addRegistered(file, origin) {
    let matched = false
    for (const [id, entry] of Object.entries(registered)) {
      if (!entry.sources.includes(file) && file !== 'apps/web/e2e/' + entry.spec) continue
      matched = true
      tests.set(id, 'Parcours inscrit ← ' + origin)
      if (id.startsWith('HC-')) unknown.push(file + ' — parcours local ' + id)
    }
    return matched
  }

  function addJourney(area, source) {
    const journey = journeys[area]
    if (!journey) return false
    const scenarios = area === 'troupe-hub' && /statistic|mini-chart/.test(source)
      ? ['E1-MEM-046', 'E1-MEM-047'] : journey.tests
    for (const id of scenarios) {
      if (!tests.has(id)) tests.set(id, journey.label + ' ← ' + source)
    }
    return true
  }

  function visit(file, origin) {
    if (!exists(file)) {
      unknown.push(file)
      return
    }
    if (visited.has(file)) return
    visited.add(file)
    if (file.endsWith('.spec.ts')) {
      webTests.set(file.slice('apps/web/'.length), origin)
      return
    }
    if (file.startsWith('services/api/src/test/kotlin/') && file.endsWith('Test.kt')) {
      apiTests.set(file.slice('services/api/src/test/kotlin/'.length, -3).replaceAll('/', '.'), origin)
      return
    }
    if (file === web + 'app.routes.ts' && file !== origin) return
    const covered = addRegistered(file, origin)
    const area = page(file)
    const component = pathName(file)
    const direct = area && (component === area || belongsToStats(file))
    if (direct && !addJourney(area, origin) && !covered) unknown.push(file)
    const refs = callers(file)
    if (file.startsWith(web)) {
      const spec = file.replace(/\.ts$/, '.spec.ts')
      if (exists(spec)) webTests.set(spec.slice('apps/web/'.length), file)
    }
    if (!direct && !refs.length && !covered) unknown.push(file)
    for (const ref of refs) visit(ref, origin)
  }

  for (const { path, diff } of changes) {
    const covered = addRegistered(path, path)
    if (path === 'apps/web/e2e/e1/member-troupe-hub.mobile.spec.ts' ||
        path === 'apps/web/e2e/helpers/troupe-hub.ui.ts') {
      // Include the affected journey even when the change only alters its fixture conditions.
      if (!/openTroupeHubSeasonStatsFromChart|countPastStatisticsEvents|mobile-table/.test(diff)) unknown.push(path)
      const scenarios = ['E1-MEM-046', 'E1-MEM-047']
      if (/E1-MEM-048|countPastStatisticsEvents|clickTroupeHubSeasonChartBlock/.test(diff)) scenarios.push('E1-MEM-048')
      if (/expectTroupeHubMetricTiles|Compos validées/.test(diff)) scenarios.push('E1-MEM-043')
      for (const id of scenarios) if (!tests.has(id)) tests.set(id, path)
    } else if (path.startsWith('apps/web/e2e/') && covered) {
      // Only a change confined to registered scenarios can use the staging filter.
      if (!exists(path) || /deleted file mode/.test(diff)) unknown.push(path)
    } else if (path.startsWith(web) && /\.(ts|html|scss)$/.test(path) && !globalChange.test(diff)) {
      const owner = path.replace(/\.(html|scss)$/, '.ts')
      visit(owner, path)
    } else if (path.startsWith(api) && path.endsWith('.kt') && !globalChange.test(diff)) {
      visit(path, path)
    } else if (path.startsWith('services/api/src/test/kotlin/') && path.endsWith('Test.kt')) {
      visit(path, path)
    } else {
      unknown.push(path)
    }
  }

  for (const [id, reason] of [...webTests, ...apiTests, ...tests]) reasons.push(id + ' ← ' + reason)
  const identified = { tests: [...tests.keys()], webTests: [...webTests.keys()], apiTests: [...apiTests.keys()] }
  if (unknown.length || tests.size === 1) return full([
    ...reasons,
    ...new Set(unknown.map(file => file + ' — dépendance ou couverture non déterminée')),
    ...(tests.size === 1 ? ['Aucun parcours applicatif identifié'] : []),
  ], identified)
  return {
    profile: 'targeted', ...identified,
    reasons, description: 'Compilation, santé, PWA, connexion, tests et parcours ci-dessous. Contrôle Avent indépendant en parallèle.',
  }
}

function pathName(file) {
  return file.split('/').at(-1).split('.')[0]
}
