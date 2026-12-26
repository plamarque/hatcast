import { readFileSync } from 'node:fs'
import { checkAutomaticCoverage, discoverCoverage } from './a0-auto-coverage.mjs'

const baseline = JSON.parse(readFileSync('scripts/v2/a0-approved-coverage.json', 'utf8'))
for (const [gate, reports] of Object.entries(discoverCoverage())) {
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
