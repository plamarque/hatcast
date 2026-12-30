import { execFileSync } from 'node:child_process'
import { appendFileSync, readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { verifyScope, verifySelection } from './release-light.mjs'

const sha = /^[a-f0-9]{40}$/
const scenario = /^E1-(?:MEM|ORG|ADV|SAN|MOB)-\d{3}$/

export function pushPlan(before, candidate, version, scope = verifyScope) {
  const full = reason => ({ profile: 'full', reasons: [reason], tests: [], releaseChecks: [] })
  if (!sha.test(before) || /^0+$/.test(before) || !sha.test(candidate)) {
    return full('Référence précédente indisponible')
  }
  try {
    const plan = scope(before, candidate, version, { push: true })
    if (plan.profile === 'targeted' && (!plan.tests.length || !plan.tests.every(id => scenario.test(id)))) {
      return full('Sélection Playwright incertaine')
    }
    return plan
  } catch {
    return full('Comparaison du push impossible')
  }
}

export function playwrightArgs(tests) {
  if (!tests.length || !tests.every(id => scenario.test(id))) throw new Error('Sélection Playwright invalide')
  const projects = ['e1-mobile-member']
  if (tests.some(id => id.startsWith('E1-ORG-'))) projects.push('e1-desktop-orga')
  if (tests.some(id => id.startsWith('E1-ADV-'))) projects.push('chromium-advent-answer')
  return ['--reporter=github,html,json', ...projects.map(project => '--project=' + project),
    '--grep', '\\b(' + tests.join('|') + ')(?: |–)']
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [operation, value] = process.argv.slice(2)
  if (operation === 'plan') {
    const report = JSON.parse(readFileSync(value))
    const { profile, tests, releaseChecks } = report.push
    if (!['full', 'targeted', 'tooling'].includes(profile)) throw new Error('Profil inconnu')
    appendFileSync(process.env.GITHUB_OUTPUT, [
      'profile=' + profile, 'tests=' + tests.join('|'), 'checks=' + Boolean(releaseChecks.length),
    ].join('\n') + '\n')
  } else if (operation === 'playwright') {
    const tests = process.env.HATCAST_TARGETED_TESTS.split('|')
    execFileSync('npm', ['run', 'test:e2e', '--', ...playwrightArgs(tests)], { cwd: 'apps/web', stdio: 'inherit' })
    const report = JSON.parse(readFileSync(process.env.PLAYWRIGHT_JSON_OUTPUT_FILE))
    verifySelection(report.suites, tests)
  } else {
    throw new Error('Opération inconnue')
  }
}
