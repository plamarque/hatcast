import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Keep the initial results intact. Only the exact failed-then-passed cases
// can be confirmed by a new Playwright process with fresh contexts.
export function scenarios(report) {
  const cases = []
  function visit(suite) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        cases.push({ id: spec.id, title: spec.title, project: test.projectName,
          outcome: test.status, expectedStatus: test.expectedStatus,
          attempts: test.results.map(({ retry, status }) => ({ retry, status })) })
      }
    }
    for (const child of suite.suites ?? []) visit(child)
  }
  for (const suite of report.suites) visit(suite)
  return cases
}

const key = test => JSON.stringify([test.project, test.id])
const clean = test => Boolean(test?.id && test.project) && test.expectedStatus === 'passed' && test.outcome === 'expected' &&
  test.attempts?.length === 1 && test.attempts[0].retry === 0 && test.attempts[0].status === 'passed'

export function confirmedRetries(original, proof, sha) {
  const retried = original.tests.filter(test => test.outcome === 'flaky')
  if (!retried.length || !/^[a-f0-9]{40}$/.test(sha) || proof?.candidateSha !== sha || proof.errors !== 0 ||
      proof.retries !== 0 || !Array.isArray(proof.tests) || proof.tests.length !== retried.length) return []
  if (!proof.tests.every(clean)) return []
  const keys = new Set(proof.tests.map(key))
  if (keys.size !== retried.length || new Set(retried.map(key)).size !== retried.length) return []
  for (const test of retried) {
    if (!test.id || !test.project || test.attempts?.length !== 2) return []
    const [first, second] = test.attempts
    if (test.expectedStatus !== 'passed' ||
        first?.retry !== 0 || !['failed', 'timedOut'].includes(first.status) ||
        second?.retry !== 1 || second.status !== 'passed' || !keys.has(key(test))) return []
  }
  return [...keys]
}

export function recheck(report, run, sha) {
  const original = scenarios(report)
  const pending = original.filter(test => test.outcome === 'flaky')
  if (report.errors?.length || original.some(test => test.outcome === 'unexpected')) {
    throw new Error('Échec initial à diagnostiquer')
  }
  if (!pending.length) return null
  const tests = []
  const projects = new Set(pending.map(test => test.project))
  for (const project of projects) {
    const titles = pending.filter(test => test.project === project)
      .map(test => test.title.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
    const repeated = run(project, '(?:' + titles.join('|') + ')$')
    if (repeated.errors?.length || repeated.config.projects.some(item => item.retries !== 0)) {
      throw new Error('Contrôle indépendant incomplet')
    }
    // Setup dependencies are run anew and must also succeed.
    for (const test of scenarios(repeated)) {
      if (!clean(test)) throw new Error('Contrôle indépendant en échec')
      if (test.project === project) tests.push({ id: test.id, project, attempts: test.attempts,
        outcome: test.outcome, expectedStatus: test.expectedStatus })
    }
  }
  const proof = { candidateSha: sha, errors: 0, retries: 0, tests }
  if (!confirmedRetries({ tests: original }, proof, sha).length) {
    throw new Error('Scénarios relancés absents ou ambigus')
  }
  return proof
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const dir = join(process.env.RUNNER_TEMP, 'a0-ci-raw')
  const original = JSON.parse(readFileSync(join(dir, 'playwright.json')))
  const sha = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
  if (sha !== process.env.GITHUB_SHA) throw new Error('Candidat différent')
  const proof = recheck(original, (project, grep) => {
    const file = join(dir, 'independent.json')
    execFileSync('../../node_modules/.bin/playwright', ['test', '--project=' + project, '--grep', grep,
      '--retries=0', '--reporter=github,json', '--output=test-results/recheck'], {
      cwd: 'apps/web', stdio: 'inherit', env: { ...process.env, PLAYWRIGHT_JSON_OUTPUT_FILE: file },
    })
    return JSON.parse(readFileSync(file))
  }, sha)
  if (proof) writeFileSync(join(dir, 'recheck.json'), JSON.stringify(proof))
}
