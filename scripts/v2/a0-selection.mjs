// Exceptions are tied to the exact Playwright project and assertion. A renamed case needs review.
const localOnly = new Set([
  'e1-mobile-member/24764b1c9c1b8d12e3e2-a8ec5c44ed28eb21be3f',
  'e1-mobile-member/24764b1c9c1b8d12e3e2-4ce21e2297453a088a73',
  'e1-desktop-orga/c995c729da00c88282e3-b3af110bea335d45589b',
])
const reminders = new Set([
  'chromium-5-10-organizer/8e16a09977618f635fdc-dc6d90d287e57ab0ed93',
  'chromium-5-10-desktop-organizer/8e16a09977618f635fdc-de291df6fb402bec8692',
  'chromium-5-10-scoped-organizer/8e16a09977618f635fdc-fad760690d81d22b9174',
])
const migration = new Set([
  'migration-mobile-member/735d86f05865f1c11856-7fbff1f6a9125d4e25d0',
  'migration-mobile-member/735d86f05865f1c11856-80c4497fb618f8f21fb3',
  'migration-mobile-member/735d86f05865f1c11856-69f0e410d162131884ba',
  'migration-desktop-orga/fe126dc839b8db950ed8-084a2a7b71c8bdce8124',
])
const key = test => test.project + '/' + test.id

export function disposition(gate, suite, test) {
  if (suite !== 'playwright' || test.outcome !== 'skipped' || test.attempts?.length !== 1 ||
      test.attempts[0].status !== 'skipped' || test.attempts[0].retry !== 0) return null
  if (gate === 'e1' && localOnly.has(key(test))) return 't1'
  if (gate === 't1' && reminders.has(key(test))) return 'reminders'
  if (gate === 't1' && migration.has(key(test))) return 'migration'
  return null
}

export function selection(results, gate) {
  const groups = new Map()
  for (const [suite, report] of Object.entries(results)) {
    for (const test of report.tests ?? []) {
      if (disposition(gate, suite, test)) continue
      const project = suite === 'nodeSpecs' ? 'node' : test.project
      const group = suite + '\0' + project
      if (!groups.has(group)) groups.set(group, { suite, project, assertionIds: [] })
      groups.get(group).assertionIds.push(suite === 'nodeSpecs' ? String(test.ordinal) : test.id)
    }
  }
  return [...groups.keys()].sort().map(group => {
    const row = groups.get(group)
    row.assertionIds.sort()
    return row
  })
}

export function missingTransfers(results) {
  const missing = []
  for (const [suite, ids] of [['playwright', localOnly], ['reminders', reminders]]) {
    for (const id of ids) {
      const matches = results[suite]?.tests?.filter(test => key(test) === id) ?? []
      if (matches.length !== 1 || matches[0].outcome !== 'expected') missing.push(suite + '/' + id)
    }
  }
  return missing
}
