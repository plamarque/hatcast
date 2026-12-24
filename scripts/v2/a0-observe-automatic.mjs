import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { buildPostgresConnectionUrl } from '../migrate-malice-load.mjs'
import { liveSource, proposeProfiles, inputsDigest, preflight } from './a0-preflight.mjs'
import { checkAutomaticCoverage, discoveredPlaywright } from './a0-auto-coverage.mjs'

const env = process.env
const read = path => JSON.parse(readFileSync(path, 'utf8'))
const runId = env.A0_TARGET_RUN_ID
const attemptNumber = Number(env.A0_TARGET_RUN_ATTEMPT)
const candidate = env.A0_CANDIDATE_SHA
const migrationRunId = env.GITHUB_RUN_ID
const migrationAttempt = Number(env.GITHUB_RUN_ATTEMPT)
const repo = env.GITHUB_REPOSITORY
const output = process.argv[2]
if (!output || env.GITHUB_ACTIONS !== 'true' || env.GITHUB_REF !== 'refs/heads/staging-v2' ||
    !/^[1-9][0-9]*$/.test(runId ?? '') || !Number.isSafeInteger(attemptNumber) || attemptNumber < 1 ||
    !/^[1-9][0-9]*$/.test(migrationRunId ?? '') || !Number.isSafeInteger(migrationAttempt) || migrationAttempt < 1 ||
    !/^[a-f0-9]{40}$/.test(candidate ?? '') || candidate !== env.GITHUB_SHA ||
    !/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) {
  throw new Error('Expected the current staging Actions run and an output path')
}
const tmp = mkdtempSync(join(tmpdir(), 'a0-automatic-'))
const source = liveSource(repo, tmp)
// Only the already completed migration job in this exact observer run may be read
// while the containing workflow is active. The report remains provisional.
source.ownActiveRun = run => String(run?.id) === migrationRunId && run.run_attempt === migrationAttempt &&
  run.head_sha === candidate && run.status === 'in_progress' && run.path?.split('@')[0] === '.github/workflows/deploy-v2-cloud-run.yml'
const baseline = read('scripts/v2/a0-approved-coverage.json')
const workflow = '.github/workflows/deploy-v2-cloud-run.yml'
const runUrl = `https://github.com/${repo}/actions/runs/${runId}/attempts/${attemptNumber}`

function discover(args, variables = {}) {
  const commandEnv = { ...env, CI: 'true', ...variables }
  delete commandEnv.PLAYWRIGHT_JSON_OUTPUT_FILE
  for (const secret of ['GH_TOKEN', 'A0_CLOUD_RUN_TOKEN', 'A0_E1_DATABASE_URL',
    'HATCAST_DATASOURCE_URL', 'HATCAST_DATASOURCE_USERNAME', 'HATCAST_DATASOURCE_PASSWORD']) delete commandEnv[secret]
  return JSON.parse(execFileSync('../../node_modules/.bin/playwright', ['test', '--list', '--reporter=json', ...args], {
    cwd: 'apps/web', env: commandEnv, encoding: 'utf8', timeout: 90000, maxBuffer: 16 * 1024 * 1024,
    stdio: ['ignore', 'pipe', 'ignore'],
  }))
}

async function observe() {
  env.A0_E1_DATABASE_URL = buildPostgresConnectionUrl(env.HATCAST_DATASOURCE_URL, {
    username: env.HATCAST_DATASOURCE_USERNAME, password: env.HATCAST_DATASOURCE_PASSWORD,
  })
  const profiles = await proposeProfiles(source, runId, attemptNumber)
  const t1Env = { PLAYWRIGHT_STAGING_E2E: '', PLAYWRIGHT_SAFE_REMINDER_E2E: '' }
  const discoveries = {
    t1: {
      playwright: discover([], t1Env),
      multiseason: discover(['--config', 'playwright.local-multiseason.config.ts', '--project', 'local-mobile-multiseason'], t1Env),
      reminders: discover(['story-5-10-organizer.spec.ts', '--grep', 'isolated reminder confirmation names only unanswered recipients', '--workers=1'],
        { ...t1Env, PLAYWRIGHT_SAFE_REMINDER_E2E: '1', HATCAST_E2E_SIMULATED_NOTIFICATION_SUCCESS: 'true',
          PLAYWRIGHT_BASE_URL: 'https://localhost:4200', PLAYWRIGHT_API_PORT: '8080', PLAYWRIGHT_PROXY_CONFIG: 'proxy.conf.json' }),
    },
    e1: { playwright: discover(['--project=e1-mobile-member', '--project=e1-mobile-orga', '--project=e1-desktop-orga',
      '--project=e1-desktop-reminder-organizer'], { PLAYWRIGHT_STAGING_E2E: '1' }) },
  }
  for (const id of ['t1', 'e1']) {
    const profile = profiles[id]
    if (profile.unresolved.length) throw new Error(`${id}: unresolved inputs: ${profile.unresolved.join(', ')}`)
    const comparison = checkAutomaticCoverage(baseline[id], profile.contract.selection, discoveries[id], id)
    if (!comparison.ok) throw new Error(`${id}: coverage differs from approved baseline or candidate discovery`)
    if (!profile.toolchain.node?.startsWith('v20.') || profile.toolchain.runnerOs !== 'Linux') {
      throw new Error(`${id}: unexpected test environment`)
    }
  }
  const checks = ['t1', 'e1'].map(id => ({ id, requirement: 'blocking',
    workflow: id === 't1' ? '.github/workflows/e2e-smoke.yml' : '.github/workflows/e1-preprod-gate.yml',
    environment: id === 't1' ? 'ci' : 'staging', fixtureIds: profiles[id].context.fixtureIds,
    selection: profiles[id].contract.selection, inputsDigest: inputsDigest(profiles[id]) }))
  const evidence = { attempts: [], stagingObservations: [], humanSmoke: [] }
  const { run, jobs } = await source.run(runId, attemptNumber)
  if (run.status !== 'completed' || run.head_sha !== candidate || run.conclusion !== 'success') {
    throw new Error('Candidate staging workflow did not complete successfully')
  }
  for (const id of ['t1', 'e1']) {
    const name = id === 't1' ? 'e2e-smoke / e2e-smoke' : 'e1-preprod-gate / e1-preprod-gate'
    const matches = jobs.filter(job => job.name === name)
    const job = matches[0]
    if (matches.length !== 1 || job.status !== 'completed') throw new Error(`${id}: job is not complete`)
    const check = checks.find(row => row.id === id)
    const files = await source.artifact(runId, `a0-${id}-${runId}-attempt-${attemptNumber}`,
      id === 'e1' ? { before: 'cloud-run-before.json', after: 'cloud-run-after.json' } : {})
    const row = { checkId: id, candidateSha: candidate, workflow: check.workflow, runId, attempt: attemptNumber,
      runUrl, inputsDigest: check.inputsDigest, executed: check.selection, startedAt: job.started_at,
      finishedAt: job.completed_at, execution: 'completed', result: job.conclusion === 'success' ? 'pass' : 'failed',
      skippedAssertionIds: [] }
    if (id === 'e1') {
      if (!files?.before || !files?.after || !files.url) throw new Error('E1 staging observations unavailable')
      for (const observation of [files.before, files.after]) {
        const [, project, , region, , service] = observation.service.name.split('/')
        evidence.stagingObservations.push({ id: observation.observationId, generationId: observation.generationId,
          deployment: { candidateSha: candidate, imageDigest: observation.revision.digest,
            revision: observation.revision.name, project, region, service, observedAt: observation.completedAt,
            evidenceUrl: files.url } })
      }
      row.stagingTarget = { beforeObservationId: files.before.observationId, afterObservationId: files.after.observationId,
        generationId: files.after.generationId, continuityEvidenceUrl: files.url }
    }
    evidence.attempts.push(row)
  }
  const migrationList = discover(['--project=migration-mobile-member', '--project=migration-desktop-orga'],
    { PLAYWRIGHT_STAGING_E2E: '1' })
  const projects = new Set(baseline.migration.map(row => row.project))
  const groups = new Map()
  for (const value of discoveredPlaywright(migrationList, 'migration', 'migration')) {
    const [suite, project, id] = JSON.parse(value)
    if (!projects.has(project)) continue // Playwright setup dependencies have separate outcomes.
    const group = `${suite}\0${project}`
    if (!groups.has(group)) groups.set(group, { suite, project, assertionIds: [] })
    groups.get(group).assertionIds.push(id)
  }
  const migrationSelection = [...groups.keys()].sort().map(key => {
    const row = groups.get(key)
    row.assertionIds.sort()
    return row
  })
  if (!checkAutomaticCoverage(baseline.migration, migrationSelection, {}, 'migration').ok) {
    throw new Error('Migration coverage differs from the approved baseline')
  }
  const migration = { id: 'migration', requirement: 'blocking', environment: 'staging',
    workflow: '.github/workflows/migration-staging-gate.yml', fixtureIds: ['malice'], selection: migrationSelection,
    inputsDigest: 'sha256:' + '0'.repeat(64) }
  checks.push(migration)
  const { run: migrationRun, jobs: migrationRunJobs } = await source.run(migrationRunId, migrationAttempt)
  if (!source.ownActiveRun(migrationRun)) throw new Error('Migration observer does not match the candidate')
  const migrationJobs = migrationRunJobs.filter(job => job.name === 'a0-migration-auto / migration-staging-gate')
  if (migrationJobs.length === 1 && migrationJobs[0].status === 'completed') {
    const job = migrationJobs[0]
    evidence.attempts.push({ checkId: 'migration', candidateSha: candidate, workflow: migration.workflow, runId: migrationRunId,
      attempt: migrationAttempt, runUrl: `https://github.com/${repo}/actions/runs/${migrationRunId}/attempts/${migrationAttempt}`,
      inputsDigest: migration.inputsDigest, executed: migration.selection,
      startedAt: job.started_at, finishedAt: job.completed_at, execution: 'completed',
      result: job.conclusion === 'success' ? 'pass' : 'failed', skippedAssertionIds: [] })
  }
  const manifest = { schemaVersion: 1, candidate: { sha: candidate }, verification: {
    contractId: 'a0-complete-v1', contractRevision: candidate, checks }, evidence, decisions: [] }
  let report = await preflight(manifest, source)
  const migrationReport = report.checks.find(row => row.checkId === 'migration')
  if (migrationReport?.inputs && migrationReport.reasons.every(reason => reason === 'migration-input-digest-mismatch')) {
    const inputs = migrationReport.inputs
    if (!inputs.toolchain.node?.startsWith('v20.') || inputs.toolchain.runnerOs !== 'Linux' ||
        inputs.fixture.troupe !== 'la-malice' || inputs.fixture.season !== env.HATCAST_E2E_SEASON_SLUG || inputs.strictParity !== false) {
      throw new Error('Unexpected migration environment')
    }
    migration.inputsDigest = inputsDigest(inputs)
    evidence.attempts.at(-1).inputsDigest = migration.inputsDigest
    report = await preflight(manifest, source)
  }
  return { schemaVersion: 1, kind: 'automatic-staging-observation', provisional: true,
    note: 'Current workflow has not completed; human acceptance and production approval are separate.',
    workflow, candidateSha: candidate, runId, attempt: attemptNumber, migrationRunId, migrationAttempt, manifest, report }
}

try {
  const result = await observe()
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n')
  console.log(`A0: ${result.report.verdict} (provisional; human decisions separate)`)
} catch (error) {
  const result = { schemaVersion: 1, kind: 'automatic-staging-observation', provisional: true,
    candidateSha: candidate, runId, attempt: attemptNumber, verdict: 'blocked',
    reason: String(error.message).replace(/[\r\n]/g, ' ').slice(0, 300) }
  writeFileSync(output, JSON.stringify(result, null, 2) + '\n')
  console.log(`A0: blocked (${result.reason})`)
} finally {
  delete env.A0_E1_DATABASE_URL
  rmSync(tmp, { recursive: true, force: true })
}
