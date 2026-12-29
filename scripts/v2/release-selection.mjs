import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { prioritize } from './release-usage.mjs'

const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
const sha = /^[a-f0-9]{40}$/
const policy = 1

export function manifest(base, candidate, plan, durations) {
  return { policy, base, candidate, preparedAt: new Date().toISOString(), plan, durations }
}

export function reuse(report, base, integration, candidate, version, now = Date.now()) {
  const age = now - Date.parse(report?.preparedAt)
  if (report?.policy !== policy || report.base !== base || report.candidate !== integration ||
      !sha.test(integration) || !(age >= 0 && age <= 86400000)) return null
  const plan = report.plan
  if (plan?.profile !== 'targeted' || !plan.tests?.includes('E1-SAN-001') ||
      ![plan.tests, plan.webTests, plan.apiTests, plan.reasons, plan.paths, plan.releaseChecks].every(Array.isArray) ||
      !plan.tests.every(id => /^E1-(?:MEM|ORG|ADV|SAN|MOB)-\d{3}$/.test(id)) ||
      !plan.webTests.every(file => /^src\/app\/[\w./-]+\.spec\.ts$/.test(file) && !file.includes('..')) ||
      !plan.apiTests.every(name => /^com\.hatcast\.api\.[\w.]+Test$/.test(name))) return null
  const checked = prioritize(plan, plan.usage, now)
  if (!checked.usage || checked.tests.length !== plan.tests.length ||
      new Set(plan.tests).size !== plan.tests.length) return null
  execFileSync('git', ['merge-base', '--is-ancestor', integration, candidate])
  const metadata = new Set(['CHANGELOG.md', 'CHANGELOG_FR.md', 'apps/web/public/changelog.json',
    'apps/web/public/version.txt', 'scripts/v2/changelog-entries/v' + version + '-cutover.json'])
  const changed = git('diff', '--no-renames', '--name-only', integration, candidate).split('\n').filter(Boolean)
  for (const file of changed) {
    if (metadata.has(file)) continue
    if (!['package.json', 'apps/web/package.json'].includes(file)) return null
    const before = JSON.parse(git('show', integration + ':' + file))
    const after = JSON.parse(git('show', candidate + ':' + file))
    if (JSON.stringify({ ...before, version }) !== JSON.stringify(after)) return null
  }
  return { ...plan, paths: [...new Set([...plan.paths, ...changed])], durations: report.durations,
    source: 'v2', integration }
}

function download(integration) {
  const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8', timeout: 8000, stdio: 'pipe' })
  const runs = JSON.parse(gh('api', 'repos/{owner}/{repo}/actions/workflows/e2e-smoke.yml/runs' +
    '?branch=v2&event=push&head_sha=' + integration + '&per_page=5')).workflow_runs
  const run = runs.find(row => row.head_sha === integration && row.head_branch === 'v2' && row.event === 'push')
  if (run?.status !== 'completed' || run.conclusion !== 'success') return null
  const dir = mkdtempSync(join(tmpdir(), 'hatcast-selection-'))
  try {
    gh('run', 'download', String(run.id), '--name', 'release-preview-' + integration + '-attempt-' + run.run_attempt,
      '--dir', dir)
    return JSON.parse(readFileSync(join(dir, 'release-preview.json'), 'utf8')).selection
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export function selection(base, candidate, version, integration, verifyScope) {
  if (sha.test(integration)) {
    try {
      const plan = reuse(download(integration), base, integration, candidate, version)
      if (plan) return plan
    } catch {
      // The workflow may still be running or the artifact may have expired.
    }
  }
  return { ...verifyScope(base, candidate, version), usage: null, source: 'recalcul' }
}
