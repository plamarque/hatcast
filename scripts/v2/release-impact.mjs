// Coverage is attached to user journeys. An unrecognised consumer must never
// silently inherit the reduced coverage of a similarly named screen.
const journeys = {
  'user-agenda': { label: 'Mon agenda et calendrier', tests: ['E1-MEM-001'] },
  'member-season-glance': { label: 'Mes Stats', tests: ['E1-MEM-020', 'E1-MEM-021'] },
  'troupe-hub': { label: 'Accueil de la troupe', tests: ['E1-MEM-043', 'E1-MEM-044', 'E1-MEM-045'] },
  'season-home': { label: 'Statistiques de saison', tests: ['E1-ORG-010', 'E1-MEM-047'] },
  'event-detail': { label: 'Équipe et disponibilités', tests: ['E1-MEM-010', 'E1-MOB-002'] },
}

const page = file => /^apps\/web\/src\/app\/pages\/([\w-]+)\//.exec(file)?.[1]
const sensitive = /^(?:new|deleted) file mode|^[-+].*(?:@import|@use|::ng-deep|:root|@keyframes|\[routerLink\]|\(click\)|\[disabled\]|\bpermission|\bauth|\bguard)/im

const full = reasons => ({
  profile: 'full', risk: 'élevé ou incertain', reasons, tests: [],
  description: 'Suite complète locale et GitHub, Avent, préproduction complète et migration. Recette et accord production distincts.',
})

function cosmetic(path, diff) {
  const lines = diff.split('\n').filter(line => /^[+-]/.test(line) && !/^(?:--- a|\+\+\+ b)\//.test(line))
  const before = lines.filter(line => line.startsWith('-'))
  const after = lines.filter(line => line.startsWith('+'))
  if (!before.length || before.length !== after.length) return false
  const normalize = line => path.endsWith('.html')
    ? line.slice(1).replace(/>([^<>{}]+)</g, '><')
    : line.slice(1).replace(/(padding-inline|gap|border-radius|font-size|margin-inline): (?:\d+(?:\.\d+)?|\.\d+)(?:px|rem);/g, '$1;')
  return before.every((line, i) => normalize(line) === normalize(after[i]))
}

export function assess(changes) {
  const affected = new Set()
  const reasons = []
  const uncertain = []
  let local = true
  for (const { path, diff, consumers = [] } of changes) {
    const area = page(path)
    const component = path.split('/').at(-1).split('.')[0]
    const direct = area === component ? journeys[area] : null
    const screens = new Set(consumers.map(file => journeys[page(file)]))
    if (direct) screens.add(direct)
    if (!screens.size || screens.has(undefined) || !/\.(html|scss)$/.test(path) || sensitive.test(diff)) {
      uncertain.push(path + ' — effet transversal ou couverture ciblée inconnue')
      continue
    }
    const visual = cosmetic(path, diff)
    if (!visual && !path.endsWith('.scss')) {
      uncertain.push(path + ' — comportement de l’écran à vérifier')
      continue
    }
    for (const screen of screens) affected.add(screen)
    local &&= visual
    reasons.push(path + ' — ' + [...screens].map(screen => screen.label).join(', ') +
      (visual ? ' (présentation)' : ' (mise en page)'))
  }
  if (uncertain.length || !affected.size) return full([...reasons, ...uncertain,
    ...(!changes.length ? ['Aucun changement applicatif identifié'] : [])])
  const tests = new Set(['E1-SAN-001'])
  const risk = local && affected.size === 1 ? 'faible' : 'moyen'
  for (const journey of affected) {
    for (const test of journey.tests) tests.add(test)
  }
  if (risk === 'moyen') {
    tests.add('E1-SAN-002')
    tests.add('E1-MEM-042')
  }
  return {
    profile: 'targeted', risk, reasons, tests: [...tests],
    description: 'Compilation, santé, PWA, connexion et navigation. ' +
      [...affected].map(journey => journey.label).join(', ') +
      (risk === 'moyen' ? ', navigation entre troupe, agenda et statistiques' : '') +
      '. Suite complète en parallèle. Recette et accord production distincts.',
  }
}
