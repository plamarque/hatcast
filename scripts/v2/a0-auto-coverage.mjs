import { execFileSync } from 'node:child_process'
import { join } from 'node:path'
import { disposition } from './a0-selection.mjs'

const key = (suite, project, id) => JSON.stringify([suite, project, String(id)])

function selected(rows) {
  if (!Array.isArray(rows) || rows.length === 0) throw new Error('Empty coverage selection')
  const found = new Set()
  for (const row of rows) {
    if (!row.suite || !row.project || !Array.isArray(row.assertionIds) || !row.assertionIds.length) {
      throw new Error('Invalid coverage selection')
    }
    for (const id of row.assertionIds) {
      const value = key(row.suite, row.project, id)
      if (found.has(value)) throw new Error('Duplicate coverage selection')
      found.add(value)
    }
  }
  return found
}

// Listing is performed independently against the candidate's Playwright configuration.
// The only allowed exclusions are the exact, already approved transfers between gates.
export function discoveredPlaywright(report, suite, gate) {
  if (!Array.isArray(report?.suites) || report.errors?.length) throw new Error('Test discovery unavailable')
  const found = new Set()
  function visit(node) {
    for (const spec of node.specs ?? []) for (const test of spec.tests ?? []) {
      const skipped = { project: test.projectName, id: spec.id, outcome: 'skipped',
        attempts: [{ status: 'skipped', retry: 0 }] }
      if (disposition(gate, suite, skipped)) continue
      if (!spec.id || !test.projectName) throw new Error('Test identity missing')
      const id = key(suite, test.projectName, spec.id)
      if (found.has(id)) throw new Error('Duplicate discovered test')
      found.add(id)
    }
    for (const child of node.suites ?? []) visit(child)
  }
  for (const suiteNode of report.suites) visit(suiteNode)
  if (!found.size) throw new Error('No tests discovered')
  return found
}

export function checkAutomaticCoverage(baseline, observed, discoveries, gate) {
  const actual = selected(observed)
  const missingBaseline = [...selected(baseline)].filter(id => !actual.has(id))
  const mismatches = []
  for (const [suite, report] of Object.entries(discoveries)) {
    const expected = discoveredPlaywright(report, suite, gate)
    const present = new Set([...actual].filter(id => JSON.parse(id)[0] === suite))
    for (const id of expected) if (!present.has(id)) mismatches.push('missing:' + id)
    for (const id of present) if (!expected.has(id)) mismatches.push('unexpected:' + id)
  }
  return { ok: !missingBaseline.length && !mismatches.length, missingBaseline, mismatches }
}

export function discover(args, variables = {}, checkout = process.cwd(), env = {}) {
  const commandEnv = { PATH: process.env.PATH, HOME: process.env.HOME, ...env, CI: 'true', ...variables }
  delete commandEnv.PLAYWRIGHT_JSON_OUTPUT_FILE
  for (const secret of ['GH_TOKEN', 'A0_CLOUD_RUN_TOKEN', 'A0_E1_DATABASE_URL',
    'HATCAST_DATASOURCE_URL', 'HATCAST_DATASOURCE_USERNAME', 'HATCAST_DATASOURCE_PASSWORD']) delete commandEnv[secret]
  return JSON.parse(execFileSync('../../node_modules/.bin/playwright', ['test', '--list', '--reporter=json', ...args], {
    cwd: join(checkout, 'apps/web'), env: commandEnv, encoding: 'utf8', timeout: 90000, maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  }))
}

export function discoverCoverage(listTests = discover) {
  const t1Env = { PLAYWRIGHT_STAGING_E2E: '', PLAYWRIGHT_SAFE_REMINDER_E2E: '' }
  const discoveries = {
    t1: {
      playwright: listTests([], t1Env),
      multiseason: listTests(['--config', 'playwright.local-multiseason.config.ts', '--project', 'local-mobile-multiseason'], t1Env),
      reminders: listTests(['story-5-10-organizer.spec.ts', '--grep', 'isolated reminder confirmation names only unanswered recipients', '--workers=1'],
        { ...t1Env, PLAYWRIGHT_SAFE_REMINDER_E2E: '1', HATCAST_E2E_SIMULATED_NOTIFICATION_SUCCESS: 'true',
          PLAYWRIGHT_BASE_URL: 'https://localhost:4200', PLAYWRIGHT_API_PORT: '8080', PLAYWRIGHT_PROXY_CONFIG: 'proxy.conf.json' }),
    },
    e1: { playwright: listTests(['--project=e1-mobile-member', '--project=e1-mobile-orga', '--project=e1-desktop-orga',
      '--project=e1-desktop-reminder-organizer'], { PLAYWRIGHT_STAGING_E2E: '1' }) },
  }
  return discoveries
}
