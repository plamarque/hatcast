import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

export const catalogPath = 'scripts/v2/release-journeys.json'
export const stagingProjects = {
  MEM: 'e1-mobile-member',
  ORG: 'e1-desktop-orga',
  ADV: 'chromium-advent-answer',
}

export function catalog(revision) {
  const contents = revision
    ? execFileSync('git', ['show', revision + ':' + catalogPath], { encoding: 'utf8' })
    : readFileSync(catalogPath, 'utf8')
  return JSON.parse(contents)
}

export function validateCatalog(entries, exists = existsSync) {
  if (!entries || typeof entries !== 'object' || Array.isArray(entries)) throw new Error('Catalogue invalide')
  for (const [id, entry] of Object.entries(entries)) {
    if (!/^(?:E1-(?:MEM|ORG|ADV)-\d{3}|HC-[A-Z0-9]+(?:-[A-Z0-9]+)*)$/.test(id)) {
      throw new Error('Identifiant de parcours invalide : ' + id)
    }
    const { spec, sources, event } = entry
    if (typeof spec !== 'string' || !/^(?:[\w-]+\/)*[\w.-]+\.spec\.ts$/.test(spec) || !exists('apps/web/e2e/' + spec)) {
      throw new Error(id + ' : fichier Playwright absent ou invalide')
    }
    if (!Array.isArray(sources) || !sources.length || sources.some(file =>
      !/^(?:apps\/web\/src\/app|services\/api\/src\/main)\/[\w./-]+$/.test(file) ||
      file.includes('..') || !exists(file))) {
      throw new Error(id + ' : indiquer les fichiers applicatifs couverts')
    }
    if (event !== undefined && (!id.startsWith('E1-') || typeof event !== 'string' || !/^[a-z][a-z0-9_]{0,99}$/.test(event))) {
      throw new Error(id + ' : nom d’événement PostHog invalide')
    }
  }
  return entries
}

export function scenariosIn(report) {
  const result = []
  function visit(suite) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        const id = /^(E1-[A-Z]+-\d{3}|HC-[A-Z0-9-]+)\b/.exec(spec.title)?.[1]
        result.push({ id, file: spec.file, title: spec.title, project: test.projectName,
          skipped: test.expectedStatus === 'skipped' || test.annotations?.some(a => a.type === 'skip') })
      }
    }
    for (const child of suite.suites ?? []) visit(child)
  }
  for (const suite of report.suites) visit(suite)
  return result
}

export function checkRegistration(entries, current, previous, staging, changed) {
  // An identifier-only correction preserves the existing scenario and its project.
  const identity = test => JSON.stringify([test.file, test.project, test.title.replace(/^E1-[A-Z]+-\d{3} /, '')])
  const known = new Set(previous.map(identity))
  const ids = new Set()
  for (const test of current) {
    if (!test.id) continue
    if (ids.has(test.id)) throw new Error(test.id + ' : un seul scénario attendu')
    ids.add(test.id)
  }
  const discovered = new Set(current.map(test => 'apps/web/e2e/' + test.file))
  for (const file of changed) {
    if (file.startsWith('apps/web/e2e/') && file.endsWith('.spec.ts') && existsSync(file) && !discovered.has(file)) {
      throw new Error(file + ' : aucun scénario découvert par Playwright')
    }
  }
  for (const test of current) {
    if (test.file.endsWith('.setup.ts') || known.has(identity(test))) continue
    if (!test.id || !Object.hasOwn(entries, test.id)) {
      throw new Error(test.file + ' : inscrire le nouveau parcours « ' + test.title + ' » dans ' + catalogPath)
    }
  }
  for (const [id, entry] of Object.entries(entries)) {
    const matches = current.filter(test => test.id === id)
    if (matches.length !== 1 || matches[0].file !== entry.spec || matches[0].skipped) {
      throw new Error(id + ' : un seul scénario actif attendu dans ' + entry.spec)
    }
    if (id.startsWith('E1-')) {
      const expected = stagingProjects[id.split('-')[1]]
      const eligible = staging.filter(test => test.id === id)
      if (eligible.length !== 1 || eligible[0].project !== expected || eligible[0].skipped) {
        throw new Error(id + ' : scénario indisponible en préproduction dans ' + expected)
      }
    }
  }
}
