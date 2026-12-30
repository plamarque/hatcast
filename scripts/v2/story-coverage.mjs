import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { catalog, checkRegistration, scenariosIn, validateCatalog } from './release-journeys.mjs'
import { checkAutomaticCoverage, discover, discoverCoverage } from './a0-auto-coverage.mjs'

const baseline = JSON.parse(readFileSync('scripts/v2/a0-approved-coverage.json', 'utf8'))
const [base, ...changed] = process.argv.slice(2)
const checkA0 = !base || changed.some(file => file.startsWith('apps/web/e2e/') ||
  file.startsWith('apps/web/playwright') || file === 'scripts/v2/a0-approved-coverage.json')
const discoveries = discoverCoverage()
for (const [gate, reports] of checkA0 ? Object.entries(discoveries) : []) {
  const { mismatches } = checkAutomaticCoverage(baseline[gate], baseline[gate], reports, gate)
  if (mismatches.length) {
    console.error(gate, 'Écart avec la couverture A0 approuvée. Faire valider les changements avant clôture.')
    for (const entry of mismatches) {
      const [suite, project, id] = JSON.parse(entry.slice(entry.indexOf(':') + 1))
      const label = entry.startsWith('unexpected:') ? 'Test approuvé absent' : 'Nouveau test'
      console.error(`${label} — ${suite} / ${project} / ${id}`)
    }
    if (mismatches.some(entry => entry.startsWith('unexpected:'))) process.exitCode = 1
  }
}

// Compare actual Playwright discovery on the common ancestor and the worktree.
// The temporary checkout keeps closure checks read-only for the story.
function previousScenarios(base) {
  const checkout = mkdtempSync(join(tmpdir(), 'hatcast-journeys-'))
  try {
    const archive = execFileSync('git', ['archive', base, 'apps/web/e2e', 'apps/web/playwright.config.ts',
      'apps/web/package.json', 'package.json'], { maxBuffer: 32 * 1024 * 1024 })
    execFileSync('tar', ['-xf', '-', '-C', checkout], { input: archive })
    symlinkSync(resolve('node_modules'), join(checkout, 'node_modules'))
    return scenariosIn(discover([], {}, checkout))
  } finally {
    rmSync(checkout, { recursive: true, force: true })
  }
}

if (base) {
  const entries = validateCatalog(catalog())
  const current = scenariosIn(discoveries.t1.playwright)
  const staging = scenariosIn(discoveries.e1.playwright)
  if (Object.keys(entries).some(id => id.startsWith('E1-ADV-'))) {
    staging.push(...scenariosIn(discover(['--project=chromium-advent-answer'], { PLAYWRIGHT_STAGING_E2E: '1' })))
  }
  checkRegistration(entries, current, previousScenarios(base), staging, changed)
  console.log('Clôture : inscription des parcours vérifiée')
}
