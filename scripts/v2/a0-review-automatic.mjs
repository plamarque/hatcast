import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { liveSource } from './a0-preflight.mjs'

const workflow = '.github/workflows/deploy-v2-cloud-run.yml'
const runId = value => typeof value === 'string' && /^[1-9][0-9]*$/.test(value)

export async function completedRun(source, sha, id, attempt, event) {
  if (!runId(id) || !Number.isSafeInteger(attempt) || attempt < 1) throw new Error('Run ou tentative invalide')
  const { run, latestAttempt, jobs } = await source.run(id, attempt)
  if (String(run.id) !== id || run.run_attempt !== attempt || latestAttempt !== attempt ||
      run.head_sha !== sha || run.head_branch !== 'staging-v2' || run.event !== event ||
      run.path?.split('@')[0] !== workflow || run.status !== 'completed') {
    throw new Error('Exécution incomplète ou différente du candidat : ' + id)
  }
  return { run, jobs }
}

// Older RCs ran the observer and migration in one workflow.
export function combinedObservationFailure({ run, jobs }) {
  const failures = jobs.filter(job => !['success', 'skipped'].includes(job.conclusion))
  return run.conclusion === 'failure' && failures.length === 1 &&
    failures[0].name === 'a0-observe-auto' && failures[0].conclusion === 'failure' &&
    jobs.some(job => job.name === 'a0-migration-auto / migration-staging-gate' && job.conclusion === 'success')
}

// Read-only review after the observer has finished. The artifact itself was
// produced while its parent workflow was still running.
export async function reviewAutomatic(source, sha, observerId, attempt) {
  const observer = await completedRun(source, sha, observerId, attempt, 'workflow_dispatch')
  const artifact = await source.artifact(observerId, 'a0-automatic-' + observerId + '-attempt-' + attempt,
    { observation: 'a0-automatic.json' })
  const data = artifact?.observation
  if (data?.kind !== 'automatic-staging-observation' || data.candidateSha !== sha || data.provisional !== true) {
    throw new Error('Rapport A0 absent, illisible ou attribué à un autre candidat')
  }
  const report = data.report
  if (report && report.candidateSha !== sha) throw new Error('Rapport attribué à un autre candidat')
  const summary = { candidateSha: sha, observerId, attempt, artifact: artifact.url,
    stagingRunId: data.runId, stagingAttempt: data.attempt, migrationRunId: data.migrationRunId, verdict: report?.verdict ?? data.verdict,
    reason: data.reason, checks: report?.checks?.map(check => ({
      id: check.checkId, verdict: check.verdict, reasons: check.reasons,
      attempts: check.attempts?.map(row => ({ attempt: row.attempt, reasons: row.reasons, confirmedRetries: row.confirmedRetries })),
    })) }
  if (summary.verdict !== 'pass') return summary
  if (observer.run.conclusion !== 'success' || attempt !== 1 || data.migrationRunId === observerId ||
      data.migrationAttempt !== 1 || data.workflow !== workflow || data.manifest?.candidate?.sha !== sha ||
      report.candidateSha !== sha || report.humanSmoke?.status !== 'not-evaluated' ||
      data.manifest.decisions?.length !== 0 || data.manifest.evidence?.humanSmoke?.length !== 0 ||
      !['t1', 'e1', 'migration'].every(id => summary.checks?.filter(check => check.id === id && check.verdict === 'pass').length === 1)) {
    throw new Error('Rapport A0 incohérent, relancé ou observation non terminée avec succès')
  }
  const migration = await completedRun(source, sha, data.migrationRunId, data.migrationAttempt, 'workflow_dispatch')
  if (migration.run.conclusion !== 'success' ||
      !migration.jobs.some(job => job.name === 'a0-migration-auto / migration-staging-gate' && job.conclusion === 'success')) {
    throw new Error('Migration absente ou en échec')
  }
  const staging = await completedRun(source, sha, data.runId, data.attempt, 'push')
  if (staging.run.conclusion !== 'success' || data.attempt !== 1) {
    throw new Error('Déploiement en échec ou relancé : vérifier les tentatives')
  }
  const rows = data.manifest.evidence.attempts
  for (const id of ['t1', 'e1', 'migration']) {
    const matches = rows.filter(row => row.checkId === id)
    if (matches.length !== 1 || matches[0].candidateSha !== sha ||
        matches[0].runId !== (id === 'migration' ? data.migrationRunId : data.runId) ||
        matches[0].attempt !== (id === 'migration' ? data.migrationAttempt : data.attempt)) {
      throw new Error('Preuve attribuée à une autre exécution : ' + id)
    }
  }
  if (!staging.jobs.some(job => job.name === 'deploy' && job.conclusion === 'success')) {
    throw new Error('Déploiement absent du run de préproduction')
  }
  return summary
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [repo, tag, sha, id, attempt, mode] = process.argv.slice(2)
  const tmp = mkdtempSync(join(tmpdir(), 'hatcast-a0-review-'))
  try {
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo) || !/^v\d+\.\d+\.\d+-rc\.[1-9]\d*$/.test(tag) ||
        !/^[a-f0-9]{40}$/.test(sha) || !runId(attempt)) {
      throw new Error('Usage : node scripts/v2/a0-review-automatic.mjs OWNER/REPO RC SHA RUN_OBSERVATION TENTATIVE')
    }
    const local = execFileSync('git', ['rev-parse', '--verify', 'refs/tags/' + tag + '^{commit}'], { encoding: 'utf8' }).trim()
    if (local !== sha) throw new Error('Le tag local ne correspond pas au candidat')
    const summary = await reviewAutomatic(liveSource(repo, tmp), sha, id, Number(attempt))
    console.log(JSON.stringify(summary, null, 2))
    if (summary.verdict === 'failed' || (mode === '--require-pass' && summary.verdict !== 'pass')) process.exitCode = 1
    else if (summary.verdict !== 'pass') console.warn('A0 : avertissement à examiner avant production.')
  } catch (error) {
    console.error('A0 à examiner avant production : ' + error.message)
    process.exitCode = 1
  } finally {
    rmSync(tmp, { recursive: true, force: true })
  }
}
