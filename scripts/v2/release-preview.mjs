import { execFileSync } from 'node:child_process'
import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import { catalog } from './release-journeys.mjs'
import { pushPlan } from './release-push.mjs'
import { manifest } from './release-selection.mjs'
import { durations, prioritize, usage } from './release-usage.mjs'
import { verifyProduction, verifyScope } from './release-light.mjs'

// These links are review suggestions. They never authorize a reduced release.
const modules = [
  ['Agenda', /\/(?:user-agenda|agenda|season-home|agenda-event-card|season-redirect)[/.]/, [
    'e1/member-agenda.mobile', 'story-23-19-event-form-page', 'story-23-22-agenda-event-creation',
    'story-23-24-simplified-event-creation', 'recette-agenda-participation-cell', 'migration/migration-consultation.mobile',
  ]],
  ['Navigation', /\/(?:member-nav|member-troupe-menu|troupe-tabs|troupe-hub|app.routes|member-home-todo)[/.]/, [
    'accueil-feedback', 'e1/member-troupe-hub.mobile', 'e1/member-troupe-nav.mobile',
    'e1/orga-stats-audit.desktop', 'recette-3-25', 'story-23-19-event-form-page',
    'story-23-25-standalone-polls', 'story-23-27-polls-module', 'story-29-3-impro',
  ]],
  ['Sondages', /\/(?:polls?|poll-[\w-]+)[/.]/, ['story-23-25-standalone-polls', 'story-23-27-polls-module']],
  ['Impro', /\/impro[/.\-]/, ['story-29-3-impro']],
  ['Avent', /\/advent[/.\-]/, ['advent-answer', 'advent-member', 'advent-isolation/advent-answer']],
  ['Composition et Dispos', /\/(?:composition|availability|event-detail|event-equipe-tab)[/.]/, [
    'e1/orga-composition.desktop', 'e1/member-dispos-poll.mobile', 'recette-agenda-participation-cell',
  ]],
  ['Audit', /\/(?:audit|admin-audit|audit-journal-list)[/.]/, ['e1/orga-stats-audit.desktop', 'migration/migration-consultation.desktop']],
]

export function preview(base, candidate, version, results, snapshot) {
  const plan = prioritize(verifyScope(base, candidate, version), snapshot)
  const files = new Set(execFileSync('git', ['ls-tree', '-r', '--name-only', candidate, '--', 'apps/web/e2e'],
    { encoding: 'utf8' }).split('\n'))
  const suggestions = new Map()
  const add = (file, reason) => {
    if (!suggestions.has(file)) suggestions.set(file, new Set())
    suggestions.get(file).add(reason)
  }
  for (const [name, pattern, specs] of modules) {
    if (plan.paths.some(file => /^(apps\/web\/|services\/api\/)/.test(file) && pattern.test(file))) {
      for (const spec of specs) add('apps/web/e2e/' + spec + '.spec.ts', name)
    }
  }
  for (const file of plan.paths) {
    if (file.startsWith('apps/web/e2e/') && file.endsWith('.spec.ts')) add(file, 'Test modifié')
  }
  const failures = []
  for (const [suite, report] of Object.entries(results ?? {})) {
    for (const test of report.tests ?? []) {
      if (!['flaky', 'unexpected'].includes(test.outcome) || !test.file) continue
      const file = 'apps/web/e2e/' + test.file.replace(/^e2e\//, '')
      failures.push({ suite, file, project: test.project, line: test.line, outcome: test.outcome })
      add(file, test.outcome === 'flaky' ? 'Relance' : 'Échec')
    }
  }
  const review = [...suggestions].map(([file, reasons]) => ({ file, present: files.has(file), reasons: [...reasons] }))
  const selection = manifest(base, candidate, plan, durations(candidate, results))
  return { selection, base, candidate, profile: plan.profile, reasons: plan.reasons, paths: plan.paths,
    identified: plan.identified ?? { tests: plan.tests, webTests: plan.webTests, apiTests: plan.apiTests },
    review, failures, resultsAvailable: Boolean(results?.playwright?.available) }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [candidate, details, output, before] = process.argv.slice(2)
  if (!/^[a-f0-9]{40}$/.test(candidate)) throw new Error('SHA complet requis')
  const version = JSON.parse(execFileSync('git', ['show', candidate + ':package.json'], { encoding: 'utf8' })).version
  const results = details && existsSync(details) ? JSON.parse(readFileSync(details)).results : undefined
  const report = preview(verifyProduction(), candidate, version, results, await usage(fetch, process.env, console.warn, catalog(candidate)))
  if (before !== undefined) report.push = pushPlan(before, candidate, version)
  const json = JSON.stringify(report, null, 2)
  if (output) writeFileSync(output, json)
  else console.log(json)
  if (process.env.GITHUB_STEP_SUMMARY) {
    const lines = ['## Préparation de release', 'Production ' + report.base + ' → v2 ' + report.candidate,
      ...(report.push ? ['Contrôles du push : ' + report.push.profile, ...report.push.reasons] : []),
      'Parcours proposé pour la release : ' + report.profile, 'Résultats Playwright : ' + (report.resultsAvailable ? 'disponibles' : 'indisponibles'),
      'Usage : ' + (report.selection.plan.usage ? 'mesuré' : 'indisponible'),
      ...report.selection.plan.reasons.map(reason => '- ' + reason),
      ...report.selection.plan.tests.map(id => '- ' + id + ' · ' + (report.selection.durations[id] == null ? 'durée inconnue' : report.selection.durations[id] + ' ms')),
      ...report.failures.map(row => '- ' + row.project + ' · ' + row.file + ':' + row.line + ' · ' + row.outcome),
      ...report.review.map(row => '- ' + row.file + ' — ' + row.reasons.join(', ') + (row.present ? '' : ' (absent)'))]
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, lines.join('\n') + '\n')
  }
}
