import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const fileDigest = path => existsSync(path)
  ? 'sha256:' + createHash('sha256').update(readFileSync(path)).digest('hex') : null
const checkout = process.env.GITHUB_SHA ?? null
const results = { available: false, tests: [], errors: null }
try {
  const report = JSON.parse(readFileSync(join(dir, 'raw.json'), 'utf8'))
  function collect(suite) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        results.tests.push({ id: spec.id, project: test.projectName, expectedStatus: test.expectedStatus,
          outcome: test.status, attempts: test.results.map(row => ({ retry: row.retry, status: row.status })) })
      }
    }
    for (const child of suite.suites ?? []) collect(child)
  }
  for (const suite of report.suites ?? []) collect(suite)
  results.available = true
  results.errors = report.errors?.length ?? 0
} catch {
  // Incomplete or absent reports stay unavailable; no raw output is published.
}
const files = [
  '.github/workflows/migration-staging-gate.yml', '.github/workflows/deploy-v2-cloud-run.yml', 'package-lock.json', 'apps/web/playwright.config.ts',
  'apps/web/e2e/migration/migration-consultation.mobile.spec.ts',
  'apps/web/e2e/migration/migration-consultation.desktop.spec.ts',
  'apps/web/e2e/helpers/migration-malice.ui.ts',
  'scripts/v2/e1-staging-migration-assert.mjs', 'scripts/v2/fixtures/malice-migration-golden.json',
  'scripts/v2/a0-migration-collector.mjs', 'scripts/v2/collect-cloud-run-evidence.mjs',
]
const summary = {
  evidenceVersion: 1, gate: 'migration', runId: process.env.GITHUB_RUN_ID,
  attempt: Number(process.env.GITHUB_RUN_ATTEMPT), candidateSha: checkout,
  workflowRef: process.env.GITHUB_WORKFLOW_REF, workflowSha: process.env.GITHUB_WORKFLOW_SHA,
  jobStatus: process.env.A0_JOB_STATUS, structural: process.env.A0_STRUCTURAL_OUTCOME,
  playwright: process.env.A0_PLAYWRIGHT_OUTCOME, files: Object.fromEntries(files.map(path => [path, fileDigest(path)])),
  toolchain: { node: process.version, npm: execFileSync('npm', ['--version'], { encoding: 'utf8' }).trim(),
    runnerOs: process.env.RUNNER_OS, runnerArch: process.env.RUNNER_ARCH,
    imageVersion: process.env.ImageVersion, playwright: JSON.parse(readFileSync('node_modules/playwright/package.json', 'utf8')).version,
    chromium: JSON.parse(readFileSync('node_modules/playwright-core/browsers.json', 'utf8')).browsers
      .filter(row => ['chromium', 'chromium-headless-shell'].includes(row.name))
      .map(({ name, revision, browserVersion }) => ({ name, revision, browserVersion })) },
  strictParity: process.env.A0_STRICT_PARITY === 'true',
  fixture: { troupe: process.env.HATCAST_E2E_TROUPE_SLUG?.trim() || 'la-malice', season: process.env.HATCAST_E2E_SEASON_SLUG },
}
writeFileSync(join(dir, 'summary.json'), JSON.stringify(summary, null, 2) + '\n')
writeFileSync(join(dir, 'results.json'), JSON.stringify(results, null, 2) + '\n')
